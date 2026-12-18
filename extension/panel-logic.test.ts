import { describe, expect, it } from "vitest";
import {
  answerMessage,
  combineFrames,
  DEFAULT_APP,
  EXTENSION_HEADERS,
  formatElapsed,
  formSummary,
  frameSites,
  isSecurityCheck,
  itemsByFrame,
  readablePage,
  readAppAddress,
  shownValue,
  siteName,
  sitePattern,
  sourceLine,
} from "./panel-logic.js";

describe("the side panel's logic (F45)", () => {
  it("talks to the app on this computer only", () => {
    expect(DEFAULT_APP).toBe("http://localhost:3000");
    expect(readAppAddress(" http://127.0.0.1:3001/ ")).toEqual({ address: "http://127.0.0.1:3001" });
    expect(readAppAddress("http://localhost:3000/somewhere")).toEqual({ address: "http://localhost:3000" });
    expect(readAppAddress("https://example.com")).toHaveProperty("error");
    expect(readAppAddress("http://192.168.1.2:3000")).toHaveProperty("error");
    expect(readAppAddress("localhost:3000")).toHaveProperty("error");
  });

  it("sends the header the app's extension routes need", () => {
    expect(EXTENSION_HEADERS).toEqual({ "X-Resume-Manager": "extension" });
  });

  it("reads only web pages", () => {
    expect(readablePage("https://ie.indeed.com/viewjob?jk=1")).toBe(true);
    expect(readablePage("http://jobs.example.com/1")).toBe(true);
    expect(readablePage("chrome://extensions")).toBe(false);
    expect(readablePage("chrome-extension://abc/side-panel.html")).toBe(false);
    expect(readablePage("file:///Users/me/cv.pdf")).toBe(false);
    expect(readablePage(undefined)).toBe(false);
  });

  it("asks for the page's whole site, once", () => {
    expect(sitePattern("https://ie.indeed.com/viewjob?jk=1")).toBe("https://ie.indeed.com/*");
    expect(sitePattern("http://jobs.example.com:8080/a/b")).toBe("http://jobs.example.com/*");
  });

  it("recognises a security check or a block by the page's title", () => {
    expect(isSecurityCheck("Security Check - Indeed.com")).toBe(true);
    expect(isSecurityCheck("Blocked - Indeed.com")).toBe(true);
    expect(isSecurityCheck("Just a moment...")).toBe(true);
    expect(isSecurityCheck("Backend Engineer - Globex - Dublin | Indeed.com")).toBe(false);
    expect(isSecurityCheck(undefined)).toBe(false);
  });

  it("shows the time spent as the app does (F36)", () => {
    expect(formatElapsed(0)).toBe("00m00s");
    expect(formatElapsed(12_400)).toBe("00m12s");
    expect(formatElapsed(125_000)).toBe("02m05s");
  });

  it("says what the app did", () => {
    expect(answerMessage({ kind: "posting", runId: "run-1" })).toEqual({ text: "Added to the list of resumes.", tone: "done" });
    expect(answerMessage({ kind: "posting", error: "Nothing was added." })).toEqual({ text: "Nothing was added.", tone: "problem" });
    expect(answerMessage({ kind: "form", error: "Fix the profile's problems first." })).toEqual({ text: "Fix the profile's problems first.", tone: "problem" });
    expect(answerMessage({ kind: "other" })).toEqual({ text: "This page doesn't look like a job posting or an application form.", tone: "note" });
    expect(answerMessage({})).toHaveProperty("tone", "problem");
  });
});

describe("filling a form in the side panel (F77)", () => {
  const field = (id: number, label: string) => ({ id, kind: "text", label, required: false, filled: false });

  it("asks only about other sites' frames big enough to hold a form", () => {
    const frames = [
      { src: "https://boards.greenhouse.io/embed/job_app?for=globex", width: 800, height: 1200 },
      { src: "https://boards.greenhouse.io/other", width: 800, height: 600 },
      { src: "https://ads.example.net/banner", width: 300, height: 50 },
      { src: "https://globex.com/careers/frame", width: 800, height: 600 },
      { src: "about:blank", width: 800, height: 600 },
    ];
    expect(frameSites(frames, "https://globex.com/careers/backend")).toEqual(["https://boards.greenhouse.io/*"]);
    expect(frameSites(undefined, "https://globex.com/")).toEqual([]);
    expect(siteName("https://boards.greenhouse.io/*")).toBe("boards.greenhouse.io");
  });

  it("makes one page of every frame's fields, numbered again, and remembers where each came from", () => {
    const combined = combineFrames([
      { frameId: 7, result: { url: "https://boards.greenhouse.io/x", title: "Form", text: "Form text", fields: [field(0, "Email"), field(1, "Phone")] } },
      { frameId: 0, result: { url: "https://globex.com/careers", title: "Careers", text: "Join us", fields: [field(0, "Search")], frames: [{ src: "https://boards.greenhouse.io/x", width: 800, height: 900 }] } },
      { frameId: 9 },
    ]);

    expect(combined?.page).toEqual({
      url: "https://globex.com/careers",
      title: "Careers",
      text: "Join us",
      fields: [field(0, "Search"), field(1, "Email"), field(2, "Phone")],
    });
    expect(combined?.frameOf).toEqual({ 0: { frameId: 0, field: 0 }, 1: { frameId: 7, field: 0 }, 2: { frameId: 7, field: 1 } });
    expect(combined?.frames).toHaveLength(1);
    expect(combineFrames([{ frameId: 3, result: { url: "x", title: "", text: "", fields: [] } }])).toBeNull();
  });

  it("sends each answer to its own frame, with that frame's field number", () => {
    const frameOf = { 0: { frameId: 0, field: 0 }, 1: { frameId: 7, field: 0 }, 2: { frameId: 7, field: 1 } };
    const byFrame = itemsByFrame(
      [
        { field: 2, kind: "text", value: "+353 87 000 0000" },
        { field: 0, kind: "text", value: "x" },
        { field: 5, kind: "text", value: "lost" },
      ],
      frameOf,
    );
    expect([...byFrame]).toEqual([
      [7, [{ field: 1, kind: "text", value: "+353 87 000 0000" }]],
      [0, [{ field: 0, kind: "text", value: "x" }]],
    ]);
  });

  it("lists what was filled, what the page had changed meanwhile, and what couldn't be found", () => {
    const item = (field: number, label: string) => ({ field, kind: "text", label, value: label, answer: "profile", sources: ["personal.md"], problems: [] });
    const plan = {
      fill: [item(0, "Email"), item(1, "Phone"), item(2, "City")],
      notInProfile: [{ field: 3, label: "Salary" }],
      notAnswered: [],
      byHand: [],
      leftAlone: [{ field: 4, label: "Name" }],
    };

    const summary = formSummary(plan, { 0: "filled", 1: "left" });

    expect(summary.headline).toEqual({ text: "Filled 1 field. Check the page, then send the form yourself.", tone: "done" });
    expect(summary.filled.map((filled) => filled.label)).toEqual(["Email"]);
    expect(summary.leftAlone).toEqual([{ field: 4, label: "Name" }, { field: 1, label: "Phone" }]);
    expect(summary.missing).toEqual([{ field: 2, label: "City" }]);
    expect(summary.notInProfile).toEqual([{ field: 3, label: "Salary" }]);
    expect(formSummary({ ...plan, fill: [] }, {}).headline).toEqual({ text: "No field was filled.", tone: "note" });
  });

  it("shows checkbox answers as words, and where each answer comes from", () => {
    expect(shownValue(true)).toBe("Yes");
    expect(shownValue(false)).toBe("No");
    expect(shownValue("Dublin")).toBe("Dublin");
    expect(sourceLine({ answer: "profile", sources: ["personal.md"] })).toBe("From your profile: personal.md");
    expect(sourceLine({ answer: "written", sources: ["summary.md", "projects/x.md"] })).toBe("Written by the model from summary.md, projects/x.md");
  });
});

