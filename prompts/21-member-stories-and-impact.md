# Member experiences, editorial review and impact

Build a member-experience workflow that turns personal experience into consented public advocacy and structured evidence.

## Member submission

- Only authenticated members with a saved name and at least one registered vehicle may submit.
- Use the member's non-unique display-name preference as the attribution while keeping contact and legal names private. If the preference is empty and a legal name is saved, default to its first name. Manage this once in My Data rather than asking for a separate attribution on each experience.
- Use a familiar, limited rich-text editor for bold, italics, lists and blockquotes, and store its 80–20,000 character content as safe Markdown. Do not accept arbitrary web links or HTML. Members may insert only images or videos already uploaded to that experience; store a stable `story-media:` reference in Markdown and render it as the corresponding uploaded media. Validate media references server-side. Do not ask the member for a title; derive an editorial title from the experience and allow admins to refine it.
- Require a linked vehicle, but show a vehicle chooser only when the member has more than one. Keep vehicle and optional evidence links after the main writing and media controls. Allow links to the member's existing service/fault, Executive Office and SoH records. References must be ownership-checked server-side.
- Encourage members to complete missing vehicle and history records so their story strengthens aggregate evidence.
- Accept up to five JPEG/PNG/WebP images and two MP4/QuickTime/WebM short videos, with a combined 500 MB limit. Resize oversized images in the browser before upload. Use a native multiple-file picker that can open device photo libraries or files, and show removable thumbnails before upload.
- Let members insert a selected local image or video into the editor before saving. Provide button controls to move inserted media between adjacent text blocks. Use a temporary browser preview until the upload completes, then replace it with the verified `story-media:` reference in the saved Markdown.
- Provide member and admin story previews of current unsaved edits using the public Markdown and media renderer. Include locally selected and inserted media in member previews without uploading it. Make videos playable at a useful size in editors and previews, and keep playback controls outside image links.
- Admins can select multiple experiences to approve, publish, archive, or soft-delete. Bulk deletion requires typing `DELETE`, preserves recoverable records and appears in the deleted filter.
- Beside every uploaded asset in the admin editor, show its durable, ready-to-paste `story-media:` Markdown reference and a Copy Markdown control; never invite admins to paste the temporary signed media URL.
- Keep uploaded media removable while editing, including media on an already submitted story. Show existing and newly selected media with the same thumbnail card, filename and insert/remove actions; send the retained media IDs when saving so removal persists.
- Preserve the draft ID after its first save and reuse completed uploads on retry; prevent concurrent saves while retaining form fields in the final request, and include newly uploaded media IDs in the final save. Upload media directly to a private Cloud Storage bucket through short-lived, authenticated signed URLs. Verify size and content type before promoting a pending upload.
- The dedicated staging upload test saves one private draft with website, truthfulness and media-copyright confirmations recorded, so an administrator can manually exercise approval and publication. The test itself must never submit or publish that draft.
- Require confirmation that the account is truthful to the member's knowledge and that they own or may supply uploaded media.
- Record separate, versioned permission for publication on this website and for third-party social, press or publisher use. Explain that website publication includes title/link/date catalogue metadata in the public RSS feed; only separate third-party consent permits a short text excerpt in RSS. Do not treat website-only consent as approval to syndicate story prose.

## Review and publication

- Store drafts and submitted stories privately in Firestore.
- Use the lifecycle: draft, submitted, needs-member-clarification, editing, approved and published.
- Admins may edit the title, Markdown and attribution, keep private review notes, and send a separate clarification message visible to the member. Keep the paged admin list at `/admin/member-stories/` and use `/admin/member-stories/edit/?id=<id>` for the separate editorial view. Members see their story list at `/member/stories/` and edit a specific story at `/member/stories/edit/?id=<uuid>`. Members may reopen drafts, submitted/in-progress stories and clarification requests, see the editorial sentiment summary, then resubmit them. Never expose private admin notes or detailed editorial analysis through the member API.
- Retain story, consent and editorial revisions so changes can be audited.
- AI analysis is admin-triggered only. Store the prompt version, model and result. It suggests grammar, structure and keywords, identifies sentiment, claims needing evidence, and possible privacy, safety or defamation concerns. It must preserve the author's language and never publish automatically.
- The Owners’ stories catalogue, story content and signed media URLs use the single `owners-stories` entry in `MEMBER_FEATURE_ACCESS`. Both deployments use `public` for anonymous reading and signed-in member submissions; show public navigation without waiting for authentication. `/api/stories` must enforce the rule before fetching stories or issuing signed URLs and set private no-store caching. `public` permits anonymous viewing; `all` permits signed-in members. Authoring and uploads always require a verified user, including when the rule is `public` or `all`. Signed media URLs are bearer links valid for one hour. Only published, website-consented fields are returned. Never expose member UID, email, private name, review notes or private model analysis.
- Store pending and completed objects under `pending/<storyId>/<mediaId>` and
  `member-stories/<storyId>/<mediaId>` using opaque Firestore identifiers or UUID v4 story IDs. Never include
  a member UID or original filename. Before individual or bulk publication, copy legacy
  owner-keyed attachments to the private opaque location. Both publication routes share
  one transition. Leave the approved record and its references unchanged if any copy fails.
  Test legacy, already migrated and unexpected keys and a failure after a successful copy.
  Fail closed before signing
  unrecognised paths, unpublished, deleted, unconsented or incomplete records. Use generic
  media labels and rebuild every public inline media reference from its validated ID
  and ordinal. Legacy alt text has no reliable provenance. Never compare it with a
  trimmed or shortened filename. Keep the original in private drafts, retain surrounding
  prose and withhold malformed or unknown media references.
- Wait for Firebase's initial identity restoration before resolving and caching feature access, including on public pages and direct story links; the first `identity:ready` event may already contain a signed-in user and is not an `identity:login` event. Recheck feature access on subsequent login.
- Public pages show the member's story with an anonymised summary of the linked evidence and links inviting readers to register or add their own vehicle records.
- Show “Owners’ stories” in both launch and full navigation only to users allowed by the visibility rule; use the same title for the catalogue page and its story context.
- Under the Owners’ stories page header, start each individual article with its headline and byline. Omit a repeated category label and extra top margin.
- Show a short, plain-text first meaningful paragraph on each public story card, omitting media references and formatting markup, and link to the full experience. Render media in place where it is referenced in the story; do not duplicate it below the article. If attachments were not placed in the Markdown, retain them in a collapsed “Additional attached media” disclosure. Keep the public experience grid and the editor wide on desktop, and use the same rounded green action-button treatment for member actions.
- Give each published story a stable `/member-stories/<slug>/` URL, while retaining query-string links as a compatibility path. Firebase Hosting rewrites story paths directly to `/member-stories/index.html`; Eleventy’s development server uses middleware to serve the catalogue page for local slug routes too. Deployment smoke checks both the catalogue and a representative trailing-slash story URL. The client resolves the final path segment against the published story list. Members can see each submission's current review state, clarification message and published date/link.
- The public story share control opens working share actions for Facebook, X, WhatsApp and LinkedIn, plus copy-link actions for Instagram and TikTok and the native device share sheet where supported. Platform actions are tracked as consent-gated share-link clicks; they do not claim that a post was completed.
- The admin story list keeps selection for bulk approval, publication and archive actions; each row links to a separate editorial page. Bulk publication applies the same approval and consent validation as the individual action. Saving an editorial page keeps the admin on that story.
- Call the member submission area “Member experiences” and the public catalogue “Owners’ stories”. Keep explanatory copy compact on mobile, and link directly back to My Data.
- Show a concise “What you can do next” callout on both My Data pages explaining why experiences matter, with a direct “Share your experience” action. Keep it in one horizontal row when desktop space permits and compact on mobile. Repeat that action beside Vehicle history so members can move from recording events to describing their impact.
- Make member callouts reusable, versioned and dismissible. Store dismissals against the authenticated account so they follow the member across devices; use a survey-specific ID so a later survey can appear even when an earlier one was dismissed.
- Include the member's experience text, consent, evidence counts and safe media metadata in both CSV and workbook account exports. Exclude contact details, storage object names, admin notes and AI analysis.

## Impact measurement

- Ask separately for optional story-analytics consent.
- After consent, create a random pseudonymous reader identifier in browser storage and record story views, engagement, CTA clicks and share actions with campaign/referrer and platform context. Admin analysis reports share-link clicks by platform, not confirmed posts or impressions.
- Do not use story analytics for advertising. Do not store raw IP addresses in the analytics record.
- Campaign-specific links should make it possible to compare which story and message led to registrations, survey participation or evidence contributions.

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

Offer RSS 2.0 at `/api/stories.xml` with a visible catalogue link and HTML autodiscovery.
Only when the owners-stories rule is public, load the same publication-safe records as the
public catalogue; never authenticate a feed request or sign media. Emit title, canonical slug link,
stable full-ID story URL as GUID and actual publication time. Use generic on-site invitation text
for website-only consent, or a short escaped first meaningful paragraph for third-party-consented
stories. Exclude every draft, archive, withdrawn, deleted, unconsented, malformed-media or
otherwise non-public record. No bylines, original filenames, media references, contact details,
private evidence or review information. Set private no-store and document reader-side caching.

## Security and infrastructure

- Verify Firebase ID tokens server-side for member APIs and admin claims for editorial APIs.
- Resolve feature access through the features API, allowing an anonymous response only for `public`, and enforce the same rule on the protected feature APIs. Support `public`, `all`, `off`, `admin`, and future Firebase role names. Both environments use public for story viewing. Authoring still requires a verified user.
- Permit `blob:` only for CSP image and media sources so selected local files can be previewed before upload; do not allow blob scripts or a general blob default source.
- Use a dedicated private, versioned member-story media bucket with public access prevention and CORS limited to configured site origins.
- Give the runtime service account object access and self `signBlob` permission for signed URLs; pass its email as the non-secret `STORAGE_SIGNING_SERVICE_ACCOUNT` runtime setting and do not store a signing key.
- Clean abandoned pending uploads automatically. Keep published/original objects private and deliver them through expiring URLs.
- Add tests for eligibility, record ownership, consent gates, media limits, admin authorization, public-field filtering and event validation.

- The opt-in staging sign-in browser journey can also upload a real small MP4 to a dedicated staging member's reusable private draft. It checks the saved reference and signed video retrieval; the member needs a name, display name and story access; the test creates a synthetic staging vehicle if none exists. Require an explicitly configured staging origin, never submit the draft, and document cleanup of detached test objects in the private versioned bucket.

- Let a member soft-delete any owned experience after typing DELETE. Hide it from member lists and exports and from public output, retain it for admin recovery, and provide an admin deleted status filter and a typed-confirmation soft-delete action in the admin review panel. Deleted stories cannot be changed or published through review actions. Guard writes against concurrent changes so a stale edit cannot undo deletion.

### Planned member departure workflow

A member must be able to request departure, with an administrator approving the request before any
permanent deletion. Approved departure must delete all the member's records, including soft-deleted
stories, all generations of story media, profile and representation history, vehicles, SoH and
service records, survey responses, membership and contact records, private snapshots, and the
Firebase Auth account. The implementation must inventory connected providers and backups, prevent
concurrent writes or re-creation during deletion, fail closed and support safe retry of partial work.
Do not describe the request as complete until every applicable store has been addressed. This is a
planned requirement; the account departure workflow has not yet been implemented.

- The admin story list opens a separate full-width review and editing view, with a back control returning to the same filters and page after confirmation if edits are unsaved. Keep selection of table checkboxes separate from opening a story.

- Preserve text and pending media when member data arrives during editing. Ignore older story responses once an editor opens. Clear previews on sign-out.
- Members with existing experiences see their list first and open either an existing experience or a new one in a separate editor; members without experiences start directly in the editor. Provide a back control to the list, confirm before discarding unsaved member edits, and preserve the separate admin review view.

- The opt-in live staging journey reads the redacted example story from the committed test fixture and substitutes committed non-personal image and video fixtures for local paths. Keep the story in one private draft; verify text and media order, preview rendering, upload and save without logging the story or committing the original `docs/no-git` files. Disable smooth scrolling in the browser test for stable media controls and do not retry the live journey inside the ten-minute job, so failures retain actionable diagnostics.

## Member story list and editorial workflow

Extend the member experiences feature so managing stories remains clear as members create and revise several submissions.

## Member routes

- Keep `/member/stories/` as the member's private, feature-gated story list. Show each story's title, status, feedback, sentiment where available, published date/link, and an action to continue editing.
- Put new and existing story forms on `/member/stories/edit/?id=<uuid>`. The edit page contains the editor only and links back to the list.
- Generate a UUID v4 in the browser before creating a story. Keep it in the editor URL and send it with every save and media upload. If the first save response is lost, a retry must update the same Firestore document instead of creating a second story. The API accepts a previously unseen client ID only when it is a valid UUID v4; existing owned stories retain their current edit rules.
- Prevent duplicate submissions while a save is in progress. Keep the form's stable ID on screen after errors.

## Admin routes

- `/admin/member-stories/` is a filterable, sortable, paged list with a small media preview, member, status, and updated time. Label Search, Status, Sort and Sort direction above the controls. Align Apply filters with the input row on desktop and stack full-width controls on phones. Keep bulk approve, publish, and archive actions here. Stack each row on phones so previews leave readable space for the story excerpt.
- Link each item to `/admin/member-stories/edit/?id=<story-id>`. The editorial page uses the existing admin authorization and review API to display the full Markdown source, media, consent, analysis and impact, and supports save, analysis, clarification, approval, publication and archive actions.
- Keep API reads and edits behind the existing administrator claim check. Load the detail page once via `GET /api/admin/stories?id=<story-id>`, including deleted records read-only. Scope event and registration reads to that ID. Fetch impact only for the exact-ID editor, never on list refresh. Guard simultaneous authentication events while loading. On logout or admin identity change, clear list controls, page, selections and editor contents, and ignore stale responses. Remember successful list filters, sort and page in tab storage scoped to the signed-in administrator and clear them on logout. The detail page uses the existing admin API; it must not expose member stories through a public route.

## Media and action controls

- Display pending and uploaded media with the same thumbnail card, with visible button controls for inserting an image/video and removing it.
- Style destructive actions such as remove, withdraw permission and archive with the red danger button treatment. Keep ordinary insert, save and navigation actions on the existing standard button styles.
- Do not override danger-button colours inside story media cards.

## Verification

- Test the two member routes, admin list/editor routes, UUID validation, retry-stable IDs, button classes and admin authorization boundaries.
- Run `make test`, `make build`, `make lint`, `make audit`, plus responsive visual checks for the member list, member editor, admin list and admin editorial page.
