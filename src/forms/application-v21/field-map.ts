// Boxes of Freedom Capital Application Form V2.1, copied from the fillable form's widgets.
// Rects are [x1, y1, x2, y2] in PDF points, origin at the bottom-left of the page.

export type FieldKind = "text" | "checkbox";

export type FieldEntry = {
  key: string;
  page: number;
  rect: [number, number, number, number];
  kind: FieldKind;
};

export const FIELD_MAP: FieldEntry[] = [
  { key: "applicant1.name", page: 1, rect: [99.7, 640.8, 440, 656], kind: "text" }, // Legal Name
  { key: "applicant1.dob", page: 1, rect: [504.5, 624.6, 573.7, 635.7], kind: "text" }, // Date of Birth
  { key: "applicant1.employer", page: 1, rect: [121.2, 453.4, 347, 468.1], kind: "text" }, // Current Employer
  { key: "applicant1.income", page: 1, rect: [248.6, 405.4, 309.7, 419.7], kind: "text" }, // Gross Income
  { key: "applicant2.name", page: 1, rect: [101.8, 346.2, 447.1, 360.9], kind: "text" }, // Legal Name_2
  { key: "applicant2.dob", page: 1, rect: [507.8, 330.9, 571.7, 344.8], kind: "text" }, // Date1_af_date
  { key: "applicant2.employer", page: 1, rect: [120.4, 255.1, 347.9, 268.8], kind: "text" }, // Current Employer_2
  { key: "applicant2.income", page: 1, rect: [249.3, 207.1, 310.4, 221.4], kind: "text" }, // Gross Income2
  { key: "income.details", page: 1, rect: [239.8, 106.5, 574.8, 120.1], kind: "text" }, // Please provide details of other sources of income
  { key: "property1.address", page: 2, rect: [76, 641.6, 298, 655.8], kind: "text" }, // Address_4
  { key: "property1.city", page: 2, rect: [62.1, 625.7, 126.7, 639.3], kind: "text" }, // City_4
  { key: "property1.province", page: 2, rect: [172.1, 625.7, 199.9, 639.9], kind: "text" }, // Province_5
  { key: "property1.postcode", page: 2, rect: [249.7, 625.7, 298, 640.9], kind: "text" }, // Post Code_5
  { key: "property1.value", page: 2, rect: [218.6, 609.4, 298.3, 621.3], kind: "text" }, // Valuation
  { key: "property1.mortgage1", page: 2, rect: [112.7, 561.3, 171, 575.6], kind: "text" }, // P1M1
  { key: "property1.mortgage2", page: 2, rect: [177, 561.4, 235.2, 575.7], kind: "text" }, // P1M2
  { key: "property1.mortgage3", page: 2, rect: [241.2, 561.4, 299.4, 575.7], kind: "text" }, // P1M3
  { key: "property2.address", page: 2, rect: [355.1, 641.6, 574.8, 654.8], kind: "text" }, // Address_5
  { key: "property2.city", page: 2, rect: [340.1, 625.7, 405.6, 639.3], kind: "text" }, // City_5
  { key: "property2.province", page: 2, rect: [450.8, 625.7, 479.2, 640.4], kind: "text" }, // Province_6
  { key: "property2.postcode", page: 2, rect: [530.3, 625.7, 574.8, 640.4], kind: "text" }, // Post Code_6
  { key: "property2.value", page: 2, rect: [488.6, 611.1, 568.3, 622.9], kind: "text" }, // Valuation1
  { key: "property2.mortgage1", page: 2, rect: [389.8, 561.4, 448, 575.7], kind: "text" }, // P2M1
  { key: "property2.mortgage2", page: 2, rect: [453.3, 561.6, 511.5, 575.9], kind: "text" }, // P2M2
  { key: "property2.mortgage3", page: 2, rect: [517.3, 561.2, 575.5, 575.6], kind: "text" }, // P2M3
  { key: "property3.address", page: 2, rect: [77.1, 465.8, 298, 479.5], kind: "text" }, // Address_6
  { key: "property3.city", page: 2, rect: [61.1, 449.8, 126.7, 462.9], kind: "text" }, // City_6
  { key: "property3.province", page: 2, rect: [172.1, 449.8, 200.3, 462.9], kind: "text" }, // Province_7
  { key: "property3.postcode", page: 2, rect: [250.7, 449.8, 298, 462.9], kind: "text" }, // Post Code_7
  { key: "property3.value", page: 2, rect: [219.1, 435.3, 298.8, 447.1], kind: "text" }, // Valuation2
  { key: "property3.mortgage1", page: 2, rect: [113.4, 386, 171.6, 400.4], kind: "text" }, // P3M1
  { key: "property3.mortgage2", page: 2, rect: [177.2, 386.3, 235.4, 400.6], kind: "text" }, // P3M2
  { key: "property3.mortgage3", page: 2, rect: [241.1, 385.5, 299.3, 399.8], kind: "text" }, // P3M3
  { key: "property4.address", page: 2, rect: [354.5, 465.8, 574.8, 480.5], kind: "text" }, // Address_7
  { key: "property4.city", page: 2, rect: [336.3, 449.8, 405.6, 462.9], kind: "text" }, // City_7
  { key: "property4.province", page: 2, rect: [450.8, 449.8, 479.2, 463.4], kind: "text" }, // Province_8
  { key: "property4.postcode", page: 2, rect: [530.3, 449.8, 574.8, 463.9], kind: "text" }, // Post Code_8
  { key: "property4.value", page: 2, rect: [488.2, 435.1, 567.9, 447], kind: "text" }, // Valuation4
  { key: "property4.mortgage1", page: 2, rect: [390.5, 386.7, 448.7, 401], kind: "text" }, // P4M1
  { key: "property4.mortgage2", page: 2, rect: [454.4, 386.1, 512.6, 400.5], kind: "text" }, // P4M2
  { key: "property4.mortgage3", page: 2, rect: [517, 386.1, 575.2, 400.5], kind: "text" }, // P4M3
  { key: "company1.name", page: 2, rect: [93.7, 274.8, 384.4, 290], kind: "text" }, // Company 1
  { key: "company1.value", page: 2, rect: [481.8, 274.1, 576.1, 288.1], kind: "text" }, // VOC 1
  { key: "company2.name", page: 2, rect: [93.2, 258.4, 384, 272.4], kind: "text" }, // Company 2
  { key: "company2.value", page: 2, rect: [482.1, 257.8, 576.4, 271.7], kind: "text" }, // VOC 2
  { key: "company3.name", page: 2, rect: [93.4, 240.8, 385.4, 256.1], kind: "text" }, // Company 3
  { key: "company3.value", page: 2, rect: [482.3, 241.8, 576.6, 255.7], kind: "text" }, // VOC 3
  { key: "companies.details", page: 2, rect: [35.3, 208.7, 576.1, 223.9], kind: "text" }, // If you own more than 3 companies please provide details
  { key: "savings1", page: 2, rect: [197.5, 147.6, 236.3, 162.3], kind: "text" }, // Amt SS1
  { key: "savings2", page: 2, rect: [197.6, 131, 236.4, 145.8], kind: "text" }, // Amt SS2
  { key: "savings3", page: 2, rect: [197, 114.6, 235.7, 129.4], kind: "text" }, // Amt SS3
  { key: "rrsp1", page: 2, rect: [365.9, 147.3, 404.6, 162], kind: "text" }, // Amt SS4
  { key: "rrsp2", page: 2, rect: [365.7, 130.5, 404.4, 145.2], kind: "text" }, // Amt SS5
  { key: "rrsp3", page: 2, rect: [365.4, 114.5, 404.2, 129.2], kind: "text" }, // Amt SS6
  { key: "stocks1", page: 2, rect: [534.7, 148.2, 573.5, 162.9], kind: "text" }, // Amt SS7
  { key: "stocks2", page: 2, rect: [534.9, 131.2, 573.7, 145.9], kind: "text" }, // Amt SS8
  { key: "stocks3", page: 2, rect: [534.9, 113.9, 573.6, 128.7], kind: "text" }, // Amt SS9
  { key: "receivables", page: 2, rect: [127.7, 84.6, 177.8, 99.3], kind: "text" }, // Amt SS10
  { key: "other_assets", page: 2, rect: [236.5, 83.8, 286.6, 98.5], kind: "text" }, // Amt SS11
  { key: "vehicle1.value", page: 3, rect: [382.1, 640.6, 453.7, 656.6], kind: "text" }, // CV1
  { key: "vehicle1.loan_payment", page: 3, rect: [461.2, 640.3, 575.8, 657], kind: "text" }, // CVMM1
  { key: "vehicle2.value", page: 3, rect: [382.3, 624.8, 453.9, 638.7], kind: "text" }, // CV2
  { key: "vehicle2.loan_payment", page: 3, rect: [461.2, 624.3, 576.2, 638.2], kind: "text" }, // CVMM2
  { key: "vehicles.details", page: 3, rect: [35.3, 591.5, 575.6, 607.3], kind: "text" }, // If you own more vehicles please include a description the value and the repayment amount
  { key: "liabilities.details", page: 3, rect: [35.3, 443.8, 576.1, 459.6], kind: "text" }, // If you owe more liabilities please include a description the value and the repayment amount
  { key: "personal_loan1", page: 3, rect: [77.6, 508, 150, 522], kind: "text" }, // PLMN4
  { key: "personal_loan2", page: 3, rect: [77.8, 491.8, 150.2, 505.7], kind: "text" }, // PLMN5
  { key: "personal_loan3", page: 3, rect: [77.5, 475, 149.9, 488.9], kind: "text" }, // PLMN6
  { key: "credit_card1", page: 3, rect: [334, 508.7, 411.7, 522.6], kind: "text" }, // PLMN7
  { key: "credit_card2", page: 3, rect: [334.3, 492.2, 412, 506.2], kind: "text" }, // PLMN7
  { key: "credit_card3", page: 3, rect: [333.9, 475, 411.6, 488.9], kind: "text" }, // PLMN7
  { key: "declaration1.yes", page: 3, rect: [425.4, 398.1, 438.4, 406.7], kind: "checkbox" }, // Check Box3
  { key: "declaration1.no", page: 3, rect: [503.7, 398.1, 516.7, 406.7], kind: "checkbox" }, // Check Box4
  { key: "declaration2.yes", page: 3, rect: [425, 384.7, 438, 393.3], kind: "checkbox" }, // Check Box5
  { key: "declaration2.no", page: 3, rect: [503.3, 384.7, 516.3, 393.3], kind: "checkbox" }, // Check Box6
  { key: "declaration3.yes", page: 3, rect: [425.4, 371.3, 438.4, 379.9], kind: "checkbox" }, // Check Box7
  { key: "declaration3.no", page: 3, rect: [502.1, 371.7, 515.1, 380.3], kind: "checkbox" }, // Check Box8
  { key: "declaration4.yes", page: 3, rect: [424.2, 358.3, 437.2, 367], kind: "checkbox" }, // Check Box9
  { key: "declaration4.no", page: 3, rect: [502.1, 358.3, 515.1, 367], kind: "checkbox" }, // Check Box10
  { key: "declaration5.yes", page: 3, rect: [424.6, 344.5, 437.6, 353.2], kind: "checkbox" }, // Check Box11
  { key: "declaration5.no", page: 3, rect: [504.5, 344.9, 517.5, 353.6], kind: "checkbox" }, // Check Box12
  { key: "declaration6.yes", page: 3, rect: [423.8, 331.6, 436.8, 340.2], kind: "checkbox" }, // Check Box13
  { key: "declaration6.no", page: 3, rect: [502.9, 331.6, 515.9, 340.2], kind: "checkbox" }, // Check Box14
  { key: "declaration7.yes", page: 3, rect: [424.2, 317.4, 437.2, 326], kind: "checkbox" }, // Check Box15
  { key: "declaration7.no", page: 3, rect: [501.7, 317.8, 514.7, 326.4], kind: "checkbox" }, // Check Box16
  { key: "declaration8.yes", page: 3, rect: [423.4, 303.6, 437.6, 313.4], kind: "checkbox" }, // Check Box17
  { key: "declaration8.no", page: 3, rect: [501.3, 304.8, 514.2, 313.4], kind: "checkbox" }, // Check Box18
  { key: "owing.property_taxes", page: 3, rect: [530.9, 328.7, 569.2, 342.2], kind: "text" }, // Text7
  { key: "owing.mortgage", page: 3, rect: [531.6, 314.2, 569.9, 327.7], kind: "text" }, // Text8
  { key: "owing.cra", page: 3, rect: [454.7, 300.6, 493.1, 314.1], kind: "text" }, // Text9
];

// Labels printed on the form that sit just inside a padded value box.
export const STATIC_LABELS = [
  "*Province:",
  "*Post Code:",
  "Province:",
  "Post Code:",
  "Other Assets:",
  "Description of Other Assets:",
  "Monthly Loan Repayments",
  "Amount 1",
  "Amount 2",
  "Amount 3",
  "Total Amount Owing",
];

export const DECLARATION_COUNT = 8;
