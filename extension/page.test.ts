import { beforeAll, describe, expect, it } from "vitest";
// page.js is a classic script that puts its functions on globalThis, as Chrome injects it.
import "./page.js";

type Page = {
  tidyText(text: string | null | undefined): string;
  pickText(main: string | null | undefined, body: string | null | undefined): string;
  fieldKind(element: { tag: string; type?: string; role?: string | null; hasPopup?: string | null }): string | null;
  firstLabel(candidates: (string | null | undefined)[]): string;
  groupRadios(raws: object[]): { fields: object[]; idOf: number[] };
  choiceIndex(labels: string[], value: string): number;
};
let page: Page;

beforeAll(() => {
  page = (globalThis as unknown as { resumeManagerPage: Page }).resumeManagerPage;
});

describe("reading the page (F45)", () => {
  it("keeps the main area's text, otherwise the whole page's, tidied", () => {
    expect(page.pickText("Backend Engineer\n\n\n\nGlobex  \n", "Menu\nBackend Engineer")).toBe("Backend Engineer\n\nGlobex");
    expect(page.pickText("   ", "Menu\r\nBackend Engineer")).toBe("Menu\nBackend Engineer");
    expect(page.pickText(null, undefined)).toBe("");
  });

  it("describes text fields, text areas, drop-downs, radio buttons and checkboxes", () => {
    expect(page.fieldKind({ tag: "INPUT" })).toBe("text");
    expect(page.fieldKind({ tag: "INPUT", type: "email" })).toBe("text");
    expect(page.fieldKind({ tag: "TEXTAREA" })).toBe("textarea");
    expect(page.fieldKind({ tag: "SELECT" })).toBe("select");
    expect(page.fieldKind({ tag: "INPUT", type: "radio" })).toBe("radio");
    expect(page.fieldKind({ tag: "INPUT", type: "Checkbox" })).toBe("checkbox");
  });

  it("never describes hidden inputs, passwords, file uploads or buttons", () => {
    for (const type of ["hidden", "password", "file", "submit", "button", "reset", "image"]) {
      expect(page.fieldKind({ tag: "INPUT", type })).toBeNull();
    }
    expect(page.fieldKind({ tag: "BUTTON" })).toBeNull();
    expect(page.fieldKind({ tag: "DIV" })).toBeNull();
  });

  it("tells a custom drop-down from a real input (F77 lists it)", () => {
    expect(page.fieldKind({ tag: "DIV", role: "combobox" })).toBe("custom-select");
    expect(page.fieldKind({ tag: "INPUT", role: "combobox" })).toBe("custom-select");
    expect(page.fieldKind({ tag: "BUTTON", hasPopup: "listbox" })).toBe("custom-select");
    expect(page.fieldKind({ tag: "SELECT", role: "combobox" })).toBe("select");
  });

  it("labels a field with the first candidate that says something, on one line", () => {
    expect(page.firstLabel(["", "  ", "First\n  name *", "Placeholder"])).toBe("First name *");
    expect(page.firstLabel([null, undefined])).toBe("");
    expect(page.firstLabel(["x".repeat(2000)])).toHaveLength(1000);
  });

  it("merges a radio group into one field with its options in order, and numbers the fields", () => {
    const { fields, idOf } = page.groupRadios([
      { kind: "text", inputType: "email", label: "Email", required: true, filled: false },
      { kind: "radio", group: "0:visa", groupLabel: "Do you need a visa?", label: "Yes", required: true, filled: false },
      { kind: "radio", group: "0:visa", groupLabel: "Do you need a visa?", label: "No", required: true, filled: true },
      { kind: "checkbox", label: "I agree", required: false, filled: false },
      { kind: "radio", label: "Lonely radio", required: false, filled: false },
    ]);

    expect(fields).toEqual([
      { id: 0, kind: "text", inputType: "email", label: "Email", required: true, filled: false },
      { id: 1, kind: "radio", label: "Do you need a visa?", required: true, options: ["Yes", "No"], filled: true },
      { id: 2, kind: "checkbox", label: "I agree", required: false, filled: false },
      { id: 3, kind: "radio", label: "Lonely radio", required: false, filled: false },
    ]);
    expect(idOf).toEqual([0, 1, 1, 2, 3]);
  });
});

describe("filling the page (F77)", () => {
  it("finds a radio group's choice among its labels, whatever the case and spaces", () => {
    expect(page.choiceIndex(["Yes", "No"], " no")).toBe(1);
    expect(page.choiceIndex(["Yes", "No"], "Maybe")).toBe(-1);
  });
});

