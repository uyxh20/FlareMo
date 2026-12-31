// The fork shell's own words: sidebar search, phone tabs, tag menu (fork-owned,
// docs/fork-customizations.md). Chinese for zh-CN, English otherwise, like
// planner/nav-label.ts.

const en = {
  searchOrTag: "Search or #tag",
  pages: "Pages",
  notesCount: (count: number) => (count === 1 ? "1 note" : `${count} notes`),
  tagActions: (tag: string) => `Actions for #${tag}`,
  clearQuery: (query: string) => `Clear search “${query}”`,
};

const zhCN: typeof en = {
  searchOrTag: "搜索或 #标签",
  pages: "页面",
  notesCount: (count) => `${count} 条笔记`,
  tagActions: (tag) => `#${tag} 的操作`,
  clearQuery: (query) => `清除搜索“${query}”`,
};

export function forkStringsFor(locale: string): typeof en {
  return locale === "zh-CN" ? zhCN : en;
}
