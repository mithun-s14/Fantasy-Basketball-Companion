-- Saved opponents for the Matchup page (/matchup): each named opponent keeps its
-- own roster in opponent_players, so it can be reused in a later week.
-- Run by hand in the Supabase SQL editor BEFORE deploying the code that uses it.

create table if not exists public.opponents (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id) -- target of the opponent_players foreign key below
);

alter table public.opponents enable row level security;
drop policy if exists "opponents owner" on public.opponents;
create policy "opponents owner" on public.opponents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- opponent_players used to hold a single unnamed roster per user, so the same
-- player could not be on two opponents. Drop that uniqueness, whatever it is called.
do $$
declare r record;
begin
  for r in
    select i.indexrelid::regclass as idx, c.conname
    from pg_index i
    left join pg_constraint c on c.conindid = i.indexrelid and c.contype = 'u'
    where i.indrelid = 'public.opponent_players'::regclass and i.indisunique and not i.indisprimary
  loop
    if r.conname is not null then
      execute format('alter table public.opponent_players drop constraint %I', r.conname);
    else
      execute format('drop index %s', r.idx);
    end if;
  end loop;
end $$;

-- No backfill: the table was empty when this was written. If it no longer is, the
-- "not null" fails here and nothing is lost.
alter table public.opponent_players add column if not exists opponent_id uuid not null;

-- Including user_id means a row can only point at an opponent its own user saved.
alter table public.opponent_players drop constraint if exists opponent_players_opponent_fkey;
alter table public.opponent_players
  add constraint opponent_players_opponent_fkey
  foreign key (opponent_id, user_id) references public.opponents (id, user_id) on delete cascade;
alter table public.opponent_players
  add constraint opponent_players_opponent_id_player_name_key unique (opponent_id, player_name);

alter table public.opponent_players enable row level security;
drop policy if exists "opponent_players owner" on public.opponent_players;
create policy "opponent_players owner" on public.opponent_players
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

notify pgrst, 'reload schema';
