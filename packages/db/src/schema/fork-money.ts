import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Money tracker tables: a fork-owned add-on (docs/fork-money-tracker.md). The
// same rules as schema/planner.ts apply: NOT exported from the schema barrel
// (import `@flaremo/db/src/schema/fork-money`), never run `pnpm db:generate` for
// it, and never edit the applied migration. The tables are created by
// migrations/9021_planner_money.sql, which this file mirrors
// (money-migrations.test.ts). Amounts are integer øre.

export const moneyEntry = sqliteTable(
  "money_entry",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    day: text("day").notNull(),
    kind: text("kind", { enum: ["spend", "income"] }).notNull(),
    category: text("category", {
      enum: ["splurge", "groceries", "transport", "other"],
    }),
    amountOre: integer("amount_ore").notNull(),
    note: text("note").notNull().default(""),
    deletedAt: text("deleted_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("money_entry_user_day_idx").on(table.userId, table.day)],
);

export type MoneyEntryRow = typeof moneyEntry.$inferSelect;

// Append-only history of every write to money_entry, in the same batch.
export const moneyEntryEvent = sqliteTable(
  "money_entry_event",
  {
    id: text("id").primaryKey(),
    entryId: text("entry_id").notNull(),
    userId: text("user_id").notNull(),
    action: text("action", {
      enum: ["create", "update", "delete", "restore"],
    }).notNull(),
    beforeJson: text("before_json"),
    afterJson: text("after_json"),
    at: text("at").notNull(),
  },
  (table) => [index("money_entry_event_entry_idx").on(table.entryId, table.at)],
);

export const moneyBill = sqliteTable(
  "money_bill",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    amountOre: integer("amount_ore").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: text("archived_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("money_bill_user_idx").on(table.userId, table.sortOrder)],
);

export type MoneyBillRow = typeof moneyBill.$inferSelect;

export const moneyBillPayment = sqliteTable(
  "money_bill_payment",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    billId: text("bill_id").notNull(),
    cycleStart: text("cycle_start").notNull(),
    amountOre: integer("amount_ore").notNull(),
    paidAt: text("paid_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    uniqueIndex("money_bill_payment_live_uq")
      .on(table.billId, table.cycleStart)
      .where(sql`${table.deletedAt} IS NULL`),
    index("money_bill_payment_user_idx").on(table.userId, table.cycleStart),
  ],
);

export type MoneyBillPaymentRow = typeof moneyBillPayment.$inferSelect;

export const moneyTarget = sqliteTable(
  "money_target",
  {
    userId: text("user_id").notNull(),
    key: text("key", {
      enum: ["splurge", "groceries", "transport", "other", "income"],
    }).notNull(),
    effectiveFrom: text("effective_from").notNull(),
    amountOre: integer("amount_ore").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.key, table.effectiveFrom],
    }),
  ],
);

export type MoneyTargetRow = typeof moneyTarget.$inferSelect;

export const moneyBankCheck = sqliteTable(
  "money_bank_check",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    day: text("day").notNull(),
    amountOre: integer("amount_ore").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("money_bank_check_user_day_idx").on(
      table.userId,
      table.day,
      table.createdAt,
    ),
  ],
);

export const moneySetting = sqliteTable("money_setting", {
  userId: text("user_id").primaryKey(),
  cycleStartDay: integer("cycle_start_day").notNull().default(30),
});

/** A first day set by hand for one cycle (migrations/9022_planner_money_cycle_start.sql). */
export const moneyCycleStart = sqliteTable(
  "money_cycle_start",
  {
    userId: text("user_id").notNull(),
    /** The cycle's name: the month it ends in, `YYYY-MM`. */
    cycle: text("cycle").notNull(),
    start: text("start").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.cycle] })],
);
