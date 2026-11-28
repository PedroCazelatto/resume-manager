import { profilesDir } from "@/adapters/config";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";

/** The profiles, on the filesystem in PROFILES_DIR (Art. III.5, IV). */
export function profileRepository() {
  return createFsProfileRepository(profilesDir());
}
