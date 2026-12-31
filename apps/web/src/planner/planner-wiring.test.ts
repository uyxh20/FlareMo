/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The planner (cockpit, goals, weekly review) only works while each upstream
// file still carries its small hook-in. A merge can drop one cleanly and nothing
// else fails: a hard reload of /cockpit then 404s, an offline visit is cached as
// public, or the sidebar link is gone. This test fails loudly instead. The list
// of hook-ins is in docs/fork-customizations.md; the nightly archive sync and
// the /api/app/planner mount are covered by packages/domain/src/fork/guards.test.ts.

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

// /review is the review; /weekly-review and /period-review are its old addresses.
const PAGES = [
  "cockpit",
  "goals",
  "review",
  "weekly-review",
  "period-review",
  "morning",
] as const;

const hookIns: Array<{ file: string; path: string; mustContain: RegExp[] }> = [
  {
    file: "apps/web/src/router-tree.tsx",
    path: "../router-tree.tsx",
    mustContain: [
      /import \{ plannerRootRoutes, plannerRoutes \} from "@\/planner\/routes"/,
      /^\s*\.\.\.plannerRoutes,/m,
      // The morning page sits outside the workspace shell, on the root.
      /^\s*\.\.\.plannerRootRoutes,/m,
    ],
  },
  {
    file: "apps/web/src/components/flaremo-explorer.tsx",
    path: "../components/flaremo-explorer.tsx",
    mustContain: [
      /import \{ PlannerNavLink \} from "@\/planner\/nav-link"/,
      /<PlannerNavLink onNavigate=\{onNavigate\} \/>/,
      // The task reminders open the cockpit, not the hidden /projects page.
      /import \{ PlannerOverdueReminders \} from "@\/planner\/overdue-reminders"/,
      /<PlannerOverdueReminders \/>/,
    ],
  },
  {
    // Every page beside the sidebar shares one persistent shell, so the Ask
    // bubble is mounted there once.
    file: "apps/web/src/components/workspace/workspace-shell.tsx",
    path: "../components/workspace/workspace-shell.tsx",
    mustContain: [
      /import \{ PlannerAskBubble \} from "@\/planner\/ask-bubble"/,
      /<PlannerAskBubble \/>/,
    ],
  },
  {
    // The morning page's replay button and its once-a-day gate.
    file: "apps/web/src/components/workspace/workspace-header.tsx",
    path: "../components/workspace/workspace-header.tsx",
    mustContain: [
      /import \{ PlannerMorningEntry \} from "@\/planner\/morning-entry"/,
      /<PlannerMorningEntry \/>/,
    ],
  },
  {
    file: "apps/web/public/sw.js",
    path: "../../public/sw.js",
    mustContain: PAGES.map((page) => new RegExp(`\\$\\{scopePath\\}${page}\``)),
  },
  {
    file: "apps/worker/src/spa-routes.ts",
    path: "../../../worker/src/spa-routes.ts",
    mustContain: PAGES.map((page) => new RegExp(`"/${page}",`)),
  },
  {
    file: "packages/contracts/src/index.ts",
    path: "../../../../packages/contracts/src/index.ts",
    mustContain: [/export \* from "\.\/planner";/],
  },
  {
    file: "playwright.config.ts",
    path: "../../../../playwright.config.ts",
    mustContain: [
      /\|cockpit\|fork-ui\|goals-review\|review-voice\|task-search[^)]*\)\\\.spec\\\.ts/,
    ],
  },
];

describe("the planner's hook-ins in upstream files", () => {
  for (const hook of hookIns) {
    it(`${hook.file} still carries its hook-in`, () => {
      const text = read(hook.path);
      for (const pattern of hook.mustContain) {
        expect(text, `${hook.file} should match ${pattern}`).toMatch(pattern);
      }
    });
  }

  it("the sidebar shows the cockpit's task reminders instead of upstream's", () => {
    // Upstream's MiniCalendarReminders links to the hidden /projects page and
    // counts only this month. After an upstream sync it must not come back.
    const text = read("../components/flaremo-explorer.tsx");
    expect(text).not.toMatch(/<MiniCalendarReminders\b/);
    expect(read("./overdue-reminders.tsx")).not.toContain('to="/projects"');
  });

  it("routes.tsx registers exactly the planner pages and the old review addresses", () => {
    const text = read("./routes.tsx");
    for (const page of PAGES) {
      expect(text).toContain(`path: "/${page}",`);
    }
    expect(text).toMatch(
      /plannerRoutes = \[\s*cockpitRoute,\s*goalsRoute,\s*reviewRoute,\s*weeklyReviewRoute,\s*periodReviewRoute,?\s*\] as const/,
    );
    expect(text).toMatch(/plannerRootRoutes = \[morningRoute\] as const/);
  });
});
