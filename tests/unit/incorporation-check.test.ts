import { expect, test } from "bun:test";
import { incorporationConfig } from "../../src/ai/doc-types/incorporation";

const CLASS_A = 'Class "A" Voting Common Shares';

function makeCompany(overrides: Record<string, unknown> = {}) {
  return {
    name: "1063597 B.C. LTD.",
    incorporation_number: "BC1063597",
    incorporation_date: "2016-02-02",
    registered_office_address: null,
    records_office_address: null,
    directors: [{ name: "Catroppa, Kristin Ranae", address: null }],
    share_classes: [{ class_name: CLASS_A, max_shares: "No Maximum", par_value: null, total_issued: 100 }],
    shareholders: [
      {
        name: "Kristin Catroppa",
        holder_type: "person",
        share_class: CLASS_A,
        shares: 100,
        certificate_number: "1A",
        date_issued: null,
        date_cancelled: null,
        transferred_to: null,
        is_current: true,
      },
    ],
    ...overrides,
  };
}

const check = incorporationConfig.check!;

test("good company: no warnings", () => {
  expect(check({ companies: [makeCompany()], document_kinds: [] })).toEqual([]);
});

test("no company: warning", () => {
  expect(check({ companies: [], document_kinds: [] })).toHaveLength(1);
});

test("share class not in the authorized list: warning", () => {
  const holder = { ...makeCompany().shareholders[0], share_class: "A" };
  const warnings = check({ companies: [makeCompany({ shareholders: [holder] })], document_kinds: [] });
  expect(warnings.some((warning) => warning.includes("not in the authorized classes"))).toBe(true);
});

test("current shares differ from total issued: warning", () => {
  const classes = [{ class_name: CLASS_A, max_shares: null, par_value: null, total_issued: 120 }];
  const warnings = check({ companies: [makeCompany({ share_classes: classes })], document_kinds: [] });
  expect(warnings[0]).toContain("add up to 100");
});

test("missing directors and register rows: warnings", () => {
  const warnings = check({ companies: [makeCompany({ directors: [], shareholders: [] })], document_kinds: [] });
  expect(warnings).toHaveLength(2);
});

test("two classes: each class total is compared on its own", () => {
  const classB = { ...makeCompany().shareholders[0], share_class: "Class B", name: "Other", shares: 50 };
  const classes = [
    { class_name: CLASS_A, max_shares: null, par_value: null, total_issued: 100 },
    { class_name: "Class B", max_shares: null, par_value: null, total_issued: 120 },
  ];
  const company = makeCompany({ share_classes: classes, shareholders: [makeCompany().shareholders[0], classB] });
  const warnings = check({ companies: [company], document_kinds: [] });
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toContain("Class B");
});

test("cancelled holder is not counted in the class total", () => {
  const cancelled = { ...makeCompany().shareholders[0], name: "Old", is_current: false };
  const company = makeCompany({ shareholders: [cancelled, makeCompany().shareholders[0]] });
  expect(check({ companies: [company], document_kinds: [] })).toEqual([]);
});

test("same incorporation number on two companies: warning", () => {
  const warnings = check({ companies: [makeCompany(), makeCompany({ name: "1063597 BC Ltd" })], document_kinds: [] });
  expect(warnings.some((warning) => warning.includes("more than one company"))).toBe(true);
});
