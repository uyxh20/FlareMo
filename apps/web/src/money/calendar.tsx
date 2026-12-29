import type { MoneyCycle, MoneyEntryDto } from "@flaremo/contracts";
import { cn } from "@/lib/utils";
import {
  moneyCycleDays,
  moneyDayLabel,
  moneyFirstColumn,
  moneyFormat,
  moneyShort,
  moneyShortDay,
} from "./model";

// The days of one pay cycle (fork-owned add-on, docs/fork-money-tracker.md):
// each shows what was spent, and income at the top right.

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

export function MoneyCalendar({
  cycle,
  entries,
  today,
  selected,
  onSelect,
}: {
  cycle: MoneyCycle;
  entries: MoneyEntryDto[];
  today: string;
  selected: string;
  onSelect: (day: string) => void;
}) {
  const spent = new Map<string, number>();
  const income = new Map<string, number>();
  for (const entry of entries) {
    const sums = entry.kind === "income" ? income : spent;
    sums.set(entry.day, (sums.get(entry.day) ?? 0) + entry.amount_ore);
  }
  return (
    <div className="@container min-w-0">
      <div
        aria-hidden="true"
        className="mb-1 grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground"
      >
        {WEEKDAYS.map((name, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: seven fixed columns
          <span key={index}>{name}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {moneyCycleDays(cycle).map((day, index) => {
          const out = spent.get(day);
          const incoming = income.get(day);
          const number = Number(day.slice(8));
          const label = [
            moneyDayLabel(day),
            out ? moneyFormat(out) : null,
            incoming ? `+${moneyFormat(incoming)}` : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <button
              aria-current={day === today ? "date" : undefined}
              aria-label={label}
              aria-pressed={day === selected}
              className={cn(
                "relative h-14 min-w-0 rounded-lg border bg-card outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:bg-transparent disabled:opacity-55",
                day === selected
                  ? "border-foreground ring-1 ring-foreground"
                  : "border-border/70 enabled:hover:border-muted-foreground",
              )}
              data-day={day}
              disabled={day > today}
              key={day}
              style={
                index === 0
                  ? { gridColumnStart: moneyFirstColumn(cycle) }
                  : undefined
              }
              type="button"
              onClick={() => onSelect(day)}
            >
              <span
                className={cn(
                  "absolute top-1 left-1 rounded-md px-1 text-xs leading-4 whitespace-nowrap",
                  day === today
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "text-muted-foreground",
                )}
              >
                {number === 1 ? moneyShortDay(day) : number}
              </span>
              {incoming ? (
                <span className="absolute top-5 right-1 text-[11px] leading-4 font-semibold text-muted-foreground @[28rem]:top-1">
                  +{moneyShort(incoming, 10_000)}
                </span>
              ) : null}
              {out ? (
                <span className="absolute right-1 bottom-1 text-[11px] leading-4 font-semibold tabular-nums @[28rem]:text-[13px]">
                  {moneyShort(out, 100_000)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
