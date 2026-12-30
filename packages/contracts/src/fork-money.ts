// Money tracker contracts: a fork-owned add-on (docs/fork-money-tracker.md).
// The Worker, the domain layer and the web app share this file: the limits, the
// categories and the HTTP schemas of `/api/app/money`. All amounts are integer
// øre. Days are local `YYYY-MM-DD` keys, read with the same date helpers and the
// same time zone as the health tracker.
//
// It is re-exported from ./planner.ts (fork-owned), like fork-health, so the
// package index stays untouched. It must not import ./planner back.

import { z } from "zod";
import { healthDaySchema, healthLocalMoment } from "./fork-health";

export const moneyCategories = [
  "splurge",
  "groceries",
  "transport",
  "other",
] as const;
export type MoneyCategory = (typeof moneyCategories)[number];

export const moneyTargetKeys = [...moneyCategories, "income"] as const;
export type MoneyTargetKey = (typeof moneyTargetKeys)[number];

export const moneyEntryKinds = ["spend", "income"] as const;
export type MoneyEntryKind = (typeof moneyEntryKinds)[number];

/** Every amount is below this: 100,000,000 kr. */
export const MONEY_MAX_ORE = 10_000_000_000;
export const MONEY_NOTE_MAX = 60;
export const MONEY_BILL_NAME_MAX = 60;
export const MONEY_DEFAULT_CYCLE_START_DAY = 30;
export const MONEY_FIRST_DAY = "2000-01-01";

/** Today as the health tracker and the diary's owner see it. */
export function moneyToday(now: Date = new Date()): string {
  return healthLocalMoment(now).day;
}

const amount = z
  .number()
  .int()
  .positive()
  .max(MONEY_MAX_ORE - 1);
const amountOrZero = z
  .number()
  .int()
  .min(0)
  .max(MONEY_MAX_ORE - 1);
const note = z.string().trim().max(MONEY_NOTE_MAX);
const billName = z.string().trim().min(1).max(MONEY_BILL_NAME_MAX);

// --- Requests --------------------------------------------------------------

export const moneyCycleQuerySchema = z.object({
  /**
   * Any day of the wanted cycle; today when absent. A day after the December
   * cycle of the current cycle's year reads that cycle.
   */
  day: healthDaySchema.optional(),
});

export const moneyYearQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const moneyEntryInputSchema = z.object({
  day: healthDaySchema,
  kind: z.enum(moneyEntryKinds),
  category: z.enum(moneyCategories).nullable(),
  amount_ore: amount,
  note: note.default(""),
});
export type MoneyEntryInput = z.input<typeof moneyEntryInputSchema>;

export const moneyEntryPatchSchema = z.object({
  day: healthDaySchema.optional(),
  kind: z.enum(moneyEntryKinds).optional(),
  category: z.enum(moneyCategories).nullable().optional(),
  amount_ore: amount.optional(),
  note: note.optional(),
});
export type MoneyEntryPatch = z.input<typeof moneyEntryPatchSchema>;

export const moneyTargetInputSchema = z.object({ amount_ore: amountOrZero });

export const moneyBillInputSchema = z.object({
  name: billName,
  amount_ore: amount,
});
export type MoneyBillInput = z.input<typeof moneyBillInputSchema>;

export const moneyBillPatchSchema = z.object({
  name: billName.optional(),
  amount_ore: amount.optional(),
  archived: z.boolean().optional(),
});
export type MoneyBillPatch = z.input<typeof moneyBillPatchSchema>;

export const moneyPaymentInputSchema = z.object({
  cycle_start: healthDaySchema,
  paid: z.boolean(),
  /** The amount paid then; required for a past cycle (bringing in history). */
  amount_ore: amount.optional(),
});

/** Moves the first day of one named cycle; the cycle before ends the day before. */
export const moneyCycleStartInputSchema = z.object({ start: healthDaySchema });

/** How far a cycle's first day may move from where the start day puts it. */
export const MONEY_CYCLE_SHIFT_MAX_DAYS = 20;

export const moneyBankInputSchema = z.object({
  day: healthDaySchema,
  amount_ore: amountOrZero,
});

// --- Responses -------------------------------------------------------------

export const moneyEntryDtoSchema = z.object({
  id: z.string(),
  day: healthDaySchema,
  kind: z.enum(moneyEntryKinds),
  category: z.enum(moneyCategories).nullable(),
  amount_ore: z.number().int(),
  note: z.string(),
});
export type MoneyEntryDto = z.infer<typeof moneyEntryDtoSchema>;

export const moneyEntryResponseSchema = z.object({
  entry: moneyEntryDtoSchema,
});
export type MoneyEntryResponse = z.infer<typeof moneyEntryResponseSchema>;

/** A bill as one cycle sees it. `amount_ore` is what was paid when paid. */
export const moneyBillDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  amount_ore: z.number().int(),
  paid: z.boolean(),
  archived: z.boolean(),
});
export type MoneyBillDto = z.infer<typeof moneyBillDtoSchema>;

const byKey = z.object({
  splurge: z.number().int(),
  groceries: z.number().int(),
  transport: z.number().int(),
  other: z.number().int(),
  income: z.number().int(),
});

export const moneyTotalsSchema = z.object({
  spent: z.object({
    splurge: z.number().int(),
    groceries: z.number().int(),
    transport: z.number().int(),
    other: z.number().int(),
  }),
  bills_paid: z.number().int(),
  bills_total: z.number().int(),
  income: z.number().int(),
});
export type MoneyTotals = z.infer<typeof moneyTotalsSchema>;

export const moneyCycleSchema = z.object({
  start: healthDaySchema,
  end: healthDaySchema,
  /** The calendar month the cycle ends in; it is named after it. */
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
});
export type MoneyCycle = z.infer<typeof moneyCycleSchema>;

export const moneyBankSchema = z.object({
  day: healthDaySchema,
  amount_ore: z.number().int(),
  /**
   * What the log predicts minus what the bank holds, against the previous
   * check: positive is not logged, negative is extra. Null for a first check.
   */
  gap_ore: z.number().int().nullable(),
  /** The latest check dated before the current cycle's start, if any. */
  previous_close_ore: z.number().int().nullable(),
});

export const moneyCycleResponseSchema = z.object({
  today: healthDaySchema,
  cycle: moneyCycleSchema,
  is_current: z.boolean(),
  /** A cycle after the current one: a plan, with nothing logged. */
  is_future: z.boolean(),
  /**
   * A day of the cycle before, and of the one after. Null on the last cycle
   * that can be read: the one named December of the current cycle's year (the
   * current one itself when that is December).
   */
  prev_day: healthDaySchema,
  next_day: healthDaySchema.nullable(),
  entries: z.array(moneyEntryDtoSchema),
  targets: byKey,
  bills: z.array(moneyBillDtoSchema),
  totals: moneyTotalsSchema,
  /** The latest bank check; null when there is none, or on a past cycle. */
  bank: moneyBankSchema.nullable(),
});
export type MoneyCycleResponse = z.infer<typeof moneyCycleResponseSchema>;

export const moneyYearCycleSchema = moneyCycleSchema.extend({
  future: z.boolean(),
  totals: moneyTotalsSchema,
  targets: byKey,
  /** Bills paid in the cycle. */
  paid_bills: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      amount_ore: z.number().int(),
    }),
  ),
});
export type MoneyYearCycle = z.infer<typeof moneyYearCycleSchema>;

export const moneyYearResponseSchema = z.object({
  year: z.number().int(),
  /** The year the current cycle is named in: the last the stepper reaches. */
  current_year: z.number().int(),
  /** January to December; a cycle that has not started is empty. */
  cycles: z.array(moneyYearCycleSchema),
});
export type MoneyYearResponse = z.infer<typeof moneyYearResponseSchema>;
