# I-PACE Owners

An independent advocacy group for Jaguar I-PACE owners affected by traction battery faults,
H441/H448 and H57x recall or customer-notice work, battery degradation, and warranty
uncertainty.

See the [data map and Mermaid diagrams](doc/README.md) for collected fields, access, sharing and deletion.

**Website:** [ipace-owners.org](https://ipace-owners.org) (live since 17 July 2026)

**Source code** · [kanzi/ipace-owners](https://github.com/kanzi/ipace-owners)

---

## Responsive images

Eleventy uses Sharp to resize local JPEG and PNG heroes during the build. Keep originals in public/images for social previews and browser fallback. The generated WebP files in _site/images/responsive are disposable.

## Project overview

Static, mobile-first, accessible website built with:

- **[Eleventy 3](https://www.11ty.dev/)** — static site generator
- **Nunjucks + Markdown** — templating and content
- **Custom CSS** — mobile-first design system, no Tailwind or Bootstrap
- **Vanilla JavaScript** — mobile nav, Firebase Authentication, multi-step forms
- **Firebase Authentication** — passwordless email-link member authentication
- **Cloud Functions for Firebase, written in Go** — form handling and member/admin APIs
- **Cloud Firestore** — canonical structured data store
- **Cloud Storage** — generated member/public JSON snapshots and future evidence blobs
- **Firebase Hosting / Google Cloud** — staging and production hosting
- **OpenTofu/Terraform** — GCP resource configuration

---

## Local setup

### Prerequisites

- Node.js 26 LTS
- npm 11 (bundled with Node 26)
- Go 1.27.5+
- Make
- Firebase CLI 16, installed through `npm install` (Java 25+ for emulators)
- OpenTofu 1.13+ for infrastructure changes

Most local and CI tasks are exposed through `make`. Run this to list available targets:

```bash
make
```

### Install

```bash
nvm use
make install
```

Node-backed Make targets verify that the active Node major matches `.nvmrc` and stop with a
clear error if another runtime is selected. GitHub Actions also reads `.nvmrc`, keeping local,
CI and deployment work on Node 26 LTS.

### Try the H572 calculator locally

Run `make dev-impact` and open [the calculator](http://127.0.0.1:8090/member/dashboard/#journey-impact-calculator)
or start from the [sample account](http://127.0.0.1:8090/member/account/).
This builds the site once. Restart after edits. Set `IMPACT_PORT` to change the port.

1. Download the sample CSV from the widget and select it in the file picker.
   You can also choose your own InControl CSV batches or portal JSON.
2. Choose **Analyse**, then **Adjust assumptions**. For the sample, enter 200 miles and 50 mph and choose **Analyse again**.
   With a 10% reserve the distances are 180 and 160 miles. One day exceeds both.
3. Simulate sharing. Refresh to verify no trips were saved. Use Save Privately to test restoring trips.

The member, feature approval and EXAMPLE car are simulated. The actual dashboard,
parser and calculator run in your browser. Saved records and simulated counts use tab session
storage. The preview has no Firebase sign-in, Go API, group contribution or other
account editing. Use staging to check those services. With the preview running,
`node scripts/test-dev-impact.mjs` exercises the flow at mobile and desktop widths.

### Development server

```bash
make dev
```

Starts the Eleventy development server. Test Firebase Authentication and Go Functions with
the Firebase emulators or against the staging Firebase project. Build-time Firebase web
config is read from environment variables:

```bash
FIREBASE_WEB_API_KEY=...
FIREBASE_AUTH_DOMAIN=...
FIREBASE_PROJECT_ID=...
FIREBASE_APP_ID=...
FIREBASE_STORAGE_BUCKET=...
```

Do not commit `.env` files containing real values.

### Launch and full presentation modes

The public site defaults to the recruitment-focused `launch` presentation configured by
`site.defaultMode`. Append `?site-mode=full` to any page to enable the complete evidence and
data-oriented presentation for the current browser session. Append `?site-mode=launch` to
return to launch mode. Public methodology and all published updates are available in either mode;
the legacy page/post visibility gate has been retired. The remaining flag controls public presentation only; Firebase authentication
and server-side authorization continue to protect member and admin data.

### Version policy

Use the latest stable, supported version that is appropriate for production, not simply the
highest preview or Current release number:

- Node.js uses the latest Active LTS major in `.nvmrc` and `package.json`. Node 26 is the
  production line.
- Go uses the latest runtime supported by second-generation Google Cloud Functions. The
  module and deployments currently use Go 1.27 / `go127`.
- OpenTofu uses the current stable release line. Provider constraints follow the latest
  supported major, while `.terraform.lock.hcl` pins the exact reviewed provider versions.
- npm and Go dependencies use current compatible stable releases recorded in their lock or
  checksum files. GitHub Actions use their latest supported major releases.

Dependabot checks npm, Go modules, GitHub Actions and OpenTofu providers weekly, grouping
compatible minor and patch updates by ecosystem to reduce PR noise. Update PRs
must pass `make lint`, `make test`, `make build`, and
`tofu -chdir=infra/opentofu/env validate`; major
updates require release-note and migration-guide review before merging. Do not retain an old
major solely to avoid addressing a documented migration.

### Linting

```bash
make lint
```

Checks JavaScript, CSS, Markdown, JSON/YAML, Nunjucks templates, Bash, Go, OpenTofu/HCL,
and SVG/XML. Each check is also available through the corresponding `make lint-*` target.

### Security audit

```bash
make audit
```

Runs the Node audit gate and pinned `govulncheck` analysis for reachable Go vulnerabilities.
The Node gate warns about the reviewed, upstream-only advisory URLs in
`security/npm-audit-baseline.json`, and fails on new high or critical findings or a severity
increase in an accepted finding. The December 2026 refresh cleared all previous exceptions. GitHub Actions additionally runs CodeQL and dependency review
on pull requests and a weekly schedule. Firebase PR previews receive a blocking passive OWASP
ZAP baseline scan after deployment smoke tests pass; it runs in parallel with the opt-in live
member journey. `package.json` may pin narrow transitive
security overrides when a maintained direct dependency has not yet widened its range to a
patched release; keep those overrides locked, test the affected CLI/build paths, and remove
them when an upstream release makes them unnecessary.

Run `make audit` locally before pushing every change and immediately after a new advisory is
reported. Its Go check uses the production Go patch level declared by `GOAUDIT_TOOLCHAIN`, which
is kept aligned with `functions/firebase-go/go.mod` so local and CI results match.

### Production build

```bash
make build
```

Output is written to `_site/`.

### Tests

After `make install` and `npx playwright install chromium firefox webkit`, run `make test-security-local` with port 4173 free. The signed-out browser checks start a fresh local server, clear the remote base URL and Firebase web key, and restrict browser requests to loopback. No real member session, target URL or external AI service is needed. Toolchain and dependency downloads may still need network access.

Check pinned workflow actions, Hosting policies, private page visibility and absence of private API requests while signed out. Deployment smoke checks also verify headers on public, member and admin HTML. Keep the blocking passive ZAP preview baseline. Run Go race detection and two bounded synthetic privacy fuzz tests locally and in scheduled/manual Security runs. Normal Go tests replay seeds. Use `make test-go-fuzz FUZZ_TIME=2m` for longer runs per target. Preserve opt-outs, delivery blocks and tester eligibility even with duplicate accounts. Require ten samples independently for publication of group statistics and age.

```bash
make test
```

`make test` includes desktop and mobile visual checks. You can also run `make test-visual` on its own; it builds and serves the site automatically, or uses an existing site when `VISUAL_BASE_URL` is set. Inspect the screenshots written to `visual-artifacts/`.

Playwright adds real browser coverage for the public responsive journeys:

```bash
make test-e2e-responsive
```

It starts Eleventy locally and runs Chromium, Firefox, WebKit, Android Chrome and iPhone Safari
profiles. The dedicated CI workflow runs it on every pull request.

The passwordless member journey is a separate, opt-in staging test because it sends a real,
short-lived email link. It needs a Resend receiving inbox belonging to a registered staging-only
member; never use a real member account. Configure `E2E_BASE_URL`, `E2E_RESEND_API_KEY` and
`E2E_RESEND_INBOX`, then run:

```bash
make test-e2e-auth
```

CI only runs that journey after a same-repository staging preview deploy when the staging
environment variable `PLAYWRIGHT_AUTH_E2E_ENABLED` is `true` and the
`E2E_RESEND_INBOX_STAGING` and dedicated `E2E_RESEND_API_KEY_STAGING` secrets are configured.
The auth project deliberately records no trace, screenshot or video, and never prints the magic
link or inbox address.

To exercise a real staging story video upload after the independent magic-link check has passed, set the staging variable
`PLAYWRIGHT_STORY_E2E_ENABLED` to `true` as well. Read the staging flag inside **playwright-member-auth** and run the upload as a second step after successful authentication; locally use `make test-e2e-member-story`. The test uses the redacted story fixture and substitutes non-personal media fixtures for its local image and video paths. The dedicated staging-only member must have
a contact name, display name and access to member experiences
(staging normally grants this to all members). If the test member has no vehicle, the test creates one synthetic staging vehicle. The test reuses one private draft titled
“Automated staging private media draft”. Match both title and Draft status. Never reuse a record in review. Do not submit or edit the fixture. Each run removes the previous
media references and uploads small image and video fixtures. It records the website, truthfulness and media-copyright confirmations needed for an administrator to manually test approval and publication, but keeps the story as a private draft and does not submit or publish it. It verifies the example text and media order. Removed objects remain in the private, versioned
story bucket because the application does not yet delete detached media; arrange periodic
cleanup of this test account's detached objects. For local runs set `E2E_STORY_UPLOAD_ENABLED=true`
and `E2E_STORY_ALLOWED_ORIGIN` to the exact staging preview origin along with the auth variables.

Runs the Node test suite for form wiring, auth UI behaviour, deployment configuration, and
the Go Cloud Function tests. They can also be run separately:

```bash
make test-node
make test-go
```

### Clean

```bash
make clean
```

Removes the `_site/` directory.

---

## Project structure

```
src/
  *.md / *.njk     # Top-level page templates
  member/          # Authenticated account, vehicle and evidence workspace pages
  admin/           # Admin dashboard, review, outreach, email and Instagram campaign tools
  updates/         # Update/news posts (.md)
  _data/           # Global data (site.json, navigation.json)
  _includes/
    layouts/       # Page layouts (base, page, form-page)
    partials/      # Shared UI, SEO, auth-gate and Join-result partials
  assets/
    css/site.css   # Main stylesheet
    js/
      main.js            # Mobile menu, nav helpers
      identity.js        # Firebase Auth email-link integration
      member-auth.js     # Server-verified member/admin data loading
      member-features.js # Server-resolved member feature visibility
      member-notifications.js # Persistent dismissible member notices
      member-profile.js  # Member contact profile, address lookup and representation choice
      member-dashboard.js # Vehicle tabs, SoH graph and service/fault editing
      member-export.js    # Authenticated CSV/Excel account downloads
      member-stories.js   # Member experience editor, evidence links and private-media submission
      story-renderer.js    # Shared public and editor story rendering
      public-member-stories.js # Published story rendering and consented impact events
      press.js            # Public press coverage and admin editor
      admin-member-stories.js # Paged admin list and bulk actions
      admin-member-story-edit.js # Admin editorial, AI analysis and publication workflow
      admin-member-search.js # Server-backed member lookup
      multistep-form.js  # Multi-step form controller
      outreach-assistant.js # Facebook search-link and reply helper; no automation
      instagram-campaigns.js # Instagram draft/history, insight, preview and publish controls
      admin-campaign-summary.js # Admin email/social campaign totals
      `admin-stats.js`     # Claim-gated member, vehicle, SoH and service aggregate dashboard
      email-campaigns.js  # Admin re-engagement preview and bounded send controls
      `surveys.js`        # Admin survey CRUD and member survey responses/results
      `survey-insights.js`  # Admin AI comment analysis and human review
      `survey-deck.js`      # Browser PowerPoint meeting deck generator
      public-stats.js    # Public aggregate-statistics rendering
      site-mode.js       # Launch/full presentation selection
public/            # Favicons, images and other root-level static assets
functions/firebase-go/ # Go Cloud Functions for Firebase
infra/opentofu/   # GCP/Firebase infrastructure
prompts/           # Sequenced prompts and architecture blueprint
.eleventy.js       # Eleventy configuration
firebase.json      # Firebase Hosting rewrites and security headers
```

### Preserved visual assets

`public/` is copied unchanged to the site root. The approved favicon, hero, logo, QR code,
and original/photographic business-card SVG and PNG pairs are committed under `public/` and
`public/images/`. The SVG card variants are self-contained so embedded hero/QR artwork does
not depend on neighbouring files. There is currently no committed print PDF; generate and
proof one from the approved SVG/PNG sources before describing a PDF as downloadable or
recoverable.

---

## GCP / Firebase deployment

The target deployment is two Firebase/GCP projects:

- **staging** — PR preview channels and pre-merge testing.
- **production** — `ipace-owners.org`, deployed after merge to `main`.

Infrastructure is configured with OpenTofu under `infra/opentofu/`. The reusable module is
in `infra/opentofu/modules/ipace-owners`; the single environment root is
`infra/opentofu/env`. Staging and production use the same root with different tfvars.
Use separate OpenTofu workspaces so the two environments cannot share one local state file.

```bash
make infra-config ENV=staging
make infra-plan ENV=staging
make deploy-hosting-env ENV=staging

make infra-config ENV=production
make infra-plan ENV=production
make deploy-hosting-env ENV=production
```

`deploy-hosting-env` applies all GCP/Firebase infrastructure for the selected environment,
not only the Hosting resource. It requires an explicit `ENV=staging` or `ENV=production`.
By default it uses `infra/opentofu/env/<environment>.tfvars`; override that with
`TFVARS=path/to/file.tfvars` when needed.

The infrastructure targets check the current gcloud user and Application Default
Credentials. If either credential is missing or expired, they start the relevant
`gcloud auth login` flow. They set the ADC quota project when it already exists, initialise
OpenTofu, and select or create the workspace matching `ENV` before planning or applying.
Useful individual targets are `make infra-auth`, `make infra-init`, and
`make infra-workspace`, each with the same `ENV` and optional `TFVARS` arguments.

Do not commit real `*.tfvars` files. Use the checked-in `staging.tfvars.example` and
`production.tfvars.example` files as templates, or provide values with `TF_VAR_*`.

The OpenTofu config can create the GCP project, then enables Firebase, Firestore, Cloud
Functions, Cloud Storage, Cloud Monitoring, Vertex AI, Secret Manager and GitHub Workload Identity Federation. It also
creates the Firebase Web App, configures Firebase Authentication for passwordless email
sign-in, creates service accounts for GitHub deployment and Functions runtime, and reads
the generated Firebase web config needed by the site build. Each environment uses a named
Firestore database whose ID matches its GCP project ID; Functions receive that value as
`FIRESTORE_DATABASE_ID` and do not use the `(default)` database. The old default database
is abandoned from OpenTofu state during replacement rather than deleted; migrate any data
that must be retained before directing production Functions to the named database. During
initial infrastructure rollout, the Function environment generator derives the database ID
from `FIREBASE_PROJECT_ID` if the new GitHub environment variable has not been populated.

Every pull request runs read-only lint, test, and build validation. GitHub requires a
maintainer to approve workflows from every external contributor. Only pull requests authored
by `dgem` (GitHub user ID `630761`) whose head branch belongs to this repository proceed automatically
to the `staging` environment and request deployment credentials; all other pull requests stop
after validation.

The GitHub organisation `kanzi` owns the repository. Set `github_owner = "kanzi"` in both
local environment tfvars files. Follow the [repository transfer checks](prompts/17-operations-ci-and-troubleshooting.md#repository-transfers)
before deploying. The Go module is `github.com/kanzi/ipace-owners/functions/firebase-go`.

PR deployments do not depend on `stage.ipace-owners.org`. The staging workflow first
creates the PR's Firebase Hosting preview channel and adds the generated hostname to
Firebase Auth's authorized domains. The Go backend is deployed as a single `Api` Function;
Firebase Hosting rewrites `/api/**` to that Function, which routes to the in-process
handlers. The workflow deploys `Api` only when backend code, Firebase rewrites, Function
environment generation, Make deploy logic, or deployment workflow files changed. If `Api`
is redeployed, the workflow refreshes the preview channel so Hosting rewrites use the newly
deployed Function revision. Otherwise the existing staging `Api` revision is reused and the
preview still runs smoke tests. Smoke testing requires the current public-statistics schema;
the deployed Function regenerates an outdated snapshot using its runtime identity. The
GitHub deployer is not granted direct member-data access. Private member snapshots remain
write-triggered and self-heal on authenticated first read. Staging deployments are
serialized because they share one
Firebase Auth configuration and one Cloud Functions backend. The allowlist updater removes
stale PR preview entries while retaining permanent authorized domains. OpenTofu grants the
GitHub deployer a custom role containing only `firebaseauth.configs.get` and
`firebaseauth.configs.update`; apply staging infrastructure after changing these permissions
and before rerunning the preview workflow.

When a same-repository, trusted-author pull request is merged, the staging workflow deletes
its `pr-<number>` Firebase Hosting preview channel. Closed but unmerged PRs and external PRs are
left untouched.

`GET /api/admin/stats` is an administrator-claim-gated aggregate dashboard endpoint. It returns
the consent-filtered homepage counters alongside private member, vehicle, State of Health, and
service-event totals and breakdowns for the Admin home. It counts each member once by canonical
email at their first Join, derives country from the Join, a single unambiguous vehicle country,
or a strict UK plate before recording `Unknown` (including where a member's vehicle countries
conflict), and does not return private member snapshots or per-vehicle evidence.

Firebase does not permit preview or default `web.app` domains as Identity Toolkit's
`linkDomain`. Preview emails therefore use Firebase's default action-handler domain and the
validated PR preview request origin as `continueUrl`; production continues to use
`ipace-owners.org` as its custom action-link domain. Preview origins are accepted only when
they match the current Firebase staging project preview-host pattern, not any arbitrary
`web.app` host.

The same OpenTofu module bootstraps the GitHub Actions `staging` and `production`
environments. It creates the environment variables and secrets consumed by the deploy
workflows:

- `GCP_WORKLOAD_IDENTITY_PROVIDER_STAGING` / `GCP_WORKLOAD_IDENTITY_PROVIDER_PRODUCTION`
- `GCP_DEPLOYER_SERVICE_ACCOUNT_STAGING` / `GCP_DEPLOYER_SERVICE_ACCOUNT_PRODUCTION`
- `GCP_FUNCTIONS_SERVICE_ACCOUNT_STAGING` / `GCP_FUNCTIONS_SERVICE_ACCOUNT_PRODUCTION`
- `FIREBASE_WEB_API_KEY_STAGING` / `FIREBASE_WEB_API_KEY_PRODUCTION`
- `FIREBASE_STAGING_PROJECT_ID` / `FIREBASE_PRODUCTION_PROJECT_ID`
- `FIRESTORE_DATABASE_ID_STAGING` / `FIRESTORE_DATABASE_ID_PRODUCTION`
- `FIREBASE_AUTH_DOMAIN_*`, `FIREBASE_APP_ID_*`, `FIREBASE_STORAGE_BUCKET_*`
- `SNAPSHOT_BUCKET_*`, `ALLOWED_ORIGINS_*`, `FIREBASE_EMAIL_CONTINUE_URL_*`
- `CAMPAIGN_MEDIA_BUCKET_*`, `VEO_LOCATION_*`, and `VEO_MODEL_ID_*` for asynchronous
  campaign-video generation through Vertex AI
- `MEMBER_STORY_MEDIA_BUCKET_*` for private member images and short videos with expiring upload,
  review, and publication URLs
- `FIREBASE_EMAIL_LINK_DOMAIN_*`, which makes Firebase Auth action links use the
  environment's verified Firebase Hosting custom domain

Bootstrap requirements:

- Set `GITHUB_TOKEN` locally with permission to administer repository Actions
  environments, variables and secrets.
- For an existing GCP project, provide `project_id`.
- If `create_gcp_project = true`, either provide `project_id` explicitly or leave it empty
  and let OpenTofu derive `${project_id_prefix}-${environment}`. The default prefix creates
  `ipace-owners-staging` or `ipace-owners-production`; override `project_id` if that global
  ID is unavailable. Also provide either `gcp_org_id` or `gcp_folder_id`, plus
  `billing_account`.
- The Google credentials running OpenTofu need enough bootstrap permission to create or
  manage the target project, enable services, create service accounts, create Workload
  Identity pools, create Secret Manager secrets and write project IAM bindings.
- If using local Application Default Credentials, Firebase APIs require a quota project.
  The provider sends `quota_project` as `x-goog-user-project`; by default this is the
  environment project, or you can set `quota_project` in tfvars to an existing bootstrap
  project. You can also align local ADC with:
  `gcloud auth application-default set-quota-project ipace-owners-staging`.
- Provide `site_url`, used as the Firebase email-link continue URL for that environment.
  OpenTofu adds the host from `site_url` to Firebase Auth authorized domains. Add any
  extra hosts, such as `www.ipace-owners.org`, with `firebase_auth_authorized_domains`.
  Add the required DNS records and wait for the Firebase Hosting custom domain to become active
  before deploying Functions with that host as `FIREBASE_EMAIL_LINK_DOMAIN`.
- Firebase web API keys identify the Firebase project and are expected to appear in web
  authentication action URLs. Restrict each generated key to the Firebase APIs the site
  uses in Google Cloud API Credentials; do not handle it as a server credential. The
  one-time action code in an email link is sensitive and must never be logged.
- Add the VIN pepper directly as a version of the environment's GCP Secret Manager `vin-pepper` secret. OpenTofu receives only its name.
- Set `manage_github_actions = false` only if you want to create the GCP resources without
  touching GitHub repository settings.

Firebase API keys, Firebase app IDs, auth domains, storage bucket names, Workload Identity
provider names and service account emails are generated by OpenTofu and written into the
GitHub Actions environment settings automatically.

### Removing legacy secret values from OpenTofu state

OpenTofu creates the fixed Secret Manager containers `vin-pepper`, `resend-api-key`, `ideal-postcodes-api-key`, and `instagram-access-token`, with runtime access. It never stores their payloads in variables or state. Functions mount the first three by their fixed names; GitHub carries no application-secret value or secret-name pointer.

`make infra-apply` builds the local Secret Manager bootstrap tool before it runs OpenTofu. Every local apply checks the configured application-secret environment variables. When a value is present and differs from `latest`, or the latest version is missing or destroyed, it adds a Secret Manager version; unset values and matching versions are skipped. OpenTofu state contains neither values nor fingerprints. Before applying the migration in each environment, remove only the legacy value-owning state entries; this retains the remote Secret Manager version and GitHub secret:

```bash
tofu state rm 'module.ipace_owners.google_secret_manager_secret_version.vin_pepper'
tofu state rm 'module.ipace_owners.github_actions_environment_secret.actions["VIN_PEPPER_STAGING"]'
# If this environment was bootstrapped through OpenTofu:
tofu state rm 'module.ipace_owners.github_actions_environment_secret.actions["RESEND_API_KEY_STAGING"]'
```

Use the matching production names in production. To add application-secret versions, export any of `VIN_PEPPER`, `RESEND_API_KEY`, `IDEAL_POSTCODES_API_KEY`, and `INSTAGRAM_ACCESS_TOKEN` from secure operator storage, then run the normal local apply. `RESEND_API_KEY` also configures the Resend provider when its sending domain is managed. After a successful Functions deployment, remove the old GitHub Actions application secrets; retain only deployment bootstrap credentials and the dedicated staging E2E Resend key.

### Production monitoring and recovery

Production Monitoring is managed by the same OpenTofu environment. The baseline dashboard has
independent multi-region uptime checks for the public homepage and `/api/public-stats`, plus an API
request-rate chart. Uptime alert and dashboard queries are explicitly restricted to the `uptime_url`
resource type. The second check covers the Hosting rewrite and public Function path, not just the
static site. A sustained ten-minute failure opens an incident; an email is sent only when
`monitoring_alert_email` is configured. The production example uses `contact@ipace-owners.org`;
change it to the agreed operational mailbox before applying if needed.

Open the **I-PACE Owners production operations** dashboard in Google Cloud Monitoring to investigate
an alert. Check the relevant uptime result, the serialized production deployment and smoke test,
then `Api` logs. Hosting normally continues serving the previous release until a replacement is
complete, so routine deploys do not take the site down. A failed smoke test does not automatically
roll back a completed release: use Firebase Hosting release history to roll back after confirming
the earlier release is healthy, then rerun the smoke test.

### Firebase authentication emails

OpenTofu stores future account-management email designs in
`infra/opentofu/modules/ipace-owners/templates/auth-email/`, but does not PATCH those templates
while the product uses passwordless email-link sign-in. Identity Platform rejects the unrelated
password-reset and verification templates with `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`; email-link
sign-in uses Firebase's fixed default template. The reconciliation script manages the supported
locale/delivery settings and custom sender-domain verification. Do not PATCH
`notification.sendEmail.callbackUri` for Firebase's default email provider; Identity Platform
rejects that field with `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`. Passwordless action and continue
domains are supplied per request by the Function's `linkDomain` and `continueUrl` settings.

Set `firebase_auth_email_domain` to a dedicated automated-mail subdomain:
`auth.stage.ipace-owners.org` for staging and `auth.ipace-owners.org` for production. This
keeps Firebase's sender authentication separate from human mail at `@ipace-owners.org` and
avoids SPF collisions at the apex. It does not create a mailbox and does not require Google
Workspace, a registrar transfer, a nameserver change, or an MX-record change.

The first apply starts Firebase domain verification. In the matching Firebase project, open
Authentication > Templates and copy every TXT and CNAME record shown for the sender domain
into Fasthosts DNS. Record names may be displayed as fully qualified names; enter them using
Fasthosts' expected relative-host format. Do not edit or remove the apex MX records used by
Fasthosts webmail. Allow DNS to propagate, then run:

```bash
make infra-email-domain ENV=production
```

This command safely reconciles the supported email settings and activates the sender domain
once Firebase reports verification success. Keep a single SPF TXT record at each selected
sender subdomain; merge includes if another sender is ever added instead of publishing a
second SPF record. Normal inbound mail continues to follow the apex MX records to Fasthosts.
Template updates and domain activation use separate API calls: never include
`notification.sendEmail.dnsInfo.useCustomDomain` in the template PATCH before verification,
because Identity Platform rejects the entire update with `EMAIL_TEMPLATE_UPDATE_NOT_ALLOWED`.

Firebase's built-in passwordless email-link sign-in body is not one of the configurable
Identity Platform templates. The custom sender domain and Hosting action-link domain still
apply, but fully branded magic-link copy requires generating the action link server-side and
sending it through a separately selected transactional email provider.

### Marketing messages

`/admin/marketing-messages/` is labelled **Mass Mailings** in the admin UI and is the single purpose-built path for group-wide member updates. It includes source-controlled prepared campaigns for the September survey invitation, final-week reminder and closing-day reminder, JLR meeting update and 2 October response, November and December 2026 member updates, member referral and evidence-growth drive, plus a blank message for new copy. The prior per-recipient versions are no longer routable from the admin API, so group-wide sends cannot accidentally bypass Resend's provider-managed unsubscribe behaviour. Previewing never contacts Resend.

**New production campaigns** use the official Resend Go SDK and `RESEND_BROADCASTS=true`. The existing runtime key needs access to Contacts, Imports, Segments and Broadcasts, with a verified sender and sufficient Marketing allowance. Use a verified admin account to send yourself a test. The test unsubscribe link leads to Privacy.

1. Type `PREPARE <count>` to import just eligible email addresses into a dedicated reusable segment. No names, vehicles or opt-in overrides are sent. The greeting uses “member”.
2. Type `BROADCAST <count>` to submit immediately after import. The Function compares the entire segment to the approved list and rechecks Firestore eligibility. Resend opt-outs observed during verification are copied to communicationsConsents. This remains a fallback alongside signed contact updates. If membership, content or consent changes, preview and prepare again.
3. Check recent delivery statistics under Mass mailings and reconcile with Resend Broadcasts. Firestore stores the import, segment, broadcast ID and submission state. An uncertain submission stays locked for manual reconciliation. Never replay through the individual email path or manually send a prepared segment.

**Existing direct production campaigns** retain `SEND <count>`. On confirmation, the Function reads the live audience of verified historic Firebase Auth accounts and modern Join registrations, deduplicated by canonical email, then sends the message through Resend's normal email API in resumable batches of 100. All historic accounts were created through a required-contact-consent membership flow; an explicit withdrawal in a Join record, member preferences, or the email unsubscribe link overrides that historic consent. Every continuation rechecks that live audience while the recipient ledger skips anyone already recorded for the same prepared message. Before calling Resend, it atomically reserves each recipient in Firestore; an `attempting` or failed record is never retried automatically, including after a provider timeout or 502. This prevents a whole batch — or an uncertain recipient — being replayed. Aggregate failure counters left by pre-ledger versions are audit warnings only: they cannot identify a recipient, so delivery continues exclusively from the per-recipient ledger. The admin UI shows the masked delivery ledger so an operator can reconcile recorded failures before deciding on any manual follow-up. Only a member's email address and first name are sent to Resend; no vehicle, survey, evidence, or Firebase identity data is transferred. The message may use `{{firstName}}`; every email includes an opaque, recipient-specific unsubscribe link that updates the member's communications consent without requiring sign-in.

`GET` and `POST /api/email-unsubscribe` are intentionally public signed-link endpoints: the GET presents a confirmation page so link scanners cannot silently opt people out, while a direct list-unsubscribe POST performs the same withdrawal. Neither response reveals the recipient email.

### Survey operational audit

Survey activity is logged as privacy-safe Cloud Logging events. This records survey ID, action, safe aggregate response counts where relevant, and a supplied support trace code: member survey-list views, response creation or amendment, rejected submissions, and administrator create/edit/delete, preview, analysis and CSV-export actions. It never records selected options, optional free text, member IDs, email addresses, or CSV contents.

Member survey results use a private, count-only aggregate document maintained atomically with every
response or amendment. It contains option, preferred-option and optional-detail counts only—never
member identity or free text. Existing surveys are backfilled once on their first results request;
after that, a member result read needs only this aggregate and that member's own response.

`POST /api/admin/marketing-message-deliveries` is the admin-only, masked delivery-ledger view used to reconcile attempted or failed recipients before any manual follow-up.

Prepared templates are loaded through `POST /api/admin/marketing-message-templates`; their live public evidence totals are filled server-side and `{{firstName}}` is rendered for each individual recipient. Approved template images are resolved server-side too. Editing loaded copy turns it into a new message, while retaining the same consented audience and unsubscribe protection. The browser uses `POST /api/admin/marketing-message-preview` for the no-side-effect validation and preview, then `POST /api/admin/marketing-message-send` only after the audience count is rechecked and the exact confirmation has been supplied. All three routes require the server-verified Firebase admin claim.

### Join re-engagement campaign

`functions/firebase-go/cmd/reengagement` is an operator-only command for reminding people who
submitted Join but have not completed Firebase passwordless sign-in. It extracts the selected
environment's `joinSubmissions` and Firebase Auth users directly, deduplicates Join submissions by
base address after removing any `+tag`,
and excludes registrations matched by exact email, by email after removing a `+tag`, or by a
case- and punctuation-insensitive display name. Dry run is the default and does not generate live
links or contact Resend:

Administrators can run this same narrowly scoped campaign from `/admin/email-campaigns/`, whose
controls are implemented by `email-campaigns.js`. It is intentionally the only remaining legacy
email workspace because every recipient needs a newly minted, private sign-in link.
The page returns aggregate counts rather than addresses and renders the exact HTML delivery
inside a sandboxed preview, with a safe placeholder in place of the private sign-in link. Its
plain-text alternative remains available in a disclosure below the visual preview. The page keeps
its clearly labelled send controls visible but disabled until that preview completes, then requires the
exact current count as a typed confirmation, rechecks Firebase Auth before delivery, sends at
most ten messages per request, and records hashed idempotent delivery state in Firestore so it
can resume safely. The CLI remains available for offline preflight and audit.

The browser calls `POST /api/admin/reengagement-preview` to recalculate the audience and
`POST /api/admin/reengagement-send` to deliver one confirmed batch. Both routes require a
server-verified Firebase admin claim.

The former member-referral, group-growth, JLR Contact, September Survey and Freeform campaign
controls have moved to Mass Mailings. All now use the same canonical-email-deduplicated
member audience: verified historic Firebase Auth accounts plus modern Join registrations,
regardless of whether a member has completed magic-link sign-in. Group-wide relevance never
overrides an explicit contact withdrawal. The source Markdown
continues to live in `functions/firebase-go/email-templates/`, which keeps the campaign copy,
approved hero image and email preview in sync. Staging delivery deliberately uses
`https://ipace-owners.org` for durable public email imagery: `stage.ipace-owners.org` is an
email-sending domain and does not serve Hosting assets.

### Instagram campaign publishing

`/admin/instagram-campaigns/` implements the deliberate handoff from chat-created campaign
content to a human-controlled generation and publishing tool. `POST /api/admin/instagram-generate`
starts one idempotent, billable Veo job only after the exact
`GENERATE VIDEO` confirmation. `POST /api/admin/instagram-generation-status` advances the
job to a private master. The default is one eight-second generation. Choosing 15 seconds
adds a billable seven-second extension. Only the selected result moves from `work/` to the versioned
`masters/` prefix. Generation never invokes Meta.

The model selector lists Veo 3.1 Standard (quality), Fast (value) and Lite (lowest cost).
Prices estimate the first eight seconds at 1080p with sound in USD. Check Google Cloud
pricing when updating the options. Model changes clear the billing confirmation.
The server validates `modelId` and keeps the selected model for polling and extension.
Clients omitting it use `VEO_MODEL_ID`.

The prompt starts blank. Optional I-PACE and UK road details insert editable text.
All requested stages receive the same trimmed prompt, with no hidden scene, sound or negative prompt.
Veo can depict adults. Its own safety filters still apply. Editing the prompt or duration clears the
billing confirmation. A filtered job does not change the selected video or publish anything.
Check the selected path before review, especially after a failed generation.

For the Christmas letter, download the completed **8-second** MP4 using the admin link.
With FFmpeg (libx264) and ffprobe installed, run
`bash scripts/finish-christmas-reel.sh input.mp4 finished.mp4`.
This local step labels the scene as a dramatisation and appends four seconds of the
Christmas QR card, giving a 12-second MP4. It refuses a different duration or an existing
output. Watch the result and scan the code. The editor does not replace the private source
in the admin form. To publish the edit, use the approved site-relative export workflow
below and preview the finished file.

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

Completed jobs receive a short-lived, unguessable `/api/instagram-media/**` delivery URL. The
Function validates its hashed token and expiry before range-streaming the private master for
browser review and Meta ingestion; the underlying GCS object remains private. An administrator
supplies the resulting site-relative MP4 path and caption, watches the complete video, confirms
that its visual
meaning is accurate, then requests a server-validated preview. Preview saves a named local draft
and has no Meta side effect. Drafts can be reopened. Editing a published campaign creates a
separate record linked to its source, preserving the original for audit.
The rejected key-frame-composite draft is not preselected and is not an approved public asset.
Only a fully reviewed native temporal result may later be exported and committed as
`public/ipace-owners-instagram-launch-reel.mp4`.
Publishing requires the unchanged deterministic campaign ID and exact `PUBLISH <digest>` phrase.
The browser uses `POST /api/admin/instagram-preview` for the side-effect-free validation step
and `POST /api/admin/instagram-publish` for the separately confirmed provider call. Both routes
require a server-verified Firebase administrator claim.
`POST /api/admin/instagram-campaign-history` returns the saved Instagram ledger and cached
insights. `POST /api/admin/campaign-summary` supplies the cross-channel Admin-home totals.
The Function reserves the saved ID in the `instagramCampaigns` Firestore collection before
contacting Meta. A completed retry returns the existing media ID; processing or failed records
stop for operator verification rather than risking a duplicate post. Campaign history refreshes
supported Reel views, reach and interaction totals from Meta and caches them for 15 minutes.
The Admin home combines those figures with locally recorded email delivery totals. Facebook
remains labelled as manual outreach with no Page Insights until a separate authenticated Page
integration is deliberately configured.
Veo job state lives separately in `instagramGenerationJobs`, keyed by a hash-derived idempotency
ID. Provider operation names and private GCS object names are server-side records; access tokens,
request credentials and raw delivery tokens are not logged.

The production Function needs `INSTAGRAM_USER_ID`, an explicitly selected supported
`INSTAGRAM_GRAPH_API_VERSION`, and `INSTAGRAM_MEDIA_BASE_URL`. Store the provider token in GCP
Secret Manager; deployment mounts the fixed `instagram-access-token` latest version as
`INSTAGRAM_ACCESS_TOKEN`. Never place the token in repository files,
browser configuration, Firestore, GitHub variables or `functions-env.json`. The account must be
an Instagram professional account with Meta's content-publishing permission. See prompt `20` for
the creative-review boundary and the exact launch-Reel generation contract.
OpenTofu creates the `instagram-access-token` secret container and grants only the Function runtime
access, but deliberately does not create a secret version: token bytes must never enter tfvars or
OpenTofu state. Add a version from secure operator input, then set
`instagram_publishing_enabled`, `instagram_user_id`, and `instagram_graph_api_version` and reapply
the environment so GitHub receives only the non-secret account configuration.
For Instagram Login, provision an OAuth user token for the Professional account with
`instagram_business_basic`, `instagram_business_content_publish`, and
`instagram_business_manage_insights`. The Meta app ID and app
secret are needed only for an automated OAuth connection/exchange flow; they are not publishing
API keys and must not be exposed to the browser.

OpenTofu enables `aiplatform.googleapis.com`, explicitly provisions the managed Vertex AI service
identity, grants it its service-agent role and bucket-scoped object access, grants the dedicated
Function runtime `roles/aiplatform.user`, and creates the private, public-access-prevented
`${project_id}-campaign-media` bucket. This avoids relying on first-request service-agent
provisioning. Veo working objects belong under `work/` and expire after the configured 30-day
working retention; approved masters belong under `masters/`, remain private, and are versioned
without that expiry rule. `VEO_MODEL_ID` defaults to `veo-3.1-generate-001` and `VEO_LOCATION`
defaults to `us-central1`, the supported Veo 3.1 processing region. The Function and private media
bucket remain in `europe-west2`, but generation is processed in the US; do not describe this flow
as UK-resident processing. No API key is required because the Function uses its Google runtime
identity. Generation remains a separate asynchronous, admin-reviewed action and must never publish
to Instagram automatically. Failed provider operations retain a safe failure classification and
provider code/status for administrators without returning arbitrary provider messages to browsers.

```bash
make join-reengagement \
  ENV=production \
  RESULTS=/private/tmp/join-reengagement-production-dry-run.csv
```

Use `ARGS='--log-level=debug'` to print each candidate's name, email and submission date. At the
default `info` level, logs contain counts but not personal data. The `0600` results CSV always
contains every extracted Join name, email and submission date, its eligibility status, and the
match reason. A sibling `.manifest.json` file stores the resolved non-secret campaign settings and
counts with the same restricted permissions, making the run reproducible and auditable. Use
`ENV=staging` to run the same
workflow against staging; environment-specific project, database, continue-link and action-link
defaults are selected together.

Review the dry-run results and current eligible count. A live run additionally requires the
Resend sending key in `RESEND_API_KEY`, the configured sender in `RESEND_FROM`, `--send`, an exact
count confirmation, and an interactive typed confirmation. These are the same environment names
used by the deployed app; `RESEND_REPLY_TO` and `RESEND_ASSET_BASE_URL` are read the same way. The
command generates a stable `join-account-verification-<environment>-<UTC date>` campaign ID when
`--campaign-id` is omitted, or accepts an explicit ID for an operator-selected campaign boundary.

The summary reports both raw Auth accounts and canonical Auth identities, exposing duplicate
`+tag`/base-address accounts separately from canonical Auth identities without a corresponding
Join submission. The eligible cohort is the Join set minus only the Join identities actually
matched to Auth by exact email, `+tag` alias, or name.
Auth coverage itself is stricter: names do not satisfy the privacy invariant. Any canonical Auth
email without a canonical Join email makes the command fail after writing the dry-run ledger and
always blocks a live send.

```bash
export RESEND_API_KEY="set-from-your-secure-password-manager"
export RESEND_FROM="I-PACE Owners <members@ipace-owners.org>"
export RESEND_REPLY_TO="contact@ipace-owners.org"
export RESEND_ASSET_BASE_URL="https://ipace-owners.org"

make join-reengagement \
  ENV=production \
  RESULTS=/private/tmp/join-reengagement-production-2026-07.csv \
  ARGS='--send --confirm-count=150 --log-level=debug'
```

Never commit the result CSV or manifest because they contain operational or personal data. The
manifest never contains API keys or other secret values. The command refuses to overwrite either
campaign file, refreshes the complete Auth comparison immediately before confirmation,
rechecks each exact address immediately before sending, creates a fresh time-limited sign-in link
per recipient, uses Resend idempotency keys, paces requests below the default rate limit, and
records delivery status and the Resend message ID incrementally. Re-run dry mode shortly
before any campaign because the eligible count falls as members complete sign-in. Check the Resend
plan's daily quota before sending; a free transactional plan cannot deliver 150 messages in one day.

GitHub Actions automatically deploys trusted-author same-repository PRs to Firebase Hosting preview channels and
deploys `main` to the production Firebase Hosting site. Production deployments are serialized
without cancellation so closely timed merges cannot race Cloud Functions operations.

### SSL and DNS

Firebase Hosting provides managed SSL certificates for connected custom domains. OpenTofu
registers each domain from `firebase_hosting_custom_domains` and outputs its ownership,
hosting and certificate state together with the required DNS changes.

Fasthosts DNS changes are currently manual:

```bash
make deploy-hosting-env ENV=staging
make infra-dns-records ENV=staging

# Add every reported A, TXT, CNAME or other record in Fasthosts Advanced DNS.
# Refresh until ownership, hosting and certificate states become active.
make infra-plan ENV=staging
make infra-dns-records ENV=staging
```

The custom-domain resource deliberately never waits during creation because changing that
provider field later forces destructive replacement. Firebase validates DNS asynchronously;
planning or reading the outputs refreshes its current state without recreating the domain.
Its deletion policy is `PREVENT`, so an accidental replacement or removal fails before the
domain association is removed from state or Firebase.

Repeat for production only after staging is connected. The output combines Firebase Hosting
traffic/ownership records with certificate ACME TXT records. The recommended domains are
`stage.ipace-owners.org` for an optional permanent staging site, `ipace-owners.org` as the
production canonical domain, and `www.ipace-owners.org` as a redirect to the apex. PRs use
their generated Firebase Hosting preview URLs instead. Do not remove or alter existing MX,
SPF, DKIM or DMARC records.

No documented Fasthosts DNS API, RFC 2136 endpoint, or maintained OpenTofu provider was
found, so the configuration deliberately does not automate changes in Fasthosts. Moving
authoritative DNS to Cloud DNS would make the records fully manageable in OpenTofu, but is
not required for Firebase Hosting and would require a careful migration of every DNS record.

### Moving ipace-owners.org to Cloud DNS and Resend

The optional public DNS module creates a parallel zone in ipace-owners-production.
It does not update delegation or change mail providers. Standard Cloud DNS usage
charges start when the zone is created. Keep one authoritative production state.

1. Export the complete Fasthosts zone and inventory aliases, forwards, catch-all
   behaviour, mailbox contents, renewal and DNSSEC delegation. Preserve a verified
   archive of old mail separately. Public DNS lookups alone cannot list every record.
2. In the private production.tfvars, set `public_dns_records` to the reviewed list.
   Use one object per record set, grouping all values of a type at a name. For
   example, the current inbound record alone would be
   `{ name = "ipace-owners.org.", type = "MX", ttl = 3600, rrdatas = ["10 mailserver.livemail.co.uk."] }`.
   Use actual source TTLs and Google record syntax. Preserve web, auth, ACME, staging,
   wildcard, DKIM, SPF, DMARC and delegated records. Exclude provider-managed apex
   SOA and NS. Keep any signed delegation coordinated with DNSSEC key changes.
3. Run `make infra-plan ENV=production` and review all changes. Apply only the
   reviewed plan through the existing production workflow. Verify each record on
   every server in `public_dns_nameservers` against the source servers, including
   all TXT values and long DKIM strings. Continue mirroring changes on both sides.
4. Switch delegation at the registrar only after parity. Keep the old servers
   available through propagation and monitor HTTPS, sign-in, inbound and outgoing
   mail. Restore the old delegation if needed. Do not remove the records variable
   after adoption. The zone has deletion protection.
5. Once delegation is stable, enable Forge for stage.ipace-owners.org in Resend.
   The pinned Resend provider manages the sending domain but has no Forge switch.
   Check the [Forge response](https://resend.com/changelog/activate-forge-api)
   for a CNAME to `send.forge.rmta.net`. If the owner is `mail.stage`, set
   `resend_forge_labels = { staging = "mail" }` in production.tfvars. Use the
   actual single label for each domain. Stop if the target differs. Leave these
   aliases out of public_dns_records. Check that the production plan adds only
   the expected 300-second alias. Apply, check each authoritative server with
   `dig @SERVER mail.stage.ipace-owners.org CNAME +short`, verify Forge in Resend
   and test staging delivery. Repeat for production, retaining the staging entry
   and adding the confirmed production label. Preserve the legacy sending records
   and apex MX. Coordinate any rollback with Resend before removing a verified alias.
6. Separately test Resend Inboxes using forwarding while retaining LiveMail copies.
   Verify team and API key access, especially for staging and data protection.
   Restrict automated access before forwarding real correspondence. Keep support
   and privacy addresses unpublished until individually tested and monitored.
   Reconcile all aliases before enabling domain receiving. Use the exact inbound
   MX supplied by Resend, preserving the separate send subdomain. Restore the
   previous apex MX if delivery fails. Check historical mail and late deliveries
   before retiring LiveMail. Retain registration until an external registrar
   transfer preserving the new delegation is complete.

Run `tofu -chdir=infra/opentofu/env test` after initialisation for offline
mock-provider coverage. Minimum record checks cannot prove complete zone parity.

### Submission storage

Cloud Firestore is the intended canonical source for structured owner data.

Member survey administration and responses use `GET/POST/PUT/DELETE /api/admin/surveys`,
`GET/POST /api/admin/survey-preview`, `GET /api/admin/survey-results`, `GET /api/member/surveys`, and `POST /api/member/survey-response`. All are authenticated with a
Firebase ID token; the admin route additionally requires the administrator claim. Survey
descriptions, CTAs, and option descriptions support a safe Markdown subset; raw HTML is rendered
as text. Each option has a plain-text result name (up to 120 characters) and a separate Markdown
description (up to 2,000 characters); the response UI initially collapses multi-line or overflowing
descriptions behind an accessible “more” control.
The October 2026 “what next?” survey is seeded as an editable, published record only
in staging when `SEED_NEXT_STEPS_SURVEY=true`; the first authenticated member or admin
survey request creates it if absent. Staging responses use the normal survey flow.
Production does not seed the survey, and a response is not legal-representation consent.
Each selected text-enabled option can carry its own 250-character member explanation, which is
never included in aggregate results or disclosed to other members.
The separate admin analysis page shows exact votes, preferred votes and optional-comment
counts per choice and can review those free-text answers with consistently masked
respondent emails and download a CSV restricted to that masked identifier, UTC submission time,
selected option IDs, an optional preferred option ID, and text answers in `option-id: text` form; it never includes full emails, names, Firebase UIDs, or
member/vehicle data.
The linked `/admin/survey-insights/` workflow calls `POST /api/admin/survey-insights` in
bounded, document-ID-ordered pages of 24 responses, classifying comments in model groups
of at most eight with up to three groups in flight, and then calls `POST /api/admin/survey-insights-summary`
after all pages complete. Both require an admin ID token. The first endpoint sends only
comments with common identifiers redacted, the associated selected/preferred option names,
and ephemeral numeric indices to Vertex AI Gemini in `europe-west2` (model and location are
configurable through `SURVEY_AI_MODEL` and `SURVEY_AI_LOCATION`). It verifies one allowed
classification per comment, then returns optional themes, controlled experience-phrase labels
with positive/mixed/negative context, and source-exact anonymous quote candidates tagged with
their survey option and sentiment. The second endpoint summarises checked theme and
sentiment counts and proposes three discussion actions. The administrator reviews and edits
the overview/actions, selects three permitted quotes in each good/bad/ugly category or all
available when fewer than three exist,
and confirms quote permission and de-identification before a PowerPoint file is generated in
the browser. Each good/bad/ugly editorial section has a collapsed selected-quote summary,
its selected count split by numbered survey option, and an expandable editor with option and
sentiment filters, a visible candidate list, case-insensitive text search and an optional
bounded regex search; live colour-coded counts explain missing or extra quotes. An empty
candidate list is explicit and does not prevent deck generation. Transient
429/502/503/504 responses retry the same page; if retries fail, Resume analysis continues
from the last completed page in the current tab. Refreshing before completion starts afresh.
After completion, `GET/POST /api/admin/survey-insight-archive` saves and lists the redacted
AI reports, while `GET/POST /api/admin/survey-insight-deck` saves and downloads generated
PowerPoints as separate versions. Administrators can reopen an analysis, change quotes and
generate another deck without rerunning AI, or re-run AI against the latest survey responses
while retaining earlier dated versions. Firestore holds only archive/deck metadata; private
Cloud Storage holds the report JSON and PPTX. Admin authorization protects list, load,
save and download routes, and the archive is never exposed through public aggregate APIs.
If a model reply omits or duplicates classifications, the Function retries smaller comment
groups with fresh indices. An individual comment that still cannot be classified is counted
as unclassified, excluded from sentiment/theme totals and quote candidates, and disclosed in
the admin review and deck. Transport errors continue to fail the page for retry.
The deck combines exact stored survey option selected, preferred and optional-comment counts
with the overall consent-filtered public vehicle model-year distribution. Model years are not
linked to survey respondents. AI sentiment and phrase tags describe only classified optional
comment entries, not votes or the I-PACE fleet. The editable PowerPoint uses the site palette,
UK-road hero and gold racing laurels around the growth and participation counters. Its Arial
font theme and content layout carry an editable title placeholder, divider and September meeting
footer to newly added slides. It introduces the meeting objective and group origin, shows the
member-facing survey and a labelled fictional response, then two participation counters and
all five choices using the member-results style. A winner callout compares only the three
primary routes; compensation and concerns use the same vote rows as additional requests.
A four-card findings slide keeps the winning route, strongest alternative, compensation and
top comment concern visible without a long AI paragraph. Recurring themes appear as a
concern/option table before three editorial quote slides, each
with up to three permission-checked quotes labelled by option and sentiment. All three quote slides
use the plain “Owner voices” heading, distinguished by colour. Option-level
sentiment bars and single-line controlled theme labels with smaller parenthesised comment
counts distinguish positive, mixed and negative owner experiences under “Experience themes by
survey option.” The deck closes with JLR actions and proposed decisions and dates, including an
owner-facing written update request, without claiming recall causality, JLR agreement or
fleet-wide prevalence.
The primary route with the most selections is called out; preferred votes break a selection tie,
and an exact tie has no single leader. The growth slide cites the About page and official
17 July 2026 launch. It uses the first dated, contact-consenting Join record per canonical
member email from that date for cumulative milestones and the displayed owner total;
pre-launch test registrations are excluded. The published consented vehicle total is shown separately.
The browser generator uses the self-hosted `pptxgenjs` bundle copied by Eleventy from the
locked npm dependency. A local JSZip pass removes orphan slide-master declarations emitted
by that library before download; package integrity and slide bounds are checked with a
synthetic deck. No third-party script host receives report data. Since comments may
still contain names that automatic redaction misses, an administrator must inspect every
selected quote before downloading. The deck is for the private 24 September meeting.
For a multiple-choice survey, administrators choose which options are eligible to be marked as
preferred. A member may optionally mark exactly one selected eligible option as their preferred
outcome; aggregate preference counts are included with the normal option counts.
Administrators can preview any draft in the member response layout and submit a validation-only
test response; it is never stored or included in results. Drafts remain inaccessible through the
member response API until explicitly published.
Surveys are drafted in the admin workspace before being explicitly published. Members browse
published surveys by date (including future and closed surveys); results remain blind while a
survey is open, becoming available after a member responds or to every member once the survey
closes when aggregate results were enabled.

Join submissions, vehicle basics, SoH updates, and service history are handled by routes
behind the single Go `Api` Cloud Function:

- `submit-join` stores membership expressions of interest and consent choices, then sends
  the Firebase passwordless activation link for logged-out users.
- `send-magic-link` is a login-only path for already registered members. It accepts either
  a matching Join submission or an existing Firebase Authentication account before invoking
  the configured Firebase-default or Admin-SDK/Resend delivery path. This lets claim-managed
  staging administrators sign in even when preview data has no copied Join record, while the
  generic browser response continues to conceal registration state.
- When a sign-in link opens without a remembered address, **Finish signing in** asks for the recipient address. This completes the existing link even if the browser blocks local storage, provided Firebase can complete the session. A rejected link restores the fresh-link form. The `email-required` event helps support recognise this step.
- `auth-diagnostics` records only bounded passwordless lifecycle events under an opaque,
  session-scoped support code. The code is carried through the passwordless email-link hand-off
  and attached to every authenticated API request. The shared server authorization guards log
  the traced route, required role, allow/deny decision, and HTTP status, letting support
  correlate a member report without collecting their email address, Firebase token, browser URL,
  or exception text.
- `submit-vehicle-basics` creates or edits an owned vehicle registration slice for signed-in users:
  VIN HMAC / final six characters, registration, country, model year, ownership dates,
  mileage, State of Health, measurement date, measurement mileage, and SoH source.
- `submit-soh` creates or edits a dated State of Health reading after verifying that
  the signed-in member owns the referenced vehicle and any existing reading. Earlier readings are retained for
  degradation analysis.
- `upsert-service-event` adds or edits an owned vehicle's dated service, fault, repair,
  recall, or inspection record after server-side ownership verification. It stores structured
  service-provider references, parts-delay range, goodwill support, and miles driven whilst
  faulty, and derives days to resolution from the event and final-fix dates.
- `update-member-preferences` updates the signed-in member's display name, volunteering choices,
  contact consent and anonymised-analysis consent across their matching Join records. Display
  names are not unique and default to the first part of a saved legal name when left blank.
- `delete-vehicle`, `delete-soh`, and `delete-service-event` require typed `DELETE`
  confirmation, soft-delete only the signed-in member's owned data, and immediately remove
  it from private snapshots and consent-filtered public aggregates. Deleting a vehicle also
  soft-deletes its dependent SoH and service records.
- `member-data` returns only the authenticated member's generated private snapshot after
  Firebase ID-token verification, with `Cache-Control: private, no-store`.
- `member-export` returns that member's account data and submitted experiences as either a
  ZIP of five separate CSV datasets or a six-sheet Excel workbook with summary charts. Exports omit internal identity and
  hash fields, neutralise spreadsheet formulas, and are served with private no-store headers.
  A committed fictional workbook demonstrates the production export format without exposing
  member data. Regenerate it after workbook-layout changes with
  `cd functions/firebase-go && GENERATE_MEMBER_EXPORT_SAMPLE=1 go test ./... -run '^TestGeneratePublicSampleWorkbook$' -count=1`.
- `member/stories` lists member experiences. `member/stories/edit` provides the editor and saves drafts and consented submissions linked to records owned by the member. Member-authored stories use the account's display-name preference; contact and legal names remain private.
  `member/story-upload` and `member/story-upload-complete` provide bounded direct uploads to
  private storage; `member/story-withdraw` removes publication permissions immediately.
- `admin/members` provides server-backed member search. `admin/stories` provides editorial review,
  manual AI suggestions, approval, publication and impact totals.
- `stories` returns only public experience fields and expiring media URLs. `story-event` records
  consent-gated pseudonymous views, engagement, CTA clicks and shares.
- `admin-data` returns Join and vehicle review records only when the Firebase token carries
  an accepted admin claim. It is used only by the Review Queue; other admin pages use the
  minimal `admin/authorize` gate, which verifies the claim without returning review data. Both
  responses are private and non-cacheable.
- `public-stats` serves a cacheable aggregate snapshot. Its registered-member headline is
  refreshed from the complete paginated Firebase Auth user list; vehicle, SoH, and
  service/fault record counts remain consent-filtered and exclude records marked out of
  public reporting. The latest eligible SoH reading per car supplies the mean, median, all tied
  repeated modes and mode frequency; fixed measurement-mileage/model-year/combined cohorts publish
  count, mean and median only with at least ten eligible cars. Approximate median age uses the
  measurement year minus model year, only for groups with ten age estimates.
- Link Home to `/evidence-dashboard/` in both modes. Public v8 shows totals, latest SoH summaries and model-year, service-type and fault-duration counts only for bars with ten distinct consented owners. Count Executive Office contact records individually. Group valid fault-to-final-fix intervals in calendar days (0–6, 7–27, 28–89, 90+). Never infer downtime or charge-cap duration. Keep the SoH distribution, mileage and combined cohorts empty on the public endpoint. Retain model-year SoH estimates for the calculator.
- Link `/admin/evidence-dashboard/` only from Admin. Require verified Firebase admin access for `GET /api/admin/evidence` and private, no-store responses.

Member/account JSON snapshots are regenerated after signed-in Join, vehicle, SoH, and
service-event changes, written to Firestore and optionally Cloud Storage, then served only
through `member-data` after server-side Firebase ID-token verification. If a logged-out Join
has no UID yet, `member-data` builds the snapshot after activation when first needed. Vehicle,
SoH, and service/fault writes also regenerate the anonymised public evidence snapshot in
Cloud Storage.

Members may register more than one I-PACE. The member dashboard uses vehicle tabs and shows
one selected car's SoH graph and service/fault timeline at a time. Service-provider suggestions
come from a generated snapshot of Jaguar UK's official EV-service locator and are searchable
by name, town, postcode, county, or address fragment. Refresh the snapshot with
`make update-service-providers`; members should still confirm current capabilities directly
with the provider.

Set `VIN_PEPPER` as a GCP Secret Manager value and Function environment variable before
collecting VINs. Full VINs are not stored; the Function uses `VIN_PEPPER` to create an HMAC
for deduplication.

### Magic-link delivery troubleshooting

A successful Identity Toolkit response means Firebase accepted the email-link request; it
does not provide mailbox-delivery confirmation. Function logs include a one-way email hash,
masked address, continue host, response size, and whether Firebase echoed the expected email.
They never include the raw address or sign-in link.

If a link does not arrive:

1. Check spam/junk filtering and test a mailbox at a different provider.
2. Confirm the Firebase project is on the intended billing plan and has not reached its
   [Authentication email sending limit](https://firebase.google.com/docs/auth/limits).
   Firebase currently limits email-link sign-in delivery to 5 emails/day on Spark and
   25,000 emails/day on Blaze.
3. Check the Firebase Authentication email template and sender settings.
4. For delivery control, enable the implemented Firebase Admin SDK plus Resend path with the
   documented `RESEND_*` runtime configuration. See
   [Firebase's custom email action link guidance](https://firebase.google.com/docs/auth/admin/email-action-links).

Submitting Join more than once with the same email remains enumeration-safe. Each submission
is retained for review, while Function logs record the previous submission count for that
email hash.

### Admin role assignment

OpenTofu manages the authoritative Firebase administrator set. The shared module always
includes `dan@kanzi.co.uk`; additional administrators are labels mapped to email addresses in
the environment configuration:

```hcl
manage_firebase_admins = true
firebase_admin_users = {
  another_admin = "person@example.org"
}
```

The Google provider has no Firebase Auth user data source. During apply, the tested
`scripts/reconcile-firebase-admins.mjs` bridge lists Identity Platform accounts, resolves each
configured email to its environment-specific UID, preserves unrelated custom claims, grants
`admin: true` to the desired set, and removes only admin access from users no longer listed.
The apply fails rather than silently continuing if a configured account has not completed
Firebase sign-in. Staging and production are reconciled independently. After a claim change,
sign out and request a new magic link so the next ID token contains the current claim.
Signed-in administrators receive one Admin action in the primary desktop controls and one in the
mobile Member section, both linking to the admin dashboard. The dashboard is the directory for
individual admin tools, which are not repeated in shared navigation. These navigation hints use
token claims, while every protected endpoint continues to enforce administrator access
server-side. Every admin route includes a compact, one-line `Admin › current page` breadcrumb;
tool pages link the Admin crumb back to the dashboard and visibly emphasise the current page.
Signed-out mobile headers keep a compact Sign in
action beside the menu toggle as well as the full-width action inside the drawer; both disappear
when authentication succeeds.

Disabling `manage_firebase_admins` stops reconciliation but does not revoke existing claims.
Remove unwanted administrators from the map and apply before disabling management.

---

## Known limitations

The non-secret `MEMBER_FEATURE_ACCESS` JSON object controls Owners’ stories viewing and
member authoring through the single `owners-stories` rule. Staging and production use
`public` so signed-out visitors see Owners’ stories and can read published accounts.
`all` limits viewing to signed-in members. Published media use private, signed links
with random story and media IDs. Keep account IDs and original filenames out of those links.
Generate public inline labels from media type and position. Older editor captions can contain
filenames, so retain those captions only in private records. Authoring and media uploads always require
a signed-in member. `off` disables access. `GET /api/member/features` resolves the rule for
the current visitor. Versioned member callout dismissals are saved
through `GET/POST /api/member/notifications`.

The following features are **not yet implemented** in this version:

- **Full vehicle/evidence submission persistence** — Join submissions, vehicle basics, SoH
  readings, and member service/fault timeline records are structured slices. Detailed recall,
  battery-work, loan car, payment, responsibility, consent-review, and evidence upload fields
  are not yet stored in the GCP model.
- **Evidence document uploads** — A placeholder message explains what will be supported.
  Requires Cloud Storage for files plus Firestore metadata and Functions integration.
- **Admin review workflow** — The review queue can read server-side data for admins, but
  review status updates, exports, and moderation actions are not yet implemented.
- **Legal/privacy review** — The plain-English pages reflect the live service, but still
  require human legal/privacy review before broader collection or a change in organisational
  structure.
- **Later evidence dashboard metrics** — Registered-car and SoH figures are live aggregates.
  Recall, repair, loan-car, warranty, and payment metrics remain unavailable until their
  corresponding form slices are implemented.

---

## Development notes

### CSS

All styles are in `src/assets/css/site.css`. The file is structured as:
reset → design tokens → typography → layout utilities → components → print.

Do not add Tailwind, Bootstrap, or other CSS frameworks.

### JavaScript

Plain vanilla JavaScript, no bundler. The current modules are:

- `main.js` — mobile menu toggle, current-page nav highlighting
- `identity.js` — Firebase Auth email-link and UI state
- `member-auth.js` — authenticated member/admin data loading and account rendering
- `member-features.js` — server-resolved release and role access for member-facing features
- `member-notifications.js` — account-level dismissal of versioned member notices
- `member-profile.js` — editable member contact profile, optional UK address lookup and representation choice

Member contact details use `GET/POST /api/member-profile`. Signed-in members can use
`GET /api/member-address-lookup` for optional address or postcode search when the server has an
`IDEAL_POSTCODES_API_KEY`; all addresses can be entered manually. Administrators can set
the separate identity-verification flag through `POST /api/admin/member-verification`.
The member's representation choice requires a complete UK address and records the
accepted wording version and time, with an append-only choice history under the profile
that does not duplicate contact details. The verification flag is not exposed to members.
Configure the environment's `ideal-postcodes-api-key` Secret Manager version as
the deployment value to enable lookup; without it, manual entry works.
- `member-dashboard.js` — vehicle tabs, SoH history and service/fault editing
- `member-export.js` — authenticated CSV-bundle and Excel-report downloads
- `member-stories.js` — member story drafts, linked evidence, consent and private media uploads
- `story-renderer.js` — shared safe Markdown and media rendering for published stories and editor previews
- `public-member-stories.js` — published stories and consented impact measurement
- `press.js` — public press coverage and private editorial and outreach tools
- `admin-member-stories.js` — admin story list and bulk actions
- `admin-member-story-edit.js` — admin editing, manual AI analysis, approval and publication
- `admin-member-search.js` — server-backed member search by identity, vehicle and preferences
- `admin-traces.js` — admin request references and bug reporting
- `admin-feature-testers.js` — administrator approval of opted-in preview testers

`POST /api/admin/feature-testers` requires an administrator claim and grants or removes the
member-experiences preview role; it preserves unrelated claims and resolves an existing Firebase
account by email when a Join record has no UID.
- `multistep-form.js` — generic multi-step form (data-attribute driven)
- `outreach-assistant.js` — admin-only Facebook search-link and editable reply helper; no retrieval or posting automation
- `instagram-campaigns.js` — admin-only asynchronous Veo generation, full-media review, and
  durable draft/history, insight display, and exact-confirmation Instagram publishing
- `admin-campaign-summary.js` — admin-only email, Instagram, and Facebook capability summary
- `marketing-messages.js` — admin-only marketing-message preview, masked delivery ledger, and exact-confirmation resumable batch delivery
- `public-stats.js` — homepage and evidence-dashboard aggregate rendering
- `public-survey-results.js` — public October survey aggregate chart

Published media is served through one-hour signed bearer URLs, which can be shared until
they expire. Changing access does not invalidate already issued URLs.
- `survey-participation.js` — public September survey participation count, retaining the dated fallback when unavailable

The `survey-reminder-september-2026` and `survey-closing-reminder-september-2026` marketing templates target consented members who have
not submitted the September survey. Preview and each send batch recalculate that audience
and substitute live survey, membership and vehicle-history counts. Its source copy is locked
in the admin form to preserve targeting. The final-week version is restricted to 18–23 September
2026 UTC, and the closing-day version to 22–23 September, while the published survey is live. Existing exact-count confirmation and delivery deduplication apply.
The matching `/updates/survey-final-straight/` and `/updates/survey-closing-tomorrow/` pages
retain dated publication figures when live counts are unavailable. The Updates collection includes both Markdown and Nunjucks posts,
sorted newest first, with a build-level regression test for discoverability.
`GET /api/survey-participation` exposes only the fixed survey's
response total, with 60-second public caching; it never exposes answers or respondent details.
If that production survey ID does not exist in an environment (as in staging), the admin
preview returns `previewOnly: true` with the clearly labelled 19 September publication figures,
no calculated audience and no send confirmation. The UI hides sending, and the send endpoint
still rejects the missing survey. Permission and connectivity failures remain errors.
Both include public social-share links. The email hero is a 1120×630 baseline RGB JPEG
(under 250 KiB), served over HTTPS with responsive sizing and descriptive alternative text.
- `site-mode.js` — launch/full presentation selection

### Adding pages

Add `.md` or `.njk` files to `src/`. Use `layout: page.njk` for standard pages
or `layout: form-page.njk` for form pages (adds `multistep-form.js`).

### Adding updates

Add `.md` files to `src/updates/` with `title`, `date` and `summary` front matter.
Posts appear automatically on `/updates/`.

### Architecture

See `prompts/09-architecture-overview.md` for the intended architecture using Firebase
Auth, Go Cloud Functions, Firestore for structured data, Cloud Storage for files, and
generated JSON snapshots for read-heavy views.

### Copilot PR reviews

Automatic GitHub Copilot code review is enabled with a repository branch ruleset named
`Automatic Copilot code review`. It targets the default branch, requests Copilot review on
pull requests, and reviews new pushes to existing pull requests.

This is configured in GitHub repository settings under **Rules -> Rulesets**. No repository
workflow or external AI provider API key is required.

### Prompt maintenance

Product-generation prompts live in `prompts/`. Every prompt filename must match
`^\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$` (`xx-name.md`) so the project can be rebuilt or
extended in a controlled order:

- `00-original-project-prompt.md` preserves the initial generation prompt.
- The remaining numbered prompts split the product into foundation, design, content,
  identity, forms, evidence dashboard, backend security/storage, architecture, Function
  components, data modelling, member tooling, operations, stakeholder feedback, launch
  readiness, Instagram generation/publishing, and reconstruction requirements.
- `20-instagram-campaign-publishing.md` defines the creative, generation, review, and
  controlled-publishing boundary.
- `22-support-and-tracing.md` covers in-site support and API traces.
- `23-clean-room-reconstruction-contract.md` is the final
  route/API/schema/configuration and acceptance contract for rebuilding the product from
  scratch. It must remain the highest-numbered prompt as more feature prompts are added.

When adding or refining prompts, keep the numeric prefix and make the prompt independently
usable. Keep cross-layer implementation details canonical in
`prompts/09-architecture-overview.md` and exact reconstruction inventories canonical in
`prompts/23-clean-room-reconstruction-contract.md`; feature prompts may repeat only the
details needed to apply them safely.

Keep prompts in sync with implemented behaviour so the project can be recreated from
the prompt set and README alone.

### Reconstruction and documentation checks

The Node test suite includes reconstruction-contract checks that compare the maintained
prompts and README with the route/API inventory, browser JavaScript modules, Firestore
collection names, runtime configuration, and preservation-critical visual assets. These
checks catch structural drift; they do not prove that an agent can reproduce the product
from prose alone.

For a genuine reproducibility test, follow the isolated clean-room procedure in
`prompts/23-clean-room-reconstruction-contract.md`: provide only AGENTS.md, all numbered
prompt files, approved public assets, and separately secured configuration in a new
repository, then run the full acceptance checklist and record every manual intervention.

---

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

## Contributing

This site is maintained by volunteers. If you have skills in web development, data, legal,
or consumer rights and want to help, please [contact us](/contact/) or indicate your interest
when joining the group.

### Quality and testing requirements

- Tests are required for behavioural changes (Functions, Firebase Auth handoff, form submission wiring,
  shared utilities).
- Run `make test` for behavioural changes and ensure all tests pass.
- Run `make build` for every change and ensure the site builds cleanly.
- Pressure-test your changes locally (happy path, error paths, and access-control paths where relevant)
  before opening a PR.

### Pull requests and code review

- All changes must be submitted via pull requests.
- Every PR should include:
  - What changed and why.
  - Which files were modified.
  - How to verify locally.
  - Which tests were added/updated (or why tests were not needed).
- Use Copilot automatic review as a first pass, but require human review before merge.
- Do not merge until `make build` and `make test` pass.

### Commit message conventions

Use semantic commit messages in this format:

`type(scope): description`

Common types:
- `feat` new features or pages
- `fix` bug fixes and validation corrections
- `test` new or updated tests
- `refactor` restructuring without behaviour change
- `docs` documentation and prompt updates
- `style` non-behavioural styling changes
- `chore` dependencies and housekeeping

---

## Licence

Content and code are copyright the I-PACE Owners' Advocacy Group contributors. Manufacturer
and vehicle names are used descriptively; the site does not use Jaguar/JLR logos or badges as
group branding. Committed vehicle artwork is original or generated for this project.

### Private admin service CSV

The Service Event Summary keeps record types, dispute outcomes and service providers in
separate views. Resolution statistics use only records with valid event and final-fix dates,
show that denominator explicitly, and include median alongside average and range so unusually
long cases do not dominate the result without context. Provider rows prefer the stored provider
ID and otherwise merge obvious case, punctuation, postcode and generic Jaguar/JLR wording
variants; the dashboard shows the 20 providers with the most records and leaves record-level
analysis to the private CSV.

The Admin dashboard Service Event Summary offers `Download service CSV` through
`GET /api/admin/service-export`. `admin-service-export.js` sends a Firebase token; the
server requires an admin claim. Export every non-deleted service record across members,
including records outside public consent-filtered aggregates. Output structured service
fields, provider name, title and description. Redact known member names, email addresses,
internal IDs, vehicle registrations/VIN fragments/hashes, and common email, phone, VIN, UK
registration/postcode and URL patterns from text. Dates use months and mileage uses
5,000-mile bands. This CSV supports private admin analysis; automated text redaction is
not a guarantee of anonymity. Never export member/vehicle identifier columns or provider
postcodes. Scan service events once, then batch-read only the related vehicle and member
documents needed for redaction; do not scan every Join and vehicle or make per-user Auth calls.
Responses are private/no-store, spreadsheet formula-safe, and audit logs contain only counts.
The download prevents duplicate clicks and reports failures or a 60-second timeout.

Member Excel exports use worksheet filters and explicit alternating row fills (not
structured tables) to avoid Excelize’s GO-2026-6452 shared-string-reader path. Data,
charts and frozen headers are preserved; the security audit remains enabled.

The mocked story upload browser test runs with `npm run test:e2e:stories` after installing the Playwright Chromium browser. It exercises the editor and upload API handoff without using a member account.

Members can soft-delete an experience after typing DELETE. Deleted experiences are hidden from member lists, exports and public output; administrators can inspect them with the deleted status filter and can soft-delete stories after confirmation.

Home and My Account remain direct links. Use their adjacent controls to open submenus,
or hover on desktop. Home groups About, FAQ and Methodology. My Account
groups Vehicles, Surveys, My story (when enabled) and Sign out. Account actions include
Support (`/support/`) and Add or Edit contact details.

My Account (`/member/account/`) keeps contact details, membership preferences and both
export formats. Its Vehicles button and the signed-in desktop and mobile navigation
link to My I-PACE Data (`/member/dashboard/`). This page groups vehicle details, editing,
deletion, journeys, battery health and history under each vehicle tab. Neither page
shows a survey notice unless a survey is open or upcoming.

## InControl journey impact

The separate `incontrol-journeys` rule in `MEMBER_FEATURE_ACCESS` defaults at deployment
to `all` for signed-in members only. Honour explicit overrides. Guests have no calculator
access even when Stories are public. Keep vehicle ownership checks and admin-only reports.
The early-access email still requires a tester role, opt-in and consent.

Under My I-PACE Data, choose a vehicle. The 90% comparison opens automatically for signed-in members. `journey-analysis.js`
combines app CSV batches (up to 300 records each), previously downloaded InControl
JSON arrays and the seven-column InControl format (ID, start date/time, end date/time, two addresses)
locally. That format has no distance or energy measurements.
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
Speed can be cleared.
Without it, exclude days with missing distances from range comparisons while retaining
private records and complete returns. Consumption can estimate missing kWh.
Use the selected car’s latest SoH or an editable estimate from the public SoH snapshot (same-model-year median where at least ten cars reported, otherwise all-model-year median or mean; 95% illustrative fallback). Do not override manual changes or an existing reading. Scale range when new
by SoH once. A real current range already reflects wear. SoH adjustments stay local. Headered
exports can provide Start Date, Start Time, End Date, End Time, Distance (km) or
Distance (miles), and Energy Used (kWh). Dates are day first or ISO. Use 24-hour times.
Pick or drop files in stages. The browser shows time coverage and counts for each
file, merges matching start/end pairs and fills missing readings from overlaps.
Saved journeys are included automatically. Reimport older summary-only exports
once to seed the history. No Jaguar credentials or API access are needed.
The app’s Efficiency field and the portal’s averageEnergyConsumption represent
kWh per 100 miles or km. Multiply by distance in the matching unit and divide by
100. Report regeneration separately. Summaries include recorded trip speed counts
below 20, from 20 to below 45 and at least 45 mph, with equivalent metric labels.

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

Run `node --test test/journey-calculator-reference.test.js` for independent
literal arithmetic examples and the downloadable fictional CSV. The suite checks
all four charge limits, battery health, reserve boundaries, incremental deficits,
unit conversion, incomplete measurements and repeated returns. The expected
numbers are independently checkable and do not establish actual vehicle range
or safety.

`journey-widget.js` compares each trip and each start day's total against the original
range and 90% of that same range, less the daily reserve in both cases. Days between the two
thresholds might need extra charging under a full-start, no-top-up scenario. These are
estimates. The file cannot establish actual charge levels or stops. Trip durations use
the exported local clock times and can be affected by clock changes.

Only explicit saving sends selected fields to `POST /api/member/journeys?history=1`.
GET and DELETE take `vehicleId`. All methods check feature access and ownership.
Private saving keeps up to 30,000 journeys per vehicle. No file, GPS, address,
raw date, time of day or time offset is submitted. Keyed day and journey hashes
match repeat imports. Treat the resulting records as personal data.
The admin dashboard reads aggregate summaries via `GET /api/admin/journeys`.
See prompt 16 for the data contract and [data map](doc/README.md#incontrol-preview).

Optional row field `outing` points to the one-based import index of the first leg
of a linked return. Require a self-referencing first leg and at least two rows.
A contribution may include `returns`, five integers comprising matched comparable
returns and newly affected counts at 40, 20, 10 and zero miles versus 90% charge. Also store optional `arrivalCharge10`: three integers (matched comparable returns, below 10% at 100%, below 10% at 90%). Count only new crossings; percentage reserves are a fraction of each scenario’s usable budget. Keep legacy summaries out of the percentage denominator.
Store optional `distanceFull` with four full-charge top-up counts in descending reserve order.
Show arrival reserve, totals at 100% and 90%, and additional top-ups. Add the corresponding
`returns` difference to each baseline for the capped total. Require both series to be bounded
by the matched total and non-increasing as the reserve falls. Differences may fluctuate.
Require all three comparison arrays together for new contributions.
Each count is independent and bounded by the matched total. Aggregate by distance
source. Individual leg fallback, custom reserve, prices and arrival bands stay local.

Group recurring returns by distance rounded to the nearest 10 miles or km.
Cost uses additional kWh times public minus home price. Charging time is a lower bound.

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

Offer manual entry when a site blocks access. For the analyse action fetch only HTTPS HTML with bounded time, size and redirects. Reject non-public IPv4 answers and pin each HTTPS request to a checked address, repeating validation after redirects. Verify TLS against the publisher hostname. Alternatively accept a supplied excerpt. Use the existing Vertex AI configuration for structured suggestions. Treat source text as untrusted, check contact and mention evidence against it and let an administrator review before saving. Never store source text or send outreach automatically.

In All coverage, group matching reports from newest to oldest. Each group includes its newest publication date and the previous calendar day. Show direct mentions first, then related reporting, keeping newest first within each category. Single-category filters stay chronological.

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

## Concurrent staging previews

Keep the staging deploy job serialised. For both Hosting passes use a staging-only copy of the Hosting config with `run.pinTag` on the Gen 2 function’s backing Cloud Run service `api`. Using `function.pinTag` would require a Firebase Functions codebase, but gcloud deploys this Go service. Refresh after deploying functions so a later PR cannot silently replace the API behind a pinned preview. Older unpinned channels need a redeploy for isolation. The shared database, Auth and storage still belong to staging.

Disable implicit Firebase CLI domain sync on preview deployment. The authorisation script reads every page of Hosting channels, checks the current URL against an unexpired project PR channel, retains other already-authorised live previews and removes stale PR hosts. Keep permanent domains. Feed this same preview set to story upload CORS. If a sign-in request returns 200 without mail, check the staging handoff logs for UNAUTHORIZED_DOMAIN. Never log the email link. Verify concurrent previews after deployment with a previously active hostname and a new one.

### Early-access rollout

After the integrated release passes review, staging checks and production smoke tests,
open `/admin/feature-testers/`, load the complete paginated interest register and
approve all pending opted-in members. Approval rechecks the member's own current
preference and verified, enabled account; existing unrelated claims are preserved.
Unknown accounts and failed approvals are held for manual review. The prepared
Journey Impact Calculator campaign in `/admin/marketing-messages/` is locked and targets only
currently interested, verified, feature-enabled members who consent to group mail.
Preview the live audience, confirm `SEND <count>` and check delivery totals.
No email is sent by deployment or by access approval. Members sign out/in to refresh
claims, use the calculator on their vehicle dashboard, and report feedback in-app.

## Mail addresses and DNS

Keep `contact@ipace-owners.org` for volunteer-read press and personal correspondence. Derive noreply from the verified RESEND_FROM domain for automated sends. Mass mailings omit Reply-To. Sign-in and registration support use RESEND_SUPPORT_REPLY_TO with the existing monitored RESEND_REPLY_TO as fallback. Admin support replies open the operator’s mail client. Choose the monitored sender there.

Provision and test each incoming mailbox at LiveMail before setting the corresponding GitHub variable to true and redeploying. SUPPORT_INBOX_READY_PRODUCTION publishes `support@ipace-owners.org` and routes sign-in replies there. PRIVACY_INBOX_READY_PRODUCTION publishes `dataprotection@ipace-owners.org`. Neither switch changes DNS.

For a future Cloud DNS move, export the complete Fasthosts zone and inventory registrar delegation and DNSSEC first. Build a parallel zone with OpenTofu, retaining LiveMail MX, Resend and Firebase authentication, web and verification records. Compare answers from every new nameserver before changing delegation. Keep the old zone through TTL expiry for rollback. Migrate mail hosting separately.

## Resend SDK

The Functions and re-engagement CLI use the official `github.com/resend/resend-go/v4`
module for sending and paginating sent-email feedback. Pin the release in go.mod and
go.sum. Preserve the per-recipient ledger, idempotency keys, category tags, reply-to
and one-click unsubscribe headers. SDK tests use an in-process transport.

With RESEND_BROADCASTS=preview, staging previews the broadcast layout and permits only TEST to the verified signed-in administrator. Never import contacts or send to a list on staging. With zero eligible recipients use the same test-only controls in production. Keep layout-only previews without send controls when audience data is unavailable.

## Resend unsubscribes

Subscribe the production endpoint to `contact.updated` as well as email events. Verify a signed unsubscribe with a test contact and check the member preference before enabling mailings. Replay missed opt-outs. Contact events have no sender domain. Ignore them outside production, ignore opt-ins and never infer consent. Apply withdrawals atomically to communicationsConsents by email fingerprint and to matching joinSubmissions. Ignore updates older than the recorded choice. Honour current withdrawals when serving cached member preferences, preparing marketing audiences and sending reminders. Keep account access and other consents independent. Retain the segment check before a broadcast.

## Email delivery reports

Verify signed Resend requests at `POST /api/resend/events` against the raw body and the environment’s sending domain. Keep independent event timestamps per email ID in `mailDeliveryEvents`. Set a 30-day Firestore TTL from the latest new event. Retain the address only for delivery issues. Never store message content, sign-in links, tracking URLs or raw server responses. Permanent bounces and complaints set `communicationsConsents.deliveryBlocked` by email fingerprint independently of consent. Exclude blocked addresses from marketing and reminders. Sign-in stays available. Use admin-only `POST /api/admin/mail-report` from Mass mailings to show recent broadcast milestones and searchable issues including sign-in failures. Reporting starts when webhooks are enabled.

Apply the environment’s OpenTofu changes for the TTL, Secret Manager container and runtime access. Register a separate Resend webhook per environment at its stable API origin under /api/resend/events. Filter staging by its sending domain. Production must receive team-wide contact updates. The handler checks the sender domain for email events. Subscribe to email.sent, email.delivered, email.delivery_delayed, email.failed, email.bounced, email.suppressed and email.complained. Only subscribe to email.opened and email.clicked where tracking is already permitted. Keep sign-in tracking disabled. Store the signing secret as a version of `resend-webhook-secret` outside git and state. Set `resend_webhook_enabled = true` in that environment, apply and redeploy to bind `RESEND_WEBHOOK_SECRET`. Verify a signed delivery and replay it to confirm counts stay stable. Replay missed events from Resend. Turning off the flag and redeploying disables ingestion without clearing suppression.

OpenTofu manages the GitHub environment flags when manage_github_actions is enabled. Keep resend_webhook_enabled, support_inbox_ready and privacy_inbox_ready false until tested. The latter two control production publication independently. The local bootstrap reads RESEND_WEBHOOK_SECRET_STAGING or RESEND_WEBHOOK_SECRET_PRODUCTION only for the matching project. Supply these through a private process environment, never tfvars. Provision the version first, then enable the flag. Without managed GitHub environments set RESEND_WEBHOOK_ENABLED_STAGING or RESEND_WEBHOOK_ENABLED_PRODUCTION directly.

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
