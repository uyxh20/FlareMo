// Saves a step card's answers one after another (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"). The task or
// the spend is created first; answers given before its id is known wait for it, and
// go with it if it could not be created. Each answer is a small change. Changes
// never overlap, so an older one cannot land over a newer one, and a change that
// failed is kept and sent again with the next one.

import type { StepEntry } from "./entry";

export type StepSaver<Patch extends object> = {
  save: (patch: Patch) => void;
  /** Sends what is still waiting. True when nothing is left unsaved. */
  flush: () => Promise<boolean>;
};

const CREATED = { id: "", saved: Promise.resolve("") };

export function createStepSaver<Patch extends object>(
  send: (patch: Patch, id: string) => Promise<unknown>,
  entry: Pick<StepEntry, "id" | "saved"> = CREATED,
): StepSaver<Patch> {
  let waiting: Patch | null = null;
  let running: Promise<void> | null = null;

  const sendWaiting = async (id: string) => {
    const patch = waiting;
    if (!patch) return true;
    waiting = null;
    try {
      await send(patch, id);
      return true;
    } catch {
      waiting = { ...patch, ...(waiting as Patch | null) };
      return false;
    }
  };
  const run = async () => {
    const id = entry.id ?? (await entry.saved);
    if (id === null) waiting = null;
    else while (waiting && (await sendWaiting(id)));
  };
  // The page is closing: there is no later turn for what waits behind a change.
  const leave = () => {
    if (entry.id !== null) void sendWaiting(entry.id);
  };
  const start = () => {
    if (!running) {
      window.addEventListener("pagehide", leave);
      running = run().finally(() => {
        window.removeEventListener("pagehide", leave);
        running = null;
      });
    }
    return running;
  };

  return {
    save(patch) {
      waiting = { ...waiting, ...patch };
      void start();
    },
    async flush() {
      await running;
      if (waiting) await start();
      return waiting === null;
    },
  };
}
