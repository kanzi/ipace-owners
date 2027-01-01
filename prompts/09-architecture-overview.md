# Architecture Overview Prompt

Read this prompt alongside the feature-specific prompts before making cross-layer changes.

Eleventy's Updates collection includes both Markdown and Nunjucks files under `src/updates/`,
sorted newest first. Build-level tests must cover the listing as well as individual pages so
a new template format cannot silently disappear from public navigation.
Hosting owns `/auth/action` and `/auth/action/`: fixed 302 redirects to its reserved
`/__/auth/action` handler, retaining the query on the same origin. `internal/authlink` brands
SDK-generated links for Resend delivery and the CLI without routing one-time codes through
the API Function. No new API, storage, credential or environment variable is needed.

Eleventy's Updates collection includes both Markdown and Nunjucks files under `src/updates/`,
sorted newest first. Build-level tests must cover the listing as well as individual pages so
a new template format cannot silently disappear from public navigation.
It is the current source of truth for the I-PACE Owners' Advocacy Group architecture.

## Public DNS migration

The optional public-dns module manages only the production Cloud DNS API, protected zone and grouped records. The existing external registrar retains delegation control. Use Resend Inboxes for monitored correspondence once tested. Keep outbound email and mailbox migration independent.

## Responsive images

Register scripts/hero-images.js with Eleventy. Share Sharp conversion work per source within each build and write WebP variants directly to the output directory. No runtime image service is required.

## Current target architecture

- **Typography:** At build time, use htmlparser2 text offsets to insert a non-breaking
  hyphen in visible I-PACE names without reserialising HTML or changing links.
- **Static site:** Eleventy 3, Markdown/Nunjucks, custom CSS, no frontend framework.
- **Frontend JavaScript:** vanilla IIFEs loaded with `defer`; no bundler or transpilation.
  ESLint rejects dangling commas in browser function calls and parameter lists, which avoids the
  ES2017 syntax incompatibility without imposing that browser restriction on Node tooling,
  objects, or arrays.
- **Public presentation mode:** `site.defaultMode` controls the deployed `launch` or `full`
  experience. Synchronous `site-mode.js` runs before CSS, accepts `?site-mode=launch|full`, and
  persists valid overrides in session storage. Templates use `data-site-mode-only`; full-only
  content is hidden by default by a critical head style and the main stylesheet, and is only
  revealed when the root document is explicitly `data-site-mode="full"`. This only controls
  discoverability and never replaces server authorization.
- **Authentication:** Firebase Authentication passwordless email links.
- **Backend:** Cloud Functions for Firebase / Google Cloud Functions, written in Go.
- **Canonical data:** A named Cloud Firestore database per environment, with its database
  ID matching the GCP project ID. Go Functions select it explicitly using
  `firestore.NewClientWithDatabase`. Function environment generation may derive this ID
  from `FIREBASE_PROJECT_ID` during the initial OpenTofu/GitHub variable rollout. Production
  Firestore data is encrypted at rest with Google-managed encryption, has point-in-time
  recovery enabled, has Firestore delete protection and OpenTofu destroy prevention, and is
  covered by a daily Firestore backup schedule retained for 14 weeks. Staging intentionally
  does not carry those production-only backup/delete-protection settings.
- **Generated snapshots:** private member JSON written to Firestore and optionally Cloud
  Storage; public aggregate JSON written to Cloud Storage. Both are served through verified
  Functions rather than emitted into the static site.
- **Hosting:** Firebase Hosting with one `/api/**` rewrite to the Go `Api` Function.
- **Infrastructure:** OpenTofu/Terraform under `infra/opentofu/`.
- **CI/CD:** GitHub Actions with GCP Workload Identity Federation. PRs deploy to staging
  Firebase Hosting preview channels; `main` deploys to production.
- **Production observability:** Cloud Monitoring owns an operations dashboard plus independent
  multi-region uptime checks of the public homepage and `/api/public-stats`, with uptime metrics
  restricted to the `uptime_url` resource type. The dashboard also
  charts the Gen 2 `Api` Cloud Run request rate. Sustained external failures create managed
  alert incidents and, when an operational email recipient is configured, send email alerts.
- **Domains/SSL:** Firebase Hosting managed SSL for `ipace-owners.org`; DNS remains at
  Fasthosts. OpenTofu owns Firebase custom-domain associations, reports the required DNS
  records and validation state, while the records are entered manually in Fasthosts.
- **Authentication email delivery:** the shared OpenTofu module manages supported Identity
  Platform notification settings and custom sender-domain verification through a tested Admin
  v2 API bridge. Firebase's passwordless email-link body is fixed; versioned HTML
  account-action designs remain future assets. Branded passwordless delivery is implemented
  separately through server-generated Firebase links and Resend when configured.

## Directory structure

```
src/                         Static Eleventy source
src/assets/js/identity.js    Firebase Auth email-link adapter
src/assets/js/member-auth.js Server-verified member/admin data loading
src/assets/js/member-profile.js Member contact details, UK address lookup and representation choice
functions/firebase-go/       Go Cloud Functions
infra/opentofu/              GCP/Firebase infrastructure
firebase.json                Firebase Hosting headers and rewrites
Makefile                     Shared local and CI command entrypoints
prompts/                     Sequenced rebuild/evolution prompts
```

Use `github.com/kanzi/ipace-owners/functions/firebase-go` as the Go module path for
the Cloud Functions and their command-line tools.

Firebase/GCP is the only deployment and backend target. Do not add compatibility code for
the retired hosting or Function platform.

## Authentication flow

1. Build-time Firebase web config is emitted by `.eleventy.js` from environment variables.
2. `identity.js` initialises Firebase Auth and never opens a password modal.
3. Magic-link login forms call `POST /api/send-magic-link`.
4. The Go `Api` Function routes the request to `SendMagicLink`, which checks for an existing
   Join submission matching the email fingerprint and falls back to an exact Firebase
   Authentication email lookup. It invokes the configured Firebase-default or
   Admin-SDK/Resend delivery path only for registered members or existing Auth accounts and
   suppresses email side effects for unregistered addresses or lookup failures while
   returning account-enumeration-resistant `{ ok: true }` for valid email syntax. Set
   Identity Toolkit's `linkDomain` only for environments with a verified Firebase Hosting
   custom domain. If `FIREBASE_EMAIL_LINK_DOMAIN` is absent, derive it from the validated
   custom-domain `continueUrl`; never pass Firebase preview, default `web.app` /
   `firebaseapp.com`, localhost, or non-HTTPS hosts as `linkDomain`. Derive `continueUrl`
   from a validated request origin for allowed preview hosts; otherwise fall back to the
   environment account URL. When `RESEND_API_KEY` and `RESEND_FROM` are configured,
   generate the Firebase sign-in link server-side and send a branded Resend HTML/plain-text
   email using `/images/ipace-hero.png`; otherwise fall back to Firebase's default email
   sender.
5. When the user opens the email link, `identity.js` completes
   `signInWithEmailLink`, stores the session locally, clears auth query parameters, and
   exposes `window.ipaceGetIdentityToken()`.
   When the address is unavailable, the shared login gate asks for it to complete the pending link. Emit only the bounded `email-required` outcome for this step.
6. Private API calls include `Authorization: Bearer <Firebase ID token>`.
7. Go Functions verify Firebase ID tokens server-side. Admin endpoints require an `admin`
   custom claim or a `roles` claim containing `admin`.
8. The browser generates an opaque, session-scoped sign-in support code and sends it in
   `X-Ipace-Auth-Trace` with passwordless and gate-verification requests. The API writes
   structured, bounded lifecycle events keyed by that code, enabling support to correlate a
   reported failure without logging an email address, token, UID, URL, or browser exception.

OpenTofu reconciles the authoritative Firebase administrator emails through a tested Identity
Platform API bridge. The shared module always includes `dan@kanzi.co.uk`, resolves email to the
environment-specific UID, preserves unrelated custom claims, and revokes only admin access from
users removed from the desired set. A configured user must already exist in Firebase Auth.

After claims are verified, render one Admin action in the primary desktop controls and one in the
mobile Member section, both linking to `/admin/`. The admin dashboard is the sole shared directory
of admin tools; do not duplicate its tool links in header navigation.
For signed-out mobile visitors, keep Sign in visible beside the menu toggle as well as inside
the drawer, then hide both signed-out actions when authentication succeeds. The mobile header
action must stay hidden at desktop widths even after the shared `.btn` display rule is applied.
On member and admin routes, use compact one-line `Member › current page` and
`Admin › current page` secondary breadcrumb rows with the current crumb visibly emphasised.
Admin tool breadcrumbs link their section crumb to `/admin/`; dashboard and page headings do
not repeat a redundant Admin eyebrow. The mobile drawer exposes My Account with Vehicles, Surveys, feature-gated My story and Sign out on desktop and mobile. The
primary `My Account` action links to `/member/account/`, and the member email is not shown in the
header.

My Account (`/member/account/`) keeps contact details, membership preferences and both
export formats. Its Vehicles button and the signed-in desktop and mobile navigation
link to My I-PACE Data (`/member/dashboard/`). This page groups vehicle details, editing,
deletion, journeys, battery health and history under each vehicle tab. Neither page
shows a survey notice unless a survey is open or upcoming.

## Implemented API contracts

| Route | Handler behind `Api` | Auth | Purpose |
|---|---|---|---|
| `POST /api/send-magic-link` | `SendMagicLink` | No | Request a passwordless sign-in email for an already registered member. |
| `POST /api/auth-diagnostics` | `AuthDiagnostics` | No, same-origin | Record bounded, PII-free passwordless lifecycle events under the opaque browser-session support code. |
| `POST /api/submit-join` | `SubmitJoin` | Optional | Save Join submission; send email link for guests. |
| `POST /api/submit-vehicle-basics` | `SubmitVehicleBasics` | Member | Create or edit one owned vehicle basics record; creation may include an initial SoH reading. |
| `GET POST DELETE /api/member/journeys` | `MemberJourneys` | Feature enabled and signed in | Owner-only private history, or receipt-controlled POST/DELETE of counts and optional driving profiles. |
| `GET /api/admin/journeys` | `AdminJourneys` | Feature enabled and admin | Numeric totals by distance source, numeric charge limit. |
| `POST /api/submit-soh` | `SubmitSOH` | Member | Create or edit an owned SoH reading after verifying vehicle ownership. |
| `POST /api/upsert-service-event` | `UpsertServiceEvent` | Member | Add or edit an owned vehicle's service/fault timeline record. |
| `POST /api/update-member-preferences` | `UpdateMemberPreferences` | Member | Update country, the non-unique display name, volunteering choices, contact consent and anonymised-analysis consent for all Join records of the signed-in email. |
| `GET/POST /api/member-profile` | `MemberProfile` | Member | Read or update the member's sole contact profile and versioned UK representation choice. |
| `GET /api/member-address-lookup` | `MemberAddressLookup` | Member | Optional server-side UK postcode lookup; requires an Ideal Postcodes API key. |
| `POST /api/admin/member-verification` | `AdminMemberVerification` | Admin | Set a separate, admin-only identity-verification flag. |
| `POST /api/delete-vehicle` | `DeleteVehicle` | Member | Soft-delete an owned vehicle and its dependent SoH and service records after typed confirmation. |
| `POST /api/delete-soh` | `DeleteSOH` | Member | Soft-delete an owned SoH reading after typed confirmation. |
| `POST /api/delete-service-event` | `DeleteServiceEvent` | Member | Soft-delete an owned service/fault record after typed confirmation. |
| `GET /api/member-data` | `MemberData` | Member | Return the signed-in user's generated snapshot. |
| `GET /api/member-export?format=csv\|xlsx` | `MemberExport` | Member | Download account records and member experiences as five CSV datasets in a ZIP or a six-sheet Excel workbook. |
| `GET /api/member/features` | `MemberFeatures` | Member, or anonymous when public | Resolve server-enforced feature access from release and Firebase-role rules. |
| `POST /api/admin/feature-testers` | `AdminFeatureTesterApproval` | Admin | Grant or revoke the preview role for a member who opted in to feature testing, preserving unrelated Firebase claims. |
| `GET/POST /api/member/notifications` | `MemberNotifications` | Member | List versioned notices dismissed by this member or persist one dismissal. |
| `GET/POST/DELETE /api/member/stories` | `MemberStories` | Member | Check eligibility, list owned evidence, save or submit an experience, or soft-delete an owned experience with typed confirmation. |
| `POST /api/member/story-upload` | `MemberStoryUpload` | Member | Reserve bounded private media and return an expiring signed upload URL. |
| `POST /api/member/story-upload-complete` | `MemberStoryUploadComplete` | Member | Verify and promote a completed private media upload. |
| `POST /api/member/story-withdraw` | `MemberStoryWithdraw` | Member | Remove publication permissions immediately and place the story into withdrawal review. |
| `GET /api/admin/authorize` | `AdminAuthorize` | Admin | Verify an admin page gate without returning admin review records. |
| `GET /api/admin-data` | `AdminData` | Admin | Return review data for administrators. |
| `GET /api/admin/members` | `AdminMemberSearch` | Admin | Search member identity, vehicle, preference and story records. |
| `GET/POST /api/admin/stories` | `AdminStories` | Admin | Paginated, filterable and sortable member-story review; inspect/edit/analyse/approve/publish, archive records, soft-delete individual records with typed confirmation, filter deleted stories, and archive selected records in bulk. |
| `GET /api/stories` | `PublicStories` | Allowed `owners-stories` role | Return publication-safe fields and signed media URLs under the owners-stories access rule; both environments use public for anonymous viewing. Sign only owner-free story/media keys. Authoring always requires authentication. Use private no-store. |
| `GET /api/stories.xml` | `PublicStories` | Anonymous public feature only | RSS 2.0 catalogue metadata; story excerpt only with third-party consent, no signed media or private fields. |
| `POST /api/story-event` | `StoryEvent` | Public | Record a consent-gated pseudonymous story impact event. |
| `GET /api/admin/stats` | `AdminStats` | Admin | Return public consent-filtered homepage counters alongside private all-record member, vehicle, SoH, and service-event statistics with `Cache-Control: private, no-store`; canonical emails are deduplicated at the first Join before the daily Join trend and country rows are calculated. Include an admin-only model-year service-record breakdown: registered cars, cars with records, all records, faults, repairs, recalls and records tagged H570–H572. It joins service records only to an owned, non-deleted vehicle; it is self-selected evidence, not a fleet fault rate. Derive country from the Join, one unambiguous vehicle country, or a strict UK registration, otherwise use `Unknown` (including conflicting vehicle countries). Magic-link-verified accounts have a separate daily line chart, and no per-vehicle evidence is returned. |
| `POST /api/admin/reengagement-preview` | `AdminReengagementPreview` | Admin | Return aggregate counts for the consented, unsigned-in Join audience. |
| `POST /api/admin/reengagement-send` | `AdminReengagementSend` | Admin | Confirm and send the next resumable batch of at most ten reminders. |
| `POST /api/admin/marketing-message-templates` | `AdminMarketingMessageTemplates` | Admin | Load source-controlled prepared marketing messages (September survey invitation, nonrespondent reminders, JLR updates including the October letter/what-next survey invitation, November and December 2026 member updates, member referral and growth drive), filling public evidence totals server-side. |
| `POST /api/admin/marketing-message-preview` | `AdminMarketingMessagePreview` | Admin | Validate a prepared or administrator-authored Markdown marketing message, calculate the canonical-email-deduplicated member audience from verified historic Firebase Auth accounts and modern Join registrations, excluding explicit withdrawals, and return a sandboxable rendered preview and exact send confirmation without contacting Resend. |
| `POST /api/admin/marketing-message-send` | `AdminMarketingMessageSend` | Admin | Use PREPARE then BROADCAST for new production mailings. For legacy production campaigns recalculate that member audience and, only after the exact confirmation and unchanged count, send the next resumable batch of at most 100 individual Resend emails. Each continuation uses the current eligible audience; the Firestore recipient ledger, rather than an old audience cutoff, skips recipients already recorded for the same prepared message. A prepared template's stable source identity, not dynamic aggregate values in its rendered copy, identifies the campaign, and all matching legacy ledgers are unioned before sending. Pre-ledger aggregate provider-failure counters are logged as a warning but cannot halt a continuation because they identify no recipient; only the per-recipient ledger determines suppression. Only name/email are transferred and each message has an opaque, recipient-specific unsubscribe link. Log one privacy-safe aggregate batch outcome (campaign ID; accepted, held/failed and remaining counts; supplied auth trace) without recipient or provider identifiers. |
| `POST /api/admin/marketing-message-deliveries` | `AdminMarketingMessageDeliveries` | Admin | Return a masked, recipient-deduplicated view of every matching legacy and current delivery ledger for a marketing message, including attempted, sent and failed states, so the history reflects the same records the send guard uses. |
| `GET` / `POST /api/email-unsubscribe` | `MarketingMessageUnsubscribe` | Public signed link | Withdraw contact consent from any matching Join record and the hashed communications-preference registry identified by an opaque per-delivery token; never expose the recipient email or require sign-in. |
| `POST /api/admin/instagram-preview` | `AdminInstagramPreview` | Admin | Validate and preview an administrator-reviewed, chat-prepared Reel path and caption without publishing. |
| `POST /api/admin/instagram-campaign-history` | `AdminInstagramCampaignHistory` | Admin | List saved drafts and publication records and refresh cached provider insights when available. |
| `POST /api/admin/campaign-summary` | `AdminCampaignSummary` | Admin | Aggregate email delivery, Instagram publication/insight, and Facebook integration-availability totals for the Admin home. |
| `GET/POST/PUT/DELETE /api/admin/surveys` | `AdminSurveys` | Admin | Create, edit, list, and remove timed member surveys; safely audit create/edit/delete operations with survey ID and support trace only. |
| `GET/POST /api/admin/survey-preview` | `AdminSurveyPreview` | Admin | Load a survey regardless of publication status and validate a non-persisted test response; safely audit preview viewing and validation only. |
| `GET /api/admin/survey-results` | `AdminSurveyResults` | Admin | Return count-only aggregate selected, preferred and optional-comment results plus a paginated, masked individual-response page for manual analysis; `format=csv` exports PII-minimised rows. Audit analysis views and CSV downloads only with the response total. |
| `POST /api/admin/survey-insights` | `AdminSurveyInsights` | Admin | Page through survey responses in stable document-ID order in batches of 24; classify de-identified comments in model groups of at most eight with three concurrent calls. Submit selected/preferred choice context to Vertex Gemini and validate comment-level sentiment/themes, optional controlled phrase/polarity tags, and source-exact quote candidates tagged with source option and sentiment. Invalid optional phrase tags are dropped; invalid model classifications trigger recursive smaller-group retries with fresh indices. Irreducible comments are explicitly unclassified and excluded from sentiment/themes/quotes, while transport errors still fail the page. The browser retries transient failures at the same offset and can resume from completed pages in memory. No identities or raw response documents are logged or stored by this route. |
| `POST /api/admin/survey-insights-summary` | `AdminSurveyInsightSummary` | Admin | Summarise checked comment classifications and produce three editable JLR discussion actions; browser-generated PowerPoint combines exact survey choice totals with consent-filtered aggregate demographics and reviewed quotes, then an admin-only archive saves the completed report and each deck version. |
| `GET/POST /api/admin/survey-insight-archive` | `AdminSurveyInsightArchive` | Admin | List saved analysis/deck metadata, restore one completed redacted AI report, or save a new immutable analysis snapshot. Check current aggregate counts before saving; store metadata in Firestore and report JSON in the private snapshot bucket. |
| `GET/POST /api/admin/survey-insight-deck` | `AdminSurveyInsightDeck` | Admin | Download a saved PPTX or save an immutable browser-generated version against an analysis. Validate three distinct quote indices per editorial category, or all available when fewer than three exist (including zero), against saved candidates, edited actions, size and ZIP structure; store metadata in Firestore and binary in the private snapshot bucket. |
| `GET /api/member/surveys` | `MemberSurveys` | Member | List surveys, the member's own response, and permitted count-only aggregate results. Existing aggregates are backfilled once; normal reads are constant-time per survey. |
| `POST /api/member/survey-response` | `SubmitSurveyResponse` | Member | Validate and save one replaceable response while live, atomically updating the count-only aggregate. Audit creation, amendment and safe rejection reason only, never response content. |
| `POST /api/admin/instagram-publish` | `AdminInstagramPublish` | Admin | Revalidate the exact draft and confirmation, process the Reel through Meta, and publish it immediately. |
| `POST /api/admin/instagram-generate` | `AdminInstagramGenerate` | Admin | Idempotently start the explicitly confirmed, billable eight-second Veo generation operation. |
| `POST /api/admin/instagram-generation-status` | `AdminInstagramGenerationStatus` | Admin | Poll the job, extend only on request, promote the 8- or 15-second master, and issue a short-lived review path. |
| `GET/HEAD /api/instagram-media/**` | `InstagramGeneratedMedia` | Expiring bearer path | Range-stream a private completed master after constant-time token and expiry validation. |
| `GET /api/admin/evidence` |  `serveStats` | Admin | Private, no-store aggregate dashboard including distributions and mileage cohorts. Public v7 returns empty arrays for these fields. |
| `GET /api/public-stats` | `PublicStats` | No | Serve schema 8 at `/evidence-dashboard/` with ten-owner minimum per model year, record type and fault-duration bar. Keep SoH distribution and mileage breakdowns on `/admin/evidence-dashboard/` only. |
| `GET /api/survey-participation` | `SurveyParticipation` | No | Return only the fixed published September survey response total; cache for 60 seconds, never expose answers or identities. |
| `GET /api/public-survey-results` | `PublicSurveyResults` | No | Return only the explicitly published, closed October next-steps survey's aggregate counts; never expose individual responses or free text. |

The prepared `survey-reminder-september-2026` and `survey-closing-reminder-september-2026` marketing campaigns narrow the consented member
audience to nonrespondents, using response document IDs and batched Auth email lookup. Resolve
live response and evidence variables and recheck eligibility at preview and each batch; preserve
each template's stable campaign identity and existing delivery suppression. The final-week
campaign is available only 18–23 September 2026 UTC; the closing-day campaign is available only
22–23 September, while the survey remains published and live. The matching dated public updates
use participation/public-stat counters with explicit fallbacks, shared laurel styling,
an email-friendly JPEG hero and public social-share links. See prompts 04 and 17 for content
and operational details.

When the fixed September survey is absent from an environment, marketing preview may return
`previewOnly: true` with explicitly dated publication counts, no audience and no confirmation.
This design-review response is never a send authorization: both UI and server block sending,
and other lookup errors remain failures. Staging uses separate survey IDs and private data.

Templates and client JavaScript use `/api/*`; Firebase Hosting rewrites `/api/**` to the
single Go `Api` Function, which dispatches to handler functions in process. `make
deploy-functions` deploys only `Api`; do not re-expand deployment to one Cloud Function per
route unless there is a measured need.

Member exports are assembled in memory from the authenticated private snapshot and returned
with private, no-store response headers. The separately committed
`public/downloads/sample-ipace-owner-data.xlsx` is deliberately public, contains fictional
records only, and is generated through the same workbook builder to demonstrate the real
sheet and chart format without exposing member data.

## Data model principles

- Firestore is canonical for structured owner, membership, vehicle, evidence, and review
  data.
- Cloud Storage holds generated public/member JSON snapshots and private completed survey
  insight JSON/PPTX versions; future evidence blobs will use authenticated storage.
- Member pages read a generated member snapshot through `MemberData`; the Function verifies
  auth before returning it.
- Member exports are generated in memory from the authenticated snapshot plus experiences owned by the same UID, exclude
  internal UID and hash fields, neutralise spreadsheet formula injection, and use private
  no-store attachment responses.
- Public dashboard pages read anonymised aggregate data through `PublicStats`. Aggregates
  must be generated from consent-filtered records and must not expose canonical member
  records, raw identifiers, registrations, VIN fragments, names, or emails.
- The public “Owners joined” counter is the number of contact-consenting Join submissions after
  lowercasing addresses and removing `+tag` aliases. `registeredMembers` remains the separate
  Firebase Auth account total in the aggregate schema.
- One member can have zero, one, or many vehicles; do not model the member account as a
  single-car profile.
- Store SoH measurements as append-only `batteryReadings` records tied to a vehicle. The
  embedded vehicle battery value is the latest compatibility value, not the historical
  source of truth.
- Store editable service and fault history in `serviceEvents`, tied to both the authenticated
  member UID and vehicle ID. Preserve creation timestamps and review metadata on edits.
  Service-provider references retain the Jaguar locator CI code, provider name and postcode
  plus the member-confirmed authorised-JLR flag. The member lookup must search provider name,
  town, postcode, county, and address fragments, while related campaigns use a compact,
  overflow-safe wrapping grid. Also retain parts-delay range, goodwill payment and miles driven
  whilst faulty. Derive days to final fix server-side from the two recorded dates.
- Store named Instagram drafts and publication records in `instagramCampaigns`. Drafts can be
  updated, but published records are immutable; an edited repost receives a new ID and
  `sourceCampaignId`. Reserve before contacting Meta; a published retry returns the existing
  media ID. Cache supported provider insights without making history depend on their availability.
- The Instagram video prompt starts blank. Optional vehicle and UK road details are editable
  in the same field. All requested Veo stages receive the same trimmed text, no hidden creative directions
  or negative prompt, and `personGeneration: allow_adult`. Keep review campaign-specific.
- Store Veo generation state in `instagramGenerationJobs`, keyed by a hash of the browser request
  ID. Keep generation and publication ledgers separate. Validate the selected Veo 3.1 `modelId` (Standard, Fast or Lite) and use the saved model throughout the job. Persist and return `durationSeconds`.
  Default new jobs to 8 and promote directly. Only 15 (including legacy jobs without that
  field) uses a transactionally claimed seven-second extension. Reject other values and
  duration changes on replay. Concurrent status polls must not duplicate either billable provider operation, and
  generation never publishes as a side effect.
- Regenerate private member snapshots after vehicle, SoH, or service-event writes. Regenerate
  public aggregate snapshots after Join, vehicle, SoH, and service-event writes, using only
  records with anonymised-analysis consent and excluding records marked out of public reporting.
  Publish only the aggregate service/fault record count; service-event details remain private.
- Full VINs are never stored. Store only an HMAC-SHA-256 digest using `VIN_PEPPER` plus the
  final six VIN characters for member reference.
- Raw email addresses and names must never appear in public static files or public
  aggregate JSON.

## Security constraints

Preserve `make test-security-local` for signed-out loopback browser checks, Hosting policy verification, Go race testing and synthetic consent and cohort privacy checks. Keep `make test-go-race` and `make test-go-fuzz` in scheduled and manual Security runs. See prompt 08 for the test boundaries.

- Verify every private request server-side with Firebase Admin SDK.
- Do not trust client-side `hidden` attributes or auth UI state.
- Do not log raw VINs, Firebase ID tokens, full request bodies, or personal records.
- Return generic magic-link responses so account existence cannot be enumerated.
- Store secrets in GCP Secret Manager and GitHub environment secrets, never in git.
- Keep Instagram access tokens server-side. Accept only site-relative MP4/MOV paths, construct
  provider-fetchable URLs from the configured HTTPS media origin, and require an explicit
  full-video review plus deterministic typed confirmation before publishing.
- Restrict CORS to production, staging preview hosts, and local development origins.
- Uploaded evidence must be validated server-side before storage.

## Infrastructure and deployment

- Use the shared OpenTofu module in `infra/opentofu/modules/ipace-owners` from the single
  environment root in `infra/opentofu/env`. Staging and production must use the same root
  and differ only by workspace plus tfvars/input values. Use the `staging` workspace with
  `staging.tfvars` and the `production` workspace with `production.tfvars`.
- The environment root should allow `project_id` to be omitted when creating a GCP project,
  deriving `${project_id_prefix}-${environment}` by default while still allowing an explicit
  project ID for existing projects or global ID collisions.
- Required resources include Firebase project enablement, Firestore native mode, Cloud
  Web App config, Cloud Storage snapshot, private campaign-media and dedicated member-story-media
  buckets, Vertex AI API enablement, Secret Manager
  secrets, Function runtime service account, and GitHub Workload Identity Federation.
- Pass `MEMBER_STORY_MEDIA_BUCKET` to the Function deployment as a required value. It must name
  the dedicated private story-media bucket, never the campaign-media bucket; fail the deployment
  environment generation if it is missing so story uploads cannot silently target the wrong bucket.
- OpenTofu must configure Firebase Authentication / Identity Platform for passwordless
  email sign-in, with email sign-in enabled, password-required disabled, and authorized
  domains derived from `site_url` plus any explicit extra auth domains.
- Store future professional account-management email designs under
  `infra/opentofu/modules/ipace-owners/templates/auth-email`, but do not PATCH them while the
  product uses Firebase's passwordless email-link message. The Admin v2 account-management
  templates do not represent `EMAIL_SIGNIN`, and Firebase rejects those unrelated template
  fields in this configuration. The `terraform_data` bridge reconciles only supported locale
  and delivery settings plus sender-domain verification.
- Custom authentication sender domains require Firebase-issued TXT and CNAME records at
  Fasthosts. Verification is a two-stage `VERIFY` then `APPLY` operation and must be safely
  rerunnable with `make infra-email-domain ENV=<environment>`. Do not create a second SPF
  record; merge the Firebase include into the domain's existing SPF policy.
- Use `auth.stage.ipace-owners.org` for staging and `auth.ipace-owners.org` for production.
  Fasthosts remains the registrar, authoritative DNS host, and human-mail provider for launch.
  Sender-domain verification needs only TXT/CNAME additions at Fasthosts; it does not require
  nameserver, apex MX, mailbox, or Google Workspace changes. Treat any later Cloud DNS or mail
  migration as a separate project that first inventories every hosting and mail record.
- Firebase's built-in passwordless `EMAIL_SIGNIN` message body is not represented by the
  configurable Admin v2 account-management templates. Do not claim that its copy is managed
  by these HTML files. Fully branded magic-link copy requires generating the action link
  server-side and sending it through an explicitly selected transactional email or SMTP
  provider, with secrets managed outside git.
- The OpenTofu module should also bootstrap the GitHub Actions `staging` and `production`
  environments, including the variables and secrets consumed by the deploy workflows.
  Firebase web API keys, app IDs, auth domains and storage bucket values should be derived
  from resources created by OpenTofu, not pasted manually. Keep real secret values out of
  git; provide the remaining secret `VIN_PEPPER` through uncommitted tfvars or `TF_VAR_*`.
- Configure asynchronous Veo generation with non-secret `VEO_MODEL_ID` (default
  `veo-3.1-generate-001`), `VEO_LOCATION` (default `us-central1`), and
  `CAMPAIGN_MEDIA_BUCKET`. Veo 3.1 processing is US-based even though the Function and private
  media bucket remain in `europe-west2`; expose that boundary to administrators and do not claim
  UK-resident generation. Explicitly provision the managed Vertex AI service identity before
  granting its service-agent role and bucket-scoped object access, rather than relying on lazy
  first-request provisioning. Grant the Function runtime `roles/aiplatform.user` and its required
  bucket-scoped object access. Expire only `work/` media after the configured interval; retain and
  version approved `masters/`.
- The repository Makefile is the shared command surface for local development and CI.
  `make` and `make help` must print documented targets; `make functions` must list the
  Cloud Function entrypoints deployed by `make deploy-functions`. The expected production
  deployment surface is the single `Api` entrypoint.
- Infrastructure operations must use explicit `ENV=staging` or `ENV=production` Make
  targets. `make infra-plan` and `make deploy-hosting-env` should conditionally refresh
  gcloud user/ADC authentication, set an accessible ADC quota project, initialise the
  shared OpenTofu root, and select or create the workspace matching `ENV` before planning
  or applying the matching tfvars file. Never default an infrastructure apply to production.
- Define Firebase Hosting custom domains per environment without provider-side DNS waiting,
  because toggling that field forces replacement. Output both Hosting traffic/ownership and
  certificate ACME records. After those records are entered at Fasthosts, refresh and expose
  ownership, host and certificate state through `make infra-plan` and
  `make infra-dns-records`. Do not attempt unsupported Fasthosts API automation or modify
  unrelated email DNS records. Protect custom-domain resources from accidental deletion.
- GitHub Actions must delegate common operations through Make targets. Before deploying,
  run `make test-node`, `make test-go`, and `make build`; local verification can use
  `make test` and `make build`. `make test` includes visual checks; `make test-visual` builds and serves the site automatically unless a caller supplies `VISUAL_BASE_URL`.
- GitHub Actions should use the current Node.js Active LTS from `.nvmrc`, Go 1.27.5 / `go127` for
  Cloud Run functions, and current runtime-compatible action majors. Deploy Cloud Function runtime
  environment variables from an env vars file rather than comma-separated `--set-env-vars`,
  because values such as `ALLOWED_ORIGINS` contain commas.
- The October "what next?" survey fixture is enabled through `SEED_NEXT_STEPS_SURVEY=true`.
  Staging seeds it as `published`; production seeds it as a `draft`, through
  `NEXT_STEPS_SURVEY_STATUS`, so an administrator explicitly publishes it. The authenticated
  member/admin survey APIs create the record once, preserving later admin edits and responses.
- Pin third-party Actions to immutable commit SHAs and serialize both staging and production
  deployment jobs without cancellation. Deployment smoke tests must require the current
  public-statistics schema so outdated snapshots regenerate under the Function runtime
  identity, without giving the GitHub deployer direct member-data access.
- Keep runtime, provider, dependency and action versions current. Use the latest production
  Active LTS for Node, latest GCP-supported Go runtime, current stable OpenTofu, latest
  compatible provider major, and latest compatible stable package releases. Commit lockfiles,
  run weekly Dependabot checks for npm, Go modules, Actions and OpenTofu, and require migration
  guide review plus full tests/build/provider validation for major updates.
- All PRs have a read-only validation job. Only PRs authored by `dgem` (GitHub user ID `630761`) whose
  head branch belongs to `kanzi/ipace-owners` may automatically request OIDC, staging secrets, or
  a staging deployment. All other PRs stop after validation, and external workflows require
  maintainer approval before that validation runs.
- Trusted-author same-repository PRs deploy to staging preview channels and run smoke tests directly
  in the staging workflow against the published URL. Do not rely on GitHub `deployment_status` events
  for smoke testing, because Firebase Hosting preview deployments do not consistently
  provide a usable site URL through those events.
  Production deploys should also run smoke tests directly after hosting deployment.
  Discover the generated preview URL, append its hostname to Firebase Auth's authorized
  domains, and run smoke tests against that URL. Deploy the Go `Api` Function only when
  backend-related files or Function environment generation change; otherwise reuse the
  existing staging `Api` revision. If `Api` is redeployed, refresh the preview channel so
  rewrites point at the current Function revision. Serialize staging deployments because
  preview channels share the staging Functions and Auth configuration. Do not depend on a
  staging custom domain for PR flows. Grant the GitHub deployer only `firebaseauth.configs.get` and
  `firebaseauth.configs.update` through a project custom role rather than an Identity Toolkit
  administrator role.
- Do not pass a Firebase Hosting preview/default `web.app` hostname as Identity Toolkit's
  `linkDomain`; omit that field for previews so Firebase uses its default action handler,
  while keeping the PR URL as `continueUrl`. Production uses its verified custom domain.
- Manage the Firebase project's public-facing display name through OpenTofu because
  Firebase's default Auth emails insert that value as `%APP_NAME%`. Production uses
  `I-PACE Owners`; staging uses `I-PACE Owners Staging`.
- Custom branded passwordless emails use Resend only when the API key and sender are
  configured in the Function environment. The Resend API key must be a GitHub environment
  secret; OpenTofu must not create or update it; manage the value directly in GitHub Actions. Non-secret
  sender/reply-to/asset-base values may be managed as GitHub environment variables by
  OpenTofu. OpenTofu may also manage the Resend sending-domain resource and output DNS
  verification records; DNS remains manual while Fasthosts is authoritative.
- Use Resend's official Go SDK (`github.com/resend/resend-go/v4`) for every application and
  re-engagement CLI send and for paginated sent-email status reconciliation. Preserve the
  existing per-recipient Firestore delivery ledger, explicit idempotency keys, and bounded
  batches; do not assume the SDK retries provider failures or replace the ledger with batch
  acceptance alone.
- Custom magic-link, Join re-engagement and member-referral messages share one responsive
  inline-styled HTML shell with the established text masthead, hero image and pill-shaped action
  buttons. Do not insert the site logo image into transactional or campaign email templates.
  Campaign prose is maintained as embedded `email-templates/*.md` Go templates and rendered
  into both escaped HTML and plain text. A standalone Markdown link suffixed with `{.button}` is an
  email-safe, pill-shaped primary action, while the plain-text version remains a normal labelled URL;
  mandatory consent/unsubscribe footers remain structural composition data rather than editable
  campaign Markdown.
- Admin campaign preview responses return that exact generated HTML with placeholder-only private
  links. The browser renders it in a sandboxed `srcdoc` iframe and keeps the plain-text alternative
  available in a disclosure, without exposing recipient data.
- The admin campaign workspace also supports reusable custom member campaigns. Store each
  immutable run as an `emailCampaigns` parent document with its name, subject, Markdown,
  source campaign ID, status, eligible/sent/failed/remaining totals, batch count and timestamps;
  keep hashed per-address delivery documents in its `deliveries` subcollection. History must
  recover older delivery-only campaign paths, return no addresses, and clone rather than mutate a
  campaign that has started sending. Present history before a single campaign-tools panel and
  provide a direct create-new shortcut. Use a compact page-header navigator and accessible tabs
  for registration reminders, member referrals and freeform campaigns; keyboard arrow/Home/End
  navigation and history actions must select the relevant panel. Keep safety guidance next to the
  preview/send confirmation it explains rather than using a visually dominant page-level warning.
  Drafts may be reopened, and partial custom runs may continue only after re-previewing the exact
  unchanged saved content; editing a run with deliveries must create a new sourced run.
- Custom campaigns target the canonical-email intersection of contact-consenting Join records and
  verified Firebase accounts. Fixed survey invitations instead use every contact-consenting Join
  registration, including members who have not completed magic-link sign-in; no email campaign may
  include a member without recorded contact consent. Available literal `{{name}}` substitutions are
  `membersJoined`, `membersVerified`, `memberFirstName`, `memberLastName`, `memberTittle`
  (plus corrected alias `memberTitle`), `memberJoined`, `memberVerified`, `memberVehicles`,
  `vehiclesRegisteredCount`, `vehiclesSoHReadingsCount`, and `serviceFaultRecordsCount`. Reject other
  template actions.
  `memberVehicles` is JSON containing only the member's non-VIN vehicle fields and per-vehicle
  SoH reading count. Persist the first observed verified timestamp on the private member record;
  legacy values backfilled from Firebase Auth metadata are marked inferred.
- Merges to `main` deploy production.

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
reply, close and reopen. Keep Firestore `supportTickets` (memberThread, replyEmail, area, traceId, authTrace, status,
version, updated, messages) private and include them in restricted recovery backups.
`supportLimits` holds transient minute counters. Never publish these collections in snapshots.

Provision telemetry.googleapis.com and cloudtrace.googleapis.com plus roles/telemetry.tracesWriter and roles/serviceusage.serviceUsageConsumer
on the runtime account before rollout. The Go Api uses OTLP, W3C context with Cloud Run fallback,
X-Trace-Id, structured error logs and traceId on JSON errors. Keep secrets out of spans.
To verify, run `make dev` and `VISUAL_FOCUS=support make test-visual`, then check an authorised
staging failure in Cloud Logging using its reference. Sampling can omit spans.

## Prompt maintenance

Keep these related prompts aligned when the architecture changes:

- `05-identity-member-admin-gating.md`
- `06-forms-and-evidence-collection.md`
- `08-backend-security-and-storage.md`
- `10-functions-shared-utilities.md`
- `11-functions-identity-and-join.md`
- `12-functions-vehicle-basics.md`
- `13-functions-member-admin-data.md`
- `14-functions-future-evidence-and-stats.md`
- `15-firestore-static-json-data-model.md`
- `17-operations-ci-and-troubleshooting.md`
- `20-instagram-campaign-publishing.md`
- `21-member-stories-and-impact.md`
- `22-support-and-tracing.md` covers in-site support and API traces.
- `23-clean-room-reconstruction-contract.md`

## Private admin service export

`GET /api/admin/service-export` is routed through `Api`, guarded by server-side
Firebase admin authorization, and used by `admin-service-export.js` on the Admin dashboard.
Scan `serviceEvents`, then batch-get only their related `vehicles` and `members` documents,
using identity fields only for text redaction. Return a private/no-store CSV of non-deleted service records
across all members. Include structured fields and redacted provider name/title/description;
omit identity columns, provider postcodes and raw timestamps. See prompt 16 for the precise
redaction and analysis contract. No extra infrastructure or stored export objects are needed.
- Run Playwright public responsive checks on every pull request with Chromium, Firefox, WebKit,
  Android Chrome and iPhone Safari profiles. A separate staging-only, opt-in Playwright journey
  runs after preview deployment: it requests a passwordless link for a dedicated registered test
  member, retrieves it through Resend Receiving, and verifies the protected account page. Pass the
  preview URL as `E2E_BASE_URL`; gate it on `PLAYWRIGHT_AUTH_E2E_ENABLED`, serialize it with the
  shared Firebase staging lock, validate the email action URL against that preview origin,
  `/auth/action`, single Firebase sign-in parameters and its account continuation before navigation,
  then verify the final URL remains on that preview origin. Never retain or print authentication
  links, inbox addresses, screenshots, traces or video.

## InControl summary boundary

The separate `incontrol-journeys` rule in `MEMBER_FEATURE_ACCESS` defaults at deployment
to `all` for signed-in members only. Honour explicit overrides. Guests have no calculator
access even when Stories are public. Keep vehicle ownership checks and admin-only reports.
The early-access email still requires a tester role, opt-in and consent.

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

Offer **Analyse** immediately after import. Keep file details collapsed and saving optional after preview.
Use the first distance unit available (otherwise miles), weighted trip consumption and speed where available.
Use editable fallbacks of 40 kWh/100 miles and 30 mph when needed. Estimate current range from
84.7 kWh usable capacity, SoH and consumption. Leave the cap date unknown. Show assumptions with
results and offer **Adjust assumptions** and **Analyse again** without reimporting or overwriting edits.

Open the selected vehicle’s calculator by default once access is confirmed. Use an H2 with
the question on a separate line. Keep it collapsible and preserve a manual collapse on
access refresh. Only the `#journey-impact-calculator` shortcut should move focus and scroll to the calculator.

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

App CSVs and portal JSON are local inputs only. Keep speed bands and recovered energy totals local. Exclude personal scenario settings, prices and custom reserve from the API.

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

## Mail routing and production delivery
Use Resend Broadcasts for new production Mass Mailings. Pin the delivery channel in emailCampaigns. Store the segment, import ID, digest, status and broadcast ID there. Reserve the send with a Firestore update-time precondition. Never replay an uncertain submission or fall back to transactional delivery.

With RESEND_BROADCASTS=preview, staging previews the broadcast layout and permits only TEST to the verified signed-in administrator. Never import contacts or send to a list on staging. With zero eligible recipients use the same test-only controls in production. Keep layout-only previews without send controls when audience data is unavailable.

## Resend unsubscribes

Subscribe the production endpoint to `contact.updated` as well as email events. Verify a signed unsubscribe with a test contact and check the member preference before enabling mailings. Replay missed opt-outs. Contact events have no sender domain. Ignore them outside production, ignore opt-ins and never infer consent. Apply withdrawals atomically to communicationsConsents by email fingerprint and to matching joinSubmissions. Ignore updates older than the recorded choice. Honour current withdrawals when serving cached member preferences, preparing marketing audiences and sending reminders. Keep account access and other consents independent. Retain the segment check before a broadcast.

## Email delivery reports

Verify signed Resend requests at `POST /api/resend/events` against the raw body and the environment’s sending domain. Keep independent event timestamps per email ID in `mailDeliveryEvents`. Set a 30-day Firestore TTL from the latest new event. Retain the address only for delivery issues. Never store message content, sign-in links, tracking URLs or raw server responses. Permanent bounces and complaints set `communicationsConsents.deliveryBlocked` by email fingerprint independently of consent. Exclude blocked addresses from marketing and reminders. Sign-in stays available. Use admin-only `POST /api/admin/mail-report` from Mass mailings to show recent broadcast milestones and searchable issues including sign-in failures. Reporting starts when webhooks are enabled.

OpenTofu manages the GitHub environment flags when manage_github_actions is enabled. Keep resend_webhook_enabled, support_inbox_ready and privacy_inbox_ready false until tested. The latter two control production publication independently. The local bootstrap reads RESEND_WEBHOOK_SECRET_STAGING or RESEND_WEBHOOK_SECRET_PRODUCTION only for the matching project. Supply these through a private process environment, never tfvars. Provision the version first, then enable the flag. Without managed GitHub environments set RESEND_WEBHOOK_ENABLED_STAGING or RESEND_WEBHOOK_ENABLED_PRODUCTION directly.

## Concurrent staging previews

Keep the staging deploy job serialised. For both Hosting passes use a staging-only copy of the Hosting config with `run.pinTag` on the Gen 2 function’s backing Cloud Run service `api`. Using `function.pinTag` would require a Firebase Functions codebase, but gcloud deploys this Go service. Refresh after deploying functions so a later PR cannot silently replace the API behind a pinned preview. Older unpinned channels need a redeploy for isolation. The shared database, Auth and storage still belong to staging.

Disable implicit Firebase CLI domain sync on preview deployment. The authorisation script reads every page of Hosting channels, checks the current URL against an unexpired project PR channel, retains other already-authorised live previews and removes stale PR hosts. Keep permanent domains. Feed this same preview set to story upload CORS. If a sign-in request returns 200 without mail, check the staging handoff logs for UNAUTHORIZED_DOMAIN. Never log the email link. Verify concurrent previews after deployment with a previously active hostname and a new one.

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

The source-controlled `impact-early-access-boxing-day` marketing campaign uses the
existing preview, exact-count confirmation and deduplicated delivery ledger, but
rechecks the intersection of current tester opt-in, verified enabled account with
journey-feature access, and communications consent at every preview/send batch.
Its content is locked so changing text cannot silently broaden the audience.

Keep Home and My Account as direct links with separate accessible disclosure buttons.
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
