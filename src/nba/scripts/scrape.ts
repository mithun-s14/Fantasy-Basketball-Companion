import * as cheerio from "cheerio";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { bbrefSeasonYear, currentSeason } from "../constants";
import { MAX_STALE_GAMES, staleGames } from "../schedule-sync";

// Load .env.local for standalone script execution
config({ path: ".env.local" });

// Usage: npm run scrape -- [2027] [--dry-run]  (bbref end year; defaults to the current season)
const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const BBREF_YEAR = args.find((a) => /^\d{4}$/.test(a)) ?? String(bbrefSeasonYear(currentSeason()));
const SEASON = `${Number(BBREF_YEAR) - 1}-${BBREF_YEAR.slice(2)}`;
const MONTHS = [
  "october",
  "november",
  "december",
  "january",
  "february",
  "march",
  "april",
];

interface ScrapedGame {
  game_date: string;
  home_team: string;
  away_team: string;
  season: string;
  venue: string | null;
  bbref_url: string | null;
}

function parseDate(dateStr: string): string {
  // Input format: "Sun, Feb 1, 2026"
  const parsed = new Date(dateStr);
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseCompetitors(competitors: { name: string }[]): { awayTeam: string; homeTeam: string } {
  // competitor[0] = away team, competitor[1] = home team
  return { awayTeam: competitors[0].name, homeTeam: competitors[1].name };
}

async function scrapeMonth(month: string): Promise<ScrapedGame[]> {
  const url = `https://www.basketball-reference.com/leagues/NBA_${BBREF_YEAR}_games-${month}.html`;
  console.log(`Fetching ${url}...`);

  const response = await fetch(url);
  if (!response.ok) {
    if (response.status === 404) {
      console.warn(`  No page for ${month} (404), skipping.`);
      return [];
    }
    throw new Error(`HTTP ${response.status} for ${url}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);
  const games: ScrapedGame[] = [];

  $('script[type="application/ld+json"]').each((_, el) => {
    // A block that fails to parse must stop the run: its games would look removed.
    const json = JSON.parse($(el).html() || "");

    // Handle both single object and array formats
    const events = Array.isArray(json) ? json : [json];

    for (const event of events) {
      if (event["@type"] !== "SportsEvent") continue;
      if (!event.competitor || event.competitor.length < 2) continue;

      const { awayTeam, homeTeam } = parseCompetitors(event.competitor);
      const gameDate = parseDate(event.startDate);
      const venue = event.location?.name || null;
      const bbrefUrl = event.url || null;

      games.push({
        game_date: gameDate,
        home_team: homeTeam,
        away_team: awayTeam,
        season: SEASON,
        venue,
        bbref_url: bbrefUrl,
      });
    }
  });

  console.log(`  Found ${games.length} games in ${month}.`);
  return games;
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error(
      "Error: Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const games: ScrapedGame[] = [];

  for (const month of MONTHS) {
    games.push(...(await scrapeMonth(month)));
    // Rate limit: 3 seconds between requests to be respectful
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  if (games.length === 0) throw new Error(`No games found for ${SEASON}`);

  // Today in US Eastern time, the timezone game_date is in.
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

  // Supabase returns at most 1000 rows per request and a season has 1230.
  const stored: (ScrapedGame & { id: number })[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("games")
      .select("*")
      .eq("season", SEASON)
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    stored.push(...data);
    if (data.length < 1000) break;
  }

  const storedKeys = new Set(stored.map((g) => `${g.game_date}|${g.home_team}|${g.away_team}`));
  const added = games.filter((g) => !storedKeys.has(`${g.game_date}|${g.home_team}|${g.away_team}`));
  const stale = staleGames(stored, games, today);
  for (const g of added) console.log(`  + ${g.game_date} ${g.away_team} @ ${g.home_team}`);
  for (const g of stale) console.log(`  - ${g.game_date} ${g.away_team} @ ${g.home_team}`);
  console.log(`${SEASON}: ${games.length} listed, ${added.length} to add, ${stale.length} to remove.`);

  if (stale.length > MAX_STALE_GAMES) {
    throw new Error(`Refusing to remove ${stale.length} games (limit ${MAX_STALE_GAMES}); nothing written`);
  }
  if (DRY_RUN) return;

  if (added.length > 0) {
    const { error } = await supabase.from("games").upsert(added, {
      onConflict: "game_date,home_team,away_team",
      ignoreDuplicates: true,
    });
    if (error) throw error;
  }
  if (stale.length > 0) {
    const { error } = await supabase.from("games").delete().in("id", stale.map((g) => g.id));
    if (error) throw error;
  }
  console.log("Done!");
}

main().catch((err) => {
  console.error("Scraper failed:", err);
  process.exit(1);
});
