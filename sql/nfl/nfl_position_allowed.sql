-- PPR fantasy points each defense allows to QBs/RBs/WRs/TEs this regular season, from nflverse
-- stats_player_week. Filled by npm run nfl:scrape-receivers; each scrape replaces the table.
-- Run by hand in the Supabase SQL editor: this repo has no migration tool.

create table if not exists public.nfl_position_allowed (
  team       text not null,               -- defense, nflverse code, e.g. 'BAL'
  position   text not null,               -- QB | RB | WR | TE
  next_opp   text,                        -- offense this defense faces next ('@' = away), or 'BYE'
  games      double precision,
  ppg        double precision,            -- PPR points/game the position group scored vs this defense
  ppg_l3     double precision,            -- same, last 3 games
  vs_avg     double precision,            -- per game, points above (+) / below (-) those players' own averages
  scraped_at timestamptz not null default now(),
  primary key (team, position)
);

-- Server-side writes only (service role bypasses RLS).
alter table public.nfl_position_allowed enable row level security;
