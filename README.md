# one-sovereign-backend

HTTP service that turns one **Freedom Capital Application Form V2.1** PDF (4 pages, fillable or printed flat) into a small JSON: applicants, companies, properties with mortgages, other asset and liability totals, declaration red flags, and a combined net worth computed in code.

Files are never stored, and extracted values are never logged.

## Run

```sh
bun install
bun run dev        # http://localhost:3000
bun test
bun run typecheck
```

Env (all optional): `NODE_ENV` (`production` default: JSON logs; `development`: readable logs, set by `bun run dev`), `PORT` (3000), `MAX_FILE_MB` (20), `LOG_LEVEL` (`debug` | `info` | `warn` | `error` | `silent`), `CORS_ORIGIN` (`http://localhost:3001`: comma-separated browser origins allowed to call the API, e.g. the frontend).

Logs are JSON lines (pino) with a request id, method, path, status, response time and error code. They never include bodies or extracted values. SIGINT/SIGTERM let in-flight requests finish before exit.

## API

### `POST /api/v1/extract/application`

The request body is the raw PDF bytes. No multipart, no JSON wrapper.

**Postman:** Body tab → **binary** → select the PDF → Send.

**curl:**

```sh
bun run write-test-pdf   # writes synthetic John Doe PDFs into tests/fixtures/
curl -s -X POST http://localhost:3000/api/v1/extract/application \
  --data-binary @tests/fixtures/john-doe-flattened.pdf \
  -H "Content-Type: application/pdf"
```

**200 success:**

```json
{
  "document_type": "application",
  "data": {
    "applicants": [
      {
        "full_name": "John Doe",
        "role": "primary",
        "date_of_birth": "1980-05-14",
        "employer": "ABC Ltd",
        "gross_annual_income": 95000
      }
    ],
    "companies": [{ "name": "1234567 BC Ltd", "value": 250000 }],
    "properties_owned": [
      {
        "address": "456 Oak Ave, Surrey, BC",
        "value": 1200000,
        "mortgages": [{ "balance": 600000, "lender": null }]
      }
    ],
    "other_assets_total": 128000,
    "other_liabilities_total": 18000,
    "declarations_red_flags": ["Has gone through bankruptcy"]
  },
  "net_worth": {
    "value": 960000,
    "total_assets": 1578000,
    "total_liabilities": 618000
  },
  "warnings": []
}
```

`warnings` lists things a person must check: unreadable dates or income, unanswered or ambiguous declarations, vehicle loans with no balance on the form, and free-text "more" boxes.

**Failures** always have `{ "error": { "code", "message" } }`:

| Status | Code                   | When                                                                                                                                                        |
| ------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | `missing_file`         | Empty body                                                                                                                                                  |
| 400    | `invalid_file_type`    | Body does not start with `%PDF-` (also multipart bodies)                                                                                                    |
| 413    | `file_too_large`       | Body over `MAX_FILE_MB`                                                                                                                                     |
| 422    | `could_not_parse`      | Corrupt, encrypted or scanned PDF, or not a V2.1 layout                                                                                                     |
| 422    | `no_applicant_found`   | No applicant name on the form                                                                                                                               |
| 422    | `net_worth_incomplete` | A needed value is missing or unreadable. Also returns `error.missing_inputs` (paths such as `properties_owned[0].value`), the partial `data` and `warnings` |
| 500    | `internal_error`       | Bug                                                                                                                                                         |

### `POST /api/v1/extract/:docType?case_id=<id>`

AI retrieval for other document types. Body is the raw PDF bytes (same rules as the application route). Types that accept office files (`personal-net-worth`, `bio`) also take a raw `.docx` or `.xlsx` file; it is sent to the text model as a file, with no page inspect or vision step. Only the text of a `.docx` is read, not images inside it. Supported `docType`: `credit-bureau`, `personal-net-worth`, `incorporation`, `financial-statements`, `purchase-sale`, `appraisal`, `bio`.

The response and stored result also have `warnings` (string array): data-quality notes from a per-type check, e.g. for `personal-net-worth` when asset or liability rows do not add up to the stated totals, or the stated net worth is not assets minus liabilities. It is `[]` for types with no check. `needs_review` (boolean) is `true` whenever `warnings` is not empty: a person must look at that result before anyone relies on it. For `personal-net-worth` it is also set when no people or no asset rows were found, or when the statement prints no totals to check against. `meta.input` is `pdf`, `docx` or `xlsx`.

`incorporation` returns each company in the packet (name, number, directors, share classes) and every Central Securities Register row as a shareholder. Cancelled certificates have `is_current: false` and `transferred_to`; only `is_current: true` rows are current holders. `holder_type` is `person`, `company` or `trust`. Each share class has `total_issued` (the CSR's per-class total). It has no percent field: work it out from shares and the class `total_issued`. Its check puts these in `warnings` (and sets `needs_review`): a missing company name, number, director or register row; a shareholder class not in the authorized list; current holders not adding up to a class total; the same incorporation number on two companies.

`financial-statements` returns the company name, accountant firm, report date, engagement type and one entry per year column (newest first) with the printed balance sheet and income figures. Brackets are negative, `-` is 0, a figure that is not printed is `null`. Its check warns on: no company name, no years, a year with no period end, total assets not equal to liabilities plus equity (±$1), or years not newest first. It does not decide which figure is the company's net worth.

`personal-net-worth` returns the people on the statement (role `borrower`, `spouse` or `other`), the asset and liability rows, and the stated totals. It has no SIN field, so a SIN is never returned or stored. The `.xlsx` path sends the raw sheet (SIN included) to OpenAI because it cannot be masked first.

`purchase-sale` reads a British Columbia purchase and sale document (contract, offer, addendum, subject removal or extension). It returns the document kind, contract and acceptance dates, buyers and sellers, properties (address, unit, legal description, PID), purchase price, deposits with their due conditions, completion date or terms, possession and adjustment dates, subjects with deadlines and removal dates, and the assignment and presale flags. Filled-in values are taken from the image findings over the blank page text. Its check warns on: a contract or offer with no purchase price, no property address, or no completion date and no completion terms; deposits adding up to more than the purchase price; and a subject deadline after the completion date.

`appraisal` reads a residential form or narrative appraisal report. It returns the appraiser, dates, report kind, address, legal description, PID, each printed value (label, kind `as_is` / `as_complete` / `land` / `other`, amount, hypothetical flag), lot size, square footage, beds, baths, year built, zoning, property type, and a `lots` list for multi-lot reports (never added up). `data.photo_pages` is worked out in code, not by the AI: pages with an image, under 600 characters of text and a "photo" or "view of" caption, plus following short image pages until a map or floor plan. Photo pages are never sent to the AI; the first 15 other pages are. Its check warns on: no address and no PID, no values, no `as_is` or `as_complete` value, no zoning, no photo pages.

Appraisal pages almost all carry a logo or watermark, so it uses `visionOnlyWithoutText`: a page goes to vision only when its text is unreadable or missing, whether or not it has an image.

`bio` reads an emailed bio, resume, written bio or company profile (PDF or `.docx`), e.g. `POST /api/v1/extract/bio?case_id=jas`. It returns `source_kind`, `people` (role, current job, education, businesses, past projects, summary) and `companies` (description, specialties, past projects, summary). Each past project is its own row. The schema has no phone or email fields. A PDF page goes to vision only when its text is unreadable, and only the first 6 pages are read. Its check warns on: no people and no companies, an empty summary, a project with no name and no address, and a summary with a $ figure beside "net worth", "income" or "beacon".

Pipeline: pages with any image (except types with `visionOnlyWithoutText`), or with garbled/near-empty text (custom-font PDFs), go to the vision model as a small PDF, then the page text (SINs masked) plus those findings go to the text model. Only the first `maxPages` pages of each type are used, except types with `allPages` (`incorporation`), which send every page up to a hard cap of 20 and skip pages whose text exactly repeats an earlier page. `meta.skipped_pages` lists the skipped page numbers (`[]` when none). Repeats are removed before the cap; pages the cap still cuts are listed in `meta.dropped_pages` and add a warning. Types with `warnWhenCut` (such as `purchase-sale`, which reads only the first 16 pages) also list the pages they cut in `meta.dropped_pages` and add a warning that the page limit was hit. The result is returned and also kept in memory (lost on restart; use `bun run start`, not `dev`, when you want to list results).

Errors: `missing_case_id` 400, `missing_file` 400, `invalid_file_type` 400 (not a PDF, an office file sent to a type that does not accept it, or a zip that is not docx or xlsx), `unknown_document_type` 404, `file_too_large` 413, `could_not_parse` 422, `ai_failed` 502, `ai_not_configured` 503.

### `GET /api/v1/results?case_id=<id>`

Lists stored AI results, optionally for one case.

Env vars (put them in `.env`): `OPENAI_API_KEY` (optional, AI routes answer 503 without it), `TEXT_MODEL` (default `gpt-5-nano`), `VISION_MODEL` (default `gpt-5-mini`), `VISION_DETAIL` (`auto|low|high`, default `high`).

Run a type over local samples: `bun run ai-samples credit-bureau` (reads the PDFs, and the `.docx` / `.xlsx` files for types that accept them, in `samples/credit-bureau/train` and `/test`, writes `samples/output/`).

### `GET /api/v1/health`

`{"status":"ok"}`

## Checking real samples (local only)

Put real application PDFs in `samples/application/` (gitignored) with a hand-written `<name>.expected.json` next to each (the full `extractApplication` result). `bun run check-samples` prints matching files or the differing field paths, never values.
