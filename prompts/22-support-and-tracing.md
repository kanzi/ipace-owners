# Support and tracing

On signed-in admin pages, load `admin-traces.js` before admin requests. Show the latest successful and failed same-origin admin API responses separately with HTTP status, OTel trace ID, Copy ID and Report a bug. Keep the error visible across background successes. Attach the selected trace to the existing support dialog. Never capture request or response bodies, query strings, contact addresses or mailing content in reports.

Use a shared Nunjucks error panel template and a single accessible report dialog on the base layout.
Only sign-in problems may be submitted without authentication. Use a separate sign-in prompt
with a required, editable replyEmail, prefilled from the gate when available. Accept only
create, Sign-in and Bug in this mode. Use a random server document ID and return only a
trace reference. Show unverified addresses in the admin inbox with a manual mailto draft,
no automatic sending, no thread replies and no member lookup. Reject unsafe recipient delimiters and encode each side of the single @ separately. Never disclose account details.

The calculator, Support page and footer offer “Report a bug” to signed-in members.
Ask only what went wrong. Submit kind Bug without a feature suggestion selector.
Keep historical feature requests readable. For member
create, read and reply at POST /api/support send a fresh Firebase token and 32-byte random
hex locator from /support/#. Verify the UID server-side. Scope the Firestore ID to the
SHA-256 digest of `support:v2:<locator>:member:<uid>`. Never fall back to old link-only IDs.
Omit credentials from storage and clear the thread on logout. Keep legacy reports admin-only.
Display messages and URLs as text. Preserve the incident trace or use the submission span ID.
Never attach journey data, exception text or sign-in links.

Reject untrusted or missing origins, unknown fields, honeypots, blank or over-1000-character
messages, obvious sign-in credentials and bodies over 8 KiB. Limit creates to 30 per minute
across the site via transactional minute buckets. Do not collect IP addresses for the limiter.

Add Support to the dashboard. At /admin/support/ use a fresh Firebase ID token and verify the
admin role server-side at POST /api/admin/support for list, reply, close and reopen. Page through
20 most recently updated conversations at a time. Display reports as plain text with support
references and an IAM-protected Cloud Trace link. Never treat a reporter as a verified member.
Use private, no-store responses. Store supportTickets fields memberThread, replyEmail, area, kind, traceId, authTrace, updated,
status, version, messages (author, text, at) in Firestore. Serialize updates with transactions and
matching version. Reporter replies set Open, staff replies set Replied. Closed conversations
stay read-only until reopened. Cap threads at 100 messages. No automatic email or publishing side effects.

Instrument the shared Go Api entry point with OpenTelemetry. Extract W3C traceparent first, then
X-Cloud-Trace-Context, otherwise create a trace. Return X-Trace-Id and traceId on JSON errors.
Log error status and route with Cloud Logging trace fields, no private path segments. Use scoped
spans for Firestore Support actions and unary RPCs, Vertex, Instagram, Firebase and Resend HTTP
calls. Respect parent sampling and sample 5% of unparented requests. Use the Google Telemetry
OTLP gRPC endpoint with application default credentials and bounded flush. Provision Cloud Trace
and Telemetry APIs and roles/telemetry.tracesWriter and roles/serviceusage.serviceUsageConsumer on the runtime service account with OpenTofu.
Test access, validation, state transitions, privacy, stale updates, trace precedence and the
complete signed-out reporting and admin reply flow at desktop and mobile widths.
