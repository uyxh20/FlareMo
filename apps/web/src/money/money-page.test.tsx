// @vitest-environment jsdom
import type {
  MoneyCycleResponse,
  MoneyYearCycle,
  MoneyYearResponse,
} from "@flaremo/contracts";
import { QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type PlannerTestMount,
  plannerTestClick,
  plannerTestMount,
} from "@/planner/test-render";
import {
  moneyCreateBillRequest,
  moneyCreateEntryRequest,
  moneyDeleteEntryRequest,
  moneyFetchCycle,
  moneyFetchYear,
  moneyRestoreEntryRequest,
  moneySaveBankRequest,
  moneySetBillPaidRequest,
  moneySetCycleStartRequest,
  moneySetTargetRequest,
  moneyUpdateEntryRequest,
} from "./api";
import { MoneyPage } from "./money-page";

// The Money page with a mocked API and invented amounts. The workspace chrome is
// replaced by a bare frame.

vi.mock("@/components/workspace/workspace-layout", () => ({
  WorkspaceLayout: ({ children }: { children: React.ReactNode }) => (
    <main>{children}</main>
  ),
}));
vi.mock("@/components/workspace/workspace-page-header", () => ({
  WorkspacePageHeader: () => null,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
vi.mock("./api", () => ({
  moneyFetchCycle: vi.fn(),
  moneyFetchYear: vi.fn(),
  moneyCreateEntryRequest: vi.fn(),
  moneyUpdateEntryRequest: vi.fn(),
  moneyDeleteEntryRequest: vi.fn(),
  moneyRestoreEntryRequest: vi.fn(),
  moneySetTargetRequest: vi.fn(),
  moneyCreateBillRequest: vi.fn(),
  moneyUpdateBillRequest: vi.fn(),
  moneySetBillPaidRequest: vi.fn(),
  moneySaveBankRequest: vi.fn(),
  moneySetCycleStartRequest: vi.fn(),
}));

const CURRENT: MoneyCycleResponse = {
  today: "2027-01-12",
  cycle: { start: "2026-12-30", end: "2027-01-29", year: 2027, month: 1 },
  is_current: true,
  is_future: false,
  prev_day: "2026-12-29",
  next_day: "2027-01-30",
  entries: [
    {
      id: "e1",
      day: "2027-01-12",
      kind: "spend",
      category: "splurge",
      amount_ore: 12_500,
      note: "Invented snack",
    },
    {
      id: "e2",
      day: "2027-01-05",
      kind: "income",
      category: null,
      amount_ore: 4_000_000,
      note: "",
    },
  ],
  targets: {
    splurge: 100_000,
    groceries: 50_000,
    transport: 0,
    other: 0,
    income: 0,
  },
  bills: [
    {
      id: "b1",
      name: "Invented bill",
      amount_ore: 30_000,
      paid: false,
      archived: false,
    },
  ],
  totals: {
    spent: { splurge: 12_500, groceries: 0, transport: 0, other: 0 },
    bills_paid: 0,
    bills_total: 30_000,
    income: 4_000_000,
  },
  bank: {
    day: "2027-01-10",
    amount_ore: 900_000,
    gap_ore: 20_000,
    previous_close_ore: 434_500,
  },
};

const PAST: MoneyCycleResponse = {
  ...CURRENT,
  cycle: { start: "2026-11-30", end: "2026-12-29", year: 2026, month: 12 },
  is_current: false,
  prev_day: "2026-11-29",
  next_day: "2026-12-30",
  entries: [],
  totals: {
    spent: { splurge: 70_000, groceries: 0, transport: 0, other: 0 },
    bills_paid: 30_000,
    bills_total: 30_000,
    income: 0,
  },
  bank: null,
};

const FUTURE: MoneyCycleResponse = {
  ...CURRENT,
  cycle: { start: "2027-01-30", end: "2027-02-27", year: 2027, month: 2 },
  is_current: false,
  is_future: true,
  prev_day: "2027-01-29",
  next_day: "2027-02-28",
  entries: [],
  totals: {
    spent: { splurge: 0, groceries: 0, transport: 0, other: 0 },
    bills_paid: 0,
    bills_total: 30_000,
    income: 0,
  },
  bank: null,
};

const yearCycle = (month: number): MoneyYearCycle => ({
  start: `2027-${String(month).padStart(2, "0")}-01`,
  end: `2027-${String(month).padStart(2, "0")}-28`,
  year: 2027,
  month,
  future: month > 1,
  totals:
    month === 1
      ? CURRENT.totals
      : {
          spent: { splurge: 0, groceries: 0, transport: 0, other: 0 },
          bills_paid: 0,
          bills_total: 0,
          income: 0,
        },
  targets: CURRENT.targets,
  paid_bills: [],
});

const YEAR: MoneyYearResponse = {
  year: 2027,
  current_year: 2027,
  cycles: Array.from({ length: 12 }, (_, index) => yearCycle(index + 1)),
};

let mounted: PlannerTestMount;

// A save refetches the page over a few turns of the event loop, each of which
// the query library schedules on a timer.
const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
    });
  }
};

async function open() {
  mounted = plannerTestMount(<MoneyPage />, {
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: false } },
    }),
  });
  await act(async () => {
    await vi.waitFor(() => {
      if (!mounted.container.querySelector('[data-testid="money-big"]')) {
        throw new Error("The page has not loaded.");
      }
    });
  });
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  mounted.container.querySelector(selector) as T;
const byLabel = <T extends Element = HTMLInputElement>(label: string) =>
  $<T>(`[aria-label="${label}"]`);
const button = (text: string) =>
  Array.from(mounted.container.querySelectorAll("button")).find(
    (element) => element.textContent === text,
  ) as HTMLButtonElement;
const big = () => $('[data-testid="money-big"]').textContent;
const figure = (name: "spent" | "left" | "days") =>
  $(`[data-testid="money-${name}"]`)?.textContent;

function type(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function leave(input: HTMLInputElement) {
  act(() => {
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
  await settle();
}

async function click(element: Element) {
  plannerTestClick(element);
  await settle();
}

describe("money page", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.mocked(moneyFetchCycle).mockImplementation(async (day) =>
      day === "2026-12-29" ? PAST : day === "2027-01-30" ? FUTURE : CURRENT,
    );
    vi.mocked(moneyFetchYear).mockResolvedValue(YEAR);
    await open();
  });

  afterEach(() => {
    mounted.unmount();
  });

  it("shows spent, left and the days to go, and a bar per day", () => {
    expect(figure("spent")).toBe("125spent");
    // 1,000 + 500 expected minus 125 spent; bills and income do not count.
    expect(big()).toBe("1,375left");
    expect(figure("days")).toBe("17days to go");
    expect($('[data-testid="money-dates"]').textContent).toBe(
      "30 Dec – 29 Jan · 31 days",
    );
    expect($("h2").textContent).toBe("Tue 12 Jan");
    expect($('[data-day="2027-01-12"]').getAttribute("aria-label")).toContain(
      "125",
    );
    expect($('[data-day="2027-01-05"]').getAttribute("aria-label")).toContain(
      "+40,000",
    );
    expect($<HTMLButtonElement>('[data-day="2027-01-13"]').disabled).toBe(true);
    expect(byLabel<HTMLButtonElement>("Next").disabled).toBe(false);
  });

  it("says one day to go, then last day with no number", async () => {
    for (const [today, text] of [
      ["2027-01-28", "1day to go"],
      ["2027-01-29", "\u00a0last day"],
    ] as const) {
      mounted.unmount();
      vi.mocked(moneyFetchCycle).mockResolvedValue({ ...CURRENT, today });
      await open();
      expect(figure("days")).toBe(text);
    }
  });

  it("says over when the expected spending is passed", async () => {
    mounted.unmount();
    vi.mocked(moneyFetchCycle).mockResolvedValue({
      ...CURRENT,
      targets: { ...CURRENT.targets, splurge: 0, groceries: 0 },
    });
    await open();
    expect(big()).toBe("125over");
  });

  it("shows a later cycle as the table alone, read only", async () => {
    await click(byLabel("Next"));
    expect(moneyFetchCycle).toHaveBeenLastCalledWith("2027-01-30");
    expect(big()).toBe("1,500left");
    expect(figure("days")).toBe("29days");
    expect(figure("spent")).toBeUndefined();
    expect($('[data-testid="money-dates"]')).not.toBeNull();
    expect($('[data-testid="money-log"]')).toBeNull();
    expect($('[data-testid="money-day"]')).toBeNull();
    expect($("[data-day]")).toBeNull();
    expect(byLabel("Splurge expected")).toBeNull();
    expect(byLabel("Cash at close")).toBeNull();
    expect($('[data-row="splurge"] [data-target]').textContent).toBe("1,000");
    await click($('[data-row="bills"] button[aria-expanded]'));
    expect(
      $<HTMLInputElement>('[data-row="bills"] input[type="checkbox"]').disabled,
    ).toBe(true);
    expect(byLabel("Invented bill amount")).toBeNull();
    expect(byLabel("Add bill")).toBeNull();
    expect(byLabel<HTMLButtonElement>("Next").disabled).toBe(false);
  });

  it("edits an amount where it stands, and puts it back when unreadable", async () => {
    const field = byLabel("Invented snack amount");
    expect(field.value).toBe("125");
    for (const typed of ["lots", "", "0", "125", "125,00"]) {
      type(field, typed);
      await leave(field);
      expect(field.value).toBe("125");
    }
    expect(moneyUpdateEntryRequest).not.toHaveBeenCalled();
    await click(field);
    expect(byLabel("Amount").value).toBe("");
    type(field, "140,50");
    await leave(field);
    expect(moneyUpdateEntryRequest).toHaveBeenCalledWith("e1", {
      day: "2027-01-12",
      kind: "spend",
      category: "splurge",
      amount_ore: 14_050,
      note: "Invented snack",
    });
  });

  it("drops the form's edit when the same amount is changed in the list", async () => {
    await click($('[data-testid="money-day"] button'));
    const field = byLabel("Invented snack amount");
    type(field, "90");
    await leave(field);
    expect(byLabel("Amount").value).toBe("");
    expect(button("Add")).toBeDefined();
  });

  it("saves the cash at close and shows the change since last month", async () => {
    // 9,000 now against 4,345 before this cycle.
    expect($('[data-testid="money-since"]').textContent).toBe("+4,655");
    expect(mounted.container.textContent).toContain("Since Dec");
    const bank = byLabel("Cash at close");
    type(bank, "8,500");
    await leave(bank);
    expect(moneySaveBankRequest).toHaveBeenCalledWith("2027-01-12", 850_000);

    mounted.unmount();
    vi.mocked(moneyFetchCycle).mockResolvedValue({
      ...CURRENT,
      bank: {
        day: "2027-01-10",
        amount_ore: 100_000,
        gap_ore: null,
        previous_close_ore: 634_500,
      },
    });
    await open();
    expect($('[data-testid="money-since"]').textContent).toBe("\u22125,345");
    expect($('[data-testid="money-since"]').className).toContain(
      "text-destructive",
    );
  });

  it("shows neither an earlier cycle's balance nor a change from it", async () => {
    mounted.unmount();
    vi.mocked(moneyFetchCycle).mockResolvedValue({
      ...CURRENT,
      bank: {
        day: "2026-12-29",
        amount_ore: 100_000,
        gap_ore: null,
        previous_close_ore: 100_000,
      },
    });
    await open();
    expect(byLabel("Cash at close").value).toBe("");
    expect($('[data-testid="money-since"]')).toBeNull();
  });

  it("adds an entry, then goes back to Splurge", async () => {
    type(byLabel("Amount"), "1.250,50 kr");
    await click($('input[value="groceries"]'));
    type(byLabel("Description"), "  Invented food ");
    await click(button("Add"));
    expect(document.activeElement).toBe(byLabel("Amount"));
    expect(moneyCreateEntryRequest).toHaveBeenCalledWith({
      day: "2027-01-12",
      kind: "spend",
      category: "groceries",
      amount_ore: 125_050,
      note: "Invented food",
    });
    expect(byLabel("Amount").value).toBe("");
    expect($<HTMLInputElement>('input[value="splurge"]').checked).toBe(true);
  });

  it("marks an unreadable amount and sends nothing", async () => {
    type(byLabel("Amount"), "lots");
    await click(button("Add"));
    expect(byLabel("Amount").getAttribute("aria-invalid")).toBe("true");
    expect(moneyCreateEntryRequest).not.toHaveBeenCalled();
    expect(byLabel("Amount").value).toBe("lots");
  });

  it("gives back what was typed when saving fails", async () => {
    vi.mocked(moneyCreateEntryRequest).mockRejectedValueOnce(new Error("no"));
    type(byLabel("Amount"), "20");
    await click(button("Add"));
    expect(byLabel("Amount").value).toBe("20");
  });

  it("moves the entry being edited to the day tapped", async () => {
    await click($('[data-testid="money-day"] button'));
    expect(byLabel("Amount").value).toBe("125");
    await click($('[data-day="2027-01-11"]'));
    expect(byLabel("Amount").value).toBe("125");
    await click(button("Save"));
    expect(moneyUpdateEntryRequest).toHaveBeenCalledWith(
      "e1",
      expect.objectContaining({ day: "2027-01-11", amount_ore: 12_500 }),
    );
  });

  it("cancels an edit with Escape", async () => {
    await click($('[data-testid="money-day"] button'));
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(byLabel("Amount").value).toBe("");
    expect(button("Add")).toBeDefined();
  });

  it("removes and undoes", async () => {
    await click(byLabel("Remove Invented snack"));
    expect(moneyDeleteEntryRequest).toHaveBeenCalledWith("e1");
    await click(button("Undo"));
    expect(moneyRestoreEntryRequest).toHaveBeenCalledWith("e1");
    expect(button("Undo")).toBeUndefined();
  });

  it("saves a typed target, and never an untouched one", async () => {
    const field = byLabel("Splurge expected");
    expect(field.value).toBe("1,000");
    await leave(field);
    expect(moneySetTargetRequest).not.toHaveBeenCalled();
    type(field, "2000");
    await leave(field);
    expect(moneySetTargetRequest).toHaveBeenCalledWith("splurge", 200_000);
  });

  it("pays and adds bills", async () => {
    await click($('[data-row="bills"] button[aria-expanded]'));
    await click($('[data-row="bills"] input[type="checkbox"]'));
    expect(moneySetBillPaidRequest).toHaveBeenCalledWith(
      "b1",
      "2026-12-30",
      true,
    );
    await click(byLabel("Add bill"));
    type(byLabel("Name"), "Invented plan");
    type(
      $<HTMLInputElement>('[data-row="bills"] form [aria-label="Amount"]'),
      "99",
    );
    await click($('[data-row="bills"] form button[type="submit"]'));
    expect(moneyCreateBillRequest).toHaveBeenCalledWith({
      name: "Invented plan",
      amount_ore: 9_900,
    });
  });

  it("reads a past cycle, with only the log card open for changes", async () => {
    await click(byLabel("Previous"));
    expect(big()).toBe("1,000spent");
    expect(figure("left")).toBeUndefined();
    expect(figure("days")).toBeUndefined();
    expect(byLabel("Splurge expected")).toBeNull();
    await click($('[data-row="bills"] button[aria-expanded]'));
    expect(byLabel("Invented bill amount")).toBeNull();
    expect(
      $<HTMLInputElement>('[data-row="bills"] input[type="checkbox"]').disabled,
    ).toBe(true);
    expect(mounted.container.textContent).not.toContain("Month close");
    expect($("h2").textContent).toBe("Tue 29 Dec");
    expect(button("Add")).toBeDefined();
  });

  it("shows a year and opens a month from its bar", async () => {
    await click(button("Year"));
    expect(big()).toBe("125spent");
    expect($<HTMLButtonElement>('[data-month="2"]').disabled).toBe(true);
    expect(byLabel<HTMLButtonElement>("Next").disabled).toBe(true);
    await click($('[data-month="1"]'));
    expect(big()).toBe("1,375left");
  });

  it("logs Other, and lines its spends up under Spent", async () => {
    type(byLabel("Amount"), "80");
    await click($('input[value="other"]'));
    await click(button("Add"));
    expect(moneyCreateEntryRequest).toHaveBeenCalledWith(
      expect.objectContaining({ category: "other", amount_ore: 8_000 }),
    );
    expect($('[data-row="other"]')).not.toBeNull();
    await click($('[data-row="splurge"] button[aria-expanded]'));
    expect($('[data-row="splurge"]').textContent).toContain("Invented snack");
  });

  it("sets the dates: a new end moves the next cycle's start", async () => {
    await click($('[data-testid="money-dates"]'));
    const [start, end] = Array.from(
      mounted.container.querySelectorAll<HTMLInputElement>(
        '[data-testid="money-dates-form"] input[type="date"]',
      ),
    );
    expect(start?.value).toBe("2026-12-30");
    if (!start || !end) throw new Error("No date fields");
    type(end, "2027-01-24");
    type(start, "2026-12-28");
    await click(button("Save"));
    expect(moneySetCycleStartRequest).toHaveBeenNthCalledWith(
      1,
      2027,
      2,
      "2027-01-25",
    );
    expect(moneySetCycleStartRequest).toHaveBeenNthCalledWith(
      2,
      2027,
      1,
      "2026-12-28",
    );
    expect($('[data-testid="money-dates-form"]')).toBeNull();
    // The page stays on the moved cycle.
    expect(moneyFetchCycle).toHaveBeenLastCalledWith("2026-12-28");
  });
});
