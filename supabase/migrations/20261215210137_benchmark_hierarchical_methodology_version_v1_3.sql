-- Version the hierarchical cohort-matching methodology explicitly.
-- Applied to Supabase as 20261215210137_benchmark_hierarchical_methodology_version_v1_3.

do $migration$
declare
  v_definition text;
begin
  v_definition := pg_catalog.pg_get_functiondef('public.benchmark_calculate_study(uuid,boolean)'::regprocedure);
  v_definition := pg_catalog.replace(v_definition, $old$'1.2'$old$, $new$'1.3'$new$);
  execute v_definition;

  v_definition := pg_catalog.pg_get_functiondef('public.benchmark_score_study(uuid)'::regprocedure);
  v_definition := pg_catalog.replace(v_definition, $old$'1.1'$old$, $new$'1.2'$new$);
  execute v_definition;

  v_definition := pg_catalog.pg_get_functiondef('public.benchmark_generate_report(uuid,text)'::regprocedure);
  v_definition := pg_catalog.replace(v_definition, $old$'aggregation_methodology_version','1.1'$old$, $new$'aggregation_methodology_version','1.3'$new$);
  v_definition := pg_catalog.replace(v_definition, $old$'scoring_methodology_version','1.0'$old$, $new$'scoring_methodology_version','1.2'$new$);
  execute v_definition;
end
$migration$;
