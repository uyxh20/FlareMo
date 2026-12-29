// Query keys of the money tracker (fork-owned add-on,
// docs/fork-money-tracker.md). Everything lives under ["money"], so any change
// refreshes the whole page.

export const moneyQueryKeys = {
  all: ["money"] as const,
  /** The cycle holding `day`; "current" follows today. */
  cycle: (day?: string) => ["money", "cycle", day ?? "current"] as const,
  year: (year: number) => ["money", "year", year] as const,
} as const;
