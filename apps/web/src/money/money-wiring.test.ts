/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The money tracker only works while each upstream file still carries its small
// hook-in. After an upstream sync that rewrites one of them, this fails loudly.
// The list of hook-ins is in docs/fork-customizations.md.

const hookIns: Array<{ path: string; mustContain: RegExp[] }> = [
  {
    path: "../router-tree.tsx",
    mustContain: [
      /import \{ moneyRoute \} from "@\/money\/route"/,
      /^\s*moneyRoute,/m,
    ],
  },
  {
    path: "../planner/nav-link.tsx",
    mustContain: [
      /import \{ MoneyNavLink \} from "@\/money\/nav-link"/,
      /<HealthNavLink [^\n]*\n\s*<MoneyNavLink onNavigate=\{onNavigate\} \/>/,
    ],
  },
  { path: "../../public/sw.js", mustContain: [/\$\{scopePath\}money`/] },
  { path: "../../../worker/src/spa-routes.ts", mustContain: [/"\/money",/] },
  {
    path: "../../../worker/src/index.ts",
    mustContain: [
      /mountLazyRoute\(app, "\/api\/app\/money"/,
      /import\("\.\/routes\/money-api"\)/,
    ],
  },
  {
    path: "../../../../packages/contracts/src/planner.ts",
    mustContain: [/export \* from "\.\/fork-money";/],
  },
];

describe("the money tracker's hook-ins", () => {
  for (const hook of hookIns) {
    it(`${hook.path} still carries its hook-in`, () => {
      const text = readFileSync(new URL(hook.path, import.meta.url), "utf8");
      for (const pattern of hook.mustContain) {
        expect(text).toMatch(pattern);
      }
    });
  }
});
