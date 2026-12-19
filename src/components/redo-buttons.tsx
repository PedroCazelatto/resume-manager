"use client";

import { useState } from "react";
import type { RedoStep } from "@/domain/run/redo";
import { Button } from "@/components/ui/button";
import { useResumeList } from "@/components/resume-list-provider";
import { useResumePage } from "@/components/resume-page-context";
import type { ActiveRun } from "@/components/use-active-run";
import { enqueueRun } from "@/components/use-run";

/** What a button waiting for the editor's changes says, once for the card that shows it (F68, F79). */
export const SAVE_FIRST = "Save or discard your changes first.";

interface Props {
  id: string;
  step: RedoStep;
  /** The run already working on this application or waiting for it, if any (F39). */
  active: ActiveRun | null;
  /** Says "Save or discard your changes first." next to the buttons while they wait for it. */
  note?: boolean;
}

/**
 * "Redo" and "Restart from here" on a step of a resume (F79): the step again alone, or with every
 * step after it. Each queues a run at once, like a generation (F42); the top of the page follows
 * it and reloads the page when it ends (F55). They are disabled while a run of the application
 * waits or works, and a button whose run replaces resume.md or verification.md while the editor
 * holds unsaved changes: every one but the analysis's "Redo".
 */
export function RedoButtons({ id, step, active, note = true }: Props) {
  const { list, refresh } = useResumeList();
  const { dirty } = useResumePage();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = list?.find((c) => c.applicationId === id);
  // `active` covers the moment before the list has loaded in the browser.
  const busy = starting || (card ? card.active : active !== null);
  const redoWaits = dirty && step !== "analysis";

  async function start(after: boolean) {
    setError(null);
    setStarting(true);
    const queued = await enqueueRun(`/api/applications/${id}/redo`, { step, after });
    if ("error" in queued) setError(queued.error);
    await refresh();
    setStarting(false);
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" disabled={busy || redoWaits} onClick={() => start(false)}>
          Redo
        </Button>
        <Button variant="outline" size="sm" disabled={busy || dirty} onClick={() => start(true)}>
          Restart from here
        </Button>
        {note && dirty && !busy && <span className="text-sm text-muted-foreground">{SAVE_FIRST}</span>}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
