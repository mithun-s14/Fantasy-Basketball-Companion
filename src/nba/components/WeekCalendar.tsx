"use client";

import { useEffect, useState } from "react";
import { addDays, format, isSameDay, parseISO, startOfWeek } from "date-fns";
import { Loader2 } from "lucide-react";
import type { Game } from "@/nba/types";
import { NBA_TEAM_COLORS } from "@/nba/constants";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** "Boston Celtics" -> "Celtics". Portland is the only two-word nickname. */
const nickname = (team: string) =>
  team.endsWith("Trail Blazers") ? "Trail Blazers" : team.slice(team.lastIndexOf(" ") + 1);

/** A team name that lists the team's other games of the week on hover or keyboard focus. */
function TeamName({ team, date, games }: { team: string; date: string; games: Game[] }) {
  const others = games
    .filter((g) => g.game_date !== date && (g.home_team === team || g.away_team === team))
    .sort((a, b) => a.game_date.localeCompare(b.game_date));
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="cursor-help">{nickname(team)}</span>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={4}>
        <p className="font-semibold">{team}</p>
        {others.length === 0 ? (
          <p>No other games this week</p>
        ) : (
          <>
            <p>Also plays</p>
            <ul>
              {others.map((g) => (
                <li key={g.game_date}>
                  {format(parseISO(g.game_date), "EEE d")}{" "}
                  {g.home_team === team ? `vs ${nickname(g.away_team)}` : `@ ${nickname(g.home_team)}`}
                </li>
              ))}
            </ul>
          </>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

/** Every game of the current Monday-Sunday week, independent of the page's date range. */
export function WeekCalendar({ selectedTeams }: { selectedTeams: Set<string> }) {
  // Set together in the effect so the server never renders dates in its own timezone.
  const [week, setWeek] = useState<{ today: Date; days: Date[]; games: Game[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const today = new Date();
    const monday = startOfWeek(today, { weekStartsOn: 1 });
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

    fetch(`/api/games?start=${format(days[0], "yyyy-MM-dd")}&end=${format(days[6], "yyyy-MM-dd")}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch this week's games");
        return res.json();
      })
      .then((data) => setWeek({ today, days, games: data.games }))
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      });

    return () => controller.abort();
  }, []);

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">This week</h2>
        {week && (
          <p className="text-xs text-muted-foreground">
            {format(week.days[0], "MMM d")} – {format(week.days[6], "MMM d, yyyy")}
          </p>
        )}
      </div>

      {error ? (
        <p role="alert" className="p-4 text-sm text-destructive">{error}</p>
      ) : !week ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading this week's games" />
        </div>
      ) : (
        <TooltipProvider delayDuration={200} disableHoverableContent>
          <ol className="grid gap-px bg-border md:grid-cols-4 xl:grid-cols-7">
            {week.days.map((day) => {
              const date = format(day, "yyyy-MM-dd");
              const games = week.games.filter(
                (g) => g.game_date === date && (selectedTeams.has(g.home_team) || selectedTeams.has(g.away_team)),
              );
              const isToday = isSameDay(day, week.today);
              return (
                <li key={date} aria-current={isToday ? "date" : undefined} className="min-w-0 bg-card p-3">
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <h3 className={`text-sm font-semibold ${isToday ? "text-primary" : ""}`}>
                      {format(day, "EEE d")}
                      {isToday && <span className="ml-1.5 text-xs font-medium">Today</span>}
                    </h3>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {games.length} {games.length === 1 ? "game" : "games"}
                    </span>
                  </div>
                  {games.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No games</p>
                  ) : (
                    <ul className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
                      {games.map((g) => (
                        <li
                          key={g.away_team + g.home_team}
                          className="rounded-md bg-secondary px-2 py-1 text-xs"
                        >
                          {[g.away_team, g.home_team].map((team, i) => (
                            <p key={team} className={selectedTeams.has(team) ? "font-medium" : "text-muted-foreground"}>
                              <span
                                aria-hidden
                                className={`mr-1.5 inline-block size-2 rounded-full align-middle ring-1 ring-foreground/15 ${selectedTeams.has(team) ? "" : "opacity-40"}`}
                                style={{ backgroundColor: NBA_TEAM_COLORS[team] }}
                              />
                              {i === 1 && <span className="text-muted-foreground">@ </span>}
                              <TeamName team={team} date={date} games={week.games} />
                            </p>
                          ))}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </TooltipProvider>
      )}
    </section>
  );
}
