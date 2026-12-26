# Support and tracing

Use a shared Nunjucks error panel template and a single accessible report dialog on the base layout.
Show a concise message, validated copyable reference and “Report a bug” on failed sign-in, member
or administrator verification and Instagram requests. Provide a fallback in the sign-in gate and
footer. Never depend on Firebase sign-in to report a problem. Display the area, auth support code
and failed request trace ID before submission. Offer bug reports and feature requests in the same dialog with a validated feedback kind (legacy missing kind defaults to Bug); provide a contextual Impact calculator area for triggers inside the gated calculator. Collect only a short description. Never attach journey records or files. Never attach
browser state, query strings, account details, screenshots or raw exception text. Send no email.

Generate a random 32-byte hex key in the browser for each new report and give the reporter a
private /support/# link. The fragment stays out of HTTP URLs. Use POST JSON to /api/support
for create, read and reply. Treat the key as a bearer secret. Store only its SHA-256 digest as
the document ID. Never use the digest or a trace ID for public access. Omit internal references
from public responses. Warn users to save the link privately. No account lookup or recovery.
Reject untrusted or missing origins, unknown fields, honeypots, blank or over-1000-character
messages, obvious sign-in credentials and bodies over 8 KiB. Limit creates to 30 per minute
across the site via transactional minute buckets. Do not collect IP addresses for the limiter.

Add Support to the dashboard. At /admin/support/ use a fresh Firebase ID token and verify the
admin role server-side at POST /api/admin/support for list, reply, close and reopen. Page through
20 most recently updated conversations at a time. Display reports as plain text with support
references and an IAM-protected Cloud Trace link. Never treat a reporter as a verified member.
Use private, no-store responses. Store supportTickets fields area, kind, traceId, authTrace, updated,
status, version, messages (author, text, at) in Firestore. Serialize updates with transactions and
matching version. Reporter replies set Open, staff replies set Replied. Closed conversations
stay read-only until reopened. Cap threads at 100 messages. No sending or publishing side effects.

Instrument the shared Go Api entry point with OpenTelemetry. Extract W3C traceparent first, then
X-Cloud-Trace-Context, otherwise create a trace. Return X-Trace-Id and traceId on JSON errors.
Log error status and route with Cloud Logging trace fields, no private path segments. Use scoped
spans for Firestore Support actions and unary RPCs, Vertex, Instagram, Firebase and Resend HTTP
calls. Respect parent sampling and sample 5% of unparented requests. Use the Google Telemetry
OTLP gRPC endpoint with application default credentials and bounded flush. Provision Cloud Trace
and Telemetry APIs and roles/telemetry.tracesWriter and roles/serviceusage.serviceUsageConsumer on the runtime service account with OpenTofu.
Test access, validation, state transitions, privacy, stale updates, trace precedence and the
complete signed-out reporting and admin reply flow at desktop and mobile widths.
