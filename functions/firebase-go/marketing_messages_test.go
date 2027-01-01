package ipace

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestMarketingMessagePreviewUsesConsentedAudienceAndPersonalisation(t *testing.T) {
	original := marketingMessageAudience
	t.Cleanup(func() { marketingMessageAudience = original })
	marketingMessageAudience = func(context.Context) ([]campaignRecipient, error) {
		return []campaignRecipient{{Name: "Jane Driver", Email: "jane@example.com"}, {Name: "Sam Owner", Email: "sam@example.com"}}, nil
	}
	preview, err := previewMarketingMessage(context.Background(), marketingMessageRequest{Name: "September update", Subject: "Hello", Markdown: "Hello {{firstName}}\n\n[Read more](https://ipace-owners.org/)"})
	if err != nil {
		t.Fatal(err)
	}
	if preview.Eligible != 2 || preview.Confirmation != "SEND 2" {
		t.Fatalf("unexpected preview: %#v", preview)
	}
	if !strings.Contains(preview.HTML, "Hello Jane") || !strings.Contains(preview.HTML, "/api/email-unsubscribe?campaign=preview") {
		t.Fatalf("missing direct-send personalisation or unsubscribe link: %s", preview.HTML)
	}
	if !strings.Contains(preview.Text, "/api/email-unsubscribe?campaign=preview") {
		t.Fatalf("missing plain-text unsubscribe link: %s", preview.Text)
	}
}

func TestVerifiedMemberTemplatesUseVerifiedAudienceOnly(t *testing.T) {
	originalAll := marketingMessageAudience
	originalVerified := marketingVerifiedAudience
	t.Cleanup(func() {
		marketingMessageAudience = originalAll
		marketingVerifiedAudience = originalVerified
	})
	marketingMessageAudience = func(context.Context) ([]campaignRecipient, error) {
		return []campaignRecipient{{Email: "all@example.com"}, {Email: "verified@example.com"}}, nil
	}
	marketingVerifiedAudience = func(context.Context) ([]campaignRecipient, error) {
		return []campaignRecipient{{Email: "verified@example.com"}}, nil
	}

	for _, templateID := range []string{postMeetingNextStepsTemplateID, jlrResponseOctoberTemplateID, whatNextOctoberTemplateID} {
		verified, err := marketingMessageAudienceFor(context.Background(), marketingMessageRequest{TemplateID: templateID})
		if err != nil || len(verified) != 1 || verified[0].Email != "verified@example.com" {
			t.Fatalf("%s verified audience = %#v, %v", templateID, verified, err)
		}
	}
	all, err := marketingMessageAudienceFor(context.Background(), marketingMessageRequest{})
	if err != nil || len(all) != 2 {
		t.Fatalf("general audience = %#v, %v", all, err)
	}
}

func TestPreparedMessageResolutionIgnoresClientCopy(t *testing.T) {
	originalStats := marketingMessageStats
	t.Cleanup(func() { marketingMessageStats = originalStats })
	marketingMessageStats = func(context.Context) (publicStatsSnapshot, error) { return publicStatsSnapshot{}, nil }
	input := marketingMessageRequest{
		TemplateID: jlrResponseOctoberTemplateID,
		Name:       "Changed name",
		Subject:    "Changed subject",
		Markdown:   "Changed message",
	}
	resolved, err := resolvedMarketingMessage(context.Background(), input)
	if err != nil {
		t.Fatal(err)
	}
	template, ok := marketingMessageTemplateSource(jlrResponseOctoberTemplateID)
	if !ok || resolved.Name != template.Name || resolved.Subject != template.Subject || resolved.Markdown != template.Markdown {
		t.Fatalf("prepared message accepted client copy: %#v", resolved)
	}
	if _, err := resolvedMarketingMessage(context.Background(), marketingMessageRequest{TemplateID: "unknown"}); err == nil {
		t.Fatal("unknown prepared template was accepted")
	}
}

func TestResumedPreparedMessageUsesCurrentSourceCopy(t *testing.T) {
	record := marketingMessageRecord{CampaignID: "existing", TemplateID: jlrResponseOctoberTemplateID, Name: "Old name", Subject: "Old subject", Markdown: "stale or client-edited copy", Sent: 5}
	input := marketingMessageRequest{TemplateID: jlrResponseOctoberTemplateID, Name: "New name", Subject: "New subject", Markdown: "current server copy"}
	if marketingMessageCampaignID(input) == record.CampaignID {
		t.Fatal("test requires an existing ledger with a prior campaign ID")
	}
	if !marketingMessageRecordsMatch(record, input) {
		t.Fatal("changed prepared name and subject must match the existing delivery ledger")
	}
	updated := currentPreparedMarketingMessageRecord(record, input)
	if updated.Name != input.Name || updated.Subject != input.Subject || updated.Markdown != input.Markdown || updated.CampaignID != record.CampaignID || updated.Sent != record.Sent {
		t.Fatalf("resumed prepared campaign lost current copy or delivery state: %#v", updated)
	}
	freeform := currentPreparedMarketingMessageRecord(record, marketingMessageRequest{Markdown: "unsolicited change"})
	if freeform.Markdown != record.Markdown {
		t.Fatalf("freeform campaign copy changed: %#v", freeform)
	}
}

func TestVerifiedMarketingAudienceRetainsConsentAndOptOutRules(t *testing.T) {
	joins := map[string]marketingJoinConsent{
		"verified@example.com": {
			Recipient: campaignRecipient{Name: "Verified Join", Email: "verified@example.com"},
			Contact:   true,
		},
		"unverified@example.com": {
			Recipient: campaignRecipient{Name: "Unverified Join", Email: "unverified@example.com"},
			Contact:   true,
		},
		"withdrawn@example.com": {
			Recipient: campaignRecipient{Name: "Withdrawn", Email: "withdrawn@example.com"},
			Contact:   false,
		},
	}
	accounts := []campaignRecipient{
		{Name: "Verified Auth", Email: "verified@example.com"},
		{Name: "Legacy Verified", Email: "legacy@example.com"},
		{Name: "Withdrawn Auth", Email: "withdrawn@example.com"},
	}
	preferences := map[string]communicationsConsentRecord{
		emailFingerprint("legacy@example.com"): {Contact: false},
	}

	audience := verifiedMarketingAudienceFromSources(joins, accounts, preferences)
	if len(audience) != 1 || audience[0].Email != "verified@example.com" || audience[0].Name != "Verified Join" {
		t.Fatalf("verified audience = %#v", audience)
	}
}

func TestMarketingMessageBatchUsesOpaqueUnsubscribeTokens(t *testing.T) {
	token := "unsubscribe_0123456789abcdef"
	hash := marketingUnsubscribeTokenHash(token)
	if hash == token || len(hash) != 64 {
		t.Fatalf("unsubscribe token hash = %q", hash)
	}
	url := marketingUnsubscribeURL("marketing_123", token)
	if !strings.Contains(url, "campaign=marketing_123") || !strings.Contains(url, "token="+token) {
		t.Fatalf("unsubscribe URL = %q", url)
	}
	if message := marketingMessageBatchMessage(100, 0, 12); !strings.Contains(message, "12 remain") {
		t.Fatalf("batch continuation message = %q", message)
	}
	if message := marketingMessageBatchMessage(99, 1, 0); !strings.Contains(message, "excluded from automatic retries") {
		t.Fatalf("failed-recipient message = %q", message)
	}
	if got := renderMarketingMessageMarkdown("Hello {{firstName}}", campaignRecipient{Email: "noname@example.com"}); got != "Hello member" {
		t.Fatalf("missing-name personalisation = %q", got)
	}
}

func TestMarketingMessageBatchLogFieldsAreAggregateOnly(t *testing.T) {
	fields := marketingMessageBatchLogFields(marketingMessageSent{
		CampaignID:  "marketing_123",
		Eligible:    1300,
		BatchSent:   100,
		BatchFailed: 1,
		Sent:        400,
		Failed:      2,
		Remaining:   898,
	})
	if fields["campaignId"] != "marketing_123" || fields["eligible"] != 1300 || fields["batchSent"] != 100 || fields["batchFailed"] != 1 || fields["sent"] != 400 || fields["failed"] != 2 || fields["remaining"] != 898 {
		t.Fatalf("unexpected batch log fields: %#v", fields)
	}
	if len(fields) != 7 {
		t.Fatalf("batch log fields must not contain recipient data: %#v", fields)
	}
}

func TestMarketingMessageDeliveryDisplayOrdersSentBeforeHeld(t *testing.T) {
	deliveries := []marketingMessageDelivery{
		{MaskedRecipient: "z***@example.com", Status: "failed", AttemptedAt: time.Date(2026, 9, 8, 10, 0, 0, 0, time.UTC)},
		{MaskedRecipient: "a***@example.com", Status: "sent", SentAt: time.Date(2026, 9, 8, 9, 0, 0, 0, time.UTC)},
		{MaskedRecipient: "b***@example.com", Status: "sent", SentAt: time.Date(2026, 9, 8, 11, 0, 0, 0, time.UTC)},
		{MaskedRecipient: "c***@example.com", Status: "attempting", AttemptedAt: time.Date(2026, 9, 8, 12, 0, 0, 0, time.UTC)},
	}
	sortMarketingMessageDeliveriesForDisplay(deliveries)
	got := []string{deliveries[0].MaskedRecipient, deliveries[1].MaskedRecipient, deliveries[2].MaskedRecipient, deliveries[3].MaskedRecipient}
	want := []string{"b***@example.com", "a***@example.com", "c***@example.com", "z***@example.com"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("display order = %#v, want %#v", got, want)
	}
}

func TestMarketingMessageCampaignIDIsStableForIdenticalContent(t *testing.T) {
	input := marketingMessageRequest{Name: "September survey", Subject: "Have your say", Markdown: "Hi {{firstName}}"}
	first := marketingMessageCampaignID(input)
	if first == "" || first != marketingMessageCampaignID(input) {
		t.Fatalf("campaign ID is not stable: %q", first)
	}
	input.Markdown += " now"
	if first == marketingMessageCampaignID(input) {
		t.Fatal("campaign ID did not change when the message changed")
	}
	prepared := marketingMessageRequest{TemplateID: "survey-september-2026", Name: "September survey", Subject: "Have your say", Markdown: "1299 members"}
	preparedID := marketingMessageCampaignID(prepared)
	prepared.Markdown = "1300 members"
	if preparedID != marketingMessageCampaignID(prepared) {
		t.Fatal("prepared campaign ID changed with live aggregate values")
	}
	legacyPrepared := marketingMessageRecord{TemplateID: prepared.TemplateID, Name: prepared.Name, Subject: prepared.Subject, Markdown: "1299 members"}
	if !marketingMessageRecordsMatch(legacyPrepared, prepared) {
		t.Fatal("prepared campaign did not match its legacy rendered copy")
	}
	merged := map[string]string{"sent": "sent", "failed": "failed"}
	mergeMarketingMessageDeliveries(merged, map[string]string{"sent": "attempting", "failed": "sent", "new": "attempting"})
	if merged["sent"] != "sent" || merged["failed"] != "sent" || merged["new"] != "attempting" {
		t.Fatalf("merged delivery states = %#v", merged)
	}
	if !shouldReplaceMarketingMessageDelivery(marketingMessageDelivery{Status: "attempting"}, marketingMessageDelivery{Status: "sent"}) {
		t.Fatal("sent delivery did not replace an uncertain legacy delivery")
	}
	if shouldReplaceMarketingMessageDelivery(marketingMessageDelivery{Status: "sent"}, marketingMessageDelivery{Status: "failed"}) {
		t.Fatal("failed delivery replaced a sent delivery")
	}
	statuses := map[string]string{
		campaignEmailFingerprint("sent@example.com"):   "sent",
		campaignEmailFingerprint("failed@example.com"): "failed",
		campaignEmailFingerprint("held@example.com"):   "attempting",
	}
	sent, failed := countMarketingMessageDeliveries([]campaignRecipient{{Email: "sent@example.com"}, {Email: "failed@example.com"}, {Email: "held@example.com"}}, statuses)
	if sent != 1 || failed != 2 {
		t.Fatalf("delivery count = %d sent, %d failed; want 1, 2", sent, failed)
	}
	if failures := countRecordedMarketingMessageFailures(statuses); failures != 2 {
		t.Fatalf("recorded delivery failures = %d, want 2", failures)
	}
	// Legacy campaign records may have an aggregate provider-failure count
	// from before recipient ledgers existed. That cannot identify someone to
	// suppress, so it must not block the ledger-backed continuation.
	if unrecorded := legacyUnrecordedMarketingMessageFailures(5, statuses); unrecorded != 3 {
		t.Fatalf("unrecorded legacy failures = %d, want 3", unrecorded)
	}
	if unrecorded := legacyUnrecordedMarketingMessageFailures(1, statuses); unrecorded != 0 {
		t.Fatalf("unrecorded legacy failures must not be negative, got %d", unrecorded)
	}
}

func TestMarketingAudienceIncludesLegacyVerifiedMembersAndHonoursOptOuts(t *testing.T) {
	joins := map[string]marketingJoinConsent{
		"current@example.com":   {Recipient: campaignRecipient{Name: "Current Member", Email: "current@example.com"}, Contact: true},
		"opted-out@example.com": {Contact: false},
	}
	legacy := []campaignRecipient{
		{Name: "Current Account", Email: "current@example.com"},
		{Name: "Legacy Member", Email: "legacy@example.com"},
		{Name: "Opted Out", Email: "opted-out@example.com"},
		{Name: "Preference Opt Out", Email: "preference@example.com"},
	}
	preferences := map[string]communicationsConsentRecord{
		emailFingerprint("preference@example.com"): {Contact: false, Source: "unsubscribe"},
	}
	audience := marketingAudienceFromSources(joins, legacy, preferences)
	if len(audience) != 2 {
		t.Fatalf("audience = %#v, want current and legacy members", audience)
	}
	if audience[0].Email != "current@example.com" || audience[1].Email != "legacy@example.com" {
		t.Fatalf("audience = %#v, want sorted current and legacy members", audience)
	}
}

func TestMarketingMessageUnsubscribeGETRequiresConfirmation(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/email-unsubscribe?campaign=marketing_123&token=unsubscribe_0123456789abcdef", nil)
	response := httptest.NewRecorder()
	MarketingMessageUnsubscribe(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
	body := response.Body.String()
	if !strings.Contains(body, "Stop group emails?") || !strings.Contains(body, "method=\"post\"") {
		t.Fatalf("missing unsubscribe confirmation: %s", body)
	}
}

func TestMarketingMessageTemplatesIncludePreparedMemberUpdates(t *testing.T) {
	originalStats, originalAudience := marketingMessageStats, marketingMessageAudience
	t.Cleanup(func() {
		marketingMessageStats = originalStats
		marketingMessageAudience = originalAudience
	})
	marketingMessageStats = func(context.Context) (publicStatsSnapshot, error) {
		return publicStatsSnapshot{JoinedOwners: 1299, VehiclesRegistered: 568, SOHReadings: 96, ServiceEventsLogged: 135}, nil
	}
	marketingMessageAudience = func(context.Context) ([]campaignRecipient, error) {
		return []campaignRecipient{{Email: "jane@example.com"}}, nil
	}
	templates, err := marketingMessageTemplates(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(templates) != 14 {
		t.Fatalf("template count = %d, want 14", len(templates))
	}
	review := templates[0]
	reviewPreview, err := previewMarketingMessage(context.Background(), marketingMessageRequest{TemplateID: review.ID, Name: review.Name, Subject: review.Subject, Markdown: review.Markdown})
	if err != nil || review.ID != yearInReviewTemplateID || reviewPreview.Eligible != 1 || !strings.Contains(reviewPreview.Notice, "All registered members") || !strings.Contains(reviewPreview.HTML, "Unsubscribe") {
		t.Fatalf("unexpected year-end campaign %s, %s, %v", review.ID, reviewPreview.Notice, err)
	}
	if !strings.Contains(reviewPreview.HTML, `<picture><source media="(prefers-reduced-motion: no-preference)" type="image/webp" srcset="https://`) ||
		!strings.Contains(reviewPreview.HTML, `/images/new-year-2027.webp"><img src="https://`) ||
		!strings.Contains(reviewPreview.HTML, `/images/new-year-2027.jpg" width="640"`) {
		t.Error("expected a motion-aware WebP source and JPEG fallback in the year-end email")
	}
	for _, detail := range []string{
		"our founding member", "UK I-PACE Forum", "On 17 July 2026, five members launched the campaign and the owner advocacy platform.",
		"over 3,500 of us", "100+ members", "volunteer", "scale up", "H570", "H572", "Tonight", "to all members",
		"The Telegraph", "https://ipace-owners.org/in-the-press/",
		"data tsunami", "17-character VIN", "5%", "2,900", "10%", "other faults",
		"Edit preferences", "https://ipace-owners.org/member/account/",
		"https://ipace-owners.org/member/submit-vehicle-data/",
		"https://ipace-owners.org/updates/jlr-hv-filings-around-the-globe/#from-h264-to-h572",
		"https://ipace-owners.org/updates/year-in-review-2026/",
		"https://ipace-owners.org/member/dashboard/#journey-impact-calculator", "/member/stories/", "/join/",
	} {
		if !strings.Contains(reviewPreview.HTML, detail) || !strings.Contains(reviewPreview.Text, detail) {
			t.Errorf("year-end preview missing %s", detail)
		}
	}
	impact := templates[2]
	impactPreview, err := previewMarketingMessage(context.Background(), marketingMessageRequest{TemplateID: impact.ID, Name: impact.Name, Subject: impact.Subject, Markdown: impact.Markdown})
	if err != nil || impact.ID != journeyImpactMembersID || impactPreview.Eligible != 1 || !strings.Contains(impactPreview.Notice, "All registered members") || !strings.Contains(impactPreview.HTML, "/images/seaside-journey.jpg") || !strings.Contains(impactPreview.HTML, "Unsubscribe") {
		t.Fatalf("unexpected impact campaign %s, %s, %v", impact.ID, impactPreview.Notice, err)
	}
	for _, detail := range []string{"#journey-impact-calculator", "#how-to-use", "/member/account/", "300 journeys", "Report a bug", "sign out and back in"} {
		if !strings.Contains(impactPreview.HTML, detail) || !strings.Contains(impactPreview.Text, detail) {
			t.Errorf("impact preview missing %s", detail)
		}
	}
	december := templates[1]
	if december.ID != memberProgressDecemberTemplateID {
		t.Fatalf("December template = %q", december.ID)
	}
	decemberPreview, err := previewMarketingMessage(context.Background(), marketingMessageRequest{TemplateID: december.ID, Name: december.Name, Subject: december.Subject, Markdown: december.Markdown})
	if err != nil || decemberPreview.Eligible != 1 || !strings.Contains(decemberPreview.Notice, "All registered members") {
		t.Fatalf("December audience: %d, %s, %v", decemberPreview.Eligible, decemberPreview.Notice, err)
	}
	for _, link := range []string{"/updates/member-progress-december-2026/", "/member/account/", "/member/dashboard/", "/join/"} {
		if !strings.Contains(decemberPreview.HTML, "https://ipace-owners.org"+link) || !strings.Contains(decemberPreview.Text, "https://ipace-owners.org"+link) {
			t.Errorf("December preview missing %s", link)
		}
	}
	for _, detail := range []string{"https://find-and-update.company-information.service.gov.uk/company/17637439", "Will H572 affect me?", "alpha H572 calculator", "where you go or when", "#how-to-help"} {
		if !strings.Contains(decemberPreview.HTML, detail) || !strings.Contains(decemberPreview.Text, detail) {
			t.Errorf("December preview missing %s", detail)
		}
	}
	if !strings.Contains(decemberPreview.HTML, "/images/member-progress-motorway-v7.png") || !strings.Contains(decemberPreview.HTML, "Unsubscribe") {
		t.Error("missing December hero or unsubscribe link")
	}
	var survey, closing, nextSteps, response, whatNext, memberProgress marketingMessageTemplate
	for _, template := range templates {
		if template.ID == jlrResponseOctoberTemplateID {
			response = template
		}
		if template.ID == postMeetingNextStepsTemplateID {
			nextSteps = template
		}
		if template.ID == "survey-september-2026" {
			survey = template
		}
		if template.ID == surveyClosingReminderTemplateID {
			closing = template
		}
		if template.ID == whatNextOctoberTemplateID {
			whatNext = template
		}
		if template.ID == memberProgressNovemberTemplateID {
			memberProgress = template
		}
	}
	if survey.ID == "" {
		t.Fatal("September survey template is missing")
	}
	if response.ID == "" || !strings.Contains(response.Markdown, "Full battery") || !strings.Contains(response.Markdown, "UKEO@jaguarlandrover.com") {
		t.Fatalf("JLR response template is incomplete: %+v", response)
	}
	if whatNext.ID == "" || !strings.Contains(whatNext.Markdown, "jlr-letter-and-what-next") || whatNext.HeroImage != "/images/where-next-october-2026-email.png" {
		t.Fatalf("what-next template is incomplete: %+v", whatNext)
	}
	if memberProgress.ID == "" || !strings.Contains(memberProgress.Markdown, "member-progress-november-2026") || memberProgress.HeroImage != "/images/member-progress-motorway-v7.png" {
		t.Fatalf("member-progress template is incomplete: %+v", memberProgress)
	}
	if nextSteps.ID == "" || !strings.Contains(nextSteps.Markdown, "1299 members") || nextSteps.HeroImage != "/images/jlr-next-steps-2026-email.jpg" {
		t.Fatalf("post-meeting next-steps template is incomplete: %+v", nextSteps)
	}
	if closing.ID == "" || !strings.Contains(closing.Markdown, "calculated at preview") || closing.HeroImage != "/images/september-survey-reminder-2026-hero.jpg" {
		t.Fatalf("closing reminder template is incomplete: %+v", closing)
	}
	for _, expected := range []string{
		"{{firstName}}",
		"survey_38447815d17b0e954a4edbca1b9600c9",
		"Have your say — tell us what you need",
		"1299 members",
		"568 cars registered",
		"96 State of Health readings",
		"135 service and fault records",
	} {
		if !strings.Contains(survey.Markdown, expected) {
			t.Fatalf("survey template is missing %q", expected)
		}
	}
	if survey.HeroImage != "/images/september-survey-2026-hero.jpg" {
		t.Fatalf("survey hero = %q", survey.HeroImage)
	}
	preview, err := previewMarketingMessage(context.Background(), marketingMessageRequest{TemplateID: survey.ID})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(preview.HTML, "https://ipace-owners.org/images/september-survey-2026-hero.jpg") {
		t.Fatalf("template preview omitted hero: %s", preview.HTML)
	}
}

func TestValidateMarketingMessageRestrictsPersonalisation(t *testing.T) {
	valid := marketingMessageRequest{Name: "September update", Subject: "Hello", Markdown: "Hello {{firstName}}"}
	if err := validateMarketingMessage(valid); err != nil {
		t.Fatalf("valid message rejected: %v", err)
	}
	invalid := valid
	invalid.Markdown = "Hello {{vehicleRegistration}}"
	if err := validateMarketingMessage(invalid); err == nil {
		t.Fatal("unexpected placeholder was accepted")
	}
	invalid.Markdown = "Hello {{firstName}} {{vehicleRegistration}}"
	if err := validateMarketingMessage(invalid); err == nil {
		t.Fatal("mixed placeholders were accepted")
	}
}

func TestNewYearPreviewAndTestArtwork(t *testing.T) {
	t.Setenv("GOOGLE_CLOUD_PROJECT", "ipace-owners-staging")
	t.Setenv("RESEND_ASSET_BASE_URL", "https://ipace-owners.org")
	const origin = "https://ipace-owners-staging--pr-268-jpfmreh2.web.app"
	template, ok := marketingMessageTemplateSource(yearInReviewTemplateID)
	if !ok || template.Subject != "2026 - Look how far we came, and where we are heading in 2027" {
		t.Fatal(template.Subject)
	}
	for _, input := range []marketingMessageRequest{{TemplateID: template.ID, Subject: template.Subject, Markdown: template.Markdown}, {NewYearHero: true, Subject: "Edited", Markdown: "Edited body"}} {
		payload := broadcastPayload(input, "")
		if payload.Subject != input.Subject || strings.Contains(payload.Html, origin) {
			t.Fatal("unexpected broadcast content")
		}
		for _, body := range []string{testBroadcastPreview(input, 1).HTML, marketingMessageHTML(input.Markdown, input.artworkID(), "https://ipace-owners.org/privacy/")} {
			preview := previewHeroHTML(body, origin)
			for _, ext := range []string{"webp", "jpg"} {
				if !strings.Contains(preview, origin+"/images/new-year-2027."+ext) || !strings.Contains(payload.Html, "https://ipace-owners.org/images/new-year-2027."+ext) {
					t.Fatal("wrong hero host", ext)
				}
			}
			if previewHeroHTML(body, origin+".example.com") != body {
				t.Fatal("untrusted preview host")
			}
		}
	}
	edited := marketingMessageRequest{NewYearHero: true}
	if broadcastDigest(edited, "") == broadcastDigest(marketingMessageRequest{}, "") {
		t.Fatal("artwork changed without a fresh preview")
	}
	t.Setenv("GOOGLE_CLOUD_PROJECT", "ipace-owners-production")
	const img = `<img src="https://ipace-owners.org/images/new-year-2027.jpg">`
	if previewHeroHTML(img, origin) != img {
		t.Fatal("production used staging assets")
	}
}
