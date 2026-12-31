import { describe, expect, it, vi } from "vitest";
import { createStepSaver } from "./saver";

type Patch = { a?: number; b?: number };

describe("createStepSaver", () => {
  it("never lets two changes overlap, and joins those that wait", async () => {
    const sent: Patch[] = [];
    let release = () => {};
    const saver = createStepSaver<Patch>((patch) => {
      sent.push(patch);
      return new Promise<void>((resolve) => {
        release = resolve;
      });
    });
    saver.save({ a: 1 });
    saver.save({ a: 2 });
    saver.save({ b: 3 });
    expect(sent).toEqual([{ a: 1 }]);
    release();
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]).toEqual({ a: 2, b: 3 });
    release();
    expect(await saver.flush()).toBe(true);
    expect(sent).toHaveLength(2);
  });

  it("keeps a change that failed and sends it again, newer values first", async () => {
    const send = vi
      .fn<(patch: Patch) => Promise<void>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue();
    const saver = createStepSaver<Patch>(send);
    saver.save({ a: 1, b: 1 });
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    saver.save({ b: 2 });
    expect(await saver.flush()).toBe(true);
    expect(send.mock.calls.at(-1)?.[0]).toEqual({ a: 1, b: 2 });
  });

  it("says when something is still unsaved", async () => {
    const saver = createStepSaver<Patch>(() => Promise.reject(new Error("no")));
    saver.save({ a: 1 });
    expect(await saver.flush()).toBe(false);
  });
});
