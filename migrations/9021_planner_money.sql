-- migrations/9021_planner_money.sql: fork-owned, hand-written. Never edit once applied (add the next 9NNN_planner_ file).
--
-- The money tracker (docs/fork-money-tracker.md): spending, income, bills, targets and bank
-- balances. Hand-written and not listed in migrations/meta/_journal.json, like every other
-- 9NNN_planner_ file (the fork exception to AGENTS.md); the file name keeps that shape so
-- packages/db/src/planner-migrations.ts and the dev tooling pick it up.
--
-- Rules: no foreign key to an upstream table, no triggers, additive only, never edited once
-- applied. Safe for the previous release: only new tables, nothing old reads them.
-- All amounts are integer oere (1 krone = 100). Days are local `YYYY-MM-DD`; other times are
-- ISO timestamps.

-- One thing spent or received. Soft delete only (`deleted_at`), so Undo can bring it back.
CREATE TABLE `money_entry` (
  `id` text PRIMARY KEY NOT NULL,                  -- a random UUID
  `user_id` text NOT NULL,
  `day` text NOT NULL,                             -- YYYY-MM-DD
  `kind` text NOT NULL,                            -- spend | income
  `category` text,                                 -- splurge | groceries | transport; NULL for income
  `amount_ore` integer NOT NULL,
  `note` text NOT NULL DEFAULT '',
  `deleted_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `money_entry_user_day_idx` ON `money_entry` (`user_id`,`day`);
--> statement-breakpoint
-- Append-only history of every write to money_entry, written in the same batch as the
-- write. Never deleted. `entry_id` has no FK so the history outlives anything.
CREATE TABLE `money_entry_event` (
  `id` text PRIMARY KEY NOT NULL,
  `entry_id` text NOT NULL,
  `user_id` text NOT NULL,
  `action` text NOT NULL,                          -- create | update | delete | restore
  `before_json` text,
  `after_json` text,
  `at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `money_entry_event_entry_idx` ON `money_entry_event` (`entry_id`,`at`);
--> statement-breakpoint
-- A recurring bill. Removing one sets `archived_at`; its payments stay.
CREATE TABLE `money_bill` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `name` text NOT NULL,
  `amount_ore` integer NOT NULL,
  `sort_order` integer NOT NULL DEFAULT 0,
  `archived_at` text,
  `created_at` text NOT NULL,
  `updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `money_bill_user_idx` ON `money_bill` (`user_id`,`sort_order`);
--> statement-breakpoint
-- A bill paid in one pay cycle, with the amount paid then. Unpaying sets `deleted_at`.
CREATE TABLE `money_bill_payment` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `bill_id` text NOT NULL,                         -- money_bill.id by value
  `cycle_start` text NOT NULL,                     -- YYYY-MM-DD
  `amount_ore` integer NOT NULL,
  `paid_at` text NOT NULL,
  `deleted_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `money_bill_payment_live_uq` ON `money_bill_payment` (`bill_id`,`cycle_start`) WHERE `deleted_at` IS NULL;
--> statement-breakpoint
CREATE INDEX `money_bill_payment_user_idx` ON `money_bill_payment` (`user_id`,`cycle_start`);
--> statement-breakpoint
-- A target (or the expected income) set in a cycle; it applies to that cycle and every
-- later one until the next row.
CREATE TABLE `money_target` (
  `user_id` text NOT NULL,
  `key` text NOT NULL,                             -- splurge | groceries | transport | income
  `effective_from` text NOT NULL,                  -- a cycle start day
  `amount_ore` integer NOT NULL,
  `updated_at` text NOT NULL,
  PRIMARY KEY (`user_id`, `key`, `effective_from`)
);
--> statement-breakpoint
-- What the bank really held on a day. Every check is kept; the latest of a day wins.
CREATE TABLE `money_bank_check` (
  `id` text PRIMARY KEY NOT NULL,
  `user_id` text NOT NULL,
  `day` text NOT NULL,
  `amount_ore` integer NOT NULL,
  `created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `money_bank_check_user_day_idx` ON `money_bank_check` (`user_id`,`day`,`created_at`);
--> statement-breakpoint
-- Per-user settings. No row means the pay cycle starts on the 30th.
CREATE TABLE `money_setting` (
  `user_id` text PRIMARY KEY NOT NULL,
  `cycle_start_day` integer NOT NULL DEFAULT 30
);
