import { is } from "drizzle-orm";
import {
  getTableConfig,
  SQLiteColumn,
  type SQLiteTable,
} from "drizzle-orm/sqlite-core";
import { Miniflare } from "miniflare";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyPlannerMigrations } from "./planner-migrations";
import {
  moneyBankCheck,
  moneyBill,
  moneyBillPayment,
  moneyCycleStart,
  moneyEntry,
  moneyEntryEvent,
  moneySetting,
  moneyTarget,
} from "./schema/fork-money";
import { applyFlaremoMigrations } from "./test-migrations";

// migrations/9021_planner_money.sql and 9022_planner_money_cycle_start.sql against schema/fork-money.ts (fork-owned
// money tracker, docs/fork-money-tracker.md): the two are written by hand, so
// this fails when they drift apart. Same checks as health-migrations.test.ts.

type ExpectedIndex = {
  name: string;
  unique: boolean;
  partial: boolean;
  columns: string[];
};

const EXPECTED_INDEXES: Record<string, ExpectedIndex[]> = {
  money_entry: [
    {
      name: "money_entry_user_day_idx",
      unique: false,
      partial: false,
      columns: ["user_id", "day"],
    },
  ],
  money_entry_event: [
    {
      name: "money_entry_event_entry_idx",
      unique: false,
      partial: false,
      columns: ["entry_id", "at"],
    },
  ],
  money_bill: [
    {
      name: "money_bill_user_idx",
      unique: false,
      partial: false,
      columns: ["user_id", "sort_order"],
    },
  ],
  money_bill_payment: [
    {
      name: "money_bill_payment_live_uq",
      unique: true,
      partial: true,
      columns: ["bill_id", "cycle_start"],
    },
    {
      name: "money_bill_payment_user_idx",
      unique: false,
      partial: false,
      columns: ["user_id", "cycle_start"],
    },
  ],
  money_target: [],
  money_bank_check: [
    {
      name: "money_bank_check_user_day_idx",
      unique: false,
      partial: false,
      columns: ["user_id", "day", "created_at"],
    },
  ],
  money_setting: [],
  money_cycle_start: [],
};

const DRIZZLE_TABLES: Record<string, SQLiteTable> = {
  money_entry: moneyEntry,
  money_entry_event: moneyEntryEvent,
  money_bill: moneyBill,
  money_bill_payment: moneyBillPayment,
  money_target: moneyTarget,
  money_bank_check: moneyBankCheck,
  money_setting: moneySetting,
  money_cycle_start: moneyCycleStart,
};

const MONEY_TABLES = Object.keys(EXPECTED_INDEXES).sort();

let mf: Miniflare;
let database: Awaited<ReturnType<Miniflare["getD1Database"]>>;

async function rows<T = Record<string, unknown>>(
  sql: string,
  ...params: unknown[]
): Promise<T[]> {
  const result = await database
    .prepare(sql)
    .bind(...params)
    .all<T>();
  return result.results;
}

describe("money migration", () => {
  beforeAll(async () => {
    mf = new Miniflare({
      script: "export default { fetch() { return new Response('ok') } }",
      modules: true,
      compatibilityDate: "2026-07-10",
      compatibilityFlags: ["nodejs_compat"],
      d1Databases: { DB: "flaremo-money-migrations-test" },
    });
    database = await mf.getD1Database("DB");
    await applyFlaremoMigrations(database);
    await applyPlannerMigrations(database);
  });

  afterAll(async () => {
    await mf.dispose();
  });

  it("creates the eight money tables", async () => {
    const tables = await rows<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'money%' ORDER BY name",
    );
    expect(tables.map((table) => table.name)).toEqual(MONEY_TABLES);
  });

  it("has no foreign key and no trigger", async () => {
    for (const table of MONEY_TABLES) {
      expect(
        await rows(`PRAGMA foreign_key_list(${table})`),
        `${table} foreign keys`,
      ).toEqual([]);
    }
    expect(
      await rows(
        "SELECT name FROM sqlite_master WHERE type = 'trigger' AND (name LIKE 'money%' OR tbl_name LIKE 'money%')",
      ),
    ).toEqual([]);
  });

  it("is described by the Drizzle definitions in schema/fork-money.ts", async () => {
    for (const [name, table] of Object.entries(DRIZZLE_TABLES)) {
      const config = getTableConfig(table);
      expect(config.name).toBe(name);

      const actualColumns = await rows<{
        name: string;
        type: string;
        notnull: number;
        pk: number;
        dflt_value: string | null;
      }>(`PRAGMA table_info(${name})`);
      expect(
        config.columns.map((column) => ({
          name: column.name,
          type: column.getSQLType(),
          notNull: column.notNull,
          primaryKey:
            column.primary ||
            config.primaryKeys.some((key) =>
              key.columns.some((part) => part.name === column.name),
            ),
          default:
            column.default === undefined
              ? null
              : typeof column.default === "string"
                ? column.default
                : typeof column.default === "boolean"
                  ? // SQLite stores a boolean default as 0 or 1.
                    column.default
                    ? "1"
                    : "0"
                  : JSON.stringify(column.default),
        })),
        `${name} columns`,
      ).toEqual(
        actualColumns.map((column) => ({
          name: column.name,
          type: column.type.toLowerCase(),
          notNull: column.notnull === 1,
          primaryKey: column.pk > 0,
          default: column.dflt_value?.replace(/^'(.*)'$/s, "$1") ?? null,
        })),
      );

      const list = await rows<{
        name: string;
        unique: number;
        origin: string;
        partial: number;
      }>(`PRAGMA index_list(${name})`);
      const created = list
        .filter((index) => index.origin === "c")
        .sort((left, right) => left.name.localeCompare(right.name));
      const actualIndexes: ExpectedIndex[] = [];
      for (const index of created) {
        const info = await rows<{ seqno: number; name: string }>(
          `PRAGMA index_info(${index.name})`,
        );
        actualIndexes.push({
          name: index.name,
          unique: index.unique === 1,
          partial: index.partial === 1,
          columns: info
            .sort((left, right) => left.seqno - right.seqno)
            .map((column) => column.name),
        });
      }
      expect(actualIndexes, `${name} indexes (database)`).toEqual(
        [...(EXPECTED_INDEXES[name] ?? [])].sort((left, right) =>
          left.name.localeCompare(right.name),
        ),
      );
      expect(
        config.indexes
          .map((index) => ({
            name: index.config.name,
            unique: index.config.unique,
            partial: index.config.where !== undefined,
            columns: index.config.columns.map((column) =>
              is(column, SQLiteColumn) ? column.name : "<expression>",
            ),
          }))
          .sort((left, right) => left.name.localeCompare(right.name)),
        `${name} indexes (Drizzle)`,
      ).toEqual(actualIndexes);
    }
  });

  it("keeps one live payment per bill per cycle, and defaults to the 30th", async () => {
    const insert = (id: string, deletedAt: string | null) =>
      database
        .prepare(
          `INSERT INTO money_bill_payment (id, user_id, bill_id, cycle_start, amount_ore, paid_at, deleted_at)
           VALUES (?, 'u1', 'b1', '2026-10-30', 100, 'now', ?)`,
        )
        .bind(id, deletedAt)
        .run();
    await insert("a", "then");
    await insert("b", null);
    await expect(insert("c", null)).rejects.toThrow(/UNIQUE/);
    await database
      .prepare("INSERT INTO money_setting (user_id) VALUES ('u1')")
      .run();
    expect(await rows("SELECT cycle_start_day FROM money_setting")).toEqual([
      { cycle_start_day: 30 },
    ]);
  });
});
