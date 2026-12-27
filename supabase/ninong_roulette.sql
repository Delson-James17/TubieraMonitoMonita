-- Run in the Supabase SQL editor before deploying the Ninong Roulette pages.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.roulette_contests (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  slug text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  created_at timestamptz not null default now()
);
create table if not exists public.roulette_prizes (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.roulette_contests(id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 80),
  color text not null default '#d7b565',
  position integer not null,
  unique (contest_id, position), unique (id, contest_id)
);
create table if not exists public.roulette_people (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null references public.roulette_contests(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  access_token uuid not null unique default gen_random_uuid(),
  unique (contest_id, name), unique (id, contest_id)
);
create table if not exists public.roulette_assignments (
  id uuid primary key default gen_random_uuid(),
  contest_id uuid not null,
  person_id uuid not null,
  attempt_no integer not null check (attempt_no > 0),
  prize_id uuid not null,
  unique (person_id, attempt_no),
  foreign key (person_id, contest_id) references public.roulette_people(id, contest_id) on delete cascade,
  foreign key (prize_id, contest_id) references public.roulette_prizes(id, contest_id) on delete cascade
);
create table if not exists public.roulette_spins (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null unique references public.roulette_assignments(id) on delete cascade,
  person_id uuid not null references public.roulette_people(id) on delete cascade,
  prize_id uuid not null references public.roulette_prizes(id),
  spun_at timestamptz not null default now()
);

alter table public.roulette_contests enable row level security;
alter table public.roulette_prizes enable row level security;
alter table public.roulette_people enable row level security;
alter table public.roulette_assignments enable row level security;
alter table public.roulette_spins enable row level security;

drop policy if exists roulette_contest_owner on public.roulette_contests;
create policy roulette_contest_owner on public.roulette_contests for all to authenticated using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
drop policy if exists roulette_prize_owner on public.roulette_prizes;
create policy roulette_prize_owner on public.roulette_prizes for all to authenticated using (exists (select 1 from public.roulette_contests c where c.id = contest_id and c.created_by = (select auth.uid()))) with check (exists (select 1 from public.roulette_contests c where c.id = contest_id and c.created_by = (select auth.uid())));
drop policy if exists roulette_people_owner on public.roulette_people;
create policy roulette_people_owner on public.roulette_people for all to authenticated using (exists (select 1 from public.roulette_contests c where c.id = contest_id and c.created_by = (select auth.uid()))) with check (exists (select 1 from public.roulette_contests c where c.id = contest_id and c.created_by = (select auth.uid())));
drop policy if exists roulette_assignment_owner on public.roulette_assignments;
create policy roulette_assignment_owner on public.roulette_assignments for all to authenticated using (exists (select 1 from public.roulette_contests c where c.id = contest_id and c.created_by = (select auth.uid()))) with check (exists (select 1 from public.roulette_contests c where c.id = contest_id and c.created_by = (select auth.uid())));
drop policy if exists roulette_spin_owner on public.roulette_spins;
create policy roulette_spin_owner on public.roulette_spins for select to authenticated using (exists (select 1 from public.roulette_people p join public.roulette_contests c on c.id = p.contest_id where p.id = person_id and c.created_by = (select auth.uid())));

grant select, insert, update, delete on public.roulette_contests, public.roulette_prizes, public.roulette_people, public.roulette_assignments to authenticated;
grant select on public.roulette_spins to authenticated;
revoke all on public.roulette_contests, public.roulette_prizes, public.roulette_people, public.roulette_assignments, public.roulette_spins from anon, public;

create or replace function public.roulette_public_state(participant_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.roulette_people; c public.roulette_contests; result jsonb;
begin
  select * into p from public.roulette_people where access_token = participant_token;
  if not found then raise exception 'This private roulette link is invalid.'; end if;
  select * into c from public.roulette_contests where id = p.contest_id;
  select jsonb_build_object(
    'title', c.title, 'name', p.name,
    'prizes', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'label', r.label, 'color', r.color, 'position', r.position) order by r.position), '[]'::jsonb) from public.roulette_prizes r where r.contest_id = c.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('attempt', s.attempt_no, 'label', r.label, 'spun_at', s.spun_at) order by s.attempt_no), '[]'::jsonb) from public.roulette_spins h join public.roulette_assignments s on s.id = h.assignment_id join public.roulette_prizes r on r.id = h.prize_id where h.person_id = p.id),
    'remaining', (select count(*) from public.roulette_assignments a where a.person_id = p.id and not exists(select 1 from public.roulette_spins h where h.assignment_id = a.id))
  ) into result;
  return result;
end $$;

create or replace function public.roulette_spin(participant_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.roulette_people; a public.roulette_assignments; r public.roulette_prizes; result jsonb;
begin
  select * into p from public.roulette_people where access_token = participant_token for update;
  if not found then raise exception 'This private roulette link is invalid.'; end if;
  select * into a from public.roulette_assignments x where x.person_id = p.id and not exists(select 1 from public.roulette_spins h where h.assignment_id = x.id) order by x.attempt_no limit 1;
  if not found then raise exception 'You have used all your roulette attempts.'; end if;
  select * into r from public.roulette_prizes where id = a.prize_id;
  insert into public.roulette_spins(assignment_id, person_id, prize_id) values (a.id, p.id, r.id);
  select jsonb_build_object('name', p.name, 'attempt', a.attempt_no, 'prize', r.label, 'prize_id', r.id, 'position', r.position) into result;
  return result;
end $$;

revoke all on function public.roulette_public_state(uuid) from public;
revoke all on function public.roulette_spin(uuid) from public;
grant execute on function public.roulette_public_state(uuid), public.roulette_spin(uuid) to anon, authenticated;
