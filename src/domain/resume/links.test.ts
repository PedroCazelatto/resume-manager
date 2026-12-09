import { describe, expect, it } from "vitest";
import { linkText } from "./links";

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
