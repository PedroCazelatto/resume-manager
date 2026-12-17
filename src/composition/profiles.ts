import { profilesDir } from "@/adapters/config";
import { createFsProfileRepository } from "@/adapters/fs/profile-repository";
import { filesChanged } from "@/composition/changes";
import type { ProfileRepository } from "@/ports/profile-repository";

/** The profiles, on the filesystem in PROFILES_DIR (Art. III.5, IV). */
export function profileRepository(): ProfileRepository {
  return tellingWrites(createFsProfileRepository(profilesDir()));
}

/**
 * The same repository, telling each write once it is done, so the open pages get the profile's
 * list of resumes again (F53).
 */
function tellingWrites(store: ProfileRepository): ProfileRepository {
  function told<A extends [slug: string, ...rest: unknown[]], R>(write: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
    return async (...args) => {
      const result = await write(...args);
      filesChanged(args[0]);
      return result;
    };
  }
  return {
    ...store,
    replaceProfileFile: told(store.replaceProfileFile),
    createApplication: told(store.createApplication),
    addApplicationFile: told(store.addApplicationFile),
    replaceApplicationFile: told(store.replaceApplicationFile),
    archiveApplicationFiles: told(store.archiveApplicationFiles),
    deleteApplication: told(store.deleteApplication),
    renameApplication: told(store.renameApplication),
  };
}
