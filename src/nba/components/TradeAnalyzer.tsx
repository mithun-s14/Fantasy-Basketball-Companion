"use client";

import { useId, useState } from "react";
import { X } from "lucide-react";
import { Panel } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { playerNameKey } from "@/nba/constants";
import { CATEGORIES, type Category } from "@/nba/league";
import {
  categoryValue,
  compareTrade,
  formatCategory,
  type Basis,
  type CategoryChange,
  type TradePlayer,
} from "@/nba/trade";

const MAX_MATCHES = 6;
const RESULT_CLASS: Record<CategoryChange["result"], string> = {
  gain: "bg-[var(--green-soft)] text-[var(--green)]",
  loss: "bg-[var(--red-soft)] text-[var(--red)]",
  even: "text-muted-foreground",
};
const RESULT_LABEL: Record<CategoryChange["result"], string> = { gain: "Gain", loss: "Loss", even: "Even" };

function SidePicker({
  title,
  available,
  picked,
  onAdd,
  onRemove,
}: {
  title: string;
  available: TradePlayer[];
  picked: TradePlayer[];
  onAdd: (name: string) => void;
  onRemove: (name: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const key = playerNameKey(query);
  const matches =
    key.length < 2 ? [] : available.filter((p) => playerNameKey(p.player_name).includes(key)).slice(0, MAX_MATCHES);

  const add = (name: string) => {
    onAdd(name);
    setQuery("");
  };

  return (
    <Panel title={`${title} (${picked.length})`}>
      <div className="space-y-3 p-4">
        <Label htmlFor={id}>Add a player</Label>
        <Input
          id={id}
          type="search"
          autoComplete="off"
          placeholder="Search by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length > 0) add(matches[0].player_name);
          }}
        />
        {matches.length > 0 && (
          <ul aria-label={`${title} matches`} className="divide-y divide-border rounded-md border border-border">
            {matches.map((p) => (
              <li key={p.player_name}>
                <button
                  type="button"
                  onClick={() => add(p.player_name)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent focus-visible:bg-accent"
                >
                  <span className="font-medium">{p.player_name}</span>
                  <span className="truncate text-xs text-muted-foreground">{p.nba_team}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {key.length >= 2 && matches.length === 0 && (
          <p className="text-sm text-muted-foreground">No available player matches that name.</p>
        )}
        {picked.length > 0 && (
          <ul aria-label={title} className="flex flex-wrap gap-2">
            {picked.map((p) => (
              <li key={p.player_name} className="flex items-center gap-1 rounded-md bg-secondary py-1 pl-2.5 pr-1 text-sm">
                {p.player_name}
                <button
                  type="button"
                  aria-label={`Remove ${p.player_name}`}
                  onClick={() => onRemove(p.player_name)}
                  className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

function SideRows({
  title,
  players,
  categories,
  basis,
  season,
}: {
  title: string;
  players: TradePlayer[];
  categories: Category[];
  basis: Basis;
  season: string;
}) {
  return (
    <>
      <TableRow className="hover:bg-transparent">
        <TableCell
          colSpan={categories.length + 2}
          className="bg-muted/40 py-1.5 pl-5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
        >
          {title}
        </TableCell>
      </TableRow>
      {players.map((p) => (
        <TableRow key={p.player_name}>
          <TableCell className="whitespace-nowrap pl-5">
            <p className="font-medium">{p.player_name}</p>
            <p className="text-xs text-muted-foreground">
              {p.nba_team}
              {p.season !== season && <span className="ml-1.5 text-[var(--amber)]">{p.season} stats</span>}
            </p>
          </TableCell>
          <TableCell className="text-right tabular-nums text-muted-foreground">{p.gp ?? "–"}</TableCell>
          {categories.map((c) => (
            <TableCell key={c} className="text-right tabular-nums">
              {formatCategory(c, categoryValue([p], c))}
            </TableCell>
          ))}
        </TableRow>
      ))}
      <TableRow className="font-semibold">
        <TableCell className="pl-5">
          {title} {basis}
        </TableCell>
        <TableCell />
        {categories.map((c) => (
          <TableCell key={c} className="text-right tabular-nums">
            {formatCategory(c, categoryValue(players, c, basis), basis)}
          </TableCell>
        ))}
      </TableRow>
    </>
  );
}

interface Props {
  players: TradePlayer[];
  /** Season in progress; players on older stats are labeled. */
  season: string;
  initialCategories: Category[];
}

export function TradeAnalyzer({ players, season, initialCategories }: Props) {
  const [sentNames, setSentNames] = useState<string[]>([]);
  const [receivedNames, setReceivedNames] = useState<string[]>([]);
  const [selected, setSelected] = useState(initialCategories);
  const [basis, setBasis] = useState<Basis>("total");

  const categories = CATEGORIES.filter((c) => selected.includes(c));
  const sent = players.filter((p) => sentNames.includes(p.player_name));
  const received = players.filter((p) => receivedNames.includes(p.player_name));
  const available = players.filter((p) => !sentNames.includes(p.player_name) && !receivedNames.includes(p.player_name));
  const ready = sent.length > 0 && received.length > 0;
  const changes = compareTrade(sent, received, categories, basis);
  const named = (result: CategoryChange["result"]) => changes.filter((c) => c.result === result).map((c) => c.category);
  const gains = named("gain");
  const losses = named("loss");

  // The last category stays on, so there is always something to compare.
  const toggleCategory = (c: Category) =>
    setSelected((prev) => (!prev.includes(c) ? [...prev, c] : prev.length > 1 ? prev.filter((x) => x !== c) : prev));

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6">
      <div className="grid gap-6 md:grid-cols-2">
        <SidePicker
          title="You send"
          available={available}
          picked={sent}
          onAdd={(name) => setSentNames((n) => [...n, name])}
          onRemove={(name) => setSentNames((n) => n.filter((x) => x !== name))}
        />
        <SidePicker
          title="You receive"
          available={available}
          picked={received}
          onAdd={(name) => setReceivedNames((n) => [...n, name])}
          onRemove={(name) => setReceivedNames((n) => n.filter((x) => x !== name))}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="group" aria-label="Scoring categories" className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((c) => (
            <Button
              key={c}
              type="button"
              size="sm"
              variant={selected.includes(c) ? "default" : "outline"}
              aria-pressed={selected.includes(c)}
              onClick={() => toggleCategory(c)}
            >
              {c}
            </Button>
          ))}
        </div>
        <div role="group" aria-label="Compare by" className="flex items-center gap-2">
          {(["total", "average"] as const).map((b) => (
            <Button
              key={b}
              type="button"
              size="sm"
              variant={basis === b ? "default" : "outline"}
              aria-pressed={basis === b}
              onClick={() => setBasis(b)}
            >
              {b === "total" ? "Totals" : "Averages"}
            </Button>
          ))}
        </div>
      </div>

      {!ready ? (
        <p className="rounded-lg border border-border bg-card px-5 py-10 text-center text-sm text-muted-foreground">
          Add at least one player to each side to compare the trade.
        </p>
      ) : (
        <section aria-label="Trade result" className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="space-y-1 border-b border-border px-5 py-4 text-sm">
            <p>
              <span className="font-semibold text-[var(--green)]">Gain {gains.length}</span>
              {gains.length > 0 && `: ${gains.join(", ")}`}
            </p>
            <p>
              <span className="font-semibold text-[var(--red)]">Lose {losses.length}</span>
              {losses.length > 0 && `: ${losses.join(", ")}`}
            </p>
            {sent.length !== received.length && basis === "total" && (
              <p className="text-muted-foreground">
                The sides are uneven, so totals favor the one with more players. Averages compare per player.
              </p>
            )}
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5 text-xs uppercase tracking-wider">Per game</TableHead>
                <TableHead className="text-right text-xs uppercase tracking-wider">GP</TableHead>
                {categories.map((c) => (
                  <TableHead key={c} className="text-right text-xs uppercase tracking-wider">
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              <SideRows title="Sent" players={sent} categories={categories} basis={basis} season={season} />
              <SideRows title="Received" players={received} categories={categories} basis={basis} season={season} />
              <TableRow className="border-t-2 font-semibold">
                <TableCell className="pl-5">Net change</TableCell>
                <TableCell />
                {changes.map(({ category, net, result }) => (
                  <TableCell key={category} className={cn("text-right tabular-nums", RESULT_CLASS[result])}>
                    {net !== null && net > 0 && "+"}
                    {formatCategory(category, net, basis)}
                    <span className="block text-[10px] uppercase">{net === null ? "No data" : RESULT_LABEL[result]}</span>
                  </TableCell>
                ))}
              </TableRow>
            </TableBody>
          </Table>
        </section>
      )}
    </div>
  );
}
