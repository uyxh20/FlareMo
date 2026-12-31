/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The writing box, the slim sidebar and the phone's tab bar hang off small
// hook-ins in upstream files. After an upstream sync that rewrites one of them,
// this fails loudly instead of the old sidebar quietly coming back. The list is in
// docs/fork-customizations.md.

const hookIns: Array<{ path: string; mustContain: RegExp[] }> = [
  {
    path: "../App.tsx",
    mustContain: [
      /<CaptureBox visible=\{view === "all"\}>\s*<WorkspaceComposer/,
      /<CaptureToday visible=\{view === "all" && !hasFilters\} \/>/,
      /useForkSearchRequests\(\(\) => setSpotlightOpen\(true\)\)/,
      /forkTags=\{forkTags\}/,
      /bottom-\[calc\(var\(--fork-tabs,0px\)\+5rem\)\]/,
    ],
  },
  {
    path: "../components/workspace/workspace-header.tsx",
    mustContain: [
      /lead=\{view === "all" \? <CaptureSwitch \/> : undefined\}/,
      /<CaptureCalendar explorer=\{explorer\} \/>/,
    ],
  },
  {
    path: "../components/workspace/workspace-page-header.tsx",
    mustContain: [/\{lead\}/, /<ForkPhoneUserMenu explorer=\{explorer\} \/>/],
  },
  {
    path: "../components/workspace/workspace-sidebar.tsx",
    mustContain: [
      /<ForkSlimSidebar explorer=\{explorer\} headerScrolled=\{scrolled\} \/>/,
    ],
  },
  {
    path: "../components/workspace/workspace-shell.tsx",
    mustContain: [
      /const frame = forkFrame\(/,
      /"--frame-offset": `\$\{frame\.offset\}px`/,
      /md:ps-\(--fork-gap\)/,
      /max-md:pb-\(--fork-tabs,0px\)/,
      /<ForkSearchHost explorer=\{explorer\} \/>/,
      /<ForkPhoneTabs \/>/,
    ],
  },
  {
    path: "../components/workspace/workspace-filter-chips.tsx",
    mustContain: [/<ForkQueryChip/, /<ForkTagMenu tag=\{activeTag\} \/>/],
  },
  {
    path: "../components/spotlight-search.tsx",
    mustContain: [/forkTagHits\(forkTags, q\)/, /forkTagCompletion\(/],
  },
  {
    path: "../components/user-menu.tsx",
    mustContain: [/<ForkUserMenuItems \/>/],
  },
  {
    path: "../lib/composer-focus.ts",
    mustContain: [/captureMode\.set\("note"\)/],
  },
  { path: "../../index.html", mustContain: [/viewport-fit=cover/] },
];

describe("the capture box's hook-ins", () => {
  for (const hook of hookIns) {
    it(`${hook.path} still carries its hook-in`, () => {
      const text = readFileSync(new URL(hook.path, import.meta.url), "utf8");
      for (const pattern of hook.mustContain) expect(text).toMatch(pattern);
    });
  }

  it("the phone's slide-out menu stays out of the page header", () => {
    const text = readFileSync(
      new URL(
        "../components/workspace/workspace-page-header.tsx",
        import.meta.url,
      ),
      "utf8",
    );
    expect(text).not.toContain("WorkspaceMobileSidebar");
  });
});
