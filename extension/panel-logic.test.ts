import { describe, expect, it } from "vitest";
import { answerMessage, DEFAULT_APP, EXTENSION_HEADERS, formatElapsed, isSecurityCheck, readablePage, readAppAddress, sitePattern } from "./panel-logic.js";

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
    expect(answerMessage({ kind: "form" })).toEqual({ text: "This page is an application form. Filling forms isn't available yet.", tone: "note" });
    expect(answerMessage({ kind: "other" })).toEqual({ text: "This page doesn't look like a job posting or an application form.", tone: "note" });
    expect(answerMessage({})).toHaveProperty("tone", "problem");
  });
});
