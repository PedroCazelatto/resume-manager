"use client";

import { Popover } from "@base-ui/react/popover";
import { useState } from "react";
import { Icon } from "@/components/icon";

/**
 * An 'i' button whose toggletip lists the profile files behind a fit/gap requirement (F60), or
 * behind the line of a verification problem (F71). It
 * opens on hover, on keyboard focus, and on click or tap, so touch screens reach it too; Escape,
 * a press outside, or leaving the button closes it (decision 38).
 */
export function SourcesTooltip({ sources }: { sources: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        openOnHover
        aria-label="Sources"
        // Keyboard focus opens it, as hover does. A click's focus isn't :focus-visible, so the
        // click itself opens it, and doesn't close what its focus just opened.
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        onBlur={() => setOpen(false)}
        className="ml-1 inline-flex size-5 items-center justify-center rounded-full align-middle text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Icon name="info" className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={4} className="isolate z-50">
          {/* Nothing in it takes focus, so focus stays on the button while it is open. */}
          <Popover.Popup
            initialFocus={false}
            finalFocus={false}
            className="z-50 w-fit max-w-sm rounded-md bg-foreground px-3 py-1.5 text-xs text-background transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
          >
            <ul className="space-y-0.5 font-mono break-all">
              {sources.map((source) => (
                <li key={source}>{source}</li>
              ))}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
