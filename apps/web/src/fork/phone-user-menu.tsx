import { UserMenu } from "@/components/user-menu";
import type { WorkspaceSidebarContent } from "@/components/workspace/workspace-sidebar";
import { useForkPhone } from "./use-phone";

// The user menu on a phone (fork-owned, docs/fork-customizations.md "One writing
// box and a slim sidebar"): the avatar at the end of every page's header. The
// slide-out menu that used to hold it is gone.

export function ForkPhoneUserMenu({
  explorer,
}: {
  explorer: WorkspaceSidebarContent;
}) {
  if (!useForkPhone()) return null;
  return (
    <div className="-me-2 shrink-0 [&_button]:size-9 [&_button]:justify-center [&_button]:px-0">
      <UserMenu
        compact
        user={explorer.user}
        onExport={explorer.onExport}
        onImportFile={explorer.onImportFile}
        onOpenSettings={explorer.onOpenSettings}
      />
    </div>
  );
}
