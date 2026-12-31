// Saves a step card's answers one after another (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"). The task or
// the spend already exists; each answer is a small change to it. Changes never
// overlap, so an older one cannot land over a newer one, and a change that failed
// is kept and sent again with the next one.

export type StepSaver<Patch extends object> = {
  save: (patch: Patch) => void;
  /** Sends what is still waiting. True when nothing is left unsaved. */
  flush: () => Promise<boolean>;
};

export function createStepSaver<Patch extends object>(
  send: (patch: Patch) => Promise<unknown>,
): StepSaver<Patch> {
  let waiting: Patch | null = null;
  let running: Promise<void> | null = null;

  const run = async () => {
    while (waiting) {
      const patch = waiting;
      waiting = null;
      try {
        await send(patch);
      } catch {
        waiting = { ...patch, ...(waiting as Patch | null) };
        return;
      }
    }
  };
  const start = () => {
    running ??= run().finally(() => {
      running = null;
    });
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
