// Trade analyzer math. Pure, so category and basis toggles recompute on the client.

import { LOWER_IS_BETTER, type Category } from "./league";
import type { PlayerStats } from "./types";

export type TradePlayer = Omit<PlayerStats, "id" | "stat_type" | "updated_at">;

/** Whether a side's counting stats are summed or averaged per player. */
export type Basis = "total" | "average";

export interface CategoryChange {
  category: Category;
  /** null when a side has no shot attempts for a percentage. */
  sent: number | null;
  received: number | null;
  /** received − sent, so a positive TO net is a loss. */
  net: number | null;
  result: "gain" | "loss" | "even";
}

const COUNTING = {
  PTS: "pts",
  REB: "reb",
  AST: "ast",
  STL: "stl",
  BLK: "blk",
  "3PM": "three_pm",
  TO: "tov",
} as const satisfies Partial<Record<Category, keyof TradePlayer>>;

const isPct = (c: Category): c is "FG%" | "FT%" => c === "FG%" || c === "FT%";

/** One category for a group of players. Percentages are total makes over total attempts on either basis. */
export function categoryValue(players: TradePlayer[], c: Category, basis: Basis = "total"): number | null {
  if (players.length === 0) return null;
  const sum = (key: "fgm" | "fga" | "ftm" | "fta" | (typeof COUNTING)[keyof typeof COUNTING]) =>
    players.reduce((total, p) => total + p[key], 0);
  if (isPct(c)) {
    const [made, attempted] = c === "FG%" ? [sum("fgm"), sum("fga")] : [sum("ftm"), sum("fta")];
    return attempted > 0 ? made / attempted : null;
  }
  return basis === "average" ? sum(COUNTING[c]) / players.length : sum(COUNTING[c]);
}

export function compareTrade(
  sent: TradePlayer[],
  received: TradePlayer[],
  categories: Category[],
  basis: Basis,
): CategoryChange[] {
  return categories.map((category) => {
    const s = categoryValue(sent, category, basis);
    const r = categoryValue(received, category, basis);
    if (s === null || r === null) return { category, sent: s, received: r, net: null, result: "even" };
    const net = r - s;
    // Anything that would display as zero is even; this also absorbs float noise.
    if (Math.abs(net) < (isPct(category) ? 0.0005 : 0.005)) {
      return { category, sent: s, received: r, net: 0, result: "even" };
    }
    const better = LOWER_IS_BETTER.includes(category) ? net < 0 : net > 0;
    return { category, sent: s, received: r, net, result: better ? "gain" : "loss" };
  });
}

export function formatCategory(c: Category, value: number | null, basis: Basis = "total"): string {
  if (value === null) return "–";
  if (isPct(c)) return (value * 100).toFixed(1);
  return value.toFixed(basis === "average" ? 2 : 1);
}

/** One row per player, preferring `current` and falling back to `previous` for anyone yet to play. */
export function latestPerPlayer(current: TradePlayer[], previous: TradePlayer[]): TradePlayer[] {
  const byName = new Map([...previous, ...current].map((p) => [p.player_name, p]));
  return [...byName.values()].sort((a, b) => a.player_name.localeCompare(b.player_name));
}
