import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { saveInjury, clearInjury, refresh } = vi.hoisted(() => ({
  saveInjury: vi.fn(),
  clearInjury: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
// Next bundles React 19; Vitest loads React 18, which lacks these hooks
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useActionState: () => [null, () => {}, false],
  useOptimistic: (value: unknown) => [value, () => {}],
}));
vi.mock("@/app/(main)/roster/actions", () => ({ scanRoster: vi.fn() }));
vi.mock("@/app/(main)/matchup/actions", () => ({
  saveInjury, clearInjury,
  addOpponentPlayer: vi.fn(), addOpponentPlayers: vi.fn(), removeOpponentPlayer: vi.fn(),
  createOpponent: vi.fn(), deleteOpponent: vi.fn(),
}));

import { MatchupClient } from "@/nba/components/MatchupClient";
import type { Injury } from "@/nba/injuries";
import type { PlayerStats } from "@/nba/types";

const player = (player_name: string, nba_team: string) => ({ id: player_name, player_name, nba_team, created_at: "" });
const stats = (player_name: string, pts: number): PlayerStats => ({
  id: player_name, player_name, nba_team: "", stat_type: "season", season: "2026-27", gp: 30, updated_at: "",
  pts, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, three_pm: 0, fgm: 0, fga: 0, ftm: 0, fta: 0,
});

function show(injuries: Injury[]) {
  render(
    <MatchupClient
      userPlayers={[player("Nikola Jokić", "Denver Nuggets")]}
      opponents={[{ id: "o1", name: "Rival" }]}
      selectedOpponent={{ id: "o1", name: "Rival" }}
      opponentPlayers={[player("Jayson Tatum", "Boston Celtics")]}
      injuries={injuries}
      allStats={[stats("Nikola Jokić", 30), stats("Jayson Tatum", 25)]}
    />
  );
}
const pointsRow = async () => within((await screen.findByText("PTS")).closest("tr")!).getAllByRole("cell").map((c) => c.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({
      gameCounts: { "Denver Nuggets": 2, "Boston Celtics": 2 },
      games: ["2026-12-28", "2026-12-31"].map((game_date) => ({
        game_date, home_team: "Denver Nuggets", away_team: "Boston Celtics",
      })),
    }),
  })));
});

it("leaves out the games injured players miss, on both rosters", async () => {
  show([
    { player_name: "nikola jokić", injury: "Wrist", out_from: "2026-12-20", returns_on: "2026-12-31" },
    { player_name: "jayson tatum", injury: "Achilles", out_from: "2026-12-01", returns_on: null },
  ]);
  expect(await pointsRow()).toEqual(["PTS", "30.0", "vs", "0.0"]);
  expect(screen.getByText(/Wrist.*misses 1 of 2 games/)).toBeInTheDocument();
});

it("saves an injury from the player's row and keeps the form open on an error", async () => {
  saveInjury.mockResolvedValueOnce({ error: "Nope" }).mockResolvedValueOnce({ success: true });
  show([]);
  expect(await pointsRow()).toEqual(["PTS", "60.0", "vs", "50.0"]);
  fireEvent.click(screen.getByRole("button", { name: "Add injury for Jayson Tatum" }));
  fireEvent.change(screen.getByLabelText("Injury"), { target: { value: "Knee" } });
  const form = screen.getByLabelText("Injury").closest("form")!;

  fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
  expect(screen.getByLabelText("Injury")).toHaveValue("Knee");

  fireEvent.submit(form);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  const sent = Object.fromEntries(saveInjury.mock.calls[1][0] as FormData);
  expect(sent).toMatchObject({ player_name: "Jayson Tatum", injury: "Knee", returns_on: "" });
});
