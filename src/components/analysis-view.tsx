import { StatusBadge, type Tone } from "@/components/status-badge";
import { SectionCard } from "@/components/section-card";
import { SourcesTooltip } from "@/components/sources-tooltip";
import type { Analysis, Requirement } from "@/domain/job-application/schemas";

const STATUS_TONE: Record<Requirement["status"], Tone> = {
  matched: "green",
  partial: "amber",
  missing: "red",
};

/** The fit/gap table: must-haves first, each with its match and note, its sources behind an 'i' (F12, F60). */
export function AnalysisView({ analysis }: { analysis: Analysis }) {
  const requirements = analysis.requirements.toSorted(
    (a, b) => Number(a.importance === "nice-to-have") - Number(b.importance === "nice-to-have"),
  );
  const mustHaves = requirements.filter((r) => r.importance === "must-have");
  const matched = mustHaves.filter((r) => r.status === "matched").length;

  return (
    <SectionCard
      title="Fit/gap analysis"
      description={`${matched} of ${mustHaves.length} must-haves matched · ${analysis.model}`}
      contentClassName="space-y-3"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">Requirement</th>
              <th scope="col" className="py-2 pr-3 font-medium">Match</th>
              <th scope="col" className="py-2 font-medium">Why</th>
            </tr>
          </thead>
          <tbody>
            {requirements.map((r, i) => (
              <tr key={i} className="border-b align-top last:border-b-0">
                {/* Each requirement heads its row, so a screen reader names it with the match and the note. */}
                <th scope="row" className="py-2 pr-3 font-normal">
                  {r.text}
                  <div className="text-xs text-muted-foreground">{r.importance}</div>
                </th>
                <td className="py-2 pr-3">
                  <StatusBadge tone={STATUS_TONE[r.status]}>{r.status}</StatusBadge>
                </td>
                <td className="py-2">
                  {r.note}
                  {r.sources.length > 0 && <SourcesTooltip sources={r.sources} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {analysis.keywords.length > 0 && (
        <p className="text-sm">
          <span className="text-muted-foreground">Keywords:</span> {analysis.keywords.join(", ")}
        </p>
      )}
    </SectionCard>
  );
}
