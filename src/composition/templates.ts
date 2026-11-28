import { templatesDir } from "@/adapters/config";
import { createFsTemplateRepository } from "@/adapters/fs/template-repository";

/** Every resume uses the Ireland template for now (backlog F11). */
export const DEFAULT_TEMPLATE = "ireland";

export function templateRepository() {
  return createFsTemplateRepository(templatesDir());
}
