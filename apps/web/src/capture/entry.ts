import { toast } from "sonner";

// Something the box just added (fork-owned, docs/fork-customizations.md "One
// writing box and a slim sidebar"). The step card opens at once and the create
// request runs behind it, so the id is not known at first.

export type StepEntry = {
  /** Null until the create request has answered. */
  id: string | null;
  /** The id once it is created; null when it could not be. Never rejects. */
  saved: Promise<string | null>;
};

/** Follows a create request; `onFail` hears why it failed. */
export function createStepEntry(
  request: Promise<string>,
  onFail?: (error: unknown) => void,
): StepEntry {
  const entry: StepEntry = {
    id: null,
    saved: request.then(
      (id) => {
        entry.id = id;
        return id;
      },
      (error: unknown) => {
        onFail?.(error);
        return null;
      },
    ),
  };
  return entry;
}

let latest: StepEntry | null = null;
let shown: string | number | undefined;

/**
 * A new entry takes over from the last one, whose "added" toast would sit on the
 * card on a phone. Other toasts stay: they offer to save something again.
 */
export function stepEntryStarted(entry: StepEntry) {
  latest = entry;
  if (shown !== undefined) toast.dismiss(shown);
  shown = undefined;
}

/** Says it was added, once it really is and unless a newer one was started. */
export function stepEntryConfirm(
  entry: StepEntry,
  message: string,
  action: { label: string; onClick: (id: string) => void },
) {
  const show = (id: string | null) => {
    if (id === null || entry !== latest) return;
    shown = toast.success(message, {
      action: { label: action.label, onClick: () => action.onClick(id) },
    });
  };
  if (entry.id === null) void entry.saved.then(show);
  else show(entry.id);
}
