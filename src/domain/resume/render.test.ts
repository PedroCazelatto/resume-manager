import { describe, expect, it } from "vitest";
import irelandHtml from "../../../templates/ireland.html?raw";
import { parseTemplate, type ResumeTemplate } from "../template/template";
import { resumeFixture } from "./fixture.testing";
import { formatDate, renderResume } from "./render";
import { resumeFileSchema, type Inference, type ResumeContent } from "./schema";

function template(layout: string): ResumeTemplate {
  const result = parseTemplate("test", "templates/test.html", `<script type="text/markdown" id="rules">r</script>${layout}`);
  if (!result.ok) throw new Error(result.error.problems.join("; "));
  return result.template;
}

const inference = (skill: string, status: Inference["status"]): Inference => ({
  skill,
  sources: ["experience/2023-01-acme-senior-developer.md"],
  reason: "Deployed services to Amazon EKS.",
  status,
});

describe("renderResume", () => {
  it("fills placeholders and formats dates in the resume's language", () => {
    const html = renderResume(
      template("<h1>{{name}}</h1>{{#each experience}}<p>{{company}} — {{date start}} – {{date end}}</p>{{/each}}"),
      { content: resumeFixture(), language: "en", inferences: [] },
    );

    expect(html).toBe("<h1>Jane Doe</h1><p>Acme — Jan 2023 – Present</p>");
  });

  it("can show years only", () => {
    const html = renderResume(template("{{#each education}}{{date start 'year'}}–{{date end 'year'}}{{/each}}"), {
      content: resumeFixture(),
      language: "en",
      inferences: [],
    });

    expect(html).toBe("2015–2018");
  });

  it("escapes content so it can't inject markup", () => {
    const content = { ...resumeFixture(), name: '<img src=x onerror="alert(1)">' };

    const html = renderResume(template("<h1>{{name}}</h1>"), { content, language: "en", inferences: [] });

    expect(html).toBe("<h1>&lt;img src&#x3D;x onerror&#x3D;&quot;alert(1)&quot;&gt;</h1>");
  });

  it.each([
    ["pending", "TypeScript, Python"],
    ["rejected", "TypeScript, Python"],
    ["approved", "TypeScript, Python, Kubernetes"],
  ] as const)("shows an implied skill only once approved (%s)", (status, expected) => {
    const html = renderResume(
      template("{{#each skills}}{{#each items}}{{this}}{{#unless @last}}, {{/unless}}{{/each}}{{/each}}"),
      { content: resumeFixture(), language: "en", inferences: [inference("Kubernetes", status)] },
    );

    expect(html).toBe(expected);
  });

  it("drops a skill group left empty by hidden inferences", () => {
    const content = { ...resumeFixture(), skills: [{ category: "Cloud", items: ["Kubernetes"] }] };

    const html = renderResume(template("{{#each skills}}[{{category}}]{{/each}}"), {
      content,
      language: "en",
      inferences: [inference("kubernetes", "pending")],
    });

    expect(html).toBe("");
  });

  it("gives the template each link's text and kind, and a comparison helper (F70)", () => {
    const fixture = resumeFixture();
    const content = {
      ...fixture,
      contact: {
        ...fixture.contact,
        links: [
          { label: "LinkedIn", url: "https://www.linkedin.com/in/jane-doe/" },
          { label: "GitHub", url: "https://github.com/jane-doe" },
          ...fixture.contact.links,
        ],
      },
    };

    const html = renderResume(
      template('{{#each contact.links}}[{{linkKind url}} {{linkText url}}{{#if (eq (linkKind url) "github")}} *{{/if}}]{{/each}}'),
      { content, language: "en", inferences: [] },
    );

    expect(html).toBe("[linkedin linkedin.com/in/jane-doe][github github.com/jane-doe *][other jane-doe.example.com]");
  });

  it("escapes a link's text (F70)", () => {
    const fixture = resumeFixture();
    const content = {
      ...fixture,
      contact: { ...fixture.contact, links: [{ label: "Work", url: "https://example.com/?a=1&b=<2>" }] },
    };

    const html = renderResume(template("{{#each contact.links}}{{linkText url}}{{/each}}"), {
      content,
      language: "en",
      inferences: [],
    });

    expect(html).toBe("example.com/?a&#x3D;1&amp;b&#x3D;&lt;2&gt;");
  });

  it("still opens and renders an older resume written in another language as it is (F51)", () => {
    const fixture = resumeFixture();
    const older = resumeFileSchema.parse({
      ...fixture,
      labels: { ...fixture.labels, experience: "Experiência profissional", present: "Atual" },
      generated_at: "2026-11-10T10:05:00.000Z",
      model: "fake-model",
      template: "ireland",
      language: "pt",
      status: "ready",
      inferences: [],
    });

    const html = renderResume(
      template('<html lang="{{language}}"><h2>{{labels.experience}}</h2>{{#each experience}}{{date start}} – {{date end}}{{/each}}</html>'),
      { content: older, language: older.language, inferences: older.inferences },
    );

    expect(html).toMatch(/^<html lang="pt"><h2>Experiência profissional<\/h2>jan.* 2023 – Atual<\/html>$/i);
  });
});

describe("the Ireland template's header links (F70)", () => {
  const parsed = parseTemplate("ireland", "templates/ireland.html", irelandHtml);
  if (!parsed.ok) throw new Error(parsed.error.problems.join("; "));
  const ireland = parsed.template;

  // Each icon is a Phosphor icon, regular weight, told apart by the start of its path.
  const ICONS: Record<string, string> = { "M216,24H40": "LinkedinLogo", "M208.31,75.68": "GithubLogo", "M240,88.23": "Link" };
  const SVG = /<svg viewBox="0 0 256 256" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="([^"]+)"\/><\/svg>/g;

  /** The header's line of links, each icon written as its name, e.g. `[GithubLogo]`. */
  function linksLine(links: ResumeContent["contact"]["links"]): string | undefined {
    const fixture = resumeFixture();
    const html = renderResume(ireland, {
      content: { ...fixture, contact: { ...fixture.contact, links } },
      language: "en",
      inferences: [],
    });
    const header = /<header>[\s\S]*<\/header>/.exec(html)?.[0] ?? "";
    const line = /<p><a [\s\S]*?<\/p>/.exec(header)?.[0];
    return line?.replace(SVG, (_, d: string) => {
      const icon = Object.entries(ICONS).find(([start]) => d.startsWith(start));
      return `[${icon?.[1] ?? "unknown icon"}]`;
    });
  }

  const link = (url: string) => `<a href="${url}" target="_blank" rel="noopener noreferrer">`;

  it("shows each link as a link, with its icon and its text without scheme, www. or trailing /", () => {
    const line = linksLine([
      { label: "LinkedIn", url: "https://www.linkedin.com/in/jane-doe/" },
      { label: "GitHub", url: "https://github.com/jane-doe" },
      ...resumeFixture().contact.links,
    ]);

    expect(line).toBe(
      `<p>${link("https://www.linkedin.com/in/jane-doe/")}[LinkedinLogo]linkedin.com/in/jane-doe</a>` +
        ` | ${link("https://github.com/jane-doe")}[GithubLogo]github.com/jane-doe</a>` +
        ` | ${link("https://jane-doe.example.com")}[Link]jane-doe.example.com</a></p>`,
    );
  });

  it("picks the icon by the link's host, not its label", () => {
    const line = linksLine([
      { label: "LinkedIn", url: "https://notlinkedin.com/in/jane-doe" },
      { label: "Code", url: "http://www.github.com/jane-doe" },
    ]);

    expect(line).toBe(
      `<p>${link("https://notlinkedin.com/in/jane-doe")}[Link]notlinkedin.com/in/jane-doe</a>` +
        ` | ${link("http://www.github.com/jane-doe")}[GithubLogo]github.com/jane-doe</a></p>`,
    );
  });

  it("escapes the link in its href and its text (Art. V.9)", () => {
    const line = linksLine([{ label: "Work", url: 'https://example.com/?q="><script>alert(1)</script>' }]);

    expect(line).toBe(
      `<p>${link("https://example.com/?q&#x3D;&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;")}` +
        "[Link]example.com/?q&#x3D;&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;</a></p>",
    );
  });

  it("leaves the line out when there are no links", () => {
    expect(linksLine([])).toBeUndefined();
  });
});

describe("formatDate", () => {
  it.each([
    ["2025-01", "month", "en", "Jan 2025"],
    ["2025-10-15", "month", "en", "Oct 2025"],
    ["2025-01", "year", "en", "2025"],
    ["present", "month", "pt", "Atual"],
  ])("%s (%s, %s) → %s", (value, format, language, expected) => {
    expect(formatDate(value, format, language, "Atual")).toBe(expected);
  });

  it("uses the language's month names", () => {
    expect(formatDate("2025-10", "month", "pt", "Atual")).toMatch(/out/i);
  });
});
