package ipace

import (
	"fmt"
	"strings"
	"testing"
)

// Each byte describes one synthetic member. These are pure policy tests:
// no handlers, provider clients, credentials or production data.
func FuzzCampaignConsent(f *testing.F) {
	f.Add([]byte{0, 1, 3, 7, 15, 31, 63, 127, 255})
	f.Add([]byte{59, 123, 251, 57})
	f.Fuzz(func(t *testing.T, flags []byte) {
		if len(flags) > 64 {
			t.Skip()
		}
		joins := map[string]marketingJoinConsent{}
		prefs := map[string]communicationsConsentRecord{}
		testers := map[string]earlyAccessPreference{}
		approved := map[string]bool{}
		var legacy []campaignRecipient
		want := map[string]bool{}
		for i, b := range flags {
			address := fmt.Sprintf("member%d@example.org", i)
			joinOK, contactOK, blocked := b&1 != 0, b&2 != 0, b&4 != 0
			optedIn, allowed := b&8 != 0, b&16 != 0
			person := campaignRecipient{Email: address}
			joins[canonicalCampaignEmail(address)] = marketingJoinConsent{Recipient: person, Contact: joinOK}
			prefs[emailFingerprint(address)] = communicationsConsentRecord{Contact: contactOK, DeliveryBlocked: blocked}
			testers[address] = earlyAccessPreference{optedIn: optedIn}
			approved[address] = allowed
			if b&32 != 0 {
				legacy = append(legacy, person)
			}
			if b&64 != 0 {
				legacy = append(legacy, campaignRecipient{Email: strings.ToUpper(address)})
			}
			if b&128 != 0 {
				legacy = append(legacy, person, person)
			}
			if joinOK && contactOK && !blocked {
				want[address] = optedIn && allowed
			}
		}
		audience := marketingAudienceFromSources(joins, legacy, prefs)
		if len(audience) != len(want) {
			t.Fatal("wrong audience size")
		}
		seen := map[string]bool{}
		for _, person := range audience {
			if _, ok := want[person.Email]; !ok || seen[person.Email] {
				t.Fatal("unexpected or duplicate recipient")
			}
			seen[person.Email] = true
		}
		for _, person := range earlyAccessCampaignAudience(audience, testers, approved) {
			if !want[person.Email] {
				t.Fatal("tester requires both approval and opt-in")
			}
			delete(want, person.Email)
		}
		for _, expected := range want {
			if expected {
				t.Fatal("eligible tester omitted")
			}
		}
	})
}

func FuzzPublicCohortPrivacy(f *testing.F) {
	f.Add([]byte{0, 9, 10, 11, 20, 21})
	f.Add([]byte{10, 9, 10, 10})
	f.Fuzz(func(t *testing.T, sizes []byte) {
		if len(sizes) > 64 {
			t.Skip()
		}
		groups := map[string]*sohCohortValues{}
		for i := 0; i+1 < len(sizes); i += 2 {
			label := fmt.Sprint(i)
			n := int(sizes[i])
			groups[label] = &sohCohortValues{label: label, readings: make([]float64, n), ages: make([]float64, min(n, int(sizes[i+1])))}
		}
		for _, row := range publishedSOHCohorts(groups) {
			g := groups[row.Label]
			if g == nil || len(g.readings) < 10 || row.Count != len(g.readings) {
				t.Fatal("unexpected public cohort")
			}
			if (row.ApproxMedianAgeYears != nil) != (len(g.ages) >= 10) {
				t.Fatal("age needs its own minimum sample")
			}
			delete(groups, row.Label)
		}
		for _, g := range groups {
			if len(g.readings) >= 10 {
				t.Fatal("eligible cohort omitted")
			}
		}
	})
}
