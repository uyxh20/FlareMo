import { focusComposerInput } from "@/lib/composer-focus";
import { cn } from "@/lib/utils";
import { captureMode, captureModes, focusCaptureLine } from "./store";
import { useCaptureStrings } from "./strings";

// Note | Task | Spend, above the writing box (fork-owned,
// docs/fork-customizations.md "One writing box and a slim sidebar"). It takes the
// title's place in the Notes page's header, so it stays put while the notes scroll.

export function CaptureSwitch() {
  const strings = useCaptureStrings();
  const mode = captureMode.use();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset draws its own box
    <div
      aria-label={strings.writeA}
      className="flex shrink-0 items-center gap-0.5 md:-ms-1"
      data-testid="capture-switch"
      role="group"
    >
      {captureModes.map((name) => (
        <button
          aria-pressed={mode === name}
          className={cn(
            "h-8 cursor-pointer rounded-lg px-2.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50 max-md:h-9 sm:px-3",
            mode === name
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
          data-testid={`capture-tab-${name}`}
          key={name}
          type="button"
          onClick={() => {
            // Task and Spend focus their own line as it appears (box.tsx).
            if (name === "note") focusComposerInput();
            else if (name === mode) focusCaptureLine();
            else captureMode.set(name);
          }}
        >
          {strings[name]}
        </button>
      ))}
    </div>
  );
}
