import {
  type MoneyYearCycle,
  type MoneyYearResponse,
  moneyCategories,
} from "@flaremo/contracts";
import { useState } from "react";
import {
  moneyCycleLabel,
  moneyFormat,
  moneyMonthName,
  moneyShort,
  moneySpentAll,
  moneySpentOnCategories,
} from "./model";
import { moneyStrings as s } from "./strings";
import { MoneyRow, MoneyTable } from "./table";

// A year of pay cycles (fork-owned add-on, docs/fork-money-tracker.md): a bar
// per cycle against its total target, and the same table as a month, summed and
// read only.

const targetOf = (cycle: MoneyYearCycle) =>
  moneyCategories.reduce((sum, key) => sum + cycle.targets[key], 0) +
  cycle.totals.bills_total;

export function MoneyYearView({
  data,
  onOpenCycle,
}: {
  data: MoneyYearResponse;
  onOpenCycle: (cycle: MoneyYearCycle) => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const past = data.cycles.filter((cycle) => !cycle.future);
  const max = Math.max(
    1,
    ...past.map((cycle) =>
      Math.max(moneySpentAll(cycle.totals), targetOf(cycle)),
    ),
  );
  const sum = (of: (cycle: MoneyYearCycle) => number) =>
    past.reduce((total, cycle) => total + of(cycle), 0);
  const toggle = (key: string) => () =>
    setOpen((now) => ({ ...now, [key]: !now[key] }));

  const bills = new Map<string, { name: string; ore: number }>();
  for (const cycle of past) {
    for (const bill of cycle.paid_bills) {
      const seen = bills.get(bill.id);
      bills.set(bill.id, {
        name: bill.name,
        ore: (seen?.ore ?? 0) + bill.amount_ore,
      });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="grid grid-cols-6 gap-x-1.5 gap-y-4 rounded-xl border border-border/60 bg-card px-3 pt-4 pb-2 @[36rem]:grid-cols-12">
        {data.cycles.map((cycle) => {
          const spent = moneySpentAll(cycle.totals);
          const target = targetOf(cycle);
          return (
            <button
              aria-label={`${moneyCycleLabel(cycle)}${cycle.future ? "" : `, ${moneyFormat(spent)}`}`}
              className="flex min-w-0 flex-col items-stretch rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:text-muted-foreground"
              data-month={cycle.month}
              disabled={cycle.future}
              key={cycle.start}
              type="button"
              onClick={() => onOpenCycle(cycle)}
            >
              <span className="h-5 text-center text-xs font-semibold tabular-nums">
                {cycle.future ? "" : moneyShort(spent)}
              </span>
              <span className="relative flex h-32 items-end border-b border-border @[36rem]:h-48">
                <span
                  className="mx-auto block w-full max-w-9 rounded-t bg-primary"
                  style={{ height: `${(spent / max) * 100}%` }}
                />
                {!cycle.future && target > 0 && (
                  <span
                    className="absolute inset-x-0 h-0.5 bg-foreground"
                    style={{ bottom: `${(target / max) * 100}%` }}
                  />
                )}
              </span>
              <span className="h-8 text-center text-[13px] leading-8">
                {moneyMonthName(cycle.month)}
              </span>
            </button>
          );
        })}
      </section>

      <MoneyTable spentLabel={s.spentColumn} targetLabel={s.targetColumn}>
        {moneyCategories.map((category) => {
          const months = past.filter((c) => c.totals.spent[category] > 0);
          return (
            <MoneyRow
              id={category}
              key={category}
              name={s[category]}
              open={open[category]}
              spent={sum((c) => c.totals.spent[category])}
              target={sum((c) => c.targets[category])}
              onToggle={months.length > 0 ? toggle(category) : undefined}
            >
              <ul>
                {months.map((cycle) => (
                  <li className="border-t border-border/60" key={cycle.start}>
                    <button
                      className="flex min-h-11 w-full items-center justify-between rounded text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
                      type="button"
                      onClick={() => onOpenCycle(cycle)}
                    >
                      <span>{moneyMonthName(cycle.month)}</span>
                      <span className="pr-2.5 tabular-nums">
                        {moneyFormat(cycle.totals.spent[category])}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </MoneyRow>
          );
        })}
        <MoneyRow
          id="bills"
          name={s.bills}
          open={open.bills}
          spent={sum((c) => c.totals.bills_paid)}
          target={sum((c) => c.totals.bills_total)}
          onToggle={bills.size > 0 ? toggle("bills") : undefined}
        >
          <ul>
            {[...bills].map(([id, bill]) => (
              <li
                className="flex min-h-11 items-center justify-between border-t border-border/60 text-sm"
                key={id}
              >
                <span className="min-w-0 truncate">{bill.name}</span>
                <span className="pr-2.5 tabular-nums">
                  {moneyFormat(bill.ore)}
                </span>
              </li>
            ))}
          </ul>
        </MoneyRow>
      </MoneyTable>
    </div>
  );
}

/** Everything spent in the year's cycles, paid bills included. */
export const moneyYearSpent = (data: MoneyYearResponse) =>
  data.cycles.reduce(
    (total, cycle) =>
      total + moneySpentOnCategories(cycle.totals) + cycle.totals.bills_paid,
    0,
  );
