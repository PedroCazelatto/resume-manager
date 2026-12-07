import { setFailureDismissed } from "@/app/applications/[id]/actions";
import { SectionCard } from "@/components/section-card";
import { SourcesTooltip } from "@/components/sources-tooltip";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { ActiveRun } from "@/components/use-active-run";
import { VerifyButton } from "@/components/verify-button";
import { citedAt } from "@/domain/resume/paths";
import type { ResumeContent } from "@/domain/resume/schema";
import type { Verification } from "@/domain/verification/schema";

interface Props {
  id: string;
  verification: Verification;
  /** The resume as saved, for the files each problem's line cites (F71). */
  resume: ResumeContent;
  /** The run already working on this application or waiting for it, if any (F39). */
  active: ActiveRun | null;
}

/**
 * What verification found; each failure stays until it is fixed or dismissed (Art. II.5, F15,
 * F17). Each one shows its problem and the resume's text (F67), and the card says how many of
 * the model review's findings were dropped because their quote wasn't in their line. Its button
 * asks the model to fix what is open and verify again, and what the model fixed is listed, so
 * nothing is fixed silently (F68). An 'i' after a problem's line lists the files it cites (F71).
 */
export function VerificationView({ id, verification, resume, active }: Props) {
  const open = verification.failures.filter((f) => !f.dismissed).length;
  const dropped = verification.review?.dropped ?? 0;
  const current = verification.review?.current === true;
  const fixes = [...(verification.fixes ?? [])].reverse();
  return (
    <SectionCard
      title="Verification"
      description={
        <>
          {/* Nothing open, even with every failure dismissed, reads as nothing failed (F68). */}
          {open === 0
            ? "Every claim was checked against your profile and nothing failed."
            : `${open} of ${verification.failures.length} problems still open. “Fix and verify again” asks the model to fix them; dismiss one that is a false alarm.`}
          {verification.review ? ` · ${verification.review.model}` : ""}
        </>
      }
      contentClassName="space-y-3"
    >
      {(open > 0 || !current) && <VerifyButton id={id} fix={open > 0} active={active} />}
      {!current && (
        <p className="text-sm text-destructive">
          The model review {verification.review ? "is older than the resume's current content" : "has not run yet"}.
        </p>
      )}
      {dropped > 0 && (
        <p className="text-sm text-muted-foreground">
          The model review dropped {dropped} {dropped === 1 ? "finding" : "findings"} whose quote wasn&apos;t in the line they
          named.
        </p>
      )}
      <ul className="divide-y text-sm">
        {verification.failures.map((failure, index) => {
          const sources = citedAt(resume, failure.where);
          return (
            <li key={index} className={`space-y-1 py-3 first:pt-0 last:pb-0 ${failure.dismissed ? "text-muted-foreground" : ""}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span>
                  <span className="text-muted-foreground">Problem:</span> <strong>{failure.problem}</strong>
                </span>
                {failure.dismissed && <StatusBadge tone="neutral">dismissed</StatusBadge>}
              </div>
              <div>
                <span className="text-muted-foreground">In the resume:</span> {failure.claim}
                {sources.length > 0 && <SourcesTooltip sources={sources} />}
              </div>
              <form action={setFailureDismissed.bind(null, id, index, failure.where, !failure.dismissed)} className="mt-1">
                <Button type="submit" variant="outline" size="sm">
                  {failure.dismissed ? "Restore" : "Dismiss as a false alarm"}
                </Button>
              </form>
            </li>
          );
        })}
      </ul>
      {fixes.length > 0 && (
        <details className="rounded-lg border px-3 py-2 text-sm">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Fixed by the model ({fixes.length})</summary>
          <ul className="mt-2 divide-y">
            {fixes.map((fix, index) => (
              <li key={index} className="space-y-1 py-3 first:pt-1 last:pb-1">
                <div>
                  <span className="text-muted-foreground">Problem:</span> {fix.problem}
                </div>
                <div>
                  <span className="text-muted-foreground">Was:</span> {fix.before}
                </div>
                <div>
                  {fix.after === undefined ? (
                    <span className="text-muted-foreground">Removed</span>
                  ) : (
                    <>
                      <span className="text-muted-foreground">Now:</span> {fix.after}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </SectionCard>
  );
}
