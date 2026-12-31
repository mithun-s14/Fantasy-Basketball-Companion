"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { Bandage } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { clearInjury, saveInjury } from "@/app/(main)/matchup/actions";
import type { Injury } from "@/nba/injuries";

/** Button on a player's row that opens a form to add, change or clear their injury. */
export function InjuryEditor({ playerName, injury }: { playerName: string; injury?: Injury }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tipOpen, setTipOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => ReturnType<typeof saveInjury>) {
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); setError(null); }}>
      <TooltipProvider delayDuration={200} disableHoverableContent>
        <Tooltip open={tipOpen && !open} onOpenChange={setTipOpen}>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${injury ? "Edit" : "Add"} injury for ${playerName}`}
                className={injury ? "text-[var(--amber)]" : "text-muted-foreground"}
              >
                <Bandage className="w-4 h-4" />
              </Button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent className="max-w-56 text-pretty">
            {injury ? "Edit or clear this injury." : "Add an injury."} Games the player misses don&apos;t count in the projection.
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <PopoverContent
        align="end"
        aria-label={`Injury for ${playerName}`}
        // Focus returns to the button on close, which would reopen the tooltip
        onCloseAutoFocus={() => queueMicrotask(() => setTipOpen(false))}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            void run(() => saveInjury(formData));
          }}
        >
          <input type="hidden" name="player_name" value={playerName} />
          <div className="space-y-1.5">
            <Label htmlFor="injury">Injury</Label>
            <Input id="injury" name="injury" required maxLength={80} placeholder="e.g. Sprained ankle" defaultValue={injury?.injury} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="out_from">Out from</Label>
            <Input id="out_from" name="out_from" type="date" required defaultValue={injury?.out_from ?? format(new Date(), "yyyy-MM-dd")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="returns_on">First day back</Label>
            <Input id="returns_on" name="returns_on" type="date" aria-describedby="returns_on_hint" defaultValue={injury?.returns_on ?? ""} />
            <p id="returns_on_hint" className="text-xs text-muted-foreground">Leave empty if there is no return date.</p>
          </div>
          {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
          <div className="flex justify-end gap-2">
            {injury && (
              <Button type="button" variant="ghost" disabled={pending} onClick={() => void run(() => clearInjury(playerName))}>
                Clear injury
              </Button>
            )}
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
