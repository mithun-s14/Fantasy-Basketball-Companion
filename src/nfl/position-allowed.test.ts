import { it, expect } from "vitest";
import { nextGames, parseCsv } from "./receivers";
import { buildPositionAllowed } from "./position-allowed";

it("sums points allowed per position and compares them to each player's own average", () => {
  // WR A: 10 vs BAL (wk1), 20 vs KC (wk2), 40 vs BAL (wk3). WR B: one game, 5 vs BAL (no baseline). QB C: 18 vs BAL.
  const stats = parseCsv(
    "player_id,position,season_type,game_id,week,opponent_team,fantasy_points_ppr,receptions,receiving_yards\n" +
      "A,WR,REG,g1,1,BAL,10,3,40\nA,WR,REG,g2,2,KC,20\nA,WR,REG,g3,3,BAL,40\n" +
      "B,WR,REG,g1,1,BAL,5,1,15\nC,QB,REG,g3,3,BAL,18\nA,WR,POST,g9,20,BAL,99\n",
  );
  const next = nextGames(parseCsv("season,game_type,week,home_team,away_team,result,spread_line,total_line\n2026,REG,4,BAL,PIT,,,\n"), 2026);
  const rows = buildPositionAllowed(stats, next);
  const get = (team: string, pos: string) => rows.find((r) => r.team === team && r.position === pos);

  // BAL WRs: g1 = 15 pts, A's 10 vs an other-game average of 30 -> -20 (B adds no delta); g3 = 40 vs 15 -> +25.
  expect(get("BAL", "WR")).toMatchObject({ team: "BAL", position: "WR", next_opp: "PIT", games: 2, ppg: 27.5, ppg_l3: 27.5, vs_avg: 2.5 });
  // Raw stats are per game: g1 = 4 rec / 55 yds, g3 = 0 (missing CSV cells count as 0).
  expect(get("BAL", "WR")).toMatchObject({ receptions: 2, receiving_yards: 27.5, passing_yards: 0 });
  // QB C has one game, so no baseline; BAL faced no QB rows in g1, which still counts as a game.
  expect(get("BAL", "QB")).toMatchObject({ games: 2, ppg: 9, vs_avg: 0 });
  // KC: A scored 20 vs an other-game average of 25.
  expect(get("KC", "WR")).toMatchObject({ next_opp: "BYE", games: 1, ppg: 20, vs_avg: -5 });
  expect(get("KC", "TE")).toMatchObject({ ppg: 0 });
});
