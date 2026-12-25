import { createServerSupabaseClient } from "@/lib/supabase";
import type { nextGames, parseCsv } from "./receivers";

// PPR fantasy points each defense allows to QBs/RBs/WRs/TEs, from nflverse's stats_player_week rows
// (one row per player per game, with opponent_team). vs_avg = per game, how many points the position
// group scored above (+) or below (-) what those same players average in their other games.
// Raw stats allowed (yards, receptions, ...) are per game too, keyed by nflverse's own column names.
export const POSITIONS = ["QB", "RB", "WR", "TE"] as const;
export type Position = (typeof POSITIONS)[number];

export const ALLOWED_COLUMNS = [
  ["games", "Games", "Games this defense has played this season."],
  ["ppg", "PPR pts/G allowed", "PPR fantasy points per game this defense allows to the whole position group. Higher is a better matchup."],
  ["ppg_l3", "Last 3", "PPR fantasy points per game allowed over this defense's last 3 games."],
  ["vs_avg", "vs avg/G", "Points per game the players it faced scored above (+) or below (−) their own averages in their other games. Adjusts for the quality of players faced."],
] as const;

export const STAT_COLUMNS = [
  ["attempts", "Pass att", "Pass attempts per game against this defense by the whole position group."],
  ["completions", "Cmp", "Completed passes per game against this defense by the whole position group."],
  ["passing_yards", "Pass yds", "Passing yards per game against this defense by the whole position group."],
  ["passing_tds", "Pass TD", "Passing touchdowns per game against this defense by the whole position group."],
  ["passing_interceptions", "INT", "Interceptions thrown per game against this defense by the whole position group."],
  ["carries", "Rush att", "Rushing attempts per game against this defense by the whole position group."],
  ["rushing_yards", "Rush yds", "Rushing yards per game against this defense by the whole position group."],
  ["rushing_tds", "Rush TD", "Rushing touchdowns per game against this defense by the whole position group."],
  ["targets", "Tgt", "Targets (passes thrown to a player) per game against this defense by the whole position group."],
  ["receptions", "Rec", "Catches per game against this defense by the whole position group."],
  ["receiving_yards", "Rec yds", "Receiving yards per game against this defense by the whole position group."],
  ["receiving_tds", "Rec TD", "Receiving touchdowns per game against this defense by the whole position group."],
] as const;
export type StatKey = (typeof STAT_COLUMNS)[number][0];

const RECEIVING: StatKey[] = ["targets", "receptions", "receiving_yards", "receiving_tds"];
const RUSHING: StatKey[] = ["carries", "rushing_yards", "rushing_tds"];
/** The stats that matter for each position; the page and MCP tool show only these. */
export const POSITION_STATS: Record<Position, StatKey[]> = {
  QB: ["attempts", "completions", "passing_yards", "passing_tds", "passing_interceptions", ...RUSHING],
  RB: [...RUSHING, ...RECEIVING],
  WR: RECEIVING,
  TE: RECEIVING,
};

export type AllowedKey = (typeof ALLOWED_COLUMNS)[number][0] | StatKey;
export type AllowedRow = { team: string; position: Position; next_opp: string | null } & Record<AllowedKey, number | null>;

type Rec = ReturnType<typeof parseCsv>[number];
const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const STAT_KEYS = STAT_COLUMNS.map(([k]) => k);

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
  // `${defense}|${position}|${game_id}` -> points scored, points above the players' own averages, raw stat totals.
  type Cell = { pts: number; delta: number } & Record<StatKey, number>;
  const empty = (): Cell => ({ pts: 0, delta: 0, ...(Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Record<StatKey, number>) });
  const cell = new Map<string, Cell>();
  for (const r of reg) {
    const g = defGames.get(r.opponent_team) ?? new Map<string, number>();
    g.set(r.game_id, Number(r.week));
    defGames.set(r.opponent_team, g);
    if (!POSITIONS.includes(r.position as Position)) continue;
    const key = `${r.opponent_team}|${r.position}|${r.game_id}`;
    const c = cell.get(key) ?? empty();
    const p = player.get(r.player_id)!;
    c.pts += pts(r);
    // A player's only game has no baseline: count the points but no delta.
    if (p.n > 1) c.delta += pts(r) - (p.sum - pts(r)) / (p.n - 1);
    for (const k of STAT_KEYS) c[k] += Number(r[k]) || 0;
    cell.set(key, c);
  }

  const rows: AllowedRow[] = [];
  for (const [team, games] of defGames) {
    const ids = [...games].sort((a, b) => b[1] - a[1]).map(([id]) => id); // newest first
    const opp = next.get(team)?.opp ?? (next.size ? "BYE" : null);
    for (const position of POSITIONS) {
      const per = ids.map((id) => cell.get(`${team}|${position}|${id}`) ?? empty());
      const avg = (xs: number[], d = 1) => (xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length, d) : null);
      // TDs and INTs are fractions of one per game, so they keep 2 decimals.
      const statAvgs = Object.fromEntries(STAT_KEYS.map((k) => [k, avg(per.map((c) => c[k]), /tds|interceptions/.test(k) ? 2 : 1)]));
      rows.push({
        team,
        position,
        next_opp: opp,
        games: ids.length,
        ppg: avg(per.map((c) => c.pts)),
        ppg_l3: avg(per.slice(0, 3).map((c) => c.pts)),
        vs_avg: avg(per.map((c) => c.delta)),
        ...(statAvgs as Record<StatKey, number | null>),
      });
    }
  }
  return rows;
}

export async function loadPositionAllowed() {
  const { data, error } = await createServerSupabaseClient()
    .from("nfl_position_allowed")
    .select(["team", "position", "next_opp", ...ALLOWED_COLUMNS.map(([k]) => k), ...STAT_KEYS, "scraped_at"].join(", "));
  if (error) throw error;
  return data as unknown as (AllowedRow & { scraped_at: string })[];
}
