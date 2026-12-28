import type { Game } from "./types";

/** An injury the user entered by hand. Dates are YYYY-MM-DD. */
export interface Injury {
  player_name: string; // playerKey() form
  injury: string;
  out_from: string;
  returns_on: string | null; // first day back; null = no return date
}

export function playerKey(name: string): string {
  return name.normalize("NFC").toLowerCase();
}

/** How many of the team's games fall while the player is out. */
export function countMissedGames(injury: Injury, team: string, games: Game[]): number {
  return games.filter(
    (g) =>
      (g.home_team === team || g.away_team === team) &&
      g.game_date >= injury.out_from &&
      (injury.returns_on === null || g.game_date < injury.returns_on)
  ).length;
}
