import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { NotFoundError, ValidationError } from "../errors";
import {
  type PlannerTestRuntime,
  plannerTestRows,
  plannerTestRun,
  plannerTestRuntime,
} from "../planner/test-support";
import { moneyReadCycle, moneyReadYear } from "./read";
import {
  moneyCreateBill,
  moneyCreateEntry,
  moneyDeleteEntry,
  moneyRestoreEntry,
  moneySaveBankCheck,
  moneySetBillPaid,
  moneySetCycleStart,
  moneySetTarget,
  moneyUpdateBill,
  moneyUpdateEntry,
} from "./write";

// The money tracker against a real D1 (fork-owned add-on,
// docs/fork-money-tracker.md). Every call passes its own "now"; all amounts are
// invented.

const at = (day: string, time = "10:00:00") => new Date(`${day}T${time}.000Z`);
// Cycle "Nov 2026" runs 30 Oct to 29 Nov; "Oct 2026" runs 30 Sep to 29 Oct.
const NOW = at("2026-11-10");
const NOV = "2026-10-30";

describe("money tracker", () => {
  let rt: PlannerTestRuntime;
  beforeAll(async () => {
    rt = await plannerTestRuntime("flaremo-money");
  });
  afterAll(async () => {
    await rt.dispose();
  });
  beforeEach(async () => {
    await rt.database.batch(
      [
        "money_entry_event",
        "money_entry",
        "money_bill",
        "money_bill_payment",
        "money_target",
        "money_bank_check",
        "money_setting",
        "money_cycle_start",
      ].map((table) => rt.database.prepare(`DELETE FROM ${table}`)),
    );
  });

  const spend = (
    day: string,
    amountOre: number,
    now = NOW,
    userId = rt.user.id,
  ) =>
    moneyCreateEntry(rt.db, {
      userId,
      day,
      kind: "spend",
      category: "splurge",
      amountOre,
      note: "",
      now,
    });
  const earn = (day: string, amountOre: number, now = NOW) =>
    moneyCreateEntry(rt.db, {
      userId: rt.user.id,
      day,
      kind: "income",
      category: null,
      amountOre,
      note: "",
      now,
    });
  const cycle = (day?: string, now = NOW, userId = rt.user.id) =>
    moneyReadCycle(rt.db, { userId, day, now });
  const addBill = (name: string, amountOre: number, now = NOW) =>
    moneyCreateBill(rt.db, { userId: rt.user.id, name, amountOre, now });
  const pay = (billId: string, paid = true, now = NOW, cycleStart = NOV) =>
    moneySetBillPaid(rt.db, {
      userId: rt.user.id,
      billId,
      cycleStart,
      paid,
      now,
    });
  const bank = (day: string, amountOre: number, now = at(day, "18:00:00")) =>
    moneySaveBankCheck(rt.db, {
      userId: rt.user.id,
      day,
      amountOre,
      now,
    });

  it("reads the current cycle and steps to the one before", async () => {
    await spend("2026-10-29", 100);
    await spend("2026-10-30", 250);
    await earn("2026-11-01", 900);
    const current = await cycle();
    expect(current).toMatchObject({
      today: "2026-11-10",
      is_current: true,
      cycle: { start: NOV, end: "2026-11-29", month: 11, year: 2026 },
      is_future: false,
      prev_day: "2026-10-29",
      next_day: "2026-11-30",
      bank: null,
    });
    expect(current.totals).toMatchObject({
      spent: { splurge: 250, groceries: 0, transport: 0 },
      income: 900,
    });
    const before = await cycle(current.prev_day);
    expect(before.is_current).toBe(false);
    expect(before.next_day).toBe(NOV);
    expect(before.totals.spent.splurge).toBe(100);
  });

  it("reads a later cycle as a plan, up to this year's December", async () => {
    await spend("2026-11-02", 500);
    const billId = await addBill("Invented rent", 4_000);
    await pay(billId);
    const gone = await addBill("Invented old plan", 700);
    await moneyUpdateBill(rt.db, {
      userId: rt.user.id,
      id: gone,
      archived: true,
      now: NOW,
    });
    await moneySetTarget(rt.db, {
      userId: rt.user.id,
      key: "splurge",
      amountOre: 9_000,
      now: NOW,
    });
    await bank("2026-11-02", 1_000);
    const next = await cycle("2026-12-05");
    expect(next).toMatchObject({
      is_current: false,
      is_future: true,
      cycle: { start: "2026-11-30", end: "2026-12-29", month: 12 },
      prev_day: "2026-11-29",
      // December is the last one.
      next_day: null,
      entries: [],
      bank: null,
      targets: { splurge: 9_000 },
      bills: [{ id: billId, amount_ore: 4_000, paid: false }],
    });
    expect(next.bills).toHaveLength(1);
    expect(next.totals).toEqual({
      spent: { splurge: 0, groceries: 0, transport: 0, other: 0 },
      bills_paid: 0,
      bills_total: 4_000,
      income: 0,
    });
    // Past the last allowed cycle reads it.
    expect((await cycle("2027-06-01")).cycle).toEqual(next.cycle);
  });

  it("steps through later cycles to December and no further", async () => {
    // 30 December is in "Jan 2027", so the plan runs to the end of "Dec 2027".
    const now = at("2026-12-30");
    let read = await cycle(undefined, now);
    const names = [];
    while (read.next_day) {
      read = await cycle(read.next_day, now);
      expect(read.is_future).toBe(true);
      names.push(`${read.cycle.year}-${read.cycle.month}`);
    }
    expect(names).toHaveLength(11);
    expect(names.at(-1)).toBe("2027-12");
    expect((await cycle("2030-01-01", now)).cycle).toMatchObject({
      year: 2027,
      month: 12,
      end: "2027-12-29",
    });
  });

  it("moves the dates of a later cycle and of the one after it", async () => {
    const setStart = (month: number, start: string) =>
      moneySetCycleStart(rt.db, {
        userId: rt.user.id,
        year: 2027,
        month,
        start,
        now: at("2026-12-30"),
      });
    const now = at("2026-12-30");
    // The end first, as the page does: it is the next cycle's start.
    await setStart(4, "2027-03-25");
    await setStart(3, "2027-02-24");
    expect((await cycle("2027-03-01", now)).cycle).toMatchObject({
      start: "2027-02-24",
      end: "2027-03-24",
      month: 3,
    });
    // The end of December is the start of the next year's January.
    await moneySetCycleStart(rt.db, {
      userId: rt.user.id,
      year: 2028,
      month: 1,
      start: "2027-12-20",
      now,
    });
    expect((await cycle("2027-12-01", now)).cycle.end).toBe("2027-12-19");
    await expect(setStart(3, "2027-01-20")).rejects.toThrow(ValidationError);
    await expect(setStart(3, "2027-03-25")).rejects.toThrow(ValidationError);
  });

  it("gives the balance this cycle opened with", async () => {
    await bank("2026-09-20", 50_000);
    await bank("2026-10-29", 70_000, at("2026-10-29", "08:00:00"));
    await bank("2026-10-29", 75_000);
    expect((await cycle()).bank).toMatchObject({
      day: "2026-10-29",
      previous_close_ore: 75_000,
    });
    // A check on the first day belongs to this cycle, not to the one before.
    await bank(NOV, 90_000);
    await bank("2026-11-05", 98_000);
    expect((await cycle()).bank).toMatchObject({
      amount_ore: 98_000,
      previous_close_ore: 75_000,
    });
  });

  it("follows the owner's own start day", async () => {
    await plannerTestRun(
      rt.database,
      "INSERT INTO money_setting (user_id, cycle_start_day) VALUES (?, 1)",
      rt.user.id,
    );
    expect((await cycle()).cycle.start).toBe("2026-11-01");
  });

  it("moves a cycle's first day, and its bills and targets with it", async () => {
    const id = await addBill("Rent", 6000);
    await pay(id);
    await moneySetTarget(rt.db, {
      userId: rt.user.id,
      key: "splurge",
      amountOre: 5000,
      now: NOW,
    });
    await spend("2026-10-31", 100);
    await spend("2026-11-02", 200);
    const setStart = (start: string, year = 2026, month = 11) =>
      moneySetCycleStart(rt.db, {
        userId: rt.user.id,
        year,
        month,
        start,
        now: NOW,
      });
    await setStart("2026-11-01");
    const moved = await cycle();
    expect(moved.cycle).toMatchObject({
      start: "2026-11-01",
      end: "2026-11-29",
      month: 11,
    });
    expect(moved.totals.spent.splurge).toBe(200);
    expect(moved.totals.bills_paid).toBe(6000);
    expect(moved.targets.splurge).toBe(5000);
    // The cycle before now ends the day before, and keeps its own target.
    const before = await cycle("2026-10-31");
    expect(before.cycle).toMatchObject({
      start: "2026-09-30",
      end: "2026-10-31",
    });
    expect(before.totals.spent.splurge).toBe(100);
    expect(before.targets.splurge).toBe(0);
    expect(before.totals.bills_paid).toBe(0);
    // Ticking still works on the moved cycle.
    await pay(id, false, NOW, "2026-11-01");
    expect((await cycle()).totals.bills_paid).toBe(0);
    // Moving it earlier, and back to the usual day.
    await setStart("2026-10-25");
    expect((await cycle()).cycle.start).toBe("2026-10-25");
    expect((await cycle("2026-10-24")).cycle.end).toBe("2026-10-24");
    await setStart(NOV);
    expect((await cycle()).cycle.start).toBe(NOV);
    expect(
      await plannerTestRows(rt.database, "SELECT * FROM money_cycle_start"),
    ).toEqual([]);
    expect((await cycle()).targets.splurge).toBe(5000);
    // The year view follows too.
    await setStart("2026-11-03");
    const year = await moneyReadYear(rt.db, { userId: rt.user.id, now: NOW });
    expect(year.cycles[9]).toMatchObject({
      start: "2026-09-30",
      end: "2026-11-02",
    });
    expect(year.cycles[10]).toMatchObject({
      start: "2026-11-03",
      end: "2026-11-29",
    });
  });

  it("refuses a cycle start that leaves a cycle without days", async () => {
    const setStart = (start: string, month = 11) =>
      moneySetCycleStart(rt.db, {
        userId: rt.user.id,
        year: 2026,
        month,
        start,
        now: NOW,
      });
    await expect(setStart("2026-12-01")).rejects.toThrow(ValidationError);
    await expect(setStart("2026-09-30")).rejects.toThrow(ValidationError);
    await expect(setStart("2026-10-05")).rejects.toThrow(ValidationError);
    await expect(setStart("2026-11-31")).rejects.toThrow(ValidationError);
    await expect(setStart(NOV, 13)).rejects.toThrow(NotFoundError);
  });

  it("counts Other as its own category", async () => {
    await moneyCreateEntry(rt.db, {
      userId: rt.user.id,
      day: "2026-11-02",
      kind: "spend",
      category: "other",
      amountOre: 700,
      note: "",
      now: NOW,
    });
    expect((await cycle()).totals.spent).toEqual({
      splurge: 0,
      groceries: 0,
      transport: 0,
      other: 700,
    });
  });

  it("refuses a bad entry", async () => {
    await expect(spend("2026-11-11", 100)).rejects.toThrow(ValidationError);
    await expect(spend("2026-02-30", 100)).rejects.toThrow(ValidationError);
    await expect(spend("2026-11-01", 0)).rejects.toThrow(ValidationError);
    await expect(spend("2026-11-01", 1.5)).rejects.toThrow(ValidationError);
    await expect(spend("2026-11-01", 10_000_000_000)).rejects.toThrow(
      ValidationError,
    );
    const base = {
      userId: rt.user.id,
      day: "2026-11-01",
      amountOre: 100,
      note: "",
      now: NOW,
    };
    await expect(
      moneyCreateEntry(rt.db, { ...base, kind: "spend", category: null }),
    ).rejects.toThrow(ValidationError);
    await expect(
      moneyCreateEntry(rt.db, { ...base, kind: "income", category: "splurge" }),
    ).rejects.toThrow(ValidationError);
    await expect(
      moneyCreateEntry(rt.db, {
        ...base,
        kind: "income",
        category: null,
        note: "x".repeat(61),
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("edits, moves, removes and restores, keeping every step", async () => {
    const entry = await spend("2026-11-02", 500);
    const moved = await moneyUpdateEntry(rt.db, {
      userId: rt.user.id,
      id: entry.id,
      patch: { day: "2026-11-03", kind: "income", note: " found " },
      now: NOW,
    });
    expect(moved).toMatchObject({
      day: "2026-11-03",
      kind: "income",
      category: null,
      note: "found",
    });
    const owner = { userId: rt.user.id, id: entry.id, now: NOW };
    await moneyDeleteEntry(rt.db, owner);
    await moneyDeleteEntry(rt.db, owner);
    expect((await cycle()).entries).toEqual([]);
    await expect(
      moneyUpdateEntry(rt.db, { ...owner, patch: { amountOre: 1 } }),
    ).rejects.toThrow(NotFoundError);
    await moneyRestoreEntry(rt.db, owner);
    expect((await cycle()).entries).toEqual([moved]);
    const events = await plannerTestRows<{
      action: string;
      after_json: string;
    }>(
      rt.database,
      "SELECT action, after_json FROM money_entry_event ORDER BY rowid",
    );
    expect(events.map((event) => event.action)).toEqual([
      "create",
      "update",
      "delete",
      "restore",
    ]);
    expect(events[0]?.after_json).toContain('"amountOre":500');
  });

  it("never shows or changes another user's rows", async () => {
    const entry = await spend("2026-11-02", 500);
    const billId = await addBill("Invented bill", 4_000);
    await moneySetTarget(rt.db, {
      userId: rt.user.id,
      key: "splurge",
      amountOre: 9_000,
      now: NOW,
    });
    await bank("2026-11-02", 1_000);
    const theirs = { userId: rt.other.id, id: entry.id, now: NOW };
    for (const call of [
      () => moneyUpdateEntry(rt.db, { ...theirs, patch: { amountOre: 1 } }),
      () => moneyDeleteEntry(rt.db, theirs),
      () => moneyRestoreEntry(rt.db, theirs),
      () => moneyUpdateBill(rt.db, { ...theirs, id: billId, amountOre: 1 }),
      () =>
        moneySetBillPaid(rt.db, {
          userId: rt.other.id,
          billId,
          cycleStart: NOV,
          paid: true,
          now: NOW,
        }),
    ]) {
      await expect(call()).rejects.toThrow(NotFoundError);
    }
    const other = await cycle(undefined, NOW, rt.other.id);
    expect(other.entries).toEqual([]);
    expect(other.bills).toEqual([]);
    expect(other.targets.splurge).toBe(0);
    expect(other.bank).toBeNull();
    const year = await moneyReadYear(rt.db, { userId: rt.other.id, now: NOW });
    expect(JSON.stringify(year)).not.toContain("Invented bill");
  });

  it("carries a target forward and leaves past cycles alone", async () => {
    const set = (amountOre: number, now: Date) =>
      moneySetTarget(rt.db, {
        userId: rt.user.id,
        key: "groceries",
        amountOre,
        now,
      });
    await set(1_000, at("2026-09-05"));
    await set(2_000, NOW);
    await set(3_000, NOW);
    expect((await cycle("2026-08-01")).targets.groceries).toBe(0);
    expect((await cycle("2026-09-05")).targets.groceries).toBe(1_000);
    expect((await cycle("2026-10-05")).targets.groceries).toBe(1_000);
    expect((await cycle()).targets.groceries).toBe(3_000);
    expect((await cycle(undefined, at("2027-03-01"))).targets.groceries).toBe(
      3_000,
    );
  });

  it("keeps what a bill cost in the cycle it was paid", async () => {
    const billId = await addBill("Invented rent", 4_000, at("2026-10-01"));
    await pay(billId, true, at("2026-10-05"), "2026-09-30");
    await moneyUpdateBill(rt.db, {
      userId: rt.user.id,
      id: billId,
      amountOre: 5_000,
      now: NOW,
    });
    expect((await cycle("2026-10-05")).bills).toMatchObject([
      { amount_ore: 4_000, paid: true },
    ]);
    expect((await cycle()).bills).toMatchObject([
      { amount_ore: 5_000, paid: false },
    ]);

    await pay(billId);
    await pay(billId);
    expect((await cycle()).totals).toMatchObject({
      bills_paid: 5_000,
      bills_total: 5_000,
    });
    // Correcting the amount corrects what this cycle paid, not the last one.
    await moneyUpdateBill(rt.db, {
      userId: rt.user.id,
      id: billId,
      amountOre: 5_500,
      now: NOW,
    });
    expect((await cycle()).totals.bills_paid).toBe(5_500);
    expect((await cycle("2026-10-05")).totals.bills_paid).toBe(4_000);

    await pay(billId, false);
    expect((await cycle()).totals.bills_paid).toBe(0);
    // Unticked and replaced payments are kept.
    const payments = await plannerTestRows(
      rt.database,
      "SELECT id FROM money_bill_payment",
    );
    expect(payments).toHaveLength(3);
    await expect(pay(billId, true, NOW, "2026-09-30")).rejects.toThrow(
      ValidationError,
    );
  });

  it("fills in a past cycle's bill only with the amount paid then", async () => {
    const billId = await addBill("Invented gym", 700);
    const back = (cycleStart: string, paid: boolean, amountOre?: number) =>
      moneySetBillPaid(rt.db, {
        userId: rt.user.id,
        billId,
        cycleStart,
        paid,
        amountOre,
        now: NOW,
      });
    // Without an amount, a past cycle stays closed; a non-start day or a
    // future cycle is refused even with one.
    await expect(back("2026-09-30", true)).rejects.toThrow(ValidationError);
    await expect(back("2026-10-01", true, 650)).rejects.toThrow(
      ValidationError,
    );
    await expect(back("2026-11-30", true, 650)).rejects.toThrow(
      ValidationError,
    );

    await back("2026-09-30", true, 650);
    await back("2025-12-30", true, 600);
    expect((await cycle("2026-10-05")).bills).toMatchObject([
      { id: billId, amount_ore: 650, paid: true },
    ]);
    expect((await cycle("2026-01-10")).totals.bills_paid).toBe(600);
    // Not shown as unpaid in a past cycle it was not filled in for.
    expect((await cycle("2026-09-05")).bills).toEqual([]);
    // The current cycle is untouched and a new price leaves the past alone.
    expect((await cycle()).bills).toMatchObject([{ paid: false }]);
    await moneyUpdateBill(rt.db, {
      userId: rt.user.id,
      id: billId,
      amountOre: 900,
      now: NOW,
    });
    expect((await cycle("2026-10-05")).totals.bills_paid).toBe(650);

    // Same amount again: nothing new. Another amount replaces it.
    await back("2026-09-30", true, 650);
    await back("2026-09-30", true, 675);
    expect((await cycle("2026-10-05")).totals.bills_paid).toBe(675);
    // Archived, its past payments still count; unticking takes one back.
    await moneyUpdateBill(rt.db, {
      userId: rt.user.id,
      id: billId,
      archived: true,
      now: NOW,
    });
    expect((await cycle("2026-10-05")).bills).toMatchObject([
      { id: billId, paid: true, archived: true },
    ]);
    expect((await cycle()).bills).toEqual([]);
    await back("2026-09-30", false, 675);
    expect((await cycle("2026-10-05")).bills).toEqual([]);
    expect((await cycle("2026-01-10")).totals.bills_paid).toBe(600);
    const payments = await plannerTestRows(
      rt.database,
      "SELECT id FROM money_bill_payment",
    );
    expect(payments).toHaveLength(3);

    // A past cycle whose first day was moved takes its new first day only.
    await moneySetCycleStart(rt.db, {
      userId: rt.user.id,
      year: 2026,
      month: 9,
      start: "2026-08-25",
      now: NOW,
    });
    const other = await addBill("Invented phone", 100);
    const backOther = (cycleStart: string) =>
      moneySetBillPaid(rt.db, {
        userId: rt.user.id,
        billId: other,
        cycleStart,
        paid: true,
        amountOre: 120,
        now: NOW,
      });
    await expect(backOther("2026-08-30")).rejects.toThrow(ValidationError);
    await backOther("2026-08-25");
    expect((await cycle("2026-08-26")).totals.bills_paid).toBe(120);
  });

  it("drops a removed bill from now on, not from the past", async () => {
    const billId = await addBill("Invented plan", 700, at("2026-10-01"));
    await moneyUpdateBill(rt.db, {
      userId: rt.user.id,
      id: billId,
      archived: true,
      now: NOW,
    });
    expect((await cycle()).bills).toEqual([]);
    expect((await cycle("2026-10-05")).bills).toMatchObject([
      { id: billId, paid: false, archived: true },
    ]);
    await expect(pay(billId)).rejects.toThrow(ValidationError);
  });

  it("takes the first bank check as the baseline", async () => {
    await bank("2026-11-01", 100_000);
    expect((await cycle()).bank).toEqual({
      day: "2026-11-01",
      amount_ore: 100_000,
      gap_ore: null,
      previous_close_ore: null,
    });
  });

  it("compares a bank check with what the log predicts", async () => {
    // Before the first check: already inside its balance.
    await spend("2026-11-01", 9_999, at("2026-11-01", "08:00:00"));
    await bank("2026-11-01", 100_000);
    // The same day, after the check.
    await spend("2026-11-01", 1_000, at("2026-11-01", "20:00:00"));
    await earn("2026-11-03", 5_000);
    await spend("2026-11-04", 2_000);
    const billId = await addBill("Invented bill", 3_000, at("2026-11-04"));
    await pay(billId, true, at("2026-11-04"));
    // Two checks on one day: the later one wins.
    await bank("2026-11-05", 1, at("2026-11-05", "09:00:00"));
    await bank("2026-11-05", 98_500);
    // Predicted 100000 - 1000 + 5000 - 2000 - 3000 = 99000.
    expect((await cycle()).bank?.gap_ore).toBe(500);
    // The forgotten purchase, logged afterwards, closes the gap.
    await spend("2026-11-05", 500, at("2026-11-06"));
    expect((await cycle()).bank?.gap_ore).toBe(0);
    // Spending after the check's day is not part of it.
    await spend("2026-11-06", 700);
    expect((await cycle()).bank?.gap_ore).toBe(0);
    expect((await cycle("2026-10-05")).bank).toBeNull();
  });

  it("sums the year by cycle, with future cycles empty", async () => {
    await spend("2025-12-30", 100);
    await spend("2026-11-02", 500);
    const billId = await addBill("Invented bill", 300);
    await pay(billId);
    await moneySetTarget(rt.db, {
      userId: rt.user.id,
      key: "splurge",
      amountOre: 800,
      now: NOW,
    });
    const year = await moneyReadYear(rt.db, { userId: rt.user.id, now: NOW });
    expect(year).toMatchObject({ year: 2026, current_year: 2026 });
    expect(year.cycles).toHaveLength(12);
    expect(year.cycles[0]?.totals.spent.splurge).toBe(100);
    expect(year.cycles[0]?.targets.splurge).toBe(0);
    expect(year.cycles[10]).toMatchObject({
      future: false,
      totals: { spent: { splurge: 500 }, bills_paid: 300 },
      targets: { splurge: 800 },
      paid_bills: [{ name: "Invented bill", amount_ore: 300 }],
    });
    expect(year.cycles[11]).toMatchObject({
      future: true,
      totals: { bills_total: 0 },
      targets: { splurge: 0 },
    });
  });
});
