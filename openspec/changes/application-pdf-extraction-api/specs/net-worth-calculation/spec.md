# Spec Delta

## Purpose

Computes one combined personal net worth per application from extracted assets and liabilities with a fixed formula in code, and refuses to produce a figure when a value it needs is missing or unreadable.

## ADDED Requirements

### Requirement: Net worth formula
The system SHALL compute net worth as `(sum of property values + sum of company values + other_assets_total) − (sum of mortgage balances + other_liabilities_total)` from the extracted `data`. A successful response SHALL return `net_worth` as an object with `value`, `total_assets` and `total_liabilities`.

#### Scenario: Example calculation
- **WHEN** `data` has one property worth 1,200,000 with one mortgage of 600,000, one company worth 250,000, `other_assets_total` 128,000 and `other_liabilities_total` 18,000
- **THEN** `net_worth.total_assets` is `1578000`
- **AND** `net_worth.total_liabilities` is `618000`
- **AND** `net_worth.value` is `960000`

#### Scenario: Negative net worth
- **WHEN** liabilities are larger than assets
- **THEN** `net_worth.value` is a negative number

#### Scenario: Nothing owned or owed
- **WHEN** the form has no properties, no companies and blank asset and liability sections
- **THEN** `net_worth` is `{"value":0,"total_assets":0,"total_liabilities":0}`

### Requirement: Required inputs
Net worth SHALL count as incomplete when any of these is true: a listed property (one with an address) has no value, a listed company (one with a name) has no value, a mortgage amount has text that is not a number, or any asset or liability amount has text that is not a number. A blank asset or liability item SHALL count as `0` and SHALL NOT make net worth incomplete.

#### Scenario: Property without a valuation
- **WHEN** the second property has an address but a blank valuation
- **THEN** net worth is incomplete with missing input `properties_owned[1].value`

#### Scenario: Company without a value
- **WHEN** company row 1 has a name but no value
- **THEN** net worth is incomplete with missing input `companies[0].value`

#### Scenario: Unreadable amount
- **WHEN** the savings amount field contains `approx 20k`
- **THEN** net worth is incomplete with a missing input naming the savings amount

#### Scenario: Blank items are zero
- **WHEN** every credit card balance is blank
- **THEN** net worth is not incomplete because of them

### Requirement: Incomplete net worth response
When net worth is incomplete, the request SHALL fail with HTTP 422 and a body holding `error` (`code: "net_worth_incomplete"`, `message`, `missing_inputs`: array of paths), plus the partial `data` and `warnings`. This SHALL be returned as a normal failure result, not raised as an exception.

#### Scenario: Failure body
- **WHEN** net worth is incomplete because `properties_owned[0].value` is missing
- **THEN** the response status is 422
- **AND** `error.code` is `net_worth_incomplete` and `error.missing_inputs` is `["properties_owned[0].value"]`
- **AND** the body also holds the extracted `data` and `warnings`
- **AND** the body has no `net_worth` key

### Requirement: One net worth per application
The system SHALL return a single combined net worth for the whole application, including joint applications with two applicants, because the form records assets and liabilities once for all applicants.

#### Scenario: Joint application
- **WHEN** an application has a primary and a co-applicant
- **THEN** the response has one `net_worth` object, not one per applicant

### Requirement: Calculation is code only
Net worth SHALL be computed by deterministic code from the extracted values, never copied from a total written on the form and never produced by an AI model. The same inputs SHALL always give the same result.

#### Scenario: Same inputs, same result
- **WHEN** net worth is computed twice from the same `data`
- **THEN** both results are identical
