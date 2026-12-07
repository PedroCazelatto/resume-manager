"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useResumeEditing } from "@/components/resume-editing";
import { useResumeList } from "@/components/resume-list-provider";
import type { ActiveRun } from "@/components/use-active-run";
import { enqueueRun } from "@/components/use-run";

interface Props {
  id: string;
  /** Failures are open: the model fixes them first (F68). */
  fix: boolean;
  /** The run already working on this application or waiting for it, if any (F39). */
  active: ActiveRun | null;
}

/**
 * The Verification card's button (F68): "Fix and verify again" while failures are open, "Verify
 * again" while the model review isn't current. It queues a run, like a generation (F42); the top
 * of the page follows its progress and reloads the page when it ends (F55).
 */
export function VerifyButton({ id, fix, active }: Props) {
  const { list, refresh } = useResumeList();
  const { dirty } = useResumeEditing();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = list?.find((c) => c.applicationId === id);
  // `active` covers the moment before the list has loaded in the browser.
  const verifying = starting || (card ? card.active : active !== null);

  async function start() {
    setError(null);
    setStarting(true);
    const queued = await enqueueRun(`/api/applications/${id}/verification`, {});
    if ("error" in queued) setError(queued.error);
    await refresh();
    setStarting(false);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={verifying || dirty} onClick={start}>
          {verifying ? "Verifying… this can take minutes" : fix ? "Fix and verify again" : "Verify again"}
        </Button>
        {dirty && !verifying && <span className="text-sm text-muted-foreground">Save or discard your changes first.</span>}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
