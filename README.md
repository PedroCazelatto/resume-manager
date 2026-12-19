# Resume Manager

Resumes tailored to each job, written by a local AI model from your own data. Nothing leaves your machine.

> **Status: the first usable version is built.** The technical rules are in [`constitution.md`](constitution.md) and the planned features in [`backlog/`](backlog/index.md), which also lists the built ones.

## What it does

- **Keeps your whole profile in Markdown.** Experience, education, projects, skills, languages, and personal details live in plain `.md` files, one file per job, degree, or project. You write them in any editor, starting from the fictional example in `example-profiles/`.
- **Starts from a job posting's text.** You paste the posting with its link through "New resume" in the sidebar. Postings you add while one runs wait in a queue and run one after another. Reading postings from their links is turned off for now.
- **Shows how well you fit.** A fit/gap analysis marks each requirement as matched, partial, or missing.
- **Writes a tailored resume** following a country's resume template (Ireland first), in English, whatever the posting's language. It never invents anything. Skills that your experience only implies wait on the home page for you to approve or reject, once for every resume: an approved one is added to your profile's `skills.md`, and a rejected one is never suggested again.
- **Verifies every claim.** Code checks employers, institutions, dates, and numbers against your profile, then the model reviews each claim against the files it cites. When something fails, the model fixes it once and both checks run again; you can ask for another fix, or dismiss a false alarm.
- **Lets you edit and print.** You edit the resume's content with a live preview and save it as a PDF through the browser's print dialog at any time, even while it is still a draft.
- **Saves every application** in its own folder, and a run that fails can be tried again from its last saved step.
- **Lists every resume in the sidebar,** as cards under your profile and the "New resume" button, newest first. Clicking a card shows that resume's progress and actions (View PDF, Regenerate, Try again, Cancel, Paste the text) at the top of the screen, and the resume, its checks and its analysis below. Regenerate writes a done resume and its checks again from your current profile, keeping its analysis. The fit/gap analysis, and each step of the resume (writing it, the model review, the model's fix) in the Resume card above the checks, have Redo, which has the model redo that step alone, and Restart from here, which redoes it and every step after it. Whatever a redo replaces is kept in the application's archive. The home page shows your profile's state, the template's, and the implied skills waiting for your decision.
- **Shows your profile** read-only, from "View profile" under the profile picker: each section's files, with their fields and their text.
- **Supports multiple profiles** on the same machine.
- **Works on the job page you're on,** through a Chrome extension: press "Use this page" in its side panel, and the model reads the page. A job posting without an application form becomes a new resume in the list, Indeed included. An application form gets its empty fields filled from your profile: what the profile doesn't say stays empty, every answer is listed with the profile files it came from, and nothing is clicked or sent, so you review the page and send it yourself.

Planned later: clicking a form's buttons and custom drop-downs, editing a posting or adding a note before trying again, one-click PDF, a profile editor, and CV import.

## How it works

```
 job posting's text, with its link
          │
          ▼
 1. Ingest ─▶ 2. Analyse posting ─▶ 3. Fit/gap ─▶ 4. Tailor ─▶ 5. Verify ─▶ 6. You review ─▶ 7. Print to PDF
                                        ▲              ▲
                              profiles/<you>/   templates/ireland.html
```

Every claim in the resume traces back to a file in your profile. You can print the resume whatever verification found: while a failed check is still open, or the model review is older than your last edit, it stays a draft. An implied skill you haven't decided yet stays out of the PDF.

## Tech stack

| Part | Choice |
|---|---|
| App | Next.js (App Router) + TypeScript, Tailwind CSS + shadcn/ui |
| AI | [Ollama](https://ollama.com) on the host. Default model `qwen3.5:27b-int4` |
| PDF | The country's HTML template, previewed in the app and printed from the browser (one-click PDF later) |
| Storage | Markdown files with YAML frontmatter. No database |
| Runtime | On the host (`npm run dev` / `npm run start`, through the small custom server `server.mts`, which also pushes live updates to the open pages over a WebSocket), next to Ollama. No Docker |
| Browser extension | Chrome, Manifest V3, plain JavaScript in `extension/`, loaded unpacked |
| Tests | Vitest |

Docker has one planned use: if the model is ever given a tool that chooses file paths, that access will run in a sandbox that can reach only the selected profile's folder.

## Requirements

- Node.js 26 or newer
- Ollama installed and running on the host, with the model pulled:

  ```bash
  ollama pull qwen3.5:27b-int4
  ```

  This 4-bit build of the 27B model is about 16 GB on disk and fits a Mac with 24 GB of RAM at the default 16k context (`OLLAMA_NUM_CTX`). Other builds of the same model are larger and need more memory. Smaller models such as `qwen2.5:7b` also work, with lower quality; set `OLLAMA_MODEL` to switch.

## Quick start

```bash
npm install
cp .env.example .env
mkdir -p profiles
cp -r example-profiles/jane-doe profiles/your-name   # then edit the files; profiles/ is gitignored
npm run build && npm run start                       # or `npm run dev` for hot reload
open http://localhost:3000
```

The Ireland template is at `templates/ireland.html`. The app listens on `127.0.0.1` only. It has no login yet, so don't expose it to a network.

## Configuration

Settings live in `.env`:

| Variable | Default | Purpose |
|---|---|---|
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama endpoint |
| `OLLAMA_MODEL` | none (`qwen3.5:27b-int4` in `.env.example`) | Model used for every pipeline step |
| `OLLAMA_TIMEOUT_MS` | `1800000` | How long a model call may stay silent. It restarts with every token, so a model that is still thinking or writing is never cut off |
| `OLLAMA_NUM_CTX` | `16384` | Context window in tokens. Prompts or replies that don't fit fail with a clear error instead of being silently truncated |
| `OLLAMA_THINK` | model default | Thinking mode for models that have one (`true`/`false`). Unset uses the model's default; `false` is much faster but may judge less carefully |
| `PROFILES_DIR` | `./profiles` | Folder holding the profile folders |

The port is 3000; run `PORT=3001 npm run dev` (or `npm run start`) for another one, and change the extension's "App address" to match.

## Browser extension

The extension in `extension/` starts a resume from the job page you're on. To install it once, in Chrome (or another Chromium browser):

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this project's `extension/` folder.
3. Pin Resume Manager to the toolbar.

With the app running, click its toolbar button to open the side panel. It shows whether the app answers and which profile is selected in the app. On a job page, press **Use this page**. The first time on a site, Chrome asks you to allow it. The model then reads the page:

- A posting without an application form is added to your list of resumes, and you print its PDF from the app as usual.
- An application form has its empty text fields, drop-downs, radio buttons and checkboxes filled from your profile, in English. The side panel lists each answer with the profile files it came from, flags in red any name, date or number those files don't hold, and lists the fields left empty: those your profile doesn't answer, custom drop-downs to pick by hand, and fields that already had a value. File uploads, such as your CV, are yours to attach. On a form with several steps, press the button again on each step. When the form sits in a frame from another site (a Greenhouse form inside a company's page, for example), the side panel offers to allow that site too.

A security-check page is never used: pass the check, then press again.

The extension reads a page only when you press the button, only on sites you allowed, and sends what it read only to the app on your computer. It asks for the `tabs` permission so the side panel knows which page you're on, which Chrome describes as reading your browsing history.

## Your data

Everything lives under `profiles/<profile>/`, one file per item:

```
profiles/jane-doe/
├── personal.md
├── summary.md
├── skills.md
├── languages.md
├── experience/2019-03-initech-software-developer.md
├── experience/2023-01-acme-senior-developer.md
├── education/2015-usp-bsc-computer-science.md
├── projects/open-invoice.md
├── certifications/2024-06-aws-solutions-architect.md
├── extras/liffey-code-club-mentor.md
└── applications/
    └── 3f2b8c1e-5a7d-4c9e-9b1a-2d6e8f0c4a73/
        ├── job.md                # the posting
        ├── analysis.md           # fit/gap
        ├── resume.md             # editable tailored resume
        ├── verification.md       # failed checks, the ones you dismissed, and the model's fixes
        └── archive/01/           # the earlier files a redo or Regenerate replaced
```

Example item, `experience/2023-01-acme-senior-developer.md`:

```markdown
---
company: Acme
role: Senior Developer
location: Dublin, Ireland
start: 2023-01
end: present
employment_type: full-time
tags: [typescript, aws, postgresql]
---

- Led the migration of the billing service from a monolith to event-driven microservices.
- Cut p95 API latency from 800 ms to 120 ms by redesigning the caching layer.
- Deployed the new services to Amazon EKS, with the infrastructure managed in Terraform.
- Mentor two junior developers through weekly pairing sessions.
```

The full schema for every file is in [`constitution.md`, Article IV](constitution.md#article-iv--data-markdown-is-the-source-of-truth). `profiles/` is gitignored. `example-profiles/` holds a fictional profile for tests.

## Resume templates

Each country has one HTML template at `templates/<country>.html`, starting with `templates/ireland.html`. It defines the resume's sections, order, layout, and formatting with Handlebars placeholders (`{{name}}`, `{{#each experience}}`), holds the writing rules for the AI in a `<script type="text/markdown" id="rules">` block, and sets parameters such as `<meta name="max-pages" content="1">`. Everything in the resume, headings included, is written in English. A resume that runs over the page limit gets a warning. Generation refuses to run without the template.

## Privacy

- AI runs only on your own Ollama instance, with no cloud AI APIs.
- The only outbound requests go to Ollama. No telemetry.
- The browser extension reads a page only when you press "Use this page", on sites you allowed, and sends it only to the app.
- Your data stays in `profiles/` on your machine. It is never committed.

## Features and plans

Every planned feature has a file in [`backlog/`](backlog/index.md), marked `next version` or `future version`; a feature's file is deleted once it is built. The index lists the planned ones by status, the built ones by ID and title, and what is out of scope.

## Project documents

- [`constitution.md`](constitution.md): the technical decisions and rules of the project; it wins over everything else.
- [`backlog/`](backlog/index.md): one file per planned task, with the version that carries it.
- [`CLAUDE.md`](CLAUDE.md): instructions for Claude Code.
