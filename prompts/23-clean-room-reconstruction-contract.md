# Clean-room Reconstruction Contract

Declare `github.com/kanzi/ipace-owners/functions/firebase-go` in `functions/firebase-go/go.mod`.
Use its `internal/authlink` package for both sign-in email and re-engagement links.

Preserve Hosting redirects `/auth/action` and `/auth/action/` → `/__/auth/action` (302,
same origin, query preserved) and no-store/no-referrer/noindex headers for `/auth/**`.
Brand application-generated Resend sign-in and registration-reminder links through the shared
`internal/authlink` helper, including CLI delivery. Retain Firebase verification and authorized
continuation URLs, do not expose a configurable redirect destination, and do not log action
codes or route them through Cloud Functions. Test encoded query preservation and wrong-host/
malformed input rejection. Deployment smoke checks must assert 302 and exact query retention
using dummy codes without following the redirect. Google-sent fallback emails remain unchanged.

The `/updates/` listing must collect both `src/updates/*.md` and `src/updates/*.njk` and sort
them newest first. A rendered-output test must verify that the Nunjucks September survey
reminder appears alongside existing Markdown posts and links to a generated page.

The admin `/admin/survey-insights/` workflow uses `POST /api/admin/survey-insights` to
classify redacted optional comments from pages of 24 responses in model groups of at most
eight comments with at most three concurrent model calls, retaining the selected/preferred option
context, and `POST /api/admin/survey-insights-summary` to draft a short findings narrative and
three JLR discussion actions. Both routes require the admin claim, never log or persist
responses, and validate AI classifications before counting themes or comment sentiment. The
AI may also return up to three controlled experience-phrase labels per comment, each with
positive/mixed/negative polarity; invalid optional labels are discarded without failing an
otherwise complete classification. Quote candidates carry their source option and sentiment.
The browser retries transient gateway/rate errors on the same page, retains completed pages
in memory, and offers Resume analysis after failed retries. This limits model request size
without writing private comments to browser storage.
If a model response is incomplete, recursively split only that page's comments and reindex
each subset; do not append a failed page twice. A still-invalid individual comment is marked
unclassified and excluded from sentiment, themes and quote candidates, with its count visible
in the admin review and deck. Transport/model availability errors remain retryable failures.
The administrator edits the summary/actions and reviews permission and identifying details
for every selected anonymous quote before browser-side PowerPoint export, with three
good, three bad and three ugly candidates selected when available, or all candidates in a
category with fewer than three (including zero). The quote chooser separates good/bad/ugly
into expandable editors with survey-option and sentiment filters, case-insensitive text search,
optional bounded regex search, an explicit empty state, and a collapsed preview of selected
quotes. Each section shows its total and a breakdown by numbered survey option. Wrong counts receive explicit feedback
and block deck generation. Preserve original quote indices through sorting and filtering.
Save each completed redacted AI report as an immutable dated analysis in private Cloud Storage,
with Firestore metadata, then save each generated PPTX as an immutable child version. Admins
can reopen an analysis and edit its selected quotes/actions without rerunning AI, or re-run AI
against the latest answers while retaining older reports and decks. All archive operations
are admin-authorized and no archive data enters public statistics or logs.
Keep exact survey choice totals separate from AI sentiment denominators. The September meeting
deck covers a constructive objective, the UK I-PACE Forum call to action, group growth,
survey findings, battery and air-conditioning themes where supported, reviewed quotes,
overall consented model-year distribution, JLR discussion actions and proposed next steps.
Do not imply overall model years are linked to survey respondents; omit member/service-location
slides until those data are useful. Cite the About page for the group's formation and show the
official 17 July 2026 launch. Cumulative growth milestones and the displayed owner count
use each member's earliest dated, contact-consenting Join record from launch, excluding
pre-launch test registrations. Self-host the locked `pptxgenjs` and JSZip browser
bundles, repairing orphan slide-master declarations before the PowerPoint download. The deck
uses the existing UK-road RHD hero, gold racing laurels on the growth and participation counters, site
colours and callouts, and an editable PowerPoint content layout with a title placeholder,
divider, "Sept JLR Meeting" footer and Arial font theme. It displays the live survey's
member-facing option names/descriptions, a labelled fictional completed response that
visually follows the member form, the three primary outcomes separately from two accompanying
requests, exact selected/preferred/comment counts, a primary-route WINNER with preferred-vote
tie-break (or no winner for an exact tie), concise four-card findings, a concern/option table,
quote option/sentiment labels, option-level sentiment counts and single-line controlled theme
labels with smaller parenthesised frequencies and polarity colours under “Experience themes by survey option.” The three quote slides
share the plain “Owner voices” heading and use colour to distinguish their editorial groups.
The deck closes by asking JLR to define a dependable outcome,
share its plan and constraints, agree any limited confidentiality needed for sensitive detail,
and consider a board-level written update to members before 5 October; these are proposals,
not JLR commitments. Address the UK Director for Client Care and
frame H441-era concerns as a chance for constructive JLR action without asserting causality.

Preserve the 19 September 2026 update at `/updates/survey-final-straight/`, its dated fallback
data in `src/_data/surveyReminder.json`, and browser module `survey-participation.js`. Preserve
`public/images/september-survey-reminder-2026-hero.jpg` (1120×630 baseline RGB JPEG under 250 KiB)
and `public/images/racing-laurel-email.png` (transparent raster of the shared wreath); include
these source assets in external repository backups. The source-controlled marketing template
`survey-reminder-september-2026.md` uses live variable substitution, five accessible laurel
counters, pill links and Facebook/WhatsApp/X/LinkedIn public shares. Its source copy stays
read-only in the admin form and is resolved again server-side. Preview and each batch exclude
survey respondents from the consented member audience, fail closed on lookup errors, and
enforce the published/live survey plus 18–23 September UTC sending window. Keep stable campaign
identity, ledger deduplication and exact current-count confirmation when counters or eligibility
change. No preview or test may send email. Desktop/mobile checkpoints cover the public update,
the rendered email, and the email with images blocked.

Preserve the distinct closing-day follow-up, updated on 23 September, at
`/updates/survey-closing-tomorrow/` and `survey-closing-reminder-september-2026.md`. It reuses the
email-safe race hero and five live-substituted wreath counters, targets only current
nonrespondents, says the survey closes at midnight that night, has its own delivery identity,
and is sendable only on 22–23 September while the survey is live.

Preserve the dated final-results update at `/updates/september-survey-results/`. It thanks all
847 respondents, reports 501 optional comment entries, and names Full HV Replacement as the
winner because it leads with 681 selections and 420 preferred votes. The main route with the most
selections wins, with preferred votes breaking an exact tie. Show selection, preferred and
comment counts separately, explain multiple-selection and comment-entry denominators, keep
additional requests visually consistent with the main routes, and publish no member free text.
Include the racing hero, racing-wreath response/comment counters and four social-share links.

Preserve the 25 September post-meeting update at
`/updates/after-our-first-jlr-meeting/`. It must distinguish a constructive introductory
meeting from the absence of substantive commitments on H570/H571/H572, publish the group's
account of JLR's used-market customer-experience intent, acknowledge that internal data disconnects
may help explain an incomplete view, and retain the group's TOPIx-based source-data observation. Distinguish
promised meeting minutes from the single substantive board-level commitment sought, publish the
response deadline, and explain that VINs, customer experiences and
member-level records cannot be supplied to JLR without explicit individual consent. Include
the restrained left-lane T-junction hero at `/images/post-jlr-meeting-2026-hero.jpg`, thanks to
recent volunteers, a note that current legal and litigation experience is considered sufficient
while more remains welcome, a focused invitation for media/PR experience or contacts, and four
social share links.

Preserve the 28 September update at `/updates/what-we-have-asked-jlr-to-do-next/`. It summarises
the substance of the private post-meeting follow-up. It explains that the group does not plan to
publish the correspondence in full in case doing so affects its interests or compromises work being
done for members, asks them to understand that caution and promises an update as soon as JLR
responds. Give the Friday 2 October 2026 response
deadline a prominent labelled callout on the page and heading in the email. It asks for a board-level,
group-wide commitment by that date, uses the survey winner and fair buy-back alternative to
describe the requested outcome, states that individual case review cannot replace a consistent
battery remedy, and retains explicit consent as the boundary for member records and VINs. Include a
live member count, the 3,000-member milestone,
join and data actions, four social shares and the fresh country-road hero at
`/images/jlr-next-steps-2026-hero.jpg`. Two cars approach the camera on their UK left-hand lane and
the nearer right-hand-drive car includes a woman driver. The matching
prepared email uses the smaller `/images/jlr-next-steps-2026-email.jpg` derivative and reaches
only communication-consented members with verified Firebase accounts and must remain source-locked
in the editor so its audience cannot be widened accidentally.

Preserve the 2 October update at `/updates/jlr-response-2-october-2026/` and its realistic
UK left-lane amber-signal hero at `/images/jlr-response-october-2026-hero.jpg`. Lead with
the group's disappointment that JLR offers individual case review without committing to
a wider lasting battery remedy. Summarise JLR's position and the separate H576 study
without implying that all selected modules are faulty; distinguish owner reports from
fleet-wide failure rates. Give owners JLR's Executive Office email and requested subject,
ask them to include their VIN, and invite feedback on whether the route resolves their
case. Correct the 25 September update's attribution: JLR was concerned to hear members'
service reports, rather than accepting that service was poor. Keep the prepared
`jlr-response-october-2026` email source-locked and limited to communication-consented,
verified Firebase accounts. Include it in the prepared-campaign selector and show its
verified-member audience accurately in the preview. Label the admin workspace Mass Mailings
while retaining the `/admin/marketing-messages/` route and existing API paths. Embed the
smaller `/images/jlr-response-october-2026-email.jpg` hero inline in the HTML email.
Resolve every prepared template from server-controlled source again at send time, ignoring
client-edited subject and body even if a stale browser retains the template ID.
For resumed prepared campaigns, render remaining recipients from that current source
while preserving the existing campaign ID and per-recipient delivery ledger. Match an
existing prepared campaign by its stable template ID even when its name or subject changes.

Preserve the 8 October update at `/updates/jlr-letter-and-what-next/` and its link to the
three-page JLR letter at `/docs/jlr-letter-2-october-2026-redacted.pdf`. The public PDF
retains JLR's words and layout after removal of personal names, a personal email address,
the handwritten signature, personal-email hyperlink and identifying PDF metadata.
The update thanks members for direct-contact reports and presents four possible next
steps without implying that a survey choice is legal consent. Keep the proposed question and
options in `docs/next-steps-survey-draft.md`; staging seeds a published, editable survey record
on first authenticated survey access, while production seeds an editable draft for an administrator
to publish. The scheduled 10–23 October 2026 window accepts responses only after publication.
Legal representation preferences are not currently offered. Preserve the future account control
behind matching site and API feature flags so a member cannot create a mandate until the group
deliberately enables both.

All update-page hero images use a shallow 16:7 crop above the mobile breakpoint and 16:9 on
small screens, keeping the opening text closer to long multi-line headings without losing a
useful image treatment on narrow cards.
Standard cards use the shared plain border and surface treatment without a coloured top-edge accent.
The three evidence counters in the signed-in homepage hero must leave clear space between
their number glyphs and the gold laurels, including when cars registered exceeds 1,000.
Their wreaths must shrink within each grid column at 320px without horizontal overflow.

If the fixed survey document is absent (notably in staging with independently generated IDs),
the admin marketing preview must still render a clearly labelled layout-only preview using all
five dated publication counts. Its API response sets `previewOnly: true`, no confirmation and
no calculated audience. Hide send controls, block synthetic submits, and independently reject
sending server-side. Do not turn permission/network failures into layout previews or read
production member data from staging. Cover this state at desktop/mobile widths and test the
missing-document error through the real reminder loader, not just a successful state mock.
Admin preview iframes use the current deployment's site images; delivered emails retain
absolute production HTTPS image URLs, allowing new assets to be reviewed before release.

Use this terminal prompt as the final acceptance contract when recreating the repository from the
numbered prompts and `AGENTS.md`. It defines precedence, the minimum product surface, and the
information that must be preserved outside source control.

## Public DNS migration

Recreate infra/opentofu/modules/public-dns with production-only public_dns_records (null by default), DNS API, protected ipace-owners.org zone, grouped record sets, public_dns_nameservers output and mock-provider tests. Preserve the production state and full private zone export. Resend Inboxes, permissions, mail archives, registrar and delegation are external inventory. Do not couple nameserver changes with inbound MX changes.

## Responsive images

Retain original public/images assets and social URLs. Build local JPEG and PNG hero WebPs with Sharp at quality 80 for widths 400, 600, 828, 1080 and 1440 below source width plus native width. Test responsive homepage and update markup and actual output dimensions. Preserve original img fallbacks and lazy-load inline story photos.

## Authority and precedence

- `00-original-project-prompt.md` is historical context only. Its Netlify architecture,
  placeholder data, and superseded product copy are not implementation requirements.
- Every file in `prompts/` must match
  `^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$` (`xx-name.md`) and sequence numbers must remain
  contiguous.
- This contract must be the highest-numbered prompt. Add or renumber feature prompts before
  it, then renumber this file so reconstruction acceptance always runs after every feature
  contract.
- All numbered prompt files plus `AGENTS.md` describe the current product, except that
  prompt `00` remains historical context as noted above. Later, more specific prompts
  override earlier general prompts when requirements conflict.
- `09-architecture-overview.md` is authoritative for cross-layer architecture;
  feature-specific prompts are authoritative for their own request validation, copy, UX,
  storage, and authorization rules.
- A reconstruction is complete only when the acceptance checks below pass. Similar-looking
  pages without the documented security and data boundaries are not equivalent.

## Required repository and route surface

Recreate an Eleventy 3 project with the directory structure in `AGENTS.md`, a single custom
stylesheet, deferred vanilla-JavaScript IIFEs, Go Functions, Firebase Hosting configuration,
OpenTofu infrastructure, GitHub Actions, tests, scripts, prompts, and public assets.

Use the Eleventy HTML transform in `scripts/keep-model-together.js` for model names.
Preserve attributes, scripts, metadata, code and form values.

The generated public route surface must include:

- `/`, `/about/`, `/faq/`, `/join/`, `/contact/`, `/privacy/`, `/terms/`,
  `/methodology/`, `/updates/`;
- dated or named update pages generated from `src/updates/`; every new update includes a relevant, accessible hero image and alt text so it reads as a considered editorial page rather than an unadorned notice;
- `/member/dashboard/`, `/member/account/`, `/member/submit-vehicle-data/`, `/member/stories/`,
  `/member/surveys/`, `/member/survey-response/`, and `/member/survey-results/`;
- `/member-stories/`, `/admin/`, `/admin/members/`, `/admin/member-stories/`, `/admin/outreach/`, `/admin/email-campaigns/`, and
  `/admin/instagram-campaigns/`, `/admin/marketing-messages/`, `/admin/surveys/`, `/admin/survey-preview/`, `/admin/survey-results/`, and `/admin/survey-insights/`;
- Firebase Hosting rewrites `/member-stories/<slug>/` directly to
  `/member-stories/index.html`; Eleventy’s dev server uses matching middleware, and deployment
  smoke tests verify a representative story URL. Label the public navigation and catalogue
  “Owners’ stories”; keep the signed-in submission workspace labelled “Member experiences”; use a shared public story renderer for unsaved member and admin previews, with playable media placed inline rather than duplicated in a gallery. Keep only unplaced attachments in a collapsed disclosure;
- permanent redirects from `/account/**` and `/submit-vehicle-data/**` to their member
  equivalents;
- a generated 404 page, clean URLs, trailing slashes, and a final Hosting fallback to
  `/404.html`.

Public pages use the shared base/page/form layouts, header, mobile navigation, footer, SEO,
cards, callouts, authentication gate, and Join result partials. Private member/admin pages
must be `noindex, nofollow`. Canonical URLs, Open Graph metadata, Twitter metadata, and
Organisation/WebSite structured data belong in the shared SEO partial rather than being
duplicated per page.

The admin outreach route loads `outreach-assistant.js` only on that page. It generates explicit,
user-opened Facebook post-search URLs from editable search phrases and group URLs and drafts
editable issue-specific replies. It performs no Facebook network request, scraping, logged-in
session automation, automatic navigation, messaging, posting or Facebook-content persistence.

OpenTofu must reconcile the authoritative Firebase administrator email set through the Identity
Platform API because the Google provider has no Firebase Auth user data source. The shared module
always includes `dan@kanzi.co.uk`; additional admins come from environment configuration. Resolve
emails to per-environment UIDs, preserve unrelated claims, grant `admin: true`, remove only admin
access from removed users, and fail closed for missing accounts or an empty desired set.
Signed-in administrators receive desktop and mobile navigation to `/admin/` only after
the browser reads an admin claim from the Firebase ID token. Treat that link as discoverability,
not authorization; the route remains gated by the server-verified admin API.

Expose exactly one claim-gated Admin action in the primary desktop controls and one in the mobile
Member section. `/admin/` is the directory for individual tools; do not duplicate those tool links
in shared navigation. Member and admin routes render compact, single-line
`Member › current page` and `Admin › current page` secondary breadcrumbs with the active
crumb visibly emphasised. Admin tool section crumbs link back to `/admin/`, and page headings
do not repeat a redundant Admin eyebrow. The drawer provides My Account with Vehicles, Surveys, feature-gated My story and Sign out on desktop and mobile.
`My Account` links to `/member/account/`, and the member email is not displayed as a header
action. The signed-out mobile
header exposes Sign in beside the menu toggle and repeats it in the drawer for discoverability;
both signed-out actions disappear after authentication, and the mobile header action remains
hidden at desktop widths.

The authenticated account page presents preference values as a concise summary with an explicit
`Edit preferences` action; its editing controls are hidden until requested. Keep both
exports on Account. My I-PACE Data at `/member/dashboard/` owns vehicle details,
editing and deletion within each selected tab. Hide empty survey callouts on both pages. Deletion requires
the typed confirmation documented in the API contract.

`/admin/` is the claim-gated, tools-first landing dashboard. It links to every implemented admin
tool, including Member administration and Statistics. Member administration supports independent
interest and country filters (including unset), pagination, and explicit feature-preview approval
and revocation. Campaign, growth, vehicle and service metrics are
shown at the separate claim-gated `/admin/stats/` workspace rather than below the tool tiles; no
stale planned-work section appears on the dashboard.

## API contract inventory

Firebase Hosting rewrites all `/api/**` traffic to one `Api` Function in `europe-west2`.
Recreate the method, authentication, validation, generic-error, ownership, and CORS
behaviour described in prompts `08` and `10-14` for these routes. Application-level request
rate limiting is not currently implemented; add it only as a deliberate, tested security
change rather than assuming it exists.

| Method and route | Authentication | Request/response contract |
|---|---|---|
| `POST /api/send-magic-link` | Public | JSON `email`, optional `name`; send only for a matching Join submission or existing Firebase Auth account and return enumeration-resistant `{ "ok": true }` for syntactically valid requests. |
| `POST /api/auth-diagnostics` | Public, same-origin | JSON `traceCode`, bounded `stage`, and bounded `outcome`; accept only a valid opaque support code and never accept email, Firebase tokens, URLs, exception text, or free-form client diagnostics. |
| `POST /api/submit-join` | Optional Firebase token | `name`, `email`, required allowlisted `country`, `relationship`, `skills[]`, `consent-contact`, `consent-not-legal`, `consent-data`, and `bot-field`; save the Join record and initiate guest activation. |
| `POST /api/submit-vehicle-basics` | Member | Optional `id` for an owned edit; otherwise `vin`, `registration`, `country`, `modelYear`, `mileage`, `ownedSince`, `firstReg`, plus optional initial `soh`, `sohDate`, `sohMileage`, `sohSource`. |
| `GET POST DELETE /api/member/journeys` | Feature enabled and signed in | Owner-only private history, or receipt-controlled POST/DELETE of counts and optional driving profiles. |
| `GET /api/admin/journeys` | Feature enabled and admin | Numeric totals by distance source, numeric charge limit. |
| `POST /api/submit-soh` | Member/vehicle owner | Optional `id` for an owned edit plus `vehicleId`, `soh`, `sohDate`, `sohMileage`, `sohSource`; maintain the vehicle compatibility value. |
| `POST /api/upsert-service-event` | Member/vehicle and record owner | `id`, `vehicleId`, `eventType`, `occurredAt`, `mileage`, `title`, `description`, `status`, `campaigns[]`, `serviceProviderId`, `serviceProviderName`, `serviceProviderPostcode`, `serviceProviderAuthorised`, `finalFixAt`, `courtesyVehicleOffered`, `courtesyVehicleProvided`, `partsDelay`, `goodwillPayment`, `milesDrivenWhilstFaulty`, `warrantyCover`, `disputeStatus`, `executiveOfficeAcknowledgedAt`, `executiveOfficeRepliedAt`, `executiveOfficeOutcome`, `executiveOfficeSatisfied`. Derive `daysToFinalFix` server-side. For Executive Office contacts, supplied acknowledgement/reply dates must be valid, non-future, and on or after `occurredAt`. |
| `POST /api/update-member-preferences` | Member | Required allowlisted `country` and booleans `contact`, `anonymisedAnalysis`; optional non-unique `displayName`, `willingToHelp`, `pressStory`, `betaTester`, and bounded `expertise`; `betaTester` records interest in early feature testing only and does not itself grant access. Default a blank display name to the first part of the saved legal name and apply the country and preference update to every Join record sharing the authenticated email hash. |
| `GET/POST /api/member-profile` | Member | One contact profile per Firebase UID; freeform international address, optional phone, and a versioned representation choice available only for a complete UK address. Append choice changes to a PII-free `representationChoices` subcollection. |
| `GET /api/member-address-lookup` | Member | Optional address or postcode search and resolution through a server-side Ideal Postcodes key, with manual entry fallback. |
| `POST /api/admin/member-verification` | Admin | Set an admin-only identity-verification decision, separate from member consent. |
| `POST /api/delete-vehicle` | Member/vehicle owner | `id`, `confirmation: "DELETE"`; soft-delete the vehicle and its dependent SoH and service records. |
| `POST /api/delete-soh` | Member/reading owner | `id`, `confirmation: "DELETE"`; soft-delete an SoH reading and refresh the vehicle compatibility value. |
| `POST /api/delete-service-event` | Member/event owner | `id`, `confirmation: "DELETE"`; soft-delete a service/fault record. |

The shared country allowlist and every corresponding selector include Greece as `GR` in Join,
vehicle creation and vehicle editing. Keep United Kingdom as the default.

| `GET /api/member-data` | Member | Return only that UID's private member snapshot. |
| `GET /api/member-export?format=csv\|xlsx` | Member | Return a private no-store ZIP of five CSV datasets or a formatted six-sheet Excel workbook built from only that UID's account records and member experiences; omit internal IDs/hashes, private editorial data and storage object names, and neutralise spreadsheet formulas. |
| `GET /api/member/features` | Member, or anonymous when public | Return booleans after applying `public`, `all`, `off`, admin, or named Firebase-role access rules. The same decision must protect the feature's member APIs, which always require authentication. |
| `POST /api/admin/feature-testers` | Admin claim | Grant or revoke only the `member-experiences-preview` role, preserving all other Firebase custom claims; resolve an existing Firebase account by email when the Join record has no UID. The member refreshes their token before the change takes effect. |
| `GET/POST /api/member/notifications` | Member | Return versioned notification IDs dismissed by that UID or store one validated dismissal. Survey IDs are survey-specific so new surveys remain visible. |
| `GET/POST/DELETE /api/member/stories` | Member | Return story eligibility and owned evidence records, save drafts, and submit a consented story linked only to the member's vehicle records. |
| `DELETE /api/member/stories` | Member/owner | Require `id` and `confirmation: "DELETE"`; hide the soft-deleted story from member lists, exports and public output. Admins can filter deleted stories but cannot publish or edit them. |
| `POST /api/member/story-upload` and `/api/member/story-upload-complete` | Member | Reserve bounded private media, issue a short-lived upload URL, then verify and promote the object. |
| `POST /api/member/story-withdraw` | Member | Remove website and third-party permissions immediately and hold the story for withdrawal review. |
| `GET/POST /api/admin/stories` | Admin claim | Review, edit, manually analyse, approve and publish stories with versioned permissions and revisions; filter deleted experiences and soft-delete individual stories after typed confirmation. |
| `GET /api/admin/members` | Admin claim | Search by name, email, registration, expertise, preferences and story activity. |
| `GET /api/stories` | Allowed `owners-stories` role | Enforce the owners-stories rule before returning published story fields, evidence summaries and expiring signed media URLs; public permits anonymous viewing, and responses use private no-store. |
| `GET /api/stories.xml` | Anonymous public feature only | RSS 2.0 using the same publication, consent and media-safety checks; title/link/date metadata, stable ID GUID, excerpt only with third-party consent; no signing or private fields. |
| `POST /api/story-event` | Public | Record consent-gated pseudonymous view, engagement, CTA and share-link click events for a published story, including a validated platform identifier. |
| `GET /api/admin/authorize` | Admin claim | Verify access to an admin page and return only `{ "authorized": true }` with `Cache-Control: private, no-store`; never use the review-data route as a generic gate. |
| `GET /api/admin-data` | Admin claim | Return Join and vehicle review records. |
| `GET /api/admin/stats` | Admin claim | Return the consent-filtered homepage counters alongside private all-record member, vehicle, SoH, and service-event statistics with `Cache-Control: private, no-store`; canonical emails are deduplicated at the first Join before the daily Join trend and country rows are calculated. Derive country from the Join, one unambiguous vehicle country, or a strict UK registration, otherwise use `Unknown` (including conflicting vehicle countries). Magic-link-verified accounts have a separate daily line chart, and no per-vehicle evidence is returned. |
| `GET /api/public-survey-results?id=survey_what_next_october_2026` | Public | Return only the closed, explicitly published October next-steps survey's aggregate option, selection and preferred-choice counts. Never return identities, free text, response timestamps or arbitrary survey IDs. |
| `POST /api/admin/reengagement-preview` | Admin claim | Return aggregate counts for consented Join submitters who have not registered. |
| `POST /api/admin/reengagement-send` | Admin claim | Require the campaign ID, exact eligible count and typed confirmation; recheck registrations and send the next batch of at most ten. |
| `POST /api/admin/marketing-message-templates` | Admin claim | Load source-controlled marketing-message templates for the September survey invitation and nonrespondent reminders, JLR meeting update, November and December 2026 member-progress updates, member referral and group growth, filling aggregate evidence values server-side. |
| `POST /api/admin/marketing-message-preview` | Admin claim | Validate prepared or custom Markdown, recalculate the canonical member audience from verified historic Firebase Auth accounts and modern Join registrations, excluding explicit withdrawals, and render a sandboxable preview with no provider side effect. |
| `POST /api/admin/marketing-message-send` | Admin claim | Recheck that member audience and exact `SEND <count>` confirmation, then reserve each recipient before sending the next batch of at most 100 individual emails. Each continuation considers every currently eligible member, while the recipient ledger skips anyone already recorded for the same campaign. The ledger treats `attempting` and failed deliveries as non-retryable until manual reconciliation, preventing timeout/502 duplicates. Aggregate counters from a pre-ledger sender are diagnostic only and cannot stop a continuation because they identify no recipient. Prepared templates are identified by stable source content rather than changing rendered aggregate values, and all matching legacy ledgers are unioned before sending. Each email has an opaque, recipient-specific unsubscribe link. |
| `POST /api/admin/marketing-message-deliveries` | Admin claim | Return the masked, recipient-deduplicated union of matching legacy and current delivery ledgers for a marketing message, including attempted, sent and failed states. |
| `GET/POST /api/email-unsubscribe` | Public signed link | Display or confirm withdrawal of communications consent through an opaque per-delivery token, recording it in the hashed communications-preference registry even for historic accounts without a Join record; never expose an email address or require sign-in. |
| `POST /api/admin/instagram-preview` | Admin claim | Validate a site-relative MP4/MOV path, caption and explicit full-media review; return the deterministic confirmation without a provider side effect. |
| `POST /api/admin/instagram-campaign-history` | Admin claim | List named drafts and immutable publication records, refreshing cached provider insights when available. |
| `POST /api/admin/campaign-summary` | Admin claim | Aggregate reconciled Resend email outcomes and Instagram publication/insight totals; report Facebook as manual unless Page Insights is connected. |
| `GET/POST/PUT/DELETE /api/admin/surveys` | Admin claim | Manage timed single- or multiple-choice member surveys and emit a privacy-safe create/edit/delete audit event with survey ID and supplied support trace only. |
| `GET/POST /api/admin/survey-preview` | Admin claim | Load drafts or published surveys for a member-layout preview; POST validates but never saves a test response. Audit preview views and validation without recording test choices. |
| `GET /api/admin/service-export` | Admin claim | Private all-member service CSV with structured fields and automatically redacted provider names, titles and descriptions. Exclude deleted records and identifier columns; month dates, 5,000-mile bands, formula-safe cells, no-store responses, counts-only audit. Scan service events once and batch-get only related vehicle/member redaction documents; fail if a required read fails. Private analysis, not guaranteed narrative anonymity; prompt 16 defines columns/redaction and browser timeout. |
| `GET /api/admin/survey-results` | Admin claim | Return count-only aggregate selected, preferred and optional-comment results plus a paginated admin-only individual-response page; CSV export contains only masked email, UTC time, selected/preferred option IDs and free text in `option-id: text` form. Export every response for CSV regardless of page offset. Resolve masked emails in Firebase Auth batches of at most 100 UIDs, matching unordered results by UID; fail on lookup errors. Audit analysis and CSV access with response total only. |
| `POST /api/admin/survey-insights` | Admin claim | Classify a bounded page of redacted optional comments with selected/preferred context; return controlled themes, sentiment, phrase tags and source-exact quote candidates. Incomplete classifications split into smaller groups; irreducible comments are disclosed as unclassified. |
| `POST /api/admin/survey-insights-summary` | Admin claim | Summarise verified classification counts and draft three editable discussion actions; do not persist raw model prompts or responses. |
| `GET/POST /api/admin/survey-insight-archive` | Admin claim | List dated analysis and deck versions, restore a saved report, or save a completed redacted analysis. Check current aggregate counts before save; private GCS stores JSON, Firestore stores metadata. |
| `GET/POST /api/admin/survey-insight-deck` | Admin claim | Save or download an immutable PPTX version for an existing analysis. Validate the nine selected quote indices, edited text, size and PPTX package; private GCS stores the file and Firestore stores version metadata. |
| `GET /api/member/surveys` | Member | Return survey state, the member’s own response, and allowed counts from a private count-only aggregate document. |
| `POST /api/member/survey-response` | Member | Save one validated replaceable response while live and atomically update the private count-only aggregate. Audit creation, amendment and safe rejection reason, but never selections, free text or identity. |
| `POST /api/admin/instagram-publish` | Admin claim | Revalidate the unchanged preview and exact confirmation, then create, process and publish one organic Reel through Meta. |
| `POST /api/admin/instagram-generate` | Admin claim | Reserve an idempotent job and start one billable eight-second 9:16 Veo operation after exact `GENERATE VIDEO` confirmation. |
| `POST /api/admin/instagram-generation-status` | Admin claim | Poll the Vertex operation, extend only for 15-second jobs, promote the 8- or 15-second master, and return an expiring delivery path. |
| `GET/HEAD /api/instagram-media/**` | Expiring bearer path | Validate a constant-time token hash and expiry, then range-stream the private master without exposing its GCS URI. |
| `GET /api/admin/evidence` | Admin | Admin-only `/admin/evidence-dashboard/` linked from Admin. Private, no-store. Public `/evidence-dashboard/` uses v8 aggregates only. |
| `GET /api/public-stats` | Public | Return the anonymised aggregate schema below with five-minute public caching and last-valid-snapshot fallback. |
| `GET /api/survey-participation` | Public | Return `{responses, generatedAt}` for the fixed published September survey only, with 60-second caching; errors are generic 503/no-store and query parameters cannot select another survey. |

The implemented API decoder accepts strict JSON bodies and rejects unknown fields. Shared
login forms still declare `method="POST"` so a JavaScript failure cannot leak email addresses
into a GET URL; their no-JavaScript POST is a safe failure, not a form-encoded API contract.
Reject invalid methods, malformed input, failed authentication, and unauthorized ownership;
return generic success for Join honeypot submissions as specified in the feature prompts.
Never depend on frontend gating for data protection.

### Authorization trace contract

The browser generates an opaque `IP-XXXX-XXXX` support code, persists it for the current
sign-in journey, carries it through the passwordless email-link `continueUrl`, and sends it as
`X-Ipace-Auth-Trace` on magic-link and authenticated API calls. It is diagnostic metadata only:
it must never grant access. When the header is valid, the common server guards write a PII-free
authorization event for every decision so support can reconstruct the journey by code.

| Protected request class | Required role | Recorded decisions |
|---|---|---|
| Member reads, exports, survey actions and owned data writes | Firebase user | `allowed`, `missing-token`, `invalid-token` with route and 200/401 status |
| Admin data, admin statistics, surveys, campaigns and publishing tools | Firebase admin claim | member decision plus admin `allowed` or `admin-claim-missing`, with route and 200/401/403 status |

Do not emit these authorization logs without a valid support code. The separate public
`auth-diagnostics` endpoint accepts only bounded browser lifecycle events such as persistence,
identity observer, magic-link completion, and gate verification. It requires an allowed non-empty
`Origin` and a header code exactly matching the body code; it must never accept email, tokens,
URLs, exception strings, or arbitrary client data.

When a recognised link lacks a remembered email, including blocked storage, change the shared gate and button to “Finish signing in”. Report `email-link-completion` with outcome `email-required`. Submit the address to Firebase with that link and restore the original form after success or rejection.

## Canonical Firestore and snapshot schemas

`surveys/{surveyId}` stores the administrator-managed title, public Markdown description and CTA,
optional prompt, option definitions, inclusive whole-day schedule, visibility setting, and
timestamps. Each option has a plain-text, single-line result name and a separate public Markdown
description; legacy label-only options must remain readable. Text-enabled options also carry an
administrator-configured optional-detail prompt, defaulting to `Optional detail`. Member cards show
the name first and collapse only an actually overflowing description behind an accessible
`...more` / `Show less` control. `surveys/{surveyId}/responses/{uid}` stores only that member's selected option IDs,
an optional preferred option ID (which must be selected and explicitly preferred-eligible on a
multiple-choice survey), a map of
250-character explanations keyed by selected text-enabled option, and update timestamp.
Aggregate survey APIs must never return free-text explanations.
`surveys/{surveyId}/insightAnalyses/{analysisId}` stores only a dated report index with
response/comment counts; its `decks/{deckId}` subcollection stores date, chosen quote indices
and edited meeting wording. The private `SNAPSHOT_BUCKET` holds
`survey-insights/{surveyId}/{analysisId}/analysis.json` and immutable
`decks/{deckId}.pptx` objects. Never grant public object access. Restore and download only
after an admin claim check, with no-store responses.

Use these exact collection names: `joinSubmissions`, `members`, `memberProfiles`, `memberVerification`, `vehicles`,
`batteryReadings`, `serviceEvents`, `memberSnapshots`, `emailCampaigns`, `campaignMetadata`,
`instagramCampaigns`, `instagramGenerationJobs`, `memberStories`, `memberNotificationDismissals`, and `storyImpactEvents`. The notification collection stores one parent per UID and validated versioned IDs in its `items` subcollection; it contains no message copy or response data. The email collection stores
campaign delivery subdocuments keyed by a non-reversible email fingerprint, with no recipient
address returned to the browser. Delivery documents may store a Resend provider ID, normalised
delivery status and provider update time; ignore provider recipient fields. `campaignMetadata`
caches the last Resend feedback reconciliation time and coverage state for five minutes.
Email campaign parent documents store custom/specialised campaign kind,
name, subject, Markdown, optional source run, lifecycle status, eligible/sent/failed/remaining
totals, batch count, and created/updated/last-sent timestamps. Private `members` documents may
store `emailVerifiedAt` and `emailVerifiedAtInferred`; do not expose either through public data.
`instagramCampaigns` stores named editable drafts and immutable processing, failed, or published
runs, optional source-run links, returned media IDs, and cached insight totals. It reserves the
saved ID before contacting Meta so a retry cannot silently duplicate a post.
`instagramGenerationJobs` stores prompt
hashes, phase, status, Vertex operation name, private object names, failure code, and only a hash
and expiry for each short-lived delivery token. Cloud Storage contains generated
snapshots under purpose-specific private/public object names; future evidence blobs require
their own validation and authorization design.

Every canonical evidence record contains `id`, `type`, `createdAt`, `updatedAt`, ownership
keys where applicable, and `{ status, verificationLevel }` review metadata. Preserve
`createdAt` on edits.

- Join records contain `identityUserId`, `userEmailHash`, contact `{ name, email, country }`,
  membership `{ relationship, skills[], displayName, willingToHelp, expertise, pressStory, betaTester }`, and consents `{ contact, notLegalClaim,
  anonymisedAnalysis }`.
- Vehicle records contain `identityUserId`, `userEmailHash`, vehicle `{ vinHash, vinLast6,
  registration, country, modelYear, mileage, ownedSince, firstRegistrationDate }`, battery
  `{ stateOfHealth, measuredAt, mileageAtMeasurement, source }`, and review metadata.
- Battery readings contain `identityUserId`, `vehicleId`, the battery object, and review
  metadata.
- Service events contain the fields listed in the API table, normalized numeric mileage and
  day counts, ownership keys, timestamps, and review metadata.
- Member snapshots contain `identityUserId`, `email`, `generatedAt`, `joinRecords[]`,
  `vehicleRecords[]`, `batteryReadings[]`, and `serviceEvents[]`.
- Public statistics currently use `schemaVersion: 8` and contain `generatedAt`, `joinedOwners`,
  `registeredMembers`,
  `ownersContributed`, `vehiclesRegistered`, `vehiclesWithSoh`, `sohReadings`,
  `serviceEventsLogged`,
  `vehiclesWithRepeatSoh`, optional `averageReportedSoh`, optional `averageSohChange`,
  optional `medianReportedSoh`, `modalReportedSoh` (all tied repeated values, empty when none),
  `sohModeCount` (zero if no mode), and `{ label, count }[]` arrays for `sohDistribution` and
  `modelYearDistribution`, `serviceTypes` and `faultFixTimes`. Only publish bars with at least ten distinct contributing owners. Keep the unfiltered year counts private and use stored `publicModelYears` to project the public year array. The public SoH distribution, mileage and combined arrays stay empty. Include `sohByMileage`, `sohByModelYear`, and
  `sohByModelYearAndMileage` arrays of `{ label, count, averageReportedSoh, medianReportedSoh,
  approxMedianAgeYears? }`; use exactly one latest eligible reading per car, measurement mileage,
  approximate age from model year and measurement year, and omit cohorts under ten cars.
  Do not restore excluded/deleted explicit measurements from a legacy embedded vehicle reading.

Use Firestore timestamps for canonical timestamps and RFC 3339 JSON serialization. Optional
values must remain absent/null rather than becoming fabricated zero measurements. Full VINs
are never stored; use HMAC-SHA-256 with `VIN_PEPPER` and retain only the last six characters.
The public `joinedOwners` total comes from contact-consenting Join submissions deduplicated by
lowercased email with `+tag` aliases removed. The separate `registeredMembers` total comes from the
complete paginated Firebase Auth user list.

## Configuration contract

Build-time Firebase web configuration uses `FIREBASE_WEB_API_KEY`,
`FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`, and
`FIREBASE_STORAGE_BUCKET`. Function runtime configuration uses `FIRESTORE_DATABASE_ID`,
`SNAPSHOT_BUCKET`, `VIN_PEPPER`, `ALLOWED_ORIGINS`, `FIREBASE_WEB_API_KEY`,
`FIREBASE_EMAIL_CONTINUE_URL`, optional `FIREBASE_EMAIL_LINK_DOMAIN`, and optional
`RESEND_API_KEY`, `RESEND_FROM`, `RESEND_REPLY_TO`, `RESEND_ASSET_BASE_URL`, and
`IDEAL_POSTCODES_API_KEY`. Application secrets are mounted from the environment's GCP Secret
Manager versions, never copied through GitHub; without the Ideal Postcodes version, members
enter addresses manually. Per-member address lookups are persistently
rate-limited before the paid provider is called.
The optional `SEED_NEXT_STEPS_SURVEY` flag creates the October survey automatically on the first
authenticated survey access. `NEXT_STEPS_SURVEY_STATUS` is `published` in staging and `draft` in
production, preserving an explicit production publication decision.
`MEMBER_FEATURE_ACCESS` is a JSON object with a single `owners-stories` entry controlling
both the member editor and story viewing. Both environments use `public`. Only sign private
`member-stories/<storyId>/<mediaId>` objects in the catalogue. Do not expose account IDs or
filenames in URLs or captions. `all` permits signed-in members; `public`
permits anonymous story viewing as well. Authoring and uploads always require a verified member.
A restricted API must withhold story data even when the catalogue shell is visible. Signed URLs are bearer links valid for one hour.
Optional Instagram publishing additionally uses secret `INSTAGRAM_ACCESS_TOKEN` and non-secret
`INSTAGRAM_USER_ID`, `INSTAGRAM_GRAPH_API_VERSION`, and `INSTAGRAM_MEDIA_BASE_URL`. Absence or
invalidity must disable publishing while leaving local preview available.
OpenTofu creates the `instagram-access-token` Secret Manager container and grants the Function
runtime accessor permission, but must not create its secret version from a tfvars value. On every
local apply, the bootstrap examines any supplied `VIN_PEPPER`, `RESEND_API_KEY`,
`IDEAL_POSTCODES_API_KEY`, and `INSTAGRAM_ACCESS_TOKEN` operator environment values, adds a
version when it differs from `latest` or when the latest version is missing or destroyed, and skips
absent values. The normal `make infra-apply` target must build the local bootstrap binary before
OpenTofu executes it. It must never store a value or fingerprint in OpenTofu state. Once a version
exists, `instagram_publishing_enabled` exposes only
its non-secret account ID/version to the deployment workflow; the Function deployment mounts the
fixed secret name.
The Instagram video prompt starts blank. Optional vehicle and UK road details are editable
  in the same field. All requested Veo stages receive the same trimmed text, no hidden creative directions
  or negative prompt, and `personGeneration: allow_adult`. Keep review campaign-specific.
Offer Veo 3.1 Standard, Fast and Lite in quality-to-cost order with short comments and eight-second price estimates. Validate optional `modelId`, bind it to request reuse, and retain it for polling and extension.
Persist and return `durationSeconds` (8 by default for new jobs or 15 for the optional billable
extension and legacy stored jobs). Bind duration to request ID, clear confirmation on changes
and allow download of completed masters. Keep local post-production separate from publishing.
Asynchronous campaign-video generation uses non-secret `CAMPAIGN_MEDIA_BUCKET`, `VEO_LOCATION`,
and `VEO_MODEL_ID`, with `VEO_LOCATION` defaulting to the explicit Veo 3.1 processing region
`us-central1`. OpenTofu must enable `aiplatform.googleapis.com`, explicitly provision the managed
Vertex AI service identity, grant its intended service-agent role and bucket-scoped object access,
grant the Function runtime `roles/aiplatform.user` and object access only on its private
campaign-media bucket, expire only objects under `work/`, and retain/version approved objects under
`masters/`. The Function and private bucket remain in `europe-west2`, but Veo generation is not
UK-resident. Google runtime identity replaces API keys. Generation and Instagram publishing remain
separate confirmed actions. Provider failures must be recorded and shown to administrators through
safe classifications rather than arbitrary raw provider messages.
Member-story media uses required non-secret `MEMBER_STORY_MEDIA_BUCKET`, separate from the
campaign-media bucket. Its dedicated private bucket is versioned, prevents public access, limits
CORS to configured site origins, and allows the runtime service account to sign expiring upload and
read URLs through IAM without storing a private key. Never fall back to the campaign bucket when
the story bucket is missing; fail deployment validation and return the existing storage-not-configured
response instead.

Never commit real values. Provide `.tfvars.example` files for staging and production and
derive non-secret GitHub environment variables from OpenTofu outputs. Production uses
`ipace-owners.org`, `auth.ipace-owners.org`, the production Firebase project/database, and
production-only Firestore delete protection, PITR, destroy prevention, and retained daily
backups. Staging uses its own project/database, `auth.stage.ipace-owners.org`, preview
channels, and deliberately reduced data-protection settings.

OpenTofu must also enable Cloud Monitoring and support opt-in environment monitoring. Production
enables a managed operations dashboard, multi-region five-minute HTTPS uptime checks for the homepage
and `/api/public-stats`, and one sustained-failure alert policy per check. Uptime metric filters must
restrict `monitoring.googleapis.com/uptime_check/check_passed` to `resource.type="uptime_url"`; dashboard
scorecard titles belong to their containing widgets. The dashboard displays
both check results and the Gen 2 `Api` Cloud Run request rate. A notification channel is created
only when `monitoring_alert_email` is non-empty; otherwise incidents remain visible in Monitoring
without sending email. Do not configure `notification_rate_limit` on these metric-threshold alerts:
Cloud Monitoring permits that setting only for log-based alert policies. The production example identifies the agreed operational mailbox, while
staging leaves monitoring disabled unless it is deliberately being tested. Document that a failed
deployment smoke test does not roll back a completed Hosting release automatically, and that
recovery uses Firebase Hosting release history followed by dashboard and smoke-test verification.

Firebase Hosting must reproduce the CSP and the `X-Frame-Options`,
`X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy` headers described by
the security prompts, plus immutable one-year caching for `/assets/**`. Passwordless login
forms explicitly use POST even when JavaScript intercepts them.

## Visual and content fidelity

- Preserve `docs/homepage-copy.md` as a portable Markdown rendering of the canonical homepage
  wording, with absolute production links and placeholders for live statistics.
- Provide an admin-only registration-reminder campaign page. It previews aggregate counts and
  the exact HTML email in a sandboxed frame, exposes the plain-text alternative on demand, and
  uses a safe link placeholder without exposing addresses. Keep the
  clearly labelled send controls visible but disabled until preview succeeds, require exact
  confirmation, recheck registration before sending, send bounded resumable batches, and
  persist a hashed idempotent delivery ledger.
- Render re-engagement, member-referral and all-member recruitment delivery from embedded Markdown Go templates into
  matching plain-text and escaped HTML bodies. Wrap HTML delivery in the shared magic-link email
  chrome with its compact text masthead, hero image, responsive table layout and pill-shaped
  primary and share actions; do not add a logo image. Keep the legally important
  contact-consent/unsubscribe footer outside the routinely edited Markdown body. Render supported
  Markdown emphasis as semantic italic text in HTML and omit its delimiters from plain text.
  Referral-style campaigns display a ready-to-copy “I-PACE owners are stronger together” post
  with an owner Join CTA and prefill the same text in platform composers where supported;
  LinkedIn and Instagram retain the visible copy because their web share flows cannot reliably
  prefill it.
- Route all Resend sends and sent-email feedback pagination through the official Resend Go SDK v4,
  retaining application-owned idempotency keys, the Firestore recipient ledger, and existing
  bounded batch sizes. The SDK is not the retry or deduplication authority: uncertain provider
  outcomes remain protected by the ledger.
- Move every group-wide campaign to Mass Mailings: the September survey, JLR meeting
  update, member referral, evidence-growth message and newly composed messages. Use one
  canonical-email-deduplicated member audience made of verified historic Firebase Auth accounts
  (whose membership flow required contact consent) and modern Join registrations, including
  registrations that have not completed magic-link sign-in. Explicit withdrawals recorded through
  Join preferences or unsubscribe must always win.
  Load source-controlled templates and public evidence totals server-side, render a sandboxed
  preview with no provider effect. For legacy production campaigns require `SEND <count>` for the Resend
  direct-email batch ledger. Log a privacy-safe aggregate outcome for every send attempt, including campaign ID,
  accepted, held/failed and remaining counts, and any supplied auth trace; never log recipient or provider IDs.
  Send only contact name/email to Resend and ensure the application's unsubscribe link is mandatory. The registration reminder remains the sole legacy batch workflow because it must mint
  a unique private Firebase sign-in link for each recipient.
- Provide an admin-only Instagram campaign page following the same preview-before-side-effect
  interaction. Chat prepares the post; a human reviews the complete final media; the server
  validates the exact site-relative media path and caption; and an exact typed confirmation
  gates immediate organic Reel publishing. Show history before the workspace, reopen drafts,
  and clone published records for editing/reposting without mutating the original. Display cached
  provider insights when available. Put local email totals and Instagram publication/insight
  totals on the Admin home, while explicitly labelling Facebook as manual when Page Insights are
  not connected. Reconstruct its creative and safety contract from prompt `20`. Do not claim that
  paid ads, scheduling or automated engagement are implemented.

Prompts define visual intent, not the exact control points or pixels of generated artwork.
Therefore the following committed assets are preservation-critical and must be backed up with
the repository or an artifact archive:

- `public/favicon.png`;
- `public/images/ipace-hero.png`;
- `public/images/jlr-client-care-september-hero.png`;
- `public/images/christmas-journey-2026.jpg`;
- `public/images/seaside-journey.jpg` and `public/downloads/oxford-littlehampton.csv` for the public `/updates/90-percent-charge-limit/` article in prompt 04;
- `public/images/september-survey-2026-hero.jpg`;
- `public/images/jlr-next-steps-2026-hero.jpg` and
  `public/images/jlr-next-steps-2026-email.jpg`;
- `public/images/jlr-response-october-2026-hero.jpg`;
- `public/images/jlr-response-october-2026-email.jpg`;
- `public/images/where-next-october-2026-email.png`;
- `public/docs/jlr-letter-2-october-2026-redacted.pdf`;
- `public/images/ipace-owners-logo.svg` and `public/images/ipace-owners-logo.png`;
- `public/images/ipace-owners-qr.svg`;
- `public/images/ipace-owners-card-front.svg` and
  `public/images/ipace-owners-card-front.png`;
- `public/images/ipace-owners-card-back.svg` and
  `public/images/ipace-owners-card-back.png`;
- `public/images/ipace-owners-card-front-hero.svg` and
  `public/images/ipace-owners-card-front-hero.png`;
- `public/images/ipace-owners-card-back-hero.svg` and
  `public/images/ipace-owners-card-back-hero.png`;

Preserve `assets/instagram/christmas-letter.png` and `assets/instagram/dramatisation.png`
for `scripts/finish-christmas-reel.sh`. Follow prompt 20 for the 8+4 second local edit and QR target.

Do not preserve or reconstruct the rejected key-frame-composite launch Reel as an approved
asset. A native temporal Veo result becomes preservation-critical only after a human has watched
the complete video, approved its synchronized sound and controlled-stop portrayal, and explicitly
committed the approved export as `public/ipace-owners-instagram-launch-reel.mp4`.

Preserve `public/downloads/sample-ipace-owner-data.xlsx` as the public, fictional
demonstration of the member Excel export. Produce it with the production workbook builder,
include no real member data, retain all six export sheets and native charts, and keep it
linked from both the member account and its launch Updates post.

The live privacy notice is not a placeholder. Keep it aligned with collected data, purposes
and lawful bases, authentication, processors and transfers, retention, cookies,
authenticated exports, data-subject rights, consent withdrawal, and the ICO complaint
route. Material expansion of collection or a change in organisational status still
requires human legal/privacy review.

A printable PDF is not currently committed and must not be presented as a recoverable source
artifact. Do not assume an image model can recreate the approved assets identically from
prompt text.

If those assets are genuinely unavailable, regenerate them from prompt `19`, label the
result as a new visual revision, verify QR scanning and print dimensions, and obtain human
design approval. Never silently claim pixel equivalence. Recreate page copy from prompts
`04`, `18`, and `19`; preserve British English, constructive advocacy tone, official launch
date of 17 July 2026, the canonicalised Join-submission “Owners joined” count, and the reusable
responsive gold racing-wreath presentation shared by the launch-page owners, registered-cars,
SoH-readings, and service/fault-record counters. Keep the three evidence counters within the
hero as a transparent subsection over the same graduated background rather than introducing
a separate solid-colour band. Place them directly beneath the hero image, retaining that
image-column composition on desktop so the following H572 section is not needlessly
pushed below the fold. Keep all three on one row at mobile and desktop widths and make them
clearly smaller than the headline Owners joined wreath. Show authenticated members a
restrained, evidence-led CTA from those counters to the member vehicle-data workspace, using
spacing rather than horizontal rules to separate the subsection and CTA. The complete
evidence subsection, including the three counters, heading and CTA, is authenticated-member
UI and remains hidden for signed-out visitors. The complete
signed-in CTA must remain fully contained and reachable when scrolling the hero at a current
Android-phone responsive breakpoint, without being clipped or overflowing the viewport width.
Keep the nudge text and action together as one compact vertical subsection at every width,
with centred text before a deliberately small centred button rather than a full-width action.
Include a 490 × 874 Firefox responsive-design checkpoint so the intermediate mobile breakpoint
cannot regress into a clipped horizontal layout.

Member workbook exports use worksheet filters and explicit row banding instead of
Excelize structured tables while GO-2026-6452 has no fixed release; preserve data, charts
and frozen headers. See prompt 17 for the audit mitigation.

## Dependency, infrastructure, and CI contract

Preserve `make test-security-local` for signed-out loopback browser checks, Hosting policy verification, Go race testing and synthetic consent and cohort privacy checks. Keep `make test-go-race` and `make test-go-fuzz` in scheduled and manual Security runs. See prompt 08 for the test boundaries.

- Use the current production-supported versions mandated by `AGENTS.md`, then generate and
  commit npm, Go, and OpenTofu lock/checksum files. The December 2026 baseline uses
  Node 26 LTS, Firebase CLI 16, matched Firebase app/auth compat 13.5.1, Go 1.27.5
  (`go127`), OpenTofu 1.13 and both Google providers at 8.12.0. Exact historical dependency bytes are not
  part of a clean-room rebuild unless archived lockfiles are supplied. Preserve narrow,
  pinned npm transitive-security overrides while current direct tools still require affected
  ranges; verify them with a zero-result npm audit and the affected CLI/build paths, then
  remove them once upstream dependency ranges include the patched releases.
- Recreate staging and production workflows, read-only PR validation, trusted author (`dgem`, GitHub user ID `630761`) plus
  same-repository preview deployment gating for `kanzi/ipace-owners`, approval for all external contributors,
  job-scoped permissions, immutable Action pins including GitHub-maintained actions, Workload Identity Federation,
  serialized staging and production deployment, runtime-authorized public snapshot
  regeneration verified by smoke testing, branch-run cancellation, direct smoke testing,
  weekly Dependabot coverage, CodeQL `security-extended`, dependency review, a Node audit
  that warns for the explicit upstream-only advisory baseline but fails new high-or-critical
  findings, pinned `govulncheck` run with the deployed Go patch toolchain, and the passive ZAP
  baseline described in prompt `17`.
- Recreate Playwright public browser coverage for responsive desktop and mobile navigation and
  the signed-out member gate. Keep real passwordless browser coverage as a separate opt-in
  staging-preview job that uses a dedicated registered test inbox and Resend Receiving; it must
  neither run for forks nor retain or print magic links, inbox addresses, traces, screenshots or
  video.
- Recreate the shared OpenTofu module, environment workspaces, Firebase/Identity Platform,
  named Firestore database, Storage bucket, runtime service account, least-privilege GitHub
  deployer, custom domains, DNS outputs, Secret Manager entries, GitHub environments, and
  optional Resend domain/configuration. Manual Fasthosts DNS remains an external operation.

## Clean-room acceptance checklist

Before declaring reconstruction complete:

1. Run `make install`, `make lint`, `make test`, `make build`, `make audit`, and OpenTofu
   formatting/validation for the environment root.
2. Confirm every route and redirect above, mobile navigation in signed-out/signed-in/admin
   states, launch/full site modes, canonical metadata, keyboard flows, and WCAG AA
   colour/focus behaviour.
3. Test Join and magic-link flows for new, existing, unknown, malformed, and honeypot users;
   confirm generic responses and that email addresses never enter fallback page URLs.
   For the staging-only browser journey, prove a registered dedicated test member can request and
   complete a Resend-delivered magic link before viewing protected account content.
4. Test unauthenticated, member, wrong-owner, and admin authorization for every private API.
5. Test multiple vehicles, SoH history, service-event create/edit, snapshot regeneration,
   Firebase Auth pagination, five-minute public caching, and snapshot fallback.
6. Test registration-reminder, member-referral, and custom email campaign preview/send
   boundaries, immutable delivery ledgers, aggregate history, partial-run continuation,
   draft editing, clone-to-rerun behaviour, substitutions, exact confirmation gates, and the
   compact history/tools navigation plus keyboard-operable campaign tabs. At narrow
   breakpoints, show the four campaign tabs in a fully visible two-column grid rather than
   clipping later options behind an unlabelled horizontal overflow edge.
7. Test Instagram generation and publishing independently: admin/origin authorization,
   idempotent asynchronous Veo phases, private expiring media delivery, complete human review,
   preview invalidation, fail-closed optional configuration, and exact publish confirmation.
   Confirm generation completion can never trigger publication.
8. Confirm no raw VIN, token, email, name, private snapshot, or evidence record appears in
   public files, logs, aggregate responses, or static Hosting objects.
9. Plan staging infrastructure, deploy a PR preview, authorize only its scoped Firebase host,
   run smoke and passive ZAP checks, and retain reports as CI artifacts.
10. Visually compare desktop and mobile pages with approved references; scan the QR code and
   render both business-card sides at print size.
11. Obtain human review for logic, security, accessibility, legal/privacy copy, and tone before
   production deployment.

## Reproducibility verification strategy

CI must render deterministic credential-free admin states in Chrome at desktop and mobile
viewports, assert header expansion, menu placement, visible/disabled campaign controls and no
horizontal overflow, and upload the screenshots for human inspection. Any PR changing layout,
navigation, responsive behaviour, gating, or major page composition requires these checkpoints.

Use layered verification rather than claiming that an in-place test proves a clean-room
rebuild:

- Include visual checks in `make test`; `make test-visual` builds and serves the site automatically when no `VISUAL_BASE_URL` is supplied.
- Run `test/reconstruction-contract.test.js` in every `make test`. It checks that the
  maintained prompt range, required source routes, Hosting redirects/fallback, API router,
  implemented Firestore collections, runtime configuration names, and preservation-critical
  assets remain represented by this contract. It also verifies that documented `make`
  commands still exist.
- Treat this contract test as a drift detector, not proof that an empty machine can deploy
  the product. It deliberately does not exercise cloud credentials, live data restoration,
  DNS, email delivery, or visual equivalence.
- Periodically perform a true isolated reconstruction in a new empty repository or ephemeral
  environment using only `AGENTS.md`, prompts `01-21`, approved public assets, and separately
  supplied secrets/configuration. Run the full acceptance checklist and compare the resulting
  route/API/schema inventories with production before calling the reconstruction successful.
- Record the source commit, toolchain versions, generated lockfiles, deviations, elapsed
  time, and any undocumented operator knowledge discovered by that exercise; immediately
  externalise the findings into the maintained prompts.

## Support and trace correlation

Follow `22-support-and-tracing.md`. The shared `error-panel.njk` and `support.js` accept signed-out sign-in problems
only. Require a reply email and store it as unverified. Return a trace reference only. Admins
may open an email draft manually. The calculator, Support page and footer offer “Report a bug” only. Omit the feature
suggestion selector and send kind Bug. Existing feature requests remain readable.
General reports require a Firebase ID
token. POST `/api/support` binds member creates, reads and replies to the verified UID and
a 256-bit locator from the saved link. Existing ownerless threads are admin-only. Keep the
original incident trace or fall back to the report trace. Record only approved sign-in hosts
and paths in diagnostics, never full links, query parameters or codes.

At `/admin/support/` the server verifies an admin claim on POST `/api/admin/support` for list,
reply, close and reopen. Keep Firestore `supportTickets` (memberThread, replyEmail, area, kind, traceId, authTrace, status,
version, updated, messages) private and include them in restricted recovery backups.
`supportLimits` holds transient minute counters. Never publish these collections in snapshots.

Provision telemetry.googleapis.com and cloudtrace.googleapis.com plus roles/telemetry.tracesWriter and roles/serviceusage.serviceUsageConsumer
on the runtime account before rollout. The Go Api uses OTLP, W3C context with Cloud Run fallback,
X-Trace-Id, structured error logs and traceId on JSON errors. Keep secrets out of spans.
To verify, run `make dev` and `VISUAL_FOCUS=support make test-visual`, then check an authorised
staging failure in Cloud Logging using its reference. Sampling can omit spans.

## External backup and disaster-recovery boundary

Prompts cannot recreate live state. Maintain separately secured, tested backups or exports
for Firebase Auth users, Firestore data, Storage objects, DNS records, GitHub environment
variables/secrets, Secret Manager versions, deployed project identifiers, custom claims,
Resend configuration, and approved visual binaries. Record restoration order and responsible
owners in the private operational runbook. Never place those exports or secret values in this
public repository.

A prompt-only rebuild without those backups creates a new empty deployment. It is a product
reconstruction, not production disaster recovery.

## InControl summary boundary

The separate `incontrol-journeys` rule in `MEMBER_FEATURE_ACCESS` defaults at deployment
to `all` for signed-in members only. Honour explicit overrides. Guests have no calculator
access even when Stories are public. Keep vehicle ownership checks and admin-only reports.
The early-access email still requires a tester role, opt-in and consent.

Load `journey-analysis.js` and `journey-widget.js` on the vehicle and admin dashboards.
Keep optional `journeySummaries` and their `privateJourneys` pages keyed by vehicle ID
outside public and member snapshots. Only explicit save sends keyed day and trip
hashes, optional numeric return links and selected measurements. Contributions can include the four fixed distance reserve counts and matched total from prompt 16, plus optional fixed 10% arrival-charge counts before and after the cap. Private saves never change totals.
Store optional `distanceFull` with four full-charge top-up counts in descending reserve order.
Show arrival reserve, totals at 100% and 90%, and additional top-ups. Add the corresponding
`returns` difference to each baseline for the capped total. Require both series to be bounded
by the matched total and non-increasing as the reserve falls. Differences may fluctuate.
Require all three comparison arrays together for new contributions.
Follow prompts 15 and 16 for ownership, hashing, records and totals. Vehicle deletion removes only private records. No new bucket,
index, secret, external service, file upload or public aggregate endpoint is required.

Support overlapping app CSV batches and saved portal JSON. Follow prompt 16 for
trip speed distributions, regeneration and browser-only energy scenarios. No native
form submission or location lookup is allowed.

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

Show the H572 Journey Calculator link next to Vehicles on Account for all signed-in members. The link opens `/member/dashboard/#journey-impact-calculator` and expands the selected car’s calculator when both vehicle data and access are ready. Explain that a first vehicle is needed if none is registered.

## Public RSS feeds

Offer RSS 2.0 links and HTML autodiscovery on Updates, In the press and Owners’ stories.
Eleventy builds `/updates/rss.xml` from the newest-first updates collection.
Exclude drafts and noindex posts, and include all published historical updates in both presentation modes. Firebase serves
the XML as application/rss+xml. GET `/api/press.xml` uses the same validated,
published articles as the public press API and links directly to publishers.
Link this public feed from the admin press toolbar. Never include drafts, contacts,
notes or outreach status. Use absolute links as stable GUIDs, escaped summaries
and UTC publication dates. No additional storage or sign-in is needed.

GET `/api/stories.xml` shares the public catalogue’s published-story, website-consent and media-safety
selection. It is available only under the anonymous `owners-stories: public` rule and never serves
member-only previews. List published titles, canonical slug links, stable ID-based GUIDs and actual
publication dates. Provide a plain, HTML-escaped first meaningful paragraph (at most 220 characters
before an ellipsis) only where separate third-party publishing consent is recorded; otherwise use
a generic invitation to read on-site. Never include a separate byline, media, signed URLs, private
identifiers, evidence metadata or review notes. Use private no-store; withdrawal removes the item
from future requests, although readers may retain copies.

## In the press

Anonymous visitors can search /in-the-press/ and filter published coverage by explicit group mentions or related reporting. GET `/api/press` returns only the article URL, headline, publication, date, author, summary and mention category, newest first.

At /admin/press/ administrators can add HTTPS links, request an AI draft, review the source, edit details, publish or withdraw coverage and record outreach. The existing Api function verifies admin access for GET and POST `/api/admin/press`. Firestore `pressReferences` overrides the embedded defaults in `functions/firebase-go/press-seed.json`. Keep drafts, contact details, outreach status and outcome notes private.

Link In the press alongside Stories in navigation and the footer. Use the story card grid with publication, date, byline, headline, plain text summary, a mention label and a direct link to the source. Offer All, Mentions our group and Related reporting filters plus search. Generic mentions of owners do not count as naming the group.

Use SHA-256 of the normalised HTTPS URL without fragments or tracking parameters as the document ID. Merge ten embedded references with Firestore overrides, including withdrawals. Use transactional revision checks (new 0, seed 1) to reject duplicates and stale edits. Save private contact, status, outcome notes, revision and published flag alongside the public article fields. Require publication, headline, date, summary and named or related classification before publication.

Offer manual entry when a site blocks access. For the analyse action fetch only HTTPS HTML with bounded time, size and redirects. Reject non-public IPv4 answers and pin each HTTPS request to a checked address, repeating validation after redirects. Verify TLS against the publisher hostname. Alternatively accept a supplied excerpt. Use the existing Vertex AI configuration for structured suggestions. Treat source text as untrusted, check contact and mention evidence against it and let an administrator review before saving. Never store source text or send outreach automatically.

In All coverage, group matching reports from newest to oldest. Each group includes its newest publication date and the previous calendar day. Show direct mentions first, then related reporting, keeping newest first within each category. Single-category filters stay chronological.

## Christmas open letter

Reconstruct the Markdown update at `/updates/xmas-wishes-an-open-letter-to-jlr/` using the shared update layout. Preserve the seasonal headline and five evidence-backed questions in prompt 04, including the specifically disclosed Jaguar recall funding, illustrative parts-only retail pricing and the scope of LGES's H484 request, separate diagnostic and repair costs with comparison to Audi's reimbursement and Ford's issue-specific warranty extension, attribute the Stuttgart EQA judgments to published reports and distinguish the EU and UK consumer-law routes from manufacturer recalls, and place dated independent press and comparative recall article links after the group sign-off. Keep the existing Christmas image and AI illustration disclosure. No email or production publication is implied by editing the draft.

Preserve the December member update’s dated 26 December additions and the fictional Oxford–Littlehampton recurring journey
example at `/updates/90-percent-charge-limit/`: 90 kWh gross, 84.7 kWh original usable,
separate illustrative SoH and recall-cap assumptions, corrected reserve calculation,
the dated aggregate SoH distribution and 88.5% mean from the public Evidence Dashboard,
the live summary of eligible-car count, mean, median and mode, and caveats about low-charge feature limitations. Preserve the new
`/updates/jlr-hv-filings-around-the-globe/` article, its `/images/global-battery-filings.jpg` hero and social image (orange I-PACE model on a pinned world map beside a battery drawing),
cross-links and evidence-first regional comparison from prompt 04. These are editorial
changes only; no member data, calculator runtime, or external integrations change.

## UK company

On About Us and the Participation Statement link to the Companies House entry for I-PACE
Owners Advocacy Group Limited (17637439), incorporated on 15 December 2026 as a private
company limited by guarantee without share capital. State that the group operates on a
not-for-profit basis. Keep the FAQ and privacy notice consistent with incorporation.
Distinguish speaking up for owners collectively from acting as an individual’s legal
representative, starting proceedings or incurring costs, which require separate agreement.

## H572 homepage

Add a pause/play control on the homepage and article that switches between the animation and still. Hide it for reduced motion. Both homepage heroes use the looping `/images/new-year-2027.webp` for motion-friendly visitors and responsive `/images/new-year-2027.jpg` otherwise. Keep the link to
`/updates/xmas-wishes-an-open-letter-to-jlr/` for five simple questions seeking open answers.
Keep the homepage short. Present H572 as the latest in a series including H441, H484, H570
and H571 addressing lithium-ion thermal runaway. Link to `#battery-recalls` in the Christmas
letter introduction before the five unchanged questions. Keep linked article headings clear
of the sticky header at mobile and desktop widths. There explain JLR’s “thermal overload”,
link each campaign to public records and distinguish H468 busbar arcing and H508 reused cover
fixings. Mention H441v7 and H484v8 without equating revisions with failed repairs.
TOPIx H420v2 covers targeted pack replacement, H441v7 monitoring software, H459v5 and
H471v3 incomplete H441 repairs, H484v8 a higher-risk subset of packs, and H570v2
identifies H570 (before MY21) and H571 (MY21) as interim measures ahead of permanent H572.
Open the letter’s chronology with a link to the December 2019 H264 range update, covering
lower discharge limits, regenerative braking and thermal management. Keep it separate from
the safety recalls and draw no causal connection to them.
Exclude H280 (charging improvements), H295 (loss of charging), H448 and
H525 (coolant heater) from this sequence. Preserve existing member tags. Page 6 of JLR’s
November 2026 US filing dates LGES production changes to October 2020. Ask when LGES first
alerted Jaguar without assuming that was the notification date.

Both modes include `src/_includes/partials/h572.njk`. Explain how the permanent 90% limit for affected MY19–21 cars appears as 100% in the car and InControl, with a gradual reduction towards 80% between roughly 150,000 and 300,000 miles. Distinguish MY22 onward and JLR’s cell changes. Give used buyers VIN, service history and outstanding recall checks. Link the JLR US filing, UK reporting, the December update and /in-the-press/. Avoid speculating about JLR’s intent or future recalls.

## Mail routing and production delivery
New production campaigns use RESEND_BROADCASTS=true. Preserve preview without provider calls, verified-admin self-tests, PREPARE <count> email-only CSV import into a dedicated reusable segment, and separate BROADCAST <count> confirmation. Compare content and every address, recheck eligibility, record observed unsubscribes in communicationsConsents, reserve once in emailCampaigns, and use the native Resend unsubscribe link. Store import, segment, digest and broadcast ID. Hold uncertain sends. Use noreply on the configured domain. Gate public support and privacy mailboxes independently with SUPPORT_INBOX_READY_PRODUCTION and PRIVACY_INBOX_READY_PRODUCTION. Route sign-in replies through RESEND_SUPPORT_REPLY_TO with RESEND_REPLY_TO fallback.

With RESEND_BROADCASTS=preview, staging previews the broadcast layout and permits only TEST to the verified signed-in administrator. Never import contacts or send to a list on staging. With zero eligible recipients use the same test-only controls in production. Keep layout-only previews without send controls when audience data is unavailable.

## Resend unsubscribes

Subscribe the production endpoint to `contact.updated` as well as email events. Verify a signed unsubscribe with a test contact and check the member preference before enabling mailings. Replay missed opt-outs. Contact events have no sender domain. Ignore them outside production, ignore opt-ins and never infer consent. Apply withdrawals atomically to communicationsConsents by email fingerprint and to matching joinSubmissions. Ignore updates older than the recorded choice. Honour current withdrawals when serving cached member preferences, preparing marketing audiences and sending reminders. Keep account access and other consents independent. Retain the segment check before a broadcast.

## Email delivery reports

Verify signed Resend requests at `POST /api/resend/events` against the raw body and the environment’s sending domain. Keep independent event timestamps per email ID in `mailDeliveryEvents`. Set a 30-day Firestore TTL from the latest new event. Retain the address only for delivery issues. Never store message content, sign-in links, tracking URLs or raw server responses. Permanent bounces and complaints set `communicationsConsents.deliveryBlocked` by email fingerprint independently of consent. Exclude blocked addresses from marketing and reminders. Sign-in stays available. Use admin-only `POST /api/admin/mail-report` from Mass mailings to show recent broadcast milestones and searchable issues including sign-in failures. Reporting starts when webhooks are enabled.

Apply the environment’s OpenTofu changes for the TTL, Secret Manager container and runtime access. Register a separate Resend webhook per environment at its stable API origin under /api/resend/events. Filter staging by its sending domain. Production must receive team-wide contact updates. The handler checks the sender domain for email events. Subscribe to email.sent, email.delivered, email.delivery_delayed, email.failed, email.bounced, email.suppressed and email.complained. Only subscribe to email.opened and email.clicked where tracking is already permitted. Keep sign-in tracking disabled. Store the signing secret as a version of `resend-webhook-secret` outside git and state. Set `resend_webhook_enabled = true` in that environment, apply and redeploy to bind `RESEND_WEBHOOK_SECRET`. Verify a signed delivery and replay it to confirm counts stay stable. Replay missed events from Resend. Turning off the flag and redeploying disables ingestion without clearing suppression.

OpenTofu manages the GitHub environment flags when manage_github_actions is enabled. Keep resend_webhook_enabled, support_inbox_ready and privacy_inbox_ready false until tested. The latter two control production publication independently. The local bootstrap reads RESEND_WEBHOOK_SECRET_STAGING or RESEND_WEBHOOK_SECRET_PRODUCTION only for the matching project. Supply these through a private process environment, never tfvars. Provision the version first, then enable the flag. Without managed GitHub environments set RESEND_WEBHOOK_ENABLED_STAGING or RESEND_WEBHOOK_ENABLED_PRODUCTION directly.

## Concurrent staging previews

Keep the staging deploy job serialised. For both Hosting passes use a staging-only copy of the Hosting config with `run.pinTag` on the Gen 2 function’s backing Cloud Run service `api`. Using `function.pinTag` would require a Firebase Functions codebase, but gcloud deploys this Go service. Refresh after deploying functions so a later PR cannot silently replace the API behind a pinned preview. Older unpinned channels need a redeploy for isolation. The shared database, Auth and storage still belong to staging.

Disable implicit Firebase CLI domain sync on preview deployment. The authorisation script reads every page of Hosting channels, checks the current URL against an unexpired project PR channel, retains other already-authorised live previews and removes stale PR hosts. Keep permanent domains. Feed this same preview set to story upload CORS. If a sign-in request returns 200 without mail, check the staging handoff logs for UNAUTHORIZED_DOMAIN. Never log the email link. Verify concurrent previews after deployment with a previously active hostname and a new one.

On both homepages illustrate the effect of battery ageing separately from the H572 charge limit. A battery retaining 90% of original usable capacity charged to 90% gives about 81% of original capacity. Link page 2 of JLR’s US filing for the replacement-pack exclusion and ask what technical barriers prevent wider replacement for affected MY19–21 cars. Do not present universal compatibility as established. Call for JLR to fund post-warranty diagnosis of traction battery faults after H572 and explain whether a module is defective. Keep responsibility for repair costs separate.

### Public story links

Show Owners’ stories in public desktop and mobile navigation before authentication.
Request `/api/stories` anonymously without credentials. Only retry with a member
token if the server requires one. Keep submissions, uploads and private records
protected. Only published stories with website consent may appear.
Hosting serves the same HTML for the catalogue and every story slug. Give it an
indexable Owners’ stories title, description and social card without a fixed
canonical or og:url that would collapse shared links to the catalogue. Never bake
member content or temporary media URLs into this HTML. Set the browser title after
matching a published story. Show a link back to the catalogue for unavailable stories.
Check both paths before JavaScript in deployment smoke tests.

## Instagram drafts

The authenticated Instagram history includes **New Year 2027 — Together Stronger** as a
prepared draft with ID `instagram-new-year-2027`. Preserve the 15-second public Reel
`public/i-pace-new-year-2027-laurels.mp4` and embedded caption `functions/firebase-go/instagram-new-year-2027.txt`.
History reads do not persist this draft. **Save draft** or a reviewed preview saves it under
the same ID. Embed `functions/firebase-go/instagram-new-year-2027-prompt.txt` for the
editable Step 1 video and sound prompt. For this draft only, supply the prepared prompt and
Step 2 caption independently when blank or matching a shipped default from 4680b89,
7d22b60, 952a22a or 94992cb after trimming. Correct those exact default campaign names to Together Stronger.
Keep manual edits, other fields and non-draft records unchanged. Opening the draft
must never start generation or approve charges. Dashboard totals count persisted records only.
Opening the draft selects its video in Step 2 and leaves review unchecked. New campaigns retain
the launch Reel default. The public player must never show the launch Reel for a different selection.

Save unfinished work using **Save draft** in either step. The admin-only
`POST /api/admin/instagram-preview` accepts `saveOnly: true` without review, caption or video.
Persist prompt, modelId, durationSeconds, name, caption and mediaPath on the Firestore
`instagramCampaigns` record. Drafts appear first. Edit in place by campaignId and clone
published records by sourceCampaignId. Save-only records have needsPreview set and no
publication confirmation. Only a fresh reviewed preview clears this gate. Never retain
billing or publication approvals. To replace an expired link for a completed master, use
`restoreOnly: true` on the admin generation status route, then save again. Renewal
invalidates the previous link and cannot start or advance generation.

Early-access operations acceptance: `/admin/feature-testers/` enumerates all
opted-in members across pages, allows counted approval of pending verified accounts,
rechecks current preference server-side and preserves other claims. The prepared
Journey Impact Calculator mail is restricted to opted-in, verified, enabled,
feature-authorised and communication-consented recipients, using the existing
exact-count, individually delivered, deduplicated confirmation flow. No automatic
email is triggered by role approval or deployment.

Keep Home and My Account as direct links with separate accessible disclosure buttons.
Use a red Sign out button with white text in both My Account menus.
Open groups on desktop mouse hover, click, tap or keyboard. Escape returns focus to the
button and leaves the mobile drawer open. Group About, FAQ and Methodology links
under Home. Place Support (/support/) and the add/edit contact button with the other
Account actions. Keep support messages and replies as literal text, including URLs.

Reopen private journeys for the selected car with “View saved results” using current assumptions. “Add journeys” merges new exports and counts overlaps once before analysis and explicit resaving. Shared aggregates alone cannot restore individual trips. Keep private saving and sharing independent.

### Resend Forge DNS

After Cloud DNS delegation, manage both Forge CNAMEs in the production public-dns module. Keep `resend_forge_labels` empty until Resend issues the exact return-path label for each domain. Enable staging first, verify DNS and sending, then add production. Map staging to LABEL.stage.ipace-owners.org and production to LABEL.ipace-owners.org with target send.forge.rmta.net. and TTL 300. Refuse inventory collisions. Require legacy send MX, SPF and DKIM records for both environments. Preserve inbound MX. Follow README for the separate Resend activation and verification steps.

Keep the existing impact-early-access-boxing-day template ID and approved audience. Link to the calculator and /updates/90-percent-charge-limit/#how-to-use. Explain InControl date-range exports by email, up to 300 journeys each. Split full exports into shorter overlapping ranges. Deduplicate matching start and end times across imports and private saves. Keep older JSON files readable without promoting portal exports.

Pair the 31 December 2026 update at `/updates/year-in-review-2026/` with the prepared
`year-in-review-2026` Mass mailing for all members who accept group emails. Keep the
dated milestone of over 3,500 members in both versions and link the email to the review.
Preserve `public/images/new-year-2027.jpg` for the email fallback and responsive still, and
`public/images/new-year-2027.webp` as a separate five-second animation that loops continuously.
Set the subject to “2026 - Look how far we came, and where we are heading in 2027”.
Keep the approved artwork on custom edits via `newYearHero`, independent of the delivery ledger and audience. Include the artwork choice in broadcast preview verification.
Use the validated staging PR origin for the year-end preview and admin test images only. Keep live mail on production assets.
The admin preview disables the animated source when the parent requests reduced motion, even if the sandbox misses that preference. Test both the standalone email and the iframe with motion preferences set before navigation.
In year-end HTML email only, offer the WebP via a motion-aware picture source with an absolute HTTPS URL and keep the JPEG img fallback with alt text.
The optional update `heroAnimation` source precedes static candidates only for
`prefers-reduced-motion: no-preference`. Keep animated heroes at 16:9. Do not resize the
animation through the static hero pipeline or replace the earlier convoy assets.
Both pieces announce the evening release of the Journey Impact Calculator to all members.
Verify `incontrol-journeys` access with an ordinary member account before publication and sending.
Selecting the campaign does not send or schedule it.

Keep the standard `journey-impact-members` campaign for all consenting members separate from the approved tester invitation. Use the calculator update’s seaside hero, explain phased access, signing out and back in, overlapping InControl exports and bug reporting. Selecting a template never sends or schedules email.

For local `make infra-config`, `infra-plan` and `infra-apply`, select `ENV=staging` or `ENV=production` explicitly. Read only the matching `_STAGING` or `_PRODUCTION` settings from the root `.env` as data. Scoped shell settings take precedence, then scoped file settings, then existing unsuffixed shell defaults for VIN_PEPPER, RESEND_API_KEY, IDEAL_POSTCODES_API_KEY and INSTAGRAM_ACCESS_TOKEN. RESEND_WEBHOOK_SECRET stays scoped. FIREBASE_ADMIN_USERS is a comma-separated authoritative email list plus the permanent admin. Avoid combining it with an explicit firebase_admin_users map. Check counts and input names with infra-config before applying. Never log secret values.

For completed imports with failed rows, compare the actual segment against the fresh consented list. Only allow a nonempty subset when all missing addresses exactly account for failed rows and created plus updated matches the verified count. Block skipped rows, duplicates, unknown members, opt-outs, incomplete imports and eligibility changes. Return a private no-store review with `missing`, `mailCount`, `partialDigest` and `confirmation` to the authenticated admin. Show the missing addresses as text beside the send controls. Never log them or infer corrections. No send occurs at this step.
Require a fresh `BROADCAST X OF N` confirmation for the smaller list. Under the segment lock recheck the import, exact omissions, content and full current audience. Bind the submitted digest to the prepared campaign, import and omissions via `emailCampaigns.partialDigest`. Clear it on preparation. Record `mailCount` and `importFailed` on reservation and retain the omitted count in `remaining` after submission. Keep uncertain submissions locked and never retry automatically. Show failures and support references beside the send button.

On signed-in admin pages, load `admin-traces.js` before admin requests. Show the latest successful and failed same-origin admin API responses separately with HTTP status, OTel trace ID, Copy ID and Report a bug. Keep the error visible across background successes. Attach the selected trace to the existing support dialog. Never capture request or response bodies, query strings, contact addresses or mailing content in reports.

Production reserves two existing app-only Resend segments in the production workflow. Use `RESEND_SMALL_SEGMENT_ID` for up to 100 recipients and `RESEND_MEMBER_SEGMENT_ID` otherwise. Never use General, create a segment per campaign, delete contacts or reset subscriptions. PREPARE removes at most 100 stale memberships per pass, then imports eligible addresses. Repeat preparation if prompted. A newer preparation supersedes earlier confirmations for that segment. Check exact membership and consent before BROADCAST. Keep staging test-only.

Serialise operations in Firestore `broadcastSegments/{segmentId}` using busy, importId and broadcastId with update-time preconditions. Wait for import completion or failure and confirmed sent status before reuse. If busy persists after a crash or uncertain response, reconcile Resend logs, imports and broadcasts against emailCampaigns before manually repairing the reservation. Never clear it solely because time passed.

### Parallel PR checks

Run `make test-visual` without filters locally for full coverage. Staging splits the same checks across four `VISUAL_SHARD` values (workspace, mail, admin, public), with separate screenshot artifacts. Keep Go-rendered email fixtures and their previews together. The stable `visual-check` gate requires every shard to pass unless the complete merge diff contains only explicitly allowlisted nonvisual paths in `scripts/visual-scope.mjs`. Include deletions and both sides of renames. Unknown changes run all checks. Source validation, responsive browsers and security still run.

Cancel superseded read-only checks per PR and shard. Keep shared staging deployments, live member testing and cleanup globally serialised. ZAP runs alongside the live member job. Sign-in and the optional private story upload share one Chromium installation and run sequentially with the same staging inbox. Never pass staging credentials to visual shards.

## Media prompt archive

Preserve `assets/image-prompts/archive.json`, the source notes and attribution in
`assets/image-prompts/README.md`, and the separately embedded New Year video brief.
Record hero and Reel prompts with stable IDs, asset paths and provenance. Distinguish
recovered prompts from proposed briefs. Exclude private photos, logs and local paths.
Reject symlinked inputs, unsafe document IDs and private references before uploading any records.
Run `node scripts/sync-media-prompts.mjs staging` and the corresponding `production`
command using application default credentials to create and verify versioned
`mediaPrompts/{id}-{sha256}` records (id, assets, source, prompts) in the named project
databases. Include this collection in Firestore backups. Preserve old versions, keep
admin access restricted and never change campaign history or publish as part of a sync.

## Reusable I-PACE appearance

Keep the owner-photo-derived exterior reference in `assets/image-prompts/ipace-ev400.json`.
Use the core for stills and video, adding the relevant front, side, rear, owner finish or
motion text as needed. Keep paint and trim optional. Eleventy exposes the core through
`src/_data/ipaceAppearance.js` for the editable **Add I-PACE details** button. Insert it
once on request and leave existing drafts alone. Include all six sections in the
`ipace-ev400-reference` media prompt record. Never include the private source photographs.

### Dedicated story editors

Keep `/member/stories/` and `/admin/member-stories/` as lists. Open member drafts at
`/member/stories/edit/?id=<uuid>` and admin review at `/admin/member-stories/edit/?id=<story-id>`.
Use the existing member and admin APIs and access rules. The claim-protected
`GET /api/admin/stories?id=<story-id>` reads one story and its matching impact events
and attributed registrations. Allow read-only inspection of deleted records. See prompt 21 for retry and media handling.
