import {
  healthLocalMoment,
  type MoneyBillDto,
  type MoneyCycle,
  type MoneyEntryDto,
  type MoneyTargetKey,
  type MoneyTotals,
  moneyTargetKeys,
} from "@flaremo/contracts";
import type {
  MoneyBillPaymentRow,
  MoneyBillRow,
  MoneyEntryRow,
  MoneyTargetRow,
} from "@flaremo/db/src/schema/fork-money";

// The money tracker's sums (fork-owned add-on, docs/fork-money-tracker.md),
// pure: rows in, numbers out. Both the month and the year view use these.

export function moneyEntryDto(row: MoneyEntryRow): MoneyEntryDto {
  return {
    id: row.id,
    day: row.day,
    kind: row.kind,
    category: row.category,
    amount_ore: row.amountOre,
    note: row.note,
  };
}

/** The targets in force for a cycle: the latest one set on or before its start. */
export function moneyTargetsFor(
  rows: readonly MoneyTargetRow[],
  cycle: MoneyCycle,
): Record<MoneyTargetKey, number> {
  const targets = {} as Record<MoneyTargetKey, number>;
  for (const key of moneyTargetKeys) {
    let latest: MoneyTargetRow | undefined;
    for (const row of rows) {
      // `<= end`, so a target keeps its cycle even if the start day changes.
      if (row.key !== key || row.effectiveFrom > cycle.end) continue;
      if (!latest || row.effectiveFrom > latest.effectiveFrom) latest = row;
    }
    targets[key] = latest?.amountOre ?? 0;
  }
  return targets;
}

const localDay = (instant: string) => healthLocalMoment(instant).day;

/**
 * The bills of one cycle. A bill paid in the cycle always shows, with the amount
 * paid then. An unpaid one shows while it exists: on the current cycle (and a
 * later one, passed as current) until it is removed, on a past one if it was there for the whole end of it.
 */
export function moneyBillsFor(
  bills: readonly MoneyBillRow[],
  payments: readonly MoneyBillPaymentRow[],
  cycle: MoneyCycle,
  isCurrent: boolean,
): MoneyBillDto[] {
  const paid = new Map<string, number>();
  for (const payment of payments) {
    if (payment.deletedAt) continue;
    if (payment.cycleStart < cycle.start || payment.cycleStart > cycle.end) {
      continue;
    }
    paid.set(payment.billId, payment.amountOre);
  }
  return [...bills]
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt),
    )
    .filter((bill) => {
      if (paid.has(bill.id)) return true;
      if (isCurrent) return bill.archivedAt === null;
      return (
        localDay(bill.createdAt) <= cycle.end &&
        (bill.archivedAt === null || localDay(bill.archivedAt) > cycle.end)
      );
    })
    .map((bill) => ({
      id: bill.id,
      name: bill.name,
      amount_ore: paid.get(bill.id) ?? bill.amountOre,
      paid: paid.has(bill.id),
      archived: bill.archivedAt !== null,
    }));
}

export function moneyTotalsFor(
  entries: readonly MoneyEntryDto[],
  bills: readonly MoneyBillDto[],
): MoneyTotals {
  const totals: MoneyTotals = {
    spent: { splurge: 0, groceries: 0, transport: 0, other: 0 },
    bills_paid: 0,
    bills_total: 0,
    income: 0,
  };
  for (const entry of entries) {
    if (entry.kind === "income") totals.income += entry.amount_ore;
    else if (entry.category) totals.spent[entry.category] += entry.amount_ore;
  }
  for (const bill of bills) {
    totals.bills_total += bill.amount_ore;
    if (bill.paid) totals.bills_paid += bill.amount_ore;
  }
  return totals;
}

type Check = { day: string; amountOre: number; createdAt: string };

/**
 * What the log predicts the bank holds at `latest` (the previous balance plus
 * income, minus spending and paid bills since), minus what it really holds.
 *
 * "Since" the previous check: entries of later days, and entries of its own day
 * written after it. Everything dated up to the latest check's day counts, so a
 * forgotten purchase logged afterwards closes the gap.
 */
export function moneyBankGap(
  previous: Check,
  latest: Check,
  entries: readonly MoneyEntryRow[],
  payments: readonly MoneyBillPaymentRow[],
): number {
  let predicted = previous.amountOre;
  for (const entry of entries) {
    if (entry.deletedAt || entry.day > latest.day) continue;
    const since =
      entry.day > previous.day ||
      (entry.day === previous.day && entry.createdAt > previous.createdAt);
    if (!since) continue;
    predicted += entry.kind === "income" ? entry.amountOre : -entry.amountOre;
  }
  for (const payment of payments) {
    if (payment.deletedAt || payment.paidAt <= previous.createdAt) continue;
    if (localDay(payment.paidAt) > latest.day) continue;
    predicted -= payment.amountOre;
  }
  return predicted - latest.amountOre;
}
