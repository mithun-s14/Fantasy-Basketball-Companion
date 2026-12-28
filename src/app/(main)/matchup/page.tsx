import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { MatchupClient } from "@/nba/components/MatchupClient";
import type { Injury } from "@/nba/injuries";
import type { RosterPlayer, OpponentPlayer, PlayerStats } from "@/nba/types";

// Server actions inherit this; reading screenshots can be slow
export const maxDuration = 60;

export default async function MatchupPage({
  searchParams,
}: {
  searchParams: Promise<{ opponent?: string }>;
}) {
  const { opponent: requestedId } = await searchParams;
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth?next=/matchup");

  const [
    { data: userPlayers },
    { data: opponents, error: opponentsError },
    { data: injuries, error: injuriesError },
  ] = await Promise.all([
    supabase
      .from("roster_players")
      .select("id, player_name, nba_team, created_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("opponents")
      .select("id, name, opponent_players(id, player_name, nba_team, created_at)")
      .order("created_at", { ascending: false })
      .order("created_at", { referencedTable: "opponent_players", ascending: false }),
    supabase.from("nba_injuries").select("player_name, injury, out_from, returns_on"),
  ]);
  if (opponentsError) throw new Error(`Failed to load opponents: ${opponentsError.message}`);
  if (injuriesError) throw new Error(`Failed to load injuries: ${injuriesError.message}`);

  // The newest opponent opens by default
  const selected = opponents.find((o) => o.id === requestedId) ?? opponents[0] ?? null;
  const opponentPlayers: OpponentPlayer[] = selected?.opponent_players ?? [];

  const allPlayerNames = [
    ...(userPlayers ?? []).map((p) => p.player_name),
    ...opponentPlayers.map((p) => p.player_name),
  ];

  const { data: stats } =
    allPlayerNames.length > 0
      ? await supabase
          .from("player_stats")
          .select("*")
          .in("player_name", allPlayerNames)
          // Oldest first: computeMatchup keeps the last row per player, so the newest season wins.
          .order("season")
      : { data: [] };

  return (
    <MatchupClient
      userPlayers={(userPlayers as RosterPlayer[]) ?? []}
      opponents={opponents.map(({ id, name }) => ({ id, name }))}
      selectedOpponent={selected && { id: selected.id, name: selected.name }}
      opponentPlayers={opponentPlayers}
      injuries={injuries as Injury[]}
      allStats={(stats as PlayerStats[]) ?? []}
    />
  );
}
