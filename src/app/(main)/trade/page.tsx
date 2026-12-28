import { createServerSupabaseClient } from "@/lib/supabase";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { TradeAnalyzer } from "@/nba/components/TradeAnalyzer";
import { currentSeason, previousSeason } from "@/nba/constants";
import { DEFAULT_SETTINGS, type Category } from "@/nba/league";
import { latestPerPlayer, type TradePlayer } from "@/nba/trade";

// One query per season: Supabase returns at most 1000 rows, and two seasons together exceed that.
async function seasonStats(season: string): Promise<TradePlayer[]> {
  const { data, error } = await createServerSupabaseClient()
    .from("player_stats")
    .select("player_name, nba_team, season, gp, pts, reb, ast, stl, blk, tov, three_pm, fgm, fga, ftm, fta")
    .eq("season", season)
    .eq("stat_type", "season");
  if (error) throw new Error(`Failed to load player stats: ${error.message}`);
  return data;
}

// Public: signed-in users start from their saved league's categories, everyone else from 9-cat.
export default async function TradePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const season = currentSeason();
  const [current, previous, profile] = await Promise.all([
    seasonStats(season),
    seasonStats(previousSeason(season)),
    user
      ? supabase
          .from("league_profiles")
          .select("categories")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return (
    <TradeAnalyzer
      players={latestPerPlayer(current, previous)}
      season={season}
      initialCategories={(profile.data?.categories as Category[] | undefined) ?? DEFAULT_SETTINGS.categories}
    />
  );
}
