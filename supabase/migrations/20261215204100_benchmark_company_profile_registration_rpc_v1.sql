create or replace function public.benchmark_save_company_profile(
  p_subject_id uuid,p_subject_name text,p_legal_name text,p_industry_id uuid,p_country_code text,
  p_region text,p_city text,p_size_band text,p_currency text,p_employee_count integer,p_revenue_band text,
  p_annual_revenue numeric,p_revenue_currency text,p_revenue_fiscal_year integer,p_operating_capacity numeric,
  p_capacity_unit text,p_business_model text,p_website_url text,p_founded_year integer
)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare v_owner_id uuid := (select auth.uid()); v_subject_id uuid;
begin
  if v_owner_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if nullif(btrim(p_subject_name),'') is null then raise exception 'Company name is required' using errcode='22023'; end if;
  if p_country_code is not null and p_country_code !~ '^[A-Z]{2}$' then raise exception 'Country code must be ISO alpha-2 uppercase' using errcode='22023'; end if;
  if p_currency is not null and p_currency !~ '^[A-Z]{3}$' then raise exception 'Currency must be ISO alpha-3 uppercase' using errcode='22023'; end if;
  if p_subject_id is null then
    insert into public.benchmark_subjects(owner_id,subject_name,legal_name,subject_type,country_code,region,industry_id,size_band,currency,consent_to_aggregate)
    values(v_owner_id,btrim(p_subject_name),nullif(btrim(p_legal_name),''),'company',p_country_code,nullif(btrim(p_region),''),p_industry_id,p_size_band,coalesce(p_currency,'MAD'),false)
    returning id into v_subject_id;
  else
    update public.benchmark_subjects set subject_name=btrim(p_subject_name),legal_name=nullif(btrim(p_legal_name),''),
      country_code=p_country_code,region=nullif(btrim(p_region),''),industry_id=p_industry_id,size_band=p_size_band,
      currency=coalesce(p_currency,'MAD'),updated_at=now()
    where id=p_subject_id and owner_id=v_owner_id returning id into v_subject_id;
    if v_subject_id is null then raise exception 'Company not found or access denied' using errcode='42501'; end if;
  end if;
  insert into public.benchmark_subject_profiles(subject_id,owner_id,city,region,employee_count,annual_revenue,revenue_currency,
    revenue_fiscal_year,revenue_band,operating_capacity,capacity_unit,business_model,website_url,founded_year,profile_source,updated_at)
  values(v_subject_id,v_owner_id,nullif(btrim(p_city),''),nullif(btrim(p_region),''),p_employee_count,p_annual_revenue,
    p_revenue_currency,p_revenue_fiscal_year,p_revenue_band,p_operating_capacity,nullif(btrim(p_capacity_unit),''),
    nullif(btrim(p_business_model),''),nullif(btrim(p_website_url),''),p_founded_year,'self_declared',now())
  on conflict(subject_id) do update set owner_id=excluded.owner_id,city=excluded.city,region=excluded.region,
    employee_count=excluded.employee_count,annual_revenue=excluded.annual_revenue,revenue_currency=excluded.revenue_currency,
    revenue_fiscal_year=excluded.revenue_fiscal_year,revenue_band=excluded.revenue_band,operating_capacity=excluded.operating_capacity,
    capacity_unit=excluded.capacity_unit,business_model=excluded.business_model,website_url=excluded.website_url,
    founded_year=excluded.founded_year,profile_source='self_declared',profile_verified_at=null,updated_at=now();
  return v_subject_id;
end;
$$;
revoke all on function public.benchmark_save_company_profile(uuid,text,text,uuid,text,text,text,text,text,integer,text,numeric,text,integer,numeric,text,text,text,integer) from public,anon;
grant execute on function public.benchmark_save_company_profile(uuid,text,text,uuid,text,text,text,text,text,integer,text,numeric,text,integer,numeric,text,text,text,integer) to authenticated;
