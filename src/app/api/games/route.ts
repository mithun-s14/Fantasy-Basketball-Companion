import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase";
import { NBA_TEAMS } from "@/nba/constants";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const start = searchParams.get("start");
  const end = searchParams.get("end");

  if (!start || !end) {
    return NextResponse.json(
      { error: "Both 'start' and 'end' query parameters are required (YYYY-MM-DD)" },
      { status: 400 }
    );
  }

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(start) || !dateRegex.test(end)) {
    return NextResponse.json(
      { error: "Dates must be in YYYY-MM-DD format" },
      { status: 400 }
    );
  }

  if (start > end) {
    return NextResponse.json(
      { error: "Start date must be before or equal to end date" },
      { status: 400 }
    );
  }

  try {
    const supabase = createServerSupabaseClient();

    const { data: games, error } = await supabase
      .from("games")
      .select("game_date, home_team, away_team")
      .gte("game_date", start)
      .lte("game_date", end);

    if (error) throw error;

    // Initialize all teams to 0
    const gameCounts: Record<string, number> = {};
    NBA_TEAMS.forEach((team) => {
      gameCounts[team] = 0;
    });

    const validTeams = new Set(NBA_TEAMS);
    for (const { home_team, away_team } of games) {
      if (validTeams.has(home_team)) gameCounts[home_team]++;
      if (validTeams.has(away_team)) gameCounts[away_team]++;
    }

    return NextResponse.json({
      gameCounts,
      games,
      totalGames: games.length,
      dateRange: { start, end },
    });
  } catch (err) {
    console.error("Failed to fetch game counts:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
