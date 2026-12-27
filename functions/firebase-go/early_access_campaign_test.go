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
	if err != nil || preview.Eligible != 1 || preview.Confirmation != "SEND 1" || !strings.Contains(preview.Subject, "Boxing Day") || !strings.Contains(preview.Notice, "opted-in") || !strings.Contains(preview.HTML, "Report a bug") || strings.Contains(preview.HTML, "unsafe client override") {
		t.Fatalf("unexpected preview: %+v %v", preview, err)
	}
}
