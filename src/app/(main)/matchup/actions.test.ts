import { describe, it, expect, vi, beforeEach } from "vitest";

const { db } = vi.hoisted(() => ({
  db: { roster: [] as { player_name: string }[], inserted: [] as unknown[] },
}));

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({ eq: async () => ({ data: db.roster, error: null }) }),
      insert: async (rows: unknown) => (db.inserted.push(rows), { error: null }),
      upsert: async (row: unknown) => (db.inserted.push(row), { error: null }),
    }),
  }),
}));
vi.mock("@/nba/nba-players", () => ({
  getActivePlayers: async () => [
    { name: "Nikola Jokić", team: "Denver Nuggets" },
    { name: "Jaren Jackson Jr.", team: "Utah Jazz" },
  ],
}));

import { addOpponentPlayer, addOpponentPlayers, saveInjury } from "@/app/(main)/matchup/actions";

const OPPONENT = "11111111-1111-4111-8111-111111111111";
const jaren = {
  user_id: "u1",
  opponent_id: OPPONENT,
  player_name: "Jaren Jackson Jr.",
  nba_team: "Utah Jazz",
};

beforeEach(() => {
  db.roster = [];
  db.inserted = [];
});

it("adds scanned players to the chosen opponent, skipping unknown and already saved ones", async () => {
  db.roster = [{ player_name: "nikola jokic" }];
  expect(
    await addOpponentPlayers(OPPONENT, ["Nikola Jokić", "Jaren Jackson Jr.", "Nobody"])
  ).toEqual({ added: 1 });
  expect(db.inserted).toEqual([[jaren]]);
});

describe("addOpponentPlayer", () => {
  function form(opponentId: string) {
    const fd = new FormData();
    fd.set("opponent_id", opponentId);
    fd.set("player_name", "Jaren Jackson Jr.");
    fd.set("nba_team", "Utah Jazz");
    return fd;
  }

  it("accepts names with a period", async () => {
    expect(await addOpponentPlayer(null, form(OPPONENT))).toEqual({ success: true });
    expect(db.inserted).toEqual([jaren]);
  });

  it("rejects a malformed opponent id", async () => {
    expect(await addOpponentPlayer(null, form("nope"))).toEqual({ error: "Invalid opponent." });
    expect(db.inserted).toEqual([]);
  });
});

describe("saveInjury", () => {
  function form(fields: Record<string, string> = {}) {
    const fd = new FormData();
    const all = { player_name: "Nikola Jokić", injury: " Wrist ", out_from: "2026-12-28", returns_on: "", ...fields };
    for (const [k, v] of Object.entries(all)) fd.set(k, v);
    return fd;
  }

  it("saves an injury with no return date for the signed-in user only", async () => {
    expect(await saveInjury(form({ user_id: "someone-else" }))).toEqual({ success: true });
    expect(db.inserted).toEqual([
      { user_id: "u1", player_name: "nikola jokić", injury: "Wrist", out_from: "2026-12-28", returns_on: null },
    ]);
  });

  it.each([
    ["a blank injury", { injury: "  " }],
    ["a missing start date", { out_from: "" }],
    ["an impossible date", { returns_on: "2027-02-30" }],
    ["a return on or before the start", { returns_on: "2026-12-28" }],
  ])("rejects %s", async (_name, fields) => {
    expect(await saveInjury(form(fields))).toEqual({ error: expect.any(String) });
    expect(db.inserted).toEqual([]);
  });
});
