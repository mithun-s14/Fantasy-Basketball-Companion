export const NBA_TEAMS = [
  "Atlanta Hawks",
  "Boston Celtics",
  "Brooklyn Nets",
  "Charlotte Hornets",
  "Chicago Bulls",
  "Cleveland Cavaliers",
  "Dallas Mavericks",
  "Denver Nuggets",
  "Detroit Pistons",
  "Golden State Warriors",
  "Houston Rockets",
  "Indiana Pacers",
  "Los Angeles Clippers",
  "Los Angeles Lakers",
  "Memphis Grizzlies",
  "Miami Heat",
  "Milwaukee Bucks",
  "Minnesota Timberwolves",
  "New Orleans Pelicans",
  "New York Knicks",
  "Oklahoma City Thunder",
  "Orlando Magic",
  "Philadelphia 76ers",
  "Phoenix Suns",
  "Portland Trail Blazers",
  "Sacramento Kings",
  "San Antonio Spurs",
  "Toronto Raptors",
  "Utah Jazz",
  "Washington Wizards",
];

/** One official colour per team for the schedule table stripe: the primary, or a bright secondary when the primary is navy/black and vanishes on the dark theme. */
export const NBA_TEAM_COLORS: Record<string, string> = {
  "Atlanta Hawks": "#E03A3E",
  "Boston Celtics": "#007A33",
  "Brooklyn Nets": "#777D84",
  "Charlotte Hornets": "#00788C",
  "Chicago Bulls": "#CE1141",
  "Cleveland Cavaliers": "#860038",
  "Dallas Mavericks": "#00538C",
  "Denver Nuggets": "#FEC524",
  "Detroit Pistons": "#C8102E",
  "Golden State Warriors": "#1D428A",
  "Houston Rockets": "#CE1141",
  "Indiana Pacers": "#FDBB30",
  "Los Angeles Clippers": "#C8102E",
  "Los Angeles Lakers": "#552583",
  "Memphis Grizzlies": "#5D76A9",
  "Miami Heat": "#98002E",
  "Milwaukee Bucks": "#00471B",
  "Minnesota Timberwolves": "#78BE20",
  "New Orleans Pelicans": "#B4975A",
  "New York Knicks": "#006BB6",
  "Oklahoma City Thunder": "#007AC1",
  "Orlando Magic": "#0077C0",
  "Philadelphia 76ers": "#006BB6",
  "Phoenix Suns": "#E56020",
  "Portland Trail Blazers": "#E03A3E",
  "Sacramento Kings": "#5A2D81",
  "San Antonio Spurs": "#C4CED4",
  "Toronto Raptors": "#CE1141",
  "Utah Jazz": "#F9A01B",
  "Washington Wizards": "#E31837",
};

/**
 * NBA season label ("2026-27") for a date. Seasons tip off in October, so
 * from October on the label starts with the current year.
 */
export function currentSeason(date = new Date()): string {
  const start = date.getMonth() >= 9 ? date.getFullYear() : date.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** The season before: "2026-27" -> "2025-26". */
export function previousSeason(season: string): string {
  const start = Number(season.slice(0, 4)) - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Basketball-Reference names a season by its end year: "2025-26" -> 2026. */
export function bbrefSeasonYear(season: string): number {
  return Number(season.slice(0, 4)) + 1;
}

/**
 * Key for matching one player's name across sources (NBA.com, Basketball-Reference,
 * ESPN): ignores accents, case, punctuation and a trailing Jr/Sr/II/III/IV.
 * "Alperen Şengün" and "Alperen Sengun" match, as do "Jimmy Butler" and "Jimmy Butler III".
 */
export function playerNameKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+(jr|sr|ii|iii|iv)\.?$/, "")
    .replace(/[^a-z]/g, "");
}

/** What a hand-typed player name may contain. */
export const PLAYER_NAME_REGEX = /^\p{L}[\p{L}\p{M} .,'’\-]{1,59}$/u;
