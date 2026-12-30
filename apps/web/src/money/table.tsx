import { ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { moneyBarRatio, moneyFormat } from "./model";

// The Spent / Expected table shared by the month and year views (fork-owned
// add-on, docs/fork-money-tracker.md): a row per category with a bar, and the
// lines under it when opened. Every line on the page uses the same four
// columns, so each amount sits under Spent and each expected one under
// Expected.

export const MONEY_COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_0px_5rem_6rem] items-center gap-x-3 @[34rem]:grid-cols-[9rem_minmax(0,1fr)_5.5rem_6.5rem]";

/** The table's head: a title on the left, the two column names on the right. */
export function MoneyTable({
  title,
  spentLabel,
  targetLabel,
  children,
}: {
  title?: ReactNode;
  spentLabel?: string;
  targetLabel?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div
        className={cn(MONEY_COLUMNS, "min-h-10 text-sm text-muted-foreground")}
      >
        <span className="col-span-2 truncate pl-6 text-base font-semibold text-foreground">
          {title}
        </span>
        <span className="text-right">{spentLabel}</span>
        <span className="pr-2.5 text-right">{targetLabel}</span>
      </div>
      {children}
    </section>
  );
}

/**
 * One line under a row, or of the day's list: a short label, a longer one, the
 * amount under Spent and anything under Expected.
 */
export function MoneyLine({
  first,
  second,
  amount,
  last,
  onClick,
  current,
  className,
  amountOutside,
}: {
  first: ReactNode;
  second?: ReactNode;
  amount?: ReactNode;
  /** The amount is a control of its own, so the row's button stops before it. */
  amountOutside?: boolean;
  last?: ReactNode;
  onClick?: () => void;
  current?: boolean;
  className?: string;
}) {
  const labels = (
    <>
      <span className="min-w-0 truncate pl-6 text-left">{first}</span>
      <span className="min-w-0 truncate text-left">{second}</span>
    </>
  );
  const sum = <span className="text-right tabular-nums">{amount}</span>;
  return (
    <div
      className={cn(
        MONEY_COLUMNS,
        "min-h-11 border-t border-border/60 text-[15px]",
        current && "font-semibold",
        className,
      )}
    >
      {onClick ? (
        <button
          className={cn(
            "grid grid-cols-subgrid items-center self-stretch rounded outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50",
            amountOutside ? "col-span-2" : "col-span-3",
          )}
          type="button"
          onClick={onClick}
        >
          {labels}
          {amountOutside ? null : sum}
        </button>
      ) : (
        labels
      )}
      {!onClick || amountOutside ? sum : null}
      <span className="flex justify-end">{last}</span>
    </div>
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
  /** The lines, MoneyLine each. */
  children?: ReactNode;
}) {
  const expanded = Boolean(onToggle && open);
  return (
    <div data-row={id}>
      <div className={cn(MONEY_COLUMNS, "min-h-13 border-t border-border/60")}>
        <button
          aria-expanded={onToggle ? expanded : undefined}
          className="flex h-11 min-w-0 items-center gap-2 rounded text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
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
          className="invisible h-2 overflow-hidden rounded-full bg-muted @[34rem]:visible"
        >
          <div
            className={cn(
              "h-full rounded-full bg-primary",
              tone === "out" &&
                target > 0 &&
                spent > target &&
                "bg-destructive",
            )}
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
          <span className="pr-2.5 text-right tabular-nums" data-target>
            {moneyFormat(target)}
          </span>
        )}
      </div>
      {expanded && <div>{children}</div>}
    </div>
  );
}
