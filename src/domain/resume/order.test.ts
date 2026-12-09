import { describe, expect, it } from "vitest";
import { experienceNewestFirst } from "./order";

// Fictional jobs (Art. III.5); `company` only names each one.
const job = (company: string, start: string, end: string) => ({ company, start, end, sources: [`experience/${company}.md`] });
const names = (jobs: { company: string }[]) => jobs.map((j) => j.company);

describe("experienceNewestFirst (F75)", () => {
  it("puts a current job before ended ones, even one that ended later than it started", () => {
    expect(names(experienceNewestFirst([job("Initech", "2019-03", "2022-12"), job("Acme", "2023-01", "present")]))).toEqual(["Acme", "Initech"]);
  });

  it("orders ended jobs by their end, latest first", () => {
    const jobs = [job("Globex", "2015-01", "2016-06"), job("Initech", "2010-01", "2022-12"), job("Hooli", "2017-01", "2019-02")];

    expect(names(experienceNewestFirst(jobs))).toEqual(["Initech", "Hooli", "Globex"]);
  });

  it("orders two current jobs, or two that ended together, by their start, latest first", () => {
    expect(names(experienceNewestFirst([job("Acme", "2020-01", "present"), job("Umbrella", "2024-05", "present")]))).toEqual([
      "Umbrella",
      "Acme",
    ]);
    expect(names(experienceNewestFirst([job("Globex", "2015-01", "2019-02"), job("Hooli", "2017-01", "2019-02")]))).toEqual([
      "Hooli",
      "Globex",
    ]);
  });

  it("keeps the given order of jobs equal on both dates", () => {
    const jobs = [job("Acme", "2020-01", "present"), job("Umbrella", "2020-01", "present"), job("Globex", "2020-01", "present")];

    expect(names(experienceNewestFirst(jobs))).toEqual(["Acme", "Umbrella", "Globex"]);
  });

  it("compares YYYY-MM and YYYY-MM-DD dates, a month counting as its first day", () => {
    // 2023-05 is 2023-05-01: earlier than the 15th, equal to the 1st.
    expect(names(experienceNewestFirst([job("Globex", "2020-01", "2023-05"), job("Hooli", "2020-01", "2023-05-15")]))).toEqual([
      "Hooli",
      "Globex",
    ]);
    expect(names(experienceNewestFirst([job("Globex", "2020-01", "2023-05"), job("Hooli", "2020-01", "2023-05-01")]))).toEqual([
      "Globex",
      "Hooli",
    ]);
    expect(names(experienceNewestFirst([job("Globex", "2021-03-20", "present"), job("Hooli", "2021-03", "present")]))).toEqual([
      "Globex",
      "Hooli",
    ]);
  });

  it("only moves jobs: each keeps its fields and sources, and the given list is unchanged", () => {
    const jobs = [job("Initech", "2019-03", "2022-12"), job("Acme", "2023-01", "present")];
    const before = structuredClone(jobs);

    const ordered = experienceNewestFirst(jobs);

    expect(ordered).toEqual([before[1], before[0]]);
    expect(jobs).toEqual(before);
  });
});
