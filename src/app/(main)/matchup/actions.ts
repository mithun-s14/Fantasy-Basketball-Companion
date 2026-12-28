"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { NBA_TEAMS, PLAYER_NAME_REGEX } from "@/nba/constants";
import { playerKey } from "@/nba/injuries";
import { getActivePlayers } from "@/nba/nba-players";
import { playersToAdd } from "@/nba/roster-scan";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Saves a new, empty opponent and opens it. */
export async function createOpponent(
  _prevState: { error: string } | null,
  formData: FormData
): Promise<{ error: string }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 1 || name.length > 60) {
    return { error: "Opponent name must be 1–60 characters." };
  }

  const { data, error } = await supabase
    .from("opponents")
    .insert({ user_id: user.id, name })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { error: `You already saved an opponent called ${name}.` };
    console.error("[createOpponent] insert error:", error);
    return { error: "Failed to save opponent. Please try again." };
  }
  redirect(`/matchup?opponent=${data.id}`);
}

/** Deletes an opponent; their players go with them (on delete cascade). */
export async function deleteOpponent(
  _prevState: { error: string } | null,
  formData: FormData
): Promise<{ error: string }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  const opponentId = String(formData.get("opponent_id") ?? "");
  if (!UUID_REGEX.test(opponentId)) return { error: "Invalid opponent." };

  const { error } = await supabase
    .from("opponents")
    .delete()
    .eq("id", opponentId)
    .eq("user_id", user.id);
  if (error) {
    console.error("[deleteOpponent] delete error:", error);
    return { error: "Failed to delete opponent. Please try again." };
  }
  redirect("/matchup");
}

/** Adds scanned players by their exact name in nba_players, skipping any already on that opponent. */
export async function addOpponentPlayers(
  opponentId: string,
  names: string[]
): Promise<{ error: string } | { added: number }> {
  try {
    const parsed = z.array(z.string()).min(1).max(100).safeParse(names);
    if (!parsed.success) return { error: "Please choose at least one player." };
    if (!UUID_REGEX.test(opponentId)) return { error: "Invalid opponent." };

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "You must be signed in to add players." };

    const [players, { data: existing, error: rosterError }] = await Promise.all([
      getActivePlayers(),
      supabase.from("opponent_players").select("player_name").eq("opponent_id", opponentId),
    ]);
    if (rosterError) return { error: "Could not load this opponent's roster." };

    const toInsert = playersToAdd(parsed.data, existing ?? [], players).map((p) => ({
      user_id: user.id,
      opponent_id: opponentId,
      ...p,
    }));
    if (toInsert.length > 0) {
      const { error } = await supabase.from("opponent_players").insert(toInsert);
      if (error) {
        console.error("[addOpponentPlayers] insert error:", error);
        return { error: "Failed to add players. Please try again." };
      }
    }
    return { added: toInsert.length };
  } catch (err) {
    console.error("[addOpponentPlayers]", err);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function addOpponentPlayer(
  _prevState: { error: string } | { success: true } | null,
  formData: FormData
): Promise<{ error: string } | { success: true }> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "You must be signed in." };

    const playerName =
      (formData.get("player_name") as string | null)?.trim() ?? "";
    const nbaTeam = (formData.get("nba_team") as string | null)?.trim() ?? "";

    const opponentId = String(formData.get("opponent_id") ?? "");
    if (!UUID_REGEX.test(opponentId)) return { error: "Invalid opponent." };

    if (!PLAYER_NAME_REGEX.test(playerName)) {
      return {
        error:
          "Player name must be 2–60 characters and contain only letters, spaces, hyphens, apostrophes, or periods.",
      };
    }

    let resolvedTeam = nbaTeam;
    try {
      const activePlayers = await getActivePlayers();
      const normalizedInput = playerName.normalize("NFC").toLowerCase();
      const match = activePlayers.find(
        (p) => p.name.toLowerCase() === normalizedInput
      );
      if (!match) {
        return {
          error:
            "Player not found on an active NBA roster. Please select a player from the suggestions.",
        };
      }
      resolvedTeam = match.team;
      if (!NBA_TEAMS.includes(resolvedTeam)) {
        return { error: "Could not determine a valid team for this player." };
      }
    } catch (nbaErr) {
      console.error("[addOpponentPlayer] NBA API error:", nbaErr);
      if (!NBA_TEAMS.includes(nbaTeam)) {
        return { error: "Please select a valid NBA team." };
      }
    }

    const { error } = await supabase.from("opponent_players").insert({
      user_id: user.id,
      opponent_id: opponentId,
      player_name: playerName,
      nba_team: resolvedTeam,
    });

    if (error) {
      if (error.code === "23505") {
        return { error: `${playerName} is already on the opponent's roster.` };
      }
      return { error: "Failed to add player. Please try again." };
    }

    return { success: true };
  } catch {
    return { error: "Something went wrong. Please try again." };
  }
}

export async function removeOpponentPlayer(
  _prevState: { error: string } | { success: true } | null,
  formData: FormData
): Promise<{ error: string } | { success: true }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  const playerId = (formData.get("player_id") as string | null) ?? "";
  if (!UUID_REGEX.test(playerId)) return { error: "Invalid player ID." };

  const { error } = await supabase
    .from("opponent_players")
    .delete()
    .eq("id", playerId)
    .eq("user_id", user.id);

  if (error) return { error: "Failed to remove player. Please try again." };
  return { success: true };
}

const injurySchema = z
  .object({
    player_name: z.string().regex(PLAYER_NAME_REGEX, "Invalid player."),
    injury: z.string().trim().min(1, "Describe the injury.").max(80, "Keep the injury under 80 characters."),
    out_from: z.string().date("Enter the date the player went out."),
    returns_on: z.string().date("Enter a valid return date.").nullable(),
  })
  .refine((i) => i.returns_on === null || i.returns_on > i.out_from, {
    message: "The return date must be after the date the player went out.",
  });

/** Records a player's injury, replacing any earlier one. */
export async function saveInjury(formData: FormData): Promise<{ error: string } | { success: true }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };

  const parsed = injurySchema.safeParse({
    ...Object.fromEntries(formData),
    returns_on: formData.get("returns_on") || null,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase
    .from("nba_injuries")
    .upsert({ ...parsed.data, user_id: user.id, player_name: playerKey(parsed.data.player_name) });
  if (error) {
    console.error("[saveInjury] upsert error:", error);
    return { error: "Failed to save the injury. Please try again." };
  }
  return { success: true };
}

export async function clearInjury(playerName: string): Promise<{ error: string } | { success: true }> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You must be signed in." };
  if (typeof playerName !== "string") return { error: "Invalid player." };

  const { error } = await supabase
    .from("nba_injuries")
    .delete()
    .eq("user_id", user.id)
    .eq("player_name", playerKey(playerName));
  if (error) {
    console.error("[clearInjury] delete error:", error);
    return { error: "Failed to clear the injury. Please try again." };
  }
  return { success: true };
}
