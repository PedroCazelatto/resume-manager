import { readFile } from "node:fs/promises";
import path from "node:path";
import { isCountryName, parseTemplate } from "@/domain/template/template";
import type { TemplateRepository } from "@/ports/template-repository";

export function createFsTemplateRepository(templatesDir: string): TemplateRepository {
  return {
    async loadTemplate(country) {
      if (!isCountryName(country)) throw new Error("Invalid template name");
      const file = `templates/${country}.html`;
      const html = await readFile(path.join(/* turbopackIgnore: true */ templatesDir, `${country}.html`), "utf8").catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code === "ENOENT") return null;
          throw error;
        },
      );
      if (html === null) return { ok: false, error: { file, problems: ["file is missing"] } };
      return parseTemplate(country, file, html);
    },
  };
}
