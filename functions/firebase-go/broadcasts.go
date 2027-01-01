package ipace

import (
	"context"
	"crypto/sha256"
	"encoding/csv"
	"errors"
	"fmt"
	"net/http"
	"os"
	"sort"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"github.com/kanzi/ipace-owners/functions/firebase-go/internal/mailroute"
	"github.com/resend/resend-go/v4"
)

const broadcastUnsubscribe = "{{{RESEND_UNSUBSCRIBE_URL}}}"

func broadcastEnabled() bool { return os.Getenv("RESEND_BROADCASTS") == "true" }

// Pin each campaign to its original delivery mechanism, even across rollbacks.
func useBroadcast(ctx context.Context, input marketingMessageRequest) (bool, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return false, err
	}
	records, err := matchingMarketingMessageRecords(ctx, db, input)
	if err != nil {
		return false, err
	}
	if len(records) == 0 {
		return broadcastEnabled(), nil
	}
	for _, record := range records {
		if record.Broadcast {
			return true, nil
		}
	}
	return false, nil
}

func broadcastCSV(audience []campaignRecipient) (string, error) {
	if len(audience) == 0 {
		return "", errors.New("No eligible recipients.")
	}
	addresses := make([]string, 0, len(audience))
	for _, person := range audience {
		email := strings.ToLower(strings.TrimSpace(person.Email))
		if !isEmail(email) || strings.ContainsAny(email, "\r\n") {
			return "", errors.New("Invalid recipient.")
		}
		addresses = append(addresses, email)
	}
	sort.Strings(addresses)
	var buf strings.Builder
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"email"})
	for i, email := range addresses {
		if i > 0 && addresses[i-1] == email {
			return "", errors.New("Duplicate recipient.")
		}
		_ = w.Write([]string{email})
	}
	w.Flush()
	return buf.String(), w.Error()
}

func broadcastDigest(input marketingMessageRequest, csv string) string {
	if input.artworkID() == yearInReviewTemplateID {
		csv += "\x00" + yearInReviewTemplateID
	}
	return fmt.Sprintf("%x", sha256.Sum256([]byte(input.Subject+"\x00"+input.Markdown+"\x00"+csv)))
}

func broadcastPayload(input marketingMessageRequest, segment string) *resend.CreateBroadcastRequest {
	body := renderMarketingMessageMarkdown(input.Markdown, campaignRecipient{})
	return &resend.CreateBroadcastRequest{SegmentId: segment, Name: input.Name, From: mailroute.Automated(), Subject: input.Subject, Html: marketingMessageHTML(body, input.artworkID(), broadcastUnsubscribe), Text: marketingMessageText(body, broadcastUnsubscribe), Send: true}
}

var importRejected = errors.New("Resend rejected the import. Check the API logs before preparing again.")

func importBroadcast(ctx context.Context, client *resend.Client, segment, content string) (string, error) {
	// Never set subscription status, names or custom properties.
	job, err := client.Contacts.Imports.CreateWithContext(ctx, &resend.CreateContactImportRequest{
		File: []byte(content), ColumnMap: map[string]any{"email": "email"}, OnConflict: "upsert", Segments: []resend.ContactImportSegment{{Id: segment}},
	})
	var rejected *resend.ResendError
	if errors.Is(err, resend.ErrRateLimit) || (errors.As(err, &rejected) && rejected.StatusCode >= 400 && rejected.StatusCode < 500 && rejected.StatusCode != 408) {
		return "", importRejected
	}
	if err != nil || job.Id == "" {
		return "", errors.New("Import uncertain. Segment locked for review. No broadcast was sent.")
	}
	return job.Id, nil
}

func segmentContacts(ctx context.Context, client *resend.Client, segment string) ([]resend.Contact, error) {
	var contacts []resend.Contact
	limit := 100
	opts := &resend.ListContactsOptions{SegmentId: segment, Limit: &limit}
	for {
		page, err := client.Contacts.ListWithContext(ctx, opts)
		if err != nil {
			return nil, errors.New("Cannot check the Resend segment. Try again later.")
		}
		contacts = append(contacts, page.Data...)
		if !page.HasMore {
			break
		}
		if len(page.Data) == 0 || page.Data[len(page.Data)-1].Id == "" {
			return nil, errors.New("Incomplete segment.")
		}
		opts.After = &page.Data[len(page.Data)-1].Id
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(210 * time.Millisecond):
		}
	}
	return contacts, nil
}

func segmentMissing(ctx context.Context, client *resend.Client, segment string, audience []campaignRecipient, withdraw func(string) error) ([]string, error) {
	expected := map[string]bool{}
	optedOut := false
	for _, person := range audience {
		expected[strings.ToLower(strings.TrimSpace(person.Email))] = true
	}
	contacts, err := segmentContacts(ctx, client, segment)
	if err != nil {
		return nil, err
	}
	for _, contact := range contacts {
		address := strings.ToLower(strings.TrimSpace(contact.Email))
		if !expected[address] {
			return nil, errors.New("Unexpected segment member. Prepare a fresh list.")
		}
		delete(expected, address)
		if contact.Unsubscribed {
			if err := withdraw(address); err != nil {
				return nil, errors.New("Cannot save an unsubscribe. No broadcast sent.")
			}
			optedOut = true
		}
	}
	if optedOut {
		return nil, errors.New("Unsubscribes or missing contacts changed the list. Preview and prepare again.")
	}
	missing := make([]string, 0, len(expected))
	for address := range expected {
		missing = append(missing, address)
	}
	sort.Strings(missing)
	return missing, nil
}

// Bind the second approval to this import, the approved full list and the exact omissions.
func partialReview(record marketingMessageRecord, input marketingMessageRequest, counts *resend.ContactImportCounts, missing []string) (map[string]any, error) {
	total := input.ExpectedEligible
	n := total - len(missing)
	if counts == nil || counts.Total != total || counts.Failed != len(missing) || counts.Skipped != 0 || counts.Created+counts.Updated != n || n <= 0 {
		return nil, errors.New("The import counts do not match the eligible list. No email sent. Preview and prepare again.")
	}
	if len(missing) == 0 {
		if input.PartialDigest != "" || input.Confirmation != fmt.Sprintf("BROADCAST %d", total) {
			return nil, errors.New("List changed. Preview again.")
		}
		return nil, nil
	}
	confirmation := fmt.Sprintf("BROADCAST %d OF %d", n, total)
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join([]string{record.ImportID, record.Digest, strings.Join(missing, "\n")}, "\x00"))))
	if input.PartialDigest != "" {
		if input.PartialDigest != digest || record.PartialDigest != digest || input.Confirmation != confirmation {
			return nil, errors.New("The partial list changed. No email sent. Preview and prepare again.")
		}
		return nil, nil
	}
	return map[string]any{"partialDigest": digest, "confirmation": confirmation, "mailCount": n, "missing": missing}, nil
}

// Staging never imports recipients or sends to a list. Empty audiences can
// still check the design with a verified admin's own address.
func broadcastTestOnly(size int) bool {
	return os.Getenv("RESEND_BROADCASTS") == "preview" || size == 0
}

func testBroadcastPreview(input marketingMessageRequest, size int) marketingMessagePreview {
	payload := broadcastPayload(input, "")
	notice := "Staging preview. Only your verified admin address can receive a test. No contacts will be imported."
	if size == 0 {
		notice = "No eligible recipients. You can still send a test to your verified admin address."
	}
	return marketingMessagePreview{TestOnly: true, PreviewDigest: broadcastDigest(input, ""), CampaignID: marketingMessageCampaignID(input), Eligible: size, Subject: payload.Subject, HTML: payload.Html, Text: payload.Text, Notice: notice}
}

func handleBroadcast(w http.ResponseWriter, r *http.Request, input marketingMessageRequest, audience []campaignRecipient) {
	ctx := r.Context()
	fail := func(msg string) { writeJSON(w, http.StatusConflict, map[string]any{"error": msg}) }
	testOnly := broadcastTestOnly(len(audience))
	if testOnly && input.Confirmation != "TEST" {
		fail("Only a test to your verified admin address is available. Preview again.")
		return
	}
	if (!testOnly && !broadcastEnabled()) || !resendEmailConfigured() {
		fail("Broadcasts are disabled. No transactional fallback.")
		return
	}
	var content string
	if !testOnly {
		var err error
		content, err = broadcastCSV(audience)
		if err != nil {
			fail(err.Error())
			return
		}
	}
	digest := broadcastDigest(input, content)
	if input.PreviewDigest != digest || input.ExpectedEligible != len(audience) {
		fail("The audience or message changed. Preview again.")
		return
	}
	if input.Confirmation == "TEST" {
		user, err := requireAdmin(ctx, r)
		if err != nil || user == nil || !isEmail(user.Email) || user.Claims["email_verified"] != true {
			fail("A verified admin email is required.")
			return
		}
		body := renderMarketingMessageMarkdown(input.Markdown, campaignRecipient{})
		const link = "https://ipace-owners.org/privacy/"
		_, err = newResendEmailClient(strings.TrimSpace(os.Getenv("RESEND_API_KEY"))).Emails.SendWithContext(ctx, &resend.SendEmailRequest{To: []string{user.Email}, From: mailroute.Automated(), Subject: "[Test] " + input.Subject, Html: previewHeroHTML(marketingMessageHTML(body, input.artworkID(), link), r.Header.Get("Origin")), Text: marketingMessageText(body, link)})
		if err != nil {
			fail("Test email could not be confirmed.")
			return
		}
		writeJSON(w, 200, map[string]any{"test": true})
		return
	}
	preparing := input.Confirmation == fmt.Sprintf("PREPARE %d", len(audience))
	if (!preparing && input.Confirmation != fmt.Sprintf("BROADCAST %d", len(audience)) && input.PartialDigest == "") ||
		(input.PartialDigest != "" && (!strings.HasPrefix(input.Confirmation, "BROADCAST ") || len(input.PartialDigest) != 64)) {
		fail("Type the exact confirmation shown. No email was sent.")
		return
	}
	db, err := firestoreClient(ctx)
	if err != nil {
		fail("Cannot access the campaign ledger.")
		return
	}
	record, err := loadOrCreateMarketingMessageRecord(ctx, db, input, len(audience))
	if err != nil || !record.Broadcast {
		fail("Cannot start this broadcast. Preview again.")
		return
	}
	doc := db.Collection("emailCampaigns").Doc(record.CampaignID)
	snapshot, err := doc.Get(ctx)
	if err != nil || snapshot.DataTo(&record) != nil || !record.Broadcast {
		fail("Cannot verify the campaign.")
		return
	}
	if record.Status == "attempting" || record.Status == "queued" {
		fail("Already submitted or awaiting review. Check Resend before taking further action.")
		return
	}
	client := newResendEmailClient(strings.TrimSpace(os.Getenv("RESEND_API_KEY")))
	segment := broadcastSegment(len(audience))
	if segment == "" {
		fail("No dedicated Resend segment configured.")
		return
	}
	if !preparing && (record.Status != "prepared" || record.Digest != digest || record.Segment != segment || input.ImportID != record.ImportID || record.ImportID == "") {
		fail("Prepare and confirm the current list first.")
		return
	}
	lock, err := reserveSegment(ctx, db, client, segment, preparing, record.ImportID)
	if err != nil {
		fail(err.Error())
		return
	}
	defer lock.release()
	if preparing {
		if err := pruneSegment(ctx, client, segment, audience); err != nil {
			fail(err.Error())
			return
		}
		lock.hold = true
		job, err := importBroadcast(ctx, client, segment, content)
		if errors.Is(err, importRejected) {
			lock.hold = false
		}
		if err != nil {
			fail(err.Error())
			return
		}
		lock.state = segmentState{ImportID: job}
		lock.hold = false
		_, err = doc.Update(ctx, []firestore.Update{{Path: "segment", Value: segment}, {Path: "importId", Value: job}, {Path: "digest", Value: digest}, {Path: "status", Value: "prepared"}, {Path: "partialDigest", Value: ""}, {Path: "eligible", Value: len(audience)}}, firestore.LastUpdateTime(snapshot.UpdateTime))
		if err != nil {
			fail("Campaign changed during preparation. Preview again.")
			return
		}
		writeJSON(w, 200, map[string]any{"prepared": true, "confirmation": fmt.Sprintf("BROADCAST %d", len(audience)), "importId": job})
		return
	}
	job, err := client.Contacts.Imports.GetWithContext(ctx, record.ImportID)
	if err != nil || job.Status != resend.ContactImportStatusCompleted || job.Counts == nil {
		fail("Import incomplete or failed. Check Resend and retry only after completion.")
		return
	}
	missing, err := segmentMissing(ctx, client, record.Segment, audience, func(email string) error {
		return recordResendOptOut(ctx, email, time.Now().UTC())
	})
	if err != nil {
		fail(err.Error())
		return
	}
	fresh, err := marketingMessageAudienceFor(ctx, input)
	if err != nil {
		fail("Cannot recheck consent.")
		return
	}
	latest, err := broadcastCSV(fresh)
	if err != nil || latest != content {
		fail("Eligibility changed. Preview again.")
		return
	}
	review, err := partialReview(record, input, job.Counts, missing)
	if err != nil {
		fail(err.Error())
		return
	}
	if review != nil {
		_, err = doc.Update(ctx, []firestore.Update{{Path: "partialDigest", Value: review["partialDigest"]}}, firestore.LastUpdateTime(snapshot.UpdateTime))
		if err != nil {
			fail("Campaign changed. Preview again.")
			return
		}
		w.Header().Set("Cache-Control", "private, no-store")
		writeJSON(w, http.StatusOK, review)
		return
	}
	targetCount := len(audience) - len(missing)
	// Reserve before the external call. Never automatically replay an uncertain send.
	_, err = doc.Update(ctx, []firestore.Update{{Path: "status", Value: "attempting"}, {Path: "mailCount", Value: targetCount}, {Path: "importFailed", Value: len(missing)}, {Path: "updatedAt", Value: firestore.ServerTimestamp}, {Path: "markdown", Value: input.Markdown}, {Path: "subject", Value: input.Subject}}, firestore.LastUpdateTime(snapshot.UpdateTime))
	if err != nil {
		fail("Campaign changed. Check the ledger before proceeding.")
		return
	}
	logEvent("admin-marketing-message-send", "info", "broadcast reserved", addAuthTrace(map[string]any{"campaignId": record.CampaignID, "eligible": targetCount}, r))
	lock.hold = true
	sent, err := client.Broadcasts.CreateWithContext(ctx, broadcastPayload(input, record.Segment))
	if err != nil || sent.Id == "" {
		fail("Submission uncertain. Check Resend. Automatic retries are blocked.")
		return
	}
	lock.state = segmentState{BroadcastID: sent.Id}
	lock.hold = false
	_, err = doc.Update(ctx, []firestore.Update{{Path: "status", Value: "queued"}, {Path: "broadcastId", Value: sent.Id}, {Path: "remaining", Value: len(missing)}, {Path: "updatedAt", Value: firestore.ServerTimestamp}})
	if err != nil {
		fail("Submitted to Resend. Ledger update failed. Do not resend.")
		return
	}
	logEvent("admin-marketing-message-send", "info", "broadcast queued", addAuthTrace(map[string]any{"campaignId": record.CampaignID, "eligible": targetCount}, r))
	writeJSON(w, 200, map[string]any{"broadcastId": sent.Id})
}
