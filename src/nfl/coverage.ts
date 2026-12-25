import * as cheerio from "cheerio";
import { createServerSupabaseClient } from "@/lib/supabase";

export const COVERAGE_URL = "https://www.sharpfootballanalysis.com/stats-nfl/nfl-coverage-schemes/";
export const TENDENCIES_URL = "https://www.sharpfootballanalysis.com/stats-nfl/nfl-defensive-tendencies/";

// Each page's table columns in page order, after Team: [key, label, header tooltip].
export const COVERAGE_COLUMNS = [
  ["man_rate", "Man", "Share of snaps in man coverage, where each defender follows one receiver."],
  ["zone_rate", "Zone", "Share of snaps in zone coverage, where defenders cover areas of the field instead of a set receiver."],
  ["middle_closed_rate", "Middle closed", "Share of snaps with one deep safety in the middle of the field (e.g. Cover 1 or Cover 3)."],
  ["middle_open_rate", "Middle open", "Share of snaps with no single safety in the deep middle, usually two deep safeties split wide (e.g. Cover 2 or Cover 4)."],
] as const;
export const TENDENCY_COLUMNS = [
  ["blitz_rate", "Blitz", "Share of opponent dropbacks where the defense sends five or more pass rushers."],
  ["light_box_rate", "Light box", "Share of snaps with six or fewer defenders near the line of scrimmage. Usually easier to run against."],
  ["heavy_box_rate", "Heavy box", "Share of snaps with eight or more defenders near the line of scrimmage. Usually harder to run against."],
  ["sub_package_rate", "Sub package", "Share of snaps with five or more defensive backs on the field (nickel or dime)."],
] as const;
export const COLUMNS = [...COVERAGE_COLUMNS, ...TENDENCY_COLUMNS];
export type CoverageKey = (typeof COLUMNS)[number][0];
export type CoverageRow = { team: string } & Record<CoverageKey, number | null>;

// A Sharp wpDataTable: Team, then one numeric column per entry in `columns`.
export function parseCoverage(html: string, columns: readonly (readonly [string, ...string[]])[] = COVERAGE_COLUMNS) {
  const $ = cheerio.load(html);
  return $("table.wpDataTable tbody tr")
    .toArray()
    .map((tr) => {
      const td = $(tr).find("td");
      const num = (i: number) => {
        const n = parseFloat(td.eq(i).text());
        return Number.isFinite(n) ? n : null;
      };
      return {
        team: td.eq(0).text().trim(),
        ...(Object.fromEntries(columns.map(([key], i) => [key, num(i + 1)])) as Record<string, number | null>),
      };
    });
}

export async function loadCoverage() {
  const { data, error } = await createServerSupabaseClient()
    .from("nfl_coverage_schemes")
    .select(["team", ...COLUMNS.map(([k]) => k), "scraped_at"].join(", "));
  if (error) throw error;
  return data as unknown as (CoverageRow & { scraped_at: string })[];
}
