package ipace

import (
	"context"
	"strings"
	"testing"
	"time"
)

func TestEarlyAccessAudienceStrictlyIntersectsConsentInterestAndAccess(t *testing.T) {
	now := time.Now()
	preferences := map[string]earlyAccessPreference{}
	for _, email := range []string{"eligible@example.org", "withdrawn@example.org", "unapproved@example.org", "no-consent@example.org"} {
		recordEarlyAccessPreference(preferences, joinRecord{CreatedAt: now, Contact: contactRecord{Email: email}, Membership: membershipRecord{BetaTester: true}})
	}
	recordEarlyAccessPreference(preferences, joinRecord{CreatedAt: now.Add(time.Hour), Contact: contactRecord{Email: "withdrawn@example.org"}})
	recordEarlyAccessPreference(preferences, joinRecord{CreatedAt: now, Contact: contactRecord{Email: "withdrawn@example.org"}, Membership: membershipRecord{BetaTester: true}})
	consented := []campaignRecipient{{Email: "eligible@example.org"}, {Email: "withdrawn@example.org"}, {Email: "unapproved@example.org"}, {Email: "never-opted-in@example.org"}}
	approved := map[string]bool{"eligible@example.org": true, "withdrawn@example.org": true, "no-consent@example.org": true, "never-opted-in@example.org": true}
	got := earlyAccessCampaignAudience(consented, preferences, approved)
	if len(got) != 1 || got[0].Email != "eligible@example.org" {
		t.Fatalf("unexpected targeted audience: %+v", got)
	}
}

func TestEarlyAccessCampaignUsesLockedServerTemplateAndNarrowAudience(t *testing.T) {
	original := marketingEarlyAccessAudience
	stats := marketingMessageStats
	t.Cleanup(func() { marketingEarlyAccessAudience = original; marketingMessageStats = stats })
	marketingEarlyAccessAudience = func(context.Context) ([]campaignRecipient, error) {
		return []campaignRecipient{{Name: "Alex Owner", Email: "alex@example.org"}}, nil
	}
	marketingMessageStats = func(context.Context) (publicStatsSnapshot, error) { return publicStatsSnapshot{}, nil }
	preview, err := previewMarketingMessage(context.Background(), marketingMessageRequest{TemplateID: impactEarlyAccessTemplateID, Subject: "unsafe client override", Markdown: "override"})
	if strings.Contains(preview.Text, "{.button}") || !strings.Contains(preview.Text, "#how-to-use\n") || !strings.Contains(preview.Text, "#journey-impact-calculator\n") {
		t.Fatal("plain-text links must work without markup")
	}
	if err != nil || preview.Eligible != 1 || preview.Confirmation != "SEND 1" || preview.Subject != "What will the 90% capacity limit mean for you?" || !strings.Contains(preview.HTML, "300 journeys") || !strings.Contains(preview.HTML, "#journey-impact-calculator") || !strings.Contains(preview.HTML, "#how-to-use") || strings.Contains(preview.HTML, "suggest a feature") || !strings.Contains(preview.Notice, "opted-in") || !strings.Contains(preview.HTML, "Report a bug") || strings.Contains(preview.HTML, "unsafe client override") {
		t.Fatalf("unexpected preview: %+v %v", preview, err)
	}
}

func TestCalculatorReleaseKeepsTesterAudience(t *testing.T) {
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"owners-stories":"public","incontrol-journeys":"all"}`)
	member := &firebaseUser{UID: "member"}
	if featureEnabledForUser(journeyFeature, nil) || !featureEnabledForUser(journeyFeature, member) || approvedJourneyTester(member) {
		t.Fatal("calculator access must require sign-in and must not grant tester approval")
	}
	member.Claims = map[string]any{"roles": []any{memberExperiencesPreviewRole}}
	if !approvedJourneyTester(member) {
		t.Fatal("approved tester excluded")
	}
}
