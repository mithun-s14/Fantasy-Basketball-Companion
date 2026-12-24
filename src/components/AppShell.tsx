"use client";

import { startTransition, useEffect, useOptimistic, useState, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  TrendingUp,
  Swords,
  Users,
  Bot,
  ChevronLeft,
  Target,
  Shield,
  Grid3x3,
  Columns3,
  Route,
  ListOrdered,
  Plug,
  type LucideIcon,
} from "lucide-react";
import { AuthButton } from "@/components/AuthButton";
import { BrandMark } from "@/components/BrandMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { cn } from "@/lib/utils";

interface Props {
  userEmail: string | null;
  /** Dashboard subtitle, resolved on the server so the date cannot mismatch. */
  weekLabel: string;
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  short: string;
  path: string;
  Icon: LucideIcon;
  gated?: boolean;
}

type Section = { heading: string; items: NavItem[] };

// Nav order and grouping per spec section 2.
const NBA_SECTIONS: Section[] = [
  {
    heading: "Overview",
    items: [{ label: "Dashboard", short: "Dashboard", path: "/", Icon: LayoutDashboard }],
  },
  {
    heading: "Analyze",
    items: [
      { label: "Schedule analyzer", short: "Schedule", path: "/analyzer", Icon: CalendarDays },
      { label: "Pre-Season Projections", short: "Projections", path: "/projections", Icon: TrendingUp },
      { label: "Matchup", short: "Matchup", path: "/matchup", Icon: Swords, gated: true },
    ],
  },
  {
    heading: "Manage",
    items: [
      { label: "Draft assistant", short: "Draft", path: "/draft", Icon: ListOrdered },
      { label: "My roster", short: "Roster", path: "/roster", Icon: Users, gated: true },
      { label: "AI coach", short: "Coach", path: "/chat", Icon: Bot },
    ],
  },
];

// NFL pages all live under /nfl; the sport switch in the topbar flips between
// the two nav sets. This shell is the only place NBA and NFL meet.
const NFL_SECTIONS: Section[] = [
  {
    heading: "NFL",
    items: [
      { label: "Kicker streamer", short: "Kickers", path: "/nfl/kickers", Icon: Target },
      { label: "D/ST streamer", short: "D/ST", path: "/nfl/dst", Icon: Shield },
      { label: "Coverage schemes", short: "Coverage", path: "/nfl/coverage", Icon: Grid3x3 },
      { label: "Receiver alignment", short: "WR slot", path: "/nfl/receivers", Icon: Columns3 },
      { label: "RB zone vs gap", short: "RB runs", path: "/nfl/rushing", Icon: Route },
      { label: "Position matchups", short: "Matchups", path: "/nfl/matchups", Icon: Swords },
      { label: "MCP access", short: "MCP", path: "/nfl/mcp", Icon: Plug },
    ],
  },
];

const SPORTS = {
  nba: { label: "NBA", home: "/", sections: NBA_SECTIONS, tabs: ["/", "/analyzer", "/matchup", "/draft", "/roster", "/chat"] },
  nfl: { label: "NFL", home: "/nfl/kickers", sections: NFL_SECTIONS, tabs: ["/nfl/kickers", "/nfl/dst", "/nfl/coverage", "/nfl/receivers", "/nfl/rushing", "/nfl/matchups", "/nfl/mcp"] },
};

const ALL_ITEMS = [...NBA_SECTIONS, ...NFL_SECTIONS].flatMap((s) => s.items);

// Page title and subtitle live in the topbar (spec section 5).
const TITLES: Record<string, [string, string]> = {
  "/": ["Dashboard", ""], // subtitle is the week label, passed in
  "/analyzer": ["Schedule analyzer", "Games per NBA team in a date range"],
  "/projections": ["Pre-Season Projections", "2026–27 projected season averages · all players"],
  "/matchup": ["Matchup", "Category projections for this week"],
  "/draft": ["Draft assistant", "Rankings tuned to your league settings and punts"],
  "/roster": ["My roster", "Your players, games and category value"],
  "/chat": ["AI coach", "Trades, waivers and lineup calls"],
  "/nfl/kickers": ["Kicker streamer", "Best kicker pickups for this NFL week"],
  "/nfl/dst": ["D/ST streamer", "Every D/ST matchup this week, sorted by opponent implied total"],
  "/nfl/coverage": ["Coverage schemes", "Man/zone, middle open/closed, blitz, box and sub package rates by defense"],
  "/nfl/receivers": ["Receiver alignment", "WR fantasy points from the slot vs out wide"],
  "/nfl/rushing": ["RB zone vs gap", "RB carries by run concept vs this week's run defense"],
  "/nfl/matchups": ["Position matchups", "Fantasy points each defense allows to QBs, RBs, WRs and TEs"],
  "/nfl/mcp": ["MCP access", "Use this site's NFL data from Claude, ChatGPT or any MCP client"],
};

export function AppShell({ userEmail, weekLabel, children }: Props) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const sport = pathname.startsWith("/nfl") ? "nfl" : "nba";
  const { sections, tabs } = SPORTS[sport];
  const router = useRouter();
  // Move the pill on click, not when the new route finishes loading.
  const [shownSport, setShownSport] = useOptimistic(sport);
  const chooseSport = (next: keyof typeof SPORTS) =>
    startTransition(() => {
      setShownSport(next);
      router.push(SPORTS[next].home);
    });

  // Highlight the tapped nav item immediately, not when the next route has loaded.
  // Cleared once the real pathname changes. The topbar title keeps using `pathname`.
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  useEffect(() => setPendingPath(null), [pathname]);
  const markPending = (path: string) => (e: MouseEvent) => {
    if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setPendingPath(path);
  };
  const isActiveAt = (current: string, path: string) =>
    path === "/" ? current === "/" : current.startsWith(path);
  const isActive = (path: string) => isActiveAt(pathname, path);
  const isNavActive = (path: string) => isActiveAt(pendingPath ?? pathname, path);
  const hrefFor = (item: NavItem) =>
    item.gated && !userEmail ? `/auth?next=${item.path}` : item.path;

  const activeItem = ALL_ITEMS.find((i) => isActive(i.path));
  const [title, staticSub] = TITLES[activeItem?.path ?? ""] ?? ["", ""];
  const subtitle = activeItem?.path === "/" ? `Week of ${weekLabel}` : staticSub;

  const sportSwitch = (fullWidth = false) => (
    <Tabs value={shownSport} onValueChange={(v) => chooseSport(v as keyof typeof SPORTS)}>
      <TabsList className={fullWidth ? "grid w-full grid-cols-2" : undefined}>
        {(Object.keys(SPORTS) as (keyof typeof SPORTS)[]).map((key) => (
          <TabsTrigger key={key} value={key} className={cn("h-[30px] px-2.5 text-xs", fullWidth && "w-full")}>
            {SPORTS[key].label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );

  return (
    <div
      className={cn(
        "grid min-h-screen grid-cols-1",
        collapsed ? "min-[901px]:grid-cols-[64px_1fr]" : "min-[901px]:grid-cols-[var(--sidebar-w)_1fr]"
      )}
    >
      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside className="sticky top-0 flex h-screen flex-col overflow-hidden border-r border-[var(--border)] bg-[var(--surface)] max-[900px]:hidden">
        <Link
          href="/"
          className="flex h-14 flex-none items-center gap-2.5 whitespace-nowrap border-b border-[var(--border)] px-3.5"
        >
          <BrandMark />
          {!collapsed && (
            <span className="flex flex-1 items-baseline gap-2">
              <span className="text-sm font-semibold">Fantasy Companion</span>
              <span className="ml-auto text-[11px] text-[var(--text-3)]">26–27</span>
            </span>
          )}
        </Link>

        {!collapsed && <div className="flex-none border-b border-[var(--border)] p-2">{sportSwitch(true)}</div>}

        <nav aria-label="Tools" className="flex-1 overflow-y-auto p-2">
          {sections.map(({ heading, items }, sectionIndex) => (
            <div key={heading}>
              <p
                className={cn(
                  "whitespace-nowrap px-3 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-3)]",
                  sectionIndex === 0 ? "mb-1.5 mt-2" : "mb-1.5 mt-5",
                  collapsed && "invisible mb-0 h-0",
                )}
              >
                {heading}
              </p>
              {items.map((item) => {
                const active = isNavActive(item.path);
                return (
                  <Link
                    key={item.path}
                    href={hrefFor(item)}
                    onClick={markPending(item.path)}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex h-9 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm transition-colors",
                      active
                        ? "bg-[var(--accent-soft)] text-[var(--text)]"
                        : "text-[var(--text-2)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] active:bg-[var(--surface-hover)]",
                      collapsed && "justify-center px-0",
                      // 3px accent bar on the left edge of the active item
                      active &&
                        "before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-sm before:bg-[var(--accent)] before:content-['']",
                    )}
                  >
                    <item.Icon className="h-[18px] w-[18px] flex-none" strokeWidth={1.75} />
                    {!collapsed && (
                      <>
                        <span className="flex-1">{item.label}</span>
                        {item.gated && !userEmail && (
                          <span className="rounded border border-[var(--border)] px-[5px] py-px text-[10px] text-[var(--text-3)]">
                            Sign in
                          </span>
                        )}
                      </>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex-none border-t border-[var(--border)] p-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : undefined}
            className={cn(
              "flex h-9 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-sm text-[var(--text-2)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text)]",
              collapsed && "justify-center px-0",
            )}
          >
            <ChevronLeft
              className={cn("h-[18px] w-[18px] flex-none transition-transform", collapsed && "rotate-180")}
              strokeWidth={1.75}
            />
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* ── Main column ─────────────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex h-14 flex-none items-center gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 max-[900px]:gap-2 sm:px-6">
          {/* Padding matches the pages' px-4 sm:px-6 so the title lines up with the table's edge.
              Baseline-aligned: the title and subtitle are different sizes, so
              centring them would leave their text sitting at different heights. */}
          <div className="flex min-w-0 flex-1 items-baseline gap-3">
            <h1 className="truncate text-base font-semibold">{title}</h1>
            {subtitle && (
              <span className="truncate text-[13px] text-[var(--text-3)] max-[900px]:hidden">
                {subtitle}
              </span>
            )}
          </div>
          {/* The sidebar hides on mobile and is too narrow when collapsed, so the switch falls back here. */}
          <div className={collapsed ? undefined : "min-[901px]:hidden"}>{sportSwitch()}</div>
          <ThemeToggle />
          <AuthButton userEmail={userEmail} />
        </header>

        <main className="flex flex-1 flex-col max-[900px]:pb-[60px]">{children}</main>
      </div>

      {/* ── Mobile tab bar ──────────────────────────────────────────────── */}
      <nav
        aria-label="Tools (mobile)"
        className="fixed inset-x-0 bottom-0 z-30 hidden h-[60px] border-t border-[var(--border)] bg-[var(--surface)] max-[900px]:flex"
      >
        {tabs.map((path) => {
          const item = ALL_ITEMS.find((i) => i.path === path)!;
          const active = isNavActive(path);
          return (
            <Link
              key={path}
              href={hrefFor(item)}
              onClick={markPending(path)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[10px] active:bg-[var(--surface-hover)]",
                active ? "text-[var(--accent)]" : "text-[var(--text-3)]",
              )}
            >
              <item.Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span className="max-w-full truncate px-0.5">{item.short}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
