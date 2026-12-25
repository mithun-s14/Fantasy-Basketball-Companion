import { expect, it } from "vitest";
import { safeNext } from "./safe-next";

it.each(["/", "/draft", "/matchup?opponent=1&x=2", "/nfl/kickers?week=5#top"])("keeps %s", (next) => {
  expect(safeNext(next)).toBe(next);
});

it.each([
  null, undefined, "", "https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/.//evil.com", "javascript:alert(1)", "http://",
  "/auth", "/auth?next=/auth", "/auth/callback",
])("sends %s to /roster", (next) => {
  expect(safeNext(next)).toBe("/roster");
});
