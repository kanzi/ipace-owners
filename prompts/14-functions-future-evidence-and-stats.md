# Future Evidence and Statistics Functions Prompt

Use this prompt before implementing evidence sections beyond vehicle basics, evidence
uploads, admin review mutation, exports, or expanded public aggregate statistics.

## Goal

Extend the stored evidence model without weakening privacy, authorization, or data quality.

## Future Functions

Current public statistics are already served by the Go `PublicStats` Function from a
generated, consent-filtered aggregate snapshot. Future work should extend that path rather
than introducing a parallel browser query or static sample-data model.

Potential future Go Functions or handler extensions:

- `SubmitVehicleEvidence`: authenticated full vehicle evidence submission for evidence
  uploads, goodwill-payment amounts, expense, richer responsibility narratives,
  consent-review, and publication metadata. Campaign, structured service provider,
  server-derived repair duration, courtesy vehicle, parts-delay range, goodwill-payment
  received, miles-driven-while-faulty, warranty-cover, and dispute-status fields already live
  on private service/fault records.
- `AdminUpdateSubmission`: admin-only review status, verification level, exclusion,
  and moderation updates.
- `PublishPublicStats` or an admin-only `PublicStats` publish mode: explicit regeneration
  of anonymised aggregate statistics after review changes.
- Evidence upload Functions: authenticated upload URL generation, file metadata creation,
  server-side validation, and admin review workflows.
- Further export Functions: admin-only CSV/JSON exports with explicit audit logging.
  Private all-member service CSV export is implemented at `/api/admin/service-export`,
  with automatically redacted provider names and narrative text. It scans service records and
  batch-gets only related member/vehicle redaction data. The admin summary separately presents
  record types, dispute outcomes and normalised providers with explicit final-fix denominators
  and median/average/range; prompt 16 defines its scope and limitations. Survey CSV and
  member-owned CSV/Excel exports also already exist.

## Evidence Upload Rules

- Do not implement browser-direct public uploads without server-side validation.
- Validate file size, content type, extension, and expected content before storage.
- Generate storage keys server-side.
- Store uploaded evidence separately from JSON records.
- Tell owners to redact personal information they do not want stored.
- Never publish uploaded documents without explicit permission.

## Public Statistics Rules

- Public pages may show only anonymised aggregate data.
- Link Home to `/evidence-dashboard/` in both modes. Public v8 shows totals, latest SoH summaries and model-year, service-type and fault-duration counts only for bars with ten distinct consented owners. Count Executive Office contact records individually. Group valid fault-to-final-fix intervals in calendar days (0–6, 7–27, 28–89, 90+). Never infer downtime or charge-cap duration. Keep the SoH distribution, mileage and combined cohorts empty on the public endpoint. Retain model-year SoH estimates for the calculator.
- Link `/admin/evidence-dashboard/` only from Admin. Require verified Firebase admin access for `GET /api/admin/evidence` and private, no-store responses.
- Public pages should read aggregate data through `GET /api/public-stats`, backed by a
  generated snapshot, rather than querying canonical Firestore records from the browser or
  rendering placeholder sample figures as live data.
- Do not publish full VINs, registrations, owner names, email addresses, uploaded
  documents, or individual case narratives without explicit permission.
- Support verification levels:
  - self-reported;
  - document supplied;
  - reviewed by organiser;
  - duplicate checked.
- Treat exclusion from public statistics as review/publication status, not a verification
  level. Aggregates must exclude records whose review status is `excluded`.
- Public aggregate JSON can be stored in Cloud Storage or another generated snapshot
  location and served through `PublicStats`. Private member/account JSON must not be
  written to public static output.

## Admin Mutation Rules

- Every mutation Function must require server-side admin role verification.
- Validate mutation payloads against explicit enums.
- Preserve enough metadata for auditability: who changed what and when.
- Avoid destructive deletes as the default moderation action; prefer exclusion/status fields.

## Tests

Add tests before implementing each Function:

- unauthenticated rejection;
- authenticated non-admin rejection where relevant;
- admin success path where relevant;
- validation failures;
- storage shape and metadata;
- aggregate exclusion rules;
- no raw VIN/personal-data leakage in public responses.

## Validation

- Run `make test`.
- Run `make build`.
- Manually inspect public output for accidental private data exposure.
