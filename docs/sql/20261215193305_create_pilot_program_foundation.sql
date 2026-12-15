create table public.pilot_programs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  study_id uuid not null,
  target_companies integer not null default 10 check (target_companies between 2 and 100),
  consent_version text not null default 'pilot-consent-v1-2026-12',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pilot_programs_id_owner_id_key unique (id, owner_id),
  constraint pilot_programs_study_owner_fk
    foreign key (study_id, owner_id)
    references public.benchmark_studies(id, owner_id) on delete cascade,
  constraint pilot_programs_study_id_key unique (study_id)
);

create table public.pilot_consent_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid not null,
  study_subject_id uuid not null,
  invitation_id uuid not null references public.benchmark_invitations(id) on delete cascade,
  invitee_email text not null,
  consent_version text not null,
  participation_accepted boolean not null,
  aggregate_consent boolean not null default false,
  response_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint pilot_consent_records_invitation_key unique (invitation_id),
  constraint pilot_consent_records_program_owner_fk
    foreign key (program_id, owner_id)
    references public.pilot_programs(id, owner_id) on delete cascade,
  constraint pilot_consent_records_subject_owner_fk
    foreign key (study_subject_id, owner_id)
    references public.benchmark_study_subjects(id, owner_id) on delete cascade,
  constraint pilot_consent_records_email_lowercase
    check (invitee_email = lower(btrim(invitee_email)))
);

alter table public.pilot_programs enable row level security;
alter table public.pilot_consent_records enable row level security;

create policy "pilot_programs_select_owner"
  on public.pilot_programs for select to authenticated
  using ((select auth.uid()) is not null and owner_id = (select auth.uid()));
create policy "pilot_programs_insert_owner"
  on public.pilot_programs for insert to authenticated
  with check ((select auth.uid()) is not null and owner_id = (select auth.uid()));
create policy "pilot_programs_update_owner"
  on public.pilot_programs for update to authenticated
  using ((select auth.uid()) is not null and owner_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and owner_id = (select auth.uid()));
create policy "pilot_programs_delete_owner"
  on public.pilot_programs for delete to authenticated
  using ((select auth.uid()) is not null and owner_id = (select auth.uid()));

create policy "pilot_consent_records_select_owner"
  on public.pilot_consent_records for select to authenticated
  using ((select auth.uid()) is not null and owner_id = (select auth.uid()));

grant select, insert, update, delete on public.pilot_programs to authenticated;
grant select on public.pilot_consent_records to authenticated;
revoke all on public.pilot_programs, public.pilot_consent_records from anon;

create or replace function public.pilot_capture_invitation_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.responded_at is null and new.responded_at is not null then
    insert into public.pilot_consent_records (
      owner_id, program_id, study_subject_id, invitation_id, invitee_email,
      consent_version, participation_accepted, aggregate_consent, response_at
    )
    select
      new.owner_id, p.id, ss.id, new.id, new.invitee_email,
      p.consent_version, new.response_status = 'accepted',
      (new.response_status = 'accepted' and ss.consent_to_aggregate),
      new.responded_at
    from public.pilot_programs p
    join public.benchmark_study_subjects ss
      on ss.study_id = p.study_id and ss.owner_id = p.owner_id
    where p.study_id = ss.study_id
      and p.owner_id = new.owner_id
      and ss.id = new.study_subject_id
    on conflict (invitation_id) do nothing;
  end if;
  return new;
end;
$function$;

revoke all on function public.pilot_capture_invitation_consent() from public, anon, authenticated;

create trigger pilot_capture_invitation_consent
after update of responded_at on public.benchmark_invitations
for each row
execute function public.pilot_capture_invitation_consent();
