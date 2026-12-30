# Money tracker

A fork add-on of Schizo Diary (built December 2026). One page, `/money` ("Money" in the sidebar, under Health), for logging what you spend and receive by hand and seeing how much of the month's targets is left. No bank connection and no AI.

## What it does

- **Pay cycles.** A "month" is a pay cycle that starts on the 30th (or the month's last day when it is shorter) and ends the day before the next start. It is named after the month it ends in: 30 December to 29 January is "Jan". The start day is stored per user. A single cycle's dates can be set by hand: tap the dates under the month ("30 Dec – 29 Jan · 31 days") and pick a start and an end. A new start moves this cycle's first day (the cycle before ends the day before); a new end moves the next cycle's first day. Every cycle keeps at least a day, and a first day stays within 20 days of where the start day puts it. Bill ticks and expected amounts move with the cycle.
- **Month view** (one sheet, rebuilt 30 Dec 2026). At the top, three numbers of one size in a row: `spent` (categories and paid bills), `left` of the Splurge, Groceries, Transport and Other expected amounts together (red, `over`, when spent past them; bills and income never change it) and the days to go (`last day` on the last). Under them: the log form (amount, description, Add on one line, then the category: Splurge, Groceries, Transport, Other, Income), a bar per day (height = what was spent; tap one to pick the day), the picked day's entries, then the Spent / Expected table. An entry's amount is edited where it stands (saved on Enter or on leaving the field); tap the rest of the line to edit it in the form, tap another day's bar while editing to move it, or remove it (with Undo). Every amount on the page sits in the same Spent column and every expected amount in the same Expected column, including the lines that open under a category and the bills. The controls have no boxes: a line marks what is selected or being typed in.
- **Expected amounts** (stored as targets) carry forward: a target you set applies to that cycle and later ones. Past cycles keep theirs.
- **Bills.** Tick one when it is paid; the amount paid is kept for that cycle, so a later price change does not rewrite the past. Changing the amount of an already ticked bill corrects this cycle's payment. A bill is removed with × while unticked.
- **Month close.** Type `Cash at close`, the bank balance (it is saved with today's day). When this cycle has a balance and there is one from before it started, `Since <month>` shows the difference from the latest of those, red when down. A balance typed on a cycle's first day belongs to that cycle.
- **Past cycles** are read only on screen, except that entries can still be added, edited, moved and removed. Through the API a past cycle's bill can also be ticked or unticked when the amount paid then is given.
- **Later cycles** can be stepped to, up to the one named December of the current cycle's year. They show what is left (the expected spending), the cycle's length, the dates (which can be set) and the table, read only: the expected amounts that carry forward and the bills there are now, unticked.
- **Year view.** A bar per cycle against that cycle's total target (categories plus bills), and the same table summed over the year.

Amounts are Danish kroner, stored as whole øre, shown rounded to whole kroner. The input takes `1250`, `1.250,50`, `1,250.50`, `50,5`, with or without `kr`. A single `.` or `,` before exactly three digits groups thousands.

## Rules worth knowing

- "Today" is the Europe/Copenhagen day, as for the health tracker. No entry or bank balance can be dated in the future.
- The bank comparison (`gap_ore` in the API; the page no longer shows it) takes the latest check against the latest check of an earlier day. It counts entries dated after the earlier check's day (and those of that day written after it) up to the latest check's day, and bills ticked in between. So a forgotten purchase logged afterwards closes the gap.
- A balance typed in an earlier cycle is not shown in the new one, but is still what the next one is compared with.

## Data (migration `9021_planner_money.sql`)

| Table | Holds |
| --- | --- |
| `money_entry` | Spending and income. Removing is a soft delete. |
| `money_entry_event` | Every create, edit, remove and restore with before and after, written in the same batch. Never deleted. |
| `money_bill` | Bills. Removing archives. |
| `money_bill_payment` | What was paid for a bill in a cycle; unticking soft-deletes. |
| `money_target` | Targets and expected income, from the cycle they were set in. |
| `money_bank_check` | Every balance typed in. |
| `money_setting` | The cycle start day. |
| `money_cycle_start` | A first day set by hand for one cycle (migration `9022_planner_money_cycle_start.sql`). |

All are in the D1 backup, and all but `money_setting` and `money_cycle_start` are in the personal export (Settings > Export) and the weekly backup. Every read and write is scoped to the signed-in user.

## API (`/api/app/money`)

Cookie session or `memos_pat_` token, like the other app routes. Schemas: `packages/contracts/src/fork-money.ts`.

`GET /cycle?day=`, `GET /year?year=`, `POST /entries`, `PATCH /entries/:id`, `DELETE /entries/:id`, `POST /entries/:id/restore`, `PUT /targets/:key`, `POST /bills`, `PATCH /bills/:id`, `PUT /bills/:id/payment` (the current cycle; a past cycle only with `amount_ore`, the amount paid then, which is how history is brought in), `PUT /bank`, `PUT /cycles/:year/:month/start` (body `{ start }`: the first day of the cycle named that month).

`GET /cycle` reads a later cycle for a `day` up to the end of the December cycle (a day past it reads that one). `is_future` marks it: no entries, no `bank`, the current bills unpaid (so `bills_total` is their sum and everything else in `totals` is zero). `next_day` is null only on the last cycle that can be read. `bank.previous_close_ore` is the latest balance dated before the current cycle's start, or null.

Code: `packages/domain/src/money/` (all the rules), `apps/worker/src/routes/money-api.ts`, `apps/web/src/money/`.

## Not built

- An importer in the app. Past spending, income and bills can be brought in through the API above (entries on their real days, past bills with `PUT /bills/:id/payment` and `amount_ore`); the owner's own figures stay out of this repo.
- The weekly review, the diary agent, MCP and search do not read money data.
- A screen to change the usual start day (single cycles can be moved).
- History for target and bill edits (entries have it; unticked and replaced payments are kept).
