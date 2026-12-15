alter table public.pilot_programs
  drop constraint if exists pilot_programs_target_companies_check;
alter table public.pilot_programs
  add constraint pilot_programs_target_companies_check
  check (target_companies between 10 and 100);

revoke all on table public.pilot_programs from public, anon, authenticated;
grant select, insert, update, delete on table public.pilot_programs to authenticated;
revoke all on table public.pilot_consent_records from public, anon, authenticated;
grant select on table public.pilot_consent_records to authenticated;
