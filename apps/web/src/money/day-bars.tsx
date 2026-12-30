import type { MoneyCycle, MoneyEntryDto } from "@flaremo/contracts";
import { cn } from "@/lib/utils";
import {
  moneyCycleDays,
  moneyDayLabel,
  moneyFormat,
  moneyShortDay,
} from "./model";

// The days of one pay cycle as a strip of bars (fork-owned add-on,
// docs/fork-money-tracker.md): a bar's height is what was spent that day. Tap
// one to see and log that day. Days after today are flat and can't be picked.

export function MoneyDayBars({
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
  const days = moneyCycleDays(cycle);
  const most = Math.max(1, ...spent.values());
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="grid h-24 grid-flow-col items-end gap-[3px]"
        style={{ gridAutoColumns: "minmax(0, 1fr)" }}
      >
        {days.map((day) => {
          const out = spent.get(day) ?? 0;
          const incoming = income.get(day);
          const label = [
            moneyDayLabel(day),
            out ? moneyFormat(out) : null,
            incoming ? `+${moneyFormat(incoming)}` : null,
          ]
            .filter(Boolean)
            .join(", ");
          const future = day > today;
          return (
            <button
              aria-current={day === today ? "date" : undefined}
              aria-label={label}
              aria-pressed={day === selected}
              className="group flex h-full min-w-0 items-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              data-day={day}
              disabled={future}
              key={day}
              title={label}
              type="button"
              onClick={() => onSelect(day)}
            >
              <span
                className={cn(
                  "block w-full rounded-[3px]",
                  day === selected
                    ? "bg-primary"
                    : future
                      ? "bg-muted"
                      : "bg-muted-foreground/55 group-hover:bg-muted-foreground",
                )}
                style={{
                  height: future ? 4 : `max(4px, ${(out / most) * 100}%)`,
                }}
              />
            </button>
          );
        })}
      </div>
      <div className="flex justify-between text-sm text-muted-foreground">
        <span>{moneyShortDay(cycle.start)}</span>
        <span>{moneyShortDay(cycle.end)}</span>
      </div>
    </div>
  );
}
