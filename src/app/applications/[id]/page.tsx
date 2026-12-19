import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AnalysisView } from "@/components/analysis-view";
import { FileProblems } from "@/components/file-problems";
import { RedoButtons } from "@/components/redo-buttons";
import { ResumeTop } from "@/components/resume-top";
import { ResumeEditor } from "@/components/resume-editor";
import { ResumePageProvider, ResumePageView } from "@/components/resume-page-context";
import { ResumeStepsCard } from "@/components/resume-steps-card";
import { SectionCard } from "@/components/section-card";
import type { ActiveRun } from "@/components/use-active-run";
import { VerificationView } from "@/components/verification-view";
import { isApplicationId } from "@/domain/job-application/folder";
import { jobHeading } from "@/domain/job-application/job";
import { analysisSchema, jobSchema } from "@/domain/job-application/schemas";
import { languageName } from "@/domain/job-application/languages";
import { validateMarkdownFile, type FileError } from "@/domain/shared/markdown/validate";
import { contentYaml } from "@/domain/resume/edit";
import { renderResume } from "@/domain/resume/render";
import { resumeFileSchema } from "@/domain/resume/schema";
import { activeRun } from "@/domain/run/reconnect";
import { resumeCardSteps } from "@/domain/run/redo";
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
    <main className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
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

  // A "Verify again" or "Fix and verify again" that is working on this application, or waiting
  // for it, keeps the editor and the Verification card's button busy (F39, F68). Only the
  // selected profile's runs are looked at (Art. III.7).
  const runs = runRegistry().list(slug);
  const verifying = followed(activeRun(runs, id, "verification"));
  // Any run of the application keeps the redo buttons busy (F79).
  const busy = followed(activeRun(runs, id, "resume") ?? activeRun(runs, id, "verification"));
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
  // The steps' outputs, newest first: the Resume card with its steps (F79) and verification (once
  // there is a resume), the fit/gap analysis, then the posting, always open (F71). Each verification problem's 'i' lists the
  // files its line cites, so there is no Sources card.
  const outputs = (
    <>
      {analysis?.ok ? (
        <AnalysisView analysis={analysis.data} actions={<RedoButtons id={id} step="analysis" active={busy} />} />
      ) : (
        <p className="text-sm">The analysis has not been saved yet.</p>
      )}
      <SectionCard title="Job posting">
        <pre className="font-sans text-sm break-words whitespace-pre-wrap">{job.body}</pre>
      </SectionCard>
    </>
  );

  if (!resume?.ok || !template?.ok) {
    return (
      <div className="space-y-6">
        {header}
        {top}
        {outputs}
      </div>
    );
  }

  // One column: the status card, then the details or, after "View PDF", the PDF in their place
  // (F71). Both views stay mounted, so unsaved edits survive switching.
  return (
    <ResumePageProvider>
      <div className="space-y-6">
        {header}
        {top}
        <div className="relative">
          <ResumePageView view="details">
            <ResumeStepsCard
              id={id}
              active={busy}
              steps={resumeCardSteps(
                verification?.ok
                  ? {
                      reviewCurrent: verification.data.review?.current === true,
                      fixes: verification.data.fixes?.length ?? 0,
                      openFailures: verification.data.failures.filter((failure) => !failure.dismissed).length,
                    }
                  : null,
              )}
            />
            {verification?.ok && (
              <VerificationView id={id} verification={verification.data} resume={resume.data} active={verifying} />
            )}
            {outputs}
          </ResumePageView>
          <ResumePageView view="pdf">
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
          </ResumePageView>
        </div>
      </div>
    </ResumePageProvider>
  );
}

/** What the browser needs of a run to follow it; nothing else of the run is sent. */
function followed(run: RunSummary | null): ActiveRun | null {
  return run && { runId: run.runId, kind: run.kind };
}
