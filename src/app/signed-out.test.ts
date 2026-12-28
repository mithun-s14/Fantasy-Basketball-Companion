// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

// Every server action and session-backed route must refuse signed-out callers
// before touching the database. A new export without an entry here fails the test.
const { dbTouched } = vi.hoisted(() => ({
  dbTouched: vi.fn((): never => {
    throw new Error("touched the database while signed out");
  }),
}));

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: dbTouched,
  }),
}));
vi.mock("@/lib/supabase", () => ({ createServerSupabaseClient: () => ({ from: dbTouched }) }));
vi.mock("@/lib/rate-limiter", () => ({ scanRateLimiter: { limit: dbTouched } }));

import * as roster from "@/app/(main)/roster/actions";
import * as matchup from "@/app/(main)/matchup/actions";
import * as draft from "@/app/(main)/draft/actions";
import * as drafts from "@/app/api/drafts/route";
import * as draftById from "@/app/api/drafts/[id]/route";
import * as picks from "@/app/api/drafts/[id]/picks/route";
import { DEFAULT_SETTINGS } from "@/nba/league";
import { NextRequest } from "next/server";

const ID = "11111111-1111-4111-8111-111111111111";
const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const player = form({ player_name: "Nikola Jokić", nba_team: "Denver Nuggets", opponent_id: ID, player_id: ID, name: "Rival" });

type Calls<M> = { [K in keyof M]: () => Promise<unknown> };
const rosterCalls: Calls<typeof roster> = {
  addPlayer: () => roster.addPlayer(null, player),
  addPlayers: () => roster.addPlayers(["Nikola Jokić"]),
  removePlayer: () => roster.removePlayer(null, player),
  scanRoster: () => roster.scanRoster(form({})),
};
const matchupCalls: Calls<typeof matchup> = {
  createOpponent: () => matchup.createOpponent(null, player),
  deleteOpponent: () => matchup.deleteOpponent(null, player),
  addOpponentPlayer: () => matchup.addOpponentPlayer(null, player),
  addOpponentPlayers: () => matchup.addOpponentPlayers(ID, ["Nikola Jokić"]),
  removeOpponentPlayer: () => matchup.removeOpponentPlayer(null, player),
  saveInjury: () => matchup.saveInjury(player),
  clearInjury: () => matchup.clearInjury("Nikola Jokić"),
};
const draftCalls: Calls<typeof draft> = {
  saveLeagueProfile: () => draft.saveLeagueProfile(DEFAULT_SETTINGS),
  saveDraftRoster: () => draft.saveDraftRoster(ID, true),
};

describe.each([
  ["roster actions", roster, rosterCalls],
  ["matchup actions", matchup, matchupCalls],
  ["draft actions", draft, draftCalls],
])("%s", (_name, module, calls) => {
  it("are all covered here", () => {
    expect(Object.keys(calls).sort()).toEqual(Object.keys(module).sort());
  });

  it.each(Object.entries(calls))("%s refuses", async (_action, call) => {
    dbTouched.mockClear();
    expect(await call()).toEqual({ error: expect.stringMatching(/sign(ed)? in/i) });
    expect(dbTouched).not.toHaveBeenCalled();
  });
});

const ctx = { params: Promise.resolve({ id: ID }) };
const req = (method: string) => new NextRequest("http://localhost/api", { method, body: "{}" });
const routeCalls = {
  "POST /api/drafts": () => drafts.POST(req("POST")),
  "PATCH /api/drafts/[id]": () => draftById.PATCH(req("PATCH"), ctx),
  "DELETE /api/drafts/[id]": () => draftById.DELETE(req("DELETE"), ctx),
  "POST /api/drafts/[id]/picks": () => picks.POST(req("POST"), ctx),
  "DELETE /api/drafts/[id]/picks": () => picks.DELETE(req("DELETE"), ctx),
};

describe("draft routes", () => {
  it("are all covered here", () => {
    const exported = [drafts, draftById, picks].flatMap((m) => Object.keys(m));
    expect(Object.keys(routeCalls).map((k) => k.split(" ")[0]).sort()).toEqual(exported.sort());
  });

  it.each(Object.entries(routeCalls))("%s returns 401", async (_route, call) => {
    dbTouched.mockClear();
    expect((await call()).status).toBe(401);
    expect(dbTouched).not.toHaveBeenCalled();
  });
});
