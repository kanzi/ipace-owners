package ipace

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestAdminStatsRejectsNonGETRequests(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/api/admin/stats", nil)
	res := httptest.NewRecorder()
	AdminStats(res, req)
	if res.Code != http.StatusMethodNotAllowed {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestComputeMemberStatsBucketsJoinsByDay(t *testing.T) {
	stats := computeMemberStats([]joinRecord{
		{CreatedAt: time.Date(2026, time.August, 12, 8, 0, 0, 0, time.UTC), Contact: contactRecord{Email: "first@example.com", Country: "United Kingdom"}},
		{CreatedAt: time.Date(2026, time.August, 12, 18, 0, 0, 0, time.UTC), Contact: contactRecord{Email: "second@example.com", Country: "United Kingdom"}},
		{CreatedAt: time.Date(2026, time.August, 13, 9, 0, 0, 0, time.UTC), Contact: contactRecord{Email: "third@example.com", Country: "France"}},
	}, map[string]memberAccountStatus{
		"first@example.com":  {Registered: true, VerifiedAt: time.Date(2026, time.August, 12, 10, 0, 0, 0, time.UTC)},
		"second@example.com": {Registered: true, VerifiedAt: time.Date(2026, time.August, 13, 10, 0, 0, 0, time.UTC)},
	}, nil)
	if len(stats.JoinedTimeline) != 2 || stats.JoinedTimeline[0] != (timelineBucket{Label: "2026-08-12", Count: 2}) || stats.JoinedTimeline[1] != (timelineBucket{Label: "2026-08-13", Count: 1}) {
		t.Fatalf("timeline=%#v", stats.JoinedTimeline)
	}
	if stats.VerifiedCount != 2 || len(stats.VerifiedTimeline) != 2 || stats.VerifiedTimeline[0] != (timelineBucket{Label: "2026-08-12", Count: 1}) {
		t.Fatalf("verified=%#v", stats)
	}
	if len(stats.CountryBreakup) != 2 || stats.CountryBreakup[0] != (countryBreakdown{Country: "United Kingdom", Joined: 2, Registered: 2, Verified: 2}) || stats.CountryBreakup[1] != (countryBreakdown{Country: "France", Joined: 1}) {
		t.Fatalf("countries=%#v", stats.CountryBreakup)
	}
}

func TestComputeMemberStatsCountsEachEmailOnceAtItsFirstJoin(t *testing.T) {
	stats := computeMemberStats([]joinRecord{
		{ID: "later", CreatedAt: time.Date(2026, time.August, 13, 9, 0, 0, 0, time.UTC), Contact: contactRecord{Email: "owner@example.com", Country: "France"}},
		{ID: "first", CreatedAt: time.Date(2026, time.August, 12, 9, 0, 0, 0, time.UTC), Contact: contactRecord{Email: "OWNER@example.com", Country: "United Kingdom"}},
	}, map[string]memberAccountStatus{
		"owner@example.com": {Registered: true},
	}, nil)
	if stats.TotalMembers != 1 {
		t.Fatalf("total members=%d, want 1", stats.TotalMembers)
	}
	if got := stats.JoinedTimeline; len(got) != 1 || got[0] != (timelineBucket{Label: "2026-08-12", Count: 1}) {
		t.Fatalf("timeline=%#v", got)
	}
	if got := stats.CountryBreakup; len(got) != 1 || got[0] != (countryBreakdown{Country: "United Kingdom", Joined: 1, Registered: 1}) {
		t.Fatalf("countries=%#v", got)
	}
}

func TestComputeMemberStatsUsesVehicleCountryAndConservativeUKPlateInference(t *testing.T) {
	stats := computeMemberStats([]joinRecord{
		{IdentityUserID: "vehicle-country", Contact: contactRecord{Email: "country@example.com"}},
		{IdentityUserID: "uk-plate", Contact: contactRecord{Email: "plate@example.com"}},
		{IdentityUserID: "unknown", Contact: contactRecord{Email: "unknown@example.com"}},
	}, nil, []vehicleRecord{
		{IdentityUserID: "vehicle-country", Vehicle: vehicleDetails{Country: "IE"}},
		{IdentityUserID: "uk-plate", Vehicle: vehicleDetails{Registration: "AB12 CDE"}},
		{IdentityUserID: "unknown", Vehicle: vehicleDetails{Registration: "not a plate"}},
	})
	got := map[string]countryBreakdown{}
	for _, row := range stats.CountryBreakup {
		got[row.Country] = row
	}
	for _, country := range []string{"IE", "GB", "Unknown"} {
		if got[country].Joined != 1 {
			t.Fatalf("%s row = %#v", country, got[country])
		}
	}
}

func TestComputeMemberStatsUsesUnknownForConflictingVehicleCountries(t *testing.T) {
	stats := computeMemberStats([]joinRecord{
		{IdentityUserID: "multi-country", Contact: contactRecord{Email: "owner@example.com"}},
	}, nil, []vehicleRecord{
		{IdentityUserID: "multi-country", Vehicle: vehicleDetails{Country: "GB"}},
		{IdentityUserID: "multi-country", Vehicle: vehicleDetails{Country: "IE"}},
	})
	if got := stats.CountryBreakup; len(got) != 1 || got[0] != (countryBreakdown{Country: "Unknown", Joined: 1}) {
		t.Fatalf("countries=%#v", got)
	}
}

func TestPublishedDashboardStatsUsesOnlyEligibleEvidenceConsent(t *testing.T) {
	now := time.Date(2026, time.August, 22, 12, 0, 0, 0, time.UTC)
	joins := []joinRecord{
		{Contact: contactRecord{Email: "included@example.com"}, UserEmailHash: "included", Consents: consentRecord{Contact: true, AnonymisedAnalysis: true}},
		{Contact: contactRecord{Email: "opted-out@example.com"}, UserEmailHash: "opted-out", Consents: consentRecord{Contact: true}},
		{Contact: contactRecord{Email: "excluded@example.com"}, UserEmailHash: "excluded", Consents: consentRecord{Contact: true, AnonymisedAnalysis: true}, Review: reviewRecord{Status: "excluded"}},
	}
	vehicles := []vehicleRecord{
		{ID: "included", UserEmailHash: "included", Review: reviewRecord{Status: "new"}},
		{ID: "opted-out", UserEmailHash: "opted-out", Review: reviewRecord{Status: "new"}},
		{ID: "excluded", UserEmailHash: "excluded", Review: reviewRecord{Status: "new"}},
	}
	got := publishedDashboardStats(joins, vehicles, nil, nil, now)
	if got.JoinedOwners != 3 || got.OwnersContributed != 1 || got.VehiclesRegistered != 1 {
		t.Fatalf("published dashboard stats = %+v", got)
	}
}

func TestIndexVehiclesByMemberUsesIdentityBeforeEmailHash(t *testing.T) {
	vehicles := []vehicleRecord{
		{IdentityUserID: "member-1", UserEmailHash: "member-1-hash"},
		{UserEmailHash: "member-2-hash"},
	}
	indexed := indexVehiclesByMember(vehicles)
	if got := len(indexed["identity:member-1"]); got != 1 {
		t.Fatalf("identity index contains %d vehicles, want 1", got)
	}
	if got := len(indexed["email-hash:member-2-hash"]); got != 1 {
		t.Fatalf("email-hash index contains %d vehicles, want 1", got)
	}
	if got := len(indexed["email-hash:member-1-hash"]); got != 1 {
		t.Fatalf("identity-linked vehicle's email-hash index contains %d vehicles, want 1", got)
	}
}

func TestAdminStatsRequiresSignIn(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/admin/stats", nil)
	res := httptest.NewRecorder()
	AdminStats(res, req)
	if res.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestAdminStatsRequiresAdministrator(t *testing.T) {
	originalRequireAdmin := adminStatsRequireAdmin
	t.Cleanup(func() { adminStatsRequireAdmin = originalRequireAdmin })
	adminStatsRequireAdmin = func(context.Context, *http.Request) (*firebaseUser, error) {
		return nil, authorizationFailure(http.StatusForbidden, "Admin role required", errors.New("admin role required"))
	}

	req := httptest.NewRequest(http.MethodGet, "/api/admin/stats", nil)
	req.Header.Set("Authorization", "Bearer test-token")
	res := httptest.NewRecorder()
	AdminStats(res, req)
	if res.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestComputeServiceEventStatsKeepsEachRecord(t *testing.T) {
	stats := computeServiceEventStats([]serviceEventRecord{
		{EventType: "repair", OccurredAt: "2026-09-01", FinalFixAt: "2026-09-04", ServiceProviderName: "Provider A"},
		{EventType: "repair", OccurredAt: "2026-09-01", FinalFixAt: "2026-09-10", ServiceProviderName: "Provider A"},
	})
	if stats.TotalEvents != 2 || stats.EventsWithFinalFix != 2 || len(stats.EventTypeAggregates) != 1 || len(stats.ProviderAggregates) != 1 {
		t.Fatalf("stats=%#v", stats)
	}
	agg := stats.ProviderAggregates[0]
	if agg.Label != "Provider A" || agg.EventCount != 2 || agg.DurationCount != 2 || agg.MinDays == nil || *agg.MinDays != 3 || agg.MaxDays == nil || *agg.MaxDays != 9 || agg.MedianDays == nil || *agg.MedianDays != 6 || agg.AvgDays == nil || *agg.AvgDays != 6 {
		t.Fatalf("aggregate=%#v", agg)
	}
}

func TestServiceEventsByModelYearCountsVehiclesAndRecordsSeparately(t *testing.T) {
	vehicles := []vehicleRecord{
		{ID: "v1", IdentityUserID: "u1", Vehicle: vehicleDetails{ModelYear: "2022"}},
		{ID: "v2", IdentityUserID: "u2", Vehicle: vehicleDetails{ModelYear: "2022"}},
		{ID: "v3", IdentityUserID: "u3", Vehicle: vehicleDetails{ModelYear: "2024"}},
	}
	services := []serviceEventRecord{
		{VehicleID: "v1", IdentityUserID: "u1", EventType: "fault", Campaigns: []string{"H570", "H571"}},
		{VehicleID: "v1", IdentityUserID: "u1", EventType: "repair"},
		{VehicleID: "v3", IdentityUserID: "u3", EventType: "recall"},
		{VehicleID: "v2", IdentityUserID: "wrong", EventType: "fault"},
		{VehicleID: "missing", IdentityUserID: "u4", EventType: "fault"},
		{VehicleID: "v2", IdentityUserID: "u2", EventType: "fault", Review: reviewRecord{Status: "deleted"}},
	}
	stats := computeServiceEventStatsWithVehicles(services, vehicles)
	if len(stats.ModelYearBreakup) != 2 {
		t.Fatalf("rows=%#v", stats.ModelYearBreakup)
	}
	y22 := stats.ModelYearBreakup[0]
	if y22.ModelYear != "2022" || y22.Vehicles != 2 || y22.VehiclesWithEvents != 1 || y22.Events != 2 || y22.Faults != 1 || y22.Repairs != 1 || y22.BatteryCampaigns != 1 {
		t.Fatalf("2022=%#v", y22)
	}
	y24 := stats.ModelYearBreakup[1]
	if y24.ModelYear != "2024" || y24.Vehicles != 1 || y24.VehiclesWithEvents != 1 || y24.Recalls != 1 {
		t.Fatalf("2024=%#v", y24)
	}
}

func TestComputeServiceEventStatsDoesNotClassifyNoDisputeAsDisputed(t *testing.T) {
	stats := computeServiceEventStats([]serviceEventRecord{
		{EventType: "inspection", DisputeStatus: "none"},
		{EventType: "repair", DisputeStatus: "still-disputed"},
	})
	if len(stats.EventTypeAggregates) != 2 || len(stats.DisputeStatusBreakup) != 1 {
		t.Fatalf("stats=%#v", stats)
	}
	if stats.DisputeStatusBreakup[0] != (demographicBucket{Label: "Still disputed", Count: 1}) {
		t.Fatalf("disputes=%#v", stats.DisputeStatusBreakup)
	}
}

func TestComputeServiceEventStatsNormalisesProvidersAndUsesVerifiedDates(t *testing.T) {
	staleDays := 999
	stats := computeServiceEventStats([]serviceEventRecord{
		{EventType: "fault", OccurredAt: "2026-09-01", FinalFixAt: "2026-09-01", ServiceProviderName: "Sytner Jaguar, Northampton"},
		{EventType: "fault", OccurredAt: "2026-09-01", FinalFixAt: "2026-09-11", ServiceProviderName: "sytner JLR Northampton — NN1 2AB"},
		{EventType: "fault", DaysToFinalFix: &staleDays, ServiceProviderName: "Sytner Northampton"},
		{EventType: "fault", OccurredAt: "2026-09-01", FinalFixAt: "2026-09-06", ServiceProviderID: "provider-1", ServiceProviderName: "Canonical Provider"},
		{EventType: "fault", OccurredAt: "2026-09-01", FinalFixAt: "2026-09-08", ServiceProviderID: "PROVIDER-1", ServiceProviderName: "Old Provider Spelling"},
		{EventType: "fault", Review: reviewRecord{Status: "deleted"}, ServiceProviderName: "Deleted Provider"},
	})
	if stats.TotalEvents != 5 || stats.EventsWithFinalFix != 4 || len(stats.ProviderAggregates) != 2 {
		t.Fatalf("stats=%#v", stats)
	}
	byProvider := map[string]resolutionAggregate{}
	for _, aggregate := range stats.ProviderAggregates {
		byProvider[aggregate.Label] = aggregate
	}
	northampton := byProvider["Sytner Northampton"]
	if northampton.EventCount != 3 || northampton.DurationCount != 2 || northampton.MedianDays == nil || *northampton.MedianDays != 5 || northampton.AvgDays == nil || *northampton.AvgDays != 5 {
		t.Fatalf("northampton=%#v providers=%#v", northampton, stats.ProviderAggregates)
	}
	canonical := byProvider["Canonical Provider"]
	if canonical.EventCount != 2 || canonical.DurationCount != 2 || canonical.MedianDays == nil || *canonical.MedianDays != 6 {
		t.Fatalf("canonical=%#v providers=%#v", canonical, stats.ProviderAggregates)
	}
}

func TestEvidenceDashboardAccess(t *testing.T) {
	original := adminStatsRequireAdmin
	t.Cleanup(func() { adminStatsRequireAdmin = original })
	for _, code := range []int{401, 403} {
		if code == 403 {
			adminStatsRequireAdmin = func(context.Context, *http.Request) (*firebaseUser, error) {
				return nil, authorizationFailure(http.StatusForbidden, "Admin role required", errors.New("member"))
			}
		}
		w := httptest.NewRecorder()
		routeAPI(w, httptest.NewRequest("GET", "/api/admin/evidence", nil))
		if w.Code != code || w.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatalf("status %d cache %q", w.Code, w.Header().Get("Cache-Control"))
		}
	}
}

func TestEvidenceDashboardProjection(t *testing.T) {
	group := []publicSOHCohort{{Label: "cohort", Count: 10}}
	distribution := []publicDistributionBucket{{Label: "cars", Count: 10}}
	snapshot := publicStatsSnapshot{VehiclesRegistered: 10, SOHByMileage: group, SOHByModelYear: group, SOHByModelYearAndMileage: group, SOHDistribution: distribution, ModelYearDistribution: distribution}
	for _, admin := range []bool{false, true} {
		w := httptest.NewRecorder()
		writeEvidenceSnapshot(w, snapshot, admin)
		var got publicStatsSnapshot
		if err := json.NewDecoder(w.Body).Decode(&got); err != nil {
			t.Fatal(err)
		}
		if got.VehiclesRegistered != 10 || len(got.SOHByModelYear) != 1 {
			t.Fatal("shared stats missing")
		}
		want := 0
		if admin {
			want = 1
		}
		if len(got.SOHByMileage) != want || len(got.SOHByModelYearAndMileage) != want || len(got.SOHDistribution) != want || len(got.ModelYearDistribution) != want || got.SOHByMileage == nil {
			t.Fatal("incorrect breakdown visibility")
		}
	}
}

func TestPublicEvidenceBars(t *testing.T) {
	var vehicles []vehicleRecord
	var events []serviceEventRecord
	for _, id := range []string{"a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"} {
		vehicles = append(vehicles, vehicleRecord{ID: id, IdentityUserID: id, UserEmailHash: id, Vehicle: vehicleDetails{ModelYear: "2020"}})
		events = append(events, serviceEventRecord{VehicleID: id, EventType: "executive-office-contact"})
		for _, date := range []string{"2026-01-07", "2026-01-08", "2026-01-29", "2026-04-01", "", "2025-12-30", "2030-01-01"} {
			events = append(events, serviceEventRecord{VehicleID: id, EventType: "fault", OccurredAt: "2026-01-01", FinalFixAt: date})
		}
	}
	events = append(events, events[0], serviceEventRecord{VehicleID: "a", EventType: "executive-office-contact", Review: reviewRecord{Status: "excluded"}})
	consent := map[string]bool{}
	for i, v := range vehicles[:10] {
		consent[v.UserEmailHash] = true
		snapshot := aggregatePublicStats(vehicles, nil, events, consent, 0, 0, time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC))
		w := httptest.NewRecorder()
		writeEvidenceSnapshot(w, snapshot, false)
		var got publicStatsSnapshot
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		if len(got.SOHDistribution) != 0 || got.PublicModelYears != nil {
			t.Fatal("private fields exposed")
		}
		if i < 9 {
			if len(got.ModelYearDistribution)+len(got.ServiceTypes)+len(got.FaultFixTimes) != 0 {
				t.Fatal("small group published")
			}
			continue
		}
		if len(got.ModelYearDistribution) != 1 || got.ModelYearDistribution[0].Count != 10 || len(got.ServiceTypes) != 2 || got.ServiceTypes[0].Label != "Executive Office" || got.ServiceTypes[0].Count != 11 || len(got.FaultFixTimes) != 4 {
			t.Fatalf("unexpected bars: %+v", got)
		}
		for _, b := range got.FaultFixTimes {
			if b.Count != 10 {
				t.Errorf("wrong fault band: %+v", b)
			}
		}
	}
}
