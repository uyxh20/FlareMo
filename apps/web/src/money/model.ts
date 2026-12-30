import {
  healthAddDays,
  healthDaysBetween,
  healthWeekdayOf,
  MONEY_MAX_ORE,
  type MoneyCycle,
  type MoneyTotals,
} from "@flaremo/contracts";

// Pure helpers of the Money page (fork-owned add-on,
// docs/fork-money-tracker.md): reading and writing amounts, days and sums.

/** Whole part with `.` or `,` every three digits. */
function wholeNumber(text: string, separator: string): number | null {
  const groups = text.split(separator);
  const [first = "", ...rest] = groups;
  if (rest.length === 0) return /^\d+$/.test(first) ? Number(first) : null;
  if (!/^[1-9]\d{0,2}$/.test(first)) return null;
  if (!rest.every((group) => /^\d{3}$/.test(group))) return null;
  return Number(groups.join(""));
}

/**
 * Øre from what the owner typed: `1250`, `1.250,50`, `1,250.50`, `50,5`, with
 * an optional `kr`. A lone separator before exactly three digits groups
 * thousands; before one or two it is the decimal mark. Null for anything else,
 * negatives included.
 */
export function moneyParseAmount(input: string): number | null {
  const text = input
    .trim()
    .replace(/\s*kr\.?$/i, "")
    .replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(text)) return null;
  const lastDot = text.lastIndexOf(".");
  const lastComma = text.lastIndexOf(",");
  const mark = lastDot > lastComma ? "." : ",";
  const other = mark === "." ? "," : ".";
  const at = Math.max(lastDot, lastComma);
  let whole: number | null;
  let decimals = "";
  if (at === -1) {
    whole = wholeNumber(text, ".");
  } else {
    const tail = text.slice(at + 1);
    const mixed = text.includes(other);
    const repeated = text.indexOf(mark) !== at;
    if (/^\d{1,2}$/.test(tail) && !repeated) {
      decimals = tail;
      whole = wholeNumber(text.slice(0, at), other);
    } else if (mixed) {
      return null;
    } else {
      whole = wholeNumber(text, mark);
    }
  }
  if (whole === null) return null;
  const ore = whole * 100 + Number(decimals.padEnd(2, "0"));
  return ore < MONEY_MAX_ORE ? ore : null;
}

const kroner = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

/** `10,579`: whole kroner, no currency sign. */
export function moneyFormat(ore: number): string {
  // `+ 0` turns -0 into 0.
  return kroner.format(Math.round(ore / 100) + 0);
}

/** A change in whole kroner with its sign: `+4,655`, `−5,345`. */
export function moneySigned(ore: number): string {
  const kr = Math.round(ore / 100);
  return `${kr < 0 ? "\u2212" : "+"}${moneyFormat(Math.abs(kr) * 100)}`;
}

/** `40k` from `from` kroner up, else the whole number. */
export function moneyShort(ore: number, from = 1000): string {
  return Math.abs(ore) >= from * 100
    ? `${Math.round(ore / 100_000)}k`
    : moneyFormat(ore);
}

/** An amount as it goes back into an input: `1250`, `50,50`. */
export function moneyInputValue(ore: number): string {
  return ore % 100 === 0
    ? String(ore / 100)
    : (ore / 100).toFixed(2).replace(".", ",");
}

// Fixed names: locale data spells September "Sept" in some browsers.
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const WEEKDAYS = "Mon Tue Wed Thu Fri Sat Sun".split(" ");

/** `Jan` for 1 to 12. */
export const moneyMonthName = (month: number) => MONTHS[month - 1] ?? "";
/** `12 Jan` */
export const moneyShortDay = (day: string) =>
  `${Number(day.slice(8))} ${moneyMonthName(Number(day.slice(5, 7)))}`;
/** `Tue 12 Jan` */
export const moneyDayLabel = (day: string) =>
  `${WEEKDAYS[healthWeekdayOf(day)]} ${moneyShortDay(day)}`;
/** `Jan 2027` */
export const moneyCycleLabel = (cycle: MoneyCycle) =>
  `${moneyMonthName(cycle.month)} ${cycle.year}`;

export function moneyCycleDays(cycle: MoneyCycle): string[] {
  return Array.from(
    { length: healthDaysBetween(cycle.start, cycle.end) + 1 },
    (_, index) => healthAddDays(cycle.start, index),
  );
}

/** Which of the seven Monday-first columns the cycle's first day is in (1-7). */
export const moneyFirstColumn = (cycle: MoneyCycle) =>
  healthWeekdayOf(cycle.start) + 1;

export const moneySpentOnCategories = (totals: MoneyTotals) =>
  totals.spent.splurge +
  totals.spent.groceries +
  totals.spent.transport +
  totals.spent.other;

/** Everything spent, paid bills included. */
export const moneySpentAll = (totals: MoneyTotals) =>
  moneySpentOnCategories(totals) + totals.bills_paid;

/** How full a row's bar is, 0 to 1; empty without a target. */
export const moneyBarRatio = (spent: number, target: number) =>
  target > 0 ? Math.min(1, spent / target) : 0;
