# Evidence Dashboard and Methodology Prompt

Implement or refine the admin evidence dashboard and public methodology pages.

## Goal

Show truthful, current aggregates from collected owner evidence without presenting
illustrative figures as real data.

## Evidence dashboard

- Align introductory paragraphs with both edges of the statistics and chart grids on desktop and mobile. Keep the usual reading width elsewhere.

- Present anonymised aggregate statistics only.
- Link Home to `/evidence-dashboard/` in both modes. Public v8 shows totals, latest SoH summaries and model-year, service-type and fault-duration counts only for bars with ten distinct consented owners. Count Executive Office contact records individually. Group valid fault-to-final-fix intervals in calendar days (0–6, 7–27, 28–89, 90+). Never infer downtime or charge-cap duration. Keep the SoH distribution, mileage and combined cohorts empty on the public endpoint. Retain model-year SoH estimates for the calculator.
- Link `/admin/evidence-dashboard/` only from Admin. Require verified Firebase admin access for `GET /api/admin/evidence` and private, no-store responses.
- Show only metrics supported by fields currently collected. Use a clear "Not collected"
  state where a value has no eligible observations, and do not render sample percentages.
- Include owners contributing data, cars registered, cars with eligible SoH, latest reported SoH
  mean, median and repeated mode(s), total SoH readings, service/fault records logged, cars with
  repeat readings, and average first-to-latest SoH change. Calculate central tendency from the
  same latest eligible reading per car; return every tied mode, or no mode if no value repeats.
- Publish fixed SoH cohort tables for mileage at the latest measurement, model year, and the two
  dimensions combined. Use mileage in miles, never the vehicle's current odometer as a substitute.
  Bands: under 25,000, 25,000–49,999, 50,000–74,999, 75,000–99,999, 100,000+ miles.
  Publish only groups with at least ten eligible cars. Include count, mean and median SoH,
  plus approximate median age at measurement (measurement year minus model year) only where
  at least ten age estimates exist; do not guess missing values. These are descriptive cohorts,
  not age or mileage-controlled causal estimates. Never expose individual observations.
- Include a visible disclaimer explaining:
  - voluntary submission bias,
  - verification levels,
  - anonymisation,
  - aggregation,
  - exclusions from public statistics where needed.
- Include summary statistic cards.
- Use the deduplicated Join-submission total for the public “Owners joined” counter. Treat email
  case and `+tag` addressing as one identity. Keep this distinct from verified Firebase Auth
  accounts and never expose either set of addresses.
- Include chart-like panels for currently collected distributions:
  - latest State of Health per car;
  - registered cars by model year.
- Add future panels only when their source fields are persisted, reviewed, and included in
  the public aggregate snapshot, such as:
  - HV battery work by model year,
  - modules replaced,
  - recall completion,
  - inside vs outside 8-year / 100,000-mile battery warranty,
  - average time off road,
  - loan car provision,
  - payment/goodwill outcomes,
  - warranty status at time of fault,
  - HV battery work type.
- Use accessible HTML/CSS chart representations with text labels and `aria-label` where needed.
- Link to the methodology page.
- Invite users to join and submit vehicle data.

## Methodology page

Explain:

- What data owners submit.
- How verification levels work.
- How duplicates will be detected.
- How raw personal data and VINs are protected.
- How public statistics are anonymised and aggregated.
- Why sample bias matters.
- Why structured data is more credible than forum anecdotes.
- How excluded or uncertain records are handled.

## Verification levels

Use a clear model such as:

- Self-reported.
- Document supplied.
- Reviewed.
- Duplicate-checked.
- Excluded from public statistics.

## Validation

- Run `make build`.
- Confirm no real private data appears in static output.
- Confirm no illustrative numbers remain in live statistic or chart elements.
