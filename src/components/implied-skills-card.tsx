"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { ImpliedSkillRow, SkillRunSummary } from "@/app/home";
import { approveSkill, rejectSkill, retrySkill, type SkillActionResult } from "@/app/implied-skills";
import { useResumeList } from "@/components/resume-list-provider";
import { SectionCard } from "@/components/section-card";
import { SourceFiles, type CitedFiles } from "@/components/source-files";
import { Button } from "@/components/ui/button";

interface Props {
  /** The pending implied skills of the profile's resumes, one per skill (F63). */
  rows: ImpliedSkillRow[];
  /** The text of the profile files they cite (F18, decision 31). */
  files: CitedFiles;
}

/**
 * The home page's "Implied skills" card (Art. II.3, F63): each pending implied skill once, with
 * why, its source files and the resumes it waits in. Approving it adds it to those resumes and
 * writes it into skills.md in the background; rejecting it keeps it out of them, and the model
 * doesn't propose it again. A skill being written, or whose writing failed, stays listed until it
 * is written. The card isn't shown while there is nothing to list.
 */
export function ImpliedSkillsCard({ rows, files }: Props) {
  const { skills, refresh } = useResumeList();
  if (rows.length === 0 && skills.length === 0) return null;
  return (
    <SectionCard
      title="Implied skills"
      description="Your profile implies these skills without stating them. Approving one adds it to your profile and to its resumes. Rejecting one keeps it out of them, and it isn't suggested again."
    >
      <ul className="divide-y text-sm">
        {rows.map((row) => (
          <PendingSkill key={row.skill} row={row} files={files} refresh={refresh} />
        ))}
        {skills.map((run) => (
          <SkillRun key={run.runId} run={run} refresh={refresh} />
        ))}
      </ul>
    </SectionCard>
  );
}

/** Runs a card action, then reads the skill runs again; answers its error, if any. */
function useSkillAction(refresh: () => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  function act(action: () => Promise<SkillActionResult>) {
    setError(null);
    start(async () => {
      const result = await action().catch(() => ({ ok: false as const, error: "Can't reach the app." }));
      if (!result.ok) setError(result.error);
      await refresh();
    });
  }
  return { error, busy, act };
}

function PendingSkill({ row, files, refresh }: { row: ImpliedSkillRow; files: CitedFiles; refresh: () => Promise<void> }) {
  const { error, busy, act } = useSkillAction(refresh);
  return (
    <li className="space-y-1 py-3 first:pt-0 last:pb-0">
      <strong>{row.skill}</strong>
      <div>{row.reason}</div>
      <SourceFiles sources={row.sources} files={files} />
      <p className="text-muted-foreground">
        In{" "}
        {row.resumes.map((resume, index) => (
          <span key={resume.id}>
            {index > 0 && ", "}
            <Link href={`/applications/${resume.id}`} className="underline underline-offset-2 hover:text-foreground">
              {resume.title}
            </Link>
          </span>
        ))}
      </p>
      <div className="mt-1 flex flex-wrap gap-2">
        <Button variant="success" size="sm" disabled={busy} onClick={() => act(() => approveSkill(row.skill))}>
          Approve
        </Button>
        <Button variant="destructive" size="sm" disabled={busy} onClick={() => act(() => rejectSkill(row.skill))}>
          Reject
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}

function SkillRun({ run, refresh }: { run: SkillRunSummary; refresh: () => Promise<void> }) {
  const { error, busy, act } = useSkillAction(refresh);
  return (
    <li className="space-y-1 py-3 first:pt-0 last:pb-0">
      <strong>{run.skill}</strong>
      {run.status === "failed" ? (
        <>
          <p className="text-destructive">Couldn&apos;t add it to your profile: {run.error}</p>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => act(() => retrySkill(run.runId))}>
            Try again
          </Button>
        </>
      ) : (
        <p className="text-muted-foreground">Adding to your profile…</p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
