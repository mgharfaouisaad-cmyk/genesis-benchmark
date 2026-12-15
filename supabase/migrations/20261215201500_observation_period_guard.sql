-- Enforce the study's declared reporting period at database level.
-- This protects data integrity even when observations are inserted outside the web UI.

create or replace function public.benchmark_guard_observation_study_period()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_period_start date;
  v_period_end date;
begin
  select s.period_start, s.period_end
    into v_period_start, v_period_end
  from public.benchmark_study_subjects ss
  join public.benchmark_studies s
    on s.id = ss.study_id and s.owner_id = ss.owner_id
  where ss.id = new.study_subject_id
    and ss.owner_id = new.owner_id;

  if not found then
    raise exception 'observation_participant_study_not_found' using errcode='23503';
  end if;
  if v_period_start is not null and new.period_start < v_period_start then
    raise exception 'observation_period_before_study' using errcode='23514';
  end if;
  if v_period_end is not null and new.period_end > v_period_end then
    raise exception 'observation_period_after_study' using errcode='23514';
  end if;
  return new;
end
$function$;

drop trigger if exists benchmark_observation_study_period_guard on public.benchmark_observations;
create trigger benchmark_observation_study_period_guard
before insert or update of study_subject_id, owner_id, period_start, period_end
on public.benchmark_observations
for each row execute function public.benchmark_guard_observation_study_period();
