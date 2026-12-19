import type { ApplicationFile } from "../domain/job-application/folder";
import type { AssembleProfileResult } from "../domain/profile/profile";

// Where profiles and their applications are kept (Art. IV): the filesystem now
// (src/adapters/fs/profile-repository.ts). Every method stays inside the profile it names (Art. III.7).

export interface ProfileList {
  slugs: string[];
  /** Folders in the profiles folder that are not used because their name isn't kebab-case. */
  invalidNames: string[];
}

export interface ProfileRepository {
  listProfiles(): Promise<ProfileList>;
  /** Reads and validates one profile. Never touches another profile's folder (Art. III.7). */
  loadProfile(slug: string): Promise<AssembleProfileResult>;
  /**
   * Replaces one file of the profile atomically (Art. IV.8). `file` is relative to the profile
   * folder and must be part of the profile layout, so applications/ and imports/ are out of
   * reach. Only for changes the user confirmed in the UI. Fails if the file doesn't exist.
   */
  replaceProfileFile(slug: string, file: string, content: string): Promise<void>;
  /**
   * Creates applications/<id>/ in the profile, `id` being a new application's UUID, and writes
   * the files (F25, F50). Fails when the folder exists: nothing is overwritten (Art. IV.8).
   */
  createApplication(slug: string, id: string, files: Partial<Record<ApplicationFile, string>>): Promise<void>;
  /**
   * The IDs of the profile's saved applications, sorted: the folders of applications/ with a
   * valid application name, a UUID or an older dated name (F50). Symlinks are not followed (Art. III.7).
   */
  listApplications(slug: string): Promise<string[]>;
  /** One file of an application, or null when it doesn't exist. */
  readApplicationFile(slug: string, id: string, file: ApplicationFile): Promise<string | null>;
  /** Adds a file to an application. Fails if it already exists: nothing is overwritten (Art. IV.8). */
  addApplicationFile(slug: string, id: string, file: ApplicationFile, content: string): Promise<void>;
  /**
   * Replaces a file of an application atomically (Art. IV.8). Only for changes the user asked
   * for in the UI, or a run updating the files it has just written. Fails if the file doesn't exist.
   */
  replaceApplicationFile(slug: string, id: string, file: ApplicationFile, content: string): Promise<void>;
  /**
   * Moves `files` of an application, those that exist, into its next archive/<NN>/ folder (two
   * digits, from 01), each with one rename, so nothing is overwritten or deleted (Art. IV.8): what
   * a redone step does just before it writes the files it replaces (Art. VI, F64, F79).
   * applications/, the folder and archive/ must be real folders of the profile: a symlink is
   * refused (Art. III.7). Answers the archive folder's name.
   */
  archiveApplicationFiles(slug: string, id: string, files: readonly ApplicationFile[]): Promise<string>;
  /**
   * Deletes an application's folder with everything in it. Only after the user's confirmation in
   * the UI (Art. IV.8): the X on a link being fetched, or the confirmed update of old applications
   * (F50). The folder and applications/ must be real folders of the profile: a symlink, which
   * could lead into another profile, is refused (Art. III.7).
   */
  deleteApplication(slug: string, id: string): Promise<void>;
  /**
   * Renames an application's folder to `to`, a new application's UUID, with everything in it,
   * its archive/ included. One `rename` of the folder, so it is atomic (Art. IV.8). Only after the
   * user confirmed the update of old applications (F50). Fails when `to` exists; symlinks are
   * refused as for `deleteApplication` (Art. III.7).
   */
  renameApplication(slug: string, from: string, to: string): Promise<void>;
}
