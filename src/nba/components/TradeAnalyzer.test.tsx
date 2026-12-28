import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { TradeAnalyzer } from "./TradeAnalyzer";
import { CATEGORIES } from "@/nba/league";
import type { TradePlayer } from "@/nba/trade";

const base = { nba_team: "Los Angeles Lakers", season: "2026-27", gp: 30, ast: 5, stl: 1, blk: 1, three_pm: 2, fgm: 5, fga: 10, ftm: 4, fta: 5 };
const players: TradePlayer[] = [
  { ...base, player_name: "Luka Dončić", pts: 30, reb: 5, tov: 4 },
  { ...base, player_name: "Nikola Jokić", pts: 25, reb: 12, tov: 3, season: "2025-26" },
];

const search = (side: number, text: string) =>
  fireEvent.change(screen.getAllByLabelText("Add a player")[side], { target: { value: text } });

it("picks both sides without accents and labels each category gain or loss", () => {
  render(<TradeAnalyzer players={players} season="2026-27" initialCategories={[...CATEGORIES]} />);
  expect(screen.getByText(/add at least one player to each side/i)).toBeInTheDocument();

  search(0, "doncic");
  fireEvent.click(screen.getByRole("button", { name: /Luka Dončić/ }));
  // A picked player can't also go on the other side.
  search(1, "doncic");
  expect(screen.getByText(/no available player/i)).toBeInTheDocument();
  search(1, "jokic");
  fireEvent.click(screen.getByRole("button", { name: /Nikola Jokić/ }));

  const net = () => within(screen.getByRole("row", { name: /net change/i })).getAllByRole("cell").slice(2).map((c) => c.textContent);
  expect(net()).toEqual(["-5.0Loss", "+7.0Gain", "0.0Even", "0.0Even", "0.0Even", "0.0Even", "0.0Even", "0.0Even", "-1.0Gain"]);
  expect(screen.getByText("2025-26 stats")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "TO" }));
  expect(net()).toHaveLength(8);
});
