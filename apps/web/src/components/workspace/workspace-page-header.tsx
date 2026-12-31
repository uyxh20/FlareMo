import type { ReactNode } from "react";
import { usePageContentWidth } from "@/components/workspace/workspace-layout";
import type { WorkspaceSidebarContent } from "@/components/workspace/workspace-sidebar";
import { SidebarToggleSlot } from "@/components/workspace/workspace-sidebar";
import { forkBareHeader } from "@/fork/frame"; // fork: no title row
import { ForkPhoneUserMenu } from "@/fork/phone-user-menu"; // fork: no phone drawer
import { cn } from "@/lib/utils";

export function WorkspacePageHeader({
  icon,
  title,
  actions,
  explorer,
  sidebarCollapsed,
  isScrolled = false,
  lead,
}: {
  icon?: ReactNode;
  title: ReactNode;
  actions?: ReactNode;
  explorer: WorkspaceSidebarContent;
  mobileSheetOpen: boolean;
  setMobileSheetOpen: (open: boolean) => void;
  sidebarCollapsed: boolean;
  /** The shell's toggle owns collapsing; kept for call-site parity. */
  toggleSidebarCollapsed?: () => void;
  isScrolled?: boolean;
  /** fork: sits where the title was (the Notes page's switch) */
  lead?: ReactNode;
}) {
  const contentWidth = usePageContentWidth();

  // fork: no page shows its title (the sidebar or the tab bar already says where
  // you are); it stays for screen readers. A page with nothing else for the row
  // gets no row, only a little air above its content.
  if (forkBareHeader({ lead, actions })) {
    return (
      <header
        className={cn("h-3 shrink-0", sidebarCollapsed ? "md:h-14" : "md:h-4")}
        data-testid="fork-bare-header"
      >
        <h1 className="sr-only">{title}</h1>
      </header>
    );
  }

  return (
    <header
      className={cn(
        "z-20 shrink-0 border-b bg-background/90 backdrop-blur-md motion-safe:transition-[border-color,box-shadow] motion-safe:duration-200",
        isScrolled ? "border-border shadow-xs" : "border-transparent",
      )}
    >
      {/* The bar spans the whole area beside the sidebar (its hairline and
          blur run edge to edge); its row has the page's content width and
          starts where the column below starts, so the title lines up. */}
      <div
        className="mx-auto flex h-14 w-full items-center gap-1 px-5 md:ms-0 lg:px-2.5"
        style={{ maxWidth: contentWidth }}
      >
        <SidebarToggleSlot collapsed={sidebarCollapsed} />
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {lead}
          {/* min-w-0 on the row as well as the parent: without it the flex
              item keeps its content width and `truncate` on the h1 has nothing
              to shrink into, so a long title ran under the actions. */}
          <div className="sr-only flex min-w-0 items-center gap-2 px-1">
            {/* Ink, not flame: the sidebar row already says where you are
                in color; the title repeats it quietly. */}
            {icon ? (
              <span
                aria-hidden="true"
                className="flex shrink-0 text-muted-foreground [&_svg]:size-4 [&_svg]:text-current!"
              >
                {icon}
              </span>
            ) : null}
            <h1 className="min-w-0 truncate text-[15px] leading-none font-semibold tracking-tight">
              {title}
            </h1>
          </div>
        </div>
        {actions && (
          <div className="flex items-center gap-2 shrink-0">{actions}</div>
        )}
        {/* fork: no phone drawer; the account menu lives on Notes */}
        {lead !== undefined && <ForkPhoneUserMenu explorer={explorer} />}
      </div>
    </header>
  );
}
