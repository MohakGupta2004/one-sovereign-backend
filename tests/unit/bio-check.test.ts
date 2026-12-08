import { expect, test } from "bun:test";
import { bioConfig } from "../../src/ai/doc-types/bio";

const PERSON = { name: "Jane Roe", summary: "Jane builds homes.", past_projects: [{ name: "Home", address: null }] };

function check(people: object[], companies: object[] = []): string[] {
  return bioConfig.check!({ source_kind: "bio", people, companies });
}

test("good bio has no warnings", () => {
  expect(check([PERSON])).toEqual([]);
});

test("no people and no companies", () => {
  expect(check([])).toEqual(["No people and no companies found."]);
});

test("empty summary on a person or company", () => {
  const company = { name: "Roe Ltd", summary: null, past_projects: [] };
  expect(check([{ ...PERSON, summary: " " }], [company])).toEqual(["No summary for Jane Roe.", "No summary for Roe Ltd."]);
});

test("past project with no name and no address", () => {
  const warnings = check([{ ...PERSON, past_projects: [{ name: null, address: null }] }]);
  expect(warnings).toEqual(["A past project of Jane Roe has no name and no address."]);
});

test("summary with a $ figure beside net worth, income or beacon", () => {
  for (const summary of ["Net worth is $4.9M.", "Her income is $ 145,000.", "Beacon 800 and $5 in assets."]) {
    expect(check([{ ...PERSON, summary }])).toHaveLength(1);
  }
});

test("a project value in another sentence is not a leak", () => {
  expect(check([{ ...PERSON, summary: "Built a $12 million gallery. Her income comes from construction." }])).toEqual([]);
});
