import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { WeekCalendar } from "@/nba/components/WeekCalendar";

const fetchMock = vi.fn();

beforeEach(() => {
  // Sunday: the week must still be the one that began the previous Monday.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 6, 22) });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset().mockResolvedValue({
    ok: true,
    json: async () => ({
      games: [
        { game_date: "2026-11-30", home_team: "Brooklyn Nets", away_team: "Boston Celtics" },
        { game_date: "2026-12-06", home_team: "Portland Trail Blazers", away_team: "Utah Jazz" },
      ],
    }),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("puts each game on its day of the Monday-Sunday week", async () => {
  render(<WeekCalendar selectedTeams={new Set(["Boston Celtics", "Utah Jazz"])} />);
  const monday = (await screen.findByText("Mon 30")).closest("li")!;
  expect(within(monday).getByText("Celtics")).toBeInTheDocument();
  expect(fetchMock.mock.calls[0][0]).toBe("/api/games?start=2026-11-30&end=2026-12-06");

  const sunday = screen.getByText("Trail Blazers").closest("[aria-current=date]") as HTMLElement;
  expect(within(sunday).getByText("Jazz")).toBeInTheDocument();
  expect(screen.getAllByText("No games")).toHaveLength(5);
});

it("hides games with no selected team", async () => {
  render(<WeekCalendar selectedTeams={new Set(["Utah Jazz"])} />);
  expect(await screen.findByText("Jazz")).toBeInTheDocument();
  expect(screen.queryByText("Celtics")).not.toBeInTheDocument();
});

it("lists a team's other games of the week in date order, including unselected opponents", async () => {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({
      games: [
        { game_date: "2026-12-04", home_team: "Boston Celtics", away_team: "Utah Jazz" },
        { game_date: "2026-11-30", home_team: "Brooklyn Nets", away_team: "Boston Celtics" },
        { game_date: "2026-12-02", home_team: "Miami Heat", away_team: "Boston Celtics" },
      ],
    }),
  });
  render(<WeekCalendar selectedTeams={new Set(["Brooklyn Nets"])} />);

  fireEvent.focus(await screen.findByText("Celtics"));
  const tip = await screen.findByRole("tooltip");
  expect(within(tip).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Wed 2 @ Heat", "Fri 4 vs Jazz"]);
});

it("says so when a team has no other games", async () => {
  render(<WeekCalendar selectedTeams={new Set(["Utah Jazz"])} />);
  fireEvent.focus(await screen.findByText("Jazz"));
  expect(await screen.findByRole("tooltip")).toHaveTextContent("No other games this week");
});

it("shows an error when the request fails", async () => {
  fetchMock.mockResolvedValue({ ok: false });
  render(<WeekCalendar selectedTeams={new Set()} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Failed to fetch");
});
