"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { scanRoster } from "@/app/(main)/roster/actions";
import { playerNameKey } from "@/nba/constants";
import type { ScanRow } from "@/nba/roster-scan";

const MAX_FILES = 4;
const MAX_SIDE = 2048;

/** Phone screenshots run to several MB; shrink them to a JPEG that is still readable. */
async function toJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.85)
  );
}

type Status =
  | { step: "idle"; message?: string; error?: string }
  | { step: "scanning" }
  | { step: "review"; rows: ScanRow[]; saving: boolean; error?: string };

export function RosterScan({
  rosterNames,
  owner,
  onAdd,
}: {
  rosterNames: string[];
  /** Whose roster this is, as the copy should say it. */
  owner: "your" | "their";
  onAdd: (names: string[]) => Promise<{ error: string } | { added: number }>;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ step: "idle" });
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const rosterKeys = new Set(rosterNames.map(playerNameKey));
  const onRoster = (name: string) => rosterKeys.has(playerNameKey(name));

  async function scan(files: File[]) {
    if (files.length === 0) return;
    if (files.length > MAX_FILES) {
      setStatus({ step: "idle", error: `Please choose at most ${MAX_FILES} screenshots at a time.` });
      return;
    }
    setStatus({ step: "scanning" });

    const formData = new FormData();
    try {
      for (const blob of await Promise.all(files.map(toJpeg))) formData.append("image", blob);
    } catch {
      setStatus({ step: "idle", error: "Couldn't open that image. Try a PNG or JPEG screenshot." });
      return;
    }

    const result = await scanRoster(formData).catch(() => ({
      error: "Upload failed. Please try again.",
    }));
    if ("error" in result) {
      setStatus({ step: "idle", error: result.error });
    } else if (result.rows.length === 0) {
      setStatus({ step: "idle", error: "No NBA players found in that screenshot." });
    } else {
      setPicked(
        new Set(
          result.rows
            .filter((r) => r.certain && !onRoster(r.options[0].name))
            .map((r) => r.options[0].name)
        )
      );
      setStatus({ step: "review", rows: result.rows, saving: false });
    }
  }

  async function save(rows: ScanRow[]) {
    setStatus({ step: "review", rows, saving: true });
    const result = await onAdd([...picked]).catch(() => ({
      error: "Something went wrong. Please try again.",
    }));
    if ("error" in result) {
      setStatus({ step: "review", rows, saving: false, error: result.error });
      return;
    }
    setStatus({
      step: "idle",
      message: `Added ${result.added} ${result.added === 1 ? "player" : "players"}.`,
    });
    router.refresh();
  }

  function toggle(name: string) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  }

  if (status.step === "review") {
    const { rows, saving, error } = status;
    const matched = rows.filter((r) => r.options.length > 0);
    const unmatched = rows.filter((r) => r.options.length === 0);

    return (
      <section aria-label="Players found" className="mt-4 space-y-3 border-t border-border pt-4">
        <p className="text-sm font-medium" role="status">Check the players we found</p>
        <ul className="space-y-1">
          {matched.map((row) => (
            <li key={row.options.map((o) => o.name).join("|")}>
              {!row.certain && (
                <p className="pt-2 text-xs text-muted-foreground">
                  “{row.text}” {row.options.length > 1 ? "could be any of these:" : "might be:"}
                </p>
              )}
              {row.options.map((o) => (
                <label key={o.name} className="flex cursor-pointer items-center gap-3 py-1.5">
                  <Checkbox
                    checked={picked.has(o.name)}
                    disabled={saving || onRoster(o.name)}
                    onCheckedChange={() => toggle(o.name)}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{o.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {onRoster(o.name) ? `Already on ${owner} roster` : o.team}
                    </span>
                  </span>
                </label>
              ))}
            </li>
          ))}
        </ul>
        {unmatched.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Not recognized: {unmatched.map((r) => r.text).join(", ")}. Add them by name above.
          </p>
        )}
        {error && <p role="alert" className="text-sm text-[var(--red)]">{error}</p>}
        <div className="flex gap-2">
          <Button onClick={() => save(rows)} disabled={saving || picked.size === 0}>
            {saving ? "Adding…" : `Add ${picked.size} ${picked.size === 1 ? "player" : "players"}`}
          </Button>
          <Button variant="ghost" onClick={() => setStatus({ step: "idle" })} disabled={saving}>
            Cancel
          </Button>
        </div>
      </section>
    );
  }

  const scanning = status.step === "scanning";
  return (
    <div className="mt-4 space-y-2 border-t border-border pt-4">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Roster screenshots"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ""; // so the same file can be chosen again
          void scan(files);
        }}
      />
      <Button
        variant="outline"
        className="w-full"
        disabled={scanning}
        onClick={() => fileRef.current?.click()}
      >
        <ImageUp className="h-4 w-4" />
        {scanning ? "Reading screenshot…" : "Upload screenshots"}
      </Button>
      <p className="text-xs text-muted-foreground">
        Up to {MAX_FILES} screenshots of {owner} team from ESPN, Yahoo or any fantasy app. Images are read by
        Google Gemini and not saved by this app.
      </p>
      <div aria-live="polite">
        {status.step === "idle" && status.message && <p className="text-sm">{status.message}</p>}
        {status.step === "idle" && status.error && (
          <p className="text-sm text-[var(--red)]">{status.error}</p>
        )}
      </div>
    </div>
  );
}
