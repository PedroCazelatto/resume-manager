"use client";

import type { ResumeCardStep } from "@/domain/run/redo";
import { RedoButtons, SAVE_FIRST } from "@/components/redo-buttons";
import { useResumeList } from "@/components/resume-list-provider";
import { useResumePage } from "@/components/resume-page-context";
import { SectionCard } from "@/components/section-card";
import type { ActiveRun } from "@/components/use-active-run";
import { STEP_LABELS } from "@/components/use-run";

interface Props {
  id: string;
  steps: ResumeCardStep[];
  /** The run already working on this application or waiting for it, if any (F39). */
  active: ActiveRun | null;
}

/**
 * The Resume card (F79), first in the details view: the steps that wrote and verified the resume,
 * named as the top area names them, each with "✓" once its output is saved, and no time (the top
 * area keeps the timings). Each step the model does has "Redo" and "Restart from here"; the code
 * checks have none, and the fix has them only while a failure is open.
 */
export function ResumeStepsCard({ id, steps, active }: Props) {
  const { list } = useResumeList();
  const { dirty } = useResumePage();
  const card = list?.find((c) => c.applicationId === id);
  const busy = card ? card.active : active !== null;

  return (
    <SectionCard title="Resume" contentClassName="space-y-3 text-sm">
      <ol className="space-y-3">
        {steps.map((step) => (
          <li key={step.row} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span>
              {/* A step that hasn't run keeps the mark's place, so the names line up. */}
              <span aria-hidden className={step.done ? undefined : "invisible"}>
                ✓
              </span>{" "}
              {step.done && <span className="sr-only">Done: </span>}
              {STEP_LABELS[step.row]}
            </span>
            {step.redo !== null && step.offered && <RedoButtons id={id} step={step.redo} active={active} note={false} />}
          </li>
        ))}
      </ol>
      {dirty && !busy && <p className="text-muted-foreground">{SAVE_FIRST}</p>}
    </SectionCard>
  );
}
