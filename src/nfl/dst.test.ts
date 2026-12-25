import { describe, expect, it } from "vitest";
import { COLUMNS, type DstTeam, sortTeams } from "./dst";

const team = (code: string, implied: number | null, over: object = {}) =>
  ({
    team: code,
    lines: { opp_implied_total: implied, spread: null },
    opp_qb: { sack_rate: null },
    context: { is_divisional: false, wind_mph: null },
    next_week: { opponent: null, is_home: null },
    ...over,
  }) as unknown as DstTeam;

describe("sortTeams", () => {
  const teams = [team("A", 24), team("B", null), team("C", 17.5)];
  const order = (dir: "asc" | "desc", key = "implied") => sortTeams(teams, key, dir).map((t) => t.team);

  it("puts missing values last in both directions", () => {
    expect(order("asc")).toEqual(["C", "A", "B"]);
    expect(order("desc")).toEqual(["A", "C", "B"]);
  });

  it("falls back to the first column for an unknown key", () => {
    expect(order("asc", "nope")).toEqual(["C", "A", "B"]);
  });
});

it("formats values, showing a dash for missing ones", () => {
  const show = (key: string, t: DstTeam) => {
    const col = COLUMNS.find((c) => c.key === key)!;
    return col.format(col.get(t), t);
  };
  const full = team("A", 17.25, {
    lines: { opp_implied_total: 17.25, spread: 3.5 },
    opp_qb: { sack_rate: 0.0712 },
    context: { is_divisional: true, wind_mph: 12 },
    next_week: { opponent: "KC", is_home: false },
  });
  const keys = ["spread", "qb_sack", "div", "wind", "next"];
  expect(keys.map((k) => show(k, full))).toEqual(["+3.5", "7.1%", "Yes", "12 mph", "@ KC"]);
  expect(keys.map((k) => show(k, team("B", null)))).toEqual(["–", "–", "–", "–", "Bye"]);
});
