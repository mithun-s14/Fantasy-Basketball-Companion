import { expect, it } from "vitest";
import { searchPlayers } from "./nba-players";

const players = ["LeBron James", "James Harden", "Bronny James", "Luka Dončić"].map((name) => ({ name, team: "T" }));
const names = (q: string, limit?: number) => searchPlayers(players, q, limit).map((p) => p.name);

it("matches the start of any part of the name, ignoring case", () => {
  expect(names("jam")).toEqual(["LeBron James", "James Harden", "Bronny James"]);
  expect(names("bron")).toEqual(["Bronny James"]);
  expect(names("donč".normalize("NFD"))).toEqual(["Luka Dončić"]);
});

it("stops at the limit", () => {
  expect(names("james", 2)).toHaveLength(2);
});
