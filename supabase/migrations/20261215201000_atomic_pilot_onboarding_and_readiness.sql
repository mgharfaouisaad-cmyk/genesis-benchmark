-- Atomic pilot participant onboarding and readiness consistency.
-- Safe to apply after the equivalent SQL hotfix: both changes are idempotent.

create or replace function public.benchmark_add_pilot_participant(
  p_program_id uuid,
  p_subject_name text,
  p_legal_name text,
  p_contact_name text,
  p_contact_email text,
  p_size_band text default 'small'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_program public.pilot_programs%rowtype;
  v_study public.benchmark_studies%rowtype;
  v_subject_id uuid;
  v_study_subject_id uuid;
  v_invitation jsonb;
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_contact_email,'')));
  v_name text := pg_catalog.btrim(coalesce(p_subject_name,''));
  v_legal text := nullif(pg_catalog.btrim(coalesce(p_legal_name,'')),'');
  v_contact text := pg_catalog.btrim(coalesce(p_contact_name,''));
begin
  if v_uid is null then
    raise exception 'authentication_required' using errcode='42501';
  end if;
  if v_name = '' or pg_catalog.length(v_name) > 160 then
    raise exception 'company_name_required_max_160' using errcode='22023';
  end if;
  if v_legal is not null and pg_catalog.length(v_legal) > 200 then
    raise exception 'legal_name_max_200' using errcode='22023';
  end if;
  if v_contact = '' or pg_catalog.length(v_contact) > 120 then
    raise exception 'contact_name_required_max_120' using errcode='22023';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or pg_catalog.length(v_email) > 254 then
    raise exception 'valid_contact_email_required' using errcode='22023';
  end if;
  if p_size_band is null or p_size_band not in ('micro','small','medium','large','enterprise') then
    raise exception 'invalid_company_size_band' using errcode='22023';
  end if;

  select * into v_program
  from public.pilot_programs
  where id = p_program_id and owner_id = v_uid
  for update;
  if not found then
    raise exception 'pilot_program_not_found_or_access_denied' using errcode='42501';
  end if;

  select * into v_study
  from public.benchmark_studies
  where id = v_program.study_id and owner_id = v_uid;
  if not found or v_study.status not in ('draft','collecting') then
    raise exception 'pilot_study_not_open' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.benchmark_study_subjects ss
    join public.benchmark_invitations i
      on i.study_subject_id = ss.id and i.owner_id = ss.owner_id
    where ss.study_id = v_study.id
      and ss.owner_id = v_uid
      and i.invitee_email = v_email
      and i.revoked_at is null
      and i.responded_at is null
  ) then
    raise exception 'company_contact_already_invited' using errcode='23505';
  end if;

  insert into public.benchmark_subjects (
    owner_id, subject_name, legal_name, subject_type, country_code,
    industry_id, size_band, currency, metadata
  ) values (
    v_uid, v_name, v_legal, 'company', coalesce(v_study.country_code,'MA'),
    v_study.industry_id, p_size_band,
    case coalesce(v_study.country_code,'MA') when 'MA' then 'MAD' else 'USD' end,
    pg_catalog.jsonb_build_object(
      'pilot_program', true,
      'contact_name', v_contact,
      'contact_email', v_email
    )
  ) returning id into v_subject_id;

  insert into public.benchmark_study_subjects (
    owner_id, study_id, subject_id, participant_role,
    participation_status, consent_to_aggregate
  ) values (
    v_uid, v_study.id, v_subject_id, 'peer', 'invited', false
  ) returning id into v_study_subject_id;

  v_invitation := public.benchmark_create_invitation(v_study_subject_id, v_email, 14);

  return pg_catalog.jsonb_build_object(
    'subject_id', v_subject_id,
    'study_subject_id', v_study_subject_id,
    'invitation', v_invitation
  );
end
$function$;

revoke all on function public.benchmark_add_pilot_participant(uuid,text,text,text,text,text) from public, anon;
grant execute on function public.benchmark_add_pilot_participant(uuid,text,text,text,text,text) to authenticated;

do $readiness_patch$
declare
  v_definition text;
  v_updated text;
begin
  v_definition := pg_catalog.pg_get_functiondef('public.benchmark_study_readiness(uuid)'::regprocedure);
  v_updated := pg_catalog.replace(
    v_definition,
    $old$'ready_for_publication', (v_study.visibility = 'aggregated' and v_eligible_cohorts > 0 and v_study.status in ('analyzing','published','archived')),$old$,
    $new$'ready_for_publication', (pg_catalog.cardinality(v_blockers) = 0),$new$
  );
  if v_updated <> v_definition then
    execute v_updated;
  elsif v_definition not like '%cardinality(v_blockers) = 0%' then
    raise exception 'Unexpected benchmark_study_readiness definition; manual review required';
  end if;
end
$readiness_patch$;
