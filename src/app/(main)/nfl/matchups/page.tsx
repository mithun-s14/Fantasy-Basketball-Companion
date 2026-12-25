import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { HeaderTip } from "@/nfl/HeaderTip";
import { ALLOWED_COLUMNS, POSITION_STATS, POSITIONS, STAT_COLUMNS, loadPositionAllowed, type AllowedKey, type Position } from "@/nfl/position-allowed";

const fmt = (key: AllowedKey, v: number | null) =>
  v == null ? "—" : key === "games" ? v.toFixed(0) : key === "vs_avg" ? `${v > 0 ? "+" : ""}${v.toFixed(1)}` : v.toFixed(/tds|interceptions/.test(key) ? 2 : 1);

export default async function MatchupsPage({
  searchParams,
}: {
  searchParams: Promise<{ pos?: string; sort?: string; dir?: string }>;
}) {
  const params = await searchParams;
  const pos: Position = POSITIONS.find((p) => p === params.pos) ?? "WR";
  const COLUMNS = [...ALLOWED_COLUMNS, ...STAT_COLUMNS.filter(([k]) => POSITION_STATS[pos].includes(k))];
  const sort: AllowedKey = COLUMNS.find(([k]) => k === params.sort)?.[0] ?? "vs_avg";
  const dir = params.dir === "asc" ? "asc" : "desc";

  let rows: Awaited<ReturnType<typeof loadPositionAllowed>> = [];
  let error: string | null = null;
  try {
    rows = (await loadPositionAllowed())
      .filter((r) => r.position === pos)
      .sort((a, b) => (dir === "asc" ? 1 : -1) * ((a[sort] ?? -99) - (b[sort] ?? -99)));
    if (!rows.length) error = "No matchup data yet. Run npm run nfl:scrape-receivers.";
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    error = /nfl_position_allowed/.test(msg)
      ? "The nfl_position_allowed table is missing. Run sql/nfl/nfl_position_allowed.sql in Supabase, then npm run nfl:scrape-receivers."
      : msg;
  }
  const scrapedAt = rows.map((r) => r.scraped_at).sort().pop();
  const href = (p: Record<string, string>) => `?${new URLSearchParams({ pos, sort, dir, ...p })}`;

  return (
    <div className="w-full space-y-6 px-4 py-6 sm:px-6">
      <PageHeader />

      <div className="flex gap-2">
        {POSITIONS.map((p) => (
          <Link
            key={p}
            href={href({ pos: p })}
            scroll={false}
            aria-current={p === pos ? "page" : undefined}
            className={cn(
              "rounded-md border border-border px-3 py-1.5 text-sm font-medium",
              p === pos ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {p}
          </Link>
        ))}
      </div>

      {error ? (
        <p className="rounded-lg border border-border bg-card px-5 py-10 text-center text-sm text-muted-foreground">{error}</p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="border-b border-border px-4 py-3 text-xs text-muted-foreground">
            PPR fantasy points all {pos}s combined scored per game against each defense this regular season. vs avg = how
            many points per game those same players scored above (+) or below (−) their own averages in their other
            games, so a defense that faced weak {pos}s isn&apos;t flattered. The stat columns are per game too, all {pos}s
            combined. Faces = the offense it plays next. Data from{" "}
            <a href="https://github.com/nflverse/nflverse-data" target="_blank" rel="noreferrer" className="underline hover:text-foreground">
              nflverse
            </a>
            {scrapedAt && ` · updated ${new Date(scrapedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12 pl-5 text-xs uppercase tracking-wider">#</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Defense</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">
                    <HeaderTip tip="The offense this defense plays next. @ means an away game.">Faces</HeaderTip>
                  </TableHead>
                  {COLUMNS.map(([key, label, tip], i) => (
                    <TableHead
                      key={key}
                      aria-sort={sort === key ? (dir === "asc" ? "ascending" : "descending") : undefined}
                      className={cn("text-right text-xs uppercase tracking-wider", i === COLUMNS.length - 1 && "pr-5")}
                    >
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
                {rows.map((r, i) => (
                  <TableRow key={r.team}>
                    <TableCell className="pl-5 font-display text-base font-bold text-muted-foreground tabular-nums">{i + 1}</TableCell>
                    <TableCell className="font-medium">{r.team}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{r.next_opp ?? "—"}</TableCell>
                    {COLUMNS.map(([key], j) => (
                      <TableCell
                        key={key}
                        className={cn(
                          "text-right tabular-nums",
                          j === COLUMNS.length - 1 && "pr-5",
                          sort === key && "font-semibold",
                          key === "vs_avg" && r.vs_avg != null && (r.vs_avg > 0 ? "text-green-600 dark:text-green-400" : r.vs_avg < 0 && "text-red-600 dark:text-red-400"),
                        )}
                      >
                        {fmt(key, r[key])}
                      </TableCell>
                    ))}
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
