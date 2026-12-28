"use client";

import { useState, useEffect, useActionState, useRef, useMemo, useId } from "react";
import { useRouter } from "next/navigation";
import { format, parseISO, startOfWeek, endOfWeek } from "date-fns";
import { Trash2, AlertTriangle } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateRangeSelector } from "@/nba/components/DateRangeSelector";
import { InjuryEditor } from "@/nba/components/InjuryEditor";
import { OpponentPicker } from "@/nba/components/OpponentPicker";
import { RosterScan } from "@/nba/components/RosterScan";
import { MatchupProjectionTable } from "@/nba/components/MatchupProjectionTable";
import { computeMatchup } from "@/nba/matchup";
import { countMissedGames, playerKey, type Injury } from "@/nba/injuries";
import { NBA_TEAMS } from "@/nba/constants";
import {
  addOpponentPlayer,
  addOpponentPlayers,
  removeOpponentPlayer,
} from "@/app/(main)/matchup/actions";
import type { Game, Opponent, RosterPlayer, OpponentPlayer, PlayerStats } from "@/nba/types";
import type { MatchupResult } from "@/nba/matchup";

// --------------------------------------------------------------------------
// Shared sub-components (same patterns as RosterClient)
// --------------------------------------------------------------------------

interface PlayerSuggestion {
  name: string;
  team: string;
}

function SelectWithHidden({
  name,
  placeholder,
  externalValue,
}: {
  name: string;
  placeholder: string;
  externalValue?: string;
}) {
  const [value, setValue] = useState(externalValue ?? "");
  useEffect(() => {
    if (externalValue !== undefined) setValue(externalValue);
  }, [externalValue]);

  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select value={value} onValueChange={setValue}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {NBA_TEAMS.map((team) => (
            <SelectItem key={team} value={team}>
              {team}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}

function PlayerAutocomplete({
  onSelect,
  resetKey,
}: {
  onSelect: (player: PlayerSuggestion) => void;
  resetKey: number;
}) {
  const [inputValue, setInputValue] = useState("");
  const [suggestions, setSuggestions] = useState<PlayerSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = useId();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInputValue("");
    setSuggestions([]);
    setIsOpen(false);
    setActiveIndex(-1);
  }, [resetKey]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // C2: cleanup effect — abort any in-flight request on unmount
  useEffect(() => {
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, []);

  function triggerSearch(val: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();
    if (val.trim().length < 2) { setSuggestions([]); setIsOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const res = await fetch(`/api/players?search=${encodeURIComponent(val)}`, { signal: controller.signal });
        if (res.ok) {
          const data = await res.json();
          const list: PlayerSuggestion[] = Array.isArray(data) ? data : [];
          setSuggestions(list);
          setIsOpen(list.length > 0);
          setActiveIndex(-1);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") { /* ignore */ }
      } finally {
        if (abortRef.current === controller) setLoading(false);
      }
    }, 250);
  }

  function handleSelect(player: PlayerSuggestion) {
    setInputValue(player.name);
    setSuggestions([]);
    setIsOpen(false);
    setActiveIndex(-1);
    onSelect(player);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!isOpen) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex((i) => Math.max(i - 1, -1)); }
    else if (e.key === "Enter" && activeIndex >= 0) { e.preventDefault(); handleSelect(suggestions[activeIndex]); }
    else if (e.key === "Escape") setIsOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <Input
        name="player_name"
        placeholder="e.g. Jayson Tatum"
        value={inputValue}
        onChange={(e) => { setInputValue(e.target.value); triggerSearch(e.target.value); }}
        onKeyDown={handleKeyDown}
        onFocus={() => suggestions.length > 0 && setIsOpen(true)}
        autoComplete="off"
        required
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={listboxId}
      />
      {loading && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
          <div className="w-3.5 h-3.5 border-2 border-border border-t-primary rounded-full animate-spin" />
        </div>
      )}
      {isOpen && suggestions.length > 0 && (
        <ul id={listboxId} role="listbox" className="absolute z-50 w-full mt-1 bg-popover border border-border rounded-lg shadow-2xl overflow-hidden">
          {suggestions.map((player, i) => (
            <li
              key={player.name}
              role="option"
              aria-selected={i === activeIndex}
              onMouseDown={(e) => { e.preventDefault(); handleSelect(player); }}
              className={`flex items-center justify-between px-4 py-2.5 cursor-pointer gap-4 ${i === activeIndex ? "bg-accent" : "hover:bg-accent/50"}`}
            >
              <span className="text-sm font-medium text-foreground">{player.name}</span>
              <span className="text-xs text-muted-foreground shrink-0">{player.team}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// I1: removed onSuccess prop — AddOpponentForm handles its own refresh
function AddOpponentForm({ opponentId }: { opponentId: string }) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(addOpponentPlayer, null);
  const [resetKey, setResetKey] = useState(0);
  const [selectedTeam, setSelectedTeam] = useState("");

  // C1: removed onSuccess() call; only state changes + router.refresh()
  useEffect(() => {
    if (state && "success" in state) {
      setResetKey((k) => k + 1);
      setSelectedTeam("");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="opponent_id" value={opponentId} />
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start">
        <div className="space-y-1.5">
          <Label>Player name</Label>
          <PlayerAutocomplete onSelect={(p) => setSelectedTeam(p.team)} resetKey={resetKey} />
        </div>
        <div className="space-y-1.5" key={resetKey}>
          <Label>NBA team</Label>
          <SelectWithHidden name="nba_team" placeholder="Select team" externalValue={selectedTeam} />
        </div>
        <Button type="submit" disabled={isPending} className="whitespace-nowrap self-end mb-1.5">
          {isPending ? "Adding\u2026" : "Add player"}
        </Button>
      </div>
      {state && "error" in state && (
        <p className="text-sm text-rose-400">{state.error}</p>
      )}
    </form>
  );
}

function RemoveOpponentButton({ playerId, onSuccess }: { playerId: string; onSuccess: () => void }) {
  const [state, formAction, isPending] = useActionState(removeOpponentPlayer, null);

  // C1: store onSuccess in a ref to avoid stale closure
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => { onSuccessRef.current = onSuccess; });

  useEffect(() => {
    if (state && "success" in state) onSuccessRef.current();
  }, [state]);

  return (
    <form action={formAction}>
      <input type="hidden" name="player_id" value={playerId} />
      <Button type="submit" variant="ghost" size="icon" disabled={isPending}
        aria-label="Remove player"
        className="text-muted-foreground hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
      >
        <Trash2 className="w-4 h-4" />
      </Button>
    </form>
  );
}

// --------------------------------------------------------------------------
// RosterColumn: renders a player list with optional add form
// --------------------------------------------------------------------------
function RosterColumn({
  title,
  players,
  missingNames,
  injuries,
  gameCounts,
  missedGames,
  opponentId,
  onRemove,
}: {
  title: string;
  players: (RosterPlayer | OpponentPlayer)[];
  missingNames: Set<string>;
  injuries: Map<string, Injury>;
  gameCounts: Record<string, number>;
  missedGames: (player: RosterPlayer) => number;
  /** Set for an opponent's roster, which is edited here. */
  opponentId?: string;
  onRemove?: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold">{title} <span className="text-muted-foreground">({players.length})</span></h2>

      {opponentId && (
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Add player</p>
          {/* I1: removed dead onSuccess={() => {}} prop */}
          <AddOpponentForm opponentId={opponentId} />
          <RosterScan
            rosterNames={players.map((p) => p.player_name)}
            owner="their"
            onAdd={(names) => addOpponentPlayers(opponentId, names)}
          />
        </div>
      )}

      {players.length === 0 ? (
        <p className="text-sm text-muted-foreground py-4">No players yet.</p>
      ) : (
        <div className="divide-y divide-border border border-border rounded-2xl overflow-hidden">
          {players.map((player) => {
            const injury = injuries.get(playerKey(player.player_name));
            const missed = missedGames(player);
            return (
            <div key={player.id} className="flex items-center justify-between px-4 py-3 bg-card hover:bg-accent/50 transition-colors">
              <div className="flex items-center gap-2 min-w-0">
                <div>
                  <p className="text-sm font-medium text-foreground truncate">{player.player_name}</p>
                  <p className="text-xs text-muted-foreground">{player.nba_team}</p>
                  {injury && (
                    <p className={`text-xs break-words ${missed > 0 ? "text-[var(--amber)]" : "text-muted-foreground"}`}>
                      {injury.injury}, out {format(parseISO(injury.out_from), "MMM d")}
                      {injury.returns_on ? `, back ${format(parseISO(injury.returns_on), "MMM d")}` : ", no return date"}
                      {missed > 0 && ` · misses ${missed} of ${gameCounts[player.nba_team]} games`}
                    </p>
                  )}
                </div>
                {missingNames.has(player.player_name) && (
                  // I3: added role="img" for proper ARIA semantics
                  <AlertTriangle role="img" aria-label="No stats available" className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
              </div>
              <div className="flex shrink-0 items-center">
                <InjuryEditor playerName={player.player_name} injury={injury} />
                {onRemove && (
                  <RemoveOpponentButton playerId={player.id} onSuccess={() => onRemove(player.id)} />
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// --------------------------------------------------------------------------
// MatchupClient: main exported component
// --------------------------------------------------------------------------
interface Props {
  userPlayers: RosterPlayer[];
  opponents: Opponent[];
  selectedOpponent: Opponent | null;
  opponentPlayers: OpponentPlayer[];
  injuries: Injury[];
  allStats: PlayerStats[];
}

export function MatchupClient({
  userPlayers,
  opponents,
  selectedOpponent,
  opponentPlayers,
  injuries,
  allStats,
}: Props) {
  const router = useRouter();
  // Default to the current fantasy week: Monday through Sunday
  const [startDate, setStartDate] = useState<Date | undefined>(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [endDate, setEndDate] = useState<Date | undefined>(() => endOfWeek(new Date(), { weekStartsOn: 1 }));
  const [gameCounts, setGameCounts] = useState<Record<string, number>>({});
  const [games, setGames] = useState<Game[]>([]);
  const [isLoadingGames, setIsLoadingGames] = useState(false);
  const [gameError, setGameError] = useState<string | null>(null);
  const [oppPlayers, setOppPlayers] = useState<OpponentPlayer[]>(opponentPlayers);

  // Sync server-refreshed opponentPlayers into local state
  useEffect(() => { setOppPlayers(opponentPlayers); }, [opponentPlayers]);

  // I5: fetch game counts — only clear loading on success or real error, not AbortError
  useEffect(() => {
    if (!startDate || !endDate) { setGameCounts({}); setGames([]); return; }
    const controller = new AbortController();
    setIsLoadingGames(true);
    setGameError(null);
    const s = format(startDate, "yyyy-MM-dd");
    const e = format(endDate, "yyyy-MM-dd");
    fetch(`/api/games?start=${s}&end=${e}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch schedule");
        return res.json();
      })
      .then((data) => {
        setGameCounts(data.gameCounts ?? {});
        setGames(data.games ?? []);
        setIsLoadingGames(false);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          setGameError(err.message);
          setIsLoadingGames(false);
        }
      });
    return () => controller.abort();
  }, [startDate, endDate]);

  // Compute projection (season averages only; the scraper doesn't collect last-10)
  const effectiveStatType = "season";

  const injuryByPlayer = useMemo(() => new Map(injuries.map((i) => [i.player_name, i])), [injuries]);
  function missedGames(player: RosterPlayer): number {
    const injury = injuryByPlayer.get(playerKey(player.player_name));
    return injury ? countMissedGames(injury, player.nba_team, games) : 0;
  }

  const result: MatchupResult | null =
    userPlayers.length > 0 && oppPlayers.length > 0 && !isLoadingGames
      ? computeMatchup(userPlayers, oppPlayers, allStats, gameCounts, effectiveStatType, missedGames)
      : null;

  // M1: memoize derived Sets to avoid recomputation on every render
  const statNames = useMemo(
    () => new Set(
      allStats.filter((s) => s.stat_type === effectiveStatType).map((s) => s.player_name.normalize("NFC").toLowerCase())
    ),
    [allStats, effectiveStatType]
  );
  const missingUserNames = useMemo(
    () => new Set(
      userPlayers.filter((p) => !statNames.has(p.player_name.normalize("NFC").toLowerCase())).map((p) => p.player_name)
    ),
    [userPlayers, statNames]
  );
  const missingOppNames = useMemo(
    () => new Set(
      oppPlayers.filter((p) => !statNames.has(p.player_name.normalize("NFC").toLowerCase())).map((p) => p.player_name)
    ),
    [oppPlayers, statNames]
  );
  const hasMissing = missingUserNames.size > 0 || missingOppNames.size > 0;

  return (
    <div className="flex-1">
      <div className="px-4 sm:px-6 py-6">
        <div className="space-y-6">

          <PageHeader
            title="Matchup Estimator"
            description="Compare your roster against your opponent's across 9 H2H categories. Games a player misses through injury don't count."
          />

          {/* Controls */}
          <div className="bg-card rounded-lg border border-border p-4 flex flex-col sm:flex-row gap-6 items-start sm:items-end">
            <div className="flex-1">
              <DateRangeSelector
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
              />
            </div>
          </div>

          {gameError && (
            <div className="p-4 bg-destructive/10 rounded-lg border border-destructive/30">
              <p className="text-sm text-rose-300">{gameError}</p>
            </div>
          )}

          {hasMissing && (
            <div className="p-4 bg-amber-400/10 rounded-lg border border-amber-400/30 flex gap-2 items-start">
              <AlertTriangle className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
              <p className="text-sm text-amber-200">
                Some players are missing stats (shown with warning icon). Totals for those rosters are incomplete.
                Stats update daily — check back tomorrow if a player was recently added.
              </p>
            </div>
          )}

          {/* Two-column rosters */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <RosterColumn
              title="Your Roster"
              players={userPlayers}
              missingNames={missingUserNames}
              injuries={injuryByPlayer}
              gameCounts={gameCounts}
              missedGames={missedGames}
            />
            {/* Keyed so a half-finished form or scan never carries over to another opponent */}
            <div key={selectedOpponent?.id} className="flex flex-col gap-4">
              <OpponentPicker opponents={opponents} selected={selectedOpponent} />
              {selectedOpponent ? (
                <RosterColumn
                  title={selectedOpponent.name}
                  players={oppPlayers}
                  missingNames={missingOppNames}
                  injuries={injuryByPlayer}
                  gameCounts={gameCounts}
                  missedGames={missedGames}
                  opponentId={selectedOpponent.id}
                  onRemove={(id) => {
                    setOppPlayers((prev) => prev.filter((p) => p.id !== id));
                    router.refresh();
                  }}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Name your opponent, then add their players by name or from a screenshot. They stay saved for
                  the next time you face them.
                </p>
              )}
            </div>
          </div>

          {/* Projection table */}
          {result ? (
            <MatchupProjectionTable result={result} />
          ) : (
            <div className="bg-card rounded-xl border border-border p-10 text-center text-muted-foreground">
              {userPlayers.length === 0 || oppPlayers.length === 0
                ? "Add players to both rosters to see the projection."
                : allStats.length === 0
                ? "No player stats available yet. Stats are seeded daily — check back tomorrow."
                : "Loading game schedule\u2026"}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
