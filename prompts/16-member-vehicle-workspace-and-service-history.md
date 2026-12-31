# Member Vehicle Workspace and Service History Prompt

The September reminder may publish the aggregate participation total through
`GET /api/survey-participation`, fixed to the published September survey. This does not relax
the blind-voting rule: answer choices and outcome totals remain gated until submission.
The final-week marketing campaign excludes respondents using response document IDs and Auth
email lookup; it must not read answer content or expose respondent identities in previews.

Use this prompt when changing the signed-in member dashboard, SoH history presentation, or
service/fault records.

## Goal

Give members a full-width working view of each registered I-PACE. Support multiple cars
without compressing each car into a narrow dashboard column.

## Vehicle Navigation

- Render one selected vehicle at a time on desktop and mobile.
- Put registered vehicles in an accessible tab list above the workspace.
- Support Left and Right Arrow navigation between tabs.
- Keep Add vehicle as a separate button linking to the vehicle-basics form.
- Use registration as the tab label when available, otherwise a non-sensitive generated
  vehicle reference.
- Use My I-PACE Data for the dashboard title, heading and breadcrumb. Link it as Vehicles under My Account.
  The Vehicles button on Account links to `/member/dashboard/`.
  The selected vehicle header shows details and latest SoH. Place edit and delete
  controls there, with full-width panels. Keep contact details, preferences and both
  export controls on My Account. Do not repeat the car list there.

## State of Health History

- Show all dated SoH readings for the selected vehicle in an accessible SVG line graph.
- Include a readable table so exact values, dates, mileage, and sources do not depend on
  interpreting the graph.
- Provide an Add reading button that reveals a focused form.
- Post to `POST /api/submit-soh` with a Firebase ID token.
- Refresh private member data after a successful write while preserving the selected car.
- SoH measurement dates must not be in the future. Enforce this in the browser and in the
  Go handler.

## Service Events and Faults

Below SoH history, show a dated timeline for the selected car. Support these record types:

- service;
- fault;
- repair;
- recall;
- inspection;
- other.

Each record contains date, optional mileage, summary, optional details, and status (`open`,
`monitoring`, `resolved`, or `completed`). Members can add and edit records through
`POST /api/upsert-service-event`.
Service/fault event dates must not be in the future. Enforce this in the browser and in the
Go handler.

New records should default to `fault`. The form should also capture optional structured
evidence fields:

- a single service-provider lookup searchable by provider name, town, postcode, county, or
  address fragment, backed by a
  refreshable static snapshot of Jaguar UK's official Electric Vehicle Service directory;
  store the locator CI code, name, postcode, and member-confirmed authorised-JLR status;
  allow a member to enter a provider not present in the suggestions;
- related campaigns or recalls: `H441`, `H448`, `H570`, `H571`, `H572`, other, unsure,
  none, presented as a compact wrapping grid that remains overflow-safe at every width;
- final fix date; calculate days from fault to final fix on the server rather than accepting
  a member-entered duration, and show the same calculation in the browser as immediate help;
- whether a courtesy vehicle was offered and whether one was provided;
- the parts-delay range: none, up to one week, up to one month, up to two months, up to
  three months, or four months and over;
- whether a goodwill payment was received and optional miles driven whilst faulty;
- warranty cover in place at the time;
- responsibility or warranty dispute status.

Refresh `src/assets/data/jaguar-uk-service-providers.json` with
`make update-service-providers`. The generator queries the official Jaguar UK retailer
locator's Electric Vehicle Service and Electric Vehicle Battery Repair filters, retains
source/retrieval metadata, and rejects implausibly small results. This is a suggestion list,
not a warranty of current capability; the UI must tell members to confirm with the provider.

The Go Function must verify Firebase Auth, vehicle ownership, and existing-record ownership.
Store canonical records in Firestore `serviceEvents`, preserve creation/review metadata on
edits, and regenerate the private member snapshot after every successful write. Do not add
these records to public statistics until consent, moderation, and publication rules exist.

## Member data export

The Account page provides two authenticated downloads through
`GET /api/member-export?format=csv|xlsx`:

- `csv` is a ZIP containing separate `membership.csv`, `vehicles.csv`,
  `soh-readings.csv`, and `service-and-fault-history.csv` files.
- `xlsx` is a professionally formatted workbook with Summary, Membership, Vehicles,
  SoH History, and Service & Faults sheets. Add native SoH and event-type charts only when
  source rows exist.

Build both formats server-side from the authenticated member snapshot. Send the Firebase ID
token only in the Authorization header, return private no-store attachment responses, omit
internal identity IDs and email/VIN hashes, expose only the retained VIN final six characters,
and neutralise text that spreadsheet software could interpret as a formula. Empty datasets
remain valid exports. The browser should announce preparation, success, and failure states.

Commit a public sample workbook at
`public/downloads/sample-ipace-owner-data.xlsx`. Generate it through the production workbook
builder using fictional records only, including `.test` email addresses. Link it from the
member account export controls and the launch Updates post. The sample must retain the
production workbook structure: Summary, Membership, Vehicles, SoH History, and Service &
Faults sheets, plus native summary charts. Automated tests must verify its fictional
identity, sheet structure, representative totals, and chart parts.

## Tests

- Test unauthenticated rejection and input validation.
- Test ownership predicates for both user and vehicle IDs.
- Test Firebase Hosting route and browser bearer-token wiring.
- Test tab semantics, full-width workspace markup, graph accessibility, and add/edit controls.
- Test the provider-directory shape, server-derived resolution duration, new service fields,
  and its accessible in-page provider suggestions, which must match provider name, town,
  postcode, county, and address fragments. Campaign choices must wrap in a compact grid at
  desktop and mobile widths without creating horizontal form overflow.
- Test export authentication, method/format validation, ZIP datasets, formula-injection
  neutralisation, workbook sheets/charts, response headers, and browser bearer-token wiring.
- Run `make test` and `make build`.

## Member surveys

The account also offers one editable contact profile per authenticated member, with legal
name, optional telephone number, freeform international postal address, and country. Address
or postcode searches can use an optional server-side Ideal Postcodes lookup configured with
`IDEAL_POSTCODES_API_KEY`; manual entry always remains available. Legal name and address collection
is private preparation that can reduce delay if this or a later member decision supports legal
work; it is not legal consent. Legal-representation consent is not currently offered. Keep the
future UI behind `site.features.legalRepresentation` and the API behind
`LEGAL_REPRESENTATION_ENABLED=true`; both must be deliberately enabled together after the mandate
is settled. Until then, omit the legal wording and checkbox and preserve any historic
representation choice unchanged when a member saves contact details. When enabled, present a
voluntary UK-only interest-registration preference, not authority to represent a member, issue
proceedings or accept costs. Store identity verification in a separate admin-only collection; a
member can neither set nor read it. Append each opt-in, withdrawal or change to the profile details under
`memberProfiles/{uid}/representationChoices`, recording the wording version and time without
duplicating contact PII; keep only the current choice in the parent profile.

Default new vehicle-history records to `Executive Office contact` while that is the active
evidence focus. This version of the form shows date sent, optional mileage, JLR Client Care case
reference, status, acknowledgement/reply dates, satisfaction, outcome and a concise request/details
record. Hide and disable service-provider, campaign, repair, courtesy-car, parts-delay, mileage-while-
faulty, goodwill, warranty and dispute fields for Executive Office entries; restore them for ordinary
service, fault, repair, recall, inspection and other records. Put the case-reference field on its own
full grid row so its validation help cannot disrupt the field alignment.

Provide a protected member survey page at `/member/surveys/` and an admin CRUD workspace at
`/admin/surveys/`. Administrators can create, edit, list, and delete a survey with a title,
public Description and Call to action fields, an optional question/prompt, two to twelve options,
a single- or multiple-choice setting, inclusive whole-day start/end dates, and an aggregate-results
visibility setting. Each survey also has an explicit `draft` or `published` status; drafts are
visible only in the admin workspace and published surveys are eligible for member views. New
surveys default to draft and today through six days later (seven inclusive whole
days), while retaining editable dates. Description, CTA, and each option's longer description
accept a safe Markdown subset (bold, emphasis, links, paragraphs, and bullet lists); raw HTML is
displayed as text. Each option must also have a distinct, single-line plain-text name (maximum 120
characters) used in aggregate results, alongside its Markdown description (maximum 2,000
characters). Preserve and derive a sensible name from legacy label-only options when reading older
documents. On the response and preview cards show the name first; descriptions that span multiple
lines or overflow their visible space should be collapsed to two visible lines with an accessible
`...more` / `Show less` control.
Existing surveys without explicit preferred-eligibility configuration retain their prior behaviour:
all options, including any newly added during an edit, initially appear preferred-eligible until
the administrator saves the explicit configuration.
Any number of options may offer an optional 1,024-character free-text explanation (for example,
two distinct `Other` options); store text only when the member supplies it against the relevant
selected option.
For multiple-choice surveys only, let administrators explicitly mark each eligible option with
an `Allow members to mark this as their preferred option` setting. A member may then optionally
mark one selected eligible option as their preferred outcome. Use a clearly labelled checkbox only
on selected eligible choices, keep at most one checked in the browser, and validate server-side
that it is selected, eligible, and that the survey is multiple-choice. Store its stable option ID
and include separate aggregate preferred counts.
Link the implemented survey workspace from the protected Admin dashboard; do not leave it as an
undiscoverable direct URL.

Place the existing-surveys history above the admin editor. Load it after server-side admin
verification, refresh it automatically every 30 seconds and when the tab regains focus, as well
as after every save or delete; do not require an administrator to press Refresh after signing in.
Every survey, including a draft, must have an admin-only `Preview / test` action. The preview uses
the member response layout and validates a test selection, text explanation, and optional preferred
choice without persisting a response or affecting counts/results. Drafts must stay absent from all
member endpoints; reject an attempted member response to a draft rather than relying on its hidden
listing.
On both member landing pages—`/member/dashboard/` and `/member/account/` (the destination of the
signed-in `My Account` header action)—place a prominent, plain-language callout before the main
workspace: when one survey is open, make its title the callout heading so the question itself is
the call to action; when several are open, use the direct prompt “Tell us what you want the group
to do next”. Keep these notices compact: use one horizontal row for message and actions when desktop
space permits, reduce their spacing on mobile, and do not repeat survey titles as a bulleted list beneath
the callout heading. Provide a primary `Take the survey` action plus a `Past surveys` action only when
closed surveys exist. On the account page, place the survey and member-experience notices side by
side in two equal columns at desktop widths and stack them on smaller screens. Keep the pill-style
links in account actions and notices consistently teal; reserve the outlined treatment for controls
such as sign-out or dismissal rather than destination links. When exactly one survey is open, the primary action must link directly to
its response page; with more than one, it may lead to the survey directory to avoid arbitrarily
selecting one. When none is open but a published survey is scheduled, show its title, say that it
opens soon and link to the survey directory. Refresh this summary after
member verification, every minute, and on focus. The member survey page is a date-ordered
directory of every published survey, with All, Open, Upcoming, and Closed filters. Each item
shows whether the member has submitted, and provides Submit/Edit only while open, and View
results when permitted. The separate response page must use large, numbered, card-like
checkboxes/radio choices with a visibly selected state; it must not read as a wall of unstructured
text.
Keep results off the response form. After a successful first submission or amendment, redirect to
`/member/survey-results/?id={surveyId}` with the clear confirmation “We have added your submission
to the overall results shown below” and aggregate-only results (do not repeat the member's choices
or free text there). Present the aggregate in an election-results style: each outcome's short name,
vote count, percentage and a prominent horizontal comparison bar; omit long option descriptions
from the member result rows. For text-enabled options, display the aggregate number of optional
details with a clear comment icon, but never reveal their content. The visual comparison may feature one `Current leading outcome` callout: choose the option with the
most votes, use preferred selections for eligible options as a tie-breaker, and state both measures in the callout. Do not declare a leader when that combined comparison
is tied or nobody has voted. The
server must withhold aggregate counts for an open survey until that member
has submitted a response, preventing popularity-led voting; once a published survey is closed,
results may be visible to every member if the administrator enabled them. Separate actions from
the results with generous whitespace: use a primary `Return to member dashboard` action first and
an `Edit response` link back to the response page second. `Past surveys` filters `/member/surveys/?filter=closed`;
it is not a separate route and must never point to a currently open survey.

The admin dashboard places its actionable tool grid before campaign and member-statistics panels,
which are reference information rather than the primary starting point for administrator work.

Use Firestore `surveys/{surveyId}` documents and a `responses/{uid}` subcollection so a signed-in
member has one replaceable response per survey. The member APIs must verify Firebase ID tokens
server-side, accept responses only while the survey is live, validate option IDs and the selected
cardinality, accept an optional explanation for every selected text-enabled option, and never expose
free-text responses in aggregate results. Return option counts and the signed-in member's own
answer; display counts only when the administrator enabled results. In particular, never expose
one member's written response to another member: free-text is retained for administrators to
review manually, not published with results. Give administrators a separate
`/admin/survey-results/?id={surveyId}` analysis page, linked from every survey in the admin
history. It may show aggregate counts and each submitted answer, including free text, but must
identify a respondent only by a consistently masked email address. Its CSV export must contain
only that masked respondent, UTC submission time, selected option IDs, the optional preferred
option ID and text responses in `option-id: text` form—never
a full email address, name, Firebase UID, or member/vehicle data. Neutralise spreadsheet formula
characters in the CSV's user-controlled cells before exporting them.
Admin analysis pages return up to 50 individual responses with offset-based pagination and
count-only totals from the private cached aggregate. CSV export ignores pagination and
returns all responses. Materialise aggregates atomically with response writes and amendments;
backfill legacy surveys lazily once.
Resolve respondent emails for admin analysis and CSV exports using Firebase Auth batch lookups
of at most 100 UIDs, never one serial request per response. Match returned users by UID because
batch results are unordered; deleted users and empty emails display “Email unavailable”.
Abort with the existing generic load error if a batch lookup fails. Keep UIDs and full emails
out of the returned analysis and CSV. This prevents export latency growing by one network
round trip per respondent.

Register `/api/admin/surveys`, `/api/admin/survey-preview`, `/api/admin/survey-results`, `/api/member/surveys`, and `/api/member/survey-response` through
the shared `Api` function. Test survey definition validation, response validation, and inclusive
date boundaries, including the PII-safe CSV fields. Delete a survey's response subcollection before deleting its parent document.

## Private all-member service analysis CSV

Keep the Admin dashboard summary comprehensible before offering record-level export. Display
record types, dispute outcomes and service providers as separate tables; never mix those
dimensions into one “Category” column. Recalculate resolution days from valid event/final-fix
dates, show the number of records contributing a duration, and show median, average and range.
Explain that same-day fixes are zero, open records are excluded, and median is less sensitive
to very long cases. Group providers by stored provider ID where available; otherwise merge
obvious case, punctuation, postcode and generic Jaguar/JLR wording variants. Show the 20
providers with the most records and retain every row in the CSV.

Add `Download service CSV` beside Service Event Summary on the admin dashboard, using
`GET /api/admin/service-export` and `admin-service-export.js`. Require a verified admin
server-side and include all non-deleted service records, irrespective of public-analysis
consent; this is private operational analysis, not a public evidence release. The user
requires free-text title/description and provider name for analysis, so retain those fields
with automated redaction rather than omitting them. Do not present a sharing workflow.

CSV columns: event_type, event_month, mileage_band_miles, status, campaigns,
authorised_service_provider, final_fix_month, days_to_final_fix, courtesy_vehicle_offered,
courtesy_vehicle_provided, parts_delay, goodwill_payment, miles_driven_whilst_faulty_band,
warranty_cover, dispute_status, service_provider_name, title, description, privacy_review.
The final column identifies private admin analysis with automated redaction. Dates are
reduced to month; mileage uses 5,000-mile bands; resolution days are calculated from valid
event/fix dates. Missing values stay blank, and invalid stored enums are excluded. Omit
member/vehicle/event IDs, contact columns, registrations, VIN fragments/hashes, provider
postcodes, and creation/update timestamps. Filter deletion status and deletion timestamps.

Scan service events once, then batch-get only the directly related vehicle documents and member
documents needed for redaction; never scan every Join/vehicle collection or perform one Auth
lookup per member. Use the related owners' known names (including name components of at least
three characters), hashes, internal identifiers, registrations and VIN fragments only as a
text-redaction dictionary. Redact common email, URL, phone, full VIN and UK
registration/postcode patterns; handle registration spacing variants. Redact provider names too
if they contain matching personal details. Automated redaction may over-redact and cannot
guarantee contextual anonymity; keep this limitation in the private admin UI. Fail the export
if any required read fails. Never log text, dictionary contents, identifiers or CSV data.

Neutralise spreadsheet formulas in every output cell. Return private/no-store CSV attachment
headers, a header-only CSV for no records, and deterministic ordering by exported values.
Disable duplicate clicks, show preparing/success/error states, and apply a 60-second browser
timeout covering both authentication and download. Append the download link to the document
and release its blob URL after the browser starts downloading. Test access denial, source
failure, redaction, preserved narrative/provider fields, multiple members, deletion, empty
exports, formula safety and frontend recovery. Add desktop/mobile visual checkpoints.

### Executive Office contact history

The private vehicle timeline includes an `executive-office-contact` record type. Its event date is the date the member contacted JLR's Executive Office; it can also store acknowledgement and reply dates, the member's account of the outcome (up to 2,000 characters), and whether they are happy, partly happy, unhappy, or still awaiting an outcome. Show those fields only for this record type, validate that supplied dates are valid, not future dates, and no earlier than the contact date, and include them in the member's own CSV/XLSX export. This creates structured, member-controlled evidence of whether individual handling resolved matters.

Service-history records include an optional JLR Client Care case reference whenever JLR assigns one. Validate the currently issued 10-digit `800` prefix format while keeping the field optional. Keep it with every service, fault, repair, recall and Executive Office entry so member history can be cross-referenced to JLR case records; include it in member and admin exports.

- Hide the account and dashboard survey callouts until an open or upcoming survey exists. Keep open and upcoming survey notices separately keyed so new surveys can appear. Label the experiences callout “Share your experience”.

## InControl and the H572 range comparison

The separate `incontrol-journeys` rule in `MEMBER_FEATURE_ACCESS` defaults at deployment
to `admin,early-adopter,member-experiences-preview`. The existing tester approval
grants the last role. Volunteering alone grants no access. Refresh the sign-in token
after approval or revocation. Public Stories access has no effect on the calculator.
Keep the dashboard widget and admin report hidden until the feature response permits access. Label the calculator Early access. Link the worked example and sample CSV article. Show the contextual “Report a bug” button only when the shared Support dialog is installed; report only the fixed calculator area and the reporter’s own message, never journey files, measurements, account or vehicle identifiers. Vehicle edit and delete forms use POST actions to the existing authenticated JSON endpoints even if JS fails, not default GET submissions that could place private fields in a URL; the JS handlers continue to require bearer-authenticated JSON.

- Offer a collapsible comparison for the selected car on My I-PACE Data. Read up to 30 CSV or JSON
  files (20 MB combined and 100,000 journeys) in browser memory. Handle quoted separators,
  escaped quotes, embedded newlines, UTF-8 BOM, semicolon decimal-comma exports and
  tab separators. Never render imported text as HTML or include a real CSV in tests.
- The seven-column export has no header. Ignore its ID and match areas locally. Columns 2–5
  are local start date, start time, end date and end time. Also recognise headered
  Start/End date/time pairs or combined timestamps, Distance (miles) or Distance (km)
  and optional Energy Used (kWh). Use day-first or ISO dates. Reject impossible dates,
  nonpositive times and durations over 24 hours. Resolve columns independently of order.
  Prefer date fields to standalone time headings. A blank distance needs estimation.
  A nonempty invalid distance is a skipped row. Count skipped rows and deduplicate
  across files by exact start/end, preferring available readings.
- Use the latest SoH reading for the selected car. Otherwise fetch the public stats v7 snapshot without credentials or any vehicle identifiers and select the median (or mean if median unavailable) of the selected model year only when at least ten cars reported. Fall back to the overall aggregate at ten or more cars or an explicitly illustrative 95%. Do not treat the cohort as a measurement of the selected car or overwrite a manual slider selection or calculated result. Allow local overrides without editing readings; recalculate an existing result on slider release without jumping the viewport or saving/contributing anything. Apply SoH only to
  range when new, never to current real full range. Use the adjusted full range
  for summaries. Optional average speed estimates missing distances from elapsed hours.
  Without speed, exclude whole incomplete days from range comparisons and contributions
  in browser and server validation. Keep all private rows and usable energy comparisons.
  With no complete distance days allow private saving but no group contribution.
  Optional consumption per 100 selected distance units estimates missing energy.
  Keep measured and modelled energy distinct. Compute mean speed as total distance
  divided by total elapsed hours. Use one canonical set of 0, 5, 20, 60 and 150+
  mile lower edges converted to whole metres. Convert labels for km.
- Offer unknown, 100%, 90%, 80%, 72% or a local split from 100% to 90% by date.
  Compare each trip
  and each start-day sum with the same daily reserve deducted from 90% and 100%.
  Count newly affected separately from already below reserve at a full start.
  Never apply a second cut. Explain no actual charge history or stops can be inferred.
- Preview locally. On explicit save POST `/api/member/journeys?history=1` with vehicleId,
  revision, private rows and null summary. Recheck vehicle ownership transactionally.
  Allow legacy summary reads and confirmed deletion. Clear private records on vehicle deletion.
- In admin, combine contributions by capLimit and distance source. Any assumed
  speed places that contribution in estimated.
  No identifiers or individual inputs in the admin report. Keep aggregates private.
  Test overlap, midnight, thresholds, metric units, privacy, malformed input,
  authorisation and both responsive member and admin views with synthetic data.

### App batches, portal archives and optional energy comparison

- Each app CSV includes up to 300 rows. Accept successive selections and drops, show
  per-file time coverage, overlaps, invalid rows and removal. Keep file names local.
  Merge into saved journeys by keyed hashes. Array position gives a one-based per-car
  import index. Persist only key and dayKey (first 16 bytes of HMAC-SHA256 as hex,
  inputs `trip/start/end` in export-clock milliseconds and `day/dayNumber` respectively),
  seconds, capLimit and available metres, speedTenths (km/h), energyWh, regenWh.
  Use -1 for unavailable measurements. Never send raw dates, inter-trip offsets,
  locations, vehicle export IDs or the local split date. Use the owner-only GET key
  derived with domain-separated HMAC from VIN_PEPPER, UID and car ID. Fail closed on
  key changes. Save up to 30,000 journeys and preserve existing day classifications.
  A previous summary without records needs reimporting for overlap detection.
The browser matches consecutive legs back to the most frequent departure area across
files and midnight. It uses city or address labels locally and ignores coordinates.
A gap in area continuity breaks a chain. This heuristic can miss local trips, split a
return early or join unrelated legs. Unmatched legs are excluded when returns exist.
Otherwise label comparisons as individual legs. Reimport overlapping files together
to link older ungrouped records. A linked return uses one full start and no charging
between legs. Exclude a return if a distance is missing and no speed was provided.

Use a 10% charge reserve by default, based on Jaguar’s first low-charge warning. Also offer 20% charge, 40, 20, 10 miles or a custom distance of at least one selected unit. Label zero miles as battery depletion in the comparison table. Convert distance presets
to equivalent km. Show arrival bands of 40+, 20 to under 40, over 10 to under 20,
zero through 10 and insufficient energy. These are planning thresholds, independent
of vehicle warnings. Multiply original usable kWh (Jaguar’s 84.7 kWh specification, editable) by current
SoH and starting charge (100%, 90%, 80% or 72%). For a percentage reserve, reserve that fraction of each scenario’s charge budget; for distance, add reserve distance times the
return’s total kWh divided by distance to energy demand. If energy is incomplete,
use entered consumption or capacity at current SoH divided by current full range.
Count only crossings from sufficient at 100% to insufficient at the selected limit
as new top-ups. Compare shortfalls in kWh including increased existing deficits.

Maintain a table-driven arithmetic reference suite, separate from parser and UI tests.
Use hand-checkable literal expected values (not production formulas to generate
expectations) for 100%, 90%, 80% and 72% starting charge, exact threshold equality
and one Wh either side, percentage and distance reserves, already versus newly
affected journeys, energy shortfall deltas, metric/imperial conversion, missing
measurements and distance estimates. Test the downloadable fictional Oxford–
Littlehampton CSV through parsing, tagging and return linking at 100%, 95%,
90%, 88.5% and 85% SoH. No real member records in the fixtures. The tests validate
the stated model, not the accuracy of predicted journeys or vehicle safety.

Optional row field `outing` points to the one-based import index of the first leg
of a linked return. Require a self-referencing first leg and at least two rows.
A contribution may include `returns`, five integers comprising matched comparable
returns and newly affected counts at 40, 20, 10 and zero miles versus 90% charge. Also store optional `arrivalCharge10`: three integers (matched total, below 10% at 100%, below 10% at 90%). Percentage reserves use each scenario’s available usable charge. Exclude legacy summaries without this field from the percentage denominator.
Store optional `distanceFull` with four full-charge top-up counts in descending reserve order.
Show arrival reserve, totals at 100% and 90%, and additional top-ups. Add the corresponding
`returns` difference to each baseline for the capped total. Require both series to be bounded
by the matched total and non-increasing as the reserve falls. Differences may fluctuate.
Require all three comparison arrays together for new contributions.
Each count is independent and bounded by the matched total. Aggregate by distance
source. Individual leg fallback, custom reserve, prices and arrival bands stay local.

Group repeated returns by distance rounded to 10 miles or km. Show public price, difference from home and best-case charging minutes.
- Accept multiple files in the same picker.
  Also handle saved portal JSON arrays using start/end DateInUserFormat and
  TimeInUserFormat, tripDurationFormatted, tripDistance and distanceUnit,
  tripAverageSpeed and speedUnit, averageEnergyConsumption and its unit, and
  energyRegenerated in kWh. Ignore GPS, IDs and petrol efficiency.
  Merge available measurements on overlapping start/end pairs. Never integrate
  credentials, private portal requests, external geocoders or example personal data.
- Convert app Efficiency and portal consumption in kWh/100 miles or kWh/100 km
  to estimated energy using matching distance units. Keep direct kWh when available.
  Do not deduct regeneration again. A zero consumption rate counts as unavailable.
  Include regenWh and regenCount per band plus local counts slow, middle, fast
  for reported mean speeds below 20, 20 to below 45 and 45+ mph. These counts
  exclude unknown speeds. Exclude these bands from contributions.
- Use unnamed controls outside a form to prevent native GET submissions or URL leaks.
  Validate in the browser before calculating. No navigation, save or network lookup
  on file choice or preview. Calendar-day totals remain a separate distance report.

For matched returns needing a top-up at 90%, simulate the gaps between recorded trips locally.
Compare 2.3, 7, 11, 50 and 100 kW (including a 150 kW post limited to 100 kW), assuming
90% efficiency. Model AC at constant power. For DC integrate a two-minute linear ramp
and approximate EVKX I-PACE bands at 60/100/80/70/60/50/35 kW up to 10/40/50/60/70/80/90%
of usable capacity, limited by the post. State the assumption of a working charger at
each stop. Show 15-minute examples starting at 20%, all
journeys covered and the newly affected subset. Respect trip order, reachability, the 90%
ceiling and final reserve. Require original timings and never save breaks or change shared
totals based on hypothetical charging. Explain availability and taper. Only show the optional
11 kW AC comparison for known MY2021 or later, subject to onboard support and three-phase supply.

Use editable UK examples in GBP/kWh: 0.2632 home (Ofgem GB Direct Debit Oct–Dec 2026),
0.54 public below 50 kW or 0.83 from 50 kW (Zapmap PAYG Nov 2026). Preserve manual
overrides. Include 10% charging losses in costs. Keep prices local.
Lead with the collapsible, initially expanded “What will the 90% capacity limit mean for me?” section in the same style
as its neighbours. Lead with “42 new return journeys now need top-ups under the 90% cap”
using the actual additional count without a denominator. Keep the zero case, show both totals and
place an Adjust Assumptions pill beside the labelled assumptions. Under What if I needed to get home? estimate
direct round trips from the most frequent departure address (unique winner, at least two
starts). Double the highest recorded outward energy per distinct destination and keep
the selected daily reserve on arrival at either starting charge. Explain that the reserve aims to ease
range anxiety and leave enough for an essential local trip or two.
Head the long-drive section “Destinations over 50 miles from home”. Include recorded
outward trips strictly over 50 miles, then
show all destinations for context. Count distinct destinations by peak energy within
each group. Count each long visit separately using its own energy. Include percentages
and highlight a unique most visited long destination with repeat visits when there
are several destinations. Never send these results or address labels.
In Adjust assumptions provide a 5–30% Daily and home reserve slider in 1% steps.
Default to 10% of usable capacity. Display its estimated miles or km from current
full range while dragging and recalculate when released. Subtract the same reserve
from both starting charges in the daily, individual distance and direct home checks. No extra mileage allowance applies.
This local comparison is independent of the main arrival reserve. Keep address hints in memory only.
Give each question a separate disclosure, including “Could I charge during my usual stops?”.
Follow with Arrival Estimates, Daily Distance Check, How we counted your trips, Battery Capacity and Arrival
Reserve, then Charging Costs. Show minimum extra charging time versus 100% for scenarios
and repeated journeys, assuming 90% efficiency at an editable 7 kW default, capped at 100 kW.
Default Minimum top-up to 25 percentage points of current usable capacity. Allow whole
percentages from 0 (just enough) to 90. Apply the floor to required top-ups for costs
and time in both scenarios, bounded by each limit. Ignore breaks that cannot supply the
minimum or lack battery space. Keep this preference local and the arrival reserve separate.
After analysis open the impact summary and Save options. Expand all sections toggles the
remaining results independently of Save options. Close a previous saved summary when showing
a new analysis. Place **Share my results** first, with an outlined **Save Privately** alongside.
Keep **Share my results** independent of **Save Privately**. Preview the exact JSON
body for either action as plain text without sending it or displaying credentials.
Private history includes vehicleId, revision, rows and null summary. Use numeric
`capLimit` (100 unrestricted, 90, 80, 72 or null if unknown). Map legacy before to
100 and ambiguous legacy limits to null. Exclude legacy summaries from admin totals.
Sharing defaults to counts. An unchecked research option adds `research.profiles`
with at least five deduplicated trips per starting country (derived locally from
the final location component, never vehicle registration), crossBorder (null when
unknown), season (DJF, MAM, JJA, SON across years) and capLimit. Use unknown
for absent location or date context, including private-only history. Send trips,
total seconds and sum/count pairs with five or more readings for metres, energyWh,
regenWh, speedKmh, temperatureC, gainM and lossM. Only use explicit temperature
and elevation fields, never geocode or send coordinates. Optional latestSohBand
is the latest recorded reading rounded down to five points. Validate the strict
schema, up to 256 groups and 30,000 trips. Do not expose individual profiles in
admin totals. Replace the whole contribution by private code and drop research
when sharing without opting in. No submission time in the document. Database
metadata and logs can have timestamps. Different codes cannot be deduplicated.
The default contribution sends `dailyReserve` fixed at 10, `estimated`, groups of capLimit, trips, days, extraDays, longDays,
extraTrips and longTrips, plus returns, distanceFull and arrivalCharge10 together
when available. Recompute standard day and trip counts at a 10% reserve for sharing.
Exclude old contributions missing this baseline. Never submit the personal slider
setting, destination counts or visit frequency. Reject extra fields. Never send trip keys, rows, assumptions or
vehicle IDs in contributions. Deduplicate locally. Require feature access and sign-in
for POST/DELETE `/api/member/journeys?contribution=1`. Send a random 32-byte
hex code via X-Journey-Receipt. Key `journeyContributions` by SHA-256 of this
code alone. Store counts and optional grouped research without account links. Never log codes. Keep the
code per car in localStorage and offer explicit backup, restore and confirmed
withdrawal within Save options, including without a journey import. Only show
backup and withdrawal when a code is stored. Otherwise offer code recovery
from another device by pasting the saved code. Sharing replaces counts for that code. Private history changes and
vehicle deletion leave counts alone. Warn about lost codes, duplicate submissions
across devices and possible identification via logs or rare counts. Admin totals
count contributions, not unique cars.
In the preview, distinguish same-area legs from unmatched departures from the most frequent
starting area. For those departures with energy readings, model an equal-energy return at
100% and 90% with the selected reserve. Exclude these hypothetical comparisons and departure
classifications from saved records and group counts. Keep daily totals unchanged.
Explain extra charging in plain language. Put trip matching, exclusions and assumptions
under “How we counted your trips”. Omit empty categories and keep results expanded.

Offer **Analyse** immediately after import. Keep file details collapsed and saving optional after preview.
Use the first distance unit available (otherwise miles), weighted trip consumption and speed where available.
Use editable fallbacks of 40 kWh/100 miles and 30 mph when needed. Estimate current range from
84.7 kWh usable capacity, SoH and consumption. Leave the cap date unknown. Show assumptions with
results and offer **Adjust assumptions** and **Analyse again** without reimporting or overwriting edits.

Open the selected vehicle’s calculator by default once access is confirmed. Use an H2 with
the question on a separate line. Keep it collapsible and preserve a manual collapse on
access refresh. Only the `#journey-impact-calculator` shortcut should move focus and scroll to the calculator.

Show the H572 Journey Calculator link next to Vehicles on Account for approved members only. The link opens `/member/dashboard/#journey-impact-calculator` and expands the selected car’s calculator when both vehicle data and access are ready. Explain that a first vehicle is needed if none is registered.

Reopen private journeys for the selected car with “View saved results” using current assumptions. “Add journeys” merges new exports and counts overlaps once before analysis and explicit resaving. Shared aggregates alone cannot restore individual trips. Keep private saving and sharing independent.

Keep the existing impact-early-access-boxing-day template ID and approved audience. Link to the calculator and /updates/90-percent-charge-limit/#how-to-use. Explain InControl date-range exports by email, up to 300 journeys each. Split full exports into shorter overlapping ranges. Deduplicate matching start and end times across imports and private saves. Keep older JSON files readable without promoting portal exports.

### Car Scanner history

The member dashboard shows Car Scanner history for the selected vehicle when
`/api/member/features` enables `car-scanner`. It defaults off. Merge
`"car-scanner":"admin,early-adopter"` into the appropriate
`MEMBER_FEATURE_ACCESS_STAGING` or `MEMBER_FEATURE_ACCESS_PRODUCTION` JSON
to pilot it. Preserve the other rules. Use `off` to withdraw access.

Select one car's native Jaguar I-Pace v2 recordings with original
`YYYY-MM-DD HH-MM-SS.brc` filenames or a Car Scanner ZIP. Optionally select
a JLR Data Hub ZIP or its `ev_*.json` alongside them. Verify the car manually.
`car-scanner.js` starts `scanner-worker.js` on demand using local JSZip.
Limit selections to 100 files, 25 MB combined, 500 ZIP entries, 64 MB decoded
and 30 seconds. Keep the preview in memory for the active vehicle only.
Clear it on request or vehicle switch. Never upload the files or coordinates.

Review one capacity SoH reading or battery inspection at a time through the
existing forms. Only explicit saves use the authenticated, ownership-checked
`/api/submit-soh` and `/api/upsert-service-event` routes. No new storage or
public diagnostic feed is required. JLR full-charge observations stay local.

Use the last valid capacity SoH, minimum and maximum, and first EBCM odometer
converted from kilometres to miles. Flag incomplete trailing samples.
Mark matching saved dates and capacity values. Reject conflicting scans at
one timestamp. Deduplicate identical ECU, code and status combinations within
each recording. Preserve archived, failed, pending and confirmed distinctions.
Exclude incomplete-only tests. A scan date cannot establish fault onset.
Only battery energy and charger control modules can prefill an inspection.
Group FULLY_CHARGED events with state of charge at the identical timestamp
by reported day. A full-charge observation alone establishes neither capacity
health nor a software restriction. Exercise both viewport sizes and test the
worker with synthetic binary frames and ZIPs.
