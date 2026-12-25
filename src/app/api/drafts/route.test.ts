// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

type Op = "select" | "insert" | "update" | "delete";
type Result = { data?: unknown; error?: { code?: string } | null };
const { state } = vi.hoisted(() => ({
  state: { results: {} as Record<string, Result[]>, writes: [] as { op: string; row?: unknown; id?: unknown }[] },
}));

// Fake query builder: each `table.op` answers with its next queued result.
function from(table: string) {
  let op: Op = "select";
  const run = async () => ({ data: null, error: null, ...state.results[`${table}.${op}`]?.shift() });
  const write = (o: Op, row?: unknown) => {
    op = o;
    state.writes.push({ op: `${table}.${o}`, row });
    return b;
  };
  const b: Record<string, unknown> = {
    select: () => b,
    order: () => b,
    limit: () => b,
    eq: (col: string, v: unknown) => {
      if (col === "id" && op !== "select") state.writes[state.writes.length - 1].id = v;
      return b;
    },
    insert: (row: unknown) => write("insert", row),
    update: (row: unknown) => write("update", row),
    delete: () => write("delete"),
    maybeSingle: run,
    single: run,
  };
  return b;
}

vi.mock("@/lib/supabase-server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) }, from }),
}));

import { POST } from "@/app/api/drafts/route";
import { DELETE, PATCH } from "@/app/api/drafts/[id]/route";

const ID = "11111111-1111-4111-8111-111111111111";
const req = (method: string, body = "{}") => new NextRequest("http://localhost/api/drafts", { method, body });
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) });
const profile = { id: "p1", categories: ["PTS", "TO"], draft_slot: 4 };

beforeEach(() => {
  state.results = { "league_profiles.select": [{ data: profile }] };
  state.writes = [];
});

describe("POST /api/drafts", () => {
  it("starts a draft for the signed-in user", async () => {
    state.results["drafts.insert"] = [{ data: { id: "d1" } }];
    const res = await POST(req("POST", '{"punts":["TO"]}'));
    expect([res.status, await res.json()]).toEqual([201, { id: "d1", resumed: false }]);
    expect(state.writes).toEqual([
      { op: "drafts.insert", row: { user_id: "u1", league_profile_id: "p1", draft_slot: 4, punts: ["TO"] } },
    ]);
  });

  it("resumes the active draft instead of starting a second one", async () => {
    state.results["drafts.select"] = [{ data: { id: "d0" } }];
    expect(await (await POST(req("POST"))).json()).toEqual({ id: "d0", resumed: true });
    expect(state.writes).toEqual([]);
  });

  it("resumes the winner when two starts race", async () => {
    state.results["drafts.select"] = [{ data: null }, { data: { id: "d2" } }];
    state.results["drafts.insert"] = [{ error: { code: "23505" } }];
    expect(await (await POST(req("POST"))).json()).toEqual({ id: "d2", resumed: true });
  });

  it.each(['{"punts":["AST"]}', '{"punts":"TO"}'])("rejects punts outside the league: %s", async (body) => {
    expect((await POST(req("POST", body))).status).toBe(400);
    expect(state.writes).toEqual([]);
  });

  it("needs saved league settings", async () => {
    state.results["league_profiles.select"] = [{ data: null }];
    expect((await POST(req("POST"))).status).toBe(400);
  });
});

describe("/api/drafts/[id]", () => {
  it("PATCH saves punts on that draft", async () => {
    state.results["drafts.update"] = [{ data: { id: ID } }];
    expect((await PATCH(req("PATCH", '{"punts":["TO"]}'), ctx())).status).toBe(200);
    expect(state.writes).toMatchObject([{ op: "drafts.update", id: ID, row: { punts: ["TO"] } }]);
  });

  it.each(['{"punts":["nope"]}', "{}", "not json"])("PATCH rejects bad punts: %s", async (body) => {
    expect((await PATCH(req("PATCH", body), ctx())).status).toBe(400);
    expect(state.writes).toEqual([]);
  });

  it("DELETE removes only that draft", async () => {
    state.results["drafts.delete"] = [{ data: { id: ID } }];
    expect((await DELETE(req("DELETE"), ctx())).status).toBe(200);
    expect(state.writes).toMatchObject([{ op: "drafts.delete", id: ID }]);
  });

  it("404s for a malformed id or a draft RLS hides", async () => {
    expect((await DELETE(req("DELETE"), ctx("nope"))).status).toBe(404);
    expect(state.writes).toEqual([]);
    expect((await DELETE(req("DELETE"), ctx())).status).toBe(404);
    expect((await PATCH(req("PATCH", '{"punts":[]}'), ctx())).status).toBe(404);
  });
});
