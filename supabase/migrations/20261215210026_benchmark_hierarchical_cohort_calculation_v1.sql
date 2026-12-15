-- Keep study-level calculations aligned with the hierarchical industry taxonomy.
-- Applied to Supabase as 20261215210026_benchmark_hierarchical_cohort_calculation_v1.

do $migration$
declare
  v_definition text;
  v_original text;
begin
  v_definition := pg_catalog.pg_get_functiondef('public.benchmark_calculate_study(uuid,boolean)'::regprocedure);
  v_original := v_definition;
  v_definition := pg_catalog.replace(
    v_definition,
    'and (v_study.industry_id is null or s.industry_id=v_study.industry_id)',
    'and (v_study.industry_id is null or public.benchmark_industry_scope_matches(s.industry_id,v_study.industry_id))'
  );
  if v_definition = v_original then
    raise exception 'benchmark_calculate_study_industry_filter_not_found';
  end if;
  execute v_definition;

  v_definition := pg_catalog.pg_get_functiondef('public.benchmark_score_study(uuid)'::regprocedure);
  v_original := v_definition;
  v_definition := pg_catalog.replace(
    v_definition,
    'and (v_study.industry_id is null or s.industry_id=v_study.industry_id)',
    'and (v_study.industry_id is null or public.benchmark_industry_scope_matches(s.industry_id,v_study.industry_id))'
  );
  v_definition := pg_catalog.replace(
    v_definition,
    'count(*)::integer peer_count',
    'count(distinct subject_id)::integer peer_count'
  );
  if v_definition = v_original then
    raise exception 'benchmark_score_study_industry_filter_not_found';
  end if;
  execute v_definition;
end
$migration$;

comment on function public.benchmark_calculate_study(uuid,boolean) is
'GENESIS Benchmark aggregation engine. Uses hierarchical industry matching; only verified observations from consented active/completed participants; enforces minimum cohort privacy threshold.';
comment on function public.benchmark_score_study(uuid) is
'GENESIS Benchmark scoring engine. Uses hierarchical industry matching and distinct company counts for cohort thresholds.';
