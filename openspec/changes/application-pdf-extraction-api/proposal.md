# Proposal

## Why

Brokers read each borrower's mortgage application PDF (Freedom Capital Application Form V2.1, 4 pages) by hand to pull out names, companies, properties, mortgages and declaration answers, then work out personal net worth for the lender Executive Summary. This is slow and error-prone. An API that turns one application PDF into a small, fixed JSON, with net worth computed in code, is the first building block of the deal engine: borrower documents → extracted fields → Executive Summary → human check → lenders.

The application form is a fixed template. Both sample applications use the same V2.1 layout: one is a live fillable PDF form and the other is the same form printed flat to PDF. The labels sit at identical coordinates in both, and the typed values in the flat copy fall inside the fillable copy's field boxes. So values can be read deterministically from known positions, which is free, instant, repeatable and unit-testable, and keeps borrower data on the server.

## What Changes

- New Bun + Hono + TypeScript HTTP service at the root of this project (single package, no monorepo or workspaces).
- New endpoint `POST /api/v1/extract/application`. The request body is the raw PDF bytes, the same as Postman's "binary" body. On success it returns:
  - `data`: the agreed lean application JSON (`applicants`, `companies`, `properties_owned`, `other_assets_total`, `other_liabilities_total`, `declarations_red_flags`).
  - `net_worth`: computed in code as `(property values + company values + other assets) − (mortgage balances + other liabilities)`, one combined figure per application.
  - `warnings`: things a human must check, such as ambiguous or unanswered declarations and vehicle loans with no balance.
- Template-based extraction for Freedom Capital Application Form V2.1. Values are read from fixed field boxes: from live form fields when the PDF is fillable, and from positioned text when it was printed flat. Regex only cleans values (money, dates).
- If net worth cannot be calculated because a needed value is missing or unreadable, the request fails with a 422 response that lists the missing inputs and still returns the partial data. This is a normal failure response, not a thrown error.
- If the PDF cannot be parsed (corrupt file, scan, unknown form version), the failure is caught inside the extraction service and the user gets a plain "could not parse" response. The catch block is the future AI fallback point. For now it holds only a TODO comment, and nothing about AI is shown to the user or required to run the service.
- Zod schemas define the response shape, which is validated before it is returned, and the env config. The same response schema will later serve as the AI structured-output schema.
- Uploaded files and results are not stored, and extracted values are not logged. No authentication yet (local use only).

## Capabilities

### New Capabilities
- `application-extraction`: Accepting a mortgage application PDF as a raw binary request, validating it, reading the agreed fields from the V2.1 layout, deriving totals and declaration red flags, and returning the lean JSON, warnings or a failure response.
- `net-worth-calculation`: Computing one combined personal net worth from extracted assets and liabilities with a fixed formula, and deciding when the inputs are too incomplete to compute it. Kept separate because later document types, such as the net worth statement, will reuse it.

### Modified Capabilities
- None (no existing specs).

## Impact

- **New code**: `package.json`, `tsconfig.json`, `src/` (Hono app, route, PDF reading, V2.1 field map, extraction service, domain functions, Zod schemas), `tests/`.
- **New dependencies**: `hono`, `zod`, `unpdf` (serverless build of PDF.js); dev: `pdf-lib`, `@types/bun`, `typescript`. Tests use `bun test`. No AI SDK yet.
- **New API**: `POST /api/v1/extract/application`, `GET /api/v1/health`.
- **Test data**: real application PDFs contain borrower PII and stay out of git, as do their expected outputs. Committed tests use synthetic PDFs.
- **Out of scope**: the AI fallback itself (planned with OpenAI, TODO comment only), other document types, authentication, storage/database, async jobs, Executive Summary generation, review UI, per-applicant net worth split.
