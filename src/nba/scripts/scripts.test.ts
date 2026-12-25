// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NBA_TEAMS } from "../constants";

// Each script runs on import, so these tests drive the whole script: fake pages
// in, database writes out.
type Write = { op: string; rows?: unknown; filters: unknown[] };
const { db } = vi.hoisted(() => ({
  db: { tables: {} as Record<string, unknown[]>, writes: [] as Write[] },
}));

vi.mock("dotenv", () => ({ config: () => ({}) }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table: string) => {
      let write: Write | undefined;
      const start = (op: string, rows?: unknown) => {
        write = { op: `${table}.${op}`, rows, filters: [] };
        db.writes.push(write);
        return b;
      };
      const filter = (...args: unknown[]) => (write?.filters.push(args), b);
      const b: Record<string, unknown> = {
        select: () => b,
        order: () => b,
        range: () => b,
        eq: filter,
        in: filter,
        not: filter,
        insert: (rows: unknown) => start("insert", rows),
        upsert: (rows: unknown) => start("upsert", rows),
        delete: () => start("delete"),
        then: (resolve: (r: unknown) => unknown) => resolve({ data: write ? null : (db.tables[table] ?? []), error: null }),
      };
      return b;
    },
  }),
}));

const argv = process.argv;
const exit = vi.fn();
let pages: (url: string) => { status?: number; body: string };

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["setTimeout", "Date"], now: new Date("2027-01-10T17:00:00Z") });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://db.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "key");
  vi.stubGlobal("fetch", async (url: string) => {
    const { status = 200, body } = pages(url);
    return new Response(body, { status });
  });
  vi.spyOn(process, "exit").mockImplementation(exit as never);
  for (const m of ["log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
  exit.mockClear();
  db.tables = {};
  db.writes = [];
});
afterEach(() => {
  process.argv = argv;
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function run(script: () => Promise<unknown>, args: string[], done: () => void) {
  process.argv = ["node", "script", ...args];
  await script();
  // Skip through the scripts' crawl delays until the script is done.
  for (let i = 0; i < 100; i++) {
    try {
      return done();
    } catch {
      await vi.advanceTimersByTimeAsync(1000);
      await new Promise((r) => setImmediate(r));
    }
  }
  done();
}
const logged = (text: string) => () => expect(console.log).toHaveBeenCalledWith(expect.stringContaining(text));
const failed = () => expect(exit).toHaveBeenCalledWith(1);

describe("scrape (NBA schedule)", () => {
  const event = (date: string, away: string, home: string, venue?: string) => ({
    "@type": "SportsEvent",
    startDate: date,
    competitor: [{ name: away }, { name: home }],
    location: venue && { name: venue },
    url: "https://bbref.test/game",
  });
  const page = (json: unknown) => `<script type="application/ld+json">${JSON.stringify(json)}</script>`;
  const script = () => import("./scrape");
  const row = (game_date: string, away_team: string, home_team: string, venue: string | null = null) => ({
    game_date, home_team, away_team, season: "2026-27", venue, bbref_url: "https://bbref.test/game",
  });

  it("adds new games (competitor 0 is away) and removes upcoming ones the source dropped", async () => {
    pages = (url) =>
      url.endsWith("january.html")
        ? { body: page([event("Mon, Jan 11, 2027", "Utah Jazz", "Miami Heat", "Kaseya Center"), { "@type": "Other" }]) }
        : url.endsWith("february.html")
          ? { body: page(event("Mon, Feb 1, 2027", "Boston Celtics", "Chicago Bulls")) }
          : { status: 404, body: "" };
    db.tables.games = [
      { id: 1, ...row("2027-02-01", "Boston Celtics", "Chicago Bulls") }, // already stored
      { id: 2, ...row("2027-01-20", "Utah Jazz", "Miami Heat") }, // moved
      { id: 3, ...row("2027-01-02", "Utah Jazz", "Miami Heat") }, // already played
    ];
    await run(script, ["2027"], logged("Done!"));
    expect(db.writes).toEqual([
      { op: "games.upsert", rows: [row("2027-01-11", "Utah Jazz", "Miami Heat", "Kaseya Center")], filters: [] },
      { op: "games.delete", rows: undefined, filters: [["id", [2]]] },
    ]);
  });

  it("writes nothing when a page has a broken data block", async () => {
    pages = () => ({ body: '<script type="application/ld+json">{broken</script>' });
    await run(script, ["2027"], failed);
    expect(db.writes).toEqual([]);
  });

  it("writes nothing on a dry run", async () => {
    pages = () => ({ body: page(event("Mon, Jan 11, 2027", "Utah Jazz", "Miami Heat")) });
    await run(script, ["2027", "--dry-run"], logged("to add"));
    expect(db.writes).toEqual([]);
  });
});

const statRow = (cells: Record<string, string>) =>
  `<tr>${Object.entries(cells).map(([k, v]) => `<td data-stat="${k}">${v}</td>`).join("")}</tr>`;
const statPage = (...rows: Record<string, string>[]) =>
  `<table id="per_game_stats"><tbody><tr><th>Rk</th></tr>${rows.map(statRow).join("")}</tbody></table>`;

describe("scrape-stats", () => {
  const script = () => import("./scrape-stats");

  it("keeps a traded player's latest team with his combined games, under our spelling", async () => {
    db.tables.nba_players = [{ name: "Luka Dončić" }];
    pages = () => ({
      body: statPage(
        { name_display: "Luka Doncic", team_name_abbr: "2TM", games: "50", pts_per_g: "28.1" },
        { name_display: "Luka Doncic", team_name_abbr: "DAL", games: "22", pts_per_g: "28.0" },
        { name_display: "Luka Doncic", team_name_abbr: "LAL", games: "28", pts_per_g: "28.2", trb_per_g: "8.1", fg3_per_g: "3.6" },
        { name_display: "Nic Claxton", team_name_abbr: "BRK", games: "40", pts_per_g: "" },
      ),
    });
    await run(script, ["2026-27"], logged("Done."));
    expect(db.writes).toHaveLength(1);
    expect(db.writes[0]).toMatchObject({
      op: "player_stats.upsert",
      rows: [
        { player_name: "Luka Dončić", nba_team: "Los Angeles Lakers", season: "2026-27", gp: 50, pts: 28.2, reb: 8.1, three_pm: 3.6 },
        { player_name: "Nic Claxton", nba_team: "Brooklyn Nets", gp: 40, pts: 0 },
      ],
    });
  });

  it("stores every Basketball-Reference team under its NBA_TEAMS name", async () => {
    const codes = "ATL BOS BRK CHI CHO CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHO POR SAC SAS TOR UTA WAS";
    pages = () => ({ body: statPage(...codes.split(" ").map((c) => ({ name_display: `Player ${c}`, team_name_abbr: c }))) });
    await run(script, ["2026-27"], logged("Done."));
    const teams = (db.writes[0].rows as { nba_team: string }[]).map((r) => r.nba_team);
    expect(teams.sort()).toEqual([...NBA_TEAMS].sort());
  });

  it.each([
    ["the page has no player rows", { body: "<html></html>" }],
    ["the site errors", { status: 500, body: "" }],
  ])("exits without writing when %s", async (_case, res) => {
    pages = () => res;
    exit.mockImplementationOnce(() => {
      throw new Error("exit");
    });
    await run(script, ["2026-27"], failed);
    expect(db.writes).toEqual([]);
  });
});

describe("load-adp", () => {
  const script = () => import("./load-adp");
  const player = (fullName: string, averageDraftPosition?: number) => ({ player: { fullName, ownership: { averageDraftPosition } } });

  it("replaces the season's ADP, skipping undrafted and unknown players", async () => {
    db.tables.nba_players = [{ name: "Nikola Jokić" }, { name: "Jimmy Butler III" }];
    pages = () => ({
      body: JSON.stringify({ players: [player("Nikola Jokic", 1.4), player("Jimmy Butler", 0), player("Nobody", 9)] }),
    });
    await run(script, ["2026-27"], logged("Done."));
    expect(db.writes).toEqual([
      { op: "player_adp.delete", rows: undefined, filters: [["season", "2026-27"], ["source", "espn"]] },
      { op: "player_adp.insert", rows: [{ player_name: "Nikola Jokić", season: "2026-27", source: "espn", adp: 1.4, adp_std: null }], filters: [] },
    ]);
  });

  it("keeps the old ADP when ESPN returns nothing usable", async () => {
    pages = () => ({ body: '{"players":[]}' });
    await run(script, ["2026-27"], failed);
    expect(db.writes).toEqual([]);
  });
});

describe("seed-players", () => {
  it("stores rostered players with every position they are listed at", async () => {
    pages = (url) =>
      url.includes("stats.nba.com")
        ? {
            body: JSON.stringify({
              resultSets: [{
                headers: ["DISPLAY_FIRST_LAST", "ROSTERSTATUS", "TEAM_ABBREVIATION"],
                rowSet: [["Nikola Jokić", 1, "DEN"], ["Rookie Guy", 1, "LAC"], ["Waived Guy", 0, "DEN"], ["No Team", 1, ""]],
              }],
            }),
          }
        : { body: statPage({ name_display: "Nikola Jokic", pos: url.includes("2026") ? "PF" : "C" }) };
    await run(() => import("./seed-players"), ["2026-27"], logged("Done"));
    expect(db.writes.map((w) => w.op)).toEqual(["nba_players.delete", "nba_players.insert"]);
    expect(db.writes[1].rows).toEqual([
      { name: "Nikola Jokić", team: "Denver Nuggets", positions: ["PF", "C"] },
      { name: "Rookie Guy", team: "Los Angeles Clippers", positions: [] },
    ]);
  });
});
