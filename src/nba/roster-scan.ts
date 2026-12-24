import { playerNameKey } from "@/nba/constants";

export interface PlayerOption {
  name: string;
  team: string;
}

/** One player line as it reads in the screenshot. */
export interface ScannedLine {
  name: string;
  team: string | null;
}

export interface ScanRow {
  text: string;
  /** Known players this line could be. Empty means nobody matched. */
  options: PlayerOption[];
  /** Exactly one option, and nothing in the screenshot contradicts it. */
  certain: boolean;
}

/** The known players among `names`, minus those already in `current`. */
export function playersToAdd(
  names: string[],
  current: { player_name: string }[],
  players: PlayerOption[]
): { player_name: string; nba_team: string }[] {
  const wanted = new Set(names);
  const taken = new Set(current.map((r) => playerNameKey(r.player_name)));
  return players
    .filter((p) => wanted.has(p.name) && !taken.has(playerNameKey(p.name)))
    .map((p) => ({ player_name: p.name, nba_team: p.team }));
}

/** "LeBron James" -> "L James", the way fantasy apps shorten names. */
const shorten = (name: string) => name.replace(/^(\p{L})\S*/u, "$1");

/**
 * Matches screenshot lines to known players. Fantasy apps shorten names
 * ("J. Williams"), so the team narrows those down; whatever is still ambiguous
 * is returned with every option for the user to choose from.
 */
export function matchScan(lines: ScannedLine[], players: PlayerOption[]): ScanRow[] {
  const rows = new Map<string, ScanRow>();

  for (const { name, team } of lines) {
    const text = name.trim();
    const key = playerNameKey(text);
    if (!key) continue;
    const short = /^\p{L}\.?\s/u.test(text);
    const cutOff = /(…|\.{3})$/.test(text);

    let options = players.filter((p) => {
      const candidate = playerNameKey(short ? shorten(p.name) : p.name);
      return cutOff ? candidate.startsWith(key) : candidate === key;
    });
    const onTeam = options.filter((p) => p.team === team);
    if (onTeam.length > 0) options = onTeam;

    // A full name outranks a team mismatch (trades); a shortened one doesn't.
    const teamConflict = team !== null && onTeam.length === 0;
    const certain = options.length === 1 && !((short || cutOff) && teamConflict);

    // Overlapping screenshots repeat players
    const id = options.length > 0 ? options.map((p) => p.name).join("|") : key;
    const seen = rows.get(id);
    if (!seen || (certain && !seen.certain)) rows.set(id, { text, options, certain });
  }

  return [...rows.values()];
}
