package ipace

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"
)

func TestClassifyCampaignRecipientsSuppressesAliasesAndNames(t *testing.T) {
	joins := []campaignRecipient{{Name: "Jane Driver", Email: "jane+owners@example.com"}, {Name: "Other Person", Email: "other@example.com"}}
	registered := map[string]bool{"jane@example.com": true}
	got := classifyCampaignRecipients(joins, registered)
	if len(got) != 1 || got[0].Email != "other@example.com" {
		t.Fatalf("unexpected eligible recipients: %#v", got)
	}
	registered = map[string]bool{"name:" + normalizedCampaignName("Other Person"): true}
	got = classifyCampaignRecipients(joins, registered)
	if len(got) != 1 || got[0].Email != "jane+owners@example.com" {
		t.Fatalf("unexpected name suppression: %#v", got)
	}
}

func TestAdminReengagementPreviewRequiresAdmin(t *testing.T) {
	original := campaignAuthorize
	t.Cleanup(func() { campaignAuthorize = original })
	campaignAuthorize = func(context.Context, *http.Request) error { return context.Canceled }
	req := httptest.NewRequest(http.MethodPost, "/api/admin/reengagement-preview", strings.NewReader(`{}`))
	res := httptest.NewRecorder()
	AdminReengagementPreview(res, req)
	if res.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestAdminReengagementPreviewReturns401ForInvalidToken(t *testing.T) {
	original := campaignAuthorize
	t.Cleanup(func() { campaignAuthorize = original })
	campaignAuthorize = func(context.Context, *http.Request) error {
		return authorizationFailure(http.StatusUnauthorized, "Sign in required", context.Canceled)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/reengagement-preview", strings.NewReader(`{}`))
	res := httptest.NewRecorder()
	AdminReengagementPreview(res, req)
	if res.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestAdminReengagementSendRejectsBadBodyBeforeSending(t *testing.T) {
	originalAuth, originalSend := campaignAuthorize, campaignSend
	t.Cleanup(func() { campaignAuthorize = originalAuth; campaignSend = originalSend })
	campaignAuthorize = func(context.Context, *http.Request) error { return nil }
	called := false
	campaignSend = func(context.Context, campaignSendRequest) (campaignSummary, error) {
		called = true
		return campaignSummary{}, nil
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/reengagement-send", strings.NewReader(`{"campaignId":`))
	res := httptest.NewRecorder()
	AdminReengagementSend(res, req)
	if res.Code != http.StatusBadRequest || called {
		t.Fatalf("status=%d called=%v", res.Code, called)
	}
}

func TestCampaignSummaryNeverReportsNegativeRemaining(t *testing.T) {
	got := makeCampaignSummary("campaign", 2, 3, 4, 0)
	if got.Remaining != 0 {
		t.Fatalf("remaining=%d", got.Remaining)
	}
}

func TestEmbeddedJLRContactCampaignHasRequiredDeliveryMetadata(t *testing.T) {
	template, err := embeddedCampaignTemplate("jlr-contact")
	if err != nil {
		t.Fatal(err)
	}
	if template.ID != "jlr-contact" || template.Audience != "custom-member" {
		t.Fatalf("unexpected campaign routing metadata: %#v", template)
	}
	if strings.TrimSpace(template.Name) == "" || strings.TrimSpace(template.Subject) == "" {
		t.Fatalf("campaign must provide a name and subject: %#v", template)
	}
	if template.HeroImage != "/images/jlr-client-care-september-hero.png" || strings.TrimSpace(template.HeroImageAlt) == "" {
		t.Fatalf("campaign must provide the approved JLR hero and alt text: %#v", template)
	}
	if !strings.Contains(template.Markdown, "{{memberFirstName}}") {
		t.Fatal("campaign must retain the recipient greeting placeholder")
	}
}

func TestEmbeddedSeptemberSurveyCampaignHasSurveyAndEvidenceCTA(t *testing.T) {
	template, err := embeddedCampaignTemplate("survey-september-2026")
	if err != nil {
		t.Fatal(err)
	}
	if template.ID != surveyCampaignKind || template.Audience != customCampaignKind {
		t.Fatalf("unexpected campaign routing metadata: %#v", template)
	}
	if template.HeroImage != "/images/september-survey-2026-hero.jpg" || strings.TrimSpace(template.HeroImageAlt) == "" {
		t.Fatalf("survey campaign must provide an email-safe hero image: %#v", template)
	}
	for _, expected := range []string{
		"{{memberFirstName}}",
		"survey_38447815d17b0e954a4edbca1b9600c9",
		"Have your say — tell us what you need",
		"{.button}",
		"Full HV Replacement",
		"{{membersJoined}} members",
		"{{vehiclesRegisteredCount}} cars registered",
		"{{vehiclesSoHReadingsCount}} State of Health readings",
		"{{serviceFaultRecordsCount}} service and fault records",
		"1,000+ cars registered",
		"3,000 members",
		"My Data",
	} {
		if !strings.Contains(template.Markdown, expected) {
			t.Fatalf("survey campaign is missing %q", expected)
		}
	}
	if err := validateCustomCampaignDraft(customCampaignDraftRequest{
		Name:     template.Name,
		Subject:  template.Subject,
		Markdown: template.Markdown,
	}); err != nil {
		t.Fatalf("survey campaign template failed custom-campaign validation: %v", err)
	}
	if html := markdownToEmailHTML(template.Markdown); !strings.Contains(html, `border-radius:999px`) || !strings.Contains(html, `Have your say — tell us what you need`) {
		t.Fatalf("survey campaign must render its response action as a prominent pill button: %q", html)
	}
}

func TestEmbeddedPostMeetingNextStepsCampaignIsPrivateAndActionable(t *testing.T) {
	template, err := embeddedCampaignTemplate(postMeetingNextStepsTemplateID)
	if err != nil {
		t.Fatal(err)
	}
	if template.ID != postMeetingNextStepsTemplateID || template.Audience != "verified-members" {
		t.Fatalf("unexpected campaign routing metadata: %#v", template)
	}
	for _, expected := range []string{
		"{{firstName}}",
		"{{membersJoined}} members",
		"Response deadline: Friday 2 October 2026",
		"don't plan to publish the correspondence in full",
		"transparent as possible without compromising the work",
		"members understand our caution",
		"As soon as we hear anything from JLR, we will update the group",
		"case-by-case work",
		"explicit consent",
		"3,000 members",
		"what-we-have-asked-jlr-to-do-next",
		"{.button}",
	} {
		if !strings.Contains(template.Markdown, expected) {
			t.Fatalf("post-meeting campaign is missing %q", expected)
		}
	}
	if template.HeroImage != "/images/jlr-next-steps-2026-email.jpg" || strings.TrimSpace(template.HeroImageAlt) == "" {
		t.Fatalf("post-meeting campaign must provide its approved hero: %#v", template)
	}
}

func TestOctoberResponseEmailIncludesApprovedHero(t *testing.T) {
	template, err := embeddedCampaignTemplate(jlrResponseOctoberTemplateID)
	if err != nil {
		t.Fatal(err)
	}
	if template.HeroImage != "/images/jlr-response-october-2026-email.jpg" || strings.TrimSpace(template.HeroImageAlt) == "" {
		t.Fatalf("October campaign must include its email-safe hero: %#v", template)
	}
	html := marketingMessageHTML(template.Markdown, jlrResponseOctoberTemplateID, "https://ipace-owners.org/api/email-unsubscribe?campaign=preview&token=preview-token")
	if !strings.Contains(html, "https://ipace-owners.org/images/jlr-response-october-2026-email.jpg") || !strings.Contains(html, template.HeroImageAlt) {
		t.Fatal("October email preview did not embed the approved hero")
	}
}

func TestWhatNextEmailIncludesApprovedHeroAndSurvey(t *testing.T) {
	template, err := embeddedCampaignTemplate(whatNextOctoberTemplateID)
	if err != nil {
		t.Fatal(err)
	}
	if template.Audience != "verified-members" || template.HeroImage != "/images/where-next-october-2026-email.png" || strings.TrimSpace(template.HeroImageAlt) == "" {
		t.Fatalf("what-next campaign must include its verified audience and email-safe hero: %#v", template)
	}
	if !strings.Contains(template.Markdown, "/updates/jlr-letter-and-what-next/") || !strings.Contains(template.Markdown, "/member/surveys/") {
		t.Fatalf("what-next campaign must link the update and survey: %q", template.Markdown)
	}
	html := marketingMessageHTML(template.Markdown, whatNextOctoberTemplateID, "https://ipace-owners.org/api/email-unsubscribe?campaign=preview&token=preview-token")
	if !strings.Contains(html, "https://ipace-owners.org/images/where-next-october-2026-email.png") || !strings.Contains(html, template.HeroImageAlt) {
		t.Fatal("what-next email preview did not embed the approved hero")
	}
}

func TestMemberProgressEmailIncludesApprovedHeroAndUpdate(t *testing.T) {
	template, err := embeddedCampaignTemplate(memberProgressNovemberTemplateID)
	if err != nil {
		t.Fatal(err)
	}
	if template.Audience != "verified-members" || template.HeroImage != "/images/member-progress-motorway-v7.png" || strings.TrimSpace(template.HeroImageAlt) == "" {
		t.Fatalf("member-progress campaign must include its verified audience and email-safe hero: %#v", template)
	}
	for _, expected := range []string{"/updates/member-progress-november-2026/", "/updates/october-2026-member-priorities/", "legal preparation", "Member stories", "/member/dashboard/", "/member/account/", "Executive Office"} {
		if !strings.Contains(template.Markdown, expected) {
			t.Fatalf("member-progress campaign is missing %q", expected)
		}
	}
	html := marketingMessageHTML(template.Markdown, memberProgressNovemberTemplateID, "https://ipace-owners.org/api/email-unsubscribe?campaign=preview&token=preview-token")
	if !strings.Contains(html, "https://ipace-owners.org/images/member-progress-motorway-v7.png") || !strings.Contains(html, template.HeroImageAlt) {
		t.Fatal("member-progress email preview did not embed the approved hero")
	}
}

// Opt-in local fixture for browser visual QA; it uses no member data and never sends mail.
func TestRenderOctoberResponseEmailFixture(t *testing.T) {
	renderCampaignFixture(t, "OCTOBER_RESPONSE_EMAIL_PREVIEW", jlrResponseOctoberTemplateID)
}

func TestRenderDecemberProgressEmailFixture(t *testing.T) {
	renderCampaignFixture(t, "DECEMBER_PROGRESS_EMAIL_PREVIEW", memberProgressDecemberTemplateID)
}

func TestRenderYearInReviewEmailFixture(t *testing.T) {
	renderCampaignFixture(t, "YEAR_IN_REVIEW_EMAIL_PREVIEW", yearInReviewTemplateID)
}

func renderCampaignFixture(t *testing.T, env, id string) {
	t.Helper()
	target := os.Getenv(env)
	if target == "" {
		t.Skipf("set %s for local visual QA", env)
	}
	template, err := embeddedCampaignTemplate(id)
	if err != nil {
		t.Fatal(err)
	}
	markdown := renderMarketingMessageMarkdown(template.Markdown, campaignRecipient{Name: "Alex Owner", Email: "alex@example.com"})
	html := marketingMessageHTML(markdown, id, "https://ipace-owners.org/api/email-unsubscribe?campaign=preview&token=preview-token")
	if err := os.WriteFile(target, []byte(html), 0600); err != nil {
		t.Fatal(err)
	}
}

// Opt-in local fixture for browser visual QA; it uses no member data and never sends mail.
func TestRenderPostMeetingNextStepsEmailFixture(t *testing.T) {
	target := os.Getenv("POST_MEETING_NEXT_STEPS_PREVIEW")
	if target == "" {
		t.Skip("set POST_MEETING_NEXT_STEPS_PREVIEW for local visual QA")
	}
	template, err := embeddedCampaignTemplate(postMeetingNextStepsTemplateID)
	if err != nil {
		t.Fatal(err)
	}
	markdown := marketingTemplateMarkdown(template.Markdown, publicStatsSnapshot{
		JoinedOwners:        1624,
		VehiclesRegistered:  824,
		SOHReadings:         151,
		ServiceEventsLogged: 219,
	})
	markdown = renderMarketingMessageMarkdown(markdown, campaignRecipient{Name: "Alex Owner", Email: "alex@example.com"})
	html := marketingMessageHTML(markdown, postMeetingNextStepsTemplateID, "https://ipace-owners.org/api/email-unsubscribe?campaign=preview&token=preview-token")
	if err := os.WriteFile(target, []byte(html), 0600); err != nil {
		t.Fatal(err)
	}
}

func TestJLRContactCampaignUsesItsHolidayHeroImage(t *testing.T) {
	_, htmlBody, _, err := renderCustomCampaignEmail(customCampaignRecord{
		Kind:         jlrContactCampaignKind,
		Subject:      "JLR update",
		Markdown:     "Hi {{memberFirstName}},",
		HeroImage:    "/images/jlr-client-care-september-hero.png",
		HeroImageAlt: "View from a right-hand-drive electric car on a sunny English country road.",
	}, customCampaignAudience{}, customCampaignRecipient{Name: "Jane"})
	if err != nil {
		t.Fatal(err)
	}
	for _, expected := range []string{"/images/jlr-client-care-september-hero.png", "sunny English country road"} {
		if !strings.Contains(htmlBody, expected) {
			t.Fatalf("JLR campaign HTML missing %q: %s", expected, htmlBody)
		}
	}
}

func TestAllCampaignsUseMarkdownSources(t *testing.T) {
	for fileName, expectedID := range map[string]string{
		"campaign-reengagement":                  "registration-reminder",
		"member-referral":                        "member-referral",
		"all-members-drive":                      "reach-1000",
		"jlr-contact":                            "jlr-contact",
		"post-meeting-next-steps":                postMeetingNextStepsTemplateID,
		"jlr-response-october-2026":              jlrResponseOctoberTemplateID,
		"what-next-october-2026":                 whatNextOctoberTemplateID,
		"member-progress-november-2026":          memberProgressNovemberTemplateID,
		"survey-september-2026":                  "survey-september-2026",
		"survey-closing-reminder-september-2026": "survey-closing-reminder-september-2026",
	} {
		template, err := embeddedCampaignTemplate(fileName)
		if err != nil {
			t.Fatalf("load %q: %v", fileName, err)
		}
		if template.ID != expectedID {
			t.Fatalf("template ID = %q, want %q", template.ID, expectedID)
		}
	}
}

func TestAdminJLRContactPreviewRequiresAdmin(t *testing.T) {
	original := campaignAuthorize
	t.Cleanup(func() { campaignAuthorize = original })
	campaignAuthorize = func(context.Context, *http.Request) error { return context.Canceled }
	req := httptest.NewRequest(http.MethodPost, "/api/admin/jlr-contact-preview", strings.NewReader(`{}`))
	res := httptest.NewRecorder()
	AdminJLRContactPreview(res, req)
	if res.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestAdminSurveyCampaignPreviewRequiresAdmin(t *testing.T) {
	original := campaignAuthorize
	t.Cleanup(func() { campaignAuthorize = original })
	campaignAuthorize = func(context.Context, *http.Request) error { return context.Canceled }
	req := httptest.NewRequest(http.MethodPost, "/api/admin/survey-campaign-preview", strings.NewReader(`{}`))
	res := httptest.NewRecorder()
	AdminSurveyCampaignPreview(res, req)
	if res.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestCampaignDraftKindPreservesStaticCampaignKinds(t *testing.T) {
	for _, kind := range []string{jlrContactCampaignKind, surveyCampaignKind} {
		if got := campaignDraftKind(customCampaignDraftRequest{Kind: kind}); got != kind {
			t.Fatalf("campaignDraftKind(%q) = %q", kind, got)
		}
	}
}

func TestCampaignEmailPreviewUsesTheDeliveryTemplate(t *testing.T) {
	preview := makeCampaignEmailPreview(371, 12)
	if strings.TrimSpace(preview.Subject) == "" {
		t.Fatal("preview subject is empty")
	}
	for _, expected := range []string{"[A fresh, private sign-in link is inserted for each recipient]"} {
		if !strings.Contains(preview.Text, expected) {
			t.Fatalf("text preview missing %q: %q", expected, preview.Text)
		}
	}
	if strings.Contains(preview.Text, "{{.") {
		t.Fatalf("text preview contains an unresolved template field: %q", preview.Text)
	}
	for _, expected := range []string{"<!doctype html>", "Verify my account details", "/images/ipace-hero.png"} {
		if !strings.Contains(preview.HTML, expected) {
			t.Fatalf("HTML preview missing %q: %q", expected, preview.HTML)
		}
	}
}

func TestCampaignEmailUsesMarkdownContentAndSharedBranding(t *testing.T) {
	_, htmlBody, text := campaignEmailBodies(campaignRecipient{
		Name:      `<Jane & Co>`,
		CreatedAt: time.Date(2026, time.July, 22, 0, 0, 0, 0, time.UTC),
	}, "https://example.com/sign-in?a=1&b=2", 371, 12)
	for _, expected := range []string{
		"<!doctype html>",
		">I-PACE Owners</div>",
		"/images/ipace-hero.png",
		"Verify my account details",
		"https://example.com/sign-in?a=1&amp;b=2",
		"&lt;Jane",
	} {
		if !strings.Contains(htmlBody, expected) {
			t.Fatalf("HTML email missing %q", expected)
		}
	}
	for _, expected := range []string{"22 July 2026", "https://example.com/sign-in?a=1&b=2"} {
		if !strings.Contains(text, expected) {
			t.Fatalf("plain-text email missing rendered value %q: %q", expected, text)
		}
	}
	if strings.Contains(text, "{{.") || strings.Contains(htmlBody, "{{.") || strings.Contains(htmlBody, "<Jane") {
		t.Fatalf("rendered email contains an unresolved template field")
	}
	if strings.Contains(htmlBody, "/images/ipace-owners-logo") || strings.Count(htmlBody, "agreed that we could contact you") != 1 {
		t.Fatalf("HTML email contains a logo or duplicate consent footer: %q", htmlBody)
	}
	if strings.Index(text, "Verify your account details:") > strings.Index(text, "You are receiving this because") {
		t.Fatalf("plain-text action must appear before the consent footer: %q", text)
	}
}

func TestMemberReferralAudienceRequiresRegistrationAndContactConsent(t *testing.T) {
	joins := []campaignRecipient{{Name: "Jane Driver", Email: "jane+owners@example.com"}, {Name: "Not Registered", Email: "other@example.com"}}
	registered := map[string]string{"jane@example.com": "jane@example.com"}
	got := classifyMemberReferralRecipients(joins, registered)
	if len(got) != 1 || got[0].Email != "jane@example.com" {
		t.Fatalf("unexpected referral audience: %#v", got)
	}
}

func TestMemberReferralEmailRendersDynamicDataAndProvidesShares(t *testing.T) {
	preview := makeMemberReferralEmailPreview(371)
	if strings.TrimSpace(preview.Subject) == "" || strings.TrimSpace(preview.Text) == "" {
		t.Fatal("preview subject or text is empty")
	}
	if strings.Contains(preview.Text, "{{.") || strings.Contains(preview.HTML, "{{.") {
		t.Fatalf("preview contains an unresolved template field")
	}
	for _, expected := range []string{"<!doctype html>", "/images/ipace-hero.png", `href="https://ipace-owners.org/"`, "Facebook", "WhatsApp"} {
		if !strings.Contains(preview.HTML, expected) {
			t.Fatalf("HTML preview missing %q: %s", expected, preview.HTML)
		}
	}
	labels := map[string]bool{}
	for _, share := range preview.Shares {
		labels[share.Label] = true
	}
	for _, expected := range []string{"Facebook", "X", "Bluesky", "LinkedIn", "Instagram", "WhatsApp", "Email"} {
		if !labels[expected] {
			t.Fatalf("missing %s share action", expected)
		}
	}
	instagramURL := strings.Join([]string{"https:", "", "www.instagram.com", "ipaceowners", ""}, "/")
	for _, share := range preview.Shares {
		if share.Label == "Instagram" && share.URL != instagramURL {
			t.Fatalf("unexpected Instagram profile: %q", share.URL)
		}
	}
}

func TestMemberReferralShareButtonsCarrySuggestedCTAWhereSupported(t *testing.T) {
	expected := memberReferralShareMessage(412)
	if !strings.Contains(expected, "stronger together") || !strings.Contains(expected, "Own an I-PACE?") || !strings.Contains(expected, "help us reach 1,000") {
		t.Fatalf("suggested share CTA is incomplete: %q", expected)
	}
	for _, share := range memberReferralShareLinks(412) {
		parsed, err := url.Parse(share.URL)
		if err != nil {
			t.Fatalf("%s URL: %v", share.Label, err)
		}
		var actual string
		switch share.Label {
		case "Facebook":
			actual = parsed.Query().Get("quote")
		case "X", "Bluesky", "WhatsApp":
			actual = parsed.Query().Get("text")
		case "Email":
			actual = parsed.Query().Get("body")
		default:
			continue
		}
		if actual != expected {
			t.Fatalf("%s suggested text=%q", share.Label, actual)
		}
	}
}

func TestMemberReferralEmailUsesSharedBrandingAndActionButtons(t *testing.T) {
	_, htmlBody, text, _ := memberReferralEmailBodies(campaignRecipient{Name: "Jane"}, 371)
	for _, expected := range []string{
		">I-PACE Owners</div>",
		"/images/ipace-hero.png",
		`href="https://ipace-owners.org/"`,
		"www.facebook.com/sharer/sharer.php",
		"https://wa.me/",
		"www.instagram.com/ipaceowners/",
	} {
		if !strings.Contains(htmlBody, expected) {
			t.Fatalf("HTML email missing %q", expected)
		}
	}
	if !strings.Contains(text, "https://ipace-owners.org/") {
		t.Fatalf("plain-text email missing share fallback: %q", text)
	}
	if strings.Contains(htmlBody, "/images/ipace-owners-logo") {
		t.Fatalf("referral email must use the text masthead, not a logo image: %q", htmlBody)
	}
}

func TestAllMembersDriveEmailUsesRequestedRecruitmentMessage(t *testing.T) {
	preview := makeAllMembersDriveEmailPreview(412)
	for _, expected := range []string{
		"412 members",
		"Thank you for joining and adding your voice",
		"Thank you for your support",
		"17 July—less than two weeks ago",
		"I-PACE owners are stronger together",
		"Own an I-PACE? Add your voice",
		"shared concerns",
		"engage with us constructively on options for us all",
		"1,000 members in less than a month",
		"approximately 30,000 I-PACEs",
		"https://stillontheroad.co.uk/cars/jaguar/i-pace",
		"traction-battery faults",
		"Technical Service Bulletins",
		"Facebook",
		"WhatsApp",
	} {
		if !strings.Contains(preview.HTML, expected) && !strings.Contains(preview.Text, expected) {
			t.Fatalf("campaign preview missing %q", expected)
		}
	}
	if strings.Contains(preview.HTML, "{{.") || strings.Contains(preview.Text, "{{.") {
		t.Fatal("campaign preview contains unresolved template values")
	}
}

func TestAllMembersDrivePreviewRequiresAdmin(t *testing.T) {
	original := campaignAuthorize
	t.Cleanup(func() { campaignAuthorize = original })
	campaignAuthorize = func(context.Context, *http.Request) error { return context.Canceled }
	req := httptest.NewRequest(http.MethodPost, "/api/admin/all-members-drive-preview", strings.NewReader(`{}`))
	res := httptest.NewRecorder()
	AdminAllMembersDrivePreview(res, req)
	if res.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}
