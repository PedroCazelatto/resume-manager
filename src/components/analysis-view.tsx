import type { ReactNode } from "react";
import { StatusBadge, type Tone } from "@/components/status-badge";
import { SectionCard } from "@/components/section-card";
import { SourcesTooltip } from "@/components/sources-tooltip";
import type { Analysis, Requirement } from "@/domain/job-application/schemas";

const STATUS_TONE: Record<Requirement["status"], Tone> = {
  matched: "green",
  partial: "amber",
  missing: "red",
};

/** The groups of requirements, in the order the card shows them, each under its heading (F72). */
const GROUPS: { importance: Requirement["importance"]; heading: string }[] = [
  { importance: "must-have", heading: "Must-have" },
  { importance: "nice-to-have", heading: "Nice-to-have" },
];

/**
 * The fit/gap analysis: the must-haves, then the nice-to-haves, each group under its heading with
 * its own table; a group without requirements is left out. Each requirement shows its match and
 * note, its sources behind an 'i' (F12, F60, F72). `actions` go under the description: its
 * "Redo" and "Restart from here" (F79).
 */
export function AnalysisView({ analysis, actions }: { analysis: Analysis; actions?: ReactNode }) {
  const mustHaves = analysis.requirements.filter((r) => r.importance === "must-have");
  const matched = mustHaves.filter((r) => r.status === "matched").length;

  return (
    <SectionCard
      title="Fit/gap analysis"
      description={`${matched} of ${mustHaves.length} must-haves matched · ${analysis.model}`}
      contentClassName="space-y-3"
    >
      {actions}
      {GROUPS.map(({ importance, heading }) => {
        const requirements = analysis.requirements.filter((r) => r.importance === importance);
        if (requirements.length === 0) return null;
        return (
          <div key={importance} className="space-y-2">
            <h3 className="font-medium">{heading}</h3>
            <RequirementsTable label={heading} requirements={requirements} />
          </div>
        );
      })}
    </SectionCard>
  );
}

function RequirementsTable({ label, requirements }: { label: string; requirements: Requirement[] }) {
  return (
    /*
      The keyboard can reach the table, so it can scroll it sideways when it doesn't fit. Below
      512 px of width each requirement is a card with "Match:" and "Why:" labels instead of a
      row under the column headers, which are hidden then (decision 38).
    */
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className="@container overflow-x-auto rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <table className="w-full text-left text-sm @max-lg:block">
        <thead className="border-b text-muted-foreground @max-lg:hidden">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">Requirement</th>
            <th scope="col" className="py-2 pr-3 font-medium">Match</th>
            <th scope="col" className="py-2 font-medium">Why</th>
          </tr>
        </thead>
        <tbody className="@max-lg:block @max-lg:space-y-2">
          {requirements.map((r, i) => (
            <tr
              key={i}
              className="align-top @lg:border-b @lg:last:border-b-0 @max-lg:block @max-lg:space-y-1.5 @max-lg:rounded-lg @max-lg:border @max-lg:p-3"
            >
              {/* Each requirement heads its row, so a screen reader names it with the match and the note. */}
              <th scope="row" className="py-2 pr-3 font-normal @max-lg:block @max-lg:p-0">
                {r.text}
              </th>
              <td className="py-2 pr-3 @max-lg:block @max-lg:p-0">
                <span className="hidden text-muted-foreground @max-lg:inline">Match: </span>
                <StatusBadge tone={STATUS_TONE[r.status]}>{r.status}</StatusBadge>
              </td>
              <td className="py-2 @max-lg:block @max-lg:p-0">
                <span className="hidden text-muted-foreground @max-lg:inline">Why: </span>
                {r.note}
                {r.sources.length > 0 && <SourcesTooltip sources={r.sources} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
