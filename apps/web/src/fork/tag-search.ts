import type { TagHierarchyNode } from "@/api";
import {
  filterTagSuggestions,
  type TagSuggestion,
} from "@/lib/tag-autocomplete";
import { FORK_TAG_PICKER_LIMIT } from "./tag-picker";

// Tags inside search (fork-owned, docs/fork-customizations.md "One writing box
// and a slim sidebar"). The sidebar has no tag list any more: typing "#" in the
// search lists every tag, "#wo" narrows it, Tab completes the word and Enter (or
// a click) filters the notes by it. Anything that does not start with "#" is
// ordinary search.

/** What SpotlightSearch needs to offer tags; built by `useForkTagSearch`. */
export type ForkTagSearch = {
  placeholder: string;
  tags: readonly TagSuggestion[];
  untaggedLabel: string;
  countLabel: (count: number) => string;
  onTag: (name: string) => void;
  onUntagged: () => void;
};

export type ForkTagHit =
  | { id: string; kind: "tag"; name: string; count: number }
  | { id: "untagged"; kind: "untagged" };

const TAG_ID = "tag:";

/** Every tag of the tree, parents included, as a flat list. */
export function forkFlattenTags(
  nodes: readonly TagHierarchyNode[],
): TagSuggestion[] {
  return nodes.flatMap((node) => [
    { name: node.name, count: node.count },
    ...forkFlattenTags(node.children),
  ]);
}

/** The tags for what was typed; null when it is not a tag search. */
export function forkTagHits(
  search: Pick<ForkTagSearch, "tags" | "untaggedLabel">,
  typed: string,
): ForkTagHit[] | null {
  const text = typed.trim();
  if (!text.startsWith("#") || /\s/.test(text)) return null;
  const token = text.slice(1);
  const hits: ForkTagHit[] = filterTagSuggestions(
    [...search.tags],
    token,
    FORK_TAG_PICKER_LIMIT,
  ).map((tag) => ({ ...tag, kind: "tag", id: `${TAG_ID}${tag.name}` }));
  if (
    search.tags.length > 0 &&
    search.untaggedLabel
      .toLocaleLowerCase()
      .startsWith(token.toLocaleLowerCase())
  ) {
    hits.push({ kind: "untagged", id: "untagged" });
  }
  return hits;
}

/** What Tab writes into the field for the selected row; null off a tag row. */
export function forkTagCompletion(rowId: string | undefined): string | null {
  return rowId?.startsWith(TAG_ID) ? `#${rowId.slice(TAG_ID.length)}` : null;
}
