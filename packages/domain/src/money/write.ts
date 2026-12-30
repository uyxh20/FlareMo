import {
  healthDaysBetween,
  healthIsDay,
  MONEY_BILL_NAME_MAX,
  MONEY_CYCLE_SHIFT_MAX_DAYS,
  MONEY_FIRST_DAY,
  MONEY_MAX_ORE,
  MONEY_NOTE_MAX,
  type MoneyCategory,
  type MoneyEntryDto,
  type MoneyEntryKind,
  type MoneyTargetKey,
  moneyCategories,
  moneyEntryKinds,
  moneyTargetKeys,
  moneyToday,
} from "@flaremo/contracts";
import type { FlareMoDb } from "@flaremo/db";
import {
  type MoneyBillRow,
  type MoneyEntryRow,
  moneyBankCheck,
  moneyBill,
  moneyBillPayment,
  moneyCycleStart,
  moneyEntry,
  moneyEntryEvent,
  moneyTarget,
} from "@flaremo/db/src/schema/fork-money";
import { and, eq, gte, isNull, lte, max } from "drizzle-orm";
import { NotFoundError, ValidationError } from "../errors";
import { moneyEntryDto } from "./compute";
import {
  moneyCycleAfter,
  moneyCycleName,
  moneyCycleOfDay,
  moneyCycleOfName,
  moneyDefaultCycleOfName,
} from "./cycle";
import { moneyCycleRules } from "./read";

// Writes of the money tracker (fork-owned add-on, docs/fork-money-tracker.md).
// Every write is scoped to the signed-in user. An entry's write and its history
// event go in one batch; nothing is ever hard-deleted.

type BatchItems = Parameters<FlareMoDb["batch"]>[0];
type At = { userId: string; now?: Date };

function checkAmount(amountOre: number, least = 1) {
  if (
    !Number.isInteger(amountOre) ||
    amountOre < least ||
    amountOre >= MONEY_MAX_ORE
  ) {
    throw new ValidationError("That amount is out of range.");
  }
}

function checkDay(day: string, now?: Date) {
  if (!healthIsDay(day) || day < MONEY_FIRST_DAY) {
    throw new ValidationError("day must be a real YYYY-MM-DD date.");
  }
  if (day > moneyToday(now)) {
    throw new ValidationError("day cannot be in the future.");
  }
}

type EntryValues = {
  day: string;
  kind: MoneyEntryKind;
  category: MoneyCategory | null;
  amountOre: number;
  note: string;
};

function checkEntry(values: EntryValues, now?: Date): EntryValues {
  checkDay(values.day, now);
  checkAmount(values.amountOre);
  if (!moneyEntryKinds.includes(values.kind)) {
    throw new ValidationError("kind must be spend or income.");
  }
  if (values.kind === "spend") {
    if (!values.category || !moneyCategories.includes(values.category)) {
      throw new ValidationError("Spending needs a category.");
    }
  } else if (values.category !== null) {
    throw new ValidationError("Income has no category.");
  }
  const note = values.note.trim();
  if (note.length > MONEY_NOTE_MAX) {
    throw new ValidationError("The description is too long.");
  }
  return { ...values, note };
}

const snapshot = (row: MoneyEntryRow) =>
  JSON.stringify({
    day: row.day,
    kind: row.kind,
    category: row.category,
    amountOre: row.amountOre,
    note: row.note,
    deletedAt: row.deletedAt,
  });

function eventFor(
  db: FlareMoDb,
  action: "create" | "update" | "delete" | "restore",
  before: MoneyEntryRow | null,
  after: MoneyEntryRow,
) {
  return db.insert(moneyEntryEvent).values({
    id: crypto.randomUUID(),
    entryId: after.id,
    userId: after.userId,
    action,
    beforeJson: before ? snapshot(before) : null,
    afterJson: snapshot(after),
    at: after.updatedAt,
  });
}

async function ownedEntry(
  db: FlareMoDb,
  userId: string,
  id: string,
): Promise<MoneyEntryRow> {
  const row = await db
    .select()
    .from(moneyEntry)
    .where(and(eq(moneyEntry.id, id), eq(moneyEntry.userId, userId)))
    .get();
  if (!row) throw new NotFoundError("Entry not found");
  return row;
}

export async function moneyCreateEntry(
  db: FlareMoDb,
  input: At & EntryValues,
): Promise<MoneyEntryDto> {
  const values = checkEntry(
    {
      day: input.day,
      kind: input.kind,
      category: input.category,
      amountOre: input.amountOre,
      note: input.note,
    },
    input.now,
  );
  const at = (input.now ?? new Date()).toISOString();
  const row: MoneyEntryRow = {
    id: crypto.randomUUID(),
    userId: input.userId,
    ...values,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
  };
  await db.batch([
    db.insert(moneyEntry).values(row),
    eventFor(db, "create", null, row),
  ] as unknown as BatchItems);
  return moneyEntryDto(row);
}

async function writeEntry(
  db: FlareMoDb,
  action: "update" | "delete" | "restore",
  before: MoneyEntryRow,
  after: MoneyEntryRow,
): Promise<MoneyEntryDto> {
  await db.batch([
    db
      .update(moneyEntry)
      .set(after)
      .where(
        and(eq(moneyEntry.id, after.id), eq(moneyEntry.userId, after.userId)),
      ),
    eventFor(db, action, before, after),
  ] as unknown as BatchItems);
  return moneyEntryDto(after);
}

export async function moneyUpdateEntry(
  db: FlareMoDb,
  input: At & { id: string; patch: Partial<EntryValues> },
): Promise<MoneyEntryDto> {
  const before = await ownedEntry(db, input.userId, input.id);
  if (before.deletedAt) throw new NotFoundError("Entry not found");
  const { patch } = input;
  const kind = patch.kind ?? before.kind;
  const values = checkEntry(
    {
      day: patch.day ?? before.day,
      kind,
      category:
        patch.category !== undefined
          ? patch.category
          : kind === "income"
            ? null
            : before.category,
      amountOre: patch.amountOre ?? before.amountOre,
      note: patch.note ?? before.note,
    },
    input.now,
  );
  return writeEntry(db, "update", before, {
    ...before,
    ...values,
    updatedAt: (input.now ?? new Date()).toISOString(),
  });
}

/** Soft delete; a second call changes nothing. */
export async function moneyDeleteEntry(
  db: FlareMoDb,
  input: At & { id: string },
): Promise<MoneyEntryDto> {
  const before = await ownedEntry(db, input.userId, input.id);
  if (before.deletedAt) return moneyEntryDto(before);
  const at = (input.now ?? new Date()).toISOString();
  return writeEntry(db, "delete", before, {
    ...before,
    deletedAt: at,
    updatedAt: at,
  });
}

export async function moneyRestoreEntry(
  db: FlareMoDb,
  input: At & { id: string },
): Promise<MoneyEntryDto> {
  const before = await ownedEntry(db, input.userId, input.id);
  if (!before.deletedAt) return moneyEntryDto(before);
  return writeEntry(db, "restore", before, {
    ...before,
    deletedAt: null,
    updatedAt: (input.now ?? new Date()).toISOString(),
  });
}

async function currentCycle(db: FlareMoDb, input: At) {
  const { startDay, starts } = await moneyCycleRules(db, input.userId);
  return moneyCycleOfDay(moneyToday(input.now), startDay, starts);
}

/**
 * Sets the first day of the cycle named `month` of `year`; the cycle before
 * then ends the day before. Both keep at least one day, and the day stays
 * within MONEY_CYCLE_SHIFT_MAX_DAYS of where the start day puts it. The bill
 * payments and targets keyed by the old first day move with it, so they stay
 * in their cycle.
 */
export async function moneySetCycleStart(
  db: FlareMoDb,
  input: At & { year: number; month: number; start: string },
): Promise<void> {
  if (
    !Number.isInteger(input.year) ||
    !Number.isInteger(input.month) ||
    input.month < 1 ||
    input.month > 12 ||
    input.year < 2000 ||
    input.year > 2100
  ) {
    throw new NotFoundError("Unknown cycle");
  }
  if (!healthIsDay(input.start) || input.start < MONEY_FIRST_DAY) {
    throw new ValidationError("start must be a real YYYY-MM-DD date.");
  }
  const { startDay, starts } = await moneyCycleRules(db, input.userId);
  const cycle = moneyCycleOfName(input.year, input.month, startDay, starts);
  if (input.start === cycle.start) return;
  const fallback = moneyDefaultCycleOfName(input.year, input.month, startDay);
  if (
    Math.abs(healthDaysBetween(fallback.start, input.start)) >
    MONEY_CYCLE_SHIFT_MAX_DAYS
  ) {
    throw new ValidationError(
      `A cycle can start at most ${MONEY_CYCLE_SHIFT_MAX_DAYS} days from the usual day.`,
    );
  }
  const before = moneyCycleAfter(cycle, -1, startDay, starts);
  if (input.start <= before.start || input.start > cycle.end) {
    throw new ValidationError("Both this cycle and the one before need a day.");
  }
  const name = moneyCycleName(input.year, input.month);
  const updatedAt = (input.now ?? new Date()).toISOString();
  const writes = [
    input.start === fallback.start
      ? db
          .delete(moneyCycleStart)
          .where(
            and(
              eq(moneyCycleStart.userId, input.userId),
              eq(moneyCycleStart.cycle, name),
            ),
          )
      : db
          .insert(moneyCycleStart)
          .values({
            userId: input.userId,
            cycle: name,
            start: input.start,
            updatedAt,
          })
          .onConflictDoUpdate({
            target: [moneyCycleStart.userId, moneyCycleStart.cycle],
            set: { start: input.start, updatedAt },
          }),
    db
      .update(moneyBillPayment)
      .set({ cycleStart: input.start })
      .where(
        and(
          eq(moneyBillPayment.userId, input.userId),
          eq(moneyBillPayment.cycleStart, cycle.start),
        ),
      ),
    db
      .update(moneyTarget)
      .set({ effectiveFrom: input.start, updatedAt })
      .where(
        and(
          eq(moneyTarget.userId, input.userId),
          eq(moneyTarget.effectiveFrom, cycle.start),
        ),
      ),
  ];
  await db.batch(writes as unknown as BatchItems);
}

/** Sets a target from the current cycle on; past cycles keep theirs. */
export async function moneySetTarget(
  db: FlareMoDb,
  input: At & { key: MoneyTargetKey; amountOre: number },
): Promise<void> {
  if (!moneyTargetKeys.includes(input.key)) {
    throw new NotFoundError("Unknown target");
  }
  checkAmount(input.amountOre, 0);
  const cycle = await currentCycle(db, input);
  const updatedAt = (input.now ?? new Date()).toISOString();
  await db
    .insert(moneyTarget)
    .values({
      userId: input.userId,
      key: input.key,
      effectiveFrom: cycle.start,
      amountOre: input.amountOre,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: [moneyTarget.userId, moneyTarget.key, moneyTarget.effectiveFrom],
      set: { amountOre: input.amountOre, updatedAt },
    });
}

function checkBillName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MONEY_BILL_NAME_MAX) {
    throw new ValidationError("A bill needs a short name.");
  }
  return trimmed;
}

async function ownedBill(
  db: FlareMoDb,
  userId: string,
  id: string,
): Promise<MoneyBillRow> {
  const row = await db
    .select()
    .from(moneyBill)
    .where(and(eq(moneyBill.id, id), eq(moneyBill.userId, userId)))
    .get();
  if (!row) throw new NotFoundError("Bill not found");
  return row;
}

export async function moneyCreateBill(
  db: FlareMoDb,
  input: At & { name: string; amountOre: number },
): Promise<string> {
  const name = checkBillName(input.name);
  checkAmount(input.amountOre);
  const last = await db
    .select({ value: max(moneyBill.sortOrder) })
    .from(moneyBill)
    .where(eq(moneyBill.userId, input.userId))
    .get();
  const id = crypto.randomUUID();
  const at = (input.now ?? new Date()).toISOString();
  await db.insert(moneyBill).values({
    id,
    userId: input.userId,
    name,
    amountOre: input.amountOre,
    sortOrder: (last?.value ?? 0) + 1,
    archivedAt: null,
    createdAt: at,
    updatedAt: at,
  });
  return id;
}

async function livePayment(
  db: FlareMoDb,
  input: At & { billId: string },
  cycle: { start: string; end: string },
) {
  return db
    .select()
    .from(moneyBillPayment)
    .where(
      and(
        eq(moneyBillPayment.userId, input.userId),
        eq(moneyBillPayment.billId, input.billId),
        isNull(moneyBillPayment.deletedAt),
        gte(moneyBillPayment.cycleStart, cycle.start),
        lte(moneyBillPayment.cycleStart, cycle.end),
      ),
    )
    .get();
}

/**
 * Renames, re-prices or archives a bill. A new amount also replaces what this
 * cycle paid (the old payment row is kept, soft-deleted); past cycles keep
 * theirs.
 */
export async function moneyUpdateBill(
  db: FlareMoDb,
  input: At & {
    id: string;
    name?: string;
    amountOre?: number;
    archived?: boolean;
  },
): Promise<void> {
  const bill = await ownedBill(db, input.userId, input.id);
  const name = input.name === undefined ? bill.name : checkBillName(input.name);
  if (input.amountOre !== undefined) checkAmount(input.amountOre);
  const amountOre = input.amountOre ?? bill.amountOre;
  const at = (input.now ?? new Date()).toISOString();
  const writes: unknown[] = [
    db
      .update(moneyBill)
      .set({
        name,
        amountOre,
        archivedAt:
          input.archived === undefined
            ? bill.archivedAt
            : input.archived
              ? (bill.archivedAt ?? at)
              : null,
        updatedAt: at,
      })
      .where(
        and(eq(moneyBill.id, bill.id), eq(moneyBill.userId, input.userId)),
      ),
  ];
  if (input.amountOre !== undefined) {
    const payment = await livePayment(
      db,
      { ...input, billId: bill.id },
      await currentCycle(db, input),
    );
    if (payment && payment.amountOre !== amountOre) {
      writes.push(
        db
          .update(moneyBillPayment)
          .set({ deletedAt: at })
          .where(eq(moneyBillPayment.id, payment.id)),
        db.insert(moneyBillPayment).values({
          ...payment,
          id: crypto.randomUUID(),
          amountOre,
        }),
      );
    }
  }
  await db.batch(writes as unknown as BatchItems);
}

/**
 * Ticks or unticks a bill for the current cycle. A past cycle can be filled in
 * too (bringing in history), but only with an explicit `amountOre`, the amount
 * paid then: ticking writes that amount (replacing a different one, the old row
 * kept soft-deleted) and unticking soft-deletes the payment. Future cycles are
 * refused, and so is a `cycleStart` that is not a cycle's first day.
 */
export async function moneySetBillPaid(
  db: FlareMoDb,
  input: At & {
    billId: string;
    cycleStart: string;
    paid: boolean;
    amountOre?: number;
  },
): Promise<void> {
  const bill = await ownedBill(db, input.userId, input.billId);
  const current = await currentCycle(db, input);
  const isCurrent = input.cycleStart === current.start;
  let cycle = current;
  if (!isCurrent) {
    const { startDay, starts } = await moneyCycleRules(db, input.userId);
    const past = healthIsDay(input.cycleStart)
      ? moneyCycleOfDay(input.cycleStart, startDay, starts)
      : null;
    if (
      input.amountOre === undefined ||
      !past ||
      past.start !== input.cycleStart ||
      past.start >= current.start ||
      past.start < MONEY_FIRST_DAY
    ) {
      throw new ValidationError(
        "Only the current cycle's bills can be changed, or a past cycle's with the amount paid.",
      );
    }
    cycle = past;
  }
  if (input.amountOre !== undefined) checkAmount(input.amountOre);
  const payment = await livePayment(db, input, cycle);
  const at = (input.now ?? new Date()).toISOString();
  if (!input.paid) {
    if (!payment) return;
    await db
      .update(moneyBillPayment)
      .set({ deletedAt: at })
      .where(eq(moneyBillPayment.id, payment.id));
    return;
  }
  const amountOre = input.amountOre ?? bill.amountOre;
  if (payment) {
    if (input.amountOre === undefined || payment.amountOre === amountOre) {
      return;
    }
    await db.batch([
      db
        .update(moneyBillPayment)
        .set({ deletedAt: at })
        .where(eq(moneyBillPayment.id, payment.id)),
      db.insert(moneyBillPayment).values({
        ...payment,
        id: crypto.randomUUID(),
        amountOre,
        paidAt: at,
      }),
    ] as unknown as BatchItems);
    return;
  }
  if (bill.archivedAt) throw new ValidationError("That bill was removed.");
  await db
    .insert(moneyBillPayment)
    .values({
      id: crypto.randomUUID(),
      userId: input.userId,
      billId: bill.id,
      cycleStart: cycle.start,
      amountOre,
      paidAt: at,
      deletedAt: null,
    })
    // Two ticks at once: the unique index keeps one.
    .onConflictDoNothing();
}

/** Keeps every check; the latest of a day wins. */
export async function moneySaveBankCheck(
  db: FlareMoDb,
  input: At & { day: string; amountOre: number },
): Promise<void> {
  checkDay(input.day, input.now);
  checkAmount(input.amountOre, 0);
  await db.insert(moneyBankCheck).values({
    id: crypto.randomUUID(),
    userId: input.userId,
    day: input.day,
    amountOre: input.amountOre,
    createdAt: (input.now ?? new Date()).toISOString(),
  });
}
