import { AddLinkDialog } from "@/components/add-link-dialog";
import { ProfilePicker } from "@/components/profile-picker";
import { ViewProfileLink } from "@/components/view-profile-link";
import { profileRepository } from "@/composition/profiles";
import { readSelectedProfile } from "@/app/profiles";

/** The profile picker, "View profile" once a profile is chosen, then "Add link" once it is valid (F03, F55, F58). */
export async function SidebarProfile() {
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
        {selected !== null && <ViewProfileLink />}
      </div>
      {valid && <AddLinkDialog />}
    </div>
  );
}
