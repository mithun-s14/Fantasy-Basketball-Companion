import type { Game } from "./types";

/** More than this many removals in one run means a broken scrape, not schedule changes. */
export const MAX_STALE_GAMES = 50;

const key = (g: Game) => `${g.game_date}|${g.home_team}|${g.away_team}`;

/**
 * Stored games, today or later, that the source no longer lists (moved or cancelled).
 * Months the source returned nothing for are left alone.
 */
export function staleGames<T extends Game>(stored: T[], scraped: Game[], today: string): T[] {
  const listed = new Set(scraped.map(key));
  const months = new Set(scraped.map((g) => g.game_date.slice(0, 7)));
  return stored.filter(
    (g) => g.game_date >= today && months.has(g.game_date.slice(0, 7)) && !listed.has(key(g)),
  );
}
