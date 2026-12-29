import {
  type MoneyCycleResponse,
  type MoneyEntryDto,
  type MoneyTargetKey,
  moneyCategories,
} from "@flaremo/contracts";
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { MoneyAmountField } from "./amount-field";
import { moneySaveBankRequest, moneySetTargetRequest } from "./api";
import { MoneyBills } from "./bills";
import { MoneyCalendar } from "./calendar";
import { MoneyLogCard } from "./log-card";
import { moneyFormat, moneyShortDay, moneySpentAll } from "./model";
import { moneyStrings as s } from "./strings";
import { MoneyRow, MoneyTable } from "./table";
import type { MoneyWrite } from "./use-money-write";

// One pay cycle (fork-owned add-on, docs/fork-money-tracker.md): the calendar
// and the log card, the Spent / Target table, income and the month end. On a
// past cycle only entries can change.

function MonthEnd({
  data,
  write,
}: {
  data: MoneyCycleResponse;
  write: MoneyWrite;
}) {
  const saved = data.totals.income - moneySpentAll(data.totals);
  // A balance from an earlier cycle is not shown as this one's.
  const bank =
    data.bank && data.bank.day >= data.cycle.start ? data.bank : null;
  const gap = bank?.gap_ore ?? null;
  // Within a krone is the same.
  const matches = gap !== null && Math.abs(gap) <= 100;
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_9.5rem] items-center gap-x-4 gap-y-2 rounded-xl border border-border/60 bg-card p-4 text-[15px]">
      <h2 className="col-span-2 text-base font-semibold tracking-tight">
        {s.monthEnd}
      </h2>
      <span>{saved < 0 ? s.downSoFar : s.savedSoFar}</span>
      <span
        className={cn(
          "pr-2.5 text-right font-semibold tabular-nums",
          saved < 0 && "text-destructive",
        )}
        data-testid="money-saved"
      >
        {moneyFormat(Math.abs(saved))}
      </span>
      <label htmlFor="money-bank">{s.inTheBank}</label>
      <MoneyAmountField
        className="h-11"
        id="money-bank"
        label={s.inTheBank}
        value={bank?.amount_ore ?? null}
        onSave={(ore) => write(() => moneySaveBankRequest(data.today, ore))}
      />
      {gap !== null && (
        <>
          <span>{matches ? s.matches : gap > 0 ? s.notLogged : s.extra}</span>
          <span
            className={cn(
              "flex justify-end pr-2.5 font-semibold tabular-nums",
              !matches && gap > 0 && "text-destructive",
            )}
            data-testid="money-gap"
          >
            {matches ? (
              <CheckIcon aria-hidden="true" className="size-5" />
            ) : (
              moneyFormat(Math.abs(gap))
            )}
          </span>
        </>
      )}
    </section>
  );
}

export function MoneyMonthView({
  data,
  write,
}: {
  data: MoneyCycleResponse;
  write: MoneyWrite;
}) {
  const { cycle, today, entries, totals, targets, bills } = data;
  const readOnly = !data.is_current;
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<MoneyEntryDto | null>(null);
  const [undoId, setUndoId] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({ bills: true });
  const inCycle = (day: string) => day >= cycle.start && day <= cycle.end;
  const selected =
    picked && inCycle(picked) ? picked : readOnly ? cycle.end : today;

  const toggle = (key: string) => () =>
    setOpen((now) => ({ ...now, [key]: !now[key] }));

  const select = (day: string) => {
    setPicked(day);
    setUndoId(null);
  };

  const targetField = (key: MoneyTargetKey, label: string) =>
    readOnly ? undefined : (
      <MoneyAmountField
        label={label}
        value={targets[key]}
        onSave={(ore) => write(() => moneySetTargetRequest(key, ore))}
      />
    );

  const breakdown = (list: MoneyEntryDto[], fallback: string) => (
    <ul>
      {list.map((entry) => (
        <li className="border-t border-border/60" key={entry.id}>
          <button
            className="flex min-h-11 w-full items-center gap-3 rounded text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
            type="button"
            onClick={() => {
              // The log card takes it, and focus brings the card into view.
              setPicked(entry.day);
              setUndoId(null);
              setEditing(entry);
            }}
          >
            <span className="w-13 shrink-0 text-xs text-muted-foreground">
              {moneyShortDay(entry.day)}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {entry.note || fallback}
            </span>
            <span className="pr-2.5 tabular-nums">
              {moneyFormat(entry.amount_ore)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  // Newest first.
  const newest = [...entries].reverse();
  const incoming = newest.filter((entry) => entry.kind === "income");

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 @[44rem]:grid-cols-[minmax(0,1fr)_21rem] @[44rem]:items-start">
        <div className="order-2 min-w-0 @[44rem]:order-none">
          <MoneyCalendar
            cycle={cycle}
            entries={entries}
            selected={selected}
            today={today}
            onSelect={select}
          />
        </div>
        <div className="order-1 min-w-0 @[44rem]:order-none">
          <MoneyLogCard
            day={selected}
            editing={editing}
            entries={entries.filter((entry) => entry.day === selected)}
            undoId={undoId}
            write={write}
            onEdit={setEditing}
            onUndoId={setUndoId}
          />
        </div>
      </div>

      <MoneyTable spentLabel={s.spentColumn} targetLabel={s.targetColumn}>
        {moneyCategories.map((category) => {
          const list = newest.filter((entry) => entry.category === category);
          return (
            <MoneyRow
              id={category}
              key={category}
              name={s[category]}
              open={open[category]}
              spent={totals.spent[category]}
              target={targets[category]}
              targetCell={targetField(category, s.target(s[category]))}
              onToggle={list.length > 0 ? toggle(category) : undefined}
            >
              {breakdown(list, s[category])}
            </MoneyRow>
          );
        })}
        <MoneyRow
          id="bills"
          name={s.bills}
          open={open.bills}
          spent={totals.bills_paid}
          target={totals.bills_total}
          onToggle={!readOnly || bills.length > 0 ? toggle("bills") : undefined}
        >
          <MoneyBills
            bills={bills}
            cycleStart={cycle.start}
            readOnly={readOnly}
            write={write}
          />
        </MoneyRow>
      </MoneyTable>

      <MoneyTable spentLabel={s.receivedColumn} targetLabel={s.expectedColumn}>
        <MoneyRow
          id="income"
          name={s.income}
          open={open.income}
          spent={totals.income}
          target={targets.income}
          targetCell={targetField("income", s.expected)}
          tone="in"
          onToggle={incoming.length > 0 ? toggle("income") : undefined}
        >
          {breakdown(incoming, s.income)}
        </MoneyRow>
      </MoneyTable>

      {!readOnly && <MonthEnd data={data} write={write} />}
    </div>
  );
}
