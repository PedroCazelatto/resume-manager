import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyExampleProfile } from "@/adapters/fs/example-profile.testing";
import { onFilesChanged } from "./changes";
import { profileRepository } from "./profiles";

// A scratch copy of the fictional profile (Art. III.5).
let dir: string;
const before = process.env.PROFILES_DIR;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "resume-changes-"));
  await copyExampleProfile(path.join(dir, "jane-doe"), { applications: true });
  process.env.PROFILES_DIR = dir;
});

afterEach(async () => {
  if (before === undefined) delete process.env.PROFILES_DIR;
  else process.env.PROFILES_DIR = before;
  await rm(dir, { recursive: true, force: true });
});

describe("profileRepository (F53)", () => {
  it("tells each write of a profile's files once it is done, so the open pages get the list again", async () => {
    const changed = vi.fn();
    const stop = onFilesChanged(changed);
    const store = profileRepository();
    const [id] = await store.listApplications("jane-doe");

    const job = await store.readApplicationFile("jane-doe", id, "job.md");
    expect(changed).not.toHaveBeenCalled();
    await store.replaceApplicationFile("jane-doe", id, "job.md", job!);
    expect(changed).toHaveBeenCalledWith("jane-doe");

    stop();
    changed.mockClear();
    await store.replaceApplicationFile("jane-doe", id, "job.md", job!);
    expect(changed).not.toHaveBeenCalled();
  });

  it("tells nothing when a write fails", async () => {
    const changed = vi.fn();
    const stop = onFilesChanged(changed);

    await expect(profileRepository().replaceApplicationFile("jane-doe", "no-such-application", "job.md", "x")).rejects.toThrow();

    expect(changed).not.toHaveBeenCalled();
    stop();
  });
});
