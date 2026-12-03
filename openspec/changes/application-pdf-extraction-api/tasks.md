# Tasks

## 1. Project setup

- [x] 1.1 Create `package.json` (scripts `dev` = `bun --watch src/index.ts`, `start`, `test` = `bun test`, `typecheck` = `tsc --noEmit`, `make-fixtures`, `check-samples`), `tsconfig.json` (strict, Bun types) and `.gitignore` (`node_modules`, `samples/`, `.env`). Verify that `bun install` and `bun run typecheck` succeed
- [x] 1.2 Add dependencies `hono`, `zod`, `unpdf`, and dev dependencies `pdf-lib`, `@types/bun`, `typescript`. Verify `bun test` runs (zero tests is fine)
- [x] 1.3 Implement `src/config.ts` (Zod env: `PORT` default 3000, `MAX_FILE_MB` default 20, `LOG_LEVEL`). Verify with unit tests: defaults apply, an invalid `PORT` gives a clear error

## 2. Value cleaning and domain functions

- [x] 2.1 Implement `parseMoney` and `parseDate` in `src/domain/parse.ts` per design §2, returning `{ value, unreadable }`. Verify with unit tests: `$1,200,000.00` → 1200000, blank → null and not unreadable, `approx 20k` → unreadable, `1980-05-14` / `14/05/1980` / `May 14, 1980` → `1980-05-14`, `03/04/1980` → unreadable
- [x] 2.2 Implement `sumItems` (blank = 0, unreadable recorded as a missing-input path) and the other-assets / other-liabilities totals in `src/domain/application.ts`. Verify with unit tests: "Assets total" = 128000, "No liabilities written" = 0, `approx 20k` savings → missing input, vehicle loan payment → warning and no liability
- [x] 2.3 Implement `buildApplicants`, `buildCompanies` and `buildProperties` (address joined from parts, empty rows skipped, mortgages in column order with `lender: null`, missing property or company value → missing input, unreadable DOB or income → null + warning, free-text boxes → warning). Verify with unit tests for the joint, single-applicant, empty-rows, several-mortgages, property-without-value and company-without-value scenarios
- [x] 2.4 Implement `buildRedFlags` in `src/domain/red-flags.ts` with the message table from design §7. Verify with unit tests: bankruptcy Yes, mortgage up-to-date No with 4500 owing, all-safe → `[]`, unanswered or ambiguous → no flag
- [x] 2.5 Implement `calculateNetWorth` in `src/domain/net-worth.ts`. Verify with unit tests for the spec's example (960000), negative, and all-zero scenarios
- [x] 2.6 Write the Zod schemas in `src/schemas/application.ts` (data, net_worth, success response). Verify with unit tests: the spec's John Doe example parses, and an extra key or a string amount is rejected

## 3. PDF reading

- [x] 3.1 Implement `loadPdf(bytes)` in `src/pdf/load-pdf.ts` (`unpdf` `getDocumentProxy`, `getAnnotations()` not `getFieldObjects()`, `pdf.loadingTask.destroy()` in a `finally`) returning normalised pages. Throw `ParseError` for corrupt or encrypted files. Verify with unit tests on a pdf-lib PDF with one field and one line of text, and on a corrupt buffer
- [x] 3.2 Implement the widget reader and text reader in `src/pdf/read-fields.ts` per design §4. Verify with unit tests on in-memory pages: value inside box, value 3 pt below box, static label inside box ignored, two lines joined, widget source chosen when any widget has a value
- [x] 3.3 Implement flattened declaration-mark placement per design §6. Verify with unit tests: mark on row, mark resting on its box edge → that row, mark ~7 pt off (between rows, touching two boxes) → ambiguous + warning, marks in both columns → ambiguous, no mark → unanswered, `✔` and `X` both accepted

## 4. V2.1 form template and extraction service

- [x] 4.1 Write `src/forms/application-v21/field-map.ts` with every entry from design §3, rects taken from the fillable sample's widgets (record names and rects only, never values). Verify with a unit test that the map has no duplicate keys and that every rect lies within 612 × 792
- [x] 4.2 Write `src/forms/application-v21/anchors.ts` and `checkLayout(pages)`. Verify with unit tests: matching pages pass; shifted anchor, 3-page document and no text layer all throw `ParseError`
- [x] 4.3 Implement `extractApplication(bytes)` returning the `ExtractResult` union from design §8, with the single `try/catch` around load → layout → read and the `TODO(ai-fallback)` comment exactly as in design (no AI import or env). Verify with unit tests: John Doe pages → `ok: true` with the exact spec output; missing property value → `net_worth_incomplete` with partial data; no names → `no_applicant_found`; a thrown `ParseError` → `could_not_parse`
- [x] 4.4 Add `src/extraction/registry.ts` (`extractDocument(bytes, type)`). Verify with a unit test that `application` calls `extractApplication`
- [ ] 4.5 Get a blank V2.1 PDF, either exported from the client's protected form or requested from the client, and write `scripts/make-fixtures.ts`. It fills the form with synthetic data (John Doe, a joint example, an incomplete example and a declarations example) and writes a fillable copy and a flattened copy, adding drifted `X` marks to the flattened one, into `tests/fixtures/`. Verify that `bun run make-fixtures` writes the files and that `pdftotext` on each shows only synthetic values

## 5. HTTP API

- [x] 5.1 Implement `src/app.ts` and `src/routes/extract-application.ts` per design §9 (bodyLimit 413, empty → `missing_file`, `%PDF-` check → `invalid_file_type`, result → response mapping, Zod check on success, `onError` → 500 `internal_error`, health route) and `src/index.ts`. Verify with `app.request()` tests: 200 on the fillable and flattened John Doe fixtures with identical `data`; 422 `net_worth_incomplete` body shape; 422 `no_applicant_found` (blank form); 422 `could_not_parse` (plain synthetic PDF and corrupt `%PDF-` bytes); 400 `missing_file`; 400 `invalid_file_type` (PNG bytes, multipart body); 413 `file_too_large`; health 200
- [x] 5.2 Implement the request-log middleware (design §12). Verify with a test that captures log output for a successful request and asserts that no synthetic name, DOB, address or amount appears, and that the same fixture sent twice gives identical bodies
- [x] 5.3 Write `README.md` (what it does, supported form version, `bun run dev`, Postman "binary" body steps, a `curl --data-binary @tests/fixtures/<file>.pdf -H "Content-Type: application/pdf"` example, success, failure and error codes). Verify that the curl example works as written against `bun run dev`

## 6. Real-sample check (local only)

- [ ] 6.1 Write `scripts/check-samples.ts`. It runs every `samples/application/*.pdf` through `extractApplication` and diffs against `samples/application/*.expected.json`, printing field paths only, never values. Hand-write the expected JSON for the two local samples by reading the PDFs. Verify that `bun run check-samples` reports matches or lists the differing paths. Fix the field map or tolerances, not the expected files, and record any declaration marks that stay ambiguous on purpose
- [x] 6.2 Confirm `git check-ignore samples/application/x.pdf` reports it ignored, and that no real borrower names or values appear in `src/`, `tests/` or `openspec/` (grep for the sample surnames)

## Workflow follow-up

- Later change: AI fallback with OpenAI at the `TODO(ai-fallback)` point, reusing the Zod data schema for structured output, once the client approves the provider and data residency.
- When the client provides more V2.1 applications, add them to `samples/application/` and re-run `check-samples`.
- Archive this change after review once all tasks are done.
