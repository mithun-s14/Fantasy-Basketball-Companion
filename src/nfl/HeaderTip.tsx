"use client";

import Link from "next/link";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** A table header label that explains its stat on hover or keyboard focus. With `href` it is also the sort link. */
export function HeaderTip({
  tip,
  href,
  className,
  children,
}: {
  tip: string;
  href?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const cls = cn(
    "inline-flex items-center gap-1 underline decoration-muted-foreground/50 decoration-dotted underline-offset-4 hover:text-foreground",
    !href && "cursor-help",
    className,
  );
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          {href ? (
            <Link href={href} scroll={false} className={cls}>
              {children}
            </Link>
          ) : (
            <span tabIndex={0} className={cls}>
              {children}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent className="max-w-64 text-center text-pretty">{tip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
