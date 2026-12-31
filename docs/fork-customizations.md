# Fork customizations

This fork (`uyxh20/FlareMo`) merges upstream (`realchendahuang/FlareMo`) regularly. This file lists what the owner asked for that upstream does not do: what each change is and why, which upstream files carry a hook-in, which files are fork-owned, how to undo each change, and what to watch for on an upstream sync.

One rule runs through every change: **logic goes in fork-owned files under `apps/web/src/fork/`, and an upstream file gets only the smallest wiring that calls into them.** Upstream diffs stay at a few lines per file, and a merge conflict is easy to read.

The planning cockpit is a separate fork add-on with its own document: [planning-cockpit-implementation-plan.md](planning-cockpit-implementation-plan.md). So is the health tracker: [fork-health-tracker.md](fork-health-tracker.md), and the money tracker: [fork-money-tracker.md](fork-money-tracker.md).

## Where things live

Every fork-owned folder or file group, so nothing is a surprise. Generate the raw list with `comm -23 <(git ls-files | sort) <(git ls-tree -r --name-only upstream/main | sort)`.

| Where                                                                                                          | What it is                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/planner/`                                                                                        | The planning cockpit, Goals and weekly review screens: board, task panel, year map, goals editor, review page, their hooks, strings and tests.    |
| `apps/web/src/fork/`                                                                                           | Small fork changes to upstream screens: the slim sidebar, the phone's tab bar and the page frame, search from every page, the `#` tag picker, the product name, the backdate dialog.                        |
| `apps/web/src/health/`                                                                                         | The health tracker screens: week strip, memo labels, Health page.                                                                                 |
| `apps/web/src/money/`, `packages/domain/src/money/`, `packages/contracts/src/fork-money.ts`, `packages/db/src/schema/fork-money.ts`, `apps/worker/src/routes/money-api.ts` | The money tracker: page, rules, shared types, table mirror and API (section 18). |
| `apps/web/src/capture/` | The Notes page's writing box: the Note, Task and Spend switch, the step card, the Today list and the calendar pop-up (section 19). |
| `packages/domain/src/planner/`                                                                                 | Planner logic: plans, board, task history archive, goals, weekly review context and prompts, nightly sync, and the general agent's store, tools and prompts. |
| `skills/weekly-review`, `period-review`, `ask-my-diary`, `goal-check`                                          | The general agent's skills, uploaded by `scripts/fork/general-agent.ts`. |
| `packages/domain/src/health/`                                                                                  | Reads health values out of diary entries and keeps the tracker rows in step.                                                                      |
| `packages/domain/src/fork/`                                                                                    | The registry of which data reaches which feature, the guard tests (frozen migrations, hook-in table, agent ask rules) and the backdating rules.                               |
| `packages/domain/src/memo-backdate.test.ts` | Tests for editing a memo's created date (the rules are in `packages/domain/src/fork/memo-backdate.ts`, called from a hook-in in `memos-write.ts`). |
| `packages/contracts/src/planner*.ts`, `fork-brand.ts`, `fork-health.ts`                                        | Shared types and request schemas for the planner, the product name and the health tracker.                                                        |
| `packages/db/src/schema/planner.ts`, `fork-health.ts`, `packages/db/src/planner-migrations.ts` and their tests | Drizzle mirror of the fork tables (kept out of the schema barrel) and checks that it matches the SQL.                                             |
| `migrations/9xxx_*.sql`                                                                                        | Hand-written, additive fork migrations (planner, goals and review, health). Not in the Drizzle journal; applied hashes are frozen.                |
| `apps/worker/src/fork/`                                                                                        | Product-name helpers for the Worker (page titles, mail copy), the password reset checks, and the general agent's hooks (its key, its Sunday prep and nightly sweep, and its live reply stream). |
| `apps/worker/src/routes/planner-*.ts`, `health-api.ts` and their tests                                         | The fork API routes: planner, goals, review, review model calls, health tracker, and a test that upstream flows still work.                       |
| `scripts/fork/dev-env*.mjs`, `fake-wrangler.mjs`                                                               | The separate dev deployment: clone live data, deploy, safety guard for every wrangler call.                                                       |
| `scripts/fork/prod-deploy.mjs`                                                                                 | The one way to ship to live (status, dry run, deploy, rollback).                                                                                  |
| `scripts/fork/shifted-clock/` | Runs the fork's tests again with the clock moved to a risky date (year end, a new week, the clock change), so a date bug fails before the calendar gets there. Nightly in `checks` (fork paths only; upstream tests and files that call `vi.useRealTimers()` keep today's date); run by hand with `node scripts/fork/shifted-clock/run.mjs [--date <ISO>]`. |
| `scripts/fork/pre-merge.mjs` | The quick checks before merging into `main`: `pnpm format:check` and the typecheck of every package the branch touches (and the packages that import it). |
| `scripts/fork/general-agent.ts`, `agent-eval.ts`                                                               | The general agent's setup (dev or prod) and its eval on dev. |
| `scripts/fork/review-cascade-sim/run.ts`, `packages/domain/src/planner/review-cascade.ts`, `packages/domain/src/planner/review-as-of.ts`                      | The cascade ladder (the review judged against month, quarter and year goals, on when dev or live sets `FLAREMO_REVIEW_CASCADE=ladder`) and the replay that compares it with today's review on dev, with the agent's view cut at the reviewed Sunday (`FLAREMO_REVIEW_AS_OF=review-week`, dev only). |
| `tests/e2e/capture.spec.ts`, `cockpit.spec.ts`, `goals-review.spec.ts`, `fork-ui.spec.ts`                                         | Opt-in browser tests for the fork screens. Written, not run by default.                                                                           |
| `docs/fork-*.md`, `docs/planning-cockpit-*.md`                                                                 | The fork's own docs (this file, data sources, dev environment, health tracker, planner plan, goals and review). |
| `.github/workflows/ci.yml`, `.github/workflows/flaremo-update.yml` | Fork-owned since the v0.26 sync, when upstream deleted its workflows (it now ships templates in `docs/templates/workflows/`). CI runs nightly (skipped when the last 24 hours touched only docs), on pull requests and by hand, with `node --test scripts/fork/*.test.mjs` and `pnpm persistence:check`; the upstream release check runs weekly and its PR text says merging does not deploy. |
| `.claude/settings.json`, `.cursorrules`                                                                        | Agent settings: ask before raw live writes; editor rules.                             |
| `.claude/skills/` | Twelve QA and engineering skills adapted from pstack (MIT): tdd, correct, why, blast-radius, interrogate and others. They start by themselves; `AGENTS.md` "Fork: QA rules and what enforces them" says when each runs, and `.claude/skills/pstack-in-this-repo.md` maps their Cursor wording. |

## What is customized, and why

### 1. Five sidebar entries are hidden

Since section 19 the slim sidebar stands in for `flaremo-explorer.tsx`, so this filter only matters if that sidebar is ever brought back; the "On this day" banner part still applies.

The owner does not use **Team projects** (`/team-projects`), **Projects** (`/projects`), **Articles** (`/articles`), **On this day** (`/review/daily`) or **Wander** (`/review/walk`), so their links are gone from the sidebar. The "On this day · N notes from past years" banner at the top of the timeline is hidden too, by `forkOnThisDayBannerHidden` in `sidebar-nav.tsx` (one `&&` hook-in in `use-workspace-queries.ts`, which also stops the request that fed it). The notification bell can still open the On this day page if a daily-review notification arrives. On phones the sidebar is the drawer, which is the same component, so they are gone there too.

- The routes still work by URL.
- Nothing else moves: the ⌘K search, the notification bell and the Cockpit link are unchanged. (The "N overdue" link above the time horizon now opens the cockpit instead of `/projects`: section 8.)
- `flaremo-explorer.tsx` keeps every `<Link>` block. Its `<nav>` becomes `ForkSidebarNav`, which forwards every prop and every child except an element whose `to` prop is in `forkHiddenSidebarRoutes`. Conditional children (`{cond && <Link/>}`) and other components (the Cockpit link) pass through untouched.

### 2. The "#" tag picker in the memo composer

Before, the picker listed only the top six tags. It hung above the composer's toolbar and grew upward, so in the timeline (the composer sits right under the sticky page header) its top rows were cut off and it covered the text being typed. It had no keyboard support: no highlighted row, arrows did nothing, Enter and Tab did not complete.

Now, in the timeline composer and in the focus canvas alike:

| Behaviour | Detail |
| --- | --- |
| The whole vocabulary | `#` alone lists every tag, most used first and then A to Z. `#text` lists every match: exact, then prefix, then substring, each by usage. The six-row cap is gone: the call site passes `FORK_TAG_PICKER_LIMIT` (500, only a bound for the DOM), and `filterTagSuggestions` keeps its own default of 6 and its upstream tests. |
| Scrolls | About eight rows show (`max-h-72`). The list scrolls inside itself (`overflow-y-auto overscroll-contain`), so scrolling it never scrolls the page. A mouse press anywhere on it, its scrollbar included, never takes focus from the editor. |
| Never clipped | In the timeline the list opens **below** the composer, over the notes, and flips **above** only when there is no room below. Its max height is the room that is really there, measured when it opens and again when the viewport or the composer's size changes. The area is the visual viewport (so a phone keyboard counts), narrowed by the scrolling page body (so the sticky header never counts as room). The focus canvas keeps its list above its own toolbar, with the same scrolling and a height cap. |
| Keyboard | Typing a name highlights the first match at once; **Tab** or **Enter** completes it (`#carl` + Tab gives `#carlsberg `). A bare `#` highlights nothing until **ArrowDown**, so `#` then Enter is a new line, as before. **ArrowUp** and **ArrowDown** move the highlight, wrap around, and scroll the row into view. Hovering a row (real pointer travel) moves the same highlight; click or tap still completes it. **Escape** closes the list until the token changes. |
| What it never takes | A key with Shift, Ctrl, Meta or Alt held (Shift+Enter and Cmd/Ctrl+Enter still send the note), any key during IME composition, and Tab or Enter while no row is highlighted. |
| Focus canvas | Escape with the list open closes only the list. The next Escape closes the canvas as before. |
| Follows the editor's focus | The list shows only while its own editor has focus. Click elsewhere and it goes (before, it stayed over the notes). A draft restored on load that ends in an unfinished tag no longer throws a list up before anyone has focused the editor. It also keeps the timeline composer's list from opening behind the focus canvas, where both editors hold the same draft. |
| Accessible | `role="listbox"` (named "Tags", an existing string) with `role="option"` rows and `aria-selected`. The highlighted row is `bg-accent text-accent-foreground`, the same tint as the sidebar's active link and the dropdown menus. Rows are out of the tab order. |

The `[[` wiki-link list is untouched.

### 3. Product name: "Schizo Diary"

The owner calls the product **Schizo Diary**. Every place a user reads the product name shows it by default. Nothing is written to the database: the default lives in code, so a fresh install and the owner's existing instance both show the new name. An admin-set name (Admin → Branding) still wins wherever it reached before.

What changed:

- **Browser and installed app:** the tab title, `apple-mobile-web-app-title`, the manifest `name` and `short_name`, the offline page title, and the service worker's fallback push title.
- **Web UI:** every translated string that says "FlareMo" shows the live product name. The catalogs keep the upstream word, and `t()` swaps it at render time (`apps/web/src/fork/product-name.ts`), so none of the eight locale files changed. The default branding, the media-player metadata and the email sender placeholder use the same name.
- **Worker:** the default branding (`/api/app/branding` and the health endpoint), the share and article page titles and their unavailable pages, the RSS feed title, the 2FA issuer (Better Auth `appName`), the daily-review and overdue-task push titles, the transactional email copy in all eight locales, and the test email.

Two behaviours to know:

- The UI strings and the push titles read the live name, so an admin-set name shows there. **Emails do not.** Their copy is static and has no database handle, so they always say "Schizo Diary". They said "FlareMo" before this change, so nothing regressed, but an admin-set name does not reach them.
- The static HTML and manifest carry the fork default until the app loads. `BrandingProvider` then sets `document.title` to the admin's name.

Where the name lives: `FORK_PRODUCT_NAME` in `packages/contracts/src/fork-brand.ts`, which both the worker and the web import. `DEFAULT_FLAREMO_PRODUCT_NAME` in `packages/domain/src/branding.ts` keeps its upstream identifier, but its value is now the fork constant, so that upstream file changes by one line.

**To change the name again**, edit the constant and the static copy:

1. `FORK_PRODUCT_NAME` in `packages/contracts/src/fork-brand.ts`. This changes every code default at once.
2. The static copy that cannot import it: `apps/web/index.html` (`<title>` and `apple-mobile-web-app-title`), `apps/web/public/site.webmanifest` (`name` and `short_name`), `apps/web/public/offline.html` (`<title>`), and the fallback title in `apps/web/public/sw.js`.
3. The expectations that assert the default: `apps/worker/src/api/branding.test.ts`, `apps/worker/src/scheduled.test.ts`, and in e2e `tests/e2e/branding.spec.ts` and the "Save to …" button regexes in the two capture specs.
4. Run `pnpm exec vitest run apps/web/src/fork apps/worker/src/fork apps/worker/src/api/branding.test.ts apps/worker/src/scheduled.test.ts --config vitest.config.ts`.

**Deliberately left as "flaremo"**, because they are identifiers, protocol text or upstream references:

- **Identifiers:** `FLAREMO_*` environment variables, the `flaremo` Worker, D1 and R2 names, cookie names, the `memos_pat_` token prefix, storage keys (`flaremo.locale`, `flaremo-audio-position:`, the `flaremo-branding` channel), API paths, the `flaremo-app-shell` marker, the `/brand/flaremo-*` asset paths, the `window.FlareMo` plugin global, and code names such as `FlareMoDb`, `FlareMoLogo`, `DEFAULT_FLAREMO_PRODUCT_NAME` and `FlareMoApp`.
- **MCP and feed metadata:** the MCP server `name` in `routes/mcp/legacy-jsonrpc.ts` and the feed `generator` meta. Both are technical identifiers, not product chrome.
- **Upstream references:** the GitHub release and update links (`realchendahuang/FlareMo`), `DEFAULT_RELEASE_REPOSITORY`, and the official plugin directory (its URL is `https://flaremo.app/…`, and its label "FlareMo 官方目录" names that upstream directory). Renaming any of these would point the update check or the plugin source at the wrong place.
- **Speech recognition:** `normalizeTranscript` in `asr/bridge.ts` maps spoken spellings of "FlareMo" to "FlareMo" in transcripts. Changing its output would rewrite what users dictated.
- **Avatar seed:** the `"FlareMo"` seed in `components/ui/avatar.tsx` sets the artwork for nameless users. It is never displayed, and changing it would change every such avatar.
- **Example project name:** the one excluded key, `memory.composerCustomProjectPrompt`, went with the Memory page in the v0.32.1 sync; `PRODUCT_NAME_EXCLUDED_KEYS` is empty and stays for the next such key.
- **Protocol and API error text:** messages such as "…not configured on FlareMo", "Please use the FlareMo web app to sign up." and "This browser request must use FlareMo's origin." (a web test matches the last one), plus the MCP tool descriptions. They are read by API and MCP clients, not by the app's chrome. This is a follow-up candidate if the owner wants them renamed.
- **Other apps:** the Telegram bot (`apps/telegram-bot`) returns its own "FlareMo" error text. It is a separate Worker and out of this change.
- **Owner's user name:** the `FLAREMO_SINGLE_USER_NAME` example ("FlareMo Owner") in `worker-configuration.d.ts` is a user name, not the product name.

### 4. Health tracker

The owner logs training, breath work and nights out in the diary. The tracker reads those notes into small structured rows and shows a week strip above the timeline, label chips under memo cards, and a `/health` page. Full description, rules and undo steps: [fork-health-tracker.md](fork-health-tracker.md).

- It never changes a note. Rows can be rebuilt any time with **Re-read diary**.
- A memo save never fails because of it: the sync call swallows every error.
- New tables come from the hand-written `migrations/9010_planner_health.sql` (additive, no foreign keys to upstream tables). They are listed in `RESTORE_TABLES`.
- The API is at `/api/app/health-tracker`, because `/api/app/health` is upstream's.
- One module reads the diary into rows (the health projection, `packages/domain/src/health/sync.ts`). Long reads keep a bookmark in `health_sync_state` (`migrations/9012_planner_health_bookmark.sql`, three nullable columns), so a read that is cut off carries on instead of being lost. No upstream file changed for this.
- The screens show this week's counts (Monday to Sunday), not targets: the default targets were never changed (Q05). The targets are still in the API because the weekly review prompt reads them; that changes when the review hold lifts.

### 5. Edit a memo's created date and time

The owner can backdate a note (retrofit entries) from the memo's ⋯ menu: **Edit date and time** opens a small dialog with a date-time picker. No migration: `memos.created_at` already exists.

- API: `PATCH` memo accepts an optional `created_at` (ISO instant). A future time (beyond 5 minutes of clock skew) is refused; the same instant is a no-op. Only the author can do it.
- The very first time is kept in the memo payload as `original_created_at` and is never overwritten by later moves.
- Follows automatically: timeline order, calendar, hourly counts (adjusted in the same save), weekly review week, search and export. The health tracker re-reads the memo on save, so its rows move to the new day (unless the owner edited or dismissed the row).
- The first time also survives a later full-payload update (a revision restore, an `/api/v1` client): when the new payload leaves `original_created_at` out, it is carried over.
- `created_at` is in the shared `updateMemoSchema`, so the Memos-compatible `PATCH /api/v1/memos/:id` and the published OpenAPI accept it too, with the same rules. Any client holding a `memos_pat_` token can therefore backdate.
- Not covered: the MCP update tool does not take `created_at`.
- Files: `apps/web/src/fork/memo-date-dialog.tsx`, `apps/web/src/fork/memo-date.ts`, `packages/domain/src/fork/memo-backdate.ts`, `packages/domain/src/memo-backdate.test.ts`. Undo: remove the menu item and dialog lines in `memo-card-menu.tsx`, the `created_at` field in `updateMemoSchema`, and the `forkApplyBackdate` lines in `updateMemo`.

### Drop files anywhere they upload

Asked 12 Nov 2026: every place that takes a file takes it by drag and drop, with a clear highlight while a file is over it.

- Where: the note composer (any file, not just images dropped in the text) and its full-screen canvas, Ask my diary, a task's files, and the review's answer box. The three planner areas already took drops; they now share the same highlight.
- `useForkFileDrop` (`apps/web/src/fork/file-drop.tsx`) lights the area only for drags that carry files, counts enters and leaves so it does not flicker over children, and leaves alone a drop something inside already took (the note editor still puts a dropped image where it lands). `ForkDropOverlay` is the dashed brand border with one line saying what a drop does.
- Not covered: the admin and account uploads (avatar, branding, plugin package, data import) keep their pickers.
- Undo: remove the `forkDrop` lines in `memo-composer.tsx` and `composer-focus-canvas.tsx` (in `memo-composer.tsx`, `addFiles` can go back inline into `onAddFiles`).

### 6. Cockpit tasks over MCP

A personal access token (`memos_pat_…`) could always read and change cockpit tasks through the web API (`/api/app/planner`), but the app's MCP server (`/mcp`) only had upstream's memo, shortcut and attachment tools, so an agent connected over MCP could not see the board. Six fork tools now sit on the same server: `task_read_board`, `task_get_task`, `task_get_history`, `task_create_task`, `task_update_task` and `task_add_comment`.

- They call the same domain functions as `planner-api.ts`, with the same request schemas, the same `today` bound (optional here: it defaults to the UTC date), the same `planner` rate limit on writes, and the same `pat:` actor label, so every change lands in the permanent history archive like a REST call.
- Nothing deletes: `dropped: true` drops a task (soft, reversible); comments can be added but not edited or removed. Goals, scores and reviews are still not on MCP.
- The general agent's key is still refused on `/mcp` (`context.ts`), so it gains nothing.
- Files: `apps/worker/src/fork/task-mcp-tools.ts`, `apps/worker/src/fork/task-mcp-tools.test.ts`. Undo: delete them and the two hook-ins in `apps/worker/src/routes/mcp/index.ts`, and the six names in `mcp-streamable.test.ts`.

### 7. Link summaries

The owner drops a link (a blog post, an article, a YouTube video, a PDF) into an entry or into Ask my diary, and the general agent reads it and proposes a summary entry, which the owner annotates with comments in their own words. See [fork-link-summaries.md](fork-link-summaries.md).

- Upstream hook-ins: the ⋯ menu item in `memo-card-menu.tsx`, the composer button in `composer-toolbar.tsx`, and the exported address check in `memos-link-metadata.ts`. `packages/domain/src/fork/link-summary-wiring.test.ts` fails if a merge drops one.
- Undo: delete the files listed under "Fork-owned files", the four hook-ins, `read_link` and `link` in `packages/contracts/src/planner-agent.ts`, and the `plannerLinkSummarySource` lines in `agent-apply.ts`, `agent-tools.ts`, `agent-store.ts`, `review-context.ts` and `period-review-context.ts`. Saved summaries stay as ordinary entries.

### 8. Overdue reminder opens the cockpit

The two task reminders above the time horizon in the sidebar ("N item(s) still open today" and the red "N overdue") came from upstream's `MiniCalendarReminders`. That one read the plain task list, which stops at the first 100 tasks; counted only tasks due within this month's calendar grid, so anything overdue from an earlier month was missed; and linked to `/projects`, which the fork hides.

- `PlannerOverdueReminders` (`apps/web/src/planner/overdue-reminders.tsx`) takes its place. It looks the same, says "N overdue" (any month, not "this month"), and both lines open `/cockpit`.
- The counts come from `GET /api/app/planner/overdue?today=` (`plannerReadOverdue` in `packages/domain/src/planner/overdue.ts`): one SQL count of live tasks that are not done and not dropped, due before today or on today. That is what the cockpit's red due chip means (`plannerIsOverdue`). It only reads: unlike `/board` it never syncs the history archive, so a sidebar that loads on every page never writes to D1. No new table or column.
- It is a cockpit query (`plannerQueryKeys.overdue`), so a change on the board refreshes it; otherwise it refreshes every minute when the tab comes back.
- Upstream hook-in: `flaremo-explorer.tsx` imports `PlannerOverdueReminders` instead of `MiniCalendarReminders` and renders it in the same place (two lines). Upstream's component file is untouched. `planner-wiring.test.ts` fails if a merge brings the old component back.
- Since section 19 the reminder sits in the Notes page's calendar pop-up (`capture/calendar-pop.tsx`).
- Undo: put the two upstream lines back in `flaremo-explorer.tsx`, then delete `overdue-reminders.tsx`, `overdue.ts`, their tests, the `/overdue` route and its two contract schemas.

### 9. Search catch-up

Entries that reach the database without going through a normal save (bulk imports, mainly) never got into semantic search: the importer queues no embedding work and nothing swept the `not_indexed` rows. On 10 Nov 2026 that was 486 of the 506 imported entries on live. Keyword search always found them.

- A timer every 10 minutes (`"*/10 * * * *"`) runs `runSearchCatchup`: it picks up to 4 entries still marked `not_indexed` that have no open outbox task, and indexes them with the outbox's own per-entry processor, so the result is the same as a normal save.
- Sized for the Workers Free plan's 50 D1 queries per invocation: a run of 4 entries makes 17 queries (`search-catchup.test.ts` holds it to 30). It never writes to the outbox, so a backlog cannot crowd out new saves, and it needs no migration: the `not_indexed` mark is the to-do list.
- An entry that fails is marked `error` and skipped from then on; editing it, or the admin "rebuild embeddings" action, retries it. With indexing off (dev's default) it does nothing.
- 486 entries at 4 per run clear in about 20 hours. Once caught up, a run is one or two small reads.
- Files: `packages/domain/src/fork/search-catchup.ts`, `search-catchup.test.ts`, `apps/worker/src/fork/search-catchup.ts`. Hook-ins: two lines in `scheduled` in `apps/worker/src/index.ts`, and the cron in `wrangler.jsonc.example` (dev keeps it). Undo: delete the three files, the hook-in lines and the cron, and turn the import test in `search-reach.test.ts` back into `it.fails`.

### 10. Fork data in the personal export, and a weekly backup

Upstream's export (Settings > Export) only knew upstream tables, so goals, week records, reviews, task history and comments, the agent's chats, proposals and actions, the flywheel numbers and the health entries were only in the D1 backup, which Time Travel keeps for 7 days on the free plan.

- Both export paths now carry a `fork` section: the inline bundle (`exportData`) as a `fork` key, the chunked export task (`streamExportData`) as one `fork` NDJSON chunk. It holds every row of the owner's 20 fork tables, as stored, plus a row count per table (`packages/domain/src/fork/export.ts`). The table list must match the registry (`userExport: yes` for a fork table in `packages/domain/src/fork/data-sources.ts`); `export.test.ts` fails when they differ.
- Import ignores the `fork` key (`importBundleSchema` is a plain `z.object`), so a new export still imports into upstream or an older fork; the bundle `version` is unchanged. Restoring the fork tables is a D1 backup job, not an import.
- Task files (`planner_task_attachment`) go out as details only; the files stay in R2.
- Weekly backup (`apps/worker/src/fork/weekly-backup.ts`): the Sunday cron fires at 10:00 and 11:00 UTC. The agent's prep takes the one that is noon in Copenhagen; the backup takes the other, in its own `try`, and saves the same export to R2 as `backups/weekly/<Copenhagen date>.json`. A copy already there makes a repeat firing a no-op. Nothing deletes these copies (the export-task cleanup only removes `exports/<task id>/`). It costs about 35 D1 queries, under the free plan's 50 per invocation.
- Undo: drop the two `// fork:` lines in `export-data.ts` and `data-tasks.ts`, the backup block in `fork/agent-schedule.ts`, and set the registry rows back to `gap`.

### 11. Two fixes found on dev (10 Nov 2026)

- Export on the free plan's D1: upstream looked up entry relations 500 ids at a time, but D1 allows 100 bound values in one query, so both the inline export and the chunked export failed once the diary passed 100 entries. They now use 90 (`RELATION_ID_CHUNK` in `export-data.ts`, also used by `data-tasks.ts`).
- Semantic search: the Vectorize query passed `returnMetadata: false`; the runtime now answers `VECTOR_QUERY_ERROR 40026` to a boolean, so every semantic search returned a server error. It now passes `"none"` (`apps/worker/src/embedding.ts`, one line).
- Undo: put the old values back (500, `false`). Neither works on D1 / current Vectorize.

### 12. Task notes and comments reach search and the review (11 Nov 2026)

So task-specific updates can live in a task's comments instead of diary entries.

- Search: the "Tasks" box above keyword search results now asks the server (`GET /api/app/planner/search?q=`, `packages/domain/src/planner/task-search.ts`), which matches live tasks on title, notes or any live comment, shows the words around the match (and the comment's date), and opens the task's panel in the cockpit (`apps/web/src/planner/task-search-results.tsx`). Upstream's box matched title and notes in the browser and linked to the hidden Projects page. The ⌘K list opens a task in the cockpit too. Keyword only: tasks are not in semantic search.
- Memory: task comments also fed the nightly memory dreaming until the upstream v0.32.1 sync, which removed the memory layer (see "Last sync").
- Weekly review: each task's notes and comments share 1,500 characters (was 600), notes take at most 600 of them, and the comments written in the reviewed week go in first, then older ones newest first; they are still shown oldest first, with "(N older comments left out)" when some did not fit (`plannerReadTaskDetails` in `review-context.ts`). Before, comments went in oldest first, so a long-running task lost exactly its newest updates.
- Undo: put `<TaskSearchResults tasks={matchingTasks} />` back in `App.tsx` and drop the route; set `TASK_DETAIL_CHARS` back to 600 and the old loop in `plannerReadTaskDetails`.

### 13. Morning page

Layout B of the morning card, chosen by Anon on 11 Nov 2026 (mockup and tuning: `/mnt/project-files/morning-card/`, `build-spec.md` and `sim/preferences.md`).

- The first time the diary opens on a day, it goes to `/morning`: the date, one idea line, "Due today" (open cockpit tasks due today or overdue, three at a time with up and down arrows when there are more, overdue ones tagged "Nd late") and the week's goals by name with their objective's dot (the five-step meter was removed on 11 Nov at Anon's request). "Start the day" dismisses it for the rest of the day and lands on the diary. The sunrise button in the diary's header replays it.
- The gate (`apps/web/src/planner/morning-entry.tsx`) asks `GET /api/app/planner/morning` once per browser session, and not at all once this browser saw the day dismissed (`localStorage`). Leaving the page without pressing "Start the day" does not loop: it goes back only on the next session.
- The panels read the cockpit's own board (same query, so the cache is shared). A tick moves the task to Done through `PATCH /tasks/:id`, the cockpit's own route, so the history archive records it; unticking puts it back in the column it came from.
- The line: Claude Opus 5.5 (`claude-opus-5-5`) at medium effort through the Worker secret `ANTHROPIC_API_KEY`, the round 2 prompt word for word (`plannerMorningSystemPrompt` in `packages/domain/src/planner/morning.ts`), without round 3's reader list. The direction alternates by day: off-plan on an even day of the year, "your call" on an odd one (`plannerMorningDirectionFor`). Context: this week's goals with done/total, up to five tasks due or overdue (last 7 days), the health week counts, entries of the last 21 days (older ones cut to 300 characters, the last 3 days up to 1500) and the last 7 lines as "do not repeat". Written on the first open of the day and saved, so a reload shows the same one; "Another" writes a new one. About $0.02 a line. No key, a refusal, an empty answer or a failed call: no line, and the slot is hidden.
- Data (`migrations/9019_planner_morning.sql`): `planner_morning_line` keeps every line with its direction, model, tokens, `shown`, `chosen` (still on screen at "Start the day") and `replaced_by` (the "Another" that replaced it): flywheel data, never deleted. `planner_morning_day` holds the day's `dismissed_at`. Both are in the registry, the backup and (the lines) the personal export.
- Undo: remove the `PlannerMorningEntry` line and import in `workspace-header.tsx` (the page is then never opened), then the route, the API mount and the files listed under "Fork-owned files". The tables are additive; leave them.

### 14. Talk: the weekly review by voice

Built 11 Nov 2026 (see `docs/fork-review-voice.md`). A Talk button beside Send in Look back turns the answer box into a voice bar: the coach's newest message is read out, the microphone listens, and what was heard is sent as a typed answer. Listening and speaking run on Workers AI (Deepgram nova-3 and aura-2 by default, Whisper and MeloTTS with `FLAREMO_REVIEW_VOICE=basic`, hidden with `off`). Nothing is stored, no migration. **Off by default since 12 Nov 2026** (Anon prefers reading the review): `FLAREMO_REVIEW_VOICE` must be `natural` or `basic` for the Talk button to show. Remove: revert the commits.

### 15. Task notes and comments as Markdown (12 Nov 2026)

Variant 1 ("Read, then Edit") of the five mocks in `/mnt/project-files/task-markdown/`, chosen by Anon on 12 Nov 2026.

- A task's notes open drawn as Markdown (`apps/web/src/planner/task-markdown.tsx`, used by `task-panel-notes.tsx`): to-dos (`- [ ]`, `- [x]`, nested by two spaces), bullets, numbered items, `#` headings, quotes, rules, bold, italics, code and links. Two rules fit how plans are written here: a numbered line straight above a list ("1. Inbox pilot") is a section heading, and the first line of a note with three or more lines is its title. A short "Label:" at the start of a line is bold.
- A to-do can be ticked while reading: the one line is rewritten (`[ ]` to `[x]`) and saved at once through the same autosave, so the task's history gets an "Edited" line as for any notes edit. A click on the text (or Edit) opens the plain box with a toolbar (To-do, Heading, List, Bold); Done, Esc or clicking away goes back. Empty notes show the box straight away.
- Comments are drawn the same way (no title rule); ticking a box in a comment saves the comment (it shows "edited"). The new comment box has Write and Preview tabs once something is typed.
- Nothing is stored differently: notes and comments stay the plain text typed, so search, the weekly review, MCP and the export read them as before. Drawing builds React elements, never HTML.
- Undo: in `task-panel-notes.tsx` drop the drawn view, the Edit/Done buttons and the toolbar and always show the `Textarea`; in `task-panel-comments.tsx` put back the `<p className="… whitespace-pre-wrap">{comment.body}</p>` and the plain composer; delete `task-markdown.tsx` and its test.

### 16. #gym became #fitness (13 Nov 2026)

Live since version #58. On live 27 of 28 entries were renamed; one (#gym plus sauna, 13 Nov) was held back by the health check pending the owner's call. The wellness rule applies only to notes under 300 characters.

Anon renamed the diary tag `#gym` to `#fitness` (sauna and other wellness go under it too), with every past entry rewritten.

- **Health reader** (`packages/domain/src/health/parse.ts`): `#fitness` reads exactly like `#gym` did (bare tag = a gym session; splits, bench and so on beside it). `#gym` still works. One new rule: a `#fitness` note about only sauna, steam room, hammam, banya, cold plunge, ice bath, massage or spa, with no training word and no `#gym`, is not a training session. Stretching still counts, as it did under `#gym`. The plain word "fitness" and tags such as `#fitnessfirst` or `#gymnastics` count for nothing.
- **The rename** (`packages/domain/src/fork/tag-rename.ts`, route `POST /api/app/health-tracker/tag-rename`, cookie or PAT): a dry run by default, which lists each memo it would change (id, length before and after, tags rewritten) and changes nothing. Before writing it checks every memo: the new text rewritten back must be the old text, the length must grow by exactly the tag difference, and the health reader must read the same rows. Any failure stops it before the first write. It keeps `updated_at`, renames the existing tag rows (keeping their `created_at`), rewrites memos whose text holds the tag but whose tag rows miss it (some imports and weekly review notes), saves a revision of each old text, and queues a search re-index. `#gym` inside code, URLs and longer tags is never touched. Not touched on purpose: old revisions and past review conversations (`planner_review.state`), which are history.
- **Undo**: call the same route with `from: "fitness"`, `to: "gym"`, `dry_run: false` and `memo_ids` set to the ids the run returned (kept in the project files beside the run report). The revisions hold every old text.
- Also: `#fitness` added to the Training tracker's shown words and the Health page's empty-state example, and to the Ask window's health line finder (`ask-starters.ts`).
- **Fitness labels, option A** (13 Nov 2026, chosen from `fitness-labels-mock.html`): a new built-in health kind `wellness` (sauna, steam room, cold plunge, ice bath, massage, spa; no target, never counts as training). Every #fitness label now starts with Fitness: chips read `Fitness · Gym · Back`, `Fitness · CrossFit`, `Fitness · Sauna · 20 min`. The week strip shows a Fitness row with Gym and Wellness under it; the Health page has a Fitness · Wellness tile and a Wellness row in the year grid. All fork-owned files (`packages/contracts/src/fork-health.ts`, `packages/domain/src/health/*`, `apps/web/src/health/*`); no migration (the kind column is plain text). Existing notes get their wellness rows when the diary is re-read.

### 17. Memo editing: files, hidden tags, failed uploads (14 Nov 2026)

Live since version #61 (14 Nov 2026). Three editor bugs Anon hit on live, plus the edit-mode file button they asked for.

- **Hidden tags were wiped by Save.** Most notes (510 of 617 on 14 Nov: the vault import, reviews, agent drafts) keep tags in `payload.tags` that the text does not spell out. The card shows them in its footer, but Edit only edited the text and the server re-reads tags from the text on every edit, so one Save deleted them. Edit now starts from `forkEditDraftContent`: the text plus those tags as a last line (`#carlsberg #vipex`). Under the box a chip row lists the draft's tags: click a chip to rename it, × removes it, "+ Tag" adds one. Every chip action edits the draft text, so the editor and the chips never disagree. One live note (`a818360b`, #linkedin #vipex, wiped by an edit on 5 Oct) was restored on 14 Nov through the app API (report in the project files, `memo-editing/prod-tag-restore/`); the other tag differences against old revisions were deliberate renames.
- **Files in Edit.** "Add file" in the edit footer (or a drop on the box) lists new files as dashed chips; the note's existing files show as chips with × (marks them for removal, ↺ keeps them). Nothing is sent until Save: removals first (one bind call that keeps every other file, inline images included), then the uploads. Cancel changes nothing. A failed upload keeps the editor open with the files that did not go, and Save tries again.
- **A file that failed while creating a note.** Upstream sends the note, then its files. Any browser error during a file upload (a dropped connection, Chrome refusing a file that changed after it was picked) sent the whole capture to the offline queue: the composer said "You are offline" and cleared, and a later replay bound the file to the note, even after the note was trashed (seen on live on 14 Nov). Now each upload is retried twice (`forkWithUploadRetry`, not for 4xx refusals), a lasting failure raises `ForkAttachmentUploadError` carrying the saved note, and the composer clears with "Note saved, but X didn't upload." and a Retry that uploads to that note. A queued capture replayed onto a trashed note adds no files.
- **An inline image whose upload chip vanished** (`rich-editor-upload.ts`) was dropped although uploaded; it now lands at the end of the text, as the comment above it always said.
- Files: `apps/web/src/fork/memo-edit.tsx`, `memo-upload-retry.ts`, their tests and `memo-edit-wiring.test.ts`. Undo: remove the marked `fork: memo editing` lines in `memo-card.tsx`, `memo-card-editor.tsx`, `workspace-composer.tsx` and `memo-submission.ts` (restoring the plain upload loop), and put `if (pos === null) continue;` back in `rich-editor-upload.ts`.

### 18. Money tracker (December 2026)

A Money page to log spending and income by hand against monthly targets, with bills and a bank check. Rules, data and API: [fork-money-tracker.md](fork-money-tracker.md). Migration `9021_planner_money.sql` (seven new tables, additive). Its tables are in the registry, the backup and the personal export.

- Upstream hook-ins (each marked `fork: money tracker`): the route in `router-tree.tsx`, `/money` in `spa-routes.ts` and in `sw.js`, the lazy mount of `/api/app/money` in `apps/worker/src/index.ts`. The sidebar link hangs off the fork's own `planner/nav-link.tsx`, and the contracts re-export off `planner.ts`. `apps/web/src/money/money-wiring.test.ts` fails if one is dropped.
- Undo: remove those lines and the files in "Where things live", then drop the money rows from `data-sources.ts`, `export.ts`, `probes.ts` and `scripts/persistence-manifest.mjs`. Once the migration has run on a real database, leave it and its tables in place.

### 19. One writing box and a slim sidebar

The Notes page has one box to write in, and the sidebar is a short list. Nothing was deleted from upstream: the old sidebar (`flaremo-explorer.tsx`) and the phone drawer are only no longer rendered. No migration.

**The box** (`apps/web/src/capture/`). A switch in the page header, Note, Task or Spend, sets what the box adds. Note is upstream's composer, kept mounted while another mode shows, so drafts and the offline queue are untouched. Task and Spend are one line in the same shell. Enter or the button opens the step card in the same tick, with the create request running behind it (`entry.ts`), and the card asks the rest, one question at a time:

- Task: created in To Do through the planner's own API (its history records it), then Goal, Notes, Due date, Priority. Each answer is an ordinary `PATCH`.
- Spend: logged at Add under Other for today, then Description and Category update that same entry. So closing the card early never loses the amount and nothing is logged twice.
- Made for adding many in a row: type, Enter, Escape, type. The card's code is fetched when the page opens, and the focus is back in the box in the same tick the card starts to close (on a phone too), so no key is lost. If the create fails, the card closes and the text returns to the box; if the box is in use by then, a toast that stays keeps the text and offers Retry.
- Answers wait for the new id, then are sent one after another (`saver.ts`), and at once if the page is closing; one that fails is sent again with the next, and if the last ones fail a toast offers Retry.
- Keys: Up and Down, Enter to choose (or skip when nothing is highlighted), Shift+Enter for a new line, Shift+Tab to go back, Escape to close. On a phone the card is a sheet at the foot of the screen, above the keyboard.

**Today**, under the box, lists the open tasks due today, from the board's own cached query. The tick moves a task to Done like the Tasks page does.

**The sidebar** (`fork/slim-sidebar.tsx`) is the user menu, a search field and six links: Notes, Tasks, Goals, Review, Health, Money. "Cockpit" is called "Tasks" wherever it is read; the address stays `/cockpit`, and so do the names in the code. On a phone the same six links are a tab bar (`fork/phone-tabs.tsx`) and the user menu is the avatar at the end of every page's header. Where the rest went:

| Was in the sidebar | Now |
| --- | --- |
| Stats, calendar, overdue and due-today reminders | The calendar button in the Notes header |
| Tags, Untagged | The search: type `#` (Tab completes, Enter filters) |
| Rename or delete a tag | The "…" beside the tag's chip above the notes |
| Archive, Trash | The user menu |

**The frame** (`fork/frame.ts`): every page starts at the same left edge, about 54px after the sidebar, and a wide page grows to the right. This replaced the review page's own centering (`centerFrame`).

**Search** opens from every page (`fork/search-host.tsx`); the Notes page keeps its own.

`apps/web/src/capture/capture-wiring.test.ts` fails when a merge drops a hook-in. In the code every one is marked `fork`.

Undo: see "Undoing a change".

## Upstream files with a hook-in

These are all the upstream files this fork changes, compared with the upstream commit `main` last merged (named on the first line of `packages/domain/src/fork/upstream-manifest.txt`). `packages/domain/src/fork/upstream-hookins.test.ts` fails when a changed upstream file has no row here, or a row names a file that is back to upstream, so the list cannot drift. Line counts: `git diff --numstat <that commit> -- <file>`.

**App code.** Each hook-in below has a wiring test that fails when a merge drops it: `sidebar-nav-wiring`, `tag-picker-wiring`, `product-name-wiring`, `memo-date-wiring`, `file-drop-wiring` and `memo-edit-wiring` in `apps/web/src/fork/`, `health-wiring` in `apps/web/src/health/`, `money-wiring` in `apps/web/src/money/`, `capture-wiring` in `apps/web/src/capture/`, `planner-wiring` in `apps/web/src/planner/`, and `packages/domain/src/fork/guards.test.ts` for the nightly planner sync and the `/api/app/planner` mount.

| File | Hook-in |
| --- | --- |
| `apps/worker/src/kernel-boundary.test.ts` | Test only: the import scanner ignores string text that only looks like an import. Undo: revert the line filter in `extractImportSpecifiers`. |
| `apps/web/src/components/flaremo-explorer.tsx` | Sidebar: one import, `<nav` becomes `<ForkSidebarNav`, `</nav>` becomes `</ForkSidebarNav>`. Planner: one import and `<PlannerNavLink onNavigate={onNavigate} />` after the Projects link. Overdue reminder (section 8): the `MiniCalendarReminders` import and element are swapped for `PlannerOverdueReminders`, in the same place. |
| `apps/web/src/hooks/use-workspace-queries.ts` | One import and `!forkOnThisDayBannerHidden &&` in the "On this day" banner condition. |
| `apps/web/src/hooks/use-composer-suggestions.ts` | Tag list: one import, and `filterTagSuggestions(tags, activeTagToken.text, FORK_TAG_PICKER_LIMIT)` so the list holds every matching tag and scrolls (`apps/web/src/fork/tag-picker.ts`). Since the v0.26 sync upstream has its own keyboard picker, so the fork's picker hooks are gone. Undo: drop the third argument. |
| `apps/web/src/components/memo-composer.tsx` | Link summaries: passes `forkDraftContent={draft.content}` to the toolbar. File drop: `onAddFiles` moved into a named `addFiles`, then `useForkFileDrop(addFiles, !isPending)`, its props on the `<form>`, and `<ForkDropOverlay>` as the form's first child. |
| `apps/web/src/components/composer/composer-focus-canvas.tsx` | File drop: one import, `useForkFileDrop` adding the files to the draft, its props on the `<form>`, and a `<ForkDropOverlay>` inset over the canvas. |
| `apps/web/src/i18n.tsx` | `I18nProvider` reads `useBranding()` and runs `brandTemplate` on each template in `t()` before interpolation. |
| `apps/web/src/branding.tsx` | `DEFAULT_BRANDING.product` is the fork constant. |
| `apps/web/src/components/reading/reading-audio-provider.tsx` | The media-session artist and album read the live product. |
| `apps/web/src/pages/account/integrations-card.tsx` | The email sender placeholder falls back to the fork constant. |
| `apps/web/index.html`, `apps/web/public/site.webmanifest`, `apps/web/public/offline.html` | Static text: the title, the Apple web-app title, the manifest name and short name, the offline title. Section 19: `viewport-fit=cover` in `index.html`, so the phone's tab bar can fill the strip under it. |
| `apps/web/public/sw.js` | The push fallback title; `cockpit`, `goals`, `weekly-review`, `period-review`, `health`, `money` and `morning` in `privateRoutes` (`review` was already there for the upstream daily review). |
| `apps/web/src/router-tree.tsx` | Three imports; `...plannerRoutes` (from `apps/web/src/planner/routes.tsx`), `healthRoute` and `moneyRoute` in the workspace shell's children; `...plannerRootRoutes` (the morning page, a full page outside the shell) beside the login route. |
| `apps/web/src/App.tsx` | One import and `<HealthWeekStrip visible={view === "all" && !hasFilters} />` (with a comment line) after the composer. Ask my diary: the scroll-to-top button moved from `bottom-6` to `bottom-20` so it sits above the bubble (the bubble itself is in `workspace-shell.tsx`). Undo: drop the line and put `bottom-6` back. Task search: two imports, `useNavigate`, `<PlannerTaskSearchResults query={searchQuery} />` in place of upstream's `<TaskSearchResults tasks={matchingTasks} />` (it matches comments too and opens the cockpit), and an `onSelectTask` on `<SpotlightSearch>` that opens the task in the cockpit. Undo: put the upstream line back and drop the rest. Section 19: `<CaptureBox>` around `<WorkspaceComposer>`, `<CaptureToday>` after it, `useForkSearchRequests` and `useForkTagSearch` (passed to `<SpotlightSearch>` as `forkTags`), and the scroll-to-top button's offset adds the tab bar's height. |
| `apps/web/src/components/workspace/workspace-shell.tsx` | Ask my diary: one import and `<PlannerAskBubble />` after the account dialog, so every page of the workspace shell has the chat bubble in its bottom-right corner (`apps/web/src/planner/ask-bubble.tsx`; it draws nothing where the agent is not set up). Section 19: the sidebar's default width and its storage key, the frame's offset and gap from `forkFrame` (`apps/web/src/fork/frame.ts`), room for the phone's tab bar, `<ForkSearchHost>` and `<ForkPhoneTabs />`. Undo: drop those and compute `--frame-offset` from `DEFAULT_CONTENT_MAX_WIDTH` again. |
| `apps/web/src/components/workspace/workspace-header.tsx` | Morning page (section 13): one import and `<PlannerMorningEntry />` before the search pill: the replay button and the once-a-day gate. Section 19: `<CaptureSwitch />` as the header's `lead` on Notes, `<CaptureCalendar />` before the morning button, the search pill gone (it is in the sidebar; the icon stays for phones and a hidden sidebar), so `setQuery` is unused. |
| `apps/web/src/components/workspace/workspace-page-header.tsx` | Section 19: a `lead` that takes the title's place (the title stays for screen readers), `<ForkPhoneUserMenu>` at the end, and no drawer button. Undo: drop both and put `<WorkspaceMobileSidebar>` back. |
| `apps/web/src/components/workspace/workspace-sidebar.tsx` | Section 19: `<ForkSlimSidebar>` in place of `<WorkspaceExplorerPanel>`. Undo: swap it back. |
| `apps/web/src/components/workspace/workspace-filter-chips.tsx` | Section 19: one import, `<ForkQueryChip>` (the words searched for) and `<ForkTagMenu>` (rename and delete beside the active tag). |
| `apps/web/src/components/spotlight-search.tsx` | Section 19: an optional `forkTags` prop: "#" lists tags, Tab completes one, and the placeholder; the highlighted row scrolls into view. Without the prop only the scrolling differs from upstream. |
| `apps/web/src/components/user-menu.tsx` | Section 19: an optional `compact` prop (only the avatar) and `<ForkUserMenuItems />` (Archive, Trash). |
| `apps/web/src/components/composer/send-button.tsx` | Section 19: optional `label` and `testId` props. |
| `apps/web/src/lib/composer-focus.ts` | Section 19: the box goes back to Note before the note composer is focused. |
| `apps/web/src/components/memo-card.tsx` | One import and `<HealthMemoLabels memo={memo} />` under the card body. Memo editing (section 17): one import, `useForkEditFiles`, a `forkSave` that applies file changes before `saveEditing`, `forkEditDraftContent(memo)` and `forkFiles.reset()` in `startEditing`, and three props on `<MemoCardEditor>`. |
| `apps/web/src/components/memo-card/memo-card-editor.tsx` | Memo editing (section 17): one import, two optional props (`forkAttachments`, `forkFiles`), the drop props and overlay on the root, `<ForkEditTagChips>` and `<ForkEditFileChips>` under the editor, `<ForkEditAddFileButton>` first in the footer. |
| `apps/web/src/components/workspace-composer.tsx` | Memo editing (section 17): one import; `createMemoAndSchedule` catches `ForkAttachmentUploadError`, keeps the saved note, shows the Retry toast and skips the success toast. |
| `apps/web/src/lib/memo-submission.ts` | Memo editing (section 17): one import; no files for a trashed note; each upload through `forkWithUploadRetry`, a lasting failure thrown as `ForkAttachmentUploadError`. |
| `apps/web/src/lib/rich-editor-upload.ts` | An uploaded inline image whose chip vanished lands at the end of the text instead of being dropped (section 17). |
| `apps/web/src/components/memo-card/memo-card-menu.tsx` | Backdating: one import, a `forkDateOpen` state, `<ForkMemoDateMenuItem />` after "Edit", and `<ForkMemoDateDialog />` next to the menu (it renders nothing until first opened). Link summaries: one import and `<ForkSummarizeLinkMenuItem memo={memo} />` after the date item (it renders nothing without a link or without the agent). |
| `apps/web/src/components/composer/composer-toolbar.tsx` | Link summaries: one import, an optional `forkDraftContent` prop, and `<ForkComposerSummarizeButton content={forkDraftContent} disabled={isPending} />` last in the toolbar (greyed out until the text holds a link; renders nothing without the agent). |
| `apps/web/src/components/memo-card/memo-card-body.tsx` | An expanded memo had a hidden 1,600px height cap, so a long memo, such as a weekly summary, was cut off even after "Expand". Expanded is now `max-h-none`. CSS cannot animate to `none`, so expanding and collapsing snap instead of sliding. Undo: put `max-h-[1600px]` back. |
| `apps/worker/src/spa-routes.ts` | `"/cockpit"`, `"/goals"`, `"/review"`, `"/weekly-review"`, `"/period-review"`, `"/health"`, `"/money"` and `"/morning"` in the SPA routes (`/weekly-review` and `/period-review` are the review's old addresses, which go to `/review`). |
| `apps/worker/src/index.ts` | `mountLazyRoute` for `/api/app/planner`, `/api/app/health-tracker` and `/api/app/money`. General agent: one import and, at the top of `scheduled`, `if (await forkAgentScheduled(controller, env)) return;` with a comment line, so the Sunday cron runs the agent's prep and the weekly backup and nothing else (`apps/worker/src/fork/agent-schedule.ts`, `weekly-backup.ts`). Search catch-up: one import and, right after it, `if (await forkSearchCatchupScheduled(controller, env)) return;` with a comment line, so the 10-minute cron runs only the catch-up (`apps/worker/src/fork/search-catchup.ts`, section 9). Task file reads: one import; in `queue`, a `forkBodies` list, an `else if (forkIsQueueMessage(body))` branch before the malformed-message warning, and `await forkRunQueue(env, forkBodies);` before the acks (`apps/worker/src/fork/queue.ts`). |
| `apps/worker/src/routes/mcp/index.ts` | Cockpit tasks over MCP: one import; `tools/list` returns `[...streamableTools, ...forkTaskMcpTools]`; `tools/call` sends a name `forkIsTaskMcpTool` claims to `forkCallTaskMcpTool(c, …)` before upstream's switch (`apps/worker/src/fork/task-mcp-tools.ts`; wiring test `task-mcp-tools.test.ts`). |
| `apps/worker/src/context.ts` | General agent: one import and `forkRefuseAgentKey(verification.key);` after a `memos_pat_` token is verified, so the agent's own key opens its MCP server and nothing else (`apps/worker/src/fork/agent-key.ts`). |
| `apps/worker/src/scheduled-tasks.ts` | Product name: imports `resolveProductName`; the two push titles use the live name. Planner: imports `plannerSyncAllUsers` and calls it right before `hardDeleteExpiredProjects` and right after `hardDeleteExpiredTasks`; when the first call reports `paused`, both purge calls are skipped that night, so nothing is purged before it is archived (the loop and error handling live in `packages/domain/src/planner/history-sync-nightly.ts`). Health: imports `healthNightlySweep` and awaits it once in the nightly block. General agent: imports `forkAgentNightly`, which ends idle agent sessions after the health sweep. Task files: imports `forkTaskAttachmentsNightly` and awaits it right after, so removed files leave the bucket a week on (`docs/fork-task-attachments.md`). |
| `apps/worker/src/env.ts` | Types and a comment for the weekly review's model settings (`FLAREMO_REVIEW_*`, `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`) and the general agent's (`FLAREMO_AGENT`, `_ENVIRONMENT`, `_STORE`, `_VAULT`, `_RUN_USD`, `_MONTH_USD`). |
| `apps/worker/src/auth.ts` | Imports the constant; Better Auth `appName` (the 2FA issuer). |
| `apps/worker/src/email-templates.ts` | `emailCopy` returns `brandCopy(COPY[locale])`, and imports it. |
| `apps/worker/src/email.ts` | Imports the constant; the test email's subject and text. |
| `apps/worker/src/routes/share-page.ts` | Imports the constant; the unavailable page's fallback name. |
| `apps/worker/src/routes/article-page.ts` | Imports the constant; the unavailable page, the page title and the feed title fallbacks. The `generator` meta stays. |
| `packages/contracts/src/index.ts` | `export * from "./fork-brand";` and `export * from "./planner";` (`planner.ts` is fork-owned and re-exports `./fork-health` and `./fork-money`). |
| `packages/contracts/src/memos.ts` | `created_at` (optional ISO instant) in `updateMemoSchema`. |
| `packages/domain/src/branding.ts` | Imports `FORK_PRODUCT_NAME`; `DEFAULT_FLAREMO_PRODUCT_NAME` equals it. |
| `packages/domain/src/memos-write.ts` | Health: imports `forkHealthSyncMemo` and awaits it at the end of `createMemo` and of `updateMemo`. Backdating: imports `forkApplyBackdate` from `./fork/memo-backdate`, calls it once after `nextPayload` is built, and uses its result in the edit-rights check, `nextMemo` and the patch (six lines). |
| `apps/worker/src/embedding.ts` | One line in `CloudflareVectorIndex.query`: `returnMetadata: "none"` instead of `false` (section 11). |
| `packages/domain/src/import-export/export-data.ts` | Export: imports `forkExportSection`; the bundle gets `fork: await forkExportSection(db, user)` and its return type adds `{ fork: ForkExportSection }` (section 10). |
| `packages/domain/src/import-export/import-data.ts` | Import summary: `imported_relations` counts relation statements that changed anything, not the sum of their changes, because D1 also counts the row the sync trigger from migration 0049 writes (it reported every link twice and turned the nightly run red from 12 Nov). Undo: put the `reduce` sum back. |
| `packages/domain/src/data-tasks.ts` | Export: imports `forkExportChunk`; `ExportChunk.kind` gains `"fork"` and `streamExportData` emits one `fork` chunk after shares (section 10). |

**Tests, scripts and config.**

| File | Change |
| --- | --- |
| `apps/worker/src/mcp-streamable.test.ts` | The six fork task tools added to the expected `tools/list`. |
| `apps/worker/src/api/branding.test.ts`, `apps/worker/src/scheduled.test.ts` | Expectations for the default name, plus one case that clearing the custom name restores it. |
| `tests/e2e/branding.spec.ts` | Expectations for the new name: the login text. Not run. |
| `tests/e2e/workspace-helpers.ts`, `tests/e2e/workspace-shell.spec.ts`, `tests/e2e/memo-flow.spec.ts` | Expectations for section 19: the search trigger and its placeholder, the frame's measures, the tab bar instead of the drawer. Not run. |
| `playwright.config.ts` | `capture`, `cockpit`, `fork-ui`, `goals-review` and `review-voice` added to the `memo-ui` project's `testMatch` alternation. |
| `scripts/persistence-manifest.mjs` | The planner and health tables in `RESTORE_TABLES`. |
| `scripts/e2e-server.mjs` | `FLAREMO_REVIEW_AI:off` in the test bindings, so the weekly review e2e runs on the page's own drafts instead of waiting on Workers AI. |
| `AGENTS.md` | A "Fork: shipping to live" section at the top; the production-deploy lines and the workflow line point at `scripts/fork/prod-deploy.mjs`; "Fork: QA rules and what enforces them" at the end lists the QA skills and the rule table. |
| `packages/domain/package.json` | `@types/node` as a devDependency: the fork's guard tests in `packages/domain/src/fork/` use `node:` modules. Before the v0.22.1 merge they found the types only through pnpm's hidden hoisting, which the new `cf` package changed. |
| `pnpm-lock.yaml` | Regenerated in the v0.22.1 merge: upstream added the `cf` devDependency without updating the lockfile. Goes back to upstream once upstream ships a matching lockfile. |
| `.dev.vars.example`, `wrangler.jsonc.example`, `scripts/write-wrangler-config.mjs`, `scripts/write-wrangler-config.test.mjs` | Email provider settings for the deleted deploy workflow. Nothing runs them now. `wrangler.jsonc.example` also has the general agent's Sunday cron, `"0 10,11 * * SUN"`, next to the nightly one (the prep runs at whichever is noon in Copenhagen; dev leaves it out), and the search catch-up's `"*/10 * * * *"` (section 9; dev keeps it). It also pins `"placement": { "region": "aws:us-east-1" }` (20 Oct 2026): the Worker runs near D1 (eastern North America) instead of near the visitor, because Anthropic refuses agent calls made from some Cloudflare locations (Hong Kong on 20 Oct, 403 on every call) and each request makes several D1 round trips. Undo: delete the `placement` block; `scripts/fork/dev-env-guard.mjs` allows the key. |

**Docs.** These still describe the deleted deploy-on-push workflow or the old email setup, and are due to go back to upstream's text.

| File | Change |
| --- | --- |
| `docs/deploy.md`, `docs/en/deploy.md`, `docs/github-action-deploy.md`, `docs/en/github-action-deploy.md` | Deploy-on-push and email setup sections. |
| `docs/update.md`, `docs/en/update.md`, `docs/agent-deploy.md` | One or two lines each on the deploy workflow. |

## Fork-owned files

All new, none in conflict with anything upstream ships.

| File                                                                                 | What it holds                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/fork-docs-index.md` | The map of every doc in the repo and outside it, with how current each one is. |
| `apps/web/src/fork/sidebar-nav.tsx`                                                  | `forkHiddenSidebarRoutes` and `ForkSidebarNav`.                                                                                                                                                                                                |
| `apps/web/src/capture/` | Section 19. `box.tsx`, `switch.tsx`, `store.ts` (the mode); `step-card.tsx`, `step-model.ts`, `saver.ts`, `task-card.tsx`, `spend-card.tsx`, `spend-model.ts` (the step card); `today-list.tsx`, `today-model.ts`, `use-board.ts`, `task-window.tsx`, `use-open-task.ts` (Today); `calendar-pop.tsx`, `strings.ts` and the tests. |
| `apps/web/src/fork/slim-sidebar.tsx`, `phone-tabs.tsx`, `phone-tabs.css`, `phone-user-menu.tsx`, `user-menu-items.tsx`, `use-phone.ts`, `frame.ts`, `search-host.tsx`, `tag-search.ts`, `filter-chips.tsx`, `strings.ts` | Section 19: the sidebar, the phone's tab bar and user menu, the frame's measures, search from every page with tags in it, the search and tag chips. |
| `apps/web/src/fork/tag-picker.ts` | `FORK_TAG_PICKER_LIMIT` (500), the tag list's row limit. Since the v0.26 sync upstream ships its own keyboard tag picker, so this is all that is left of the fork's. |
| `apps/web/src/fork/*.test.ts(x)`                                                     | Unit tests for all of the above, plus `sidebar-nav-wiring.test.ts` and `tag-picker-wiring.test.ts`, which fail when an upstream sync drops a hook-in. `test-render.tsx` is their small jsdom helper (not imported by the app).                 |
| `tests/e2e/fork-ui.spec.ts`                                                          | Playwright cases for both changes (see below).                                                                                                                                                                                                 |
| `packages/contracts/src/fork-brand.ts`                                               | `FORK_PRODUCT_NAME` (the name) and `UPSTREAM_PRODUCT_NAME` (the word the hook replaces).                                                                                                                                                       |
| `packages/domain/src/fork/tag-rename.ts` | `forkRenameTag`: the checked, reversible tag rename (dry run, text and health checks, keeps `updated_at`). Used once for `#gym` to `#fitness`. Its route is `POST /api/app/health-tracker/tag-rename` in `apps/worker/src/routes/health-api.ts`. |
| `apps/worker/src/fork/product-name.ts`                                               | `resolveProductName` (the live name, falling back to the default), `brandText` and `brandCopy` (for the email copy).                                                                                                                           |
| `apps/worker/src/fork/product-name.test.ts`                                          | Unit tests for the three helpers.                                                                                                                                                                                                              |
| `apps/worker/src/fork/task-mcp-tools.ts`, `task-mcp-tools.test.ts` | The cockpit's task tools on `/mcp` (section 6) and their end-to-end test with a real token. |
| `apps/worker/src/fork/email-reset.test.ts` | Password reset checks: a reset through upstream's forgot-password route revokes browser sessions but not `memos_pat_` tokens, reset mail goes out through Resend, and Better Auth's own `/api/auth/request-password-reset` stays off. |
| `apps/web/src/fork/memo-date-dialog.tsx`, `memo-date.ts`, `memo-date-wiring.test.ts` | The backdating menu item and dialog, the date helpers, and the test that fails when a merge drops a backdating hook-in. |
| `apps/web/src/fork/memo-edit.tsx`, `memo-upload-retry.ts`, their tests, `memo-edit-wiring.test.ts` | Edit mode's tag chips, file chips and Add file; hidden tags joining the edit text; upload retry and the "Note saved, but…" Retry toast (section 17). |
| `apps/web/src/fork/file-drop.tsx`, `file-drop.test.tsx`, `file-drop-wiring.test.ts` | `useForkFileDrop` and `ForkDropOverlay`, the drop highlight used by the note composer and the planner, their tests, and the test that fails when a merge drops a composer hook-in. |
| `apps/web/src/planner/routes.tsx`, `planner-wiring.test.ts` | The cockpit, goals and review routes (`/review`, plus `/weekly-review` and `/period-review`, which go to it), and the test that fails when a merge drops a planner hook-in. |
| `apps/web/src/planner/period-*.ts(x)`, `apps/worker/src/routes/planner-period-review-api.ts`, `packages/domain/src/planner/period-review*.ts`, `packages/contracts/src/planner-period-review.ts`, `migrations/9013_planner_period_review.sql` | The month, quarter and year chapters of the review (see `docs/planning-cockpit-period-review.md`): the chat, its routes, the readers, prompts and receipt check, the period maths, and the two tables. `review-page.tsx` renders them as chapters between Look back and Look forward, chosen by the date (the owner's decision of 17 October 2026: one Review, nothing to choose). The week's Look back shows the same counts and receipt-checked What happened (`review-receipts.tsx`, `packages/domain/src/planner/review-happened.ts`, `reads` on the review response). |
| `apps/web/src/fork/product-name.ts`                                                  | `brandTemplate`, plus the two key lists: `PRODUCT_NAME_EXCLUDED_KEYS` and `STOCK_BRAND_KEYS`.                                                                                                                                                  |
| `apps/web/src/fork/product-name.test.ts`                                             | Unit tests for `brandTemplate`, and a check across all eight catalogs that the key lists still match.                                                                                                                                          |
| `apps/web/src/fork/product-name-wiring.test.ts`                                      | Fails when an upstream sync drops the `i18n.tsx`, `branding.tsx` or media-session hook-ins.                                                                                                                                                    |
| `scripts/fork/prod-deploy.mjs`, `prod-deploy.test.mjs`                               | One-command ship to live (`deploy`, `rollback`, `status`). See `docs/fork-dev-environment.md`, "Shipping to live". Touches no upstream file.                                                                                         |
| `packages/domain/src/fork/` | The data-source registry and its tests: which data reaches the weekly review, search, MCP, the export and the backup (see `docs/fork-data-sources.md`); `upstream-manifest.txt` and `upstream-hookins.test.ts`, which keep the hook-in table above complete; and `memo-backdate.ts`, the backdating rules `updateMemo` calls (the only file here the app imports). |
| `.claude/settings.json`                                                              | "Ask" rules for every route that can write to live (raw wrangler, `pnpm deploy`, `cf`, the Cloudflare API and MCP write tools, the deploy script's real deploy and rollback). Guarded by `packages/domain/src/fork/guards.test.ts`.       |
| `apps/web/src/health/`                                                               | The tracker's web side: week strip, memo labels, Health page, route, nav link, model, API client, strings, CSS and tests. `health-wiring.test.ts` fails when an upstream sync drops a hook-in.                                                 |
| `packages/domain/src/health/`                                                        | The diary reader (`parse.ts`), sync, read and write services, the after-save hook target, and their tests.                                                                                                                                     |
| `packages/contracts/src/fork-health.ts`                                              | Constants, date helpers and the HTTP schemas.                                                                                                                                                                                                  |
| `packages/db/src/schema/fork-health.ts`, `packages/db/src/health-migrations.test.ts` | The Drizzle mirror of the tables (not in the barrel) and a test that it matches the migration.                                                                                                                                                 |
| `migrations/9010_planner_health.sql`                                                 | The four tables. Hand-written, additive, not in the Drizzle journal.                                                                                                                                                                           |
| `migrations/9012_planner_health_bookmark.sql`                                        | The projection's bookmark: three nullable columns on `health_sync_state`. Hand-written, additive.                                                                                                                                              |
| `apps/worker/src/routes/health-api.ts`, `health-api.test.ts`                         | `/api/app/health-tracker` and its tests.                                                                                                                                                                                                       |
| `docs/fork-health-tracker.md`                                                        | What the tracker reads, the rules, the API and how to undo it.                                                                                                                                                                                 |
| `packages/domain/src/planner/agent-*.ts`, `packages/contracts/src/planner-agent.ts`, `migrations/9014_planner_agent.sql`, `skills/weekly-review`, `period-review`, `ask-my-diary`, `goal-check`, `apps/worker/src/routes/planner-agent*.ts`, `apps/worker/src/fork/agent-*.ts`, `apps/web/src/planner/review-proposals.tsx`, `ask-*.ts(x)`, `scripts/fork/general-agent.ts`, `agent-eval.ts`, `docs/fork-general-agent.md` | The general agent (see `docs/fork-general-agent.md`): its tables, tools, prompts and skills, the Managed Agents client, its MCP server, the Ask chat and the Sunday prep, the proposal cards and the Ask window, the setup script, the dev eval and the doc. It replaced the weekly memo agent (`memo-agent.ts`, `planner-memo-agent.ts`, `review-memo-agent.ts`). |
| `migrations/9015_planner_agent_action.sql`, `packages/domain/src/planner/agent-apply.ts`, `history-revert.ts`, `apps/web/src/planner/ask-chat.tsx`, `task-agent.tsx` | The agent proposing into tasks and the diary, and Revert on History lines (`docs/fork-general-agent.md`, "Proposing into tasks and the diary" and "Revert"): the proposal table, the accept that writes as `proposal:<id>`, the task panel's agent drawer and the chat's cards, and the revert of one archived event as a new change. Since November 2026 also the control panel: goal links, drops, comments, entry edits, archive and pin proposals, one card per answer with tick boxes (`PlannerChangeSet`), and Undo (`plannerAgentRevertAction`, `POST /agent/actions/:id/revert`). Later: an exact place on the board (`propose_task_change` with `column` and `before_id`/`after_id`, `plannerRestoreBoardRank` in `board-rank.ts`) and `propose_entry_link`; then `propose_memory_change` (removed with the memory layer in the v0.32.1 sync) and `propose_health_change` (fix a health row, or add a manual one: `healthCreateEntry`, `healthRevertEntry` in `packages/domain/src/health/write.ts`; `agent-control-records.test.ts`); then `propose_goal_change` (add a weekly goal or rewrite one through `plannerCreateGoal`/`plannerUpdateGoal`, Undo through `plannerDeleteGoal` or a restore; weekly goals only, never a delete, status, result or score), which needs the goal change log below. Then edit before Accept: every value on an open row is a field (`apps/web/src/planner/ask-card-edit.tsx`, `ask-card-edit-model.ts`), Accept takes an optional `edit` (`plannerAgentEditSchema`, `plannerAgentEditableKeys` in the contracts; `packages/domain/src/planner/agent-edit.ts`), the card keeps the agent's values beside the owner's (`change.proposed`, `change.edited`, no migration) and the flywheel logs `proposal.accepted_edited` and the `proposals_edited` metric. Undo: revert the commit "the diary agent as a control panel", and the commit that added `propose_goal_change`; for edit before Accept, revert the commit "edit any value on a change card before Accept" (old cards and rows read as before; a row already written with `change.edited` just keeps those two keys). Then "whose words": the agent only flags a goal or an entry (`propose_entry_edit` and `propose_goal_change` take a `flag`, no words) and the owner writes the words on the card (`text`, `title`, `lines`, `note` in `edit`; `plannerAgentEditBaseline`, `plannerAgentNeedsWords` in the contracts, `plannerAgentWordless` in `agent-edit.ts`); tags are values (`propose_entry_tags`, `packages/domain/src/planner/entry-tags.ts`, filed as an `entry_edit` with `tags`). Undo: revert the commit "goals and entries are flagged, you write the words" (open flag rows then have no text to accept and are dismissed by hand). Then the one-line redo: `POST /ask` with `redo` dismisses a card's open rows as `redo` (`change.settled_reason`, no migration) and sends the agent a turn to redraw them (`packages/domain/src/planner/agent-redo.ts`); the flywheel logs `proposal.redo` and counts `proposals_redone`. Undo: revert the commit "tell it what to change, and it redraws the card". |
| `apps/worker/src/fork/link-read.ts`, `apps/web/src/fork/summarize-link.tsx`, `packages/domain/src/fork/link-summary.ts`, `packages/domain/src/planner/agent-link.test.ts`, `docs/fork-link-summaries.md` | Link summaries (see `docs/fork-link-summaries.md`): the agent's `read_link` tool and the Worker's reader for web pages, YouTube transcripts and PDFs, `propose_entry`'s `link`, the accept saving a `link-summary` entry tagged #link, and the ⋯ menu's "Summarize link". No migration. |
| `migrations/9016_planner_task_attachment.sql`, `packages/domain/src/planner/attachments.ts`, `packages/domain/src/planner/attachment-text.ts`, `apps/worker/src/routes/planner-attachments-api.ts`, `apps/worker/src/fork/task-attachments.ts`, `apps/worker/src/fork/attachment-read.ts`, `apps/worker/src/fork/queue.ts`, `apps/web/src/planner/task-panel-attachments.tsx`, `apps/web/src/planner/use-attachment-actions.ts`, `apps/web/src/planner/attachment-reading-copy.ts`, `apps/web/src/planner/use-chat-files.ts`, `docs/fork-task-attachments.md` | Files on cockpit tasks (see `docs/fork-task-attachments.md`): the index table and the task's "Store only" column, the domain (limits, History events, the sweep, the read states and the month cap, text and email readers), the upload, list, download, remove, read-again and settings routes, the bucket side (serving and the nightly purge), the read after an upload into a `comment_new` proposal (pictures and PDFs through one Messages API call), the panel's Attachments section with drop, paste, picker, the card under each file and the switch, and the task's agent chat taking dropped or pasted files while `read_task` shows each file's text. Audio, video and iPhone photos are read from a reading copy the browser makes (WAV parts transcribed by Whisper on Workers AI, video frames and HEIC photos as JPEGs for Claude); audio and video may be 95 MB and stream to R2. Ask my diary takes files as well: read at once into text sent with the question, the file deleted after the read. A task file's read runs on the export queue's consumer (15 minutes) rather than after the response (30 seconds). |
| `migrations/9017_planner_flywheel.sql`, `packages/contracts/src/planner-flywheel.ts`, `packages/domain/src/planner/flywheel.ts`, `apps/worker/src/routes/planner-flywheel-api.ts`, `apps/web/src/planner/flywheel-card.tsx`, `flywheel-api.ts`, `flywheel-strings.ts`, `docs/fork-flywheel.md` | The flywheel (see `docs/fork-flywheel.md`): the log of goal and review changes, the weekly scorecard of what the agent proposed against what the owner did, and the owner-approved tuning of the agent with its four-week keep or roll back, shown on a card in Look back. Since 2026-11-12 the card is no longer shown at all: Look back's side panel does not render `PlannerFlywheelCard` (`review-page.tsx`; undo: revert the commit "remove the agent this week card from the review"); the scorecard, log and tuning keep running. Earlier the same day the card stopped showing a proposed change or the Suggest button (`flywheel-card.tsx`; undo: revert the commit "remove the proposed change to the agent from the review card"). The nightly rebuild runs inside `apps/worker/src/fork/agent-schedule.ts`, so no new upstream hook-in. |
| `migrations/9018_planner_goal_version.sql`, `packages/db/src/schema/planner.ts` (`plannerGoalVersion`), `packages/domain/src/planner/goal-version.ts`, `goals.ts`, `review.ts`, `period-review.ts` | The goal change log (`docs/planning-cockpit-goals-review.md`, "The goal change log"): `planner_goal_version`, one append-only row per write to a goal with the whole goal before and after (title, lines, note, status, result, pillar, level, period, order, deleted_at) and the actor (`user`, `review`, `proposal:<id>`), written in the same batch as the goal write by `plannerCreateGoal`, `plannerUpdateGoal`, `plannerDeleteGoal`, the Look back results, the Check goals rewrite, Save week and the period review's results. Nothing updates or deletes a version, and nothing purges goals, so the words outlive a removed goal. It is what makes the agent's goal proposals undoable. In the data-sources registry (`planner_goal_version`, agent: yes), the fork export and the weekly backup. Undo: stop reading it first (revert the commit that added `propose_goal_change`), then revert the commit "a change log for weekly goals"; the table is additive, so the previous release runs on it, and if it must go, `DROP TABLE planner_goal_version` after taking a backup, in a new 9NNN file, never by editing 9018. |
| `migrations/9019_planner_morning.sql`, `packages/contracts/src/planner-morning.ts`, `packages/domain/src/planner/morning.ts`, `apps/worker/src/routes/planner-morning-api.ts`, `apps/web/src/planner/morning-page.tsx`, `morning-entry.tsx`, `morning-model.ts`, `morning-api.ts`, their tests | The morning page (section 13): the two tables, the routes, the prompt and its context, the page, the header button and gate, and the panel rules. |
| `apps/web/src/planner/task-markdown.tsx`, `task-markdown.test.tsx` | Task notes and comments drawn as Markdown, with tickable to-dos (section 15). Used by `task-panel-notes.tsx` and `task-panel-comments.tsx`. |
| `apps/web/src/planner/overdue-reminders.tsx`, `packages/domain/src/planner/overdue.ts`, their tests | The sidebar's overdue reminder that opens the cockpit (section 8), and its read-only count behind `GET /api/app/planner/overdue`. |
| `packages/domain/src/fork/search-catchup.ts`, `search-catchup.test.ts`, `apps/worker/src/fork/search-catchup.ts` | The search catch-up (section 9): indexes a few `not_indexed` entries every 10 minutes within the Free plan's query cap. |
| `packages/domain/src/fork/export.ts`, `packages/domain/src/fork/export.test.ts`, `apps/worker/src/fork/weekly-backup.ts`, `apps/worker/src/fork/weekly-backup.test.ts` | The fork section of the personal export and the weekly R2 backup (section 10). |
| `apps/worker/src/fork/review-voice.ts`, `apps/worker/src/routes/planner-voice-api.ts`, `apps/web/src/planner/review-voice.ts`, `review-voice-bar.tsx`, their tests, `tests/e2e/review-voice.spec.ts`, `tests/e2e/fixtures/review-voice-*.wav`, `docs/fork-review-voice.md` | Talk in the weekly review (section 14): the Workers AI voice calls and their routes, the loop and the voice bar, and the Talk button hook in `review-back.tsx`. |
| `docs/fork-customizations.md`                                                        | This file.                                                                                                                                                                                                                                     |

## Removed fork code (14 Oct 2026, cleanup wave 1)

Fork code nothing called, removed after a review. Git history keeps all of it; no table or column was dropped.

| What | Where it lives now |
| --- | --- |
| Weekly review model eval (`scripts/fork/review-eval/`) and the A/B test (`scripts/fork/review-ab/`), their docs and the root `@anthropic-ai/sdk` and `@types/node` dev packages | Copied to the project's shared folder, `weekly-review-eval/runner/`, with a README on how to run them from a checkout again. |
| The old project tree: `GET /tree`, `PATCH /tree/:projectId`, `GET /tree/:projectId/rollup`, `packages/domain/src/planner/tree.ts`, the task panel's `project.ancestors`, the web's `plannerFetchTree`, path labels and unused `setProject` | Gone. `planner_project_node` stays, and the history sync still cleans it up for purged projects. Task project links stay; the card menu's Edit… form still sets a project. |
| `PATCH /weeks/:weekStart` (write a week record directly) | Gone. Look back is the only writer of week records. |
| `PUT /api/app/health-tracker/targets` | Gone. `health_target` was empty on live; `GET /targets` returns the defaults. |
| `dev-env.mjs config`, `dev-env.mjs provision --skip-secrets`, `prod-deploy.mjs config` | Gone. `provision`, `clone` and `deploy` write the dev config; `prod-deploy.mjs deploy` writes the prod one. |

## Cockpit rules with one home (15 Oct 2026, sprint 2)

The cockpit's rules used to be written twice, once for the server and once for the web board. Each now has one home that both sides read. All fork-owned files; no upstream file, table or column changed.

| Rule | Its one home | Who reads it |
| --- | --- | --- |
| Which column a card is in, how each column is ordered, what a move to another column does to the status and the plan, the status a new card starts with, the To Do marker | `packages/contracts/src/planner-board.ts`, pinned by one table test, `planner-board.test.ts` | The server's board read (`board.ts`), column move and create (`plans.ts`) through `columns.ts`; the web board's predictions (`board-model.ts`) |
| The period maths (day, week, month, quarter) | `packages/contracts/src/planner-periods.ts`, moved out of `planner.ts` unchanged so `planner-board.ts` can read it without importing `planner.ts` back | Everything that imported it from `@flaremo/contracts`, unchanged |
| How a task edit or a new task is saved: the order of the steps (undrop, upstream fields, column move and place or plan, effort, start date, goal, drop) and every check made before the first write, so a refused request changes nothing | `packages/domain/src/planner/task-change.ts` (`plannerChangeTask`, `plannerAddTask`), tested in `task-change.test.ts` | `PATCH /api/app/planner/tasks/:id` and `POST /api/app/planner/tasks`, which only validate, throttle and pass the request on. `POST` now takes `goal_id`, so the Year map's "Add task" is one request; `goal_error` says when only the link failed. The weekly review's Save week still runs its own steps (on hold). |
| What the screen shows while edits are saving: the last saved copy of each task with every change still in flight on top. A save keeps only the fields that edit owns; a failed save takes back only itself, never a change saved meanwhile or one still in flight. One refresh runs once nothing is in flight | `apps/web/src/planner/task-store.ts`, tested in `task-store.test.ts` and the "two edits in flight at once" tests in `use-planner-actions.test.tsx` | The board and panel edits (`use-planner-actions.ts`), the notes (`task-panel-notes.tsx`) and the comments (`task-panel-comments.tsx`). `plannerDetailWithAnswer`, which replaced the whole panel copy with a save's answer and so could put old notes back, is gone. |

## Undoing a change

**Bring one sidebar entry back.** Delete its line in `forkHiddenSidebarRoutes`. Nothing else needs to change: its `<Link>` block is still in `flaremo-explorer.tsx`. Set `forkOnThisDayBannerHidden` to `false` to bring the banner back. To drop the whole change, revert the three-line hook-in (and the `use-workspace-queries.ts` line) and delete `sidebar-nav.tsx` and its two tests.

**One writing box and slim sidebar.** The parts come apart. Old sidebar and drawer: `<WorkspaceExplorerPanel>` back in `workspace-sidebar.tsx`, `<WorkspaceMobileSidebar>` back in `workspace-page-header.tsx`, the search pill back in `workspace-header.tsx`, and `ForkPhoneTabs` out of `workspace-shell.tsx`. The box: unwrap `<WorkspaceComposer>` and drop `<CaptureToday>` in `App.tsx`, and the `lead` and `<CaptureCalendar>` in `workspace-header.tsx`. The name: `names` in `planner/nav-label.ts`. To drop all of it, revert the "Section 19" parts of the hook-in table and delete `apps/web/src/capture/` and the section's files in `apps/web/src/fork/`. Tasks and spends made with it are ordinary ones and stay.

**Drop the tag list limit.** Pass no third argument to `filterTagSuggestions` in `use-composer-suggestions.ts` (back to upstream's six rows) and delete `tag-picker.ts` and its tests.

**Product name.** Set `FORK_PRODUCT_NAME` back to `"FlareMo"` (and the static copy listed under "To change the name again") to return to the upstream name in one step. To drop the hook-ins entirely, revert the upstream hunks in the table above, then delete `apps/worker/src/fork/product-name*`, `apps/web/src/fork/product-name*` and `packages/contracts/src/fork-brand.ts`. The i18n hook is the only one that touches every translated string, so revert `i18n.tsx` first.

**Health tracker.** Revert the hook-in rows above marked health, or see [fork-health-tracker.md](fork-health-tracker.md), "Undoing it".

## Upstream sync notes

- **Refresh the change list.** After merging an upstream release, regenerate the manifest from it and fix the hook-in table until the test passes: `FORK_UPSTREAM_MANIFEST_WRITE=upstream/main pnpm exec vitest run packages/domain/src/fork/upstream-hookins.test.ts` (needs the upstream remote fetched).
- **The planner's alarm.** `planner-wiring.test.ts` fails if a merge drops the planner routes, the sidebar link, the SPA paths, the service-worker entries, the contracts re-export or the Playwright pattern.
- **Last sync: upstream v0.32.1 (`c4ffa36`), November 2026,** in two merges on `claude/upstream-sync`: v0.26.0, then v0.27 to v0.32.1. What it changed for the fork:
  - Upstream removed Agent Memory (v0.27; migration `0044_drop_agent_memory` drops the `memory_*` tables and `memory_fts`). The fork removed everything that used it: the week's memories in the weekly review context, the period review's memory counts (the year's belief-ledger step now compares early and late entries), the agent tools `read_memories`, `propose_memory` and `propose_memory_change`, the `memory_change` card in Ask, the task-comment and link-summary hook-ins in memory dreaming, and the memory lines in the agent's skills. Nothing was archived (the owner's call). The general agent's own memory store (Anthropic's) is separate and stays.
  - A persistent workspace shell (v0.26): the fork's pages are children of the pathless `workspace` route, use `WorkspaceLayout`'s `contentMaxWidth`, and `useSearch` takes `from: "/workspace/<page>"`. The Ask bubble moved to `workspace-shell.tsx`.
  - Upstream's own keyboard tag picker (v0.26) replaced the fork's; only the row limit stays.
  - Upstream deleted `.github/` (the fork keeps its two workflows) and the capture and team-projects pages.
  - New tables: `app_clients`, `device_authorizations`, `device_refresh_tokens` (device sign-in, 0046), `memo_insights` (0047), `sync_changes` and `native_push_devices` (0048, with triggers in 0049). `0050_pat_scope_backfill` narrows tokens with no scope to notes read/write, and `/api/app/admin/*` now needs an admin-scope token.
  - Scheduled maintenance runs in named steps (`runMaintenanceStep`); the fork's nightly work is one step, `fork-nightly`.
- **Earlier sync: upstream v0.22.1 (`0248d53`), 2026-10-14.** It brought a login-page watchdog, version bumps, and a `cf` devDependency with a `pnpm cf` script. The fork's deploy scripts still use wrangler.
- **The wiring tests are the alarm.** After a merge run `pnpm exec vitest run apps/web/src/fork --config vitest.config.ts`. `sidebar-nav-wiring.test.ts` fails if `flaremo-explorer.tsx` no longer routes its nav through `ForkSidebarNav`, or if a hidden route's `to="…"` link was renamed or removed (the filter would then match nothing, and the entry would quietly come back). `tag-picker-wiring.test.ts` does the same for the tag list's row limit.
- **New upstream sidebar links** show up on their own: only the five routes in the list are filtered. If upstream renames one of them, update `forkHiddenSidebarRoutes` to match.
- **The product-name alarm:** `product-name-wiring.test.ts` fails if `i18n.tsx` stops branding its templates, if `branding.tsx` stops using the fork constant, or if the media session stops reading the live product. A new upstream string that says "FlareMo" is not caught automatically: check it against the exclusion list in `apps/web/src/fork/product-name.ts` (a new repo or folder example belongs there). A new hard-coded "FlareMo" in worker copy would show up in a grep for `"FlareMo"` in `apps/worker/src`.
- **The health tracker's alarm.** `pnpm --filter @flaremo/web exec vitest run src/health/health-wiring.test.ts` fails if a merge drops any of the health hook-ins (memo card, timeline, router, sidebar, SPA routes, service worker, Worker mount, nightly sweep, memo save, contracts re-export). The 100+ case parser table in `packages/domain/src/health/parse.test.ts` protects the reading rules.
- **The planner's guard does not cover the health paths.** Its allowlist is planner paths plus `docs/fork-` and `scripts/fork/`. `apps/web/src/health/`, `packages/domain/src/health/`, `packages/db/src/schema/fork-health.ts`, `packages/contracts/src/fork-health.ts`, `migrations/9010_planner_health.sql` and `apps/worker/src/routes/health-api*` will show up in its output. That is expected. To list them on purpose: `git diff --name-only <base>... | grep -E 'health|9010_planner_health'`.
- **The planner's guard.** Section 10 of `planning-cockpit-implementation-plan.md` has a guard command that lists every changed file outside its allowlist: planner paths plus `docs/fork-` and `scripts/fork/`. This file matches `docs/fork-`. The fork-owned `apps/web/src/fork/` files, `tests/e2e/fork-ui.spec.ts` and the hook-ins above are not planner paths, so they will also show up in that guard's output. That is expected; this document is the explanation. Adding `apps/web/src/fork/` and `tests/e2e/fork-ui\.spec\.ts` to the allowlist would silence them, which is an edit for whoever owns that plan.

## Behaviour worth knowing

- **Hover and Enter.** The hovered row is the highlighted row, so after the pointer has travelled over the list, Tab or Enter completes the row under it. A pointer that merely rests there highlights nothing, and neither does a list that scrolls under it.
- **Enter with nothing highlighted** is left to the editor, as before. (At the very start of a note the editor's own markdown handling turns a lone `#` plus Enter into an empty heading; that is the editor, not the picker.)
- **Upstream quirk, left alone:** with the focus canvas open on an empty draft, a lone `#` typed as the first character is wiped. The timeline composer behind it holds the same draft, parses `#` as an empty heading, and writes back an empty string. Typing any text first avoids it. The e2e case for the canvas does.

## Checks

```sh
pnpm exec vitest run apps/web/src/fork apps/web/src/capture apps/web/src/planner/planner-wiring.test.ts apps/web/src/health/health-wiring.test.ts apps/worker/src/fork packages/domain/src/fork packages/domain/src/memo-backdate.test.ts
```

The Playwright spec is registered in the opt-in `memo-ui` project and, like every e2e spec here, is written but not run by the agent that added it (AGENTS.md: e2e is opt-in). When the maintainer asks for it:

```sh
pnpm exec playwright test --project=memo-ui tests/e2e/fork-ui.spec.ts tests/e2e/capture.spec.ts
```

## Planner history archive: durability notes

- **Nightly sync around the purge.** `plannerSyncAllUsers` (fork-owned, `packages/domain/src/planner/history-sync-nightly.ts`) syncs every user in `tasks` or `planner_sync_state` with the debounce skipped (`force: true`), before and after upstream's trash purge. A task created and deleted without the cockpit ever opening now leaves created, its activity, deleted and purged in `planner_task_event`. It never throws and never blocks the purge. If the purge itself throws, the second sync is skipped and the next night (or the next cockpit open) records the purge. Cost: a few indexed reads and one small batch per user per night; no new cron, binding or migration. The sync only runs when `FLAREMO_TRASH_RETENTION_DAYS` is above 0, because the purge sits in that block.
- **Project name.** Events carry `project_name` in `data` (no schema change). It is the name of the project the task was in at the event, looked up when the event is archived. The `project_id` key is not added, because the history labels read it as "project changed". Limit: a project renamed after the event was archived keeps the older name, and an event first archived after its project was purged has no name (the purged event reuses the latest name an earlier event of the task recorded).
- **Title at the time.** An upstream-copied event takes the title of the latest `task_activity` row up to that event that names one (`created` and every rename put `title` in `changes`). With none, the snapshot title (the title at the last sync) applies, then the live title. Limit: a rename made without an activity row (a bundle import, an upstream rebuild) is invisible, so events before it may show the later title. Sync-detected events (`deleted`, `restored`, baseline `created`) use the live title.
