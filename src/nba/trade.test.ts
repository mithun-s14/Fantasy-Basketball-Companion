import { describe, expect, it } from "vitest";
import { CATEGORIES, CATEGORY_PRESETS } from "./league";
import { compareTrade, latestPerPlayer, type TradePlayer } from "./trade";

function player(name: string, stats: Partial<TradePlayer> = {}): TradePlayer {
  return {
    player_name: name, nba_team: "Boston Celtics", season: "2026-27", gp: 30,
    pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, three_pm: 0, fgm: 0, fga: 0, ftm: 0, fta: 0,
    ...stats,
  };
}

const byCategory = (...args: Parameters<typeof compareTrade>) =>
  Object.fromEntries(compareTrade(...args).map((c) => [c.category, c]));

describe("compareTrade", () => {
  it("sums each side and nets received minus sent", () => {
    const { PTS, REB } = byCategory(
      [player("A", { pts: 20, reb: 10 })],
      [player("B", { pts: 15, reb: 4 }), player("C", { pts: 11, reb: 3 })],
      [...CATEGORIES],
      "total",
    );
    expect(PTS).toMatchObject({ sent: 20, received: 26, net: 6, result: "gain" });
    expect(REB).toMatchObject({ sent: 10, received: 7, net: -3, result: "loss" });
  });

  it("averages per player, which can flip an uneven trade", () => {
    const { PTS } = byCategory([player("A", { pts: 20 })], [player("B", { pts: 15 }), player("C", { pts: 11 })], ["PTS"], "average");
    expect(PTS).toMatchObject({ received: 13, net: -7, result: "loss" });
  });

  it("counts fewer turnovers as a gain and more as a loss", () => {
    const low = [player("A", { tov: 1 })];
    const high = [player("B", { tov: 4 })];
    expect(byCategory(high, low, ["TO"], "total").TO).toMatchObject({ net: -3, result: "gain" });
    expect(byCategory(low, high, ["TO"], "total").TO).toMatchObject({ net: 3, result: "loss" });
  });

  it.each(["total", "average"] as const)("weights percentages by attempts on the %s basis", (basis) => {
    // 9/20 and 1/1 is 10/21, not the 72.5% a mean of percentages would give.
    const { "FG%": fg } = byCategory(
      [player("A", { fgm: 5, fga: 10 })],
      [player("B", { fgm: 9, fga: 20 }), player("C", { fgm: 1, fga: 1 })],
      ["FG%"],
      basis,
    );
    expect(fg.received).toBeCloseTo(10 / 21);
    expect(fg.result).toBe("loss");
  });

  it("has no percentage verdict when a side takes no shots", () => {
    const { "FT%": ft } = byCategory([player("A")], [player("B", { ftm: 4, fta: 5 })], ["FT%"], "total");
    expect(ft).toMatchObject({ sent: null, net: null, result: "even" });
  });

  it("calls equal totals even despite float noise", () => {
    const { STL } = byCategory([player("A", { stl: 0.1 }), player("B", { stl: 0.2 })], [player("C", { stl: 0.3 })], ["STL"], "total");
    expect(STL).toMatchObject({ net: 0, result: "even" });
  });

  it("covers only the league's categories", () => {
    const result = compareTrade([player("A")], [player("B")], CATEGORY_PRESETS["8-cat"], "total");
    expect(result.map((c) => c.category)).toEqual(["PTS", "REB", "AST", "STL", "BLK", "3PM", "FG%", "FT%"]);
  });
});

it("latestPerPlayer uses last season only for players without a current row", () => {
  const rows = latestPerPlayer(
    [player("Played", { pts: 25 })],
    [player("Played", { pts: 10, season: "2025-26" }), player("Injured", { season: "2025-26" })],
  );
  expect(rows.map((r) => [r.player_name, r.season])).toEqual([["Injured", "2025-26"], ["Played", "2026-27"]]);
});
