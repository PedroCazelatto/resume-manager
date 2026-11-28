import type { ParseTemplateResult } from "../domain/template/template";

// Where the country templates are kept (Art. VII): templates/<country>.html on the filesystem
// now (src/adapters/fs/template-repository.ts).

export interface TemplateRepository {
  /** Reads and checks templates/<country>.html (Art. VII). A missing file is a problem, not a fallback. */
  loadTemplate(country: string): Promise<ParseTemplateResult>;
}
