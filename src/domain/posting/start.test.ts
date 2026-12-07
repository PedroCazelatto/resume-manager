import { describe, expect, it } from "vitest";
import { NOT_A_LINK } from "./url";
import { fetchedStart, postingFieldProblems, readLinkStarts, readNewRunStart } from "./start";

describe("fetchedStart", () => {
  const page = "https://jobs.example.com/7";

  it("starts from the fetched text, the page it came from and the details the page holds (F46)", () => {
    expect(fetchedStart({ ok: true, text: "Globex is hiring.", url: page, details: { title: "Backend Engineer" } })).toEqual({
      start: { posting: "Globex is hiring.", url: page, details: { title: "Backend Engineer" } },
    });
  });

  it("passes on why the fetch failed", () => {
    expect(fetchedStart({ ok: false, reason: "The page answered 403." })).toEqual({ error: "The page answered 403." });
  });

  it("takes text of any length whole: there is no character limit (F47)", () => {
    const long = "Globex is hiring. ".repeat(10_000);
    expect(long.length).toBeGreaterThan(50_000);
    expect(fetchedStart({ ok: true, text: long, url: page, details: {} })).toEqual({ start: { posting: long, url: page, details: {} } });
  });
});

describe("postingFieldProblems", () => {
  it("finds nothing wrong with text and an http or https link", () => {
    expect(postingFieldProblems("Globex is hiring.", " https://jobs.example.com/7 ")).toEqual({});
  });

  it("names each empty field, blank text counting as empty", () => {
    expect(postingFieldProblems("  ", "")).toEqual({
      posting: "Paste the posting's text first.",
      link: "Give the posting's link with its text: every posting keeps its link.",
    });
  });

  it("names a link that isn't an http or https link", () => {
    expect(postingFieldProblems("Globex is hiring.", "jobs.example.com/7")).toEqual({ link: NOT_A_LINK });
    expect(postingFieldProblems("Globex is hiring.", "ftp://jobs.example.com/7")).toEqual({ link: "Only http and https links are accepted." });
  });

  it("says what readNewRunStart answers, the text's problem first", () => {
    for (const [posting, url] of [["", ""], ["Globex is hiring.", ""], ["", "nope"], ["Globex is hiring.", "nope"]]) {
      const problems = postingFieldProblems(posting, url);
      expect(readNewRunStart({ posting, url })).toEqual({ error: problems.posting ?? problems.link });
    }
  });
});

describe("readNewRunStart", () => {
  it("starts from pasted text and its link", () => {
    expect(readNewRunStart({ posting: "  Globex is hiring.  ", url: " https://jobs.example.com/7 " })).toEqual({
      start: { posting: "Globex is hiring.", url: "https://jobs.example.com/7" },
    });
  });

  it("refuses a link alone: links come as a list (F47)", () => {
    for (const body of [{ url: "https://jobs.example.com/7" }, { posting: "  ", url: "https://jobs.example.com/7" }]) {
      expect(readNewRunStart(body)).toEqual({ error: "Paste the posting's text first." });
    }
  });

  it("refuses pasted text without its link (F47)", () => {
    for (const body of [{ posting: "Globex is hiring." }, { posting: "Globex is hiring.", url: "  " }, { posting: "Globex is hiring.", url: 7 }]) {
      expect(readNewRunStart(body)).toEqual({ error: "Give the posting's link with its text: every posting keeps its link." });
    }
  });

  it("keeps the link with pasted text, an Indeed link included, without fetching it", () => {
    expect(readNewRunStart({ posting: "Globex is hiring.", url: "https://ie.indeed.com/viewjob?jk=1" })).toEqual({
      start: { posting: "Globex is hiring.", url: "https://ie.indeed.com/viewjob?jk=1" },
    });
  });

  it("refuses an empty request", () => {
    for (const body of [null, {}, { posting: 7, url: null }, { posting: " ", url: "" }]) {
      expect(readNewRunStart(body)).toEqual({ error: "Paste the posting's text first." });
    }
  });

  it("takes pasted text of any length whole: there is no character limit (F47)", () => {
    const long = "Globex is hiring. ".repeat(10_000).trim();
    expect(long.length).toBeGreaterThan(50_000);
    expect(readNewRunStart({ posting: long, url: "https://jobs.example.com/7" })).toEqual({
      start: { posting: long, url: "https://jobs.example.com/7" },
    });
  });

  it("refuses a kept link that isn't an http or https link", () => {
    expect(readNewRunStart({ posting: "Globex is hiring.", url: "javascript:alert(1)" })).toHaveProperty("error");
    expect(readNewRunStart({ posting: "Globex is hiring.", url: "not a link" })).toHaveProperty("error");
  });
});

describe("readLinkStarts", () => {
  it("starts one run per link, in the order given, a link given twice once, each with its line", () => {
    expect(readLinkStarts(["https://jobs.example.com/2", "", " https://jobs.example.com/1 ", "https://jobs.example.com/2"])).toEqual({
      links: [
        { line: 1, text: "https://jobs.example.com/2", url: "https://jobs.example.com/2" },
        { line: 3, text: "https://jobs.example.com/1", url: "https://jobs.example.com/1" },
      ],
    });
  });

  it("starts nothing when one line can't be fetched, and names it", () => {
    expect(readLinkStarts(["https://jobs.example.com/1", "not a link", "http://192.168.1.1/"])).toEqual({
      error:
        "Nothing was queued.\n" +
        "Line 2 (not a link): This is not a link. It must start with http:// or https://.\n" +
        "Line 3 (http://192.168.1.1/): This link leads to this computer or a private network, which the app doesn't fetch.",
    });
  });

  it("starts an Indeed link like any other: the run asks for its text (F47)", () => {
    expect(readLinkStarts(["https://jobs.example.com/1", "https://ie.indeed.com/viewjob?jk=1"])).toMatchObject({
      links: [{ url: "https://jobs.example.com/1" }, { url: "https://ie.indeed.com/viewjob?jk=1" }],
    });
  });

  it("refuses a list without links and anything that isn't a list of text", () => {
    expect(readLinkStarts([])).toEqual({ error: "Give the posting's link or paste its text first." });
    expect(readLinkStarts(["", "  "])).toEqual({ error: "Give the posting's link or paste its text first." });
    for (const urls of [undefined, null, "https://jobs.example.com/1", ["https://jobs.example.com/1", 7]]) {
      expect(readLinkStarts(urls)).toEqual({ error: "The links must be a list of lines of text." });
    }
  });
});
