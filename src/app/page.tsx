import { Suspense } from "react";
import { FileProblems } from "@/components/file-problems";
import { ImpliedSkillsCard } from "@/components/implied-skills-card";
import { ProfilePicker } from "@/components/profile-picker";
import { profileRepository } from "@/composition/profiles";
import { impliedSkills } from "@/composition/runs";
import { readSelectedProfile } from "./profiles";
import { DEFAULT_TEMPLATE, templateRepository } from "../composition/templates";

// The home page is the main screen with no resume selected (F55): the profile's state and
// problems, the template's state, and the implied skills waiting for the user's decision (F63). The resumes are listed in the sidebar, and started from its
// "New resume" (F61). The one-time update of old applications is disabled (F56).
export default function Home() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      {/* Every page has an <h1>; the home page's is for screen readers only (decision 42). */}
      <h1 className="sr-only">Home</h1>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading profiles…</p>}>
        <ProfileSection />
      </Suspense>
    </main>
  );
}

async function ProfileSection() {
  const store = profileRepository();
  const { slugs, invalidNames } = await store.listProfiles();
  const selected = await readSelectedProfile(slugs);

  if (slugs.length === 0) {
    return (
      <p className="text-sm">
        No profiles found in <code className="font-mono">profiles/</code>. Copy{" "}
        <code className="font-mono">example-profiles/jane-doe</code> there, rename the folder and edit the files.
      </p>
    );
  }

  const [result, template, skills] = await Promise.all([
    selected ? store.loadProfile(selected) : null,
    templateRepository().loadTemplate(DEFAULT_TEMPLATE),
    selected ? impliedSkills.read(selected) : null,
  ]);

  return (
    <div className="space-y-6">
      {/* The sidebar holds the picker; the page shows it too while no profile is chosen (F35). */}
      {!selected && (
        <div className="max-w-64">
          <ProfilePicker slugs={slugs} selected={selected} />
        </div>
      )}
      {invalidNames.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Ignored folders (names must be lowercase kebab-case): {invalidNames.join(", ")}
        </p>
      )}
      {result && !result.ok && (
        <FileProblems
          title="This profile has problems"
          hint="Fix these files in your editor, then reload. Generation is blocked until the profile is valid."
          errors={result.errors}
        />
      )}
      {result?.ok && (
        <>
          <div className="space-y-1">
            <p className="text-sm">
              Profile of <strong>{result.profile.personal.data.name}</strong> is valid.
            </p>
            {template.ok && (
              <p className="text-sm text-muted-foreground">
                Template: {template.template.country}
                {template.template.maxPages ? ` · up to ${template.template.maxPages} page(s)` : ""}
              </p>
            )}
          </div>
          {!template.ok && (
            <FileProblems
              title="The resume template isn't ready"
              hint="Tailoring is blocked until it's fixed. You can still analyse postings."
              errors={[template.error]}
            />
          )}
          {skills?.ok && <ImpliedSkillsCard rows={skills.value.rows} files={skills.value.files} />}
        </>
      )}
    </div>
  );
}
