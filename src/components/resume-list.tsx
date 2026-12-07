"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { ResumeCard } from "@/domain/job-application/resume-list";
import { Icon } from "@/components/icon";
import { useResumeList } from "@/components/resume-list-provider";
import { StatusBall } from "@/components/status-ball";
import { useNow } from "@/components/use-now";
import { totalSeconds } from "@/domain/run/timing";
import { Button } from "@/components/ui/button";
import { cn, formatElapsed } from "@/lib/utils";

/** Where a card opens its resume: its application's page, or its run's while it has none (F55). */
export function cardHref(card: Pick<ResumeCard, "applicationId" | "runId" | "key">): string {
  return card.applicationId === undefined ? `/runs/${card.runId ?? card.key}` : `/applications/${card.applicationId}`;
}

/**
 * The sidebar's list of the selected profile's resumes, one card each (F55): the status ball,
 * the job's title (or its link), the company and the state. Clicking a card opens its resume on
 * the main screen; the card shown there is highlighted. Only a link waiting to fetch has a
 * button, the X that removes it. It reads the URL, so it renders inside `<Suspense>`.
 */
export function ResumeList() {
  const { list, refresh } = useResumeList();
  const pathname = usePathname();
  const [problem, setProblem] = useState<{ key: string; error: string } | null>(null);
  // The totals tick while a run works (F59).
  const now = useNow(list?.some((card) => card.active) ?? false);

  if (list === null) return <p className="px-2 text-sm text-muted-foreground">Loading resumes…</p>;
  if (list.length === 0) return <p className="px-2 text-sm text-muted-foreground">No resumes yet.</p>;

  async function remove(card: ResumeCard) {
    setProblem(null);
    const response = await fetch(`/api/runs/${card.runId}`, { method: "DELETE" }).catch(() => null);
    if (!response?.ok) {
      const reply = (await response?.json().catch(() => null)) as { error?: string } | null | undefined;
      setProblem({ key: card.key, error: reply?.error ?? (response ? `The server answered ${response.status}.` : "Can't reach the app.") });
    }
    await refresh();
  }

  return (
    <ul className="space-y-2">
      {list.map((card) => {
        const href = cardHref(card);
        const current = pathname === href;
        const name = card.title ?? card.url ?? card.applicationId ?? card.key;
        const total = totalSeconds(card.steps, now);
        return (
          <li key={card.key}>
            <div
              className={cn(
                "relative flex items-start gap-2.5 rounded-lg border bg-card p-2.5 text-sm text-card-foreground transition-colors hover:bg-sidebar-accent",
                current && "border-sidebar-primary/40 bg-sidebar-primary/10 hover:bg-sidebar-primary/15",
              )}
            >
              <StatusBall tone={card.tone} pulse={card.state === "running"} className="mt-1.5" />
              <div className="min-w-0 flex-1 space-y-0.5">
                {/* The whole card is the link, through this one's overlay. */}
                <Link
                  href={href}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "block font-medium after:absolute after:inset-0 after:rounded-lg",
                    card.title === undefined ? "break-all" : "break-words",
                    current && "text-sidebar-primary",
                  )}
                >
                  {name}
                </Link>
                {card.company && <p className="text-xs break-words text-muted-foreground">{card.company}</p>}
                <p className="text-xs text-muted-foreground">{card.state}</p>
                {total !== null && <p className="text-xs text-muted-foreground tabular-nums">{formatElapsed(total)}</p>}
                {problem?.key === card.key && (
                  <p role="alert" className="text-xs text-destructive">
                    {problem.error}
                  </p>
                )}
              </div>
              {card.state === "waiting to fetch" && card.actions.includes("remove") && (
                <Button variant="outline" size="icon-xs" aria-label="Remove link" className="relative z-10" onClick={() => remove(card)}>
                  <Icon name="x" />
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
