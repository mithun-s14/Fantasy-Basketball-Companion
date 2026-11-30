import { expect, it } from "vitest";
import { staleGames } from "@/nba/schedule-sync";

const game = (game_date: string, home_team = "Atlanta Hawks") => ({
  game_date,
  home_team,
  away_team: "Indiana Pacers",
});

it("returns only upcoming games the source dropped, in months it covered", () => {
  const moved = game("2026-12-03");
  const stored = [
    game("2026-11-29"), // past
    game("2026-12-02", "Dallas Mavericks"), // still listed
    moved,
    game("2027-01-05"), // month not scraped
  ];
  const scraped = [game("2026-11-01"), game("2026-12-02"), game("2026-12-02", "Dallas Mavericks")];
  expect(staleGames(stored, scraped, "2026-11-30")).toEqual([moved]);
});

it("returns nothing when the scrape is empty", () => {
  expect(staleGames([game("2026-12-03")], [], "2026-11-30")).toEqual([]);
});
