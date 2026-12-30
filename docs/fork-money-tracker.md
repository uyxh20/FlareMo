# Money tracker

A fork add-on of Schizo Diary (built December 2026). One page, `/money` ("Money" in the sidebar, under Health), for logging what you spend and receive by hand and seeing how much of the month's targets is left. No bank connection and no AI.

## What it does

- **Pay cycles.** A "month" is a pay cycle that starts on the 30th (or the month's last day when it is shorter) and ends the day before the next start. It is named after the month it ends in: 30 December to 29 January is "Jan". The start day is stored per user. A single cycle's dates can be set by hand: tap the dates under the month ("30 Dec – 29 Jan · 31 days") and pick a start and an end. A new start moves this cycle's first day (the cycle before ends the day before); a new end moves the next cycle's first day. Every cycle keeps at least a day, and a first day stays within 20 days of where the start day puts it. Bill ticks and expected amounts move with the cycle.
- **Month view** (one sheet, rebuilt 30 Dec 2026). The big number is what is left of the Splurge, Groceries, Transport and Other expected amounts together (red, "over", when spent past them), with the days to go. Bills and income never change it. Under it: the log form (amount, description, Add on one line, then the category: Splurge, Groceries, Transport, Other, Income), a bar per day (height = what was spent; tap one to pick the day), the picked day's entries, then the Spent / Expected table. Tap an entry to edit it, tap another day's bar while editing to move it, or remove it (with Undo). Every amount on the page sits in the same Spent column and every expected amount in the same Expected column, including the lines that open under a category and the bills.
- **Expected amounts** (stored as targets) carry forward: a target you set applies to that cycle and later ones. Past cycles keep theirs.
- **Bills.** Tick one when it is paid; the amount paid is kept for that cycle, so a later price change does not rewrite the past. Changing the amount of an already ticked bill corrects this cycle's payment. A bill is removed with × while unticked.
- **Month end.** "Saved so far" is income minus spending minus paid bills. Type the bank balance into "In the bank": from the second check on, it shows "Not logged" (the bank holds less than the log predicts), "Extra" or "Matches" (within 1 kr).
- **Past cycles** are read only on screen, except that entries can still be added, edited, moved and removed. Through the API a past cycle's bill can also be ticked or unticked when the amount paid then is given.
- **Year view.** A bar per cycle against that cycle's total target (categories plus bills), and the same table summed over the year.

Amounts are Danish kroner, stored as whole øre, shown rounded to whole kroner. The input takes `1250`, `1.250,50`, `1,250.50`, `50,5`, with or without `kr`. A single `.` or `,` before exactly three digits groups thousands.

## Rules worth knowing

- "Today" is the Europe/Copenhagen day, as for the health tracker. Nothing can be dated in the future.
- The bank comparison takes the latest check against the latest check of an earlier day. It counts entries dated after the earlier check's day (and those of that day written after it) up to the latest check's day, and bills ticked in between. So a forgotten purchase logged afterwards closes the gap.
- A balance typed in an earlier cycle is not shown in the new one, but is still what the next check is compared with.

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

Code: `packages/domain/src/money/` (all the rules), `apps/worker/src/routes/money-api.ts`, `apps/web/src/money/`.

## Not built

- An importer in the app. Past spending, income and bills can be brought in through the API above (entries on their real days, past bills with `PUT /bills/:id/payment` and `amount_ore`); the owner's own figures stay out of this repo.
- The weekly review, the diary agent, MCP and search do not read money data.
- A screen to change the usual start day (single cycles can be moved).
- History for target and bill edits (entries have it; unticked and replaced payments are kept).
