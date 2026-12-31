package ipace

import (
	"context"
	"strings"
	"time"

	"google.golang.org/api/iterator"
)

const impactEarlyAccessTemplateID = "impact-early-access-boxing-day"

var marketingEarlyAccessAudience = loadEarlyAccessMarketingAudience

func approvedJourneyTester(user *firebaseUser) bool {
	return featureEnabledForUser(journeyFeature, user) &&
		(userHasRole(user, "admin") || userHasRole(user, "early-adopter") || userHasRole(user, memberExperiencesPreviewRole))
}

// The preference is taken from the newest Join record, as in the admin tester
// queue. Tied timestamps fail closed if either record withdraws interest.
type earlyAccessPreference struct {
	at      time.Time
	optedIn bool
}

func recordEarlyAccessPreference(preferences map[string]earlyAccessPreference, row joinRecord) {
	key := strings.ToLower(strings.TrimSpace(row.Contact.Email))
	if key == "" {
		return
	}
	previous, exists := preferences[key]
	if !exists || row.CreatedAt.After(previous.at) {
		preferences[key] = earlyAccessPreference{at: row.CreatedAt, optedIn: row.Membership.BetaTester}
	} else if row.CreatedAt.Equal(previous.at) && !row.Membership.BetaTester {
		preferences[key] = earlyAccessPreference{at: row.CreatedAt, optedIn: false}
	}
}

func earlyAccessCampaignAudience(consented []campaignRecipient, preferences map[string]earlyAccessPreference, approved map[string]bool) []campaignRecipient {
	result := []campaignRecipient{}
	for _, person := range consented {
		key := strings.ToLower(strings.TrimSpace(person.Email))
		if preferences[key].optedIn && approved[key] {
			result = append(result, person)
		}
	}
	return result
}

func loadEarlyAccessMarketingAudience(ctx context.Context) ([]campaignRecipient, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	joins, err := loadMarketingJoinConsents(ctx, db)
	if err != nil {
		return nil, err
	}
	consents, err := loadCommunicationsConsentRecords(ctx, db)
	if err != nil {
		return nil, err
	}
	preferences := map[string]earlyAccessPreference{}
	iter := db.Collection("joinSubmissions").Select("contact.email", "createdAt", "membership.betaTester").Documents(ctx)
	defer iter.Stop()
	for {
		doc, e := iter.Next()
		if e == iterator.Done {
			break
		}
		if e != nil {
			return nil, e
		}
		var row joinRecord
		if e := doc.DataTo(&row); e != nil {
			return nil, e
		}
		recordEarlyAccessPreference(preferences, row)
	}
	client, err := firebaseAuth(ctx)
	if err != nil {
		return nil, err
	}
	accounts := []campaignRecipient{}
	approved := map[string]bool{}
	users := client.Users(ctx, "")
	for {
		user, e := users.Next()
		if e == iterator.Done {
			break
		}
		if e != nil {
			return nil, e
		}
		key := strings.ToLower(strings.TrimSpace(user.Email))
		if key == "" || !preferences[key].optedIn || user.Disabled || !user.EmailVerified {
			continue
		}
		if !approvedJourneyTester(&firebaseUser{UID: user.UID, Claims: user.CustomClaims}) {
			continue
		}
		approved[key] = true
		accounts = append(accounts, campaignRecipient{Name: user.DisplayName, Email: user.Email})
	}
	return earlyAccessCampaignAudience(verifiedMarketingAudienceFromSources(joins, accounts, consents), preferences, approved), nil
}
