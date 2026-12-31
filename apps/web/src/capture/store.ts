import { useSyncExternalStore } from "react";

// What the capture box is set to, and the task whose window is open (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"). A small
// store rather than props, because the switch sits in the page header and the box
// in the page. Nothing is remembered across a reload: the box opens on Note.

export const captureModes = ["note", "task", "spend"] as const;
export type CaptureMode = (typeof captureModes)[number];

function createValue<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const get = () => value;
  return {
    get,
    set(next: T) {
      if (next === value) return;
      value = next;
      for (const listener of listeners) listener();
    },
    use: () => useSyncExternalStore(subscribe, get, get),
  };
}

export const captureMode = createValue<CaptureMode>("note");

/** The id of the task whose window is open on the Notes page, or null. */
export const captureTaskWindow = createValue<string | null>(null);

export const captureLineId = "capture-line";

/** Focuses the line of Task or Spend, whichever shows. */
export function focusCaptureLine() {
  document.getElementById(captureLineId)?.focus();
}
