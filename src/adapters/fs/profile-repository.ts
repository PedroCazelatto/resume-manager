import { randomUUID } from "node:crypto";
import { access, link, lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isApplicationId, isUuidApplicationId, nextArchiveFolder, type ApplicationFile } from "@/domain/job-application/folder";
import { assembleProfile, isProfileSlug, isSkippedProfilePath, type SourceFile } from "@/domain/profile/profile";
import { profileFileKind, type ProfileFileError } from "@/domain/profile/validate";
import type { ProfileRepository } from "@/ports/profile-repository";

/** The files a redone step may move into the archive (Art. IV.3, VI). */
const ARCHIVABLE: ReadonlySet<ApplicationFile> = new Set(["analysis.md", "resume.md", "verification.md"]);

export function createFsProfileRepository(profilesDir: string): ProfileRepository {
  function profileFolder(slug: string): string {
    if (!isProfileSlug(slug)) throw new Error("Invalid profile name");
    // The profiles folder is only known at runtime. turbopackIgnore stops the build from
    // tracing these paths and copying profiles/ into the output (Art. III.3).
    return path.join(/* turbopackIgnore: true */ profilesDir, slug);
  }

  function applicationFolder(slug: string, id: string): string {
    if (!isApplicationId(id)) throw new Error("Invalid application name");
    return path.join(/* turbopackIgnore: true */ profileFolder(slug), "applications", id);
  }

  /**
   * An application's folder, once applications/ and the folder itself are known to be real folders,
   * not symlinks, so nothing outside the profile is reached (Art. III.7).
   */
  async function realApplicationFolder(slug: string, id: string): Promise<string> {
    const folder = applicationFolder(slug, id);
    for (const part of [path.dirname(folder), folder]) {
      const stats = await lstat(part).catch(() => null);
      if (!stats?.isDirectory()) throw new Error(`Application ${id} doesn't exist`);
    }
    return folder;
  }

  return {
    async listProfiles() {
      const entries = await readdir(profilesDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      const folders = entries
        .filter((e) => e.isDirectory() && !e.name.startsWith("."))
        .map((e) => e.name)
        .sort();
      return {
        slugs: folders.filter(isProfileSlug),
        invalidNames: folders.filter((name) => !isProfileSlug(name)),
      };
    },

    async loadProfile(slug) {
      const { sources, unsupported } = await readProfileFolder(profileFolder(slug));
      const result = assembleProfile(sources);
      if (unsupported.length === 0) return result;

      const errors: ProfileFileError[] = [
        ...(result.ok ? [] : result.errors),
        ...unsupported.map((file) => ({ file, problems: ["only regular files and folders are supported"] })),
      ];
      return { ok: false, errors: errors.sort((a, b) => a.file.localeCompare(b.file)) };
    },

    async replaceProfileFile(slug, file, content) {
      const folder = profileFolder(slug);
      if (!profileFileKind(file) || isSkippedProfilePath(file)) throw new Error("Not a profile file");
      // Each part must be a real folder or file: a symlink could lead into another profile (Art. III.7).
      const parts = file.split("/");
      for (let depth = 1; depth <= parts.length; depth++) {
        const stats = await lstat(path.join(/* turbopackIgnore: true */ folder, ...parts.slice(0, depth))).catch(() => null);
        if (!(depth < parts.length ? stats?.isDirectory() : stats?.isFile())) throw new Error(`${file} doesn't exist`);
      }
      await writeFileAtomic(path.join(/* turbopackIgnore: true */ folder, ...parts), content);
    },

    async createApplication(slug, id, files) {
      if (!isUuidApplicationId(id)) throw new Error("Invalid application name");
      const applications = path.join(/* turbopackIgnore: true */ profileFolder(slug), "applications");
      await mkdir(applications, { recursive: true });
      const folder = path.join(/* turbopackIgnore: true */ applications, id);
      try {
        // mkdir fails when the folder exists, so two applications never share a folder.
        await mkdir(folder);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error(`Application ${id} already exists`);
        throw error;
      }
      for (const [file, content] of Object.entries(files)) {
        await writeFileAtomic(path.join(/* turbopackIgnore: true */ folder, file), content);
      }
    },

    async listApplications(slug) {
      const applications = path.join(/* turbopackIgnore: true */ profileFolder(slug), "applications");
      const entries = await readdir(applications, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      return entries
        .filter((entry) => entry.isDirectory() && isApplicationId(entry.name))
        .map((entry) => entry.name)
        .sort();
    },

    async readApplicationFile(slug, id, file) {
      const full = path.join(/* turbopackIgnore: true */ applicationFolder(slug, id), file);
      return readFile(full, "utf8").catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
    },

    async addApplicationFile(slug, id, file, content) {
      const folder = applicationFolder(slug, id);
      const target = path.join(/* turbopackIgnore: true */ folder, file);
      const temp = path.join(/* turbopackIgnore: true */ folder, `.${file}.${randomUUID()}.tmp`);
      try {
        await writeFile(temp, content, { flag: "wx" });
        // link fails when the target exists, so the file appears complete or not at all.
        await link(temp, target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error(`${file} already exists in ${id}`);
        throw error;
      } finally {
        await rm(temp, { force: true });
      }
    },

    async replaceApplicationFile(slug, id, file, content) {
      const target = path.join(/* turbopackIgnore: true */ applicationFolder(slug, id), file);
      await access(target).catch(() => {
        throw new Error(`${file} doesn't exist in ${id}`);
      });
      await writeFileAtomic(target, content);
    },

    async archiveApplicationFiles(slug, id, files) {
      // job.md is the posting, never archived; nothing else is an application's file.
      const unknown = files.find((file) => !ARCHIVABLE.has(file));
      if (unknown !== undefined) throw new Error(`${unknown} can't be archived`);
      const folder = await realApplicationFolder(slug, id);
      const archive = path.join(/* turbopackIgnore: true */ folder, "archive");
      const stats = await lstat(archive).catch(() => null);
      if (stats === null) await mkdir(archive);
      else if (!stats.isDirectory()) throw new Error(`archive/ of ${id} isn't a folder`);
      const name = nextArchiveFolder(await readdir(archive));
      const target = path.join(/* turbopackIgnore: true */ archive, name);
      // mkdir without `recursive` fails when the folder exists: nothing archived is overwritten.
      await mkdir(target);
      for (const file of files) {
        await rename(path.join(/* turbopackIgnore: true */ folder, file), path.join(/* turbopackIgnore: true */ target, file)).catch(
          (error: NodeJS.ErrnoException) => {
            if (error.code !== "ENOENT") throw error;
          },
        );
      }
      return name;
    },

    async deleteApplication(slug, id) {
      await rm(await realApplicationFolder(slug, id), { recursive: true });
    },

    async renameApplication(slug, from, to) {
      if (!isUuidApplicationId(to)) throw new Error("Invalid application name");
      const folder = await realApplicationFolder(slug, from);
      const target = path.join(/* turbopackIgnore: true */ path.dirname(folder), to);
      // rename would replace an empty folder, so the new name must be free.
      if (await lstat(target).then(() => true, () => false)) throw new Error(`Application ${to} already exists`);
      await rename(folder, target);
    },
  };
}

/** Writes a temp file next to the target, then renames it into place (Art. IV.8). */
async function writeFileAtomic(file: string, content: string): Promise<void> {
  const temp = path.join(/* turbopackIgnore: true */ path.dirname(file), `.${path.basename(file)}.${randomUUID()}.tmp`);
  try {
    await writeFile(temp, content, { flag: "wx" });
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

async function readProfileFolder(root: string): Promise<{ sources: SourceFile[]; unsupported: string[] }> {
  const sources: SourceFile[] = [];
  const unsupported: string[] = [];

  async function walk(dir: string, prefix: string): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = prefix + entry.name;
      if (isSkippedProfilePath(file)) continue;
      const full = path.join(/* turbopackIgnore: true */ dir, entry.name);
      if (entry.isDirectory()) await walk(full, `${file}/`);
      // Symlinks are not followed: they could point into another profile (Art. III.7).
      else if (entry.isFile()) sources.push({ file, source: await readFile(full, "utf8") });
      else unsupported.push(file);
    }
  }

  await walk(root, "");
  return { sources, unsupported };
}
