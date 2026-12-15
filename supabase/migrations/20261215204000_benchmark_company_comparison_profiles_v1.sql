create table if not exists public.benchmark_subject_profiles (
  subject_id uuid primary key,
  owner_id uuid not null,
  legal_form text,
  website_url text,
  founded_year integer,
  city text,
  region text,
  employee_count integer,
  annual_revenue numeric(20,2),
  revenue_currency character(3),
  revenue_fiscal_year integer,
  revenue_band text,
  operating_capacity numeric(20,4),
  capacity_unit text,
  business_model text,
  customer_segment text,
  fiscal_year_end_month integer,
  reporting_period_type text not null default 'calendar_year',
  profile_source text not null default 'self_declared',
  profile_verified_at timestamptz,
  profile_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint benchmark_subject_profiles_owner_fk foreign key (subject_id, owner_id)
    references public.benchmark_subjects(id, owner_id) on delete cascade,
  constraint benchmark_subject_profiles_founded_year_check check (founded_year is null or founded_year between 1800 and extract(year from now())::integer),
  constraint benchmark_subject_profiles_employee_count_check check (employee_count is null or employee_count >= 0),
  constraint benchmark_subject_profiles_revenue_check check (annual_revenue is null or annual_revenue >= 0),
  constraint benchmark_subject_profiles_revenue_currency_check check (revenue_currency is null or revenue_currency ~ '^[A-Z]{3}$'),
  constraint benchmark_subject_profiles_revenue_year_check check (revenue_fiscal_year is null or revenue_fiscal_year between 2000 and extract(year from now())::integer + 1),
  constraint benchmark_subject_profiles_revenue_band_check check (revenue_band is null or revenue_band in ('under_1m','1m_5m','5m_20m','20m_100m','100m_500m','over_500m')),
  constraint benchmark_subject_profiles_capacity_check check (operating_capacity is null or operating_capacity >= 0),
  constraint benchmark_subject_profiles_fiscal_month_check check (fiscal_year_end_month is null or fiscal_year_end_month between 1 and 12),
  constraint benchmark_subject_profiles_period_check check (reporting_period_type in ('calendar_year','fiscal_year','quarterly','monthly')),
  constraint benchmark_subject_profiles_source_check check (profile_source in ('self_declared','document_verified','public_source','admin_verified'))
);

create index if not exists benchmark_subject_profiles_owner_idx on public.benchmark_subject_profiles(owner_id);
alter table public.benchmark_subject_profiles enable row level security;

create policy benchmark_subject_profiles_select_own on public.benchmark_subject_profiles
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy benchmark_subject_profiles_insert_own on public.benchmark_subject_profiles
  for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy benchmark_subject_profiles_update_own on public.benchmark_subject_profiles
  for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy benchmark_subject_profiles_delete_own on public.benchmark_subject_profiles
  for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, update, delete on public.benchmark_subject_profiles to authenticated;

create or replace function public.benchmark_subject_profile_readiness(p_subject_id uuid)
returns table(subject_id uuid, profile_exists boolean, profile_completion_pct integer, comparison_dimensions jsonb, missing_dimensions text[], compatible_for_comparison boolean)
language sql stable security invoker set search_path = ''
as $$
  with base as (
    select s.id, s.industry_id, s.country_code, s.size_band, p.city, p.region,
           p.employee_count, p.annual_revenue, p.revenue_band, p.operating_capacity,
           p.capacity_unit, p.reporting_period_type
    from public.benchmark_subjects s
    left join public.benchmark_subject_profiles p on p.subject_id=s.id and p.owner_id=s.owner_id
    where s.id=p_subject_id and s.owner_id=(select auth.uid())
  ), dimensions as (
    select *, array_remove(array[
      case when industry_id is null then 'industry' end,
      case when country_code is null then 'country' end,
      case when size_band is null then 'company_size' end,
      case when coalesce(revenue_band,case when annual_revenue is not null then 'provided' end) is null then 'revenue_band' end,
      case when coalesce(region,city) is null then 'geography' end,
      case when reporting_period_type is null then 'reporting_period' end
    ],null) as missing from base
  )
  select id,
    (city is not null or region is not null or employee_count is not null or annual_revenue is not null or operating_capacity is not null),
    greatest(0,100-(cardinality(missing)*100/6))::integer,
    jsonb_build_object('industry_id',industry_id,'country_code',country_code,'region',region,'city',city,
      'size_band',size_band,'employee_count',employee_count,'revenue_band',revenue_band,
      'annual_revenue_provided',annual_revenue is not null,'operating_capacity_provided',operating_capacity is not null,
      'capacity_unit',capacity_unit,'reporting_period_type',reporting_period_type),
    missing, cardinality(missing)=0
  from dimensions;
$$;
revoke all on function public.benchmark_subject_profile_readiness(uuid) from public,anon;
grant execute on function public.benchmark_subject_profile_readiness(uuid) to authenticated;
