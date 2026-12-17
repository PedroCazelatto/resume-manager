import { describe, expect, it } from "vitest";
import { readPageRead } from "./schemas";

const PAGE = { url: "https://boards.greenhouse.io/globex/jobs/1", title: "Apply", text: "Apply for this job", fields: [] };

describe("readPageRead (F45)", () => {
  it("accepts a page read by the extension", () => {
    const field = { id: 0, kind: "text", inputType: "email", label: "Email", required: true, filled: false };
    expect(readPageRead({ ...PAGE, fields: [field] })).toEqual({ page: { ...PAGE, fields: [field] } });
  });

  it("refuses a page that isn't http or https, or isn't a link", () => {
    expect(readPageRead({ ...PAGE, url: "chrome://extensions" })).toEqual({ error: "Only http and https pages can be used." });
    expect(readPageRead({ ...PAGE, url: "not a link" })).toEqual({ error: "The page's address isn't a link." });
  });

  it("refuses anything else", () => {
    expect(readPageRead(null)).toHaveProperty("error");
    expect(readPageRead({ ...PAGE, fields: [{ id: -1, kind: "text", label: "", required: false, filled: false }] })).toHaveProperty("error");
    expect(readPageRead({ ...PAGE, fields: [{ id: 0, kind: "password", label: "", required: false, filled: false }] })).toHaveProperty("error");
  });
});
