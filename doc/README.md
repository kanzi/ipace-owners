# What data does the group collect?

This map follows the application code as of 18 December 2026. It describes possible writes, including optional fields and administrator actions. It does not count live records or assert which features are enabled in production. The [InControl preview](#incontrol-preview) is a separate, gated addition.

| Question | Diagram |
|---|---|
| Which identifiers connect a member, car and evidence? | [Membership and vehicles](#membership-and-vehicles) |
| Where do stories, survey answers and attachments go? | [Stories and surveys](#stories-and-surveys) |
| What tracks outreach and consent? | [Communications](#communications) |
| What can leave the private workspace? | [Data flows](#data-flows) |
| What happens to an InControl file? | [InControl preview](#incontrol-preview) |
| What happens when someone deletes a record? | [Deletion](#deletion) |

In the entity diagrams, a circle means optional, a bar means one and a fork means many. Follow the labels in either direction. For example, one vehicle can have zero or many readings. PK marks a document key and FK a logical reference. Firestore does not enforce foreign keys. Boxes use collection names, with selected fields grouped for readability. Nested maps and lists stay inside their parent documents. Firebase Auth and Storage are separate services. UID means the Firebase account identifier. SoH means battery state of health.

## Membership and vehicles

A person can submit Join more than once and can register more than one car. A Join record may have no Firebase UID. Membership preferences include display name, volunteering, expertise, press interest and feature testing. Email fingerprints help match earlier submissions. The form still stores contact information, so these records are identifiable.

### Join and account identity

```mermaid
erDiagram
    firebaseAuth |o--o{ joinSubmissions : "matches by email or UID"
    firebaseAuth ||--o| members : "has account metadata"
    firebaseAuth ||--o{ items : "dismisses notifications"
    firebaseAuth {
        string uid PK
        string email
        boolean emailVerified
        map claims
    }
    joinSubmissions {
        string id PK
        string identityUserId FK "optional"
        string userEmailHash
        map contact "name, email, country"
        map membership "relationship, skills and preferences"
        map consents "contact, legal acknowledgement, anonymised analysis"
        map attribution "optional story, campaign and reader IDs"
        map review
    }
    members {
        string identityUserId PK
        string emailHash
        string displayName
        string country
        string relationship
        timestamp emailVerifiedAt
        boolean emailVerifiedAtInferred
    }
    items {
        string id
        timestamp dismissedAt
    }
```

### Contact and representation

```mermaid
erDiagram
    firebaseAuth ||--o| memberProfiles : "supplies contact details"
    memberProfiles ||--o{ representationChoices : "records decisions"
    firebaseAuth ||--o| memberVerification : "has verification state"
    firebaseAuth ||--o| memberAddressLookupQuota : "uses address search"
    memberProfiles {
        string uid PK
        string name
        string phone
        string postalCode "plus street, city, region and country"
        boolean represent
        string representationVersion
        timestamp representationUpdatedAt
    }
    representationChoices {
        string eventId PK
        boolean represent
        string version
        string wording
        timestamp at
    }
    memberVerification {
        string uid PK
        boolean verified
        string adminUID
        string reason
        timestamp updatedAt
    }
    memberAddressLookupQuota {
        string uid PK
        timestamp windowStartedAt
        int count
    }
```

### Car history and private copies

```mermaid
erDiagram
    firebaseAuth ||--o{ vehicles : owns
    vehicles ||--o| journeySummaries : "gated preview"
    vehicles ||--o{ batteryReadings : "has SoH readings"
    vehicles ||--o{ serviceEvents : "has history"
    firebaseAuth ||--o| memberSnapshots : "has private copy"
    vehicles {
        string id PK
        string identityUserId FK
        string userEmailHash
        map vehicle "identifiers, dates and mileage"
        map battery "latest reading when available"
        map review
    }
    journeySummaries ||--o{ privateJourneys : "ordered pages"
    privateJourneys {
        int page PK
        bytes records "hashes and selected readings"
    }
    journeySummaries {
        string revision
        int pages
        boolean privateOnly
        string keyID
        string vehicleId PK "document key"
    }
    journeyContributions {
        string receiptHash PK
        int dailyReserve "fixed at 10"
        boolean estimated
        list returns
        list arrivalCharge10
        list distanceFull
        list groups
    }
    batteryReadings {
        string id PK
        string vehicleId FK
        string identityUserId FK
        map battery "SoH, date, mileage, source"
        map review
    }
    serviceEvents {
        string id PK
        string vehicleId FK
        string identityUserId FK
        string eventType
        string occurredAt
        string description
        list campaigns
        string jlrCaseReference
        map review
    }
    memberSnapshots {
        string identityUserId PK
        string email
        timestamp generatedAt
        list joinRecords
        list vehicleRecords
        list batteryReadings
        list serviceEvents
    }
```

- The profile history lives at `memberProfiles/{uid}/representationChoices/{eventId}`. Changing identifying details can reset verification. Verification of a profile and verification of an email are separate.
- Notification dismissals live at `memberNotificationDismissals/{uid}/items/{docId}`. The parent path need not hold its own document. Approval for preview features is an Auth claim, separate from the preference to volunteer.
- A submitted VIN is normalised and hashed with a server secret. The stored last six characters and registration can still identify a car. Service records can also contain title, dates, mileage, garage details, fault mileage, repairs, delays, courtesy car, warranty, goodwill, dispute and executive-office correspondence outcomes.

[Record definitions](../functions/firebase-go/models.go) · [Profile and verification](../functions/firebase-go/member_profile.go) · [Notifications](../functions/firebase-go/member_notifications.go) · [Service records](../functions/firebase-go/service_events.go)

## Stories and surveys

### Story authors and readers

```mermaid
erDiagram
    firebaseAuth ||--o{ memberStories : authors
    vehicles |o--o{ memberStories : "optional evidence"
    memberStories ||--o{ storyImpactEvents : "attributed activity"
    memberStories {
        string id PK
        string identityUserId FK
        string contactName
        string contactEmail
        string displayName
        string title
        string bodyMarkdown
        string status
        map consent
        list consentHistory
        list revisions
        map evidence "vehicle, service and SoH links"
        list media "object references and moderation"
        map analysis
        string adminNotes
        string memberMessage
    }
    storyImpactEvents {
        string storyId FK
        string readerId
        string event
        string campaign
        string path
        string referrer
        timestamp createdAt
    }
```

### Responses and analysis

```mermaid
erDiagram
    surveys ||--o{ responses : receives
    firebaseAuth ||--o{ responses : answers
    surveys ||--o| metadata : "holds aggregate"
    surveys ||--o{ insightAnalyses : "archives reports"
    insightAnalyses ||--o{ decks : "supports presentations"
    surveys {
        string id PK
        string question
        list options
        string status
        boolean showResults
    }
    responses {
        string uid PK "within survey"
        list optionIds
        map textByOption
        string preferredOptionId
        timestamp updatedAt
    }
    metadata {
        string id PK "aggregate"
        map counts
        map preferredCounts
        map textCounts
        int total
    }
    insightAnalyses {
        string id PK
        string surveyId FK
        int responseCount
        int commentCount
        timestamp createdAt
    }
    decks {
        string id PK
        list quoteIndexes
        string overview
        list actions
    }
```

Each survey has subcollections `responses`, `metadata` and `insightAnalyses`. Each analysis can have `decks`. A new answer from the same UID replaces the response for that survey. Free text can identify the respondent. Reports and decks have private Storage objects alongside Firestore metadata.

Story consent covers website use, third-party use, rights and accuracy. When story analytics are allowed, a browser reader ID can connect events to later Join attribution. Treat it as pseudonymous. A reader need not have an account.

[Story records and publication](../functions/firebase-go/member_stories.go) · [Browser analytics](../src/assets/js/public-member-stories.js) · [Survey records](../functions/firebase-go/surveys.go) · [Archives](../functions/firebase-go/survey_insight_archive.go)

## Communications

### Email and delivery feedback

```mermaid
erDiagram
    joinSubmissions }o..o| communicationsConsents : "matches email fingerprint"
    emailCampaigns ||--o{ deliveries : "tracks sends"
    communicationsConsents |o..o{ deliveries : "same email fingerprint"
    communicationsConsents {
        string emailHash PK
        boolean contact
        string source
        timestamp updatedAt
    }
    emailCampaigns {
        string campaignId PK
        string kind
        string subject
        string status
        string sourceCampaignId
    }
    deliveries {
        string emailHash PK "within campaign"
        string status
        string resendId
        timestamp sentAt
    }
    campaignMetadata {
        string id PK "resendDeliveryFeedback"
        timestamp checkedAt
        boolean complete
    }
```

### Social publishing and video generation

These records use independent keys. A media path can be reused across campaigns.

```mermaid
erDiagram
    instagramCampaigns {
        string id PK
        string sourceCampaignId
        string mediaPath
        string caption
        string mediaId
        string status
        map insights
    }
    instagramGenerationJobs {
        string id PK
        string prompt
        string modelId
        string operationName
        string masterObject
        string status
        string failureCode
    }
```

Marketing preferences and unsubscribes update `communicationsConsents`. An email fingerprint can link records even without the original email. Delivery history lives at `emailCampaigns/{campaignId}/deliveries/{emailHash}`. The feedback cache tracks synchronisation with Resend. Campaign content, generation jobs and social engagement counts are operational records. A generation job can exist without a published post.

[Audience and unsubscribe](../functions/firebase-go/marketing_messages.go) · [Delivery feedback](../functions/firebase-go/email_delivery_feedback.go) · [Instagram](../functions/firebase-go/instagram_campaigns.go) · [Video jobs](../functions/firebase-go/veo_generation.go)

## Data flows

```mermaid
flowchart TD
    B["Browser"] -->|Join and story activity| A["Go API"]
    B -->|Email sign-in| F["Firebase Auth"]
    F -->|ID token via browser| A
    A -->|Authorised writes| D[("Firestore")]
    A -->|Address query or selected ID| P["Ideal Postcodes"]
    A -->|Recipient and email content| R["Resend"]
    D --> M["Member snapshot builder"]
    M --> S[("memberSnapshots and private members/UID.json")]
    S --> G{"API verifies member"}
    G -->|Own records| O["My Data and CSV export"]
    D -->|Eligible records| T["Statistics builder"]
    F -->|Account count| T
    T --> U[("public/stats.json")]
    U --> V["Public totals and distributions"]
    D -->|Survey counts| Q["Published survey results"]
    D -->|Approved story fields| H["Published story view"]
    A -->|Story uploads| W[("Private media bucket")]
    W -->|Signed links| H
    D -->|Admin reports| X["Restricted review and exports"]
```

The diagram shows application-level transfers. Browser storage also supports the email-link handoff, sign-in diagnostics, analytics consent and the optional story reader ID. See [identity.js](../src/assets/js/identity.js) and the [privacy notice](../src/privacy.md).

| Output | Selection and privacy boundary |
|---|---|
| [Member workspace](../functions/firebase-go/main.go) and [CSV bundle](../functions/firebase-go/member_export.go) | Firestore and Storage can both contain a private member snapshot. The bundle also queries the member’s stories. It does not include every collection in this map. |
| [Public evidence](../functions/firebase-go/stats.go) | Joined owners count distinct canonical contact-consenting emails. Registered members count Auth users. Vehicle evidence is filtered by analysis consent and review state. Outputs include SoH and model-year distributions. |
| [Survey results](../functions/firebase-go/public_survey_results.go) | The public route serves counts for the explicitly published, closed next-steps survey. Individual answers and comments stay out of the public totals. |
| [Published stories](../functions/firebase-go/member_stories.go) | The Stories rule determines the audience. Readers see the display name, published text, selected vehicle label and evidence counts, publication date and approved media. Private contact fields and editorial notes stay out. Text, photos and documents can themselves reveal identities. |
| Optional AI and publishing | Story analysis sends title, body and evidence to the model. [Survey analysis](../functions/firebase-go/survey_insights.go) can process comments in Vertex AI. Generated campaign media goes through Veo and Storage. Publishing can send media and captions to Instagram. |

## InControl preview

The `incontrol-journeys` feature defaults to admins, early adopters and approved preview testers. The preference to volunteer does not grant access. The browser processes exported files without a Jaguar login on this site.

```mermaid
sequenceDiagram
    actor Owner
    participant Browser
    participant API as Go API
    participant DB as Firestore
    actor Admin
    Browser->>API: Load after sign-in and feature check
    API->>DB: Verify ownership and load private pages
    API-->>Browser: Saved records, revision and vehicle-specific key
    Owner->>Browser: Select or drop overlapping CSV or JSON exports
    Browser->>Browser: Match times, merge duplicates and link return journeys locally
    Browser-->>Owner: Show range, energy and cost scenarios locally
    opt Owner chooses Save Privately
        Browser->>API: ID token, car, revision, keyed records
        API->>API: Verify sign-in, feature access and schema
        API->>DB: Read vehicle ownership in transaction
        alt Own vehicle
            API->>DB: Check revision, save private pages
            API-->>Browser: Saved records
        else Missing or other vehicle
            API-->>Browser: Unavailable
        end
    end
    opt Owner shares or withdraws independently
        Browser->>API: ID token, private code and counts for sharing
        API->>API: Verify access and schema
        API->>DB: Replace or delete counts by hash of code
    end
    Admin->>API: Request group totals
    API->>API: Verify admin and feature access
    API->>DB: Read contributions only
    API-->>Admin: Separate reported and estimated distance groups
```

| Location | Contents |
|---|---|
| Browser only | Original files, coordinates or addresses if present, trip IDs, timestamps, first limited date, capacity, battery health, reserve and prices. |
| Private `journeySummaries/{vehicleId}/privateJourneys/{page}` | Ordered records with keyed hashes of day and start/end pair, optional numeric return link, capLimit, duration and available metres, speed, energy and regeneration. Up to ten pages of 3,000. |
| Private `journeySummaries/{vehicleId}` | Revision, page count, key identifier and private-only flag. Legacy summaries remain owner-only. |
| `journeyContributions/{receiptHash}` | Counts grouped by numeric charge limit, a fixed daily reserve of 10% and a distance estimation flag. Older counts without this baseline stay out of the report. No owner, vehicle or journey keys. Browser keeps the code per car. Withdraw by code separately before removing the car or account. |
| Admin report | Combined counts by source and charge limit. Small groups can still be revealing. |

Contributions include the matched return count and extra top-up counts at 40, 20, 10 and zero miles of reserve. It cannot locate stops or establish what someone paid. The optional energy scenarios stay in memory. See the [parser](../src/assets/js/journey-analysis.js), [widget](../src/assets/js/journey-widget.js) and [storage and authorisation](../functions/firebase-go/journeys.go).

## Deletion

```mermaid
flowchart LR
    A["Owner removes a record"] --> B{"Record type"}
    B -->|Vehicle| C["Mark car and linked readings and events deleted"]
    B -->|Vehicle| D["Delete summary and private pages in same batch"]
    B -->|Journey summary| E["Delete summary and private pages"]
    B -->|SoH reading| F["Mark deleted and refresh latest battery data"]
    B -->|Service event| G["Mark event deleted"]
    B -->|Story| H["Mark story deleted and remove from public view"]
```

A deletion flag keeps the underlying record. The journey delete removes the current Firestore document. Neither action guarantees erasure of backups, previously downloaded exports, copies of attachments or third-party records. See [member management](../functions/firebase-go/member_management.go) and [story moderation](../functions/firebase-go/member_stories.go).

When changing a write path, check the document key, copies, audience, external recipients and deletion behaviour against this map. Keep examples synthetic.
