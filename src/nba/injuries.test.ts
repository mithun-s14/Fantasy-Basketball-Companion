import { expect, it } from "vitest";
import { countMissedGames, type Injury } from "@/nba/injuries";
import type { Game } from "@/nba/types";

const TEAM = "Boston Celtics";
const game = (game_date: string, home_team = TEAM, away_team = "Utah Jazz"): Game => ({ game_date, home_team, away_team });
const games = [
  game("2026-12-28"),
  game("2026-12-30", "Utah Jazz", TEAM),
  game("2026-12-30", "Miami Heat", "Utah Jazz"),
  game("2027-01-02"),
];
const injury = (out_from: string, returns_on: string | null): Injury => ({
  player_name: "jayson tatum", injury: "Ankle", out_from, returns_on,
});

it.each([
  ["no return date misses every game", "2026-12-01", null, 3],
  ["the return date itself is played", "2026-12-28", "2027-01-02", 2],
  ["games before the injury are played", "2026-12-30", null, 2],
  ["an injury already over misses nothing", "2026-12-01", "2026-12-28", 0],
])("%s", (_name, from, back, missed) => {
  expect(countMissedGames(injury(from, back), TEAM, games)).toBe(missed);
});
