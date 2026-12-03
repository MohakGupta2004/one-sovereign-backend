# Spec Delta

## Purpose

Turns one Freedom Capital mortgage application PDF, sent as raw bytes, into a small, fixed JSON of the fields a broker needs for the Executive Summary and for their own checks, without storing the file or sending it anywhere.

## ADDED Requirements

### Requirement: Application extraction endpoint
The system SHALL expose `POST /api/v1/extract/application`, which takes the raw PDF bytes as the request body (no multipart, no JSON wrapper) and responds with JSON. A successful response SHALL have HTTP status 200 and the top-level keys `document_type` (always `"application"`), `data`, `net_worth` and `warnings`.

#### Scenario: Valid application returns the extraction
- **WHEN** a client sends a filled Freedom Capital Application Form V2.1 PDF as the binary body, as Postman's "binary" body option does
- **THEN** the response status is 200
- **AND** the body contains `document_type: "application"`, a `data` object, a `net_worth` object and a `warnings` array

#### Scenario: Health check
- **WHEN** a client calls `GET /api/v1/health`
- **THEN** the response status is 200 with body `{"status":"ok"}`

### Requirement: Error response format
Every failed request SHALL return a JSON body with an `error` object holding string fields `code` and `message`. The message SHALL be readable by a person and SHALL NOT contain values from the uploaded document. Failure responses that carry extra fields are defined in their own requirements.

#### Scenario: Error body shape
- **WHEN** a request to `POST /api/v1/extract/application` fails
- **THEN** the body has an `error` object with string fields `code` and `message`

### Requirement: Upload validation
Before parsing, the system SHALL reject an empty body (400 `missing_file`), a body larger than 20 MB (413 `file_too_large`) and a body that does not start with the PDF signature `%PDF-` (400 `invalid_file_type`). The request `Content-Type` SHALL NOT decide whether a body is a PDF.

#### Scenario: Empty body
- **WHEN** a client calls the endpoint with no body
- **THEN** the response status is 400 with error code `missing_file`

#### Scenario: Not a PDF
- **WHEN** a client sends PNG bytes with `Content-Type: application/pdf`
- **THEN** the response status is 400 with error code `invalid_file_type`

#### Scenario: Multipart sent by mistake
- **WHEN** a client sends a multipart/form-data body
- **THEN** the response status is 400 with error code `invalid_file_type`

#### Scenario: File too large
- **WHEN** a client sends a 25 MB PDF
- **THEN** the response status is 413 with error code `file_too_large`

### Requirement: Parse failure response
When a PDF passes upload validation but cannot be parsed as a supported application, the system SHALL respond 422 with error code `could_not_parse` and a generic message. The response SHALL NOT mention AI or any fallback. This covers corrupt or password-protected PDFs, PDFs with no text layer such as scans, and layouts that are not V2.1.

#### Scenario: Different document type
- **WHEN** a client sends a credit bureau report PDF
- **THEN** the response status is 422 with error code `could_not_parse`

#### Scenario: Scanned application
- **WHEN** a client sends an application scanned as images with no text layer
- **THEN** the response status is 422 with error code `could_not_parse`

#### Scenario: Corrupt PDF
- **WHEN** a client sends bytes that start with `%PDF-` but cannot be opened
- **THEN** the response status is 422 with error code `could_not_parse`

### Requirement: Supported layout check
Before reading any value, the system SHALL confirm that the PDF is a Freedom Capital Application Form V2.1 by finding known anchor labels at their expected positions. If the check fails, the request SHALL end as a parse failure and SHALL NOT return partial data.

#### Scenario: Older or changed form version
- **WHEN** a client sends an application form whose section labels are not at the V2.1 positions
- **THEN** the response status is 422 with error code `could_not_parse`
- **AND** the body contains no `data`

### Requirement: Fillable and flattened forms
The system SHALL extract the same fields from a V2.1 PDF whether its values are stored as live form fields (fillable PDF) or as plain text placed on the page (a form printed or flattened to PDF).

#### Scenario: Fillable form
- **WHEN** a client sends a V2.1 PDF with live form fields that hold values
- **THEN** the values come from those form fields

#### Scenario: Flattened form
- **WHEN** a client sends a V2.1 PDF with no live form field values but with typed values on the page
- **THEN** the same output fields are filled from the text found inside each field's box on the page

#### Scenario: Same data either way
- **WHEN** the same synthetic application is sent once as a fillable PDF and once flattened
- **THEN** both responses have identical `data`

### Requirement: Output data shape
`data` SHALL contain `applicants` (array of `full_name`, `role`, `date_of_birth`, `employer`, `gross_annual_income`), `companies` (array of `name`, `value`), `properties_owned` (array of `address`, `value`, `mortgages`, where each mortgage has `balance` and `lender`), `other_assets_total`, `other_liabilities_total` and `declarations_red_flags` (array of strings). No other keys SHALL appear, and every success response SHALL be checked against this shape before it is sent.

#### Scenario: Example shape
- **WHEN** an application for John Doe, born 14 May 1980, employed at ABC Ltd with gross income 95,000, owning 1234567 BC Ltd worth 250,000 and 456 Oak Ave, Surrey, BC worth 1,200,000 with one mortgage of 600,000, is extracted
- **THEN** `data.applicants[0]` is `{"full_name":"John Doe","role":"primary","date_of_birth":"1980-05-14","employer":"ABC Ltd","gross_annual_income":95000}`
- **AND** `data.companies[0]` is `{"name":"1234567 BC Ltd","value":250000}`
- **AND** `data.properties_owned[0]` is `{"address":"456 Oak Ave, Surrey, BC","value":1200000,"mortgages":[{"balance":600000,"lender":null}]}`

#### Scenario: Shape check fails
- **WHEN** the built result does not match the response shape (a programming error)
- **THEN** the response status is 500 with error code `internal_error`

### Requirement: Value formats
Money SHALL be a plain JSON number with currency symbols, thousands separators and spaces removed. Dates SHALL be `YYYY-MM-DD` strings. A blank field SHALL be `null`, apart from the totals, which follow the blank-section rule. A date or income value that is not blank but cannot be cleaned SHALL become `null` and add a warning naming the field.

#### Scenario: Money cleaning
- **WHEN** a valuation field contains `$1,200,000.00`
- **THEN** the output value is the number `1200000`

#### Scenario: Blank field
- **WHEN** the primary applicant's employer field is empty
- **THEN** `employer` is `null`

#### Scenario: Unreadable date of birth
- **WHEN** the date of birth field contains `03/04/1980`, where day and month cannot be told apart
- **THEN** `date_of_birth` is `null`
- **AND** `warnings` contains a message that the primary applicant's date of birth could not be read

### Requirement: Applicants
The system SHALL return one applicant for each applicant section of the form that has a legal name: the first section with role `"primary"` and the second with role `"co_applicant"`. An applicant section without a name SHALL be left out. If no applicant name is found, the system SHALL respond 422 with error code `no_applicant_found`.

#### Scenario: Joint application
- **WHEN** both applicant sections of one form have a legal name
- **THEN** `applicants` has two entries with roles `"primary"` and `"co_applicant"` in that order

#### Scenario: Single applicant
- **WHEN** only the first applicant section is filled
- **THEN** `applicants` has one entry with role `"primary"`

#### Scenario: Blank form
- **WHEN** a blank V2.1 form is sent
- **THEN** the response status is 422 with error code `no_applicant_found`

### Requirement: Companies and properties
The system SHALL return one company for each company row with a name, and one property for each property block that has an address or a valuation. Each property's `mortgages` SHALL hold one entry for each mortgage column with an amount, in column order. `lender` SHALL be `null`, because the V2.1 form has no lender field.

#### Scenario: Empty rows are skipped
- **WHEN** only company row 1 and property block 2 are filled
- **THEN** `companies` has one entry and `properties_owned` has one entry

#### Scenario: Several mortgages on one property
- **WHEN** a property block has amounts in mortgage columns 1 and 2
- **THEN** that property's `mortgages` has two entries in column order, each with `lender: null`

### Requirement: Other assets and other liabilities totals
`other_assets_total` SHALL be the sum of savings, RRSP and stocks/bonds amounts, accounts receivable, other assets and vehicle current values. `other_liabilities_total` SHALL be the sum of personal loan and credit card balances owing. A section with no values SHALL count as `0`.

#### Scenario: Assets total
- **WHEN** savings is 20,000, RRSP is 50,000, one vehicle is worth 58,000 and every other asset item is blank
- **THEN** `other_assets_total` is `128000`

#### Scenario: No liabilities written
- **WHEN** every personal loan and credit card balance is blank
- **THEN** `other_liabilities_total` is `0`

### Requirement: Declaration answers
The system SHALL read a Yes or No answer for each of the 8 declaration questions. On a flattened form, a mark (such as `X` or a tick) SHALL count for a row when it overlaps that row's box and no other box, or otherwise for the nearest row only when it is clearly closer to that row than to the next one. A question with no mark, with both Yes and No marked, or with a mark between rows SHALL be left unanswered and SHALL add a warning naming the question.

#### Scenario: Clear answer
- **WHEN** a mark sits inside the No box of the bankruptcy question
- **THEN** the bankruptcy answer is No

#### Scenario: Unanswered question
- **WHEN** the guarantor question has no mark
- **THEN** no red flag is raised for it
- **AND** `warnings` contains a message that the guarantor question is unanswered

#### Scenario: Mark resting on the box edge
- **WHEN** a typed `X` on a flattened form sits on the bottom edge of the guarantor question's No box, overlapping that box and no other
- **THEN** the guarantor answer is No
- **AND** no warning is added for that question

#### Scenario: Ambiguous mark
- **WHEN** a hand-placed mark on a flattened form sits about halfway between two question rows
- **THEN** neither question takes the answer from that mark and no red flag is raised from it
- **AND** `warnings` contains a message that the mark needs a human check

### Requirement: Declaration red flags
`declarations_red_flags` SHALL hold one fixed message for each answer that signals risk: Yes to suits or judgements, bankruptcy, pledged assets, marriage or separation agreement, being a guarantor, or owing personal taxes to the CRA; and No to property taxes paid up to date or mortgage payments up to date. When the form shows an amount owing for that question, the message SHALL include it.

#### Scenario: Bankruptcy
- **WHEN** the bankruptcy question is answered Yes
- **THEN** `declarations_red_flags` contains `"Has gone through bankruptcy"`

#### Scenario: Inverted question
- **WHEN** "Are all mortgage payments up to date?" is answered No with 4,500 owing
- **THEN** `declarations_red_flags` contains a message that mortgage payments are not up to date, with 4500 owing

#### Scenario: Safe answers
- **WHEN** every risk question is answered No and both "up to date" questions are answered Yes
- **THEN** `declarations_red_flags` is an empty array

### Requirement: Fields the form cannot supply
The system SHALL add a warning, and SHALL NOT guess a value, for information the V2.1 form does not hold in the shape the output needs: vehicle loans (the form has a monthly payment but no balance) and items written only in the free-text "more" boxes for companies, liabilities, vehicles or income.

#### Scenario: Vehicle loan payment
- **WHEN** a vehicle row has a monthly loan repayment
- **THEN** no vehicle loan amount is added to `other_liabilities_total`
- **AND** `warnings` contains a message that a vehicle loan exists but its balance is not on the form

#### Scenario: Free-text overflow box
- **WHEN** the "If you own more than 3 companies, please provide details" box has text
- **THEN** that text is not parsed into `companies`
- **AND** `warnings` contains a message that extra companies are listed in free text

### Requirement: No storage or logging of borrower data
The system SHALL NOT write the uploaded file or the extracted result to disk, a database or any external service, and SHALL NOT log extracted values or file contents. Logs MAY contain method, path, status code, duration, body size and error code.

#### Scenario: Request logging
- **WHEN** an application is extracted successfully
- **THEN** the log line for the request holds no applicant name, date of birth, address or amount
- **AND** no copy of the file remains after the response is sent

### Requirement: Deterministic output
Extracting the same PDF twice SHALL return identical response bodies.

#### Scenario: Repeat request
- **WHEN** the same application PDF is sent twice
- **THEN** both response bodies are identical
