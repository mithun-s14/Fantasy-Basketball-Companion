import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWeekMatchups, kickerStats } from "./kickers";

const m = (team: string, opponent: string) => ({ team, opponent, home: true, indoor: false, impliedTotal: null });
const s = (team: string, stat: string, season_avg: number | null) => ({
  team,
  stat,
  season_avg,
  last3: null,
  prev_season_avg: null,
});

it("attaches team FGA and opponent FGM allowed, dropping teams missing data", () => {
  const stats = [
    s("A", "field-goal-attempts-per-game", 2),
    s("B", "field-goal-attempts-per-game", 1),
    s("A", "opponent-field-goals-made-per-game", 1.5),
    s("B", "opponent-field-goals-made-per-game", 3),
    s("A", "red-zone-scoring-pct", 0.5),
    s("A", "opponent-red-zone-scoring-pct", 0.6),
    s("C", "field-goal-attempts-per-game", null), // missing data -> dropped
  ];
  const rows = kickerStats([m("A", "B"), m("B", "A"), m("C", "A")], stats, "season_avg");
  expect(rows.map((r) => [r.team, r.teamFga, r.oppFgmAllowed, r.teamRzTd, r.oppRzTdAllowed])).toEqual([
    ["A", 2, 3, 0.5, null], // red zone stats are optional
    ["B", 1, 1.5, null, 0.6],
  ]);
});

describe("fetchWeekMatchups", () => {
  const event = (state: string, extra: object = {}, competition: object = {}) => ({
    status: { type: { state } },
    competitions: [{
      competitors: [
        { homeAway: "home", team: { displayName: "Buffalo Bills" } },
        { homeAway: "away", team: { displayName: "Miami Dolphins" } },
      ],
      ...competition,
    }],
    ...extra,
  });
  const serve = (...weeks: { week: number; events: object[] }[]) => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const next = weeks[urls.push(url) - 1];
      return { ok: true, json: async () => ({ week: { number: next.week }, events: next.events }) };
    });
    return urls;
  };
  afterEach(() => vi.unstubAllGlobals());

  it("splits a game into two matchups with each side's implied total", async () => {
    // Home favored by 6 in a 44-point game: 25 to 19.
    serve({
      week: 5,
      events: [event("pre", { weather: { displayValue: "Snow", temperature: 30 } }, { odds: [{ overUnder: 44, spread: -6 }], venue: { indoor: false } }), event("post")],
    });
    expect(await fetchWeekMatchups()).toEqual({
      week: 5,
      matchups: [
        { team: "Buffalo Bills", opponent: "Miami Dolphins", home: true, indoor: false, weather: "30° Snow", impliedTotal: 25 },
        { team: "Miami Dolphins", opponent: "Buffalo Bills", home: false, indoor: false, weather: "30° Snow", impliedTotal: 19 },
      ],
    });
  });

  it("leaves the implied total empty until a line is posted", async () => {
    serve({ week: 5, events: [event("pre")] });
    expect((await fetchWeekMatchups()).matchups[0]).toMatchObject({ impliedTotal: null, indoor: false });
  });

  it("rolls forward once every game this week has started, but not for a chosen week", async () => {
    const urls = serve({ week: 5, events: [event("post")] }, { week: 6, events: [event("pre")] });
    expect((await fetchWeekMatchups()).week).toBe(6);
    expect(urls[1]).toContain("week=6");
    serve({ week: 5, events: [event("post")] });
    expect(await fetchWeekMatchups(5)).toEqual({ week: 5, matchups: [] });
  });

  it("throws when ESPN fails", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 503 }));
    await expect(fetchWeekMatchups()).rejects.toThrow("503");
  });
});
