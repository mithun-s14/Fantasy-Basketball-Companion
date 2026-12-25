// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const { db } = vi.hoisted(() => ({ db: { tables: {} as Record<string, Record<string, unknown>[]>, error: null as { message: string } | null } }));

vi.mock("@/lib/agent/tools", () => ({ cached: (_key: string, _ttl: number, run: () => unknown) => run() }));
vi.mock("node:fs", () => {
  const readFileSync = () => "Rank,Player,Pos,Tier\r\n1,Nikola Jokic,C,1\r\n40,Nicolas Claxton,C,5\r\n";
  return { readFileSync, default: { readFileSync } };
});
vi.mock("@/lib/supabase", () => ({
  createServerSupabaseClient: () => ({
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const b = {
        select: () => b,
        eq: (col: string, v: unknown) => ((filters[col] = v), b),
        range: async () => ({
          data: db.tables[table].filter((r) => Object.entries(filters).every(([k, v]) => r[k] === undefined || r[k] === v)),
          error: db.error,
        }),
      };
      return b;
    },
  }),
}));

import { getDraftPool, upcomingDraftSeason } from "./draft-pool";

beforeEach(() => {
  db.error = null;
  db.tables = {
    nba_players: [
      { name: "Nikola Jokić", team: "Denver Nuggets", positions: ["C"] },
      { name: "Nic Claxton", team: "Chicago Bulls", positions: null },
      { name: "Rookie Guy", team: "Utah Jazz", positions: ["PG"] },
    ],
    player_stats: [
      { player_name: "Nikola Jokić", season: "2025-26", nba_team: "Denver Nuggets", gp: 70, pts: 29 },
      { player_name: "Nikola Jokić", season: "2024-25", gp: 65 },
      { player_name: "Nic Claxton", season: "2025-26", nba_team: "Brooklyn Nets", gp: 60, pts: 11 },
      { player_name: "Retired Guy", season: "2025-26", gp: 10, pts: 2 },
    ],
    player_adp: [
      { player_name: "Nikola Jokić", season: "2026-27", source: "espn", adp: 1.4 },
      { player_name: "Rookie Guy", season: "2026-27", source: "espn", adp: 88 },
      { player_name: "Nic Claxton", season: "2025-26", source: "espn", adp: 70 },
    ],
  };
});

it("joins stats, current team, two-season games and this season's ADP", async () => {
  const pool = await getDraftPool("2026-27");
  expect(pool).toMatchObject({ draftSeason: "2026-27", statSeason: "2025-26" });
  expect(pool.players).toMatchObject([
    { name: "Nikola Jokić", gp: 70, gpWindow: 135, seasonsInWindow: 2, pts: 29, adp: 1.4 },
    { name: "Nic Claxton", team: "Chicago Bulls", positions: [], gpWindow: 60, seasonsInWindow: 1, adp: null },
  ]);
  expect(pool.unranked).toEqual([{ name: "Rookie Guy", team: "Utah Jazz", positions: ["PG"], adp: 88 }]);
});

it("matches RotoBaller names across accents and aliases", async () => {
  expect((await getDraftPool("2026-27")).rotoballer).toEqual({
    "Nikola Jokić": { rank: 1, tier: 1 },
    "Nic Claxton": { rank: 40, tier: 5 },
  });
});

it("throws rather than returning a partial pool", async () => {
  db.error = { message: "boom" };
  await expect(getDraftPool("2026-27")).rejects.toThrow("boom");
});

it("looks ahead to the coming season from late summer", () => {
  expect(upcomingDraftSeason(new Date(2026, 5, 1))).toBe("2025-26");
  expect(upcomingDraftSeason(new Date(2026, 7, 1))).toBe("2026-27");
});
