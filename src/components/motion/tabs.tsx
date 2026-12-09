"use client";
// Segmented control. The indicator is a plain CSS transform transition, not a
// motion layoutId: the sport switch navigates and the theme switch restyles the
// whole page in the same tick, and a main-thread animation drops frames then.

import { Children, createContext, isValidElement, useContext, type ReactNode } from "react";
import { EASE_OUT_CSS } from "@/lib/ease";
import { cn } from "@/lib/utils";

type Ctx = { value: string; setValue: (v: string) => void };

const TabsCtx = createContext<Ctx | null>(null);

function useTabs() {
  const ctx = useContext(TabsCtx);
  if (!ctx) throw new Error("Tabs.* must be used inside <Tabs>");
  return ctx;
}

export function Tabs({
  value,
  onValueChange,
  children,
}: {
  value: string;
  onValueChange: (v: string) => void;
  children: ReactNode;
}) {
  return <TabsCtx.Provider value={{ value, setValue: onValueChange }}>{children}</TabsCtx.Provider>;
}

/** Triggers get equal-width columns so the indicator can move by whole widths. */
export function TabsList({ children, className }: { children: ReactNode; className?: string }) {
  const { value } = useTabs();
  const values = Children.toArray(children).map((c) =>
    isValidElement<{ value: string }>(c) ? c.props.value : undefined,
  );
  const index = values.indexOf(value);
  return (
    <div
      role="tablist"
      className={cn("relative inline-grid auto-cols-fr grid-flow-col rounded-lg bg-card p-0.5", className)}
    >
      {index >= 0 && (
        <span
          aria-hidden
          className="absolute inset-y-0.5 left-0.5 rounded-md bg-primary transition-transform duration-200 motion-reduce:transition-none"
          style={{
            width: `calc((100% - 4px) / ${values.length})`,
            transform: `translateX(${index * 100}%)`,
            transitionTimingFunction: EASE_OUT_CSS,
          }}
        />
      )}
      {children}
    </div>
  );
}

export function TabsTrigger({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  const { value: current, setValue } = useTabs();
  const active = current === value;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => setValue(value)}
      className={cn(
        "relative z-10 inline-flex items-center justify-center whitespace-nowrap rounded-md bg-transparent px-3.5 py-1.5 text-sm font-medium outline-none transition-colors",
        active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}
