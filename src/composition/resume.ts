import { profileRepository } from "@/composition/profiles";
import { templateRepository } from "@/composition/templates";
import { createResumeReview } from "@/use-cases/job-application/resume-review";

/** Reviewing a resume, with the profiles and templates on the filesystem (Art. V.3). */
export const resumeReview = createResumeReview({ profiles: profileRepository, templates: templateRepository, now: () => new Date() });
