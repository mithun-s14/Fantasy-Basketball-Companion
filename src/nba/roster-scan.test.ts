import { describe, it, expect } from "vitest";
import { matchScan } from "@/nba/roster-scan";

const OKC = "Oklahoma City Thunder";
const PLAYERS = [
  { name: "Jalen Williams", team: OKC },
  { name: "Jaylin Williams", team: OKC },
  { name: "Jaren Jackson Jr.", team: "Utah Jazz" },
  { name: "Nikola Jokić", team: "Denver Nuggets" },
  { name: "P.J. Washington", team: "Dallas Mavericks" },
  { name: "Shai Gilgeous-Alexander", team: OKC },
  { name: "Jalen Green", team: "Phoenix Suns" },
  { name: "Josh Green", team: "Charlotte Hornets" },
];
const scan = (name: string, team: string | null = null) => {
  const [row] = matchScan([{ name, team }], PLAYERS);
  return { names: row.options.map((o) => o.name), certain: row.certain };
};

describe("matchScan", () => {
  it.each([
    ["Nikola Jokic", null, "Nikola Jokić"],
    ["N. Jokic", "Denver Nuggets", "Nikola Jokić"],
    ["J. Jackson Jr.", "Utah Jazz", "Jaren Jackson Jr."],
    ["P. Washington", "Dallas Mavericks", "P.J. Washington"],
    ["PJ Washington", null, "P.J. Washington"],
    ["S. Gilgeous-Al...", OKC, "Shai Gilgeous-Alexander"],
    ["J. Green", "Phoenix Suns", "Jalen Green"],
    ["Jalen Green", "Houston Rockets", "Jalen Green"], // full name, stale team
  ])("resolves %s (%s) to %s", (name, team, expected) => {
    expect(scan(name, team)).toEqual({ names: [expected], certain: true });
  });

  it("leaves an ambiguous short name to the user", () => {
    expect(scan("J. Williams", OKC)).toEqual({
      names: ["Jalen Williams", "Jaylin Williams"],
      certain: false,
    });
  });

  it("is not certain when a short name's team disagrees", () => {
    expect(scan("N. Jokic", "Miami Heat")).toEqual({ names: ["Nikola Jokić"], certain: false });
  });

  it("reports unknown names with no options", () => {
    expect(scan("Michael Jordan")).toEqual({ names: [], certain: false });
  });

  it("lists a player repeated across screenshots once", () => {
    const rows = matchScan(
      [{ name: "N. Jokic", team: null }, { name: "Nikola Jokić", team: "Denver Nuggets" }],
      PLAYERS
    );
    expect(rows).toHaveLength(1);
  });
});
