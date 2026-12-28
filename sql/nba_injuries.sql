-- Injuries users enter by hand for the Matchup page (/matchup): games a player
-- misses are left out of the projection. One row per user and player, so an
-- injury follows the player across the user's roster and every saved opponent.

create table if not exists public.nba_injuries (
  user_id     uuid not null references auth.users on delete cascade,
  player_name text not null, -- lowercased, see playerKey() in src/nba/injuries.ts
  injury      text not null check (char_length(injury) between 1 and 80),
  out_from    date not null,
  returns_on  date check (returns_on > out_from), -- first day back; null = no return date
  primary key (user_id, player_name)
);

alter table public.nba_injuries enable row level security;
drop policy if exists "nba_injuries owner" on public.nba_injuries;
create policy "nba_injuries owner" on public.nba_injuries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

notify pgrst, 'reload schema';
