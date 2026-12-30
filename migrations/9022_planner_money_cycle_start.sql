-- migrations/9022_planner_money_cycle_start.sql: fork-owned, hand-written. Never edit once applied (add the next 9NNN_planner_ file).
--
-- The money tracker (docs/fork-money-tracker.md): a first day set by hand for one pay cycle.
-- Without a row, a cycle starts on money_setting.cycle_start_day as before. Hand-written and
-- not listed in migrations/meta/_journal.json, like every other 9NNN_planner_ file.
--
-- Rules: no foreign key to an upstream table, no triggers, additive only, never edited once
-- applied. Safe for the previous release: one new table, nothing old reads it.

-- The first day of the cycle named `cycle` (the month it ends in, `YYYY-MM`). The cycle
-- before it ends the day before.
CREATE TABLE `money_cycle_start` (
  `user_id` text NOT NULL,
  `cycle` text NOT NULL,                           -- YYYY-MM
  `start` text NOT NULL,                           -- YYYY-MM-DD
  `updated_at` text NOT NULL,
  PRIMARY KEY (`user_id`, `cycle`)
);
