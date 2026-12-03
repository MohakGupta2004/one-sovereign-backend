# Design

## Context

The project folder is empty apart from `openspec/`. The service is greenfield: one TypeScript package at the repo root. See proposal.md (Why) for motivation and the two specs for the behaviour contract.

What we know about the input, from inspecting the two sample applications (names and coordinates only, no values):

- Both are **Freedom Capital Application Form V2.1**, US Letter, 4 pages. Static labels (`LIABILITIES`, `DECLARATIONS`, the Yes/No columns) sit at identical coordinates in both.
- **Sample A is a live fillable PDF**: 230 widget annotations, 65 filled. Declarations are real checkbox widgets (`Check Box3`–`Check Box18`, Yes column x≈424–438, No column x≈501–517).
- **Sample B is the same form printed flat** (producer PDFium, no widgets). Its typed values fall inside sample A's widget boxes, for example the name text sits inside the `Legal Name` rect. Its declaration answers are hand-placed `X` characters that drift 2–8 pt vertically from their rows, with a row pitch of about 13.3 pt.
- In PDF.js, `getFieldObjects()` returned nothing for sample A, but `page.getAnnotations()` returned every widget with `fieldName`, `fieldValue` and `rect`.
- The form's own field names are unreliable. `PLMN7` is reused on six different credit-card cells, `fill_35` and `Holding Institution Bank Amount` are reused, and the share-count fields are called `1` and `2`. In AcroForm, widgets that share a name share one value.

Decisions already taken with the user: Bun + Hono, a raw binary body, `/api/v1` prefix, no auth, Zod for the response shape and env, missing net-worth inputs returned as a 422 failure result, parse failures caught with a commented AI-fallback TODO (OpenAI planned), ambiguous marks left unanswered with a warning.

## Goals / Non-Goals

**Goals:**
- One field map (page + box per output field) that serves fillable and flattened V2.1 PDFs.
- Plain functions with data tables, easy for a junior developer to read and test.
- Expected failures (incomplete net worth, no applicant) flow as returned results, not exceptions. Exceptions are only for "could not parse" and real bugs.
- One clearly marked place where the AI fallback will be added later.

**Non-Goals:**
- Building the AI fallback or adding any AI SDK in this change.
- Fields the output does not need: SIN, phones, email, address history, marital status, gender, rates, payments, maturity dates, institutions.
- A DI container, repositories, classes per field, or a plugin system.

## Decisions

### 1. Stack: Bun + Hono + TypeScript + Zod + unpdf
- **Hono** on **Bun** (`export default { port, fetch: app.fetch }`). Tests use `bun test` and `app.request()`, with no server or port needed.
- **Raw body**: the handler reads `await c.req.arrayBuffer()`. `bodyLimit({ maxSize: MAX_FILE_MB * 1024 * 1024, onError })` from `hono/body-limit` returns 413 `file_too_large`. 20 MB is well under Bun's default 128 MiB request cap, so no Bun setting is needed.
- **unpdf** (UnJS) ships a serverless build of PDF.js (6.5.438) and sets font and CMap defaults itself. `getDocumentProxy(bytes)` returns the standard PDF.js `PDFDocumentProxy`, so `page.getAnnotations()` (widget values with boxes) and `page.getTextContent()` (text items with coordinates) work as usual. A spike on Bun 1.4.2 with both samples gave the same counts as under Node (fillable: 230 widgets, 65 filled; flattened: name text inside the `Legal Name` box; 3/3 anchors), with no warnings. Plain `pdfjs-dist` (legacy build) also ran but warned about `standardFontDataUrl`. `pdf-parse` was rejected because it returns text without positions. The caller owns cleanup: always `await pdf.loadingTask.destroy()` in a `finally`.
- **Zod**: `src/schemas/application.ts` defines the response `data` schema and `net_worth` schema. `src/config.ts` parses env (`PORT` default 3000, `MAX_FILE_MB` default 20, `LOG_LEVEL`) on startup and exits with a clear message if it is invalid.
- **pdf-lib** is a dev dependency only, used to build synthetic test PDFs.

### 2. Locate by position, clean by regex
Values are found by **box coordinates**, not by regex over a text dump. A `pdftotext -layout` dump already moved sample B's X marks onto the wrong lines. Regex only cleans a found string:
- Money matches `^\$?\s*-?[\d,]+(\.\d+)?$` and becomes a number. Anything else is "unreadable".
- Dates: `YYYY-MM-DD`, `Month D, YYYY`, and `DD/MM/YYYY` or `MM/DD/YYYY` only when one part is above 12. Otherwise unreadable.

Each cleaner returns `{ value, unreadable }`, so the caller decides whether that is a warning (date, income) or a required-input failure (asset or liability money).

### 3. Field map keyed by our own names, using V2.1 boxes
`src/forms/application-v21/field-map.ts` is a plain table: `{ key, page, rect: [x1, y1, x2, y2] }`, in PDF points with the origin at bottom-left, the same space `getAnnotations()` and `getTextContent()` use. Keys are ours (`applicant1.name`, `property2.mortgage1.amount`, ...), not the form's broken field names. Rects are copied from the fillable sample's widgets.

| Output | Page | Form widget (source of rect) |
|---|---|---|
| applicant 1 name / DOB / employer / gross income | 1 | `Legal Name`, `Date of Birth`, `Current Employer`, `Gross Income` |
| applicant 2 name / DOB / employer / gross income | 1 | `Legal Name_2`, `Date1_af_date`, `Current Employer_2`, `Gross Income2` |
| other income free-text box | 1 | `Please provide details of other sources of income` |
| property 1–4 address, city, province, postcode | 2 | `Address_4..7`, `City_4..7`, `Province_5..8`, `Post Code_5..8` |
| property 1–4 valuation | 2 | `Valuation`, `Valuation1`, `Valuation2`, `Valuation4` |
| property n mortgage k amount (n=1–4, k=1–3) | 2 | `P{n}M{k}` |
| company 1–3 name / value | 2 | `Company 1..3`, `VOC 1..3` |
| companies free-text box | 2 | `If you own more than 3 companies...` |
| savings 1–3 / RRSP 1–3 / stocks 1–3 amounts | 2 | `Amt SS1..3` / `Amt SS4..6` / `Amt SS7..9` |
| accounts receivable / other assets | 2 | `Amt SS10` / `Amt SS11` |
| vehicle 1–2 current value / monthly loan payment | 3 | `CV1`, `CV2` / `CVMM1`, `CVMM2` |
| vehicles and liabilities free-text boxes | 3 | `If you own more vehicles...`, `If you owe more liabilities...` |
| personal loan 1–3 balance | 3 | `PLMN4..6` |
| credit card 1–3 balance | 3 | the three `PLMN7` widgets at x≈334 (told apart by rect) |
| declarations 1–8 Yes / No | 3 | `Check Box3..18` (odd numbers Yes, even numbers No, top to bottom) |
| declaration amounts owing (taxes, mortgage, CRA) | 3 | `Text7`, `Text8`, `Text9` |

Property address = address, city, province and postcode joined with `, `, skipping blanks.

### 4. One normalised page model, two readers (adapter + strategy)
`loadPdf(bytes)` turns PDF.js output (via `unpdf`) into simple data: `pages[] = { widgets: {rect, value, kind}[], texts: {str, x, y, width, height}[] }`. Nothing else imports `unpdf`. `readFieldValues(pages, fieldMap)` then picks one reader per PDF:
- **Widget reader**: used when any widget has a non-empty value. For each map entry, take the widget whose rect matches the entry's rect within 2 pt. Checkbox widgets count as ticked when their value is not `Off`/empty.
- **Text reader**: used otherwise. For each map entry, collect text items whose position falls inside the rect, padded 3 pt left and right and 4 pt up and down. Join them left to right, and join lines top to bottom with a space. Ignore text that equals a known static label (the small list of labels that overlap value boxes, such as `Amount 1`).

Both readers return the same `Record<key, string | boolean | null>`, so everything after this point has one code path.

### 5. Layout fingerprint before reading
`checkLayout(pages)` requires 4 pages and a list of anchor labels, such as `COMPANIES OWNED` on page 2 and `LIABILITIES` and `DECLARATIONS` on page 3, each found in the text items within ±2 pt of its recorded position. Anchor positions are recorded from the samples during implementation. A miss throws `ParseError`, which the service turns into `could_not_parse` (decision 8).

### 6. Declaration marks on flattened forms
Rows are the 8 checkbox row centres, taken from the checkbox rects. Columns are the Yes and No x-bands. A mark is a text item whose trimmed text is one of `X x ✔ ✓ ✗ ✘`. First, take the mark's glyph extent (baseline to about cap height, 0.72 × font size) and check which boxes in its column it overlaps: if it overlaps exactly one box, by at least 1 pt, it belongs to that row. Typed marks in sample B often rest on a box's bottom edge, which a person still reads as that row. Otherwise (no box, or two), use the mark's vertical centre and find the nearest row. Accept it only if that distance is at most 0.4 × row pitch **and** at least 3 pt closer than the next row. Otherwise the mark is ambiguous and produces a warning. No mark gives unanswered, and marks in both columns give ambiguous. Keep these constants in one place, and do not tune them until the samples come out "clean".

### 7. Building `data`, red flags and net worth as pure functions
`src/domain/` holds functions with no I/O: `parseMoney`, `parseDate`, `buildApplicants`, `buildProperties`, `buildCompanies`, `sumItems` (blank = 0), `buildRedFlags`, `calculateNetWorth`. Builders return `{ value, warnings, missingInputs }`:
- `missingInputs` collects required-input problems from the net-worth spec: property with an address but no value, company with a name but no value, and any asset, liability or mortgage money that is unreadable. Each is recorded as a path such as `properties_owned[1].value` or `other_assets.savings[0]`.
- An unreadable item counts as 0 in its total, so the partial `data` in a failure response still has numbers. The failure itself is what signals the problem.

Red flag messages are fixed strings in one table:

| Question | Flag when | Message |
|---|---|---|
| Suits or judgements | Yes | `Has suits or judgements against them` |
| Bankruptcy | Yes | `Has gone through bankruptcy` |
| Assets pledged | Yes | `Has assets pledged or unavailable for debts` |
| Marriage or separation agreement | Yes | `Has assets in a marriage or separation agreement` |
| Guarantor of another's debt | Yes | `Is endorser or guarantor of another person's debt` |
| Property taxes paid up to date | No | `Property taxes not up to date` |
| Mortgage payments up to date | No | `Mortgage payments not up to date` |
| Owes personal taxes to CRA | Yes | `Owes personal taxes to the CRA` |

When an amount owing is present, append `(amount owing: <number>)`.

### 8. Result type for expected failures, one catch for parse failures
`extractApplication(bytes)` returns a plain discriminated union. Nothing is thrown for expected outcomes:

```ts
type ExtractResult =
  | { ok: true; data: ApplicationData; net_worth: NetWorth; warnings: string[] }
  | { ok: false; status: 422; code: "net_worth_incomplete"; missing_inputs: string[]; data: ApplicationData; warnings: string[] }
  | { ok: false; status: 422; code: "no_applicant_found" }
  | { ok: false; status: 422; code: "could_not_parse" };
```

The PDF reading steps (load → layout check → read fields) run inside **one** `try/catch` in `extractApplication`:

```ts
try {
  pages = await loadPdf(bytes);
  checkLayout(pages);
  fields = readFieldValues(pages, FIELD_MAP);
} catch (error) {
  // TODO(ai-fallback): when the deterministic parser fails, send the PDF to OpenAI
  // with ApplicationDataSchema (zod) as the structured-output schema, then continue
  // with the same buildApplication → calculateNetWorth steps below.
  // Not built yet: needs client approval of the provider and data residency.
  return { ok: false, status: 422, code: "could_not_parse" };
}
```

The TODO is a comment only. No import, env var or API key is needed, and nothing in the response mentions AI. Building `data` and net worth runs after the catch and returns results normally.

The document-type registry (`src/extraction/registry.ts`, `{ application: extractApplication }`) stays a one-line map so later types plug in without changing the route.

### 9. Route
`POST /api/v1/extract/application` runs `bodyLimit` → `arrayBuffer()`. An empty body gives 400 `missing_file`, and a body not starting with `%PDF-` gives 400 `invalid_file_type`. Then it calls `extractDocument(bytes, "application")` and maps the result:
- `ok: true` → parse the body with the Zod response schema → 200 `{ document_type, data, net_worth, warnings }`.
- `ok: false` → the status from the result, `{ error: { code, message, missing_inputs? }, data?, warnings? }`, with fixed messages per code.

`app.onError` catches real bugs, including a Zod parse failure, and returns 500 `internal_error` without echoing the error message. `GET /api/v1/health` returns `{"status":"ok"}`.

### 10. Response examples (synthetic)
Success:
```json
{
  "document_type": "application",
  "data": {
    "applicants": [{ "full_name": "John Doe", "role": "primary", "date_of_birth": "1980-05-14", "employer": "ABC Ltd", "gross_annual_income": 95000 }],
    "companies": [{ "name": "1234567 BC Ltd", "value": 250000 }],
    "properties_owned": [{ "address": "456 Oak Ave, Surrey, BC", "value": 1200000, "mortgages": [{ "balance": 600000, "lender": null }] }],
    "other_assets_total": 128000,
    "other_liabilities_total": 18000,
    "declarations_red_flags": ["Has gone through bankruptcy"]
  },
  "net_worth": { "value": 960000, "total_assets": 1578000, "total_liabilities": 618000 },
  "warnings": []
}
```
Incomplete:
```json
{
  "error": { "code": "net_worth_incomplete", "message": "Net worth needs values that are missing or unreadable.", "missing_inputs": ["properties_owned[0].value"] },
  "data": { "...": "partial data as above" },
  "warnings": []
}
```

### 11. Layout
```
src/
  index.ts                  export default { port, fetch: app.fetch }
  app.ts                    Hono app: routes, onError, request logger
  config.ts                 zod env schema
  routes/extract-application.ts
  extraction/registry.ts    extractDocument(bytes, type)
  schemas/application.ts    zod: ApplicationDataSchema, NetWorthSchema, response schema
  pdf/load-pdf.ts           unpdf (PDF.js) → normalised pages
  pdf/read-fields.ts        widget reader + text reader + mark placement
  forms/application-v21/    field-map.ts, anchors.ts, extract-application.ts
  domain/                   parse.ts, application.ts, red-flags.ts, net-worth.ts
tests/
  unit/                     domain + readers (built from in-memory page objects)
  route/                    app.request() with synthetic PDFs
  fixtures/                 synthetic PDFs only (committed)
scripts/
  make-fixtures.ts          fills a blank V2.1 form with fake data, writes fillable + flattened copies
  check-samples.ts          runs real PDFs in samples/ against expected JSON in samples/ (both gitignored)
```

### 12. Logging
A small custom middleware logs one line per request: method, path, status, duration in ms, body size and error code. Hono's built-in `logger()` is not used, so the format stays under our control. Bodies and extracted values are never logged. The PDF bytes live only in memory for the request.

## Risks / Trade-offs

- [unpdf pins one PDF.js version and is a smaller project than PDF.js itself] → The page model in `load-pdf.ts` is the only place that touches it. Switching to `pdfjs-dist` legacy build means changing that one file and passing `standardFontDataUrl`.
- [Other form versions or scans exist in the deal folders] → They return `could_not_parse` today. The AI fallback TODO marks where they will be handled.
- [Field map rects come from one fillable sample] → The flattened sample confirms the key boxes. `check-samples` must pass on both, and on more V2.1 applications when provided.
- [Hand-placed marks drift (up to ~8 pt seen)] → A mark touching exactly one box takes that row; anything else uses the strict nearest-row rule with an "ambiguous" warning. Marks between two boxes still need a human to confirm.
- [Strict required inputs: one unreadable amount fails the whole request] → This is intended (user decision). The failure still returns the partial `data` and the exact paths, so the broker can fix the input.
- [Values that overflow their box] → 4 pt vertical padding and joining multi-line text. `check-samples` catches anything lost.
- [Shared AcroForm names (`PLMN7` ×6) can copy one typed value into six cells of a fillable form] → Rect-based reading takes each cell's own widget. Add a warning when several credit-card cells hold the same value.
- [Synthetic fixtures need a blank V2.1 PDF] → Export the client's blank protected form to PDF, or ask the client for one. Never build fixtures from a real application.

## Migration Plan

Greenfield, with nothing to migrate. Run locally with `bun run dev`. Deployment and hosting (Canada region) are out of scope for this change.

## Open Questions

- Is the form's "Gross Income" annual or monthly? The output assumes annual and copies the value as is.
- In both samples, the "property taxes up to date" and "mortgage payments up to date" questions are marked **No**. Read literally, that is arrears, and it will raise red flags. Applicants may be misreading these inverted questions, so the client should confirm how brokers treat this today.
- Mortgage lender names are not on the V2.1 form, so `lender` stays `null`. They could come later from mortgage statements.
- Which OpenAI model to use and how to get data-residency approval, for the later AI fallback change.
