import {
  type MoneyCycleResponse,
  type MoneyEntryResponse,
  type MoneyTargetKey,
  type MoneyYearResponse,
  moneyBankInputSchema,
  moneyBillInputSchema,
  moneyBillPatchSchema,
  moneyCycleQuerySchema,
  moneyCycleStartInputSchema,
  moneyEntryInputSchema,
  moneyEntryPatchSchema,
  moneyPaymentInputSchema,
  moneyTargetInputSchema,
  moneyYearQuerySchema,
} from "@flaremo/contracts";
import {
  moneyCreateBill,
  moneyCreateEntry,
  moneyDeleteEntry,
  moneyReadCycle,
  moneyReadYear,
  moneyRestoreEntry,
  moneySaveBankCheck,
  moneySetBillPaid,
  moneySetCycleStart,
  moneySetTarget,
  moneyUpdateBill,
  moneyUpdateEntry,
} from "@flaremo/domain/src/money";
import { zValidator } from "@hono/zod-validator";
import { type Context, Hono } from "hono";
import { getRequestContext, type HonoBindings } from "../context";
import { jsonError } from "../http";
import { rateLimitGuard } from "../rate-limit";

// The money tracker's HTTP API (fork-owned add-on,
// docs/fork-money-tracker.md), mounted lazily at /api/app/money and registered
// before /api/app. It authenticates like the health tracker and the planner:
// `getRequestContext` accepts a cookie session (state-changing requests must
// carry FlareMo's Origin) or a `memos_pat_` PAT. All logic lives in
// packages/domain/src/money; the routes validate, authenticate, throttle and
// serialise.

export const moneyApi = new Hono<HonoBindings>();

moneyApi.notFound((c) => c.json({ error: { message: "Not found" } }, 404));

type RequestContext = Awaited<ReturnType<typeof getRequestContext>>;

/** A state change: authenticate, throttle, run. */
async function write(
  c: Context<HonoBindings>,
  run: (context: RequestContext) => Promise<unknown>,
  status: 200 | 201 = 200,
) {
  try {
    const context = await getRequestContext(c);
    const throttled = await rateLimitGuard(c, "money", context.user.id);
    if (throttled) return throttled;
    return c.json(((await run(context)) ?? { ok: true }) as object, status);
  } catch (error) {
    return jsonError(c, error);
  }
}

// --- Reads -----------------------------------------------------------------

moneyApi.get(
  "/cycle",
  zValidator("query", moneyCycleQuerySchema),
  async (c) => {
    try {
      const { db, user } = await getRequestContext(c);
      const cycle: MoneyCycleResponse = await moneyReadCycle(db, {
        userId: user.id,
        day: c.req.valid("query").day,
      });
      return c.json(cycle);
    } catch (error) {
      return jsonError(c, error);
    }
  },
);

moneyApi.get("/year", zValidator("query", moneyYearQuerySchema), async (c) => {
  try {
    const { db, user } = await getRequestContext(c);
    const year: MoneyYearResponse = await moneyReadYear(db, {
      userId: user.id,
      year: c.req.valid("query").year,
    });
    return c.json(year);
  } catch (error) {
    return jsonError(c, error);
  }
});

// --- Entries ---------------------------------------------------------------

moneyApi.post("/entries", zValidator("json", moneyEntryInputSchema), (c) => {
  const body = c.req.valid("json");
  return write(
    c,
    async ({ db, user }) => {
      const response: MoneyEntryResponse = {
        entry: await moneyCreateEntry(db, {
          userId: user.id,
          day: body.day,
          kind: body.kind,
          category: body.category,
          amountOre: body.amount_ore,
          note: body.note,
        }),
      };
      return response;
    },
    201,
  );
});

moneyApi.patch(
  "/entries/:id",
  zValidator("json", moneyEntryPatchSchema),
  (c) => {
    const body = c.req.valid("json");
    return write(c, async ({ db, user }) => ({
      entry: await moneyUpdateEntry(db, {
        userId: user.id,
        id: c.req.param("id"),
        patch: {
          day: body.day,
          kind: body.kind,
          category: body.category,
          amountOre: body.amount_ore,
          note: body.note,
        },
      }),
    }));
  },
);

moneyApi.delete("/entries/:id", (c) =>
  write(c, async ({ db, user }) => ({
    entry: await moneyDeleteEntry(db, {
      userId: user.id,
      id: c.req.param("id"),
    }),
  })),
);

moneyApi.post("/entries/:id/restore", (c) =>
  write(c, async ({ db, user }) => ({
    entry: await moneyRestoreEntry(db, {
      userId: user.id,
      id: c.req.param("id"),
    }),
  })),
);

// --- Targets, bills, bank ----------------------------------------------------

moneyApi.put(
  "/targets/:key",
  zValidator("json", moneyTargetInputSchema),
  (c) => {
    const body = c.req.valid("json");
    return write(c, ({ db, user }) =>
      moneySetTarget(db, {
        userId: user.id,
        // The domain refuses anything that is not a target key.
        key: c.req.param("key") as MoneyTargetKey,
        amountOre: body.amount_ore,
      }),
    );
  },
);

moneyApi.post("/bills", zValidator("json", moneyBillInputSchema), (c) => {
  const body = c.req.valid("json");
  return write(
    c,
    async ({ db, user }) => ({
      id: await moneyCreateBill(db, {
        userId: user.id,
        name: body.name,
        amountOre: body.amount_ore,
      }),
    }),
    201,
  );
});

moneyApi.patch("/bills/:id", zValidator("json", moneyBillPatchSchema), (c) => {
  const body = c.req.valid("json");
  return write(c, ({ db, user }) =>
    moneyUpdateBill(db, {
      userId: user.id,
      id: c.req.param("id"),
      name: body.name,
      amountOre: body.amount_ore,
      archived: body.archived,
    }),
  );
});

moneyApi.put(
  "/bills/:id/payment",
  zValidator("json", moneyPaymentInputSchema),
  (c) => {
    const body = c.req.valid("json");
    return write(c, ({ db, user }) =>
      moneySetBillPaid(db, {
        userId: user.id,
        billId: c.req.param("id"),
        cycleStart: body.cycle_start,
        paid: body.paid,
        amountOre: body.amount_ore,
      }),
    );
  },
);

moneyApi.put(
  "/cycles/:year/:month/start",
  zValidator("json", moneyCycleStartInputSchema),
  (c) => {
    const body = c.req.valid("json");
    return write(c, ({ db, user }) =>
      moneySetCycleStart(db, {
        userId: user.id,
        year: Number(c.req.param("year")),
        month: Number(c.req.param("month")),
        start: body.start,
      }),
    );
  },
);

moneyApi.put("/bank", zValidator("json", moneyBankInputSchema), (c) => {
  const body = c.req.valid("json");
  return write(c, ({ db, user }) =>
    moneySaveBankCheck(db, {
      userId: user.id,
      day: body.day,
      amountOre: body.amount_ore,
    }),
  );
});
