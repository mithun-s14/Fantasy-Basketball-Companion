# Fantasy Sports Companion

Live at [fantasy-basketball-companion.vercel.app](https://fantasy-basketball-companion.vercel.app/).

A Next.js app with tools for fantasy basketball and fantasy football. The NBA side covers schedules, draft rankings, weekly matchups, your roster, and an AI coach. The NFL side has weekly streaming tools for kickers and defenses, plus matchup data for receivers, running backs, and every position, all of it also available to Claude or ChatGPT through an MCP server. A switch in the top bar flips between the two sports.

## NBA

- Dashboard (`/`): this week's game counts per team.
- Schedule analyzer (`/analyzer`): pick a date range and see how many games each team plays, color-coded by volume, plus a calendar of who plays on each day of the current week. The schedule is scraped daily, and games that were moved or cancelled are dropped.
- Pre-season projections (`/projections`): projected 2026–27 per-game averages for every player, with low/high ranges, last season's numbers, and 9-cat and points-league value. Filter by position.
- Draft assistant (`/draft`): rankings tuned to your league's team count, format, categories, and roster slots, with punt toggles that rerank on the spot. Signed-in users save their league settings and can run a live snake draft board (`/draft/[id]`) that tracks picks.
- Trade analyzer (`/trade`): pick the players you'd send and receive, then see per-game stats, side totals or averages, and which of your league's categories you'd gain or lose.
- Matchup (`/matchup`, sign-in required): save each opponent's roster, by name or from a screenshot, and get a category-by-category projection of who wins the week. Stats come from Basketball Reference and are refreshed daily.
- My roster (`/roster`, sign-in required): add and remove players. Names are checked against the live NBA roster from the NBA Stats API, accented names included (Jokić, Vučević).
- AI coach (`/chat`): a Gemini chat for trades, waivers, and lineups. If you're signed in, your roster goes into the prompt. It can also run as a tool-using agent; see [Decision engines](#decision-engines).

Auth is Supabase email/password or Google sign-in. Matchup and My roster need an account. Everything else is public.

## NFL

The NFL code lives in `src/nfl/` and never imports from the NBA side.

- Kicker streamer (`/nfl/kickers`): this week's games from ESPN's scoreboard with the Vegas implied team total, dome or outdoors plus the weather forecast, the kicker's team FG attempts and red zone TD rate, and the opponent's FG made and red zone TD rate allowed. Pick any week through 18, and choose season average, last 3 games, or last season.
- D/ST streamer (`/nfl/dst`): every defense's matchup for the week, sorted by the opponent's implied total. The rankings come from a separate Python project in `nfl/dst-streamer/` that runs on a schedule and writes to Supabase.
- Coverage schemes (`/nfl/coverage`): man, zone, middle open/closed, blitz, light/heavy box, and sub package rates for each defense, from Sharp Football Analysis.
- Receiver alignment (`/nfl/receivers`): WR fantasy points per game from the slot vs out wide (Razzball), with snap share, target share, air yards share, and this week's opponent and what that defense gives up to slot and wide receivers.
- RB zone vs gap (`/nfl/rushing`): RB carries on zone vs gap runs, next to this week's opponent's zone and gap rush yards allowed.
- Position matchups (`/nfl/matchups`): PPR points each defense allows per game to QBs, RBs, WRs, and TEs, over the season and the last 3 games. It also shows how far those players finished above or below their own averages, and per-game yards, receptions, targets, carries, and TDs allowed.
- MCP access (`/nfl/mcp`): instructions for connecting the NFL data to Claude, ChatGPT, or Claude Code.

None of these pages combine their stats into a single score, since two or three stats aren't enough for a projection.

### MCP server

`/api/nfl/mcp` is a read-only, stateless MCP endpoint with no sign-in, limited to 60 requests a minute per IP. It has six tools: `get_kicker_streamers`, `get_dst_stats`, `get_coverage_schemes`, `get_receiver_alignment`, `get_rb_zone_gap`, and `get_position_allowed`. They return raw stats and leave the weighing to the model.

```bash
claude mcp add --transport http nfl-streamers https://fantasy-basketball-companion.vercel.app/api/nfl/mcp
```

### Data refresh

GitHub Actions keep the data current. The NBA schedule and stats scrapes run daily. The NFL team stats, coverage, and receiver/rushing/position scrapes run on Tuesdays, and the D/ST rankings refresh on the NFL-week schedule. Razzball blocks GitHub Actions IPs, so in CI those pages go through Firecrawl when `FIRECRAWL_API_KEY` is set. The rest of the NFL data comes from ESPN, TeamRankings, and nflverse's public CSVs.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript (Python 3.12 + uv for the D/ST streamer) |
| Database & Auth | Supabase (PostgreSQL + Supabase Auth) |
| AI | Google Gemini (`gemini-2.5-flash`); optional decision engines via Vercel AI Gateway |
| MCP | `@modelcontextprotocol/sdk`, streamable HTTP |
| Rate limiting | Upstash Redis (sliding window over HTTP) |
| UI | shadcn/ui + Tailwind CSS |
| CI & scheduled jobs | GitHub Actions |
| Deployment | Vercel |

## Project structure

```
src/
├── app/                # Next.js routes: pages under (main)/, API under api/, auth/
│   └── (main)/nfl/     # NFL pages (/nfl/...)
├── components/         # Shared UI: AppShell (nav + NBA/NFL switch), AuthButton, PageHeader, ThemeToggle
│   ├── motion/         # Animated tabs
│   └── ui/             # shadcn/ui primitives (do not edit directly)
├── lib/                # Shared infra: Supabase clients, rate limiter, metrics, utils, csv
│   └── agent/          # AI coach agent loop, engines, tools
├── nba/                # NBA domain: constants, types, draft, valuation, matchup, players
│   ├── components/     # NBA UI: ScheduleAnalyzer, WeekCalendar, MatchupClient, RosterClient, ...
│   └── scripts/        # NBA scrapers/seeders (npm run scrape, seed-players, scrape-stats, load-adp)
├── nfl/                # NFL domain logic, scrapers, and the MCP server (kept separate from NBA)
├── scripts/            # Agent dev tools (flags, agent:ping, eval:routing)
└── middleware.ts
scripts/infra/          # Local k8s / GKE up & down scripts
sql/                    # Hand-run table definitions (sql/nfl/ for NFL)
nfl/dst-streamer/       # Python D/ST streamer
evals/                  # Routing eval cases and results
tests/e2e/              # Playwright
```

## Available scripts

```bash
npm run dev           # Start development server (localhost:3000)
npm run build         # Production build
npm run scrape        # Scrape the NBA schedule into Supabase
npm run seed-players  # Seed the active NBA player roster into Supabase
npm run scrape-stats  # Scrape NBA player stats from Basketball Reference
npm run load-adp      # Load draft ADP

npm run nfl:scrape-team-stats  # TeamRankings team stats -> nfl_team_stats
npm run nfl:scrape-coverage    # Sharp Football coverage/tendencies -> nfl_coverage_schemes
npm run nfl:scrape-receivers   # Receiver alignment, RB zone/gap, and position-allowed tables

npm run flags:get                         # Print the live agent flags
npm run flags:set DECISION_ENGINE rules   # Set one flag in Redis (instant, no redeploy)
npm run flags:set DECISION_ENGINE --clear # Drop the override, fall back to env/default
npm run agent:ping -- --engine jev        # One route call on a fixed state
npm run eval:routing -- --engine rules    # Score an engine on evals/routing.jsonl
```

The D/ST streamer runs from its own folder: `cd nfl/dst-streamer && uv run streamer build --publish`. See its README.

## Implementation notes

- Auth: server code always uses `supabase.auth.getUser()`, never `getSession()`. The middleware and every server component follow this.
- Streaming: `/api/chat` returns a `ReadableStream`, and the chat UI renders tokens as they arrive.
- Unicode names: player names with diacritics are NFC-normalized at both the search and the validation step.
- Rate limiting: `/api/chat` allows 3 requests a minute per IP and `/api/nfl/mcp` allows 60. Both use Upstash Redis with a sliding window, because each serverless instance has its own memory and an in-memory counter would give every instance its own limit. The limiter fails closed. If Redis errors or doesn't answer within 300 ms, the route returns a 503 instead of letting the request through. Retries are off so an error fails fast.
- Schedule sync: the scraper removes future games the source no longer lists, but it skips the cleanup if more than 50 would go at once, since that points to a broken scrape and not real schedule changes.
- shadcn/ui: add or update components with the shadcn CLI. Don't edit files in `src/components/ui/` by hand.

## Decision engines

The coach can run as a tool-using agent. A decision engine picks the next tool, decides when to stop or ask a clarifying question, and checks the finished answer against the tool results. Gemini still writes every word the user reads. The engine only decides.

Three engines answer the same questions, so they can be swapped at runtime:

| Engine | What it is | Cost |
|--------|-----------|------|
| `rules` | Deterministic keyword and state routing. The default, the fallback, and the eval baseline. | Free |
| `gemini` | `google.evaluationModel()` answering the same questions through structured output. | Normal Gemini rates |
| `jev` | TypeSafe AI's decision model via Vercel AI Gateway (`typesafe-ai/jev`). Returns calibrated probabilities. | Free until 2026-09-25, then blocked |

Routing asks one `choice` question (`next_action`) over five actions: `get_roster`, `get_recent_performance`, `get_matchup_stats`, `answer`, `ask_user`. Verification asks two `boolean` questions (`grounded`, `answers_question`) and one `score` question (`quality`, logged but never acted on). Jev and Gemini share one question builder, so the eval compares them on identical inputs.

### Toggles

Resolution order is Redis override, then env var, then default. The Redis read is cached in memory for 30 seconds, so `npm run flags:set` works as a kill switch with no redeploy.

| Key | Values | Default | Purpose |
|-----|--------|---------|---------|
| `AGENT_MODE` | `on`, `off` | `off` | `off` restores the original single-shot coach exactly, with no loop and no evaluation call |
| `DECISION_ENGINE` | `jev`, `gemini`, `rules` | `rules` | Engine for every decision |
| `DECISION_ENGINE_ROUTE` | `jev`, `gemini`, `rules` | inherits | Per-capability override for routing |
| `DECISION_ENGINE_VERIFY` | `jev`, `gemini`, `rules`, `off` | inherits | Per-capability override; `off` skips verification |
| `DECISION_FALLBACK` | `gemini`, `rules` | `rules` | Used when the primary errors, lands below threshold, or is blocked |
| `DECISION_SHADOW` | `jev`, `gemini`, `rules`, `off` | `off` | Runs a second engine in parallel for logging only. Never acts |
| `JEV_CUTOFF` | ISO timestamp | `2026-09-25T00:00:00Z` | Jev is blocked at and after this time |
| `JEV_ALLOW_PAID` | `true`, `false` | `false` | The only way to call Jev after the cutoff |
| `ROUTE_MIN_PROB` | 0–1 | `0.6` | Below this the fallback picks the step |
| `VERIFY_MIN_PROB` | 0–1 | `0.7` | Below this an `agent_warning` is emitted |
| `MAX_AGENT_STEPS` | integer | `4` | Loop cap |
| `AGENT_LOOP_TIMEOUT_MS` | integer | `8000` | Time budget before the loop answers with what it has |
| `LOG_DECISION_STATE` | `true`, `false` | `false` | When false, `agent_decisions` stores a hash of the message instead of its text |

The defaults are `rules` and `AGENT_MODE=off`, so a fresh deploy never calls a paid engine unless someone turns one on.

### The cutoff guard

`isJevAllowed()` in `src/lib/agent/config.ts` is the only gate on Jev spend, and every Jev path goes through it: the loop, shadow mode, `agent:ping`, and the eval harness. It returns false without `AI_GATEWAY_API_KEY`, false at or after `JEV_CUTOFF`, and true only when `JEV_ALLOW_PAID=true` overrides both. When Jev is blocked, `getEngine()` returns the fallback engine and warns once per process.

### Streaming contract

With `AGENT_MODE=off` the route streams plain `text/plain` chunks, byte for byte as before. With it on, the response is SSE. New event types are additive, so a client that ignores them still renders the answer:

| Event | When | UI |
|-------|------|-----|
| `{ type: "text", delta }` | Every answer token | The answer |
| `{ type: "agent_step", action }` | Before a tool runs | A status line under the message ("Checking recent form...") |
| `{ type: "agent_warning", message }` | After the answer, when `grounded` < `VERIFY_MIN_PROB` | A muted note under the answer |

Verification runs after the answer has streamed. It can't delay anything the user reads; at most it adds a note afterwards.

### Eval results

`npm run eval:routing -- --engine <name> [--limit n] [--concurrency 4] [--rpm 5]` runs `route()` over `evals/routing.jsonl` with no tools executed and writes a full report to `evals/results/`. It prints per-action precision and recall, a confusion matrix, latency percentiles, and a coverage table at thresholds 0.5–0.9. That last table is how `ROUTE_MIN_PROB` gets calibrated.

`--ids a,b,c` reruns only the named cases, and `--merge <prior report>` folds an earlier run's other cases into the new one, with the current run winning any id it covers. Together they resume a run that a provider quota cut short, which is how the `gemini` numbers below were finished.

40 reviewed cases, covering all five actions including multi-step states:

| Engine | Accuracy | Errors | p50 / p95 | Tokens | Notes |
|--------|----------|--------|-----------|--------|-------|
| `rules` | 90% (36/40) | 0 | 0 ms / 0 ms | — | Reports no probabilities, so no threshold calibration is possible |
| `gemini` | 80% (32/40) | 0 | 708 ms / 2,710 ms | 17,358 | Returns no probabilities, so no threshold calibration is possible. Completed over two days on the free tier (20 requests/day, `gemini-2.5-flash`), stitched from four partial runs with `--ids` and `--merge` |
| `jev` | 85% (34/40) | 0 | 282 ms / 663 ms | 23,921 | Free on the Gateway (`cost: "0"`). Confidence 0.30–1.00 on every case |

Both latency rows drop calls over 5 s as likely rate-limit or retry delays (Jev: 7 calls at 17–60 s, leaving 33; Gemini: 1 call at 46 s, leaving 39). The harness doesn't log errors or retries, so this is inferred: those calls used the same tokens as fast ones, clustered near 20 s and 60 s, and came at the end of unthrottled runs. With them left in, the harness reports Jev 287 / 59,765 ms and Gemini 715 / 4,279 ms. The `gemini` cases are pooled from the four runs that `--merge` stitched together.

Jev's coverage table, which `ROUTE_MIN_PROB` is calibrated from:

| Threshold | 0.5 | 0.6 | 0.7 | 0.8 | 0.9 |
|-----------|-----|-----|-----|-----|-----|
| Coverage | 93% | 85% | 80% | 73% | 55% |
| Accuracy above | 89% | 94% | 94% | 97% | 100% |

At `0.6`, 85% of decisions stay on the primary engine at 94% accuracy, which is why that's the default. `0.7` gives the same accuracy at 80% coverage, so raising it gains nothing.

`google.evaluationModel()` doesn't return `probabilities` on `choice` answers; only Jev does. So `ROUTE_MIN_PROB` never fires under `gemini`, and the coverage table only fills in for Jev. Rules reports no probabilities by design.

The deterministic engine scored highest, and each engine misses in its own way. The four `rules` misses are all the same shape: telling "look up his recent stats" apart from "you already know enough" takes judgment a keyword can't supply. All six `jev` misses go the other direction. It fetches one more tool result on questions the labels say it already had enough to answer.

The eight `gemini` misses come from it not committing to a decision. Five of them fall through to `ask_user` (three cases it should have answered outright, two it should have looked up). That drags `answer` recall to 0.44 and over-predicts `ask_user`: 12 predictions against a support of 8, precision 0.58. Plain tool routing is unaffected, with `get_roster` and `get_recent_performance` at 1.00 precision and recall. Gemini trails the other two on the judgment calls only.

### Running the eval against Jev

The harness works around two things about the Gateway:

- Zero Data Retention is a Pro-plan feature. `engines.ts` sends `zeroDataRetention: true` on every Jev call because coach state contains real rosters. The eval only sends the committed fixtures in `evals/routing.jsonl`, so it sets `JEV_ZDR=false` to run on a hobby plan. Don't set that variable anywhere the coach runs.
- The Gateway throttles. Both providers return transient quota errors under load, so the eval retries them. The coach keeps `maxRetries: 1` so a decision can never stall a chat.

Jev reports confidence per question, not per call: `providerMetadata.typesafe.confidence` is `{ next_action: 0.91 }`, not a bare number.

### Decision logging

Every route and verify decision is inserted into the `agent_decisions` table (`sql/agent_decisions.sql`) with the engine, action, probabilities, confidence, latency, and whether it fell back. Inserts are server-only and no client reads them. Shadow decisions are logged with `is_shadow = true`. A failed insert never breaks a chat.

## Testing

GitHub Actions runs both suites on every push to `master` and on every pull request.

### Unit and component tests (Vitest + React Testing Library)

```bash
npm test                # Run all unit/component tests once
npm run test:watch      # Re-run on file changes
npm run test:coverage   # Run with coverage report (outputs to coverage/)
```

Tests sit next to the code they cover as `*.test.ts(x)` and run in happy-dom, so no browser is needed. Data is mocked or passed as props, with no database or network calls.

| Area | What's covered |
|------|---------------|
| `nba/` | Team constants, draft math, league settings, valuation, matchup scoring, schedule sync, schedule table, week calendar, matchup projection table |
| `nfl/` | TeamRankings parser, kickers, coverage, receivers, rushing, position-allowed |
| `lib/agent/` | Flag resolution and the Jev cutoff guard, all three engines, the loop, tools, argument resolution, decision logging |
| `lib/` | Rate limiter (including Redis timeouts and errors), CSV parsing |
| `app/api/` | `/api/games`, `/api/chat` with `AGENT_MODE` on and off, draft picks |
| `app/` | Auth actions, OAuth callback, auth page, chat page, draft rankings and draft board |
| `components/` | Auth button, homepage feature cards |

### End-to-end tests (Playwright)

```bash
npm run test:e2e        # Run e2e tests (headless)
npm run test:e2e:ui     # Run with the Playwright UI
```

Tests live in `tests/e2e/` and run in a real browser against `localhost:3000`, which starts automatically. They cover Desktop Chrome and Mobile Chrome (Pixel 5).

| File | What it covers |
|------|---------------|
| `navigation.spec.ts` | Page loads and link navigation |
| `auth.spec.ts` | Login and signup flows |
| `matchup.spec.ts` | Matchup page redirects signed-out users to login |

The D/ST streamer has its own Python CI in `.github/workflows/nfl-dst-ci.yml`.
