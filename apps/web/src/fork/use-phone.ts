import { useSyncExternalStore } from "react";

// Whether the page shows its phone layout (fork-owned): below Tailwind's `md`,
// where the sidebar gives way to the tab bar. For parts that must exist once,
// not twice with one copy hidden by CSS.

const QUERY = "(max-width: 767.98px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

export function useForkPhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(QUERY).matches ?? false,
    () => false,
  );
}
