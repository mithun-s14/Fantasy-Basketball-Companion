export interface Game {
  game_date: string; // YYYY-MM-DD
  home_team: string;
  away_team: string;
}

export interface RosterPlayer {
  id: string;          // UUID
  player_name: string;
  nba_team: string;
  created_at: string;  // ISO 8601
  // user_id intentionally omitted — not needed client-side
}

export interface PlayerStats {
  id: string;
  player_name: string;
  nba_team: string;
  stat_type: 'season' | 'last10';
  season: string; // e.g. '2025-26'
  gp: number | null;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  three_pm: number;
  fgm: number;
  fga: number;
  ftm: number;
  fta: number;
  updated_at: string;
}

/** A saved opponent; their players are OpponentPlayer rows. */
export interface Opponent {
  id: string;
  name: string;
}

export interface OpponentPlayer {
  id: string;
  player_name: string;
  nba_team: string;
  created_at: string;
}
