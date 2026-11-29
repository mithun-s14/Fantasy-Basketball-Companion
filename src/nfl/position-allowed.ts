import { createServerSupabaseClient } from "@/lib/supabase";
import type { nextGames, parseCsv } from "./receivers";

// PPR fantasy points each defense allows to QBs/RBs/WRs/TEs, from nflverse's stats_player_week rows
// (one row per player per game, with opponent_team). vs_avg = per game, how many points the position
// group scored above (+) or below (-) what those same players average in their other games.
export const POSITIONS = ["QB", "RB", "WR", "TE"] as const;
export type Position = (typeof POSITIONS)[number];

export const ALLOWED_COLUMNS = [
  ["games", "Games"],
  ["ppg", "PPR pts/G allowed"],
  ["ppg_l3", "Last 3"],
  ["vs_avg", "vs avg/G"],
] as const;
export type AllowedKey = (typeof ALLOWED_COLUMNS)[number][0];
export type AllowedRow = { team: string; position: Position; next_opp: string | null } & Record<AllowedKey, number | null>;

type Rec = ReturnType<typeof parseCsv>[number];
const round = (n: number) => Math.round(n * 10) / 10;

export function buildPositionAllowed(stats: Rec[], next: ReturnType<typeof nextGames>): AllowedRow[] {
  const reg = stats.filter((r) => r.season_type === "REG");
  const pts = (r: Rec) => Number(r.fantasy_points_ppr) || 0;

  // Each player's season total and game count, for the leave-one-out average.
  const player = new Map<string, { sum: number; n: number }>();
  for (const r of reg) {
    const p = player.get(r.player_id) ?? { sum: 0, n: 0 };
    p.sum += pts(r);
    p.n++;
    player.set(r.player_id, p);
  }

  // defense -> game_id -> week, so games where a position scored nothing still count.
  const defGames = new Map<string, Map<string, number>>();
  // `${defense}|${position}|${game_id}` -> points scored and points above the players' own averages.
  const cell = new Map<string, { pts: number; delta: number }>();
  for (const r of reg) {
    const g = defGames.get(r.opponent_team) ?? new Map<string, number>();
    g.set(r.game_id, Number(r.week));
    defGames.set(r.opponent_team, g);
    if (!POSITIONS.includes(r.position as Position)) continue;
    const key = `${r.opponent_team}|${r.position}|${r.game_id}`;
    const c = cell.get(key) ?? { pts: 0, delta: 0 };
    const p = player.get(r.player_id)!;
    c.pts += pts(r);
    // A player's only game has no baseline: count the points but no delta.
    if (p.n > 1) c.delta += pts(r) - (p.sum - pts(r)) / (p.n - 1);
    cell.set(key, c);
  }

  const rows: AllowedRow[] = [];
  for (const [team, games] of defGames) {
    const ids = [...games].sort((a, b) => b[1] - a[1]).map(([id]) => id); // newest first
    const opp = next.get(team)?.opp ?? (next.size ? "BYE" : null);
    for (const position of POSITIONS) {
      const per = ids.map((id) => cell.get(`${team}|${position}|${id}`) ?? { pts: 0, delta: 0 });
      const avg = (xs: number[]) => (xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
      rows.push({
        team,
        position,
        next_opp: opp,
        games: ids.length,
        ppg: avg(per.map((c) => c.pts)),
        ppg_l3: avg(per.slice(0, 3).map((c) => c.pts)),
        vs_avg: avg(per.map((c) => c.delta)),
      });
    }
  }
  return rows;
}

export async function loadPositionAllowed() {
  const { data, error } = await createServerSupabaseClient()
    .from("nfl_position_allowed")
    .select(["team", "position", "next_opp", ...ALLOWED_COLUMNS.map(([k]) => k), "scraped_at"].join(", "));
  if (error) throw error;
  return data as unknown as (AllowedRow & { scraped_at: string })[];
}
