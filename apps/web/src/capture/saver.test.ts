// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createStepEntry } from "./entry";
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

  it("waits for the create request, then sends to the id it gave", async () => {
    let created = (_id: string) => {};
    const entry = createStepEntry(
      new Promise<string>((resolve) => {
        created = resolve;
      }),
    );
    const send = vi.fn(async (_patch: Patch, _id: string) => {});
    const saver = createStepSaver<Patch>(send, entry);
    saver.save({ a: 1 });
    saver.save({ b: 2 });
    await Promise.resolve();
    expect(send).not.toHaveBeenCalled();
    created("tasks/1");
    expect(await saver.flush()).toBe(true);
    expect(send.mock.calls).toEqual([[{ a: 1, b: 2 }, "tasks/1"]]);
  });

  it("drops the answers of something that was never created", async () => {
    const send = vi.fn(async () => {});
    const saver = createStepSaver<Patch>(
      send,
      createStepEntry(Promise.reject(new Error("offline"))),
    );
    saver.save({ a: 1 });
    expect(await saver.flush()).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends what waits behind another change as the page closes", () => {
    const sent: Patch[] = [];
    const saver = createStepSaver<Patch>((patch) => {
      sent.push(patch);
      return new Promise(() => {});
    });
    saver.save({ a: 1 });
    saver.save({ b: 2 });
    window.dispatchEvent(new Event("pagehide"));
    expect(sent).toEqual([{ a: 1 }, { b: 2 }]);
  });
});
