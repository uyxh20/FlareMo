import {
  healthAddDays,
  type MoneyCycleResponse,
  type MoneyYearResponse,
  moneyCycleResponseSchema,
  moneyEntryResponseSchema,
  moneyToday,
  moneyYearResponseSchema,
} from "@flaremo/contracts";
import { applyPlannerMigrations } from "@flaremo/db/src/planner-migrations";
import type { Miniflare } from "miniflare";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createAppTestHarness } from "../test-support/app";
import { createTestRuntime, fetchWorker } from "../test-support/runtime";
import { bootstrapAndSignIn } from "../test-support/sign-in";

// HTTP tests for the money tracker API (fork-owned add-on,
// docs/fork-money-tracker.md), through the real Worker entry with real auth.
// All amounts and names are invented.

const API = "/api/app/money";

type Context = {
  runtime: Miniflare;
  d1: D1Database;
  env: Env;
  cookie: string;
};

describe("money API", () => {
  let ctx: Context;

  const harness = createAppTestHarness(() => ({
    env: ctx.env,
    sessionCookie: ctx.cookie,
  }));

  beforeAll(async () => {
    const {
      runtime,
      db: d1,
      env,
    } = await createTestRuntime({
      name: "flaremo-money-api",
      env: {
        FLAREMO_EMBEDDING_PROVIDER: "none",
        FLAREMO_DEPLOY_REPOSITORY: "",
      },
    });
    await applyPlannerMigrations(d1);
    ctx = { runtime, d1, env, cookie: await bootstrapAndSignIn(env) };
  });

  afterAll(async () => {
    await ctx.runtime.dispose();
  });

  beforeEach(async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    await ctx.d1.batch(
      [
        "money_entry_event",
        "money_entry",
        "money_bill",
        "money_bill_payment",
        "money_target",
        "money_bank_check",
      ].map((table) => ctx.d1.prepare(`DELETE FROM ${table}`)),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const send = (method: string, path: string, body?: unknown) =>
    harness.fetchApp(`http://flaremo.test${API}${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
    });

  async function ok<T>(response: Promise<Response>, status = 200): Promise<T> {
    const res = await response;
    const text = await res.text();
    expect(res.status, text).toBe(status);
    return JSON.parse(text) as T;
  }

  async function cycle(query = "") {
    const value = await ok<MoneyCycleResponse>(send("GET", `/cycle${query}`));
    expect(moneyCycleResponseSchema.parse(value)).toEqual(value);
    return value;
  }

  const entry = (day: string, amount: number) => ({
    day,
    kind: "spend",
    category: "groceries",
    amount_ore: amount,
    note: "Invented",
  });

  it("asks who you are on every route", async () => {
    const routes = [
      ["GET", "/cycle"],
      ["GET", "/year"],
      ["POST", "/entries", entry(moneyToday(), 1)],
      ["PATCH", "/entries/x", {}],
      ["DELETE", "/entries/x"],
      ["POST", "/entries/x/restore"],
      ["PUT", "/targets/splurge", { amount_ore: 1 }],
      ["POST", "/bills", { name: "n", amount_ore: 1 }],
      ["PATCH", "/bills/x", {}],
      ["PUT", "/bills/x/payment", { cycle_start: moneyToday(), paid: true }],
      ["PUT", "/bank", { day: moneyToday(), amount_ore: 1 }],
      ["PUT", "/cycles/2027/1/start", { start: moneyToday() }],
    ] as const;
    for (const [method, path, body] of routes) {
      const response = await fetchWorker(
        new Request(`http://flaremo.test${API}${path}`, {
          method,
          headers: {
            "content-type": "application/json",
            origin: "http://flaremo.test",
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
        ctx.env,
      );
      expect(response.status, `${method} ${path}`).toBe(401);
    }
  });

  it("logs, edits, removes and restores an entry", async () => {
    const today = moneyToday();
    const created = moneyEntryResponseSchema.parse(
      await ok(send("POST", "/entries", entry(today, 12_550)), 201),
    ).entry;
    await ok(send("PATCH", `/entries/${created.id}`, { amount_ore: 13_000 }));
    expect((await cycle()).totals.spent.groceries).toBe(13_000);
    await ok(send("DELETE", `/entries/${created.id}`));
    expect((await cycle()).entries).toEqual([]);
    await ok(send("POST", `/entries/${created.id}/restore`));
    expect((await cycle()).entries).toHaveLength(1);
    expect((await send("DELETE", "/entries/nobody")).status).toBe(404);
  });

  it("sets a target, pays a bill and records the bank", async () => {
    const today = moneyToday();
    await ok(send("PUT", "/targets/splurge", { amount_ore: 500_000 }));
    const { id } = await ok<{ id: string }>(
      send("POST", "/bills", { name: "Invented bill", amount_ore: 30_000 }),
      201,
    );
    const { cycle: current } = await cycle();
    await ok(
      send("PUT", `/bills/${id}/payment`, {
        cycle_start: current.start,
        paid: true,
      }),
    );
    await ok(send("PUT", "/bank", { day: today, amount_ore: 1_000_000 }));
    let read = await cycle();
    expect(read.targets.splurge).toBe(500_000);
    expect(read.bills).toMatchObject([{ id, paid: true }]);
    expect(read.bank).toEqual({
      day: today,
      amount_ore: 1_000_000,
      gap_ore: null,
    });
    await ok(send("PATCH", `/bills/${id}`, { amount_ore: 31_000 }));
    read = await cycle();
    expect(read.totals.bills_paid).toBe(31_000);

    const year = await ok<MoneyYearResponse>(send("GET", "/year"));
    expect(moneyYearResponseSchema.parse(year)).toEqual(year);
    expect(year.year).toBe(current.year);

    // A past cycle is read without the bank.
    const past = await cycle(`?day=${healthAddDays(current.start, -1)}`);
    expect(past.is_current).toBe(false);
    expect(past.bank).toBeNull();

    // A past cycle's bill goes in only with the amount paid then.
    const payPast = (body: object) =>
      send("PUT", `/bills/${id}/payment`, {
        cycle_start: past.cycle.start,
        paid: true,
        ...body,
      });
    expect((await payPast({})).status).toBe(400);
    await ok(payPast({ amount_ore: 29_000 }));
    expect((await cycle(`?day=${past.cycle.start}`)).totals.bills_paid).toBe(
      29_000,
    );
  });

  it("moves a cycle's first day", async () => {
    const { cycle: current } = await cycle();
    const path = `/cycles/${current.year}/${current.month}/start`;
    const later = healthAddDays(current.start, -1);
    await ok(send("PUT", path, { start: later }));
    expect((await cycle(`?day=${later}`)).cycle.start).toBe(later);
    expect((await send("PUT", path, { start: "2026-02-30" })).status).toBe(400);
    expect(
      (await send("PUT", path, { start: healthAddDays(current.start, -60) }))
        .status,
    ).toBe(400);
    await ok(send("PUT", path, { start: current.start }));
    expect((await cycle()).cycle.start).toBe(current.start);
  });

  it("refuses what it should", async () => {
    const today = moneyToday();
    const status = async (method: string, path: string, body?: unknown) =>
      (await send(method, path, body)).status;
    expect(await status("GET", "/cycle?day=2026-02-30")).toBe(400);
    expect(
      await status("POST", "/entries", entry(healthAddDays(today, 1), 100)),
    ).toBe(400);
    expect(await status("POST", "/entries", entry(today, 0))).toBe(400);
    expect(
      await status("POST", "/entries", {
        ...entry(today, 1),
        note: "x".repeat(61),
      }),
    ).toBe(400);
    expect(
      await status("POST", "/entries", { ...entry(today, 1), category: null }),
    ).toBe(400);
    expect(await status("PUT", "/targets/rent", { amount_ore: 1 })).toBe(404);
    expect(
      await status("PUT", "/bills/nobody/payment", {
        cycle_start: today,
        paid: true,
      }),
    ).toBe(404);
    expect(
      await status("PUT", "/bank", {
        day: healthAddDays(today, 1),
        amount_ore: 1,
      }),
    ).toBe(400);
  });
});
