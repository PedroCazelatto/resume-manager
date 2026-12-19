"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CardAction, ResumeCard } from "@/domain/job-application/resume-list";
import { Icon } from "@/components/icon";
import { PasteDialog } from "@/components/paste-dialog";
import { useResumeList } from "@/components/resume-list-provider";
import { useResumePage } from "@/components/resume-page-context";
import { StatusBall } from "@/components/status-ball";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useActiveRun } from "@/components/use-active-run";
import { useNow } from "@/components/use-now";
import { enqueueRun, RunProgress, RunSteps, useRun } from "@/components/use-run";

/** What each action reads (F26, F55). */
const ACTION_LABELS: Record<CardAction, string> = {
  remove: "Remove link",
  cancel: "Cancel",
  "try-again": "Try again",
  paste: "Paste the text",
  "view-pdf": "View PDF",
  regenerate: "Regenerate",
};

interface Props {
  /** The application's ID, or the run's for a link that has no application yet. */
  id: string;
  by: "application" | "run";
  /** The card as the server read it, until the list has loaded in the browser. */
  initial: ResumeCard | null;
}

/**
 * The top of a resume's main screen (F55): its state, the progress of its run in memory (its
 * steps, timer, token counts, warnings, error and the X next to the running step, F30, F39,
 * F40, F48), and its actions side by side, the main one first and highlighted. Without a run in
 * memory it shows the state only. It follows a run that is fetching, waiting or running through
 * its stream, and reloads the page when the run ends (decision 6). A link waiting to fetch moves
 * to its application's page once that exists.
 */
export function ResumeTop({ id, by, initial }: Props) {
  const router = useRouter();
  const { list, refresh } = useResumeList();
  const listed = list?.find((card) => (by === "application" ? card.applicationId === id : card.runId === id));
  const card = list === null ? initial : (listed ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pasting, setPasting] = useState<ResumeCard | null>(null);

  const run = useRun();
  // The card's own steps tick while its run works and this page doesn't follow it yet (F59).
  const now = useNow(card?.active === true && !run.running);
  useActiveRun(run, card?.active && card.runId && card.kind ? { runId: card.runId, kind: card.kind } : null);

  // The link's fetch started and its application exists: the main screen shows that one.
  const applicationId = by === "run" ? card?.applicationId : undefined;
  useEffect(() => {
    if (applicationId !== undefined) router.replace(`/applications/${applicationId}`);
  }, [applicationId, router]);

  if (!card) {
    return by === "run" ? <p className="text-sm text-muted-foreground">This link is no longer in the list.</p> : null;
  }

  /** Sends a request about the resume; its error, if any, is shown under the actions. */
  async function send(url: string, method: "POST" | "DELETE"): Promise<boolean> {
    const response = await fetch(url, { method }).catch(() => null);
    if (!response?.ok) {
      const reply = (await response?.json().catch(() => null)) as { error?: string } | null | undefined;
      setProblem(reply?.error ?? (response ? `The server answered ${response.status}.` : "Can't reach the app."));
    }
    await refresh();
    return response?.ok === true;
  }

  async function act(current: ResumeCard, action: CardAction) {
    setProblem(null);
    if (action === "remove" || action === "cancel") {
      // A link of the fetch queue is removed; a waiting run, or an Indeed link that needs its text, is cancelled (F48, F26).
      const done = await send(`/api/runs/${current.runId}`, "DELETE");
      if (done && action === "remove") router.push("/");
    } else if (action === "try-again") {
      // "Try again" of the application's page, or of the run itself while it has no application (F19, F50).
      const reply = await enqueueRun(current.applicationId === undefined ? `/api/runs/${current.runId}` : `/api/applications/${current.applicationId}`, {});
      if ("error" in reply) setProblem(reply.error);
      await refresh();
    } else if (action === "regenerate" && current.applicationId !== undefined) {
      // Writes the resume and its verification again from the current profile, keeping the analysis (F64, F79).
      const reply = await enqueueRun(`/api/applications/${current.applicationId}/regenerate`, {});
      if ("error" in reply) setProblem(reply.error);
      await refresh();
    } else if (action === "paste") {
      setPasting(current);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3 text-sm">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <StatusBall tone={card.tone} pulse={card.state === "running"} />
          <span className="font-medium">{card.state}</span>
          {card.label && <Badge variant="outline">{card.label}</Badge>}
        </p>
        {/* Live from the run's stream while this page follows it; otherwise as the run left them (decision 5). */}
        {run.running ? (
          <RunProgress run={run} />
        ) : (
          card.steps.length > 0 && <RunSteps steps={card.steps} warnings={card.warnings} ended={!card.active} now={now} />
        )}
        {card.error && !run.running && <p className="text-destructive">{card.error}</p>}
        {run.error && run.running && (
          <p role="alert" className="text-destructive">
            {run.error}
          </p>
        )}
        {card.actions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {card.actions.map((action) => (
              <ActionButton key={action} card={card} action={action} main={action === card.main} act={act} />
            ))}
          </div>
        )}
        {problem && (
          <p role="alert" className="text-destructive">
            {problem}
          </p>
        )}
      </CardContent>
      <PasteDialog
        key={pasting?.key ?? ""}
        card={pasting}
        onClose={(sent) => {
          setPasting(null);
          if (sent) void refresh();
        }}
      />
    </Card>
  );
}

function ActionButton({
  card,
  action,
  main,
  act,
}: {
  card: ResumeCard;
  action: CardAction;
  main: boolean;
  act: (card: ResumeCard, action: CardAction) => void;
}) {
  const variant = main ? "default" : "outline";
  if (action === "view-pdf") return <ViewSwitch variant={variant} />;
  return (
    <Button variant={variant} size="sm" onClick={() => act(card, action)}>
      {(action === "remove" || action === "cancel") && <Icon name="x" />}
      {ACTION_LABELS[action]}
    </Button>
  );
}

/**
 * "View PDF" shows the PDF in place of the page's details, and then reads "Back to details" (F71).
 * It is offered for every done resume, whatever verification found (Art. VI.7, F66).
 */
function ViewSwitch({ variant }: { variant: "default" | "outline" }) {
  const { view, setView } = useResumePage();
  return (
    <Button variant={variant} size="sm" onClick={() => setView(view === "pdf" ? "details" : "pdf")}>
      {view === "pdf" ? "Back to details" : "View PDF"}
    </Button>
  );
}
