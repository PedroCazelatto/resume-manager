"use client";

import { useTransition } from "react";
import { selectProfile } from "@/app/actions";
import { PROFILE_CHANGED } from "@/components/resume-list-provider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ProfilePicker({ slugs, selected }: { slugs: string[]; selected: string | null }) {
  const [pending, startTransition] = useTransition();

  return (
    <Select
      defaultValue={selected}
      disabled={pending}
      onValueChange={(slug) => {
        if (!slug) return;
        startTransition(async () => {
          await selectProfile(slug);
          // The list of resumes empties at once and reads the new profile's (Art. III.7, F55).
          window.dispatchEvent(new Event(PROFILE_CHANGED));
        });
      }}
    >
      <SelectTrigger aria-label="Profile" className="w-full">
        <SelectValue placeholder="Choose a profile" />
      </SelectTrigger>
      <SelectContent>
        {slugs.map((slug) => (
          <SelectItem key={slug} value={slug}>
            {slug}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
