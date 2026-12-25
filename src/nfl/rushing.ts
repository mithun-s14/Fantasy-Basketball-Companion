import * as cheerio from "cheerio";
import { createServerSupabaseClient } from "@/lib/supabase";
import { RAZZ_TO_NFLVERSE, type nextGames } from "./receivers";

// Razzball's RB zone vs gap carries, and what each defense allows on zone vs gap runs.
// Razzball's own "Next Opponent" column lags a week, so the matchup comes from nflverse's schedule (nextGames).
export const RUSHERS_URL = "https://football.razzball.com/zonevsgap/";
export const RUSH_DEFENSE_URL = "https://football.razzball.com/defensezonevsgap/";

export const RUSH_COLUMNS = [
  ["games", "Games", "Games played this season."],
  ["zone_att", "Zone att", "Carries on zone runs this season. Linemen block an area and the back picks the hole."],
  ["zone_pct", "Zone %", "Share of the player's carries that were zone runs."],
  ["opp_zone_ypg", "Opp zone yds/G allowed", "Rushing yards per game this week's opponent allows on zone runs. Higher is a better matchup."],
  ["gap_att", "Gap att", "Carries on gap runs (power/man) this season. Linemen block set defenders to open one planned hole."],
  ["gap_pct", "Gap %", "Share of the player's carries that were gap runs."],
  ["opp_gap_ypg", "Opp gap yds/G allowed", "Rushing yards per game this week's opponent allows on gap runs. Higher is a better matchup."],
  ["total_att", "Total att", "All carries this season: zone, gap and other runs."],
] as const;
export type RushKey = (typeof RUSH_COLUMNS)[number][0];
export type RushRow = { player: string; team: string; opp: string | null } & Record<RushKey, number | null>;

const cells = (html: string, min: number) => {
  const $ = cheerio.load(html);
  return $("#neorazzstatstable tr")
    .toArray()
    .map((tr) => $(tr).find("td").toArray().map((td) => $(td).text().trim()))
    .filter((td) => td.length >= min);
};
const num = (s: string) => (Number.isFinite(parseFloat(s)) ? parseFloat(s) : null);

/** Player rows; opp and opp_* are left null for mergeRushDefense to fill. */
export function parseRushers(html: string): RushRow[] {
  return cells(html, 11).map((c) => ({
    player: c[1],
    team: c[2],
    games: num(c[3]),
    zone_att: num(c[4]),
    zone_pct: num(c[5]),
    gap_att: num(c[6]),
    gap_pct: num(c[7]),
    total_att: num(c[10]),
    opp: null,
    opp_zone_ypg: null,
    opp_gap_ypg: null,
  }));
}

const nflverse = (razz: string) => RAZZ_TO_NFLVERSE[razz] ?? razz;

/** nflverse team code -> zone/gap rush yds per game that defense allows. */
export function parseRushDefense(html: string) {
  return new Map(
    cells(html, 13)
      .filter((c) => c[1] !== "NFL Average")
      .map((c) => [nflverse(c[1]), { zone: num(c[3]), gap: num(c[4]) }] as const),
  );
}

/** opp is nflverse's code ('@' = away), 'BYE' when the team has no game this week. */
export function mergeRushDefense(
  rows: RushRow[],
  defense: ReturnType<typeof parseRushDefense>,
  next: ReturnType<typeof nextGames>,
): RushRow[] {
  return rows.map((r) => {
    const opp = next.get(nflverse(r.team))?.opp ?? (next.size ? "BYE" : null);
    const d = opp ? defense.get(opp.replace("@", "")) : undefined;
    return { ...r, opp, opp_zone_ypg: d?.zone ?? null, opp_gap_ypg: d?.gap ?? null };
  });
}

export async function loadRushers() {
  const { data, error } = await createServerSupabaseClient()
    .from("nfl_rb_zone_gap")
    .select(["player", "team", "opp", ...RUSH_COLUMNS.map(([k]) => k), "scraped_at"].join(", "));
  if (error) throw error;
  return data as unknown as (RushRow & { scraped_at: string })[];
}
