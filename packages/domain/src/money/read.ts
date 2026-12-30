import {
  healthAddDays,
  MONEY_DEFAULT_CYCLE_START_DAY,
  type MoneyCycleResponse,
  type MoneyYearResponse,
  moneyToday,
} from "@flaremo/contracts";
import type { FlareMoDb } from "@flaremo/db";
import {
  moneyBankCheck,
  moneyBill,
  moneyBillPayment,
  moneyCycleStart,
  moneyEntry,
  moneySetting,
  moneyTarget,
} from "@flaremo/db/src/schema/fork-money";
import { and, asc, desc, eq, gte, isNull, lt, lte } from "drizzle-orm";
import {
  moneyBankGap,
  moneyBillsFor,
  moneyEntryDto,
  moneyTargetsFor,
  moneyTotalsFor,
} from "./compute";
import {
  type MoneyCycleStarts,
  moneyCycleOfDay,
  moneyCycleOfName,
} from "./cycle";

// Reads of the money tracker (fork-owned add-on, docs/fork-money-tracker.md).
// Every query is scoped to the signed-in user.

export async function moneyCycleStartDay(
  db: FlareMoDb,
  userId: string,
): Promise<number> {
  const row = await db
    .select()
    .from(moneySetting)
    .where(eq(moneySetting.userId, userId))
    .get();
  return row?.cycleStartDay ?? MONEY_DEFAULT_CYCLE_START_DAY;
}

/** The start day and the first days set by hand for single cycles. */
export async function moneyCycleRules(
  db: FlareMoDb,
  userId: string,
): Promise<{ startDay: number; starts: MoneyCycleStarts }> {
  const [startDay, rows] = await Promise.all([
    moneyCycleStartDay(db, userId),
    db
      .select()
      .from(moneyCycleStart)
      .where(eq(moneyCycleStart.userId, userId))
      .all(),
  ]);
  return {
    startDay,
    starts: new Map(rows.map((row) => [row.cycle, row.start])),
  };
}

function liveEntries(db: FlareMoDb, userId: string, from: string, to: string) {
  return db
    .select()
    .from(moneyEntry)
    .where(
      and(
        eq(moneyEntry.userId, userId),
        isNull(moneyEntry.deletedAt),
        gte(moneyEntry.day, from),
        lte(moneyEntry.day, to),
      ),
    )
    .orderBy(asc(moneyEntry.day), asc(moneyEntry.createdAt), asc(moneyEntry.id))
    .all();
}

function ownedRows(db: FlareMoDb, userId: string) {
  return Promise.all([
    db.select().from(moneyBill).where(eq(moneyBill.userId, userId)).all(),
    db
      .select()
      .from(moneyBillPayment)
      .where(
        and(
          eq(moneyBillPayment.userId, userId),
          isNull(moneyBillPayment.deletedAt),
        ),
      )
      .all(),
    db.select().from(moneyTarget).where(eq(moneyTarget.userId, userId)).all(),
  ]);
}

/**
 * The latest check, compared with the latest one of an earlier day, and the
 * balance the cycle starting on `cycleStart` opened with.
 */
async function readBank(db: FlareMoDb, userId: string, cycleStart: string) {
  const latestBefore = (day?: string) =>
    db
      .select()
      .from(moneyBankCheck)
      .where(
        and(
          eq(moneyBankCheck.userId, userId),
          day ? lt(moneyBankCheck.day, day) : undefined,
        ),
      )
      .orderBy(desc(moneyBankCheck.day), desc(moneyBankCheck.createdAt))
      .limit(1)
      .get();
  const latest = await latestBefore();
  if (!latest) return null;
  const [previous, close] = await Promise.all([
    latestBefore(latest.day),
    latestBefore(cycleStart),
  ]);
  let gap: number | null = null;
  if (previous) {
    const [entries, payments] = await Promise.all([
      liveEntries(db, userId, previous.day, latest.day),
      db
        .select()
        .from(moneyBillPayment)
        .where(
          and(
            eq(moneyBillPayment.userId, userId),
            isNull(moneyBillPayment.deletedAt),
          ),
        )
        .all(),
    ]);
    gap = moneyBankGap(previous, latest, entries, payments);
  }
  return {
    day: latest.day,
    amount_ore: latest.amountOre,
    gap_ore: gap,
    previous_close_ore: close?.amountOre ?? null,
  };
}

/**
 * The cycle `day` is in (today's when absent). A later cycle can be read up to
 * the one named December of the current cycle's year; a day past that reads it.
 */
export async function moneyReadCycle(
  db: FlareMoDb,
  input: { userId: string; day?: string; now?: Date },
): Promise<MoneyCycleResponse> {
  const today = moneyToday(input.now);
  const { startDay, starts } = await moneyCycleRules(db, input.userId);
  const current = moneyCycleOfDay(today, startDay, starts);
  const last = moneyCycleOfName(current.year, 12, startDay, starts);
  const day = input.day ?? today;
  const cycle = day > last.end ? last : moneyCycleOfDay(day, startDay, starts);
  const isCurrent = cycle.start === current.start;
  const isFuture = cycle.start > current.start;
  const [rows, [bills, payments, targets], bank] = await Promise.all([
    isFuture ? [] : liveEntries(db, input.userId, cycle.start, cycle.end),
    ownedRows(db, input.userId),
    isCurrent ? readBank(db, input.userId, cycle.start) : null,
  ]);
  const entries = rows.map(moneyEntryDto);
  // A future cycle lists the bills there are now, none of them paid.
  const cycleBills = moneyBillsFor(
    bills,
    isFuture ? [] : payments,
    cycle,
    isCurrent || isFuture,
  );
  const isPast = !isCurrent && !isFuture;
  return {
    today,
    cycle,
    is_current: isCurrent,
    is_future: isFuture,
    prev_day: healthAddDays(cycle.start, -1),
    next_day:
      isPast || cycle.start < last.start ? healthAddDays(cycle.end, 1) : null,
    entries,
    targets: moneyTargetsFor(targets, cycle),
    bills: cycleBills,
    totals: moneyTotalsFor(entries, cycleBills),
    bank,
  };
}

/** The twelve cycles named in `year` (the current cycle's year when absent). */
export async function moneyReadYear(
  db: FlareMoDb,
  input: { userId: string; year?: number; now?: Date },
): Promise<MoneyYearResponse> {
  const today = moneyToday(input.now);
  const { startDay, starts } = await moneyCycleRules(db, input.userId);
  const current = moneyCycleOfDay(today, startDay, starts);
  const year = input.year ?? current.year;
  const cycles = Array.from({ length: 12 }, (_, index) =>
    moneyCycleOfName(year, index + 1, startDay, starts),
  );
  const [rows, [bills, payments, targets]] = await Promise.all([
    liveEntries(
      db,
      input.userId,
      cycles[0]?.start ?? today,
      cycles[11]?.end ?? today,
    ),
    ownedRows(db, input.userId),
  ]);
  const entries = rows.map(moneyEntryDto);
  return {
    year,
    current_year: current.year,
    cycles: cycles.map((cycle) => {
      const future = cycle.start > today;
      const isCurrent = cycle.start === current.start;
      const cycleBills = future
        ? []
        : moneyBillsFor(bills, payments, cycle, isCurrent);
      return {
        ...cycle,
        future,
        totals: moneyTotalsFor(
          future
            ? []
            : entries.filter(
                (entry) => entry.day >= cycle.start && entry.day <= cycle.end,
              ),
          cycleBills,
        ),
        targets: future
          ? { splurge: 0, groceries: 0, transport: 0, other: 0, income: 0 }
          : moneyTargetsFor(targets, cycle),
        paid_bills: cycleBills
          .filter((bill) => bill.paid)
          .map(({ id, name, amount_ore }) => ({ id, name, amount_ore })),
      };
    }),
  };
}
