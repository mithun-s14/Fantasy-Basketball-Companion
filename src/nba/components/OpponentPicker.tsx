"use client";

import { startTransition, useActionState, useOptimistic, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createOpponent, deleteOpponent } from "@/app/(main)/matchup/actions";
import type { Opponent } from "@/nba/types";

/** Switches between saved opponents, and creates or deletes them. */
export function OpponentPicker({
  opponents,
  selected,
}: {
  opponents: Opponent[];
  selected: Opponent | null;
}) {
  const router = useRouter();
  const [naming, setNaming] = useState(selected === null);
  const [shownId, setShownId] = useOptimistic(selected?.id ?? "");
  const [createState, createAction, creating] = useActionState(createOpponent, null);
  const [deleteState, deleteAction, deleting] = useActionState(deleteOpponent, null);

  if (naming) {
    return (
      <form action={createAction} className="space-y-1.5">
        <Label htmlFor="opponent-name">Opponent name</Label>
        <div className="flex gap-2">
          <Input
            id="opponent-name"
            name="name"
            placeholder="e.g. Sam's team"
            maxLength={60}
            autoComplete="off"
            required
          />
          <Button type="submit" disabled={creating}>
            {creating ? "Saving…" : "Save"}
          </Button>
          {selected && (
            <Button type="button" variant="ghost" onClick={() => setNaming(false)} disabled={creating}>
              Cancel
            </Button>
          )}
        </div>
        {createState && <p role="alert" className="text-sm text-[var(--red)]">{createState.error}</p>}
      </form>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <Select
          value={shownId}
          onValueChange={(id) =>
            startTransition(() => {
              setShownId(id);
              router.push(`/matchup?opponent=${id}`);
            })
          }
        >
          <SelectTrigger className="min-w-0 flex-1" aria-label="Saved opponent">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {opponents.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" variant="outline" onClick={() => setNaming(true)}>
          <Plus className="h-4 w-4" />
          New opponent
        </Button>
        <form
          action={deleteAction}
          onSubmit={(e) => {
            if (!window.confirm(`Delete ${selected?.name} and their saved roster?`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="opponent_id" value={selected?.id} />
          <Button
            type="submit"
            variant="ghost"
            size="icon"
            disabled={deleting}
            aria-label="Delete opponent"
            className="text-muted-foreground hover:bg-rose-500/10 hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </form>
      </div>
      {deleteState && <p role="alert" className="text-sm text-[var(--red)]">{deleteState.error}</p>}
    </div>
  );
}
