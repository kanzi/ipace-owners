# Operations, CI, and Troubleshooting Prompt

Use this prompt when changing GitHub Actions, Firebase Hosting preview deployments,
production deployment, smoke tests, operational documentation, or passwordless email-link
troubleshooting.

## Public DNS migration

Follow the README Cloud DNS migration procedure. Export the complete source zone and mailbox inventory. Check every authoritative server, DNSSEC and rollback before delegation. Keep LiveMail MX during DNS migration. Test forwarding and verify staging API key isolation and inbox permissions before sending real mail into Resend. Back up historical mail and test all aliases before changing apex MX. Do not publish unmonitored addresses.

## Goal

Keep local and CI operations reproducible through `make`, avoid skipped or misleading
checks, and preserve the operational lessons learned while moving the project to
Firebase/GCP.

The `/admin/email-campaigns/` Join re-engagement control uses the CLI's consent and registration
suppression boundary. Preview exposes aggregate counts and the exact HTML delivery in a sandboxed
iframe, with the plain-text alternative available on demand and a safe link placeholder, but no
recipient data. Send controls stay visible but disabled until the preview succeeds. Sending
requires the current campaign ID, exact audience count, and `SEND <count>` confirmation; each request sends at most ten messages
and records a hashed Firestore delivery ledger with Resend idempotency keys. Re-preview between
batches and stop to investigate any provider or ledger error.

All group-wide messages use `/admin/marketing-messages/`. Existing direct production campaigns retain the following batch flow. Prepared source-controlled templates cover the September survey, JLR
meeting update, finding more owners and growing the evidence base. They normally target the
canonical-email-deduplicated member audience: verified historic Firebase Auth accounts (whose
membership flow required contact consent) and modern Join registrations, excluding explicit
withdrawals. Load the template and public evidence totals server-side,
preview without a provider side effect, then require the current `SEND <count>` confirmation.
Each direct message is first claimed in a hashed Firestore delivery ledger, then submitted to
Resend with both a provider idempotency key and a `campaign_id` tag. `attempting` and failed
claims are never replayed automatically: the admin delivery disclosure shows masked recipients
for reconciliation. A missing ledger entry from a pre-ledger aggregate provider failure has no
recipient identity, so it is logged as an operator warning but cannot block the campaign.
Registration reminders remain separate because every recipient
needs a newly minted private sign-in link.

The `survey-reminder-september-2026` and `survey-closing-reminder-september-2026` templates further exclude canonical emails whose Auth
UID has a response to `survey_38447815d17b0e954a4edbca1b9600c9`. Read only response document
IDs, resolve Auth users in batches of at most 100, and fail closed on lookup errors.
Recalculate eligibility at preview and each send batch. Keep source copy read-only in the admin
form so editing cannot silently discard its targeting. Resolve `{{surveyResponses}}` and the
existing membership/vehicle-history variables server-side on every preview and send batch;
retain each stable template campaign ID and existing delivery ledger. Permit the final-week
reminder only on 18–23 September 2026 UTC and its distinct closing-day follow-up only on
22–23 September, while the survey is published and live. Never send from a preview.
Render five racing-laurel counters with ordinary text over a small raster decoration, plus
plain-text counters. Use the 1120×630 baseline RGB JPEG hero under 250 KiB, an absolute HTTPS
URL, width attribute, responsive inline styles and descriptive alt text. Include Facebook,
WhatsApp, X and LinkedIn shares of the public update, with no recipient or sign-in token.

Staging surveys have independently generated IDs; do not assume the production September
survey document exists there or copy private production responses into staging. Only a missing
survey document enables a labelled layout-only preview with the dated 19 September figures
(540 responses, 1,477 owners, 721 cars, 130 SoH readings and 182 service/fault records).
Return `previewOnly: true`, no confirmation and no calculated audience; hide send controls and
reject synthetic submits. The send endpoint must independently reject the missing survey.
Other lookup errors must remain failures. Test the missing-document boundary as well as the
live-count path; mocking only a successful survey state misses this deployment condition.
In the admin preview iframe, resolve site image URLs against the current deployment so new
campaign assets can be reviewed before production release. Delivered email HTML must retain
the absolute production HTTPS URLs. Verify the actual image loads in the staging preview.

Prepared marketing templates use their stable source-controlled template identity for that
campaign ID, rather than their rendered evidence totals. A changed public counter must therefore
not cause another copy of an already-started template to be sent. Each continuation uses the
current eligible audience, so a member who joins, completes historic verification, or opts in after
an earlier batch can still receive the campaign. When legacy browser-generated campaign IDs exist for the
same prepared template, union every matching delivery ledger before sending; a recipient recorded
in any one of them is ineligible for another copy. Give a materially
new prepared message a new template ID; a custom message is identified by its complete copy. The
admin history view must use that same union and deduplicate recipients, so it never misleadingly
shows zero records while the send guard is correctly skipping historic deliveries.

The `Reach 1,000` campaign targets all contact-consenting Join records, whether their Firebase
email sign-in was completed or not, deduped by canonical email. Its embedded Markdown thanks
members for joining and supporting the group, says it launched on 17 July less than two weeks
earlier, reports the live joined total, explains the formal approach to Jaguar about members'
shared concerns and asks Jaguar to engage constructively on options for everyone, links the cited
I-PACE population source, and asks recipients to recruit by sharing. Its subject must lead with
thanks for joining before the 1,000-member CTA. Do not require Auth
registration for this audience. Apply the same preview, exact count confirmation, ten-message
batch, hashed delivery ledger and provider-idempotency controls.

The same page provides custom verified-member campaigns. Preview validates an allowlisted
`{{name}}` substitution language rather than executing arbitrary Go templates, saves a Firestore
draft, calculates the canonical-email-deduped intersection of verified Auth accounts and
contact-consenting Join records, and renders branded HTML in a sandbox plus plain text. Sending
loads the saved immutable content, rechecks the audience and `SEND <count>` confirmation, and
uses the same ten-message hashed/idempotent batches. Parent campaign documents retain aggregate
eligible, sent, failed-attempt, remaining, batch and timestamp history. Write them as complete
struct replacements; never pass a Go struct with Firestore `MergeAll`, which accepts map data
only. Replacing the parent document must leave its hashed delivery subcollection intact so a
post-delivery summary retry cannot resend recipients. “Tweak and rerun” clones
content into a new run; never edit a run after delivery starts. History may infer old specialised
runs from legacy delivery-only subcollections, where only the sent count is recoverable.

The fixed September Survey invitation is a group-wide member poll. It may reach every verified
historic member account and every modern Join registration, including members who have not
completed magic-link sign-in; an explicit withdrawal through account preferences or the email
unsubscribe flow always excludes the member. This is the widest permitted member-email audience.

The prepared `post-meeting-next-steps` campaign is narrower. It reaches only communication-consented
members whose Firebase account is verified, meaning they have completed at least one passwordless
sign-in. Keep its source-controlled subject, body and email-safe country-road hero locked in the
editor so a copy edit cannot silently clear the template ID and widen the audience. Recheck
verification and opt-outs before every preview and batch. The email summarises the private follow-up,
explains that the group does not plan to publish the correspondence in full in case doing so affects
its interests or compromises work being done for members, asks them to understand that caution,
promises an update as soon as JLR responds, links to the 28 September update, gives the Friday
2 October 2026 response deadline its own prominent heading, and asks members to help reach 3,000
while improving the evidence base.

The October 2026 `what-next-october-2026` campaign also targets only communication-consented,
verified members. It links the redacted-letter update and the authenticated member survey, makes
clear that a survey response is not legal consent, and uses the parked right-hand-drive I-PACE-style
driver-seat hero at `/images/where-next-october-2026-email.png`. The centre display asks “Where
next?” so the visual supports members setting the group's direction without suggesting interaction
while driving.

Refreshing history must reconcile stored Resend IDs with the paginated sent-email API, cache
provider checks for five minutes, and aggregate delivered, awaiting-delivery, opened, clicked,
delayed, bounced, suppressed, complained, provider-failed and combined-undeliverable outcomes
into history and the Admin home. Ignore provider recipient fields: persist only normalised status
and update time on hashed delivery documents and never return addresses to the browser.
Registration reminders remain rerunnable only through their specialised tool because they require
an unverified-member audience and a fresh private sign-in link; do not clone them into the
verified-member custom editor. Other historical runs with saved subject and Markdown, including
JLR Contact, use “Tweak and rerun” to create a linked Freeform run. An unsent editable draft uses
“Edit draft” instead. Keep only headline history metrics visible and retain the full set, including
zero values, in an expandable “more metrics” control.
Allow drafts to reopen and partially sent custom runs to continue after re-previewing the exact
unchanged saved content. If the administrator edits a run that has sent anything, clear its active
campaign ID and create a new run linked through `sourceCampaignId`.

Campaign body copy is source-controlled Markdown (`.md`, including front matter). The specialised registration reminder,
member-referral, and Reach 1,000 campaigns render their deployed Markdown templates from
`functions/firebase-go/email-templates/`; their delivery mechanics remain in Go. Custom-editor
campaigns are also Markdown files with front matter in that directory. Every static campaign
must have a dedicated tab with the same preview, exact-count confirmation, and bounded-send flow;
the server selects its Markdown source and audience, never JavaScript. The JLR Contact campaign
for the 16 August 2026 update is one of those dedicated tabs. Once a static JLR batch has sent,
preserve its saved subject, body and hero for subsequent previews even if its Markdown source is
later edited; show the saved email and a disabled send action when the audience is exhausted,
rather than failing the preview. Freeform remains only for ad-hoc,
editable verified-member campaigns. Its copy must describe the proposed early-September
face-to-face meeting with JLR's UK Director of Client Care at Gaydon, while making the date and
venue subject to final confirmation and distinguishing it from a substantive JLR commitment. Link
to `/updates/jaguar-contact/`, ask owners to help reach 1,000 members, and invite registered
members to add vehicle, SoH, service, fault and repair records before September so the group can
reference suitably anonymised evidence. Its `heroImage` and `heroImageAlt` Markdown front-matter
fields use the same bright, non-branded `/images/jlr-client-care-september-hero.png` holiday image
as the public update, rather than the generic campaign hero. Static template heroes must be
site-owned `/images/` paths; Freeform campaigns retain the generic hero.

## Command Surface

- The Makefile is the shared command surface for local development and CI.
- Keep `make dev-impact` as a loopback-only preview of the actual Account and My Data
  calculator with a synthetic approved member and car. Keep all identity and API
  fixtures outside published assets. Use fixed redirect destinations and a fixed
  file map for these pages and their dependencies. Reject unknown routes. Simulate save and removal in session storage,
  with no Firebase, external requests or real writes. Include a synthetic CSV and
  check account navigation, calculation, save, reload and removal at mobile and
  desktop widths with `node scripts/test-dev-impact.mjs` while the preview runs.
- `make` and `make help` must list documented targets.
- CI workflows should call Make targets rather than duplicating raw npm, Go, Firebase, or
  gcloud command bodies where a Make target exists.
- Local verification for most changes is `make lint`, `make build`, and `make test`.
- Layout/navigation changes also require `make dev` plus `make test-visual`. The staging visual suite
  runs in parallel with source validation, uses deterministic Chrome checks at desktop and mobile viewports, and uploads screenshots
  even on failure. Keep authenticated visual fixtures credential-free and assert geometry and
  visibility rather than relying only on pixel snapshots.
- Keep a Playwright responsive suite separate from deterministic visual fixtures. It must run the
  public homepage and signed-out member sign-in gate in Chromium, Firefox, WebKit, Android Chrome
  and iPhone Safari profiles, check that navigation remains usable and no viewport has horizontal
  overflow, and start the local Eleventy server automatically for local runs. The public workflow
  runs this suite on every pull request and may upload diagnostics only for those public pages.
- Add an opt-in staging-only Playwright passwordless journey after a successful same-repository
  preview deployment. It requests a magic link for one dedicated, registered staging test member,
  polls Resend's Receiving API, opens the short-lived link and proves protected account data is
  available. Gate it on the staging environment variable `PLAYWRIGHT_AUTH_E2E_ENABLED` and use
  `E2E_RESEND_INBOX_STAGING` plus a dedicated `E2E_RESEND_API_KEY_STAGING` as secrets. Never use a
  real member account, log the inbox or action link, or retain an auth test trace, screenshot,
  video or artifact. Serialize it with the shared Firebase staging concurrency group. Validate the
  action URL against the deployed preview origin, `/auth/action`, single Firebase sign-in parameters
  and its account continuation before navigation; permit only an optional, correctly formatted `authTrace` on that continuation, then verify that the final account URL remains on
  the deployed preview origin. Keep the test disabled when its explicit staging configuration is
  absent.
- Run a separate `Security` workflow on pull requests, pushes to `main`, a weekly Monday
  schedule, and manual dispatch. It must use job-scoped permissions and run CodeQL
  `security-extended` analysis for GitHub Actions, JavaScript/TypeScript, and Go; dependency
  review that rejects newly introduced moderate-or-higher vulnerabilities; a Node audit that
  fails on new high-or-critical advisories; and pinned `govulncheck` analysis for reachable Go issues.
- If a newly disclosed npm advisory affects transitive packages while the maintained direct
  tool is already current, prefer narrow pinned `overrides` for patched transitive releases
  over downgrading the direct tool. Regenerate `package-lock.json`, require a zero-result
  full npm audit where a compatible fix exists, and exercise the affected build or deployment CLI before pushing.
- The December 2026 refresh cleared the advisory baseline, including picomatch. Keep
  scoped overrides for glob in archiver-utils and exegesis, KaTeX in micromark-extension-math
  and image-size in pptxgenjs while those consumers require vulnerable versions.
  Pin domutils 4.1.0 under htmlparser2 7.2.0 for Eleventy’s PostHTML dependency.
  Remove this override once upstream resolves both December domutils advisories. Verify
  with `npm ci`, `npm ls --all`, the Firebase Hosting CLI preload and a full npm audit.
  If npm retains invalid nested versions, regenerate the lock in an empty directory
  containing just package.json and repeat the checks. Review any temporary exception
  by advisory URL and severity in `security/npm-audit-baseline.json` and remove it when
  fixed. Keep the warning and high/critical failure rules in `scripts/audit-node.mjs`.
- Use Firebase CLI 16 (Java 25+ for emulators), Go 1.27.5 with govulncheck v1.11.0,
  OpenTofu 1.13 and matching Google and Google Beta 8.x providers. Validate the locked
  providers with backend access disabled before reviewing any environment plan.
- Run `make audit` locally before every change is pushed and whenever new dependency
  advisories are reported. The Go portion explicitly uses the production Go patch level from
  `GOAUDIT_TOOLCHAIN`, so its reachable-vulnerability result matches CI even if the local Go
  installation is newer. Keep that value aligned with the `go` directive in
  `functions/firebase-go/go.mod` and update both promptly for standard-library security fixes.
- After a Firebase Hosting PR preview passes its smoke test, run a blocking passive OWASP ZAP
  baseline scan against that preview. Use an immutable action revision and versioned ZAP
  container, disable issue creation, retain the report as an Actions artifact, and keep only
  reviewed platform/CDN findings in the committed `.zap/rules.tsv` baseline so new alert
  categories still fail the check. Run it in parallel with the separate opt-in live-auth journey once deployment completes; both checks remain blocking. Each exclusion must name the platform constraint or deliberate
  public-data design it covers; do not exclude informational application-identification alerts.
  Do not run active attacks against production or authenticated member data.
- Shared passwordless login forms must declare `method="POST"` and
  `action="/api/send-magic-link"` even though JavaScript normally handles submission, so a
  script failure cannot fall back to a GET request that places a member email in the page URL.
- Preview administrators may be provisioned directly in Firebase Authentication without a
  copied Join submission. `SendMagicLink` therefore accepts either registration source while
  keeping its public response generic. When troubleshooting a generic success with no email,
  inspect the structured `registrationSource`, Join/Auth lookup warnings and provider handoff
  events; never expose those distinctions in the browser response.
- Dependabot must check npm, Go modules, GitHub Actions, and OpenTofu weekly. Group compatible
  minor and patch updates by ecosystem to reduce PR noise; review major upgrades separately.
- Before declaring a PR ready, inspect every current human and automated review thread against
  the latest commit. Implement valid findings, and record any stale or intentionally declined
  finding with its evidence; do not assume a Copilot, CI, or human comment is correct without
  verification.
- `make lint` is the aggregate source-quality gate. It checks JavaScript, CSS, Markdown,
  JSON/YAML, Nunjucks templates, Bash syntax, Go formatting and vetting, OpenTofu/HCL
  formatting, and SVG/XML syntax; keep focused `lint-*` targets available for iteration.
- Both staging pull-request and production deployment workflows must install OpenTofu and
  run `make lint` after dependency installation and before tests or deployment.
- Pin third-party Actions to immutable commit SHAs while retaining the release tag in a
  comment for Dependabot and human readability.
- Keep pull-request validation separate from privileged staging deployment. Every PR may run
  the read-only lint, test, and build job after any GitHub-required external-contributor
  approval, but automatically deploy a preview only when the PR author is `dgem`
  (GitHub user ID `630761`) and the head repository is this repository. Other PRs stop after validation. A fork
  must never receive OIDC, write-capable pull-request permissions, or staging secrets.
- Configure GitHub Actions to require workflow approval for every external contributor, not
  only first-time contributors. Keep automatic staging authorization in the workflow's
  trusted-author and same-repository job condition; do not rely only on environment state.
- Keep lint targets self-contained in the declared project toolchains. In particular, SVG/XML
  validation should use the pinned Node dependency rather than assuming runners provide
  `xmllint` or another OS package.
- Deployment smoke tests require `SMOKE_BASE_URL` and run through `make smoke`.
- `make deploy-functions` should deploy the single Go `Api` Function entrypoint. Avoid
  deploying one Cloud Function per API route because each Gen2 Function deployment triggers
  a separate build and makes PR deployments slow. Keep the Function timeout at 180 seconds so
  the explicitly confirmed Instagram publish route can wait for bounded Meta container
  processing without relying on the platform default timeout.

## Publishing owners’ stories

Set `owners-stories` to `public` in both environment tfvars and the GitHub environment
variables `MEMBER_FEATURE_ACCESS_STAGING` and `MEMBER_FEATURE_ACCESS_PRODUCTION`.
Preserve unrelated keys. The legacy `FEATURE_ACCESS_*` names do not configure this workflow.
Before enabling anonymous access, check existing published, website-consented attachments.
Copy legacy private objects to the owner-free keys in prompt 21 with generation preconditions,
verify size and CRC32C, then update only media references and filename-based captions with
Firestore update-time preconditions. Retain originals for rollback. Verify the anonymous menu,
catalogue, individual stories and signed links, and check that unauthenticated writes fail.

## Repository transfers

After the move to [kanzi/ipace-owners](https://github.com/kanzi/ipace-owners), keep the same numeric PR author check on preview
and merged-channel cleanup. Comparing a user login with an organisation owner skips both
jobs. Keep fork exclusion and never authorise every organisation member by default.
Keep the Go module declaration and internal imports aligned with the repository path.
Run `go mod tidy -diff` and `go test ./...` from `functions/firebase-go/` after a transfer.
Update both local tfvars and examples to `github_owner = "kanzi"`. Check staging and
production independently. Review the Workload Identity provider repository condition
and the deployer service account principalSet together. Replace the old repository
path in both, retain existing roles and verify that the previous path no longer works.
Check the GitHub environment secrets and variables survived the transfer. A skipped
deploy needs a new qualifying workflow event after the workflow change.

## PR Preview Deployment

- Trusted-author same-repository pull requests deploy automatically to Firebase Hosting
  preview channels in the staging GCP/Firebase project. All other PRs stop after validation.
- Do not use `stage.ipace-owners.org` for PR testing. Use the generated Firebase Hosting
  preview URL, for example `https://ipace-owners-staging--pr-20-abcdef12.web.app`.
- Deploy sequence matters:
  1. Build the site with staging Firebase web config.
  2. Deploy the Firebase Hosting preview channel and extract its generated URL.
  3. Add that preview hostname to Firebase Auth authorized domains, retaining previously authorised, unexpired PR channels and permanent domains. Use the same verified preview origins for staging story upload CORS. The Identity Platform OpenTofu resource
     must ignore subsequent `authorized_domains` drift: an infrastructure apply after this step
     must never remove the active preview hostname and break magic-link continuations.
  4. Detect whether backend-related files changed.
  5. Deploy the Go `Api` Function only when backend code, Firebase rewrites, Function env
     generation, Make deploy logic, or deployment workflow files changed.
  6. If `Api` was deployed, refresh the Firebase Hosting preview channel so rewrites point
     at the current Function revision.
  7. Run `make smoke` with `SMOKE_BASE_URL` set to the generated preview URL. The public-stats
     request must require the current schema and headline aggregate, causing an outdated
     stored snapshot to regenerate under the Function runtime identity.
  8. When `PLAYWRIGHT_AUTH_E2E_ENABLED` is explicitly enabled, run the secret-backed member
     magic-link Playwright journey against that exact generated URL after deployment. If
     `PLAYWRIGHT_STORY_E2E_ENABLED` is also enabled, run the distinct member-story upload/save job
     after the auth job, so failures identify the journey that failed. Do not run either in
     read-only validation or for forks.
- Keep Firebase CLI deployment JSON available for URL extraction and PR diagnostics. If a
  preview deployment fails, CI must print both Firebase CLI stderr and any JSON error payload;
  do not hide the actionable error behind shell redirection.
- Retry Firebase Hosting preview deployment a small, bounded number of times because the
  Firebase CLI performs its own STS exchange and can receive transient connection closures
  even after the workflow's GCP credential check succeeds. Preserve diagnostics from the
  final attempt and still fail deterministically after the retry limit.
- Serialize staging deployments because PR previews share the staging Auth configuration
  and staging Functions.
- When a trusted-author pull request is merged, trigger a closed-PR cleanup job that uses the
  same staging deployment credentials and serialized concurrency group to delete exactly its
  `pr-<number>` Firebase Hosting preview channel. Do not delete previews for closed-but-unmerged
  pull requests or external contributors.
- Before pushing additional commits to an existing PR branch, cancel any in-progress staging
  deployment for that same branch so obsolete code does not continue through the deployment
  sequence. Keep this cancellation branch-scoped: do not cancel another PR's deployment, and
  do not enable global `cancel-in-progress` while staging infrastructure is shared.
- Authenticate deployments with GitHub OIDC Workload Identity Federation and short-lived
  service-account impersonation. Explicitly generate/export ADC credentials and verify an
  access-token exchange before invoking Firebase CLI; do not introduce long-lived Firebase
  CI tokens or service-account keys.
- Build, test and deploy with the project's current Node Active LTS from `.nvmrc`; do not
  silently downgrade deployment steps to an older Node line. The Firebase CLI transport
  workaround below is scoped to its legacy HTTP client and allows deployment to remain on
  Node 26. Make every local npm/Node-backed Make target depend on a shared runtime check that
  compares the active Node major with `.nvmrc` and tells the operator to run `nvm use` when
  they differ. GitHub Actions must continue to configure Node from the same `.nvmrc` file.
- Reuse the short-lived access token minted by `google-github-actions/auth` through the
  repository Firebase CLI preload helper. This skips Firebase CLI's duplicate STS exchange,
  which currently fails reliably with `Premature close`; the token remains ephemeral and no
  service-account key or legacy Firebase CI token is stored.
- The same preload helper disables response compression in Firebase CLI's legacy `node-fetch`
  transport. GitHub runners have returned prematurely closed compressed responses from STS,
  Cloud Resource Manager and Firebase APIs; requesting identity-encoded responses avoids that
  transport bug without affecting the website's own HTTP behaviour.
- Staging `Api` should accept project-owned Firebase PR preview origins by validated host
  pattern, derive email-link `continueUrl` from that request origin, and omit
  `FIREBASE_EMAIL_LINK_DOMAIN` for previews. This avoids redeploying Functions solely to
  bake a PR-specific preview URL into environment variables.

## Production Deployment

- Merges to `main` deploy production.
- Serialize production deployment jobs without cancellation. Closely timed merges must wait
  for the active deploy rather than racing Cloud Functions operations and failing with
  `409 unable to queue the operation`.
- Production Functions should use the verified custom domain for:
  - `ALLOWED_ORIGINS`;
  - `FIREBASE_EMAIL_CONTINUE_URL`;
  - `FIREBASE_EMAIL_LINK_DOMAIN`.
- Production may skip `Api` deployment when backend-related files did not change. Manual
  workflow dispatch should deploy `Api` so operators can force a backend rollout.
- Backend change detection must match files beneath `functions/firebase-go/`, not only the
  directory name, so Go changes deploy the Function and refresh preview Hosting rewrites.
- Function deployments set `SEED_NEXT_STEPS_SURVEY=true` for the October next-steps survey.
  The record is created on first authenticated survey access only if absent; staging sets
  `NEXT_STEPS_SURVEY_STATUS=published` while production sets it to `draft` so an administrator
  controls publication. Do not delete or replace staging test responses during routine preview
  deploys.
- Require the production smoke test to receive the current public-statistics schema and
  headline aggregate. `PublicStats` regenerates an outdated stored snapshot under the
  Function runtime identity; do not grant the GitHub deployer direct member-data access.
- Run `make smoke` directly in the production workflow after Hosting deploy with
  `SMOKE_BASE_URL=https://ipace-owners.org`.

## Production Monitoring and Recovery

- Manage the production operations dashboard, external uptime checks, notification channel,
  and alert policies in OpenTofu; do not create one-off console-only checks or alerts. Monitoring
  is opt-in per environment so staging remains quiet by default.
- The production baseline independently checks `https://ipace-owners.org/` and
  `https://ipace-owners.org/api/public-stats` from Europe every five minutes. The latter catches
  Hosting rewrite and public `Api` failures which a static homepage check cannot see. A policy
  opens after ten minutes of continued failure and auto-closes after thirty minutes without a
  signal; this deliberately avoids waking operators for a single transient probe failure.
- Set `monitoring_alert_email` to a real operational mailbox before applying production so the
  managed notification channel can deliver incidents. Leaving it empty keeps the dashboard and
  incidents but sends no email. Do not configure an individual member address without their
  agreement.
- Investigate an availability alert in this order: the dashboard’s check result, the serialized
  production deployment run and smoke result, then Cloud Logging for the `Api` Cloud Run/Function
  revision. Firebase Hosting serves the prior release until a new release is complete; an
  unsuccessful smoke test does not automatically roll back a completed release. Roll back the
  Hosting release in Firebase Hosting release history after confirming the previous release is
  healthy, then use the dashboard and smoke test to confirm recovery.
- The dashboard’s request-rate chart is scoped to the Gen 2 `Api` service in the configured
  region. It is operational context, not a privacy analytics product: do not enable Firebase
  Hosting request logging merely to populate it, as that has separate privacy and cost review.

## Human-controlled Facebook outreach

- Provide an admin-only `/admin/outreach/` workspace for generating user-initiated Facebook
  search links from editable phrases and group URLs, plus issue-specific editable reply drafts.
- The browser helper must never fetch or scrape Facebook, operate a logged-in Facebook session,
  open searches automatically, send direct messages, submit posts or retain Facebook content.
- Accept only HTTPS `facebook.com/groups/<id-or-slug>` URLs, discard extra paths and parameters,
  deduplicate inputs, URL-encode every query, and mark explicit outbound links `noopener` and
  `noreferrer`.
- Keep every response human-reviewed and manually posted. Replies should offer useful evidence-
  gathering steps, disclose the volunteer connection when inviting participation, avoid diagnosis
  or official-advice claims, follow group rules, and stop on objection.

## Veo generation operations

- Keep the Function and private campaign-media bucket in `europe-west2`, but configure Veo 3.1
  with the explicit `us-central1` endpoint. Reject the `global` routing alias so administrators
  are not given a false impression of UK-resident generation.
- Provision `aiplatform.googleapis.com` and its managed service identity through OpenTofu before
  granting the intended service-agent role and bucket-scoped object access. Do not wait for the
  first billable generation request to trigger service-agent creation.
- A `Veo generation started` application log proves that Vertex accepted an asynchronous
  operation, not that media rendering completed. Poll the stored operation to its terminal state.
- If Vertex returns code `9` while service agents are being provisioned, apply the current
  infrastructure, allow IAM propagation to complete, and start a new explicitly confirmed job.
  Failed billable jobs are immutable and must not be silently retried.
- Store and log only an allowlisted failure classification with provider numeric code/status.
  Show administrators an actionable safe message, and do not expose arbitrary provider text to
  the browser.

## Firebase administrator reconciliation

- Treat OpenTofu's administrator email map as authoritative whenever management is enabled. The
  shared module must always add `dan@kanzi.co.uk` to the desired set.
- The Google provider has no Firebase Auth user data source. Use the tested reconciliation bridge
  to page through Identity Platform accounts, resolve email addresses to environment-specific UIDs,
  merge `admin: true` without discarding unrelated claims, and remove only admin access from users
  no longer configured.
- Refuse an empty desired set, duplicate/invalid emails and missing Firebase accounts. Never print
  user email addresses, UIDs or claim contents during a successful reconciliation.
- Reconcile staging and production independently. Users need a newly issued ID token after a claim
  change. Disabling management leaves existing claims untouched, so revoke removed admins first.
- Show desktop and mobile admin navigation only after the signed-in user's ID-token claims contain
  `admin: true` or an `admin` role. Keep server-side `AdminData` verification authoritative.

## Optional JLR journey preview

Require Firebase ownership and both `incontrol-journeys` and the default-off
`jlr-journeys` role rule. Under the calculator add a separate VIN check and JLR
consent link. POST `/api/member/journeys?jlr=start` with vehicleId and VIN,
then `?jlr=preview` with those fields plus code and state. Verify origin, active
vehicle and VIN HMAC both times. Bind five-minute state and PKCE to member and car.
Use a standalone `/member/jlr-callback/` with `jlr-callback.js`, no analytics,
no referrer, immediate query removal and same-origin BroadcastChannel handoff.
Follow README for the external JLR Journeys client, public certificate and conditional
Secret Manager `jlr-config:latest` binding to `JLR_CONFIG` (ClientID, Origin,
PrivateKey). Use PS256 client assertion and DPoP only on the backend. Fetch 30 days
of JLR journeys, at most ten pages of 100, without following redirects.
Allowlist trip timestamps, km, km/h and kWh for private browser preview only.
Discard coordinates and provider IDs. Never persist full VIN, code, tokens or raw
trips. Group by browser local time. Reuse existing deduplication, separate private
save and contribution controls. Explain server processing in privacy copy.
Keep file imports independent and SoH unchanged. Test denied access, mock exchange,
pagination, location exclusion and desktop/mobile consent before live validation.

### JLR personal pilot findings (December 2026)

Use [JLR's UK portal](https://data.jlr.com/) Private route for an owner's test.
For member delegation use Third Party / Developer with the group's registered
company. Business / Corporate concerns vehicles used by the organisation itself.
A personal account allows just one credential across browser and device flows.
Keep its key and identifiers outside the project. The device endpoint required
a PS256 client assertion with the token endpoint audience and the assertion type
on the initial device request as well as the token poll, despite the shorter
[device flow example](https://developer.jlr.com/docs/authentication/device-code).

One verified sole-user I-PACE returned the full 695-entry VIN-filtered catalogue,
including Position despite its exclusion from the credential. Test actual responses
separately. Attributes, status and EV worked, but negative charge and range,
zero usable-energy estimates and ambiguous odometer scaling preclude deriving
SoH or importing mileage without independent validation. Diagnostics and the
guide's HV battery endpoint returned 403. Journeys returned 404 with and without
date filters. Treat these as unavailable, never as evidence of no trips or faults.
The portal's historic file request is independent and can take days. Check for
locations within Journeys even if Position is excluded. Keep the member flag off
until the delegated client has returned usable trips in a separate pilot.

## InControl privacy regression

Keep the file picker, local changeover date and scenario settings outside a native
GET form. Check the preview URL stays unchanged and that the save payload has no
locations, timestamps or file names. Never weaken ZAP rules to hide a query-string
warning. The historical portal journey page may only show account settings. Support
saved archives and app CSV batches without depending on a live portal export.

On 18 December 2026 the signed-in historical journey request returned HTTP 502.
This does not establish permanent removal. Keep the importer independent of the portal.
The separate `incontrol-journeys` rule in `MEMBER_FEATURE_ACCESS` defaults at deployment
to `admin,early-adopter,member-experiences-preview`. The existing tester approval
grants the last role. Volunteering alone grants no access. Refresh the sign-in token
after approval or revocation. Public Stories access has no effect on the calculator.
The environment writer supplies this default for legacy configurations without the key.
Preserve explicit overrides including `off`. Verify ordinary members see no calculator
and get 404 on the journey API. Only enabled admins can load totals.

## Smoke Tests

- Smoke tests must run in the workflows that know the real deployed URL: the Firebase
  staging preview workflow and the production deployment workflow.
- Do not rely on GitHub `deployment_status` events for Firebase Hosting smoke tests.
  Firebase preview deployments do not consistently provide a usable target URL through
  those events, which leads to permanently skipped checks.
- The smoke script should reject unrelated hosts such as `github.com` and only allow local,
  project-owned, Firebase Hosting, or Firebase preview hosts.
- The smoke test should verify:
  - the homepage renders project copy;
  - account and vehicle pages use custom passwordless forms, not hosted password widgets;
  - unauthenticated private mutation APIs reject with 401;
  - `GET /api/public-stats` returns successfully.

## Firebase Auth Email Links

- Firebase web API keys are public project identifiers and are expected in Firebase Auth
  action URLs. They are not server credentials.
- The one-time action code (`oobCode`) in an email link is sensitive and must never be
  logged.
- Preview/default `web.app` domains must not be passed as Identity Toolkit `linkDomain`.
  Omit `linkDomain` for PR previews so Firebase uses its default action handler while
  preserving the PR preview URL as `continueUrl`.
- For PR previews, derive `continueUrl` from the validated `Origin` header. Do not accept
  arbitrary `web.app` origins; require the current Firebase project preview-host pattern.
- Production should use the verified custom Hosting domain as `linkDomain` once DNS and
  Firebase Hosting certificate state are active. DNS cannot issue an HTTP 302 for Firebase
  Auth action links; the action-link host must be a Firebase Hosting/Auth domain accepted
  by Firebase. Keep the sender-domain subdomain separate unless it is also deliberately
  configured as an action-link Hosting domain.
- For application-generated Resend sign-in emails, also brand the generated URL as
  `/auth/action` on the authorized continuation origin. Hosting 302s to its own Firebase
  `/__/auth/action` handler, retaining every query parameter; both slash forms are supported.
  This avoids a new Function request log containing a one-time code. Set no-store,
  no-referrer and noindex headers. Keep PR links on their own preview origin and apply the
  same helper to CLI registration reminders. Smoke-test with dummy codes and manual redirect
  handling; never follow, log or commit a real sign-in code.
- A reported `550 5.7.1 Policy-DT54` bounce coincided with Resend's sender/link-domain mismatch
  warning for a Firebase-hosted sign-in URL. Branding addresses that warning; the SMTP response
  alone does not prove the sole cause. Google-sent fallback emails remain unchanged and may
  still show the Firebase domain. Do not automatically retry bounced recipients or send test
  mail without authorization.
- If `FIREBASE_EMAIL_LINK_DOMAIN` is not present, Functions derive `linkDomain` from an
  HTTPS custom-domain `continueUrl` and suppress it for preview/default Firebase domains,
  localhost, and non-HTTPS URLs.
- Manage the Firebase public-facing project display name with OpenTofu. Firebase's default
  Auth email template inserts that value as `%APP_NAME%`; stale values such as a previous
  product name require an infra apply before new default emails change.
- Resend is the custom email transport for branded passwordless emails. Store the application
  key in the environment's fixed `resend-api-key` Secret Manager secret and mount it into
  Functions as `RESEND_API_KEY`; keep its bytes out of GitHub and OpenTofu state. Manage
  non-secret `RESEND_FROM_<ENV>`, `RESEND_REPLY_TO_<ENV>`, and `RESEND_ASSET_BASE_URL_<ENV>`
  through OpenTofu/GitHub environment variables. The Function
  sends custom Resend email only when both `RESEND_API_KEY` and `RESEND_FROM` are present;
  otherwise it uses Firebase's default sender. If Resend generation or delivery fails, log a
  sanitized warning and fall back to Firebase default delivery so users still get a sign-in
  link.
- Resend emails should include both HTML and plain text. The HTML email uses the public
  launch hero image at `/images/ipace-hero.png` through an absolute HTTPS asset URL. For PR
  previews, use that PR's generated Firebase Hosting preview origin for assets because the
  image is deployed with the preview branch and the magic link is short-lived. For normal
  staging/production sends, prefer `RESEND_ASSET_BASE_URL_<ENV>` pointing at a stable custom
  domain; avoid localhost and generic Firebase default domains for long-lived email assets.
  Staging uses `https://ipace-owners.org` because `stage.ipace-owners.org` is the Resend sender
  domain and does not serve Firebase Hosting assets.
- Keep Join re-engagement as an operator CLI, not an HTTP Function. The CLI must select staging or
  production explicitly, extract Join and Firebase Auth data directly, and run a no-send comparison
  by default. Suppress exact email, plus-address canonical email, and normalised display-name
  matches. Generate a stable environment/date campaign identifier when omitted; require `--send`,
  the exact current eligible count, and a typed interactive confirmation before delivery. Read
  Resend credentials and sender settings from the same `RESEND_*` environment variables as the
  app. Info logs contain counts; debug logs may show the
  candidate names and addresses. Generate links only immediately before sending, use Resend
  idempotency keys and at most four requests per second, persist a `0600` result ledger incrementally
  plus a secret-free resolved-settings manifest, and never overwrite either file. Verify the
  account's daily/monthly Resend quota first: the free transactional daily quota is below a
  150-recipient campaign. Keep open/click tracking disabled for these authentication links.
- OpenTofu can optionally create/read the Resend sending domain with
  `manage_resend_domain = true`, `resend_domain`, `resend_region`, and `RESEND_API_KEY` supplied only in the OpenTofu process environment.
  Because Fasthosts DNS is not managed by OpenTofu, use the `resend_email_domain` output or
  `make infra-resend-dns-records ENV=<environment>` to copy the required Resend SPF/DKIM/MX
  records into Fasthosts manually. Keep Resend open/click tracking disabled for
  passwordless sign-in emails.
- A successful Identity Toolkit response means Firebase accepted the email-link request;
  it does not prove mailbox delivery.
- Delivery troubleshooting should document:
  - checking spam/junk folders;
  - testing another mailbox provider;
  - Firebase Authentication sending quotas and billing plan limits;
  - checking Firebase email template/sender settings;
  - enabling and checking the implemented Firebase Admin SDK plus Resend path when custom
    delivery control is needed.
- Firebase Authentication email is part of the user experience, but Firebase's built-in
  passwordless `EMAIL_SIGNIN` body cannot be replaced through the Admin v2 account-management
  templates. Keep the future HTML designs in
  `infra/opentofu/modules/ipace-owners/templates/auth-email` without applying them. A fully
  branded message requires a separately selected transactional provider and server-generated
  action links; do not claim that sender name, reply-to, subject, or body are infrastructure-
  managed while Firebase performs default passwordless delivery.
- Set `firebase_auth_email_domain` to `auth.stage.ipace-owners.org` in staging and
  `auth.ipace-owners.org` in production; keep `firebase_auth_email_action_domain` on the
  environment's Firebase Hosting domain. Add the TXT and CNAME records returned by Firebase
  to Fasthosts, wait for DNS propagation, then rerun
  `make infra-email-domain ENV=<environment>` to complete `VERIFY` and `APPLY`. These sender
  subdomains require no mailbox and no changes to the apex MX records used by Fasthosts
  webmail. Maintain one SPF TXT record per sender subdomain by merging includes instead of
  adding competing SPF records.
- DNS hosting, registration, human mailbox hosting, Firebase Hosting, and authentication-mail
  delivery are independent services. Keep registration, authoritative DNS, and human mail at
  Fasthosts for launch. Moving the whole zone to Cloud DNS or mailboxes to Google Workspace is
  not required for Firebase Auth and must be treated as a separate migration with a complete
  inventory of MX, SPF, DKIM, DMARC, Hosting, and verification records.
- Treat custom sender setup as a two-phase Identity Platform operation. Patch template fields
  without `notification.sendEmail.dnsInfo.useCustomDomain`, initiate `domain:verify` with
  `VERIFY`, and use `APPLY` only after verification succeeds. Setting `useCustomDomain` in the
  initial template update causes `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED` and fails OpenTofu apply.
- Do not PATCH `notification.sendEmail.callbackUri` when using Firebase's default email
  provider; that field is rejected with the same error. Passwordless Functions set the action
  `linkDomain` and validated `continueUrl` on each email-link request instead.
- Do not PATCH account-action templates while the product uses passwordless email-link sign-in.
  Identity Platform rejects the unrelated reset and verification templates with
  `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`. Keep the versioned files as future assets; fully branded
  magic links require server-generated links and a custom transactional delivery service.
- The built-in passwordless `EMAIL_SIGNIN` body cannot be replaced through the Admin v2
  account-management templates. Fully custom sign-in copy requires generated action links
  and a transactional email/SMTP provider; document and secure that provider before making
  such a change.
- Repeat Join or login requests for the same email must remain account-enumeration safe.
  Logs may include one-way email hashes, masked email addresses, previous Join counts,
  continue hosts, provider status summaries, and response diagnostics, but never raw
  addresses, full provider bodies, or action links.
- For a reported `IP-XXXX-XXXX` support code, use Cloud Logging to filter the `authorization`
  component by `jsonPayload.authTrace` (and the `auth-diagnostics`, `send-magic-link`, and
  `firebase-email-link` components by the same field). The resulting timeline must show the
  route, required role, decision, and status for each traced protected API request. Treat the
  code as troubleshooting metadata, not a credential; it cannot authorize access by itself.
- If a member cannot see a support code while reporting a clearly stale interface, ask them to
  reload the site, then clear only `ipace-owners.org` website data if necessary. This signs them
  out; they must request a fresh magic link afterwards. Never ask them to send the magic link,
  a screenshot containing it, a Firebase token, or all of their browser data.

## Infrastructure Operations

- Use `make infra-config`, `make infra-plan`, and `make deploy-hosting-env` with explicit
  `ENV=staging` or `ENV=production`.
- The infrastructure helpers may initiate `gcloud auth login`, configure local ADC quota
  project, initialise OpenTofu, and select/create the matching workspace.
- DNS remains manually managed at Fasthosts unless the project deliberately migrates
  authoritative DNS to Cloud DNS. OpenTofu should output required Firebase Hosting and ACME
  records but must not attempt unsupported Fasthosts automation.

## Tests

Preserve `make test-security-local` for signed-out loopback browser checks, Hosting policy verification, Go race testing and synthetic consent and cohort privacy checks. Keep `make test-go-race` and `make test-go-fuzz` in scheduled and manual Security runs. See prompt 08 for the test boundaries.

- Keep Node tests that assert smoke tests run in Firebase deploy workflows rather than a
  deployment-status workflow.
- Browser JavaScript has no transpilation step. ESLint must reject trailing commas in
  `src/assets/js/**` function calls and parameter lists, so ES2017-only comma syntax cannot pass
  CI. Scope that rule to browser functions: do not make Node scripts/tests, object literals, or
  array literals conform to an unnecessary legacy style.
- Keep tests for preview URL extraction, preview authorized-domain updates, and Function
  environment generation.
- Keep Node contract tests that prove the browser matrix, local Playwright web-server setup and
  magic-link safety controls remain configured, without requiring browser downloads or email
  secrets in `make test`.
- Run `make lint`, `make build`, and `make test` after CI, deployment, or operational prompt
  changes.

## Excel export shared-string audit mitigation

GO-2026-6452 flags Excelize shared-string readers, including `AddTable`; the September
2026 Go advisory lists no fixed version. Generate member exports using worksheet
`AutoFilter` and explicit alternating row fills instead of structured tables. Preserve
exported cells, five sheets, frozen headings, formula safety and charts. Do not suppress
govulncheck or introduce spreadsheet import paths. Recheck the advisory before restoring
structured tables. The archived fictional sample workbook remains a representative layout
reference; its table parts are not used as an input when creating exports.
- Infrastructure apply must reconcile the runtime service account's self
  `roles/iam.serviceAccountTokenCreator` binding before deploying Functions
  that issue Cloud Storage signed URLs. The deployment workflow must not grant
  IAM roles; no private signing key is stored or passed to the Function.

- The optional staging story upload journey uses `PLAYWRIGHT_STORY_E2E_ENABLED` alongside `PLAYWRIGHT_AUTH_E2E_ENABLED` and the same dedicated registered test member. Read the staging flag inside the authentication job. The upload runs as a separate step after a successful magic-link check, requires the member's name, display name and feature access, and creates a synthetic test vehicle if the dedicated member has none. It matches “Automated staging private media draft” by both title and Draft status, ignores records in review, waits for the saved list badge, verifies a real MP4 upload and signed retrieval, and never retains browser traces. Detached test objects remain in the versioned story bucket and need periodic cleanup.

- Staging mail uses `contact@stage.ipace-owners.org` for both sender and reply-to; the domain is verified for sending only, so replies are not expected to be delivered. Production continues using its own contact address.

## Mail routing and production delivery
Use RESEND_BROADCASTS=true in production. Grant the runtime key Contacts, import, segment and Broadcast permissions. Check Marketing capacity before preparing. Use Mass mailings for recent delivery reports and Resend for reconciliation. Treat an attempting campaign as locked pending manual reconciliation. Keep contact@ for human correspondence. Publish support@ and dataprotection@ independently only after LiveMail testing via SUPPORT_INBOX_READY_PRODUCTION and PRIVACY_INBOX_READY_PRODUCTION. No DNS change is needed for mailbox aliases. A future Cloud DNS migration requires a complete Fasthosts export, parallel verification and rollback plan separate from any mail-provider switch.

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

## Support

Apply the Telemetry and Cloud Trace API and runtime IAM changes before deployment. Search structured API failure logs by traceId when no trace was sampled. During staging rollout the first Hosting preview can briefly use the preceding API. Wait for the final Hosting refresh and smoke checks before trying a new request schema. See `22-support-and-tracing.md`.

### Resend Forge DNS

After Cloud DNS delegation, manage both Forge CNAMEs in the production public-dns module. Keep `resend_forge_labels` empty until Resend issues the exact return-path label for each domain. Enable staging first, verify DNS and sending, then add production. Map staging to LABEL.stage.ipace-owners.org and production to LABEL.ipace-owners.org with target send.forge.rmta.net. and TTL 300. Refuse inventory collisions. Require legacy send MX, SPF and DKIM records for both environments. Preserve inbound MX. Follow README for the separate Resend activation and verification steps.

For local `make infra-config`, `infra-plan` and `infra-apply`, select `ENV=staging` or `ENV=production` explicitly. Read only the matching `_STAGING` or `_PRODUCTION` settings from the root `.env` as data. Scoped shell settings take precedence, then scoped file settings, then existing unsuffixed shell defaults for VIN_PEPPER, RESEND_API_KEY, IDEAL_POSTCODES_API_KEY and INSTAGRAM_ACCESS_TOKEN. RESEND_WEBHOOK_SECRET stays scoped. FIREBASE_ADMIN_USERS is a comma-separated authoritative email list plus the permanent admin. Avoid combining it with an explicit firebase_admin_users map. Check counts and input names with infra-config before applying. Never log secret values.

Production reserves two existing app-only Resend segments in the production workflow. Use `RESEND_SMALL_SEGMENT_ID` for up to 100 recipients and `RESEND_MEMBER_SEGMENT_ID` otherwise. Never use General, create a segment per campaign, delete contacts or reset subscriptions. PREPARE removes at most 100 stale memberships per pass, then imports eligible addresses. Repeat preparation if prompted. A newer preparation supersedes earlier confirmations for that segment. Check exact membership and consent before BROADCAST. Keep staging test-only.

Serialise operations in Firestore `broadcastSegments/{segmentId}` using busy, importId and broadcastId with update-time preconditions. Wait for import completion or failure and confirmed sent status before reuse. If busy persists after a crash or uncertain response, reconcile Resend logs, imports and broadcasts against emailCampaigns before manually repairing the reservation. Never clear it solely because time passed.

### Parallel PR checks

Run `make test-visual` without filters locally for full coverage. Staging splits the same checks across four `VISUAL_SHARD` values (workspace, mail, admin, public), with separate screenshot artifacts. Include desktop and mobile link confirmation in the workspace shard and allow isolated runs with `VISUAL_FOCUS=signin make test-visual`. Keep Go-rendered email fixtures and their previews together. The stable `visual-check` gate requires every shard to pass unless the complete merge diff contains only explicitly allowlisted nonvisual paths in `scripts/visual-scope.mjs`. Include deletions and both sides of renames. Unknown changes run all checks. Source validation, responsive browsers and security still run.

Cancel superseded read-only checks per PR and shard. Keep shared staging deployments, live member testing and cleanup globally serialised. ZAP runs alongside the live member job. Sign-in and the optional private story upload share one Chromium installation and run sequentially with the same staging inbox. Never pass staging credentials to visual shards.
