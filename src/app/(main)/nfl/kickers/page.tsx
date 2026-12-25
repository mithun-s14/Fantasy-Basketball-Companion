import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { HeaderTip } from "@/nfl/HeaderTip";
import {
  BASES,
  type Basis,
  LAST_REGULAR_SEASON_WEEK,
  fetchWeekMatchups,
  kickerStats,
  loadKickerStats,
} from "@/nfl/kickers";

// Sortable numeric columns. Default is team FG attempts, highest first.
const SORTS = ["impliedTotal", "teamFga", "oppFgmAllowed", "teamRzTd", "oppRzTdAllowed"] as const;
const pct = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(0)}%`);
type Sort = (typeof SORTS)[number];

export default async function KickersPage({
  searchParams,
}: {
  searchParams: Promise<{ basis?: string; sort?: string; dir?: string; week?: string }>;
}) {
  const params = await searchParams;
  const basis: Basis = params.basis && params.basis in BASES ? (params.basis as Basis) : "season_avg";
  const sort: Sort = SORTS.includes(params.sort as Sort) ? (params.sort as Sort) : "teamFga";
  const dir = params.dir === "asc" ? "asc" : "desc";

  let currentWeek = 0;
  let week = 0;
  let picks: ReturnType<typeof kickerStats> = [];
  let error: string | null = null;
  try {
    const [current, stats] = await Promise.all([fetchWeekMatchups(), loadKickerStats()]);
    currentWeek = current.week;
    // Only this week through the end of the regular season can be picked.
    const requested = Number(params.week);
    week =
      Number.isInteger(requested) && requested > currentWeek && requested <= LAST_REGULAR_SEASON_WEEK
        ? requested
        : currentWeek;
    const { matchups } = week === currentWeek ? current : await fetchWeekMatchups(week);
    // Missing values (no line yet, red zone not scraped) sort last either way.
    picks = kickerStats(matchups, stats, basis).sort((a, b) =>
      a[sort] === null ? 1 : b[sort] === null ? -1 : (dir === "asc" ? 1 : -1) * (a[sort] - b[sort]),
    );
    if (!stats.length) error = "No kicker stats yet. Run npm run nfl:scrape-team-stats.";
  } catch (e) {
    error = e instanceof Error ? e.message : "Could not load kicker data.";
  }

  const href = (p: { basis?: Basis; sort?: Sort; dir?: string; week?: string }) =>
    `?${new URLSearchParams({ basis, sort, dir, week: String(week), ...p })}`;

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6">
      <PageHeader
        actions={
          <div role="group" aria-label="Stat basis" className="flex rounded-md border border-border p-0.5">
            {(Object.keys(BASES) as Basis[]).map((b) => (
              <Link
                key={b}
                href={href({ basis: b })}
                aria-current={b === basis ? "true" : undefined}
                className={cn(
                  "rounded px-3 py-1 text-sm",
                  b === basis ? "bg-[var(--accent-soft)] text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {BASES[b]}
              </Link>
            ))}
          </div>
        }
      />

      {error ? (
        <p className="rounded-lg border border-border bg-card px-5 py-10 text-center text-sm text-muted-foreground">{error}</p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <nav aria-label="NFL week" className="flex flex-wrap items-center gap-1 border-b border-border px-4 py-2">
            <span className="mr-1 mt-0.5 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Week</span>
            {Array.from({ length: LAST_REGULAR_SEASON_WEEK - currentWeek + 1 }, (_, i) => currentWeek + i).map((w) => (
              <Link
                key={w}
                href={href({ week: String(w) })}
                scroll={false}
                aria-current={w === week ? "page" : undefined}
                className={cn(
                  "rounded px-2.5 py-1 text-sm tabular-nums",
                  w === week ? "bg-[var(--accent-soft)] text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {w}
              </Link>
            ))}
          </nav>
          <div className="border-b border-border px-4 py-3 text-xs text-muted-foreground">
            Week {week} · Implied = Vegas team total · FG and red zone TD rates ({BASES[basis].toLowerCase()}); low red zone TD% means more drives end in FGs
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12 pl-5 text-xs uppercase tracking-wider">#</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Kicker (team)</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">
                    <HeaderTip tip="Dome or outdoors, plus the forecast once it's a few days out. Wind and rain make field goals harder.">Conditions</HeaderTip>
                  </TableHead>
                  {(
                    [
                      ["impliedTotal", "Implied", "Points Vegas expects the kicker's team to score, from the spread and over/under. Blank until a line is posted.", ""],
                      ["teamFga", "Team FGA", "Field goals the kicker's team attempts per game.", ""],
                      ["oppFgmAllowed", "Opp FGM allowed", "Field goals made per game against this opponent.", ""],
                      ["teamRzTd", "RZ TD%", "Share of the team's red zone trips (inside the 20) that end in a touchdown. Lower means more drives settle for field goals.", ""],
                      ["oppRzTdAllowed", "Opp RZ TD% allowed", "Share of red zone trips against this opponent that end in a touchdown. Lower means more drives settle for field goals.", "pr-5"],
                    ] as const
                  ).map(([key, label, tip, pad]) => (
                    <TableHead
                      key={key}
                      aria-sort={sort === key ? (dir === "asc" ? "ascending" : "descending") : undefined}
                      className={cn("text-right text-xs uppercase tracking-wider", pad)}
                    >
                      {/* First click sorts highest first; clicking the active column flips it. */}
                      <HeaderTip
                        href={href({ sort: key, dir: sort === key && dir === "desc" ? "asc" : "desc" })}
                        tip={tip}
                        className={cn(sort === key && "text-primary")}
                      >
                        {label}
                        {sort === key && (dir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                      </HeaderTip>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {picks.map((p, i) => (
                  <TableRow key={p.team}>
                    <TableCell className="pl-5 font-display text-base font-bold text-muted-foreground tabular-nums">{i + 1}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <p className="font-medium">{p.team}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.home ? "vs" : "@"} {p.opponent}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {/* Forecast only shows up a few days out; domes don't need one. */}
                      <p>{p.indoor ? "Dome" : "Outdoors"}</p>
                      {!p.indoor && p.weather && <p className="text-xs text-muted-foreground">{p.weather}</p>}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{p.impliedTotal?.toFixed(1) ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.teamFga.toFixed(2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.oppFgmAllowed.toFixed(2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{pct(p.teamRzTd)}</TableCell>
                    <TableCell className="pr-5 text-right tabular-nums">{pct(p.oppRzTdAllowed)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </div>
  );
}
