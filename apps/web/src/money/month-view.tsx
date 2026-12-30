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
import { MoneyDayBars } from "./day-bars";
import { MoneyDayList, MoneyLogForm } from "./log-card";
import { moneyFormat, moneyShortDay, moneySpentAll } from "./model";
import { moneyStrings as s } from "./strings";
import { MONEY_COLUMNS, MoneyLine, MoneyRow, MoneyTable } from "./table";
import type { MoneyWrite } from "./use-money-write";

// One pay cycle as one sheet (fork-owned add-on, docs/fork-money-tracker.md):
// the log form, a bar per day, the picked day's entries, then the Spent /
// Expected table, income and the month end. Every amount sits in the same two
// columns. On a past cycle only entries can change.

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
  const row = cn(MONEY_COLUMNS, "min-h-13 border-t border-border/60 text-base");
  return (
    <section>
      <div className={row}>
        <span className="col-span-2 truncate pl-6">
          {saved < 0 ? s.downSoFar : s.savedSoFar}
        </span>
        <span
          className={cn(
            "text-right font-semibold tabular-nums",
            saved < 0 && "text-destructive",
          )}
          data-testid="money-saved"
        >
          {moneyFormat(Math.abs(saved))}
        </span>
        <span />
      </div>
      <div className={row}>
        <label className="col-span-3 truncate pl-6" htmlFor="money-bank">
          {s.inTheBank}
        </label>
        <MoneyAmountField
          className="w-full"
          id="money-bank"
          label={s.inTheBank}
          value={bank?.amount_ore ?? null}
          onSave={(ore) => write(() => moneySaveBankRequest(data.today, ore))}
        />
      </div>
      {gap !== null && (
        <div className={row}>
          <span className="col-span-2 truncate pl-6">
            {matches ? s.matches : gap > 0 ? s.notLogged : s.extra}
          </span>
          <span
            className={cn(
              "flex justify-end font-semibold tabular-nums",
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
          <span />
        </div>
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
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const inCycle = (day: string) => day >= cycle.start && day <= cycle.end;
  const lastDay = cycle.end < today ? cycle.end : today;
  const selected = picked && inCycle(picked) ? picked : lastDay;

  const toggle = (key: string) => () =>
    setOpen((now) => ({ ...now, [key]: !now[key] }));

  const select = (day: string) => {
    setPicked(day);
    setUndoId(null);
  };

  const targetField = (key: MoneyTargetKey, label: string) =>
    readOnly ? undefined : (
      <MoneyAmountField
        className="w-full"
        label={label}
        value={targets[key]}
        onSave={(ore) => write(() => moneySetTargetRequest(key, ore))}
      />
    );

  const breakdown = (list: MoneyEntryDto[], fallback: string) =>
    list.map((entry) => (
      <MoneyLine
        amount={moneyFormat(entry.amount_ore)}
        first={entry.note || fallback}
        key={entry.id}
        second={
          <span className="text-muted-foreground">
            {moneyShortDay(entry.day)}
          </span>
        }
        onClick={() => {
          // The form takes it, and focus brings the form into view.
          setPicked(entry.day);
          setUndoId(null);
          setEditing(entry);
        }}
      />
    ));

  // Newest first.
  const newest = [...entries].reverse();
  const incoming = newest.filter((entry) => entry.kind === "income");

  return (
    <div className="flex flex-col gap-6">
      <MoneyLogForm
        day={selected}
        editing={editing}
        write={write}
        onEdit={setEditing}
        onUndoId={setUndoId}
      />

      <MoneyDayBars
        cycle={cycle}
        entries={entries}
        selected={selected}
        today={today}
        onSelect={select}
      />

      <MoneyDayList
        day={selected}
        editing={editing}
        entries={entries.filter((entry) => entry.day === selected)}
        undoId={undoId}
        write={write}
        onEdit={setEditing}
        onUndoId={setUndoId}
      />

      <div>
        <MoneyTable
          spentLabel={s.spentColumn}
          targetLabel={s.targetColumn}
          title={s.thisMonth}
        >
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
            onToggle={
              !readOnly || bills.length > 0 ? toggle("bills") : undefined
            }
          >
            <MoneyBills
              bills={bills}
              cycleStart={cycle.start}
              readOnly={readOnly}
              write={write}
            />
          </MoneyRow>
        </MoneyTable>

        <div className="h-4" />
        <MoneyTable
          spentLabel={s.receivedColumn}
          targetLabel={s.expectedColumn}
        >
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
    </div>
  );
}
