import { describe, it, expect, vi, beforeEach } from "vitest";

const { db } = vi.hoisted(() => ({
  db: { user: { id: "u1" } as { id: string } | null, roster: [] as { player_name: string }[], inserted: [] as unknown[] },
}));

vi.mock("@/lib/rate-limiter", () => ({ scanRateLimiter: { limit: vi.fn() } }));
vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: db.user } }) },
    from: () => ({
      select: () => ({ eq: async () => ({ data: db.roster, error: null }) }),
      insert: async (rows: unknown) => (db.inserted.push(rows), { error: null }),
    }),
  }),
}));
vi.mock("@/nba/nba-players", () => ({
  getActivePlayers: async () => [
    { name: "Nikola Jokić", team: "Denver Nuggets" },
    { name: "Jaren Jackson Jr.", team: "Utah Jazz" },
  ],
}));

import { addPlayer, addPlayers } from "@/app/(main)/roster/actions";

beforeEach(() => {
  db.user = { id: "u1" };
  db.roster = [];
  db.inserted = [];
});

describe("addPlayers", () => {
  it("adds known players, skipping unknown names and players already on the roster", async () => {
    db.roster = [{ player_name: "nikola jokic" }];
    expect(await addPlayers(["Nikola Jokić", "Jaren Jackson Jr.", "Nobody"])).toEqual({ added: 1 });
    expect(db.inserted).toEqual([
      [{ user_id: "u1", player_name: "Jaren Jackson Jr.", nba_team: "Utah Jazz" }],
    ]);
  });

  it("refuses signed-out users", async () => {
    db.user = null;
    expect(await addPlayers(["Nikola Jokić"])).toHaveProperty("error");
    expect(db.inserted).toEqual([]);
  });
});

describe("addPlayer", () => {
  it("accepts names with a period", async () => {
    const fd = new FormData();
    fd.set("player_name", "Jaren Jackson Jr.");
    fd.set("nba_team", "Utah Jazz");
    expect(await addPlayer(null, fd)).toEqual({ success: true });
  });
});
