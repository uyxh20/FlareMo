// The workspace frame's measures (fork-owned, docs/fork-customizations.md "One
// writing box and a slim sidebar"). workspace-shell.tsx reads them.
//
// Every page starts at the same left edge: the group [sidebar | gap | page] is
// centred around one anchor width, whatever the page's own width is, so
// nothing moves sideways between pages and a wide page grows to the right.

/** The sidebar's width until its handle is dragged. */
export const FORK_SIDEBAR_WIDTH = 216;
/** Own key: a width saved for the old, wide sidebar does not carry over. */
export const FORK_SIDEBAR_WIDTH_KEY = "flaremo.sidebar.slim-width";
/** The page width the group is centred around: between Notes and the board. */
const ANCHOR = 820;
/** The four columns of the Tasks board; the group moves left to fit them. */
const BOARD = 924;
/** The space between the sidebar's handle and the page column. */
const GAP = 36;
const GAP_NARROW = 22;
/** Wide enough for the Notes column; below it the gap gives way first. */
const COLUMN = 640;

/** `chrome` is everything left of the gap: gutter, sidebar and handle. */
export function forkFrame(input: {
  viewport: number;
  chrome: number;
  collapsed: boolean;
}): { gap: number; offset: number } {
  const chrome = input.collapsed ? 0 : input.chrome;
  const gap = input.collapsed
    ? 0
    : Math.max(GAP_NARROW, Math.min(GAP, input.viewport - chrome - COLUMN));
  const free = input.viewport - chrome - gap;
  const offset = Math.min((free - ANCHOR) / 2, free - BOARD);
  return { gap, offset: Math.max(0, Math.round(offset)) };
}

/**
 * Whether a page gets no header row at all. No page shows its title, so the row
 * is only there for what else sits in it: the Notes page's switch, or a page's
 * own buttons (the review's Start over, a note's Back).
 */
export function forkBareHeader(input: {
  lead?: unknown;
  actions?: unknown;
}): boolean {
  return input.lead === undefined && !input.actions;
}
