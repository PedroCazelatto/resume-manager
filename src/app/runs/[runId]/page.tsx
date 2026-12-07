import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ResumeTop } from "@/components/resume-top";
import { readHome } from "@/composition/runs";
import { profileRepository } from "@/composition/profiles";
import { readSelectedProfile } from "@/app/profiles";
import { runTitle } from "@/app/titles";

export async function generateMetadata(props: PageProps<"/runs/[runId]">): Promise<Metadata> {
  return { title: await runTitle((await props.params).runId) };
}

/**
 * The main screen of a link that has no application yet, a link waiting to fetch (F55): its
 * progress and "Remove link". Once its fetch starts and its application exists, the
 * application's page is shown instead. Only the selected profile's runs are looked at
 * (Art. III.7); the run's ID may be in the URL, the profile never is (decision 1).
 */
export default function RunPage(props: PageProps<"/runs/[runId]">) {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <Run params={props.params} />
      </Suspense>
    </main>
  );
}

async function Run({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const slug = await readSelectedProfile((await profileRepository().listProfiles()).slugs);
  if (!slug) return <p className="text-sm">Choose a profile first.</p>;

  const { runs, list } = await readHome(slug);
  const run = runs.find((r) => r.runId === runId);
  if (!run) notFound();
  if (run.applicationId !== undefined) redirect(`/applications/${run.applicationId}`);
  const card = list.find((c) => c.runId === runId) ?? null;

  return (
    <div className="space-y-6">
      <header>
        {/* The posting's page is untrusted (Art. II.7): its link is shown as text. */}
        <h1 className="text-2xl font-semibold tracking-tight break-all">{run.title ?? run.url ?? runId}</h1>
      </header>
      <ResumeTop id={runId} by="run" initial={card} />
    </div>
  );
}
