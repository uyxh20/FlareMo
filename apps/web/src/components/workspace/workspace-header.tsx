import { ArchiveIcon, LayoutGridIcon, Trash2Icon } from "lucide-react";
import type { MemoSpace } from "@/api";
import { CaptureCalendar } from "@/capture/calendar-pop"; // fork: one writing box
import { CaptureSwitch } from "@/capture/switch"; // fork: one writing box
import type { ExplorerView } from "@/components/flaremo-explorer";
import { ScopeSwitcher } from "@/components/scope-switcher";
import { SpotlightSearchTrigger } from "@/components/spotlight-search";
import { WorkspacePageHeader } from "@/components/workspace/workspace-page-header";
import type { WorkspaceSidebarContent } from "@/components/workspace/workspace-sidebar";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { PlannerMorningEntry } from "@/planner/morning-entry"; // fork: morning page

/**
 * The timeline top bar. The title names the page the sidebar opened (memos,
 * archive or trash), like every other page; the right side holds what narrows
 * it: the space filter (only with a shared team) and the search entry.
 */
export function WorkspaceHeader({
  activeQuery,
  explorer,
  sidebarCollapsed,
  isTimelineScrolled,
  mobileSheetOpen,
  setMobileSheetOpen,
  setSpace,
  setSpotlightOpen,
  space,
  team,
  view,
}: {
  /** Query shown in the spotlight pill; empty while a date filter owns it. */
  activeQuery: string;
  explorer: WorkspaceSidebarContent;
  isTimelineScrolled: boolean;
  mobileSheetOpen: boolean;
  setMobileSheetOpen: (open: boolean) => void;
  /** Kept for call-site parity; the sidebar's field and the chip clear it (fork). */
  setQuery?: (q: string) => void;
  setSpace: (space: MemoSpace) => void;
  setSpotlightOpen: (open: boolean) => void;
  /** Kept for call-site parity; archive and trash are sidebar pages now. */
  setView?: (view: ExplorerView) => void;
  sidebarCollapsed: boolean;
  space: MemoSpace;
  team: { id: string; name: string } | null;
  /** The shell's toggle owns collapsing; kept for call-site parity. */
  toggleSidebarCollapsed?: () => void;
  view: ExplorerView;
}) {
  const { t } = useI18n();
  const [Icon, title] =
    view === "archived"
      ? [ArchiveIcon, t("view.archive")]
      : view === "trashed"
        ? [Trash2Icon, t("view.trash")]
        : [LayoutGridIcon, t("nav.allMemos")];

  return (
    <WorkspacePageHeader
      explorer={explorer}
      icon={<Icon />}
      isScrolled={isTimelineScrolled}
      mobileSheetOpen={mobileSheetOpen}
      setMobileSheetOpen={setMobileSheetOpen}
      sidebarCollapsed={sidebarCollapsed}
      lead={view === "all" ? <CaptureSwitch /> : undefined} // fork
      title={title}
      actions={
        // fork: finger-sized and close together on a phone, beside the switch
        <div className="flex items-center md:gap-2 max-md:[&_[data-slot=button]]:size-9">
          <ScopeSwitcher
            activeSpace={space}
            team={team}
            onSpaceChange={setSpace}
          />
          <CaptureCalendar explorer={explorer} /> {/* fork */}
          <PlannerMorningEntry /> {/* fork: morning page */}
          {/* fork: the search field is in the sidebar; the icon stands in for it
              on a phone and while the sidebar is hidden. */}
          <SpotlightSearchTrigger
            compact
            className={cn(!sidebarCollapsed && "md:hidden")}
            onClick={() => setSpotlightOpen(true)}
            activeQuery={activeQuery}
          />
        </div>
      }
    />
  );
}
