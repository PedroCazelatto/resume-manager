import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnalysisView } from "@/components/analysis-view";
import { FileProblems } from "@/components/file-problems";
import { ResumeTop } from "@/components/resume-top";
import { ResumeEditor } from "@/components/resume-editor";
import { ResumeEditingProvider } from "@/components/resume-editing";
import { SourceList } from "@/components/source-list";
import type { ActiveRun } from "@/components/use-active-run";
import { Card, CardContent } from "@/components/ui/card";
import { VerificationView } from "@/components/verification-view";
import { isApplicationId } from "@/domain/job-application/folder";
import { jobHeading } from "@/domain/job-application/job";
import { analysisSchema, jobSchema } from "@/domain/job-application/schemas";
import { languageName } from "@/domain/job-application/languages";
import { validateMarkdownFile, type FileError } from "@/domain/shared/markdown/validate";
import { listProfileFiles } from "@/domain/profile/profile";
import { contentYaml } from "@/domain/resume/edit";
import { renderResume } from "@/domain/resume/render";
import { resumeFileSchema } from "@/domain/resume/schema";
import { citedFileTexts, listSourcedItems } from "@/domain/resume/sources";
import { activeRun } from "@/domain/run/reconnect";
import { verificationSchema } from "@/domain/verification/schema";
import { readHome } from "@/composition/runs";
import { profileRepository } from "@/composition/profiles";
import { readSelectedProfile } from "@/app/profiles";
import { runRegistry } from "@/composition/runs";
import type { RunSummary } from "@/use-cases/runs/registry";
import { templateRepository } from "@/composition/templates";
import { applicationTitle } from "@/app/titles";

export async function generateMetadata(props: PageProps<"/applications/[id]">): Promise<Metadata> {
  return { title: await applicationTitle((await props.params).id) };
}

export default function ApplicationPage(props: PageProps<"/applications/[id]">) {
  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading application…</p>}>
        <Application params={props.params} />
      </Suspense>
    </main>
  );
}

async function Application({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isApplicationId(id)) notFound();

  // Applications are always read from the selected profile (Art. III.7).
  const store = profileRepository();
  const slug = await readSelectedProfile((await store.listProfiles()).slugs);
  if (!slug) return <p className="text-sm">Choose a profile on the home page first.</p>;

  const [jobSource, analysisSource, resumeSource, verificationSource] = await Promise.all([
    store.readApplicationFile(slug, id, "job.md"),
    store.readApplicationFile(slug, id, "analysis.md"),
    store.readApplicationFile(slug, id, "resume.md"),
    store.readApplicationFile(slug, id, "verification.md"),
  ]);
  if (jobSource === null) notFound();

  const job = validateMarkdownFile(jobSchema, "job.md", jobSource);
  const analysis = analysisSource === null ? null : validateMarkdownFile(analysisSchema, "analysis.md", analysisSource);
  const resume = resumeSource === null ? null : validateMarkdownFile(resumeFileSchema, "resume.md", resumeSource);
  const verification =
    verificationSource === null ? null : validateMarkdownFile(verificationSchema, "verification.md", verificationSource);
  const template = resume?.ok ? await templateRepository().loadTemplate(resume.data.template) : null;
  const errors: FileError[] = [
    ...[job, analysis, resume, verification].flatMap((file) => (file && !file.ok ? [file.error] : [])),
    ...(template && !template.ok ? [template.error] : []),
  ];
  if (errors.length > 0) {
    return (
      <FileProblems
        title="This application has problems"
        hint={`Fix these files in applications/${id}/, then reload.`}
        errors={errors}
      />
    );
  }
  if (!job.ok) return null;

  // Only the files this resume's items cite reach the browser (F18). Its implied skills are
  // decided on the home page (F63).
  const sourcedItems = resume?.ok ? listSourcedItems(resume.data) : [];
  const profile = resume?.ok ? await store.loadProfile(slug) : null;
  const citedFiles =
    resume?.ok && profile?.ok
      ? citedFileTexts(sourcedItems, listProfileFiles(profile.profile))
      : null;

  // A "Verify again" or "Fix and verify again" that is working on this application, or waiting
  // for it, keeps the editor and the Verification card's button busy (F39, F68). Only the selected profile's runs are looked at (Art. III.7).
  const runs = runRegistry().list(slug);
  const verifying = followed(activeRun(runs, id, "verification"));
  // The top of the page: the resume's state, its run's progress and its actions, as its card
  // in the sidebar says them (F55).
  const card = (await readHome(slug)).list.find((c) => c.applicationId === id) ?? null;
  const top = <ResumeTop id={id} by="application" initial={card} />;

  const header = (
    <header className="space-y-1">
      {/* The title or the company may be unknown (F46); the link names the job then. */}
      <h1 className="text-2xl font-semibold tracking-tight break-words">
        {jobHeading(job.data, id)}
      </h1>
      <p className="text-sm text-muted-foreground">
        {[job.data.location, job.data.language && languageName(job.data.language)].filter(Boolean).join(" · ")}
      </p>
    </header>
  );
  const details = (
    <>
      {analysis?.ok ? (
        <AnalysisView analysis={analysis.data} />
      ) : (
        <p className="text-sm">The analysis has not been saved yet.</p>
      )}
      <Card>
        <CardContent>
          <details className="text-sm">
            <summary className="cursor-pointer text-base font-medium">Job posting</summary>
            <pre className="mt-3 font-sans break-words whitespace-pre-wrap">{job.body}</pre>
          </details>
        </CardContent>
      </Card>
    </>
  );

  if (!resume?.ok || !template?.ok) {
    return (
      <div className="max-w-3xl space-y-6">
        {header}
        {top}
        {details}
      </div>
    );
  }

  // Two columns on wide screens: the resume stays in view on the left, the rest scrolls on the right (F35).
  return (
    <div className="space-y-6">
      {header}
      {top}
      {/* The editor tells the Verification card's button about unsaved changes (F68). */}
      <ResumeEditingProvider>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
          <div className="xl:sticky xl:top-8 xl:max-h-[calc(100svh-4rem)] xl:overflow-y-auto xl:[scrollbar-gutter:stable]">
            <ResumeEditor
              // A new key resets the editor when the saved file changes.
              key={resumeSource}
              id={id}
              yaml={contentYaml(resume.data)}
              html={renderResume(template.template, {
                content: resume.data,
                language: resume.data.language,
                inferences: resume.data.inferences,
              })}
              maxPages={template.template.maxPages}
              active={verifying}
            />
          </div>
          <div className="space-y-6">
            {verification?.ok && <VerificationView id={id} verification={verification.data} active={verifying} />}
            <SourceList items={sourcedItems} files={citedFiles} />
            {details}
          </div>
        </div>
      </ResumeEditingProvider>
    </div>
  );
}

/** What the browser needs of a run to follow it; nothing else of the run is sent. */
function followed(run: RunSummary | null): ActiveRun | null {
  return run && { runId: run.runId, kind: run.kind };
}
