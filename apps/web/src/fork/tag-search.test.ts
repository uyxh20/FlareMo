import { describe, expect, it } from "vitest";
import { forkFlattenTags, forkTagCompletion, forkTagHits } from "./tag-search";

const node = (
  name: string,
  count: number,
  children: ReturnType<typeof forkFlattenTags> = [],
) => ({
  name,
  count,
  children: children.map((child) => ({ ...child, children: [] })),
});
const search = {
  tags: forkFlattenTags([
    node("work", 5, [{ name: "work/plan", count: 2 }]),
    node("walk", 9),
    node("idea", 3),
  ] as Parameters<typeof forkFlattenTags>[0]),
  untaggedLabel: "Untagged",
};
const ids = (typed: string) =>
  forkTagHits(search, typed)?.map((hit) => hit.id) ?? null;

describe("tags in search", () => {
  it("lists every tag, nested ones too, and Untagged for a bare #", () => {
    expect(ids("#")).toEqual([
      "tag:walk",
      "tag:work",
      "tag:idea",
      "tag:work/plan",
      "untagged",
    ]);
  });

  it("narrows to what was typed, most used first", () => {
    expect(ids("#w")).toEqual(["tag:walk", "tag:work", "tag:work/plan"]);
    expect(ids("#unt")).toEqual(["untagged"]);
    expect(ids("#zzz")).toEqual([]);
  });

  it("leaves ordinary words to ordinary search", () => {
    expect(ids("work")).toBeNull();
    expect(ids("")).toBeNull();
    expect(ids("#work and more")).toBeNull();
  });

  it("completes the selected tag, and only a tag", () => {
    expect(forkTagCompletion("tag:work/plan")).toBe("#work/plan");
    expect(forkTagCompletion("untagged")).toBeNull();
    expect(forkTagCompletion("apply-filter")).toBeNull();
    expect(forkTagCompletion(undefined)).toBeNull();
  });
});
