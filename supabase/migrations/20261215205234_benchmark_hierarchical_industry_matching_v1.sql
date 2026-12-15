create or replace function public.benchmark_industry_scope_matches(p_company_industry_id uuid,p_study_industry_id uuid)
returns boolean language sql stable security invoker set search_path=''
as $$
with recursive ancestry(id,parent_id) as (
 select i.id,i.parent_id from public.benchmark_industries i where i.id=p_company_industry_id and i.active
 union all
 select parent.id,parent.parent_id from public.benchmark_industries parent
 join ancestry child on child.parent_id=parent.id where parent.active
)
select exists(select 1 from ancestry where id=p_study_industry_id);
$$;
revoke all on function public.benchmark_industry_scope_matches(uuid,uuid) from public,anon;
grant execute on function public.benchmark_industry_scope_matches(uuid,uuid) to authenticated;

create or replace function public.benchmark_add_pilot_participant_v2(
 p_program_id uuid,p_existing_subject_id uuid,p_subject_name text,p_legal_name text,
 p_contact_name text,p_contact_email text,p_size_band text default 'small'
)
returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare
 v_uid uuid:=(select auth.uid()); v_program public.pilot_programs%rowtype;
 v_study public.benchmark_studies%rowtype; v_subject public.benchmark_subjects%rowtype;
 v_subject_id uuid; v_study_subject_id uuid; v_invitation jsonb;
 v_email text:=pg_catalog.lower(pg_catalog.btrim(coalesce(p_contact_email,'')));
 v_name text:=pg_catalog.btrim(coalesce(p_subject_name,''));
 v_legal text:=nullif(pg_catalog.btrim(coalesce(p_legal_name,'')),'');
 v_contact text:=pg_catalog.btrim(coalesce(p_contact_name,''));
begin
 if v_uid is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if v_contact='' or pg_catalog.length(v_contact)>120 then raise exception 'contact_name_required_max_120' using errcode='22023'; end if;
 if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or pg_catalog.length(v_email)>254 then raise exception 'valid_contact_email_required' using errcode='22023'; end if;
 select * into v_program from public.pilot_programs where id=p_program_id and owner_id=v_uid for update;
 if not found then raise exception 'pilot_program_not_found_or_access_denied' using errcode='42501'; end if;
 select * into v_study from public.benchmark_studies where id=v_program.study_id and owner_id=v_uid;
 if not found or v_study.status not in ('draft','collecting') then raise exception 'pilot_study_not_open' using errcode='22023'; end if;
 if exists(select 1 from public.benchmark_study_subjects ss join public.benchmark_invitations i on i.study_subject_id=ss.id and i.owner_id=ss.owner_id
  where ss.study_id=v_study.id and ss.owner_id=v_uid and i.invitee_email=v_email and i.revoked_at is null and i.responded_at is null) then
  raise exception 'company_contact_already_invited' using errcode='23505';
 end if;
 if p_existing_subject_id is not null then
  select * into v_subject from public.benchmark_subjects where id=p_existing_subject_id and owner_id=v_uid and subject_type='company';
  if not found then raise exception 'company_profile_not_found_or_access_denied' using errcode='42501'; end if;
  if not public.benchmark_industry_scope_matches(v_subject.industry_id,v_study.industry_id) then raise exception 'company_activity_does_not_match_study' using errcode='22023'; end if;
  if v_subject.country_code is distinct from v_study.country_code then raise exception 'company_country_does_not_match_study' using errcode='22023'; end if;
  if not exists(select 1 from public.benchmark_subject_profiles p where p.subject_id=v_subject.id and p.owner_id=v_uid) then raise exception 'company_profile_details_required' using errcode='22023'; end if;
  v_subject_id:=v_subject.id;
 else
  if v_name='' or pg_catalog.length(v_name)>160 then raise exception 'company_name_required_max_160' using errcode='22023'; end if;
  if v_legal is not null and pg_catalog.length(v_legal)>200 then raise exception 'legal_name_max_200' using errcode='22023'; end if;
  if p_size_band is null or p_size_band not in ('micro','small','medium','large','enterprise') then raise exception 'invalid_company_size_band' using errcode='22023'; end if;
  insert into public.benchmark_subjects(owner_id,subject_name,legal_name,subject_type,country_code,industry_id,size_band,currency,metadata)
  values(v_uid,v_name,v_legal,'company',coalesce(v_study.country_code,'MA'),v_study.industry_id,p_size_band,
   case coalesce(v_study.country_code,'MA') when 'MA' then 'MAD' else 'USD' end,
   pg_catalog.jsonb_build_object('pilot_program',true,'contact_name',v_contact,'contact_email',v_email,'profile_completion_required',true))
  returning id into v_subject_id;
 end if;
 insert into public.benchmark_study_subjects(owner_id,study_id,subject_id,participant_role,participation_status,consent_to_aggregate)
 values(v_uid,v_study.id,v_subject_id,'peer','invited',false) returning id into v_study_subject_id;
 v_invitation:=public.benchmark_create_invitation(v_study_subject_id,v_email,14);
 return pg_catalog.jsonb_build_object('subject_id',v_subject_id,'study_subject_id',v_study_subject_id,'invitation',v_invitation,'reused_company_profile',p_existing_subject_id is not null);
end
$function$;
revoke all on function public.benchmark_add_pilot_participant_v2(uuid,uuid,text,text,text,text,text) from public,anon;
grant execute on function public.benchmark_add_pilot_participant_v2(uuid,uuid,text,text,text,text,text) to authenticated;

create or replace function public.benchmark_study_comparison_eligibility(p_study_id uuid)
returns table(study_subject_id uuid,subject_id uuid,subject_name text,participation_status text,consent_to_aggregate boolean,
 profile_completion_pct integer,compatible_for_comparison boolean,eligibility_reasons text[],comparison_dimensions jsonb)
language sql stable security invoker set search_path=''
as $$
select ss.id,s.id,s.subject_name,ss.participation_status,ss.consent_to_aggregate,coalesce(r.profile_completion_pct,0),
 (ss.participation_status in ('active','completed') and ss.consent_to_aggregate
  and public.benchmark_industry_scope_matches(s.industry_id,st.industry_id)
  and s.country_code is not distinct from st.country_code and s.size_band is not null and coalesce(r.compatible_for_comparison,false)),
 array_remove(array[
  case when ss.participation_status not in ('active','completed') then 'participation_not_accepted' end,
  case when not ss.consent_to_aggregate then 'aggregation_consent_missing' end,
  case when not public.benchmark_industry_scope_matches(s.industry_id,st.industry_id) then 'industry_mismatch' end,
  case when s.country_code is distinct from st.country_code then 'country_mismatch' end,
  case when s.size_band is null then 'company_size_missing' end,
  case when r.subject_id is null then 'company_profile_missing' end,
  case when r.subject_id is not null and not r.compatible_for_comparison then 'profile_dimensions_incomplete' end
 ],null),coalesce(r.comparison_dimensions,'{}'::jsonb)
from public.benchmark_studies st
join public.benchmark_study_subjects ss on ss.study_id=st.id and ss.owner_id=st.owner_id
join public.benchmark_subjects s on s.id=ss.subject_id and s.owner_id=ss.owner_id
left join lateral public.benchmark_subject_profile_readiness(s.id) r on true
where st.id=p_study_id and st.owner_id=(select auth.uid())
order by s.subject_name;
$$;
revoke all on function public.benchmark_study_comparison_eligibility(uuid) from public,anon;
grant execute on function public.benchmark_study_comparison_eligibility(uuid) to authenticated;
