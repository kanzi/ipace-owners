package ipace

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"html"
	"net/http"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"firebase.google.com/go/v4/auth"
	"github.com/kanzi/ipace-owners/functions/firebase-go/internal/mailroute"
	"github.com/resend/resend-go/v4"
	"google.golang.org/api/iterator"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

const (
	marketingMessageMarkdownMax      = 20000
	marketingMessageBatchSize        = 100
	marketingMessageKind             = "marketing-message"
	postMeetingNextStepsTemplateID   = "post-meeting-next-steps"
	jlrResponseOctoberTemplateID     = "jlr-response-october-2026"
	whatNextOctoberTemplateID        = "what-next-october-2026"
	yearInReviewTemplateID           = "year-in-review-2026"
	journeyImpactMembersID           = "journey-impact-members"
	memberProgressDecemberTemplateID = "member-progress-december-2026"
	memberProgressNovemberTemplateID = "member-progress-november-2026"
	communicationsConsentCollection  = "communicationsConsents"
)

var marketingMessagePlaceholderRegexp = regexp.MustCompile(`\{\{[^}]+\}\}`)

type marketingMessageRequest struct {
	PartialDigest    string `json:"partialDigest,omitempty"`
	NewYearHero      bool   `json:"newYearHero,omitempty"`
	PreviewDigest    string `json:"previewDigest,omitempty"`
	ImportID         string `json:"importId,omitempty"`
	CampaignID       string `json:"campaignId"`
	TemplateID       string `json:"templateId"`
	Name             string `json:"name"`
	Subject          string `json:"subject"`
	Markdown         string `json:"markdown"`
	ExpectedEligible int    `json:"expectedEligible"`
	Confirmation     string `json:"confirmation"`
}

type marketingMessageTemplate struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Description  string `json:"description"`
	Subject      string `json:"subject"`
	Markdown     string `json:"markdown"`
	HeroImage    string `json:"heroImage,omitempty"`
	HeroImageAlt string `json:"heroImageAlt,omitempty"`
}

type marketingMessagePreview struct {
	TestOnly      bool   `json:"testOnly,omitempty"`
	PreviewDigest string `json:"previewDigest,omitempty"`
	PreviewOnly   bool   `json:"previewOnly,omitempty"`
	CampaignID    string `json:"campaignId"`
	Eligible      int    `json:"eligible"`
	Subject       string `json:"subject"`
	HTML          string `json:"html"`
	Text          string `json:"text"`
	Confirmation  string `json:"confirmation"`
	Notice        string `json:"notice"`
}

type marketingMessageSent struct {
	CampaignID  string `json:"campaignId"`
	Eligible    int    `json:"eligible"`
	Sent        int    `json:"sent"`
	Failed      int    `json:"failed"`
	BatchSent   int    `json:"batchSent"`
	BatchFailed int    `json:"batchFailed"`
	Remaining   int    `json:"remaining"`
	Message     string `json:"message"`
}

type marketingMessageDeliveryRequest struct {
	CampaignID string `json:"campaignId"`
	TemplateID string `json:"templateId"`
	Name       string `json:"name"`
	Subject    string `json:"subject"`
	Markdown   string `json:"markdown"`
}
type marketingMessageDelivery struct {
	MaskedRecipient string    `json:"maskedRecipient"`
	Status          string    `json:"status"`
	ResendID        string    `json:"resendId,omitempty"`
	AttemptedAt     time.Time `json:"attemptedAt,omitempty"`
	SentAt          time.Time `json:"sentAt,omitempty"`
}

type marketingMessageRecord struct {
	PartialDigest string    `firestore:"partialDigest,omitempty"`
	Broadcast     bool      `firestore:"broadcast,omitempty"`
	Segment       string    `firestore:"segment,omitempty"`
	ImportID      string    `firestore:"importId,omitempty"`
	Digest        string    `firestore:"digest,omitempty"`
	CampaignID    string    `firestore:"campaignId"`
	Kind          string    `firestore:"kind"`
	TemplateID    string    `firestore:"templateId,omitempty"`
	Name          string    `firestore:"name"`
	Subject       string    `firestore:"subject"`
	Markdown      string    `firestore:"markdown"`
	Eligible      int       `firestore:"eligible"`
	Sent          int       `firestore:"sent"`
	Failed        int       `firestore:"failed"`
	Remaining     int       `firestore:"remaining"`
	BatchCount    int       `firestore:"batchCount"`
	Status        string    `firestore:"status"`
	CreatedAt     time.Time `firestore:"createdAt"`
	UpdatedAt     time.Time `firestore:"updatedAt"`
	LastSentAt    time.Time `firestore:"lastSentAt,omitempty"`
}

type marketingJoinConsent struct {
	Recipient campaignRecipient
	Contact   bool
}

type communicationsConsentRecord struct {
	DeliveryBlocked bool      `firestore:"deliveryBlocked"`
	Contact         bool      `firestore:"contact"`
	Source          string    `firestore:"source"`
	UpdatedAt       time.Time `firestore:"updatedAt"`
}

var marketingMessageAudience = loadMarketingMessageAudience
var marketingVerifiedAudience = loadVerifiedMarketingMessageAudience
var marketingMessageStats = buildPublicStatsSnapshot

func AdminMarketingMessageTemplates(w http.ResponseWriter, r *http.Request) {
	if !adminMarketingMessageRequestAllowed(w, r) {
		return
	}
	templates, err := marketingMessageTemplates(r.Context())
	if err != nil {
		logEvent("admin-marketing-message-templates", "error", "template load failed", map[string]any{"error": err.Error()})
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load marketing message templates"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"templates": templates})
}

func AdminMarketingMessagePreview(w http.ResponseWriter, r *http.Request) {
	if !adminMarketingMessageRequestAllowed(w, r) {
		return
	}
	var input marketingMessageRequest
	if err := decodeJSON(r, &input); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid request body"})
		return
	}
	resolved, err := resolvedMarketingMessage(r.Context(), input)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}
	input = resolved
	preview, err := previewMarketingMessage(r.Context(), input)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}
	preview.HTML = previewHeroHTML(preview.HTML, r.Header.Get("Origin"))
	writeJSON(w, http.StatusOK, preview)
}

func AdminMarketingMessageSend(w http.ResponseWriter, r *http.Request) {
	if !adminMarketingMessageRequestAllowed(w, r) {
		return
	}
	var input marketingMessageRequest
	if err := decodeJSON(r, &input); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid request body"})
		return
	}
	resolved, err := resolvedMarketingMessage(r.Context(), input)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}
	input = resolved
	if err := validateMarketingMessage(input); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}
	audience, err := marketingMessageAudienceFor(r.Context(), input)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not calculate the consented audience"})
		return
	}
	if broadcastTestOnly(len(audience)) {
		handleBroadcast(w, r, input, audience)
		return
	}
	if broadcastEnabled() {
		enabled, err := useBroadcast(r.Context(), input)
		if err != nil {
			writeJSON(w, 503, map[string]any{"error": "Cannot check campaign history."})
			return
		}
		if enabled {
			handleBroadcast(w, r, input, audience)
			return
		}
	}
	if input.Confirmation != fmt.Sprintf("SEND %d", len(audience)) {
		writeJSON(w, http.StatusConflict, map[string]any{"error": "Confirmation did not match; no message was sent.", "eligible": len(audience), "confirmation": fmt.Sprintf("SEND %d", len(audience))})
		return
	}
	if input.ExpectedEligible != len(audience) {
		writeJSON(w, http.StatusConflict, map[string]any{"error": fmt.Sprintf("The consented audience changed from %d to %d. No emails were sent; review and confirm the new count.", input.ExpectedEligible, len(audience)), "eligible": len(audience), "confirmation": fmt.Sprintf("SEND %d", len(audience))})
		return
	}
	sent, err := sendMarketingMessageBatch(r.Context(), input, audience)
	if err != nil {
		logEvent("admin-marketing-message-send", "error", "batch failed", addAuthTrace(map[string]any{
			"campaignId": marketingMessageCampaignID(input),
			"eligible":   len(audience),
			"error":      err.Error(),
		}, r))
		writeJSON(w, http.StatusBadGateway, map[string]any{"error": err.Error()})
		return
	}
	logEvent("admin-marketing-message-send", "info", "batch completed", addAuthTrace(marketingMessageBatchLogFields(sent), r))
	writeJSON(w, http.StatusOK, sent)
}

// marketingMessageBatchLogFields deliberately contains only aggregate delivery
// information. Recipient addresses and provider message IDs belong in the
// admin-only delivery ledger, never the shared Cloud log stream.
func marketingMessageBatchLogFields(sent marketingMessageSent) map[string]any {
	return map[string]any{
		"campaignId":  sent.CampaignID,
		"eligible":    sent.Eligible,
		"batchSent":   sent.BatchSent,
		"batchFailed": sent.BatchFailed,
		"sent":        sent.Sent,
		"failed":      sent.Failed,
		"remaining":   sent.Remaining,
	}
}

func AdminMarketingMessageDeliveries(w http.ResponseWriter, r *http.Request) {
	if !adminMarketingMessageRequestAllowed(w, r) {
		return
	}
	var input marketingMessageDeliveryRequest
	if err := decodeJSON(r, &input); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid request body"})
		return
	}
	if !customCampaignIDRegexp.MatchString(strings.TrimSpace(input.CampaignID)) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Campaign ID is invalid"})
		return
	}
	db, err := firestoreClient(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load delivery records"})
		return
	}
	records, err := matchingMarketingMessageRecords(r.Context(), db, marketingMessageRequest{
		TemplateID: input.TemplateID,
		Name:       input.Name,
		Subject:    input.Subject,
		Markdown:   input.Markdown,
	})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load delivery records"})
		return
	}
	if !containsMarketingMessageRecord(records, input.CampaignID) {
		records = append(records, marketingMessageRecord{CampaignID: input.CampaignID})
	}
	deliveries, err := marketingMessageDeliveryListForRecords(r.Context(), db, records)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load delivery records"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deliveries": deliveries})
}

func adminMarketingMessageRequestAllowed(w http.ResponseWriter, r *http.Request) bool {
	if cors(w, r) || rejectDisallowedOrigin(w, r) {
		return false
	}
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return false
	}
	if err := campaignAuthorize(r.Context(), r); err != nil {
		writeAdminAuthorizationError(w, err)
		return false
	}
	return true
}

func previewMarketingMessage(ctx context.Context, input marketingMessageRequest) (marketingMessagePreview, error) {
	var err error
	input, err = resolvedMarketingMessage(ctx, input)
	if err != nil {
		if isSurveyReminderTemplate(input.TemplateID) && errors.Is(err, errSeptemberSurveyMissing) {
			return surveyReminderLayoutPreview(input)
		}
		return marketingMessagePreview{}, err
	}
	if err := validateMarketingMessage(input); err != nil {
		return marketingMessagePreview{}, err
	}
	audience, err := marketingMessageAudienceFor(ctx, input)
	if err != nil {
		return marketingMessagePreview{}, err
	}
	if broadcastTestOnly(len(audience)) {
		return testBroadcastPreview(input, len(audience)), nil
	}
	if broadcastEnabled() {
		enabled, err := useBroadcast(ctx, input)
		if err != nil {
			return marketingMessagePreview{}, errors.New("Cannot check campaign history.")
		}
		if enabled {
			content, err := broadcastCSV(audience)
			if err != nil {
				return marketingMessagePreview{}, err
			}
			payload := broadcastPayload(input, "")
			return marketingMessagePreview{PreviewDigest: broadcastDigest(input, content), CampaignID: marketingMessageCampaignID(input), Eligible: len(audience), Subject: payload.Subject, HTML: payload.Html, Text: payload.Text, Confirmation: fmt.Sprintf("PREPARE %d", len(audience)), Notice: "Preparing shares email addresses only with Resend. Sending requires a separate confirmation. Everyone receives the same greeting."}, nil
		}
	}
	previewRecipient := campaignRecipient{Name: "Member", Email: "member@example.com"}
	if len(audience) > 0 {
		previewRecipient = audience[0]
	}
	markdown := renderMarketingMessageMarkdown(input.Markdown, previewRecipient)
	previewUnsubscribeURL := "https://ipace-owners.org/api/email-unsubscribe?campaign=preview&token=preview-token"
	notice := fmt.Sprintf("All registered members are included unless they have opted out of group communications. Emails are sent in resumable batches of %d; previewing never sends email.", marketingMessageBatchSize)
	if input.TemplateID == impactEarlyAccessTemplateID {
		notice = "Only currently opted-in, access-enabled, verified members who consent to group email are included. Preferences and access are checked before each batch. Previewing never sends email."
	} else if isSurveyReminderTemplate(input.TemplateID) {
		notice = "Only members eligible for group communications who have not submitted this survey are included. Responses and opt-outs are checked again before each batch; changes require fresh confirmation. Previewing never sends email."
	} else if input.TemplateID == postMeetingNextStepsTemplateID || input.TemplateID == jlrResponseOctoberTemplateID || input.TemplateID == memberProgressNovemberTemplateID {
		notice = fmt.Sprintf("Only communication-consented members with a verified account are included. Verification and opt-outs are checked again before each batch. Emails are sent in resumable batches of %d; previewing never sends email.", marketingMessageBatchSize)
	}
	return marketingMessagePreview{CampaignID: marketingMessageCampaignID(input), Eligible: len(audience), Subject: strings.TrimSpace(input.Subject), HTML: marketingMessageHTML(markdown, input.artworkID(), previewUnsubscribeURL), Text: marketingMessageText(markdown, previewUnsubscribeURL), Confirmation: fmt.Sprintf("SEND %d", len(audience)), Notice: notice}, nil
}

func validateMarketingMessage(input marketingMessageRequest) error {
	if len(strings.TrimSpace(input.Name)) < 3 || len(strings.TrimSpace(input.Name)) > 160 {
		return fmt.Errorf("A message name between 3 and 160 characters is required")
	}
	if len(strings.TrimSpace(input.Subject)) < 3 || len(strings.TrimSpace(input.Subject)) > 200 {
		return fmt.Errorf("A subject between 3 and 200 characters is required")
	}
	if len(strings.TrimSpace(input.Markdown)) == 0 || len(input.Markdown) > marketingMessageMarkdownMax {
		return fmt.Errorf("Message content is required and must be %d characters or fewer", marketingMessageMarkdownMax)
	}
	if err := validateEmailMarkdownLinks(input.Markdown); err != nil {
		return err
	}
	if strings.Contains(input.Subject, "{{") {
		return fmt.Errorf("Personalisation is supported in the message body only")
	}
	for _, token := range marketingMessagePlaceholderRegexp.FindAllString(input.Markdown, -1) {
		if token != "{{firstName}}" {
			return fmt.Errorf("Only {{firstName}} is supported for personalisation")
		}
	}
	return nil
}

func loadMarketingMessageAudience(ctx context.Context) ([]campaignRecipient, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	joins, err := loadMarketingJoinConsents(ctx, db)
	if err != nil {
		return nil, err
	}
	preferences, err := loadCommunicationsConsentRecords(ctx, db)
	if err != nil {
		return nil, err
	}
	authClient, err := firebaseAuth(ctx)
	if err != nil {
		return nil, err
	}
	legacyAccounts, err := loadVerifiedMarketingAccounts(ctx, authClient)
	if err != nil {
		return nil, err
	}
	return marketingAudienceFromSources(joins, legacyAccounts, preferences), nil
}

// This narrower audience is used where a message is expressly intended for members
// who have completed a passwordless sign-in. It retains the same consent and opt-out
// rules as the wider marketing audience.
func loadVerifiedMarketingMessageAudience(ctx context.Context) ([]campaignRecipient, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	joins, err := loadMarketingJoinConsents(ctx, db)
	if err != nil {
		return nil, err
	}
	preferences, err := loadCommunicationsConsentRecords(ctx, db)
	if err != nil {
		return nil, err
	}
	authClient, err := firebaseAuth(ctx)
	if err != nil {
		return nil, err
	}
	verifiedAccounts, err := loadVerifiedMarketingAccounts(ctx, authClient)
	if err != nil {
		return nil, err
	}
	return verifiedMarketingAudienceFromSources(joins, verifiedAccounts, preferences), nil
}

func verifiedMarketingAudienceFromSources(joins map[string]marketingJoinConsent, verifiedAccounts []campaignRecipient, preferences map[string]communicationsConsentRecord) []campaignRecipient {
	verified := map[string]bool{}
	for _, account := range verifiedAccounts {
		if key := canonicalCampaignEmail(account.Email); key != "" {
			verified[key] = true
		}
	}
	complete := marketingAudienceFromSources(joins, verifiedAccounts, preferences)
	result := make([]campaignRecipient, 0, len(complete))
	for _, person := range complete {
		if verified[canonicalCampaignEmail(person.Email)] {
			result = append(result, person)
		}
	}
	return result
}

// Marketing reaches the complete member population. Current Join records provide
// recorded consent, while historic verified Firebase Auth accounts were created only
// through the former required-contact-consent membership journey. An explicit
// withdrawal in either source always wins.
func marketingAudienceFromSources(joins map[string]marketingJoinConsent, legacyAccounts []campaignRecipient, preferences map[string]communicationsConsentRecord) []campaignRecipient {
	result := map[string]campaignRecipient{}
	for key, join := range joins {
		if !join.Contact || !marketingRecipientContactAllowed(join.Recipient.Email, preferences) {
			continue
		}
		result[key] = join.Recipient
	}
	for _, account := range legacyAccounts {
		key := canonicalCampaignEmail(account.Email)
		if key == "" || !marketingRecipientContactAllowed(account.Email, preferences) {
			continue
		}
		if join, exists := joins[key]; exists {
			if !join.Contact || !marketingRecipientContactAllowed(join.Recipient.Email, preferences) {
				continue
			}
			continue
		}
		if _, exists := result[key]; !exists {
			result[key] = account
		}
	}
	audience := make([]campaignRecipient, 0, len(result))
	for _, person := range result {
		audience = append(audience, person)
	}
	sort.Slice(audience, func(i, j int) bool { return audience[i].Email < audience[j].Email })
	return audience
}

func marketingRecipientContactAllowed(email string, preferences map[string]communicationsConsentRecord) bool {
	preference, exists := preferences[emailFingerprint(strings.TrimSpace(email))]
	return !exists || preference.Contact && !preference.DeliveryBlocked
}

func loadMarketingJoinConsents(ctx context.Context, db *firestore.Client) (map[string]marketingJoinConsent, error) {
	result := map[string]marketingJoinConsent{}
	iter := db.Collection("joinSubmissions").Documents(ctx)
	defer iter.Stop()
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			return result, nil
		}
		if err != nil {
			return nil, err
		}
		var row joinRecord
		if err := doc.DataTo(&row); err != nil {
			return nil, err
		}
		email := strings.ToLower(strings.TrimSpace(row.Contact.Email))
		key := canonicalCampaignEmail(email)
		if key == "" {
			continue
		}
		existing, exists := result[key]
		if !row.Consents.Contact {
			result[key] = marketingJoinConsent{Contact: false}
			continue
		}
		if exists && !existing.Contact {
			continue
		}
		if !exists || row.CreatedAt.Before(existing.Recipient.CreatedAt) {
			result[key] = marketingJoinConsent{Recipient: campaignRecipient{Name: strings.TrimSpace(row.Contact.Name), Email: email, CreatedAt: row.CreatedAt}, Contact: true}
		}
	}
}

func loadCommunicationsConsentRecords(ctx context.Context, db *firestore.Client) (map[string]communicationsConsentRecord, error) {
	result := map[string]communicationsConsentRecord{}
	iter := db.Collection(communicationsConsentCollection).Documents(ctx)
	defer iter.Stop()
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			return result, nil
		}
		if err != nil {
			return nil, err
		}
		var record communicationsConsentRecord
		if err := doc.DataTo(&record); err != nil {
			return nil, err
		}
		result[doc.Ref.ID] = record
	}
}

func loadVerifiedMarketingAccounts(ctx context.Context, client *auth.Client) ([]campaignRecipient, error) {
	result := []campaignRecipient{}
	iter := client.Users(ctx, "")
	for {
		user, err := iter.Next()
		if err == iterator.Done {
			return result, nil
		}
		if err != nil {
			return nil, err
		}
		email := strings.ToLower(strings.TrimSpace(user.Email))
		if email == "" || !user.EmailVerified {
			continue
		}
		createdAt := time.Time{}
		if user.UserMetadata != nil && user.UserMetadata.CreationTimestamp > 0 {
			createdAt = time.UnixMilli(user.UserMetadata.CreationTimestamp).UTC()
		}
		result = append(result, campaignRecipient{Name: strings.TrimSpace(user.DisplayName), Email: email, CreatedAt: createdAt})
	}
}

func renderMarketingMessageMarkdown(markdown string, person campaignRecipient) string {
	_, first, _ := splitCampaignMemberName(person.Name)
	if first == "" {
		first = "member"
	}
	return strings.ReplaceAll(markdown, "{{firstName}}", first)
}

// Custom edits leave the prepared campaign and retain only its approved artwork.
// This choice never changes audience selection or resets the delivery ledger.
func (input marketingMessageRequest) artworkID() string {
	if input.TemplateID == "" && input.NewYearHero {
		return yearInReviewTemplateID
	}
	return input.TemplateID
}

var stagingMailOrigin = regexp.MustCompile(`^https://ipace-owners-staging--pr-[0-9]+-[a-z0-9]+[.]web[.]app$`)

// Only layout previews and verified-admin tests may use PR-hosted assets.
func previewHeroHTML(body, origin string) string {
	if !stagingMailOrigin.MatchString(origin) || !firebasePreviewOriginAllowed(origin) {
		return body
	}
	for _, attr := range []string{`src="`, `srcset="`} {
		for _, base := range []string{"https://ipace-owners.org", emailAssetBaseURL("https://ipace-owners.org")} {
			body = strings.ReplaceAll(body, attr+base+"/images/new-year-2027.", attr+origin+"/images/new-year-2027.")
		}
	}
	return body
}

func marketingMessageHTML(markdown, templateID, unsubscribeURL string) string {
	body := markdownToEmailHTML(markdown)
	if isSurveyReminderTemplate(templateID) {
		body = surveyReminderEmailHTML(markdown)
	}
	hero := ""
	if template, ok := marketingMessageTemplateSource(templateID); ok && template.HeroImage != "" {
		base := emailAssetBaseURL(unsubscribeURL)
		hero = `<img src="` + base + template.HeroImage + `" width="640" alt="` + htmlEscape(template.HeroImageAlt) + `" style="display:block;width:100%;max-width:640px;height:auto;border:0;border-radius:10px;margin:0 0 24px;">`
		if template.ID == yearInReviewTemplateID {
			hero = `<picture><source media="(prefers-reduced-motion: no-preference)" type="image/webp" srcset="` + base + `/images/new-year-2027.webp">` + hero + `</picture>`
		}
	}
	return `<!doctype html><html><body style="margin:0;padding:24px;background:#f7f8fb;font-family:Arial,sans-serif;"><main style="max-width:640px;margin:auto;background:#fff;padding:32px;border-radius:12px;">` + hero + body + `<hr style="border:0;border-top:1px solid #dbe3ec;margin:28px 0 16px;"><p style="font-size:13px;color:#4b5563;">You are receiving this because you chose to receive group communications. <a href="` + htmlEscape(unsubscribeURL) + `">Unsubscribe</a>.</p></main></body></html>`
}
func marketingMessageText(markdown, unsubscribeURL string) string {
	return markdownToPlainText(surveyReminderPlainCounters(markdown)) + "\nYou are receiving this because you chose to receive group communications. Unsubscribe: " + unsubscribeURL + "\n"
}

func sendMarketingMessageBatch(ctx context.Context, input marketingMessageRequest, audience []campaignRecipient) (marketingMessageSent, error) {
	if !resendEmailConfigured() {
		return marketingMessageSent{}, fmt.Errorf("email delivery is not configured")
	}
	db, err := firestoreClient(ctx)
	if err != nil {
		return marketingMessageSent{}, err
	}
	record, err := loadOrCreateMarketingMessageRecord(ctx, db, input, len(audience))
	if err != nil {
		return marketingMessageSent{}, err
	}
	if record.Broadcast {
		return marketingMessageSent{}, errors.New("Cannot send a broadcast as individual emails.")
	}
	// A resumed prepared campaign retains its delivery ledger, but each remaining
	// recipient must receive the current server-controlled copy.
	record = currentPreparedMarketingMessageRecord(record, input)
	related, err := matchingMarketingMessageRecords(ctx, db, input)
	if err != nil {
		return marketingMessageSent{}, err
	}
	if !containsMarketingMessageRecord(related, record.CampaignID) {
		related = append(related, record)
	}
	deliveries := map[string]string{}
	for _, relatedRecord := range related {
		relatedDeliveries, err := loadMarketingMessageDeliveries(ctx, db, relatedRecord.CampaignID)
		if err != nil {
			return marketingMessageSent{}, err
		}
		if unrecordedFailures := legacyUnrecordedMarketingMessageFailures(relatedRecord.Failed, relatedDeliveries); unrecordedFailures > 0 {
			// Older campaign versions counted provider failures on the parent
			// record before a recipient delivery ledger existed. Those aggregate
			// counters cannot identify a recipient to suppress safely. The
			// per-recipient ledger is therefore the idempotency authority: retain
			// an aggregate warning for operators, but continue with recipients
			// that have no recorded delivery.
			logEvent("admin-marketing-message-send", "warn", "continuing after legacy unrecorded provider failures", map[string]any{
				"campaignId":         relatedRecord.CampaignID,
				"unrecordedFailures": unrecordedFailures,
			})
		}
		mergeMarketingMessageDeliveries(deliveries, relatedDeliveries)
	}
	batchSent := 0
	batchFailed := 0
	for _, person := range audience {
		fingerprint := campaignEmailFingerprint(person.Email)
		if deliveries[fingerprint] != "" || batchSent+batchFailed >= marketingMessageBatchSize {
			continue
		}
		token := submissionID("unsubscribe")
		unsubscribeURL := marketingUnsubscribeURL(record.CampaignID, token)
		delivery := db.Collection("emailCampaigns").Doc(record.CampaignID).Collection("deliveries").Doc(fingerprint)
		if _, err := delivery.Create(ctx, map[string]any{"status": "attempting", "attemptedAt": firestore.ServerTimestamp, "emailHash": emailFingerprint(person.Email), "unsubscribeTokenHash": marketingUnsubscribeTokenHash(token)}); err != nil {
			if status.Code(err) == codes.AlreadyExists {
				deliveries[fingerprint] = "attempting"
				continue
			}
			return marketingMessageSent{}, fmt.Errorf("could not reserve a recipient safely; no further emails were sent")
		}
		deliveries[fingerprint] = "attempting"
		markdown := renderMarketingMessageMarkdown(record.Markdown, person)
		htmlBody := marketingMessageHTML(markdown, input.artworkID(), unsubscribeURL)
		textBody := marketingMessageText(markdown, unsubscribeURL)
		resendID, err := sendMarketingMessagePayload(ctx, person.Email, record.Subject, htmlBody, textBody, record.CampaignID, unsubscribeURL)
		if err != nil {
			_, _ = delivery.Set(ctx, map[string]any{"status": "failed", "failedAt": firestore.ServerTimestamp, "failure": "provider error"}, firestore.MergeAll)
			deliveries[fingerprint] = "failed"
			batchFailed++
			continue
		}
		_, err = delivery.Set(ctx, map[string]any{"status": "sent", "resendId": resendID, "sentAt": firestore.ServerTimestamp}, firestore.MergeAll)
		if err != nil {
			return marketingMessageSent{}, fmt.Errorf("email delivery is recorded as attempted but its final status could not be saved; it will not be retried automatically")
		}
		deliveries[fingerprint] = "sent"
		batchSent++
		if batchSent+batchFailed < marketingMessageBatchSize {
			time.Sleep(250 * time.Millisecond)
		}
	}
	sentCount, failedCount := countMarketingMessageDeliveries(audience, deliveries)
	record.Sent = sentCount
	record.Failed = failedCount
	record.Remaining = max(0, len(audience)-sentCount-failedCount)
	record.Status = marketingMessageStatus(record.Remaining)
	record.BatchCount++
	record.UpdatedAt = time.Now().UTC()
	if batchSent > 0 {
		record.LastSentAt = record.UpdatedAt
	}
	if _, err := db.Collection("emailCampaigns").Doc(record.CampaignID).Set(ctx, record); err != nil {
		return marketingMessageSent{}, err
	}
	return marketingMessageSent{CampaignID: record.CampaignID, Eligible: len(audience), Sent: sentCount, Failed: failedCount, BatchSent: batchSent, BatchFailed: batchFailed, Remaining: record.Remaining, Message: marketingMessageBatchMessage(batchSent, batchFailed, record.Remaining)}, nil
}

func loadOrCreateMarketingMessageRecord(ctx context.Context, db *firestore.Client, input marketingMessageRequest, eligible int) (marketingMessageRecord, error) {
	id := marketingMessageCampaignID(input)
	doc := db.Collection("emailCampaigns").Doc(id)
	snapshot, err := doc.Get(ctx)
	if err == nil {
		var record marketingMessageRecord
		if err := snapshot.DataTo(&record); err != nil || record.Kind != marketingMessageKind || !marketingMessageRecordsMatch(record, input) {
			return marketingMessageRecord{}, fmt.Errorf("campaign changed; preview again")
		}
		return record, nil
	}
	if status.Code(err) != codes.NotFound {
		return marketingMessageRecord{}, err
	}
	// Earlier versions generated a browser-side campaign ID. Reuse a matching
	// legacy record rather than starting the same content again and risking a
	// third message to recipients already recorded there.
	if legacy, err := matchingMarketingMessageRecords(ctx, db, input); err != nil {
		return marketingMessageRecord{}, err
	} else if len(legacy) > 0 {
		return legacy[0], nil
	}
	now := time.Now().UTC()
	record := marketingMessageRecord{Broadcast: broadcastEnabled(), CampaignID: id, Kind: marketingMessageKind, TemplateID: strings.TrimSpace(input.TemplateID), Name: strings.TrimSpace(input.Name), Subject: strings.TrimSpace(input.Subject), Markdown: input.Markdown, Eligible: eligible, Remaining: eligible, Status: "draft", CreatedAt: now, UpdatedAt: now}
	if _, err := doc.Create(ctx, record); err != nil {
		return marketingMessageRecord{}, err
	}
	return record, nil
}

func matchingMarketingMessageRecords(ctx context.Context, db *firestore.Client, input marketingMessageRequest) ([]marketingMessageRecord, error) {
	iter := db.Collection("emailCampaigns").Where("kind", "==", marketingMessageKind).Documents(ctx)
	defer iter.Stop()
	result := []marketingMessageRecord{}
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			sort.Slice(result, func(i, j int) bool {
				if result[i].CreatedAt.Equal(result[j].CreatedAt) {
					return result[i].CampaignID < result[j].CampaignID
				}
				return result[i].CreatedAt.Before(result[j].CreatedAt)
			})
			return result, nil
		}
		if err != nil {
			return nil, err
		}
		var record marketingMessageRecord
		if err := doc.DataTo(&record); err != nil {
			continue
		}
		if record.CampaignID == "" {
			record.CampaignID = doc.Ref.ID
		}
		if marketingMessageRecordsMatch(record, input) {
			result = append(result, record)
		}
	}
}

func containsMarketingMessageRecord(records []marketingMessageRecord, campaignID string) bool {
	for _, record := range records {
		if record.CampaignID == campaignID {
			return true
		}
	}
	return false
}

func marketingMessageRecordsMatch(record marketingMessageRecord, input marketingMessageRequest) bool {
	if strings.TrimSpace(input.TemplateID) != "" {
		// Source copy and live values can change between batches. A prepared
		// template keeps one delivery ledger for its stable template ID.
		return record.TemplateID == strings.TrimSpace(input.TemplateID)
	}
	return record.Name == strings.TrimSpace(input.Name) &&
		record.Subject == strings.TrimSpace(input.Subject) &&
		record.Markdown == input.Markdown &&
		record.TemplateID == ""
}

func currentPreparedMarketingMessageRecord(record marketingMessageRecord, input marketingMessageRequest) marketingMessageRecord {
	if strings.TrimSpace(input.TemplateID) != "" {
		record.Name = strings.TrimSpace(input.Name)
		record.Subject = strings.TrimSpace(input.Subject)
		record.Markdown = input.Markdown
	}
	return record
}

func loadMarketingMessageDeliveries(ctx context.Context, db *firestore.Client, id string) (map[string]string, error) {
	result := map[string]string{}
	iter := db.Collection("emailCampaigns").Doc(id).Collection("deliveries").Documents(ctx)
	defer iter.Stop()
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			return result, nil
		}
		if err != nil {
			return nil, err
		}
		var delivery struct {
			Status string `firestore:"status"`
		}
		if err := doc.DataTo(&delivery); err == nil && delivery.Status != "" {
			result[doc.Ref.ID] = delivery.Status
		}
	}
}

func countRecordedMarketingMessageFailures(deliveries map[string]string) int {
	failed := 0
	for _, status := range deliveries {
		if status == "failed" || status == "attempting" {
			failed++
		}
	}
	return failed
}

// legacyUnrecordedMarketingMessageFailures identifies aggregate counters left
// by the pre-ledger sender. It is diagnostic only: without a recipient record,
// there is nothing safe or useful to retry or suppress.
func legacyUnrecordedMarketingMessageFailures(aggregateFailures int, deliveries map[string]string) int {
	return max(0, aggregateFailures-countRecordedMarketingMessageFailures(deliveries))
}

func mergeMarketingMessageDeliveries(destination, source map[string]string) {
	for fingerprint, sourceStatus := range source {
		if marketingMessageDeliveryStatusPriority(sourceStatus) > marketingMessageDeliveryStatusPriority(destination[fingerprint]) {
			destination[fingerprint] = sourceStatus
		}
	}
}

func marketingMessageDeliveryStatusPriority(status string) int {
	switch status {
	case "sent":
		return 3
	case "failed":
		return 2
	case "attempting":
		return 1
	default:
		return 0
	}
}

func marketingMessageDeliveryListForRecords(ctx context.Context, db *firestore.Client, records []marketingMessageRecord) ([]marketingMessageDelivery, error) {
	emailByHash := map[string]string{}
	joins := db.Collection("joinSubmissions").Documents(ctx)
	for {
		doc, err := joins.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			joins.Stop()
			return nil, err
		}
		var join struct {
			UserEmailHash string `firestore:"userEmailHash"`
			Contact       struct {
				Email string `firestore:"email"`
			} `firestore:"contact"`
		}
		if doc.DataTo(&join) == nil && join.UserEmailHash != "" && join.Contact.Email != "" {
			emailByHash[join.UserEmailHash] = join.Contact.Email
		}
	}
	joins.Stop()
	byEmailHash := map[string]marketingMessageDelivery{}
	seenCampaigns := map[string]bool{}
	for _, record := range records {
		if record.CampaignID == "" || seenCampaigns[record.CampaignID] {
			continue
		}
		seenCampaigns[record.CampaignID] = true
		iter := db.Collection("emailCampaigns").Doc(record.CampaignID).Collection("deliveries").Documents(ctx)
		for {
			doc, err := iter.Next()
			if err == iterator.Done {
				break
			}
			if err != nil {
				iter.Stop()
				return nil, err
			}
			var row struct {
				Status      string    `firestore:"status"`
				ResendID    string    `firestore:"resendId"`
				EmailHash   string    `firestore:"emailHash"`
				AttemptedAt time.Time `firestore:"attemptedAt"`
				SentAt      time.Time `firestore:"sentAt"`
			}
			if doc.DataTo(&row) != nil || row.Status == "" {
				continue
			}
			key := row.EmailHash
			if key == "" {
				key = doc.Ref.ID
			}
			candidate := marketingMessageDelivery{MaskedRecipient: maskedEmail(emailByHash[row.EmailHash]), Status: row.Status, ResendID: row.ResendID, AttemptedAt: row.AttemptedAt, SentAt: row.SentAt}
			if existing, ok := byEmailHash[key]; !ok || shouldReplaceMarketingMessageDelivery(existing, candidate) {
				byEmailHash[key] = candidate
			}
		}
		iter.Stop()
	}
	result := make([]marketingMessageDelivery, 0, len(byEmailHash))
	for _, delivery := range byEmailHash {
		result = append(result, delivery)
	}
	sortMarketingMessageDeliveriesForDisplay(result)
	return result, nil
}

// sortMarketingMessageDeliveriesForDisplay puts completed sends ahead of entries
// held for review. Within each group, the most recent activity is the useful
// operator view; recipient ordering is only a stable final tie-breaker.
func sortMarketingMessageDeliveriesForDisplay(deliveries []marketingMessageDelivery) {
	sort.Slice(deliveries, func(i, j int) bool {
		left, right := marketingMessageDeliveryDisplayPriority(deliveries[i].Status), marketingMessageDeliveryDisplayPriority(deliveries[j].Status)
		if left != right {
			return left < right
		}
		leftTime := marketingMessageDeliveryActivityAt(deliveries[i])
		rightTime := marketingMessageDeliveryActivityAt(deliveries[j])
		if !leftTime.Equal(rightTime) {
			return leftTime.After(rightTime)
		}
		return deliveries[i].MaskedRecipient < deliveries[j].MaskedRecipient
	})
}

func marketingMessageDeliveryDisplayPriority(status string) int {
	if status == "sent" {
		return 0
	}
	return 1
}

func marketingMessageDeliveryActivityAt(delivery marketingMessageDelivery) time.Time {
	if !delivery.SentAt.IsZero() {
		return delivery.SentAt
	}
	return delivery.AttemptedAt
}

func shouldReplaceMarketingMessageDelivery(existing, candidate marketingMessageDelivery) bool {
	existingPriority := marketingMessageDeliveryStatusPriority(existing.Status)
	candidatePriority := marketingMessageDeliveryStatusPriority(candidate.Status)
	if candidatePriority != existingPriority {
		return candidatePriority > existingPriority
	}
	return candidate.SentAt.After(existing.SentAt) || candidate.AttemptedAt.After(existing.AttemptedAt)
}

func countMarketingMessageDeliveries(audience []campaignRecipient, deliveries map[string]string) (int, int) {
	sent, failed := 0, 0
	for _, person := range audience {
		switch deliveries[campaignEmailFingerprint(person.Email)] {
		case "sent":
			sent++
		case "failed", "attempting":
			failed++
		}
	}
	return sent, failed
}

func marketingMessageStatus(remaining int) string {
	if remaining == 0 {
		return "complete"
	}
	return "sending"
}

func marketingMessageBatchMessage(batchSent, batchFailed, remaining int) string {
	if remaining == 0 {
		if batchFailed > 0 {
			return fmt.Sprintf("The campaign is complete: %d email(s) were sent and %d failed or were left as attempted. Failed recipients are deliberately excluded from automatic retries.", batchSent, batchFailed)
		}
		return "All consented members have now been emailed."
	}
	if batchFailed > 0 {
		return fmt.Sprintf("Sent %d email(s); %d recipient(s) failed and will not be retried automatically. %d remain; confirm again to send the next batch of up to %d.", batchSent, batchFailed, remaining, marketingMessageBatchSize)
	}
	return fmt.Sprintf("Sent %d email(s). %d remain; confirm again to send the next batch of up to %d.", batchSent, remaining, marketingMessageBatchSize)
}

func marketingMessageCampaignID(input marketingMessageRequest) string {
	content := marketingMessageCampaignContent(input)
	sum := sha256.Sum256([]byte(content))
	return "marketing_" + hex.EncodeToString(sum[:])[:24]
}

func marketingMessageCampaignContent(input marketingMessageRequest) string {
	if templateID := strings.TrimSpace(input.TemplateID); templateID != "" {
		if template, ok := marketingMessageTemplateSource(templateID); ok {
			// Use source-controlled template content rather than the rendered copy,
			// whose evidence totals change between previews.
			return strings.Join([]string{"template", template.ID, template.Name, template.Subject, template.Markdown}, "\x00")
		}
	}
	return strings.Join([]string{
		"custom",
		strings.TrimSpace(input.Name),
		strings.TrimSpace(input.Subject),
		input.Markdown,
	}, "\x00")
}
func marketingUnsubscribeTokenHash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
func marketingUnsubscribeURL(campaignID, token string) string {
	return strings.TrimRight(emailAssetBaseURL("https://ipace-owners.org"), "/") + "/api/email-unsubscribe?campaign=" + campaignID + "&token=" + token
}

func sendMarketingMessagePayload(ctx context.Context, email, subject, htmlBody, text, campaignID, unsubscribeURL string) (string, error) {
	request := &resend.SendEmailRequest{From: mailroute.Automated(), To: []string{email}, Subject: subject, Html: htmlBody, Text: text,
		Tags:    []resend.Tag{{Name: "category", Value: marketingMessageKind}, {Name: "campaign_id", Value: campaignID}},
		Headers: map[string]string{"List-Unsubscribe": "<" + unsubscribeURL + ">", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"},
	}

	response, err := newResendEmailClient(strings.TrimSpace(os.Getenv("RESEND_API_KEY"))).Emails.SendWithOptions(ctx, request, &resend.SendEmailOptions{IdempotencyKey: campaignID + "/" + campaignEmailFingerprint(email)})
	if err != nil {
		return "", err
	}
	return response.Id, nil
}

// MarketingMessageUnsubscribe is deliberately unauthenticated: a recipient must be
// able to withdraw communications consent without signing in. The opaque, per-email
// token is stored only as a hash in the campaign delivery ledger.
func MarketingMessageUnsubscribe(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodPost {
		w.Header().Set("Allow", "GET, POST")
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	campaignID := strings.TrimSpace(r.URL.Query().Get("campaign"))
	token := strings.TrimSpace(r.URL.Query().Get("token"))
	if r.Method == http.MethodPost && token == "" {
		var input struct {
			Campaign string `json:"campaign"`
			Token    string `json:"token"`
		}
		if decodeJSON(r, &input) == nil {
			campaignID, token = strings.TrimSpace(input.Campaign), strings.TrimSpace(input.Token)
		}
	}
	if !customCampaignIDRegexp.MatchString(campaignID) || len(token) < 16 {
		marketingUnsubscribeResponse(w, r, http.StatusBadRequest, "This unsubscribe link is invalid or has expired.")
		return
	}
	if r.Method == http.MethodGet {
		marketingUnsubscribeConfirmation(w, campaignID, token)
		return
	}
	db, err := firestoreClient(r.Context())
	if err != nil {
		marketingUnsubscribeResponse(w, r, http.StatusServiceUnavailable, "We could not update your preferences. Please try again shortly.")
		return
	}
	iter := db.Collection("emailCampaigns").Doc(campaignID).Collection("deliveries").Where("unsubscribeTokenHash", "==", marketingUnsubscribeTokenHash(token)).Limit(1).Documents(r.Context())
	doc, err := iter.Next()
	iter.Stop()
	if err != nil {
		marketingUnsubscribeResponse(w, r, http.StatusNotFound, "This unsubscribe link is invalid or has expired.")
		return
	}
	var delivery struct {
		EmailHash string `firestore:"emailHash"`
	}
	if err := doc.DataTo(&delivery); err != nil || delivery.EmailHash == "" {
		marketingUnsubscribeResponse(w, r, http.StatusNotFound, "This unsubscribe link is invalid or has expired.")
		return
	}
	joinIter := db.Collection("joinSubmissions").Where("userEmailHash", "==", delivery.EmailHash).Documents(r.Context())
	for {
		join, err := joinIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			joinIter.Stop()
			marketingUnsubscribeResponse(w, r, http.StatusServiceUnavailable, "We could not update your preferences. Please try again shortly.")
			return
		}
		if _, err := join.Ref.Update(r.Context(), []firestore.Update{{Path: "consents.contact", Value: false}, {Path: "updatedAt", Value: time.Now().UTC()}}); err != nil {
			joinIter.Stop()
			marketingUnsubscribeResponse(w, r, http.StatusServiceUnavailable, "We could not update your preferences. Please try again shortly.")
			return
		}
	}
	joinIter.Stop()
	if _, err := db.Collection(communicationsConsentCollection).Doc(delivery.EmailHash).Set(r.Context(), map[string]any{"contact": false, "source": "unsubscribe", "updatedAt": time.Now().UTC()}, firestore.MergeAll); err != nil {
		marketingUnsubscribeResponse(w, r, http.StatusServiceUnavailable, "We could not update your preferences. Please try again shortly.")
		return
	}
	logEvent("marketing-message-unsubscribe", "info", "communications consent withdrawn", map[string]any{"campaignId": campaignID, "emailHash": delivery.EmailHash})
	marketingUnsubscribeResponse(w, r, http.StatusOK, "You have been unsubscribed from I-PACE Owners group communications.")
}

func marketingUnsubscribeConfirmation(w http.ResponseWriter, campaignID, token string) {
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write([]byte(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Unsubscribe | I-PACE Owners</title></head><body style="margin:0;padding:32px;background:#f7f8fb;font:16px system-ui,-apple-system,sans-serif;color:#111827"><main style="max-width:560px;margin:auto;background:#fff;padding:32px;border-radius:12px"><h1 style="color:#12324a">Stop group emails?</h1><p>This will stop future I-PACE Owners group communications to this email address. You can re-enable them from your member preferences at any time.</p><form method="post" action="/api/email-unsubscribe?campaign=` + htmlEscape(campaignID) + `&amp;token=` + htmlEscape(token) + `"><button type="submit" style="background:#0f766e;border:0;border-radius:6px;color:#fff;padding:12px 18px;font:inherit;font-weight:700;cursor:pointer">Unsubscribe</button></form><p><a href="https://ipace-owners.org/">Keep receiving emails</a></p></main></body></html>`))
}

func marketingUnsubscribeResponse(w http.ResponseWriter, r *http.Request, status int, message string) {
	if r.Method == http.MethodPost {
		writeJSON(w, status, map[string]any{"message": message})
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	_, _ = w.Write([]byte(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Email preferences | I-PACE Owners</title></head><body style="margin:0;padding:32px;background:#f7f8fb;font:16px system-ui,-apple-system,sans-serif;color:#111827"><main style="max-width:560px;margin:auto;background:#fff;padding:32px;border-radius:12px"><h1 style="color:#12324a">Email preferences</h1><p>` + htmlEscape(message) + `</p><p><a href="https://ipace-owners.org/">Return to I-PACE Owners</a></p></main></body></html>`))
}

func htmlEscape(value string) string {
	return html.EscapeString(value)
}

// marketingMessageTemplates provides the group-wide messages that used to be
// dispatched through the resumable per-recipient campaign workspace.  They now
// use the same canonical, consented Join audience and direct-email delivery ledger.
// Registration reminders deliberately remain separate: each one needs a fresh private
// Firebase sign-in link.
func marketingMessageTemplates(ctx context.Context) ([]marketingMessageTemplate, error) {
	stats, err := marketingMessageStats(ctx)
	if err != nil {
		return nil, err
	}
	result := make([]marketingMessageTemplate, 0, 14)
	for _, id := range []string{yearInReviewTemplateID, memberProgressDecemberTemplateID, journeyImpactMembersID, impactEarlyAccessTemplateID, memberProgressNovemberTemplateID, whatNextOctoberTemplateID, jlrResponseOctoberTemplateID, postMeetingNextStepsTemplateID, surveyClosingReminderTemplateID, surveyReminderTemplateID, "survey-september-2026", "jlr-contact", "find-members", "reach-1000"} {
		template, ok := marketingMessageTemplateSource(id)
		if !ok {
			continue
		}
		template.Markdown = marketingTemplateMarkdown(template.Markdown, stats)
		if isSurveyReminderTemplate(id) {
			template.Markdown = strings.ReplaceAll(template.Markdown, "{{surveyResponses}}", "calculated at preview")
		}
		result = append(result, template)
	}
	return result, nil
}

func marketingMessageTemplateSource(id string) (marketingMessageTemplate, bool) {
	file := map[string]string{
		journeyImpactMembersID:           journeyImpactMembersID,
		yearInReviewTemplateID:           yearInReviewTemplateID,
		memberProgressDecemberTemplateID: memberProgressDecemberTemplateID,
		impactEarlyAccessTemplateID:      impactEarlyAccessTemplateID,
		memberProgressNovemberTemplateID: memberProgressNovemberTemplateID,
		whatNextOctoberTemplateID:        whatNextOctoberTemplateID,
		jlrResponseOctoberTemplateID:     jlrResponseOctoberTemplateID,
		postMeetingNextStepsTemplateID:   postMeetingNextStepsTemplateID,
		surveyClosingReminderTemplateID:  surveyClosingReminderTemplateID,
		surveyReminderTemplateID:         surveyReminderTemplateID,
		"survey-september-2026":          "survey-september-2026",
		"jlr-contact":                    "jlr-contact",
		"find-members":                   "member-referral",
		"reach-1000":                     "all-members-drive",
	}[id]
	if file == "" {
		return marketingMessageTemplate{}, false
	}
	source, err := embeddedCampaignTemplate(file)
	if err != nil {
		return marketingMessageTemplate{}, false
	}
	description := map[string]string{
		impactEarlyAccessTemplateID:      "Welcome approved, opted-in, verified early-access testers who consent to group email. Preview and send recheck access and preferences.",
		journeyImpactMembersID:           "Announce phased access to all members who accept group emails.",
		yearInReviewTemplateID:           "Thank all consenting members for their work in 2026 and invite them to contribute in 2027.",
		memberProgressDecemberTemplateID: "Update all consented members on H572, legal preparations and how to help.",
		memberProgressNovemberTemplateID: "Summarise the member survey direction and the group's legal preparation, stories, evidence and regional coordination work.",
		whatNextOctoberTemplateID:        "Publish JLR's letter and invite verified members to set the group's next priority in the what-next survey.",
		jlrResponseOctoberTemplateID:     "Summarise JLR's 2 October letter, the Executive Office contact route, and the outstanding group-wide request.",
		postMeetingNextStepsTemplateID:   "Explain the post-meeting request and 2 October deadline to verified, communication-consented members.",
		surveyClosingReminderTemplateID:  "Closing-day reminder only for members who have not answered the September survey. Live counts and targeting are rechecked before every batch.",
		surveyReminderTemplateID:         "Final-week reminder only for members who have not answered the September survey. Live counts are calculated at preview; targeting is rechecked before every batch.",
		"survey-september-2026":          "Invite every consented member to the September preferred-outcomes survey.",
		"jlr-contact":                    "Share the JLR meeting update and ask members to strengthen the evidence.",
		"find-members":                   "Ask members to help another I-PACE owner find the group.",
		"reach-1000":                     "Ask all consented members to share the group and grow the evidence base.",
	}[id]
	return marketingMessageTemplate{ID: id, Name: source.Name, Description: description, Subject: source.Subject, Markdown: source.Markdown, HeroImage: source.HeroImage, HeroImageAlt: source.HeroImageAlt}, true
}

func resolvedMarketingMessage(ctx context.Context, input marketingMessageRequest) (marketingMessageRequest, error) {
	input.TemplateID = strings.TrimSpace(input.TemplateID)
	if isSurveyReminderTemplate(input.TemplateID) {
		return resolvedSurveyReminder(ctx, input)
	}
	if input.TemplateID == "" {
		return input, nil
	}
	templates, err := marketingMessageTemplates(ctx)
	if err != nil {
		return marketingMessageRequest{}, err
	}
	for _, template := range templates {
		if template.ID == input.TemplateID {
			input.Name = template.Name
			input.Subject = template.Subject
			input.Markdown = template.Markdown
			return input, nil
		}
	}
	return marketingMessageRequest{}, fmt.Errorf("Unknown marketing message template")
}

func marketingTemplateMarkdown(markdown string, stats publicStatsSnapshot) string {
	replacements := map[string]string{
		"{{memberFirstName}}":          "{{firstName}}",
		"{{.FirstName}}":               "{{firstName}}",
		"{{.MemberCount}}":             strconv.Itoa(stats.JoinedOwners),
		"{{membersJoined}}":            strconv.Itoa(stats.JoinedOwners),
		"{{vehiclesRegisteredCount}}":  strconv.Itoa(stats.VehiclesRegistered),
		"{{vehiclesSoHReadingsCount}}": strconv.Itoa(stats.SOHReadings),
		"{{serviceFaultRecordsCount}}": strconv.Itoa(stats.ServiceEventsLogged),
		"{{.Projection}}":              "If every member helps one more I-PACE owner find us, our voice could reach " + strconv.Itoa(stats.JoinedOwners*2) + " owners.",
		"{{.SuggestedShareText}}":      "I-PACE owners are stronger together. Join the I-PACE Owners' Advocacy Group: https://ipace-owners.org/join/",
		"{{.InstagramURL}}":            "https://www.instagram.com/ipaceowners/",
	}
	for token, replacement := range replacements {
		markdown = strings.ReplaceAll(markdown, token, replacement)
	}
	return markdown
}
