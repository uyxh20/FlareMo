import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { moneyBarRatio, moneyFormat } from "./model";

// The "Spent / Target" table shared by the month and year views (fork-owned
// add-on, docs/fork-money-tracker.md): a row per category with a bar, and a
// breakdown under it when opened.

const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_5rem_6.5rem] items-center gap-x-3 @[34rem]:grid-cols-[8rem_minmax(0,1fr)_5rem_6.5rem]";

export function MoneyTable({
  spentLabel,
  targetLabel,
  children,
}: {
  spentLabel: string;
  targetLabel: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border/60 bg-card px-4 py-3">
      <div className={cn(COLUMNS, "text-xs text-muted-foreground")}>
        <span className="hidden @[34rem]:block" />
        <span className="hidden @[34rem]:block" />
        <span aria-hidden="true" className="@[34rem]:hidden" />
        <span className="text-right">{spentLabel}</span>
        <span className="pr-2.5 text-right">{targetLabel}</span>
      </div>
      {children}
    </section>
  );
}

export function MoneyRow({
  id,
  name,
  spent,
  target,
  targetCell,
  tone = "out",
  open,
  onToggle,
  children,
}: {
  id: string;
  name: string;
  spent: number;
  target: number;
  /** An input in place of the plain target. */
  targetCell?: ReactNode;
  /** Money coming in is never an overrun. */
  tone?: "in" | "out";
  open?: boolean;
  /** Absent when there is nothing to open. */
  onToggle?: () => void;
  /** The breakdown. */
  children?: ReactNode;
}) {
  const expanded = Boolean(onToggle && open);
  return (
    <div data-row={id}>
      <div className={cn(COLUMNS, "min-h-13")}>
        <button
          aria-expanded={onToggle ? expanded : undefined}
          className="flex h-11 min-w-0 items-center gap-2 rounded text-left text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          disabled={!onToggle}
          type="button"
          onClick={onToggle}
        >
          <ChevronRightIcon
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-muted-foreground",
              !onToggle && "invisible",
              expanded && "rotate-90",
            )}
          />
          <span className="truncate">{name}</span>
        </button>
        <div
          aria-hidden="true"
          className="hidden h-2 overflow-hidden rounded-full bg-muted @[34rem]:block"
        >
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${moneyBarRatio(spent, target) * 100}%` }}
          />
        </div>
        <span
          className={cn(
            "text-right font-semibold tabular-nums",
            tone === "out" &&
              target > 0 &&
              spent > target &&
              "text-destructive",
          )}
          data-spent
        >
          {moneyFormat(spent)}
        </span>
        {targetCell ?? (
          <span className="pr-2.5 text-right tabular-nums">
            {moneyFormat(target)}
          </span>
        )}
      </div>
      {expanded && <div className="pb-2 pl-6">{children}</div>}
    </div>
  );
}
