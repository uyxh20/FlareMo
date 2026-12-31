import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SpotlightSearch } from "@/components/spotlight-search";
import type { WorkspaceSidebarContent } from "@/components/workspace/workspace-sidebar";
import { useI18n } from "@/i18n";
import { TIMELINE_SEARCH } from "@/lib/timeline-search";
import { forkStringsFor } from "./strings";
import { type ForkTagSearch, forkFlattenTags } from "./tag-search";

// Search from every page (fork-owned, docs/fork-customizations.md "One writing
// box and a slim sidebar"). The Notes page keeps its own search box (App.tsx),
// which knows the loaded notes and semantic mode; this one serves every other
// page: same palette, same ⌘K and "/", and a result opens on the Notes page.

const listeners = new Set<() => void>();

/** Opens the search of whichever page is showing (the sidebar's field). */
export function forkOpenSearch() {
  for (const listener of listeners) listener();
}

/** Runs `open` when the sidebar's search field is pressed. */
export function useForkSearchRequests(open: () => void, enabled = true) {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    if (!enabled) return;
    const listener = () => latest.current();
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [enabled]);
}

/** The tags the search lists after "#", and what choosing one does. */
export function useForkTagSearch(
  explorer: Pick<
    WorkspaceSidebarContent,
    "hierarchy" | "onTagChange" | "onUntaggedChange"
  >,
): ForkTagSearch {
  const { locale, t } = useI18n();
  const { hierarchy, onTagChange, onUntaggedChange } = explorer;
  return useMemo(() => {
    const strings = forkStringsFor(locale);
    return {
      placeholder: strings.searchOrTag,
      tags: forkFlattenTags(hierarchy),
      untaggedLabel: t("explorer.untagged"),
      countLabel: strings.notesCount,
      onTag: onTagChange,
      onUntagged: () => onUntaggedChange(true),
    };
  }, [hierarchy, locale, onTagChange, onUntaggedChange, t]);
}

export function ForkSearchHost({
  explorer,
}: {
  explorer: WorkspaceSidebarContent;
}) {
  const onNotes = useRouterState({
    select: (state) => state.location.pathname === "/",
  });
  return onNotes ? null : <PageSearch explorer={explorer} />;
}

function PageSearch({ explorer }: { explorer: WorkspaceSidebarContent }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  const tags = useForkTagSearch(explorer);
  useForkSearchRequests(show);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const chord =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (!chord) {
        if (event.key !== "/" || event.metaKey || event.ctrlKey) return;
        const target =
          event.target instanceof HTMLElement ? event.target : null;
        const busy =
          target?.isContentEditable ||
          target?.closest('input, textarea, select, [role="combobox"]') ||
          document.querySelector(
            '[role="dialog"][data-open], [role="alertdialog"][data-open], [role="menu"][data-open], [role="listbox"][data-open]',
          );
        if (busy) return;
      }
      event.preventDefault();
      show();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [show]);

  return (
    <SpotlightSearch
      forkTags={tags}
      open={open}
      query=""
      semanticMode={false}
      onNewMemo={() =>
        void navigate({
          to: "/",
          search: { ...TIMELINE_SEARCH, compose: true },
        })
      }
      onOpenChange={setOpen}
      onQueryChange={(q) =>
        void navigate({
          to: "/",
          search: { ...TIMELINE_SEARCH, q: q.trim() || undefined },
        })
      }
    />
  );
}
