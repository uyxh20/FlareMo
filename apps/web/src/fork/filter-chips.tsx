import { MoreHorizontalIcon, SearchIcon, XIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useWorkspaceShell } from "@/components/workspace/workspace-shell";
import { useI18n } from "@/i18n";
import { forkStringsFor } from "./strings";

// Two additions to the timeline's filter chips (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"), for what the
// old sidebar and header held: the words searched for, with a way to clear them,
// and a tag's Rename and Delete.

export function ForkQueryChip({
  query,
  className,
  onClear,
}: {
  query: string;
  className: string;
  onClear: () => void;
}) {
  const { locale } = useI18n();
  return (
    <button
      aria-label={forkStringsFor(locale).clearQuery(query)}
      className={className}
      type="button"
      onClick={onClear}
    >
      <SearchIcon aria-hidden="true" className="size-3 shrink-0" />
      <span className="max-w-48 truncate">{query}</span>
      <XIcon aria-hidden="true" className="size-3.5" />
    </button>
  );
}

export function ForkTagMenu({ tag }: { tag: string }) {
  const { locale, t } = useI18n();
  const { explorer } = useWorkspaceShell();
  const [asking, setAsking] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState(tag);

  const rename = (event: FormEvent) => {
    event.preventDefault();
    const to = name.trim().replace(/^#/, "");
    setAsking(null);
    if (!to || to === tag) return;
    explorer.onRenameTag(tag, to);
    explorer.onTagChange(to);
  };
  const remove = () => {
    setAsking(null);
    explorer.onDeleteTag(tag);
    explorer.onTagChange(undefined);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={forkStringsFor(locale).tagActions(tag)}
              className="text-muted-foreground"
              size="icon-sm"
              variant="ghost"
            >
              <MoreHorizontalIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onClick={() => {
              setName(tag);
              setAsking("rename");
            }}
          >
            {t("explorer.renameTag")}
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setAsking("delete")}
          >
            {t("explorer.deleteTag")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
      >
        <DialogContent>
          <DialogTitle>
            {t(
              asking === "delete" ? "explorer.deleteTag" : "explorer.renameTag",
            )}
          </DialogTitle>
          {asking === "delete" ? (
            <>
              <p className="text-muted-foreground">
                {t("explorer.tagDeleteConfirm", { tag })}
              </p>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setAsking(null)}>
                  {t("common.cancel")}
                </Button>
                <Button variant="destructive" onClick={remove}>
                  {t("explorer.deleteTag")}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={rename}>
              <Input
                aria-label={t("explorer.renameTagLabel")}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setAsking(null)}
                >
                  {t("common.cancel")}
                </Button>
                <Button type="submit">{t("explorer.renameTag")}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
