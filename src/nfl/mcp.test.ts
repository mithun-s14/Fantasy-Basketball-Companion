// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const { db } = vi.hoisted(() => ({ db: { rows: [] as unknown[] } }));
vi.mock("@/lib/supabase", () => ({
  createServerSupabaseClient: () => ({
    from: () => {
      const b: Record<string, unknown> = {
        maybeSingle: async () => ({ data: db.rows[0] ?? null, error: null }),
        then: (resolve: (r: unknown) => unknown) => resolve({ data: db.rows, error: null }),
      };
      for (const m of ["select", "eq", "order", "limit"]) b[m] = () => b;
      return b;
    },
  }),
}));

import { createNflMcpServer } from "./mcp";

async function call(name: string, args: Record<string, unknown> = {}) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([createNflMcpServer().connect(serverSide), client.connect(clientSide)]);
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content as { text: string }[])[0].text;
  return res.isError ? { error: text } : JSON.parse(text);
}

beforeEach(() => {
  db.rows = [];
});

it("get_dst_stats lists teams alphabetically and filters by code in any case", async () => {
  db.rows = [{ doc: { week: 3, teams: [{ team: "KC" }, { team: "BAL" }] } }];
  expect(await call("get_dst_stats")).toEqual({ week: 3, teams: [{ team: "BAL" }, { team: "KC" }] });
  expect((await call("get_dst_stats", { team: "kc" })).teams).toEqual([{ team: "KC" }]);
});

it("get_dst_stats says so when nothing is published", async () => {
  expect(await call("get_dst_stats")).toEqual({ error: "No D/ST rankings published yet." });
});

it("get_position_allowed returns only the stats that apply to the position", async () => {
  db.rows = [
    { team: "KC", position: "WR", ppg: 30, passing_yards: 0, receiving_yards: 150 },
    { team: "KC", position: "QB", ppg: 18, passing_yards: 240, receiving_yards: 0 },
    { team: "BAL", position: "QB", ppg: 15, passing_yards: 200, receiving_yards: 0 },
  ];
  expect(await call("get_position_allowed", { team: "kc" })).toEqual([
    { team: "KC", position: "QB", ppg: 18, passing_yards: 240 },
    { team: "KC", position: "WR", ppg: 30, receiving_yards: 150 },
  ]);
});

it("get_receiver_alignment filters by part of a name and exact team", async () => {
  db.rows = [
    { player: "CeeDee Lamb", team: "DAL" },
    { player: "George Pickens", team: "DAL" },
    { player: "Lamb Other", team: "KC" },
  ];
  expect(await call("get_receiver_alignment", { player: "lamb", team: "dal" })).toEqual([{ player: "CeeDee Lamb", team: "DAL" }]);
});

it("rejects input outside the schema", async () => {
  expect(await call("get_kicker_streamers", { week: 19 })).toHaveProperty("error");
});
