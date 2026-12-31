import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutGridIcon, SearchIcon, XIcon } from "lucide-react";
import { NAV_ACTIVE_CLASS, NAV_ITEM_CLASS } from "@/components/nav-item-styles";
import { HEADER_SEARCH_FIELD_CLASS } from "@/components/search-field-styles";
import { Kbd } from "@/components/ui/kbd";
import { UserMenu } from "@/components/user-menu";
import type { WorkspaceSidebarContent } from "@/components/workspace/workspace-sidebar";
import { useI18n } from "@/i18n";
import { dayFilterFromQuery } from "@/lib/calendar-date";
import { TIMELINE_SEARCH } from "@/lib/timeline-search";
import { cn } from "@/lib/utils";
import { PlannerNavLink } from "@/planner/nav-link";
import { forkOpenSearch } from "./search-host";
import { forkStringsFor } from "./strings";

// The slim sidebar (fork-owned, docs/fork-customizations.md "One writing box and
// a slim sidebar"): the user menu, a search field and six links. It stands in for
// upstream's FlareMoExplorer, whose other parts moved: stats and calendar to the
// Notes page's calendar button, tags into the search, Archive and Bin into the
// user menu.

const MAC =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);

export function ForkSlimSidebar({
  explorer,
  headerScrolled = false,
}: {
  explorer: WorkspaceSidebarContent;
  headerScrolled?: boolean;
}) {
  const { locale, t } = useI18n();
  const strings = forkStringsFor(locale);
  const onNotes = useRouterState({
    select: (state) => {
      if (state.location.pathname !== "/") return false;
      const { view } = state.location.search as { view?: string };
      return (view ?? "all") === "all";
    },
  });
  return (
    <div
      className="flex min-h-full flex-col px-3 pb-4 text-sm"
      data-testid="fork-sidebar"
    >
      {/* Same height as the page header beside it, so both rows share a line.
          The end padding keeps a long name off the hide button. */}
      <header
        className={cn(
          "sticky top-0 z-10 -mx-3 box-content flex h-14 shrink-0 items-center border-b bg-background ps-4 pe-13 motion-safe:transition-[border-color]",
          headerScrolled ? "border-border" : "border-transparent",
        )}
      >
        <UserMenu
          user={explorer.user}
          onExport={explorer.onExport}
          onImportFile={explorer.onImportFile}
          onOpenSettings={explorer.onOpenSettings}
        />
      </header>
      <SideSearch label={strings.searchOrTag} />
      <nav
        aria-label={t("sidebar.navigation")}
        className="mt-3 flex flex-col gap-0.5"
        data-testid="side-nav"
      >
        <Link
          aria-current={onNotes ? "page" : undefined}
          className={cn(NAV_ITEM_CLASS, onNotes && NAV_ACTIVE_CLASS)}
          search={{ ...TIMELINE_SEARCH }}
          to="/"
        >
          <LayoutGridIcon />
          <span className="min-w-0 flex-1 truncate">{t("nav.allMemos")}</span>
        </Link>
        <PlannerNavLink />
      </nav>
    </div>
  );
}

/** Opens search; shows the text search the notes are filtered by, if any. */
function SideSearch({ label }: { label: string }) {
  const query = useRouterState({
    select: (state) => {
      if (state.location.pathname !== "/") return "";
      const { q = "" } = state.location.search as { q?: string };
      return dayFilterFromQuery(q) ? "" : q;
    },
  });
  const { t } = useI18n();
  return (
    <div className={cn(HEADER_SEARCH_FIELD_CLASS, "shrink-0")}>
      <button
        aria-keyshortcuts="Meta+K Control+K"
        aria-label={query ? `${label}: ${query}` : label}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 ps-2.5 pe-2 text-start outline-none"
        data-testid="side-search"
        type="button"
        onClick={forkOpenSearch}
      >
        <SearchIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            query ? "font-medium text-foreground" : "text-muted-foreground",
          )}
        >
          {query || label}
        </span>
        {!query && <Kbd>{MAC ? "⌘K" : "Ctrl K"}</Kbd>}
      </button>
      {query && (
        <Link
          aria-label={t("search.clear")}
          className="me-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/25"
          from="/"
          search={(current) => ({ ...current, q: undefined })}
          title={t("search.clear")}
          to="/"
        >
          <XIcon className="size-3.5" />
        </Link>
      )}
    </div>
  );
}
