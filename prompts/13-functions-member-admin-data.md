# Member and Admin Data Functions Prompt

Use this prompt when changing:

- `functions/firebase-go` `MemberData` or `AdminData`
- `src/assets/js/member-auth.js`
- member dashboard/member/account/admin review queue data rendering

## Goal

Serve private member/account snapshots and admin review data only through server-verified
Go Cloud Functions. Do not rely on client-side gating for private data access.

## Current flow

- `member-auth.js` loads on pages with `[data-auth-container]` or `[data-admin-container]`.
- For member pages, it fetches `GET /api/member-data`.
- For the Review Queue, it fetches `GET /api/admin-data`.
- Other admin pages fetch `GET /api/admin/authorize`, a minimal successful response of
  `{ "authorized": true }` that proves the Firebase admin claim without returning review data.
- Content is hidden by default and is revealed only after the relevant Function returns 200.
- The browser waits for Firebase identity resolution, including incoming magic-link completion,
  before the first request. A signed-in member or administrator gets one forced token-refresh retry
  for an initial 401; network/service failures show a retryable verification error rather than the
  login gate. Member and administrator verification flows are independently serialised.
- Login/admin gates remain visible for a confirmed 401 or 403 response.
- Firestore is canonical. Member/account pages should be served from a private generated
  JSON snapshot regenerated during signed-in Join, vehicle add/update, SoH, and service-event
  flows. Logged-out Join cannot generate a UID-keyed member snapshot before activation.
- `MemberData` should read the private generated snapshot first, then regenerate it from
  Firestore if missing.

## MemberData

- Requires a valid Firebase ID token.
- Returns only the authenticated user's own private member/account snapshot.
- Sets `Cache-Control: private, no-store` so browser and intermediary caches never retain it.
- The snapshot may include Join information, zero or more vehicles, append-only SoH readings,
  and editable service/fault records.
- Do not serve member snapshots from public static files. Return them only after
  server-side Firebase verification.
- Does not expose admin-only review data to members.

Member responses may include:

- `identityUserId`
- `email`
- `joinRecords`
- `vehicleRecords`
- `batteryReadings`
- `serviceEvents`

## AdminData

- Requires a valid Firebase ID token.
- Requires an `admin` custom claim or `roles` containing `admin`.
- Returns 401 for unauthenticated users.
- Returns 403 for authenticated non-admin users.
- Reads Firestore review records.
- Sets `Cache-Control: private, no-store` because review data contains member PII.
- Returns Join and vehicle-basics records for review. The current admin response does not
  return the `members`, battery-reading, or service-event collections.
- Admin responses may include review state and `userEmailHash`.

## AdminAuthorize

- Requires the same valid Firebase ID token and accepted admin claim as `AdminData`.
- Returns only `{ "authorized": true }`, with `Cache-Control: private, no-store`.
- Use it for every admin page except the Review Queue. Frontend gating must never be used as
  the data-access control; individual admin APIs still verify the claim themselves.

## Browser rendering

`member-auth.js` populates shared account fields and dispatches a `member:data` event so the
dashboard workspace can render server-verified data. Browser rendering may populate:

- `[data-active-vehicle]`
- `[data-preferences-container]`
- `[data-admin-stats]`
- `[data-admin-join-table]`
- `[data-admin-vehicle-table]`
- `[data-vehicle-workspace]`

Rendering must not leak private data before a successful Function response. Avoid placing
private data directly in static HTML.

## Tests

Required coverage:

- Member endpoint rejects unauthenticated users.
- Member endpoint returns only the current user's records.
- Member endpoint supports multiple vehicle records for one user.
- Account keeps membership, preferences and export controls. My I-PACE Data renders
  vehicle details and edit/delete panels for the selected vehicle alongside SoH and service history.
- Member endpoint can serve the private generated snapshot without scanning canonical
  records on every page load.
- Admin endpoint rejects unauthenticated users.
- Admin endpoint rejects authenticated non-admin users.
- Admin endpoint returns review-capable records for admin users.
- Disallowed origins are rejected before storage reads.

## Validation

- Run `make test`.
- Run `make build`.
- Run `GOCACHE=/tmp/ipace-owners-go-build make test-go` or `go test ./...` in `functions/firebase-go`.

## Public RSS feeds

Offer RSS 2.0 links and HTML autodiscovery on Updates and In the press.
Eleventy builds `/updates/rss.xml` from the newest-first updates collection.
Exclude drafts, noindex posts and full-only content in launch mode. Firebase serves
the XML as application/rss+xml. GET `/api/press.xml` uses the same validated,
published articles as the public press API and links directly to publishers.
Link this public feed from the admin press toolbar. Never include drafts, contacts,
notes or outreach status. Use absolute links as stable GUIDs, escaped summaries
and UTC publication dates. No additional storage or sign-in is needed.

## In the press

Anonymous visitors can search /in-the-press/ and filter published coverage by explicit group mentions or related reporting. GET `/api/press` returns only the article URL, headline, publication, date, author, summary and mention category, newest first.

At /admin/press/ administrators can add HTTPS links, request an AI draft, review the source, edit details, publish or withdraw coverage and record outreach. The existing Api function verifies admin access for GET and POST `/api/admin/press`. Firestore `pressReferences` overrides the embedded defaults in `functions/firebase-go/press-seed.json`. Keep drafts, contact details, outreach status and outcome notes private.

Offer manual entry when a site blocks access. For the analyse action fetch only HTTPS HTML with bounded time, size and redirects. Reject non-public IPv4 answers and pin each HTTPS request to a checked address, repeating validation after redirects. Verify TLS against the publisher hostname. Alternatively accept a supplied excerpt. Use the existing Vertex AI configuration for structured suggestions. Treat source text as untrusted, check contact and mention evidence against it and let an administrator review before saving. Never store source text or send outreach automatically.

## Resend unsubscribes

Subscribe the production endpoint to `contact.updated` as well as email events. Verify a signed unsubscribe with a test contact and check the member preference before enabling mailings. Replay missed opt-outs. Contact events have no sender domain. Ignore them outside production, ignore opt-ins and never infer consent. Apply withdrawals atomically to communicationsConsents by email fingerprint and to matching joinSubmissions. Ignore updates older than the recorded choice. Honour current withdrawals when serving cached member preferences, preparing marketing audiences and sending reminders. Keep account access and other consents independent. Retain the segment check before a broadcast.

## Email delivery reports

Verify signed Resend requests at `POST /api/resend/events` against the raw body and the environment’s sending domain. Keep independent event timestamps per email ID in `mailDeliveryEvents`. Set a 30-day Firestore TTL from the latest new event. Retain the address only for delivery issues. Never store message content, sign-in links, tracking URLs or raw server responses. Permanent bounces and complaints set `communicationsConsents.deliveryBlocked` by email fingerprint independently of consent. Exclude blocked addresses from marketing and reminders. Sign-in stays available. Use admin-only `POST /api/admin/mail-report` from Mass mailings to show recent broadcast milestones and searchable issues including sign-in failures. Reporting starts when webhooks are enabled.
