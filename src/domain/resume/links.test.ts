import { describe, expect, it } from "vitest";
import { linkKind, linkText } from "./links";

describe("linkText", () => {
  it.each([
    ["https://www.linkedin.com/in/jane-doe/", "linkedin.com/in/jane-doe"],
    ["https://github.com/jane-doe", "github.com/jane-doe"],
    ["http://jane-doe.example.com/", "jane-doe.example.com"],
    ["HTTPS://WWW.Example.com/Work", "Example.com/Work"],
    ["https://example.com/a/?tab=1", "example.com/a/?tab=1"],
    ["https://wwwexample.com", "wwwexample.com"],
    ["https://example.com/www.page/", "example.com/www.page"],
  ])("%s reads %s", (url, expected) => {
    expect(linkText(url)).toBe(expected);
  });
});

describe("linkKind", () => {
  it.each([
    ["https://linkedin.com/in/jane-doe", "linkedin"],
    ["https://www.linkedin.com/in/jane-doe/", "linkedin"],
    ["https://WWW.LinkedIn.com/in/jane-doe", "linkedin"],
    ["https://github.com/jane-doe", "github"],
    ["http://www.github.com/jane-doe", "github"],
    ["https://notlinkedin.com/in/jane-doe", "other"],
    ["https://linkedin.com.example.com/in/jane-doe", "other"],
    ["https://ie.linkedin.com/in/jane-doe", "other"],
    ["https://gist.github.com/jane-doe", "other"],
    ["https://notgithub.com/jane-doe", "other"],
    ["https://example.com/github.com/jane-doe", "other"],
    ["https://jane-doe.example.com", "other"],
    ["not a link", "other"],
  ])("%s → %s", (url, expected) => {
    expect(linkKind(url)).toBe(expected);
  });
});
