import Link from "next/link";
import { Suspense } from "react";
import { AddLinkDialog } from "@/components/add-link-dialog";
import { ProfilePicker } from "@/components/profile-picker";
import { ResumeList } from "@/components/resume-list";
import { ThemeToggle } from "@/components/theme-toggle";
import { profileRepository } from "@/composition/profiles";
import { readSelectedProfile } from "@/app/profiles";

/** The app's name; it links home. */
export function AppName() {
  return (
    <Link href="/" className="px-2 text-base font-semibold tracking-tight">
      Resume Manager
    </Link>
  );
}

/**
 * The sidebar of every page (F55): from top to bottom, the app's name, the selected profile,
 * the "Add link" button, the list of resumes, which scrolls on its own, and the dark-mode
 * toggle. On narrow screens it opens from the top bar's menu (F35).
 */
export function SidebarContent() {
  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <AppName />
      <Suspense fallback={null}>
        <SidebarProfile />
      </Suspense>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* The list reads the URL to highlight the resume shown, so it renders inside <Suspense>. */}
        <Suspense fallback={null}>
          <ResumeList />
        </Suspense>
      </div>
      <div>
        <ThemeToggle />
      </div>
    </div>
  );
}

/** The profile picker, then "Add link" once a valid profile is chosen (F03, F55). */
async function SidebarProfile() {
  const { slugs } = await profileRepository().listProfiles();
  if (slugs.length === 0) return null;
  const selected = await readSelectedProfile(slugs);
  // Links are added only to a valid profile, as before (F26).
  const valid = selected !== null && (await profileRepository().loadProfile(selected)).ok;
  return (
    <div className="space-y-4">
      <div className="space-y-1.5 px-2">
        <p className="text-xs font-medium text-muted-foreground">Profile</p>
        {/* A new key shows the selection again after it changes elsewhere. */}
        <ProfilePicker key={selected} slugs={slugs} selected={selected} />
      </div>
      {valid && <AddLinkDialog />}
    </div>
  );
}
