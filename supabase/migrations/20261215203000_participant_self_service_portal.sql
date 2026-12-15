-- Token-scoped participant self-service portal.
-- Tokens are stored only as SHA-256 hashes; anonymous callers never receive table access.
create table if not exists public.benchmark_participant_portal_tokens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  study_subject_id uuid not null,
  invitation_id uuid not null references public.benchmark_invitations(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint benchmark_participant_portal_invitation_key unique (invitation_id),
  constraint benchmark_participant_portal_subject_owner_fk
    foreign key (study_subject_id, owner_id)
    references public.benchmark_study_subjects(id, owner_id) on delete cascade
);
create index if not exists benchmark_participant_portal_subject_idx
  on public.benchmark_participant_portal_tokens(owner_id, study_subject_id);
alter table public.benchmark_participant_portal_tokens enable row level security;
drop policy if exists benchmark_participant_portal_tokens_deny_direct_access on public.benchmark_participant_portal_tokens;
create policy benchmark_participant_portal_tokens_deny_direct_access on public.benchmark_participant_portal_tokens for all using (false) with check (false);
revoke all on table public.benchmark_participant_portal_tokens from public, anon, authenticated;

create or replace function public.benchmark_issue_participant_portal_token(p_invitation_token text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_inv public.benchmark_invitations%rowtype;
  v_participation_status text;
  v_access_token text;
  v_expires_at timestamptz;
begin
  if p_invitation_token is null or pg_catalog.length(p_invitation_token) < 32 or pg_catalog.length(p_invitation_token) > 256 then
    raise exception 'invalid_invitation_token' using errcode='22023';
  end if;
  select i.* into v_inv
  from public.benchmark_invitations i
  where i.token_hash=pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_invitation_token,'UTF8'),'sha256'),'hex')
  for update;
  if not found or v_inv.revoked_at is not null or v_inv.responded_at is null
     or v_inv.accepted_at is null or v_inv.response_status <> 'accepted'
     or v_inv.expires_at <= pg_catalog.now() then
    raise exception 'accepted_invitation_required' using errcode='42501';
  end if;
  select ss.participation_status into v_participation_status
  from public.benchmark_study_subjects ss
  where ss.id=v_inv.study_subject_id and ss.owner_id=v_inv.owner_id;
  if v_participation_status not in ('active','completed') then
    raise exception 'accepted_participant_required' using errcode='42501';
  end if;
  v_access_token := pg_catalog.encode(extensions.gen_random_bytes(32),'hex');
  v_expires_at := pg_catalog.now() + interval '30 days';
  insert into public.benchmark_participant_portal_tokens(owner_id,study_subject_id,invitation_id,token_hash,expires_at,revoked_at,last_used_at)
  values(v_inv.owner_id,v_inv.study_subject_id,v_inv.id,
    pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_access_token,'UTF8'),'sha256'),'hex'),
    v_expires_at,null,null)
  on conflict (invitation_id) do update
    set token_hash=excluded.token_hash,expires_at=excluded.expires_at,revoked_at=null,last_used_at=null;
  return pg_catalog.jsonb_build_object('access_token',v_access_token,'expires_at',v_expires_at);
end
$function$;

create or replace function public.benchmark_participant_portal_context(p_access_token text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_ctx record;
  v_metrics jsonb;
begin
  if p_access_token is null or pg_catalog.length(p_access_token) < 32 or pg_catalog.length(p_access_token) > 256 then
    raise exception 'invalid_portal_access_token' using errcode='22023';
  end if;
  select pt.id as portal_token_id,pt.owner_id,pt.study_subject_id,
         ss.study_id,ss.subject_id,ss.participation_status,ss.consent_to_aggregate,
         st.title as study_title,st.status as study_status,st.country_code,
         st.period_start,st.period_end,st.industry_id,
         b.subject_name,b.size_band,b.currency,ind.name as industry_name
    into v_ctx
  from public.benchmark_participant_portal_tokens pt
  join public.benchmark_invitations i on i.id=pt.invitation_id and i.owner_id=pt.owner_id and i.revoked_at is null and i.response_status='accepted'
  join public.benchmark_study_subjects ss on ss.id=pt.study_subject_id and ss.owner_id=pt.owner_id
  join public.benchmark_studies st on st.id=ss.study_id and st.owner_id=ss.owner_id
  join public.benchmark_subjects b on b.id=ss.subject_id and b.owner_id=ss.owner_id
  left join public.benchmark_industries ind on ind.id=st.industry_id
  where pt.token_hash=pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_access_token,'UTF8'),'sha256'),'hex')
    and pt.revoked_at is null and pt.expires_at>pg_catalog.now();
  if not found or v_ctx.participation_status not in ('active','completed') then
    raise exception 'portal_access_invalid_or_expired' using errcode='42501';
  end if;
  if v_ctx.study_status <> 'collecting' then
    raise exception 'study_collection_closed' using errcode='22023';
  end if;
  select coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object('id',m.id,'metric_code',m.metric_code,'name',m.name,
      'category',m.category,'description',m.description,'unit',m.unit,
      'value_type',m.value_type,'direction',m.direction)
    order by m.category,m.name
  ),'[]'::jsonb) into v_metrics
  from public.benchmark_metric_catalog m
  where m.active is true and (m.owner_id is null or m.owner_id=v_ctx.owner_id)
    and m.value_type in ('numeric','percentage','currency','count','duration','score');
  update public.benchmark_participant_portal_tokens set last_used_at=pg_catalog.now()
  where id=v_ctx.portal_token_id;
  return pg_catalog.jsonb_build_object(
    'study_title',v_ctx.study_title,'country_code',v_ctx.country_code,
    'period_start',v_ctx.period_start,'period_end',v_ctx.period_end,
    'industry_name',v_ctx.industry_name,'company_name',v_ctx.subject_name,
    'size_band',v_ctx.size_band,'currency',v_ctx.currency,
    'consent_to_aggregate',v_ctx.consent_to_aggregate,'metrics',v_metrics
  );
end
$function$;

create or replace function public.benchmark_submit_participant_observation(
  p_access_token text,p_metric_id uuid,p_period_start date,p_period_end date,
  p_numeric_value numeric,p_source_title text,p_source_url text
) returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_ctx record;
  v_metric public.benchmark_metric_catalog%rowtype;
  v_observation_id uuid;
  v_title text := pg_catalog.btrim(coalesce(p_source_title,''));
  v_url text := pg_catalog.btrim(coalesce(p_source_url,''));
begin
  if p_access_token is null or pg_catalog.length(p_access_token)<32 or pg_catalog.length(p_access_token)>256 then
    raise exception 'invalid_portal_access_token' using errcode='22023';
  end if;
  if p_metric_id is null or p_period_start is null or p_period_end is null or p_numeric_value is null then
    raise exception 'metric_period_and_numeric_value_required' using errcode='22023';
  end if;
  if p_period_start>p_period_end then raise exception 'invalid_observation_period' using errcode='22023'; end if;
  if v_title='' or pg_catalog.length(v_title)>200 then raise exception 'source_title_required_max_200' using errcode='22023'; end if;
  if v_url !~ '^https?://' or pg_catalog.length(v_url)>2048 then raise exception 'valid_http_source_url_required' using errcode='22023'; end if;

  select pt.id as portal_token_id,pt.owner_id,pt.study_subject_id,
         ss.study_id,ss.participation_status,st.status as study_status,
         st.period_start,st.period_end
    into v_ctx
  from public.benchmark_participant_portal_tokens pt
  join public.benchmark_invitations i on i.id=pt.invitation_id and i.owner_id=pt.owner_id and i.revoked_at is null and i.response_status='accepted'
  join public.benchmark_study_subjects ss on ss.id=pt.study_subject_id and ss.owner_id=pt.owner_id
  join public.benchmark_studies st on st.id=ss.study_id and st.owner_id=ss.owner_id
  where pt.token_hash=pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_access_token,'UTF8'),'sha256'),'hex')
    and pt.revoked_at is null and pt.expires_at>pg_catalog.now()
  for update of pt;
  if not found or v_ctx.participation_status not in ('active','completed') then
    raise exception 'portal_access_invalid_or_expired' using errcode='42501';
  end if;
  if v_ctx.study_status<>'collecting' then raise exception 'study_collection_closed' using errcode='22023'; end if;
  if v_ctx.period_start is not null and p_period_start<v_ctx.period_start then raise exception 'observation_period_before_study' using errcode='23514'; end if;
  if v_ctx.period_end is not null and p_period_end>v_ctx.period_end then raise exception 'observation_period_after_study' using errcode='23514'; end if;

  select * into v_metric from public.benchmark_metric_catalog
  where id=p_metric_id and active is true
    and (owner_id is null or owner_id=v_ctx.owner_id)
    and value_type in ('numeric','percentage','currency','count','duration','score');
  if not found then raise exception 'metric_not_available' using errcode='22023'; end if;

  insert into public.benchmark_observations(
    owner_id,study_subject_id,metric_id,period_start,period_end,numeric_value,
    dimension_key,dimensions,source_title,source_url,source_type,verification_status
  ) values (
    v_ctx.owner_id,v_ctx.study_subject_id,p_metric_id,p_period_start,p_period_end,p_numeric_value,
    '', '{}'::jsonb,v_title,v_url,'participant_portal','unverified'
  ) returning id into v_observation_id;

  update public.benchmark_participant_portal_tokens set last_used_at=pg_catalog.now()
  where id=v_ctx.portal_token_id;
  return pg_catalog.jsonb_build_object('observation_id',v_observation_id,'verification_status','unverified');
end
$function$;

revoke all on function public.benchmark_issue_participant_portal_token(text) from public;
revoke all on function public.benchmark_participant_portal_context(text) from public;
revoke all on function public.benchmark_submit_participant_observation(text,uuid,date,date,numeric,text,text) from public;
grant execute on function public.benchmark_issue_participant_portal_token(text) to anon,authenticated;
grant execute on function public.benchmark_participant_portal_context(text) to anon,authenticated;
grant execute on function public.benchmark_submit_participant_observation(text,uuid,date,date,numeric,text,text) to anon,authenticated;
