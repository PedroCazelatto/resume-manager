"use client";

import { Icon } from "@/components/icon";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** An 'i' button whose tooltip lists the profile files behind a fit/gap requirement, on hover and on focus (F60). */
export function SourcesTooltip({ sources }: { sources: string[] }) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label="Sources"
        className="ml-1 inline-flex size-5 items-center justify-center rounded-full align-middle text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Icon name="info" className="size-4" />
      </TooltipTrigger>
      <TooltipContent>
        <ul className="space-y-0.5 font-mono break-all">
          {sources.map((source) => (
            <li key={source}>{source}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
