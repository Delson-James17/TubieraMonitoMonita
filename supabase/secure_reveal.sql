-- Run this in the Supabase SQL editor before deploying the updated frontend.
-- The existing public participant page must not expose assignments or tokens.

alter table public.participants
  add column if not exists reveal_token uuid;

update public.participants
set reveal_token = gen_random_uuid()
where reveal_token is null;

alter table public.participants
  alter column reveal_token set default gen_random_uuid(),
  alter column reveal_token set not null;

create unique index if not exists participants_reveal_token_uidx
  on public.participants (reveal_token);

alter table public.events enable row level security;
alter table public.participants enable row level security;

drop policy if exists secure_events_public_read on public.events;
create policy secure_events_public_read on public.events
  for select to anon using (true);
drop policy if exists secure_events_owner_access on public.events;
create policy secure_events_owner_access on public.events
  for all to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));
drop policy if exists secure_events_owner_scope on public.events;
create policy secure_events_owner_scope on public.events
  as restrictive for all to authenticated
  using (created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists secure_participants_public_read on public.participants;
create policy secure_participants_public_read on public.participants
  for select to anon using (true);
drop policy if exists secure_participants_owner_access on public.participants;
create policy secure_participants_owner_access on public.participants
  for all to authenticated
  using (exists (
    select 1 from public.events e
    where e.id = participants.event_id and e.created_by = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.events e
    where e.id = participants.event_id and e.created_by = (select auth.uid())
  ));
drop policy if exists secure_participants_owner_scope on public.participants;
create policy secure_participants_owner_scope on public.participants
  as restrictive for all to authenticated
  using (exists (
    select 1 from public.events e
    where e.id = participants.event_id and e.created_by = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.events e
    where e.id = participants.event_id and e.created_by = (select auth.uid())
  ));

create or replace function public.reveal_recipient(participant_token uuid)
returns text
language sql
security definer
set search_path = ''
as $$
  select p.assigned_to
  from public.participants as p
  join public.events as e on e.id = p.event_id
  where p.reveal_token = participant_token
    and (e.expires_at is null or e.expires_at > now())
  limit 1;
$$;

revoke all on function public.reveal_recipient(uuid) from public;
grant execute on function public.reveal_recipient(uuid) to anon, authenticated;

-- PostgREST table grants apply to every selected column, so remove the broad
-- grants and add back only the columns each client role needs. Existing RLS
-- policies still decide which rows authenticated organizers can change/read.
revoke select on public.participants from public, anon, authenticated;
revoke insert, update, delete on public.participants from public, anon;
grant select (id, event_id, name) on public.participants to anon;
grant select (id, event_id, name, assigned_to, reveal_token)
  on public.participants to authenticated;

grant insert (event_id, name, assigned_to, reveal_token)
  on public.participants to authenticated;
grant update (assigned_to) on public.participants to authenticated;
grant delete on public.participants to authenticated;

-- The browser's existing organizer actions also need these event operations.
grant insert (title, created_by, expires_at) on public.events to authenticated;
grant select (id, title, created_at, expires_at, created_by)
  on public.events to authenticated;
grant update (title) on public.events to authenticated;
grant delete on public.events to authenticated;
grant select (id, title, expires_at) on public.events to anon;
revoke insert, update, delete on public.events from public, anon;

