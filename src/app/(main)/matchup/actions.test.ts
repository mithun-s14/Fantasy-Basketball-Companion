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
    }),
  }),
}));
vi.mock("@/nba/nba-players", () => ({
  getActivePlayers: async () => [
    { name: "Nikola Jokić", team: "Denver Nuggets" },
    { name: "Jaren Jackson Jr.", team: "Utah Jazz" },
  ],
}));

import { addOpponentPlayer, addOpponentPlayers } from "@/app/(main)/matchup/actions";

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
