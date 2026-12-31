import { Link } from "@tanstack/react-router";
import { ArchiveIcon, Trash2Icon } from "lucide-react";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n";
import { TIMELINE_SEARCH } from "@/lib/timeline-search";

// Archive and Bin in the user menu (fork-owned, docs/fork-customizations.md "One
// writing box and a slim sidebar"): the slim sidebar and the phone's tab bar have
// no room for pages this rarely opened.

export function ForkUserMenuItems() {
  const { t } = useI18n();
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        render={
          <Link search={{ ...TIMELINE_SEARCH, view: "archived" }} to="/" />
        }
      >
        <ArchiveIcon />
        {t("view.archive")}
      </DropdownMenuItem>
      <DropdownMenuItem
        render={
          <Link search={{ ...TIMELINE_SEARCH, view: "trashed" }} to="/" />
        }
      >
        <Trash2Icon />
        {t("view.trash")}
      </DropdownMenuItem>
    </>
  );
}
