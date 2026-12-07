import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FileProblems } from "@/components/file-problems";
import { ProfileView } from "@/components/profile-view";
import { profilePage } from "@/domain/profile/view";
import { profileRepository } from "@/composition/profiles";
import { readSelectedProfile } from "@/app/profiles";

export const metadata: Metadata = { title: "Profile" };

// The selected profile, read-only (F58). The profile is the one in the `profile` cookie, never
// one in the URL (decision 1), and only its files are read (Art. III.7). Nothing here writes.
export default function ProfilePage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading the profile…</p>}>
        <SelectedProfile />
      </Suspense>
    </main>
  );
}

async function SelectedProfile() {
  const store = profileRepository();
  const selected = await readSelectedProfile((await store.listProfiles()).slugs);
  // With no profile chosen, the home page says what to do.
  if (!selected) redirect("/");
  const page = profilePage(selected, await store.loadProfile(selected));
  if (page.ok) return <ProfileView view={page.view} />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight break-words">{page.heading}</h1>
      <FileProblems
        title="This profile has problems"
        hint="Fix these files in your editor, then reload. Generation is blocked until the profile is valid."
        errors={page.errors}
      />
    </div>
  );
}
