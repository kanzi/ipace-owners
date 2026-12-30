---
layout: page.njk
title: Privacy Policy
eyebrow: Privacy
subtitle: "How we handle your data. Plain English, no jargon."
description: "Privacy policy for the I-PACE Owners' Advocacy Group website."
date: Last Modified
---

This notice explains how the I-PACE Owners' Advocacy Group handles personal data on this
website. We will update it when our services or data use materially change.

## Who is responsible for your data

The I-PACE Owners' Advocacy Group is the
controller for personal data submitted through this website.

For privacy questions or requests, email
[{{ mailboxes.privacy }}](mailto:{{ mailboxes.privacy }}).

## Bug reports and feature requests

We store your description, feedback type, replies, timestamps, site area and available sign-in and request
references in a private support inbox. These help administrators investigate problems.
Only the account that opened a member conversation and authorised administrators can read
and reply to it. A saved link alone does not grant access.

If you cannot sign in, you can send a sign-in problem with a reply email address. An
administrator may email you about it. This does not give anyone access to an account or a
conversation. To diagnose sign-in problems we record the site and recognised sign-in paths
with a support reference. We exclude link parameters and sign-in codes from these diagnostics.

## Data we collect

Depending on what you choose to provide, we may collect:

- Your legal or contact name, non-unique public display name, email address, country or region, relationship to an I-PACE, volunteering
  interests, postal address, optional phone number, consent choices, and (if provided) a member's
  willingness to help, interest in discussing a story with the press, and description of relevant
  expertise or experience.
- If this future option is enabled, your registered interest in exploring UK legal options and
  an administrator's separate identity-verification decision.
- Vehicle registration, country, model year, mileage, ownership dates, and the final six
  characters of a VIN.
- **Import from JLR Data Hub** is optional. With your permission our server checks
  the VIN against your vehicle and requests the last 30 days of journeys from JLR.
  It passes times, distance, average speed and energy use to your browser, discards
  coordinates and retains no full VIN or JLR tokens. Each import requires a new
  sign-in flow. You can revoke permission in JLR Data Hub. Saving and sharing
  require separate choices.
- **Save Privately** links InControl journeys to your account and vehicle. If you choose this, we keep
  numbered journeys with duration, charge limit and available distance, average
  speed, energy used and energy regenerated. Keyed hashes let us match overlapping
  exports and group trips by day. We use city or address labels in your browser to
  match return journeys. We store a number linking the legs of each matched return. These records are personal data. Your original
  files and the locations, dates and times in those files stay on your device. We do not save exact trip times, locations or your changeover date.
  We can associate trips with one another and with your car.
  Delete saved journeys or the vehicle to remove these records.
- **Share my results** sends counts of trips, days and top-ups by charge limit,
  whether distances were estimated, and return journey comparisons at fixed reserves.
  We check your sign-in. The shared record contains no account or vehicle ID,
  trip identifiers or individual journeys. Request logs and distinctive totals
  could still identify you. Admins see group totals.
- Optional driving research groups five or more trips by starting country, whether
  the end country differs, season across years and charge limit. We store counts,
  duration and totals for distance, energy used and regenerated, speed, temperature
  and elevation changes where available, plus the latest measured battery health
  in five-point bands. Countries are read locally from address endings. Unknown
  values stay unknown. No coordinates, journey dates or submission date are added
  to the research record. Hosting logs and database metadata can include times.
- Your browser keeps a random private code for each car you share. We receive it
  separately and store its hash to replace or withdraw your counts and any research statistics. Keep a copy
  under **Save options**. Anyone with calculator access and the code
  can change or withdraw your contribution. Use it on a new device to avoid duplicates.
  We can’t recover it from your account. Saving or deleting private records leaves
  shared counts unchanged. Withdraw before deleting your car or account.
- Battery State of Health readings, measurement dates, mileage, and source.
- Service, fault, repair, recall, and inspection records, including notes, campaigns,
  status, service-provider name and postcode, fix duration, courtesy vehicle information,
  parts delays, miles driven whilst faulty, goodwill support, warranty cover, and dispute
  status.
- Member stories, publication permissions, linked evidence records, images and short videos,
  editorial revisions, and optional AI-assisted editorial analysis.
- With permission, a pseudonymous reader identifier and story views, engagement, campaign,
  referral, sharing and call-to-action events. The identifier is not used for advertising.
- Authentication, security, and technical information needed to operate the service,
  including Firebase account identifiers and standard hosting logs such as IP address,
  browser information, request time, and error details.
- Notices you dismiss in the member area, so the same survey or action prompt stays hidden
  on your other signed-in devices. A new version of a notice may appear again.

Full VINs are not stored. If you provide a VIN, the server converts it to a keyed hash for
deduplication and retains only the final six characters for your reference. We do not
currently accept evidence-document uploads.

## Why we use it and our lawful bases

We use personal data only for the purposes described below:

| Purpose | Lawful basis |
|---|---|
| Create and secure your member account; show you your private records; prevent duplicate or abusive submissions; and operate, troubleshoot, and protect the service. | Our legitimate interests in running a safe, reliable owners' group and maintaining an accurate evidence base. |
| Send group updates or campaign messages. | Your consent. You can withdraw it at any time by contacting us. |
| Include eligible records in anonymised aggregate analysis, reports, and public statistics. | Your consent. |
| Publish a submitted member story on this website or use it in third-party media. | Your separate publication consents. |
| Measure which member stories and campaigns lead readers to engage or take action. | Your consent to optional story analytics. |
| Respond to privacy requests and meet applicable legal or regulatory duties. | Legal obligation where one applies; otherwise our legitimate interests in administering the group responsibly. |

Joining and providing vehicle or evidence data is voluntary. The Join form needs your name,
email address, contact choice, and participation acknowledgement to create and administer
membership. Optional information can be left blank, although some member features may then
contain less detail.

## How records are stored and used

Join, vehicle, battery, and service/fault records are stored by server-side Cloud Functions
in private Google Cloud/Firebase data stores. Member snapshots are private and are returned
only after server-side Firebase Authentication checks.

If you consent to anonymised analysis, counts, averages, changes, and distributions may be
published on the evidence dashboard or used in reports and constructive engagement with JLR,
consumer bodies, or the media. We do not publish your legal or contact name, email address, registration,
retained VIN characters, free-text notes, or documents without specific permission.
When you submit a member experience with website permission, we publish the display name saved
in your member preferences alongside it.

For the September member survey, administrators may use Google Cloud's Vertex AI service to
group optional comments by topic and sentiment alongside the outcomes each member selected.
Common contact and vehicle identifiers are removed before comments are sent for analysis.
An administrator reviews the resulting findings. Anonymous quotations are included in a
private meeting deck only where we have specific permission and have checked the wording for
identifying details. AI classifications do not determine any member's rights or treatment.

We do not use your information for solely automated decisions or profiling that produces
legal or similarly significant effects.

### Press coverage

We publish links, bylines and summaries of relevant reporting. We keep professional contact details and outreach notes in the admin workspace. When an administrator requests an AI draft, Google Vertex AI processes the article text or a supplied excerpt. We do not save the source text in the press register.

## Who processes or receives data

We use service providers to operate the site:

- **Google Cloud and Firebase** provide hosting, authentication, Cloud Functions, structured
  storage, logs, and security services.
- **Resend** processes email addresses and delivery information when it sends sign-in links
  or consented group emails. For mass mailings we share eligible email addresses with Resend Contacts to manage delivery and unsubscribes. We do not upload names or vehicle details to the mailing list. When you unsubscribe through Resend, we use your email address to turn off group emails in your member preferences. You can still request a sign-in link. Administrators can see delivery problems, including the affected address and whether the email was a sign-in link. We schedule delivery records for deletion 30 days after the last new event. We keep a separate block against an email fingerprint after a permanent bounce or spam complaint to prevent further marketing.

These providers process data under their own data-protection and security terms. Their
services may involve processing outside the UK. Where UK data-protection law restricts a
transfer, we rely on the provider's applicable transfer safeguards.

We may disclose information if required by law or when necessary to establish, exercise, or
defend legal rights. We do not sell personal data.

## Cookies and browser storage

We do not use advertising cookies. Essential services may use cookies or browser storage,
and optional story analytics use browser storage only after consent:

- Firebase Authentication stores information needed to complete and remember sign-in.
- The cookie/privacy notice stores whether you dismissed it.
- If allowed, a random pseudonymous reader identifier connects story views and actions across
  visits. We do not place it until the reader chooses “Allow story analytics”.
- Hosting infrastructure keeps technical logs needed to provide and protect the site.

Readers can decline optional story analytics and continue to use the site. Clearing site data
resets the pseudonymous identifier and consent choice.

## How long we keep data

We keep membership and submitted vehicle records while the group operates and the records
remain needed for membership administration or the evidence purposes you selected. We delete
or anonymise them when they are no longer needed, when a valid deletion request applies, or
when consent is withdrawn and no other lawful basis requires retention.

Security and hosting logs are kept for the operational periods set by our service providers.
Deleted data may remain temporarily in restricted backups until those backups expire through
their normal retention cycle.

## Exporting your data

Signed-in members can use **Export your data** on the [My Data account page](/member/account/):

- The CSV option creates a ZIP with separate membership, vehicle, SoH-reading, and
  service/fault-history files.
- The Excel option creates a formatted workbook containing the same categories plus summary
  charts where enough data exists.

Exports are generated on demand from your authenticated member snapshot, sent with private
no-store headers, and not retained as public files. Internal account identifiers, email/VIN
hashes, and full VINs are excluded. Your downloaded copy may still contain personal and
vehicle information, so store it securely and take care before sharing it.

The [sample Excel report](/downloads/sample-ipace-owner-data.xlsx) contains fictional data
only.

## Your rights

Depending on the circumstances and lawful basis, you may have rights to:

- Ask for a copy of your personal data.
- Correct inaccurate or incomplete data.
- Ask us to erase or restrict processing of data.
- Object to processing based on legitimate interests.
- Withdraw consent at any time, without affecting earlier lawful use.
- Receive eligible data you provided in a structured, commonly used, machine-readable format.

These rights are not absolute in every situation. Contact us at
[{{ mailboxes.privacy }}](mailto:{{ mailboxes.privacy }}) and we will respond in line with
applicable data-protection law. We may need to verify your identity before acting.

If you are unhappy with our response, you can complain to the
[Information Commissioner's Office](https://ico.org.uk/make-a-complaint/).

## Changes to this policy

We will post material changes on this website and, where appropriate, notify members who have
consented to contact.

*Last updated: 28 July 2026.*
