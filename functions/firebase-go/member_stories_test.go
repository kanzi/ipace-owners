package ipace

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestValidStoryUUID(t *testing.T) {
	tests := []struct {
		id    string
		valid bool
	}{
		{"0f8fad5b-d9cb-469f-a165-70867728950e", true},
		{"0f8fad5b-d9cb-469f-a165-70867728950E", true},
		{"story-123", false},
		{"0f8fad5b-d9cb-169f-a165-70867728950e", false},
		{"0f8fad5b-d9cb-469f-7165-70867728950e", false},
	}
	for _, test := range tests {
		if got := validStoryUUID(test.id); got != test.valid {
			t.Errorf("validStoryUUID(%q) = %v, want %v", test.id, got, test.valid)
		}
	}
}

func TestStoryMediaBucketUsesDedicatedBucketOnly(t *testing.T) {
	t.Setenv("MEMBER_STORY_MEDIA_BUCKET", "")
	t.Setenv("CAMPAIGN_MEDIA_BUCKET", "campaign-media")
	if got := storyMediaBucket(); got != "" {
		t.Fatalf("storyMediaBucket() = %q, want empty when dedicated bucket is missing", got)
	}
	t.Setenv("MEMBER_STORY_MEDIA_BUCKET", "member-story-media")
	if got := storyMediaBucket(); got != "member-story-media" {
		t.Fatalf("storyMediaBucket() = %q, want dedicated bucket", got)
	}
}

func TestStorySigningServiceAccountReadsRuntimeIdentity(t *testing.T) {
	t.Setenv("STORAGE_SIGNING_SERVICE_ACCOUNT", "ipace-functions@example.iam.gserviceaccount.com")
	if got := storySigningServiceAccount(); got != "ipace-functions@example.iam.gserviceaccount.com" {
		t.Fatalf("storySigningServiceAccount() = %q", got)
	}
}

func TestValidStorySharePlatforms(t *testing.T) {
	for _, platform := range []string{"facebook", "x", "whatsapp", "linkedin", "instagram", "tiktok", "copy", "native"} {
		if !validStorySharePlatform(platform) {
			t.Errorf("valid share platform %q was rejected", platform)
		}
	}
	for _, platform := range []string{"", "email", "https://example.com", "Facebook"} {
		if validStorySharePlatform(platform) {
			t.Errorf("invalid share platform %q was accepted", platform)
		}
	}
}

func TestPruneExpiredStoryMediaRemovesOnlyOldPendingItems(t *testing.T) {
	now := time.Date(2026, 10, 28, 12, 0, 0, 0, time.UTC)
	story := memberStory{Media: []memberStoryMedia{
		{ID: "old-pending", Status: "pending", CreatedAt: now.Add(-31 * time.Minute)},
		{ID: "recent-pending", Status: "pending", CreatedAt: now.Add(-5 * time.Minute)},
		{ID: "old-ready", Status: "ready", CreatedAt: now.Add(-time.Hour)},
	}}
	if !pruneExpiredStoryMedia(&story, now) || len(story.Media) != 2 || story.Media[0].ID != "recent-pending" || story.Media[1].ID != "old-ready" {
		t.Fatalf("unexpected media after pruning: %#v", story.Media)
	}
}

func TestFilterStoryMediaKeepsOnlySubmittedMediaIDs(t *testing.T) {
	media := []memberStoryMedia{{ID: "image-1"}, {ID: "video-1"}, {ID: "image-2"}}
	filtered := filterStoryMedia(media, stringArray{" video-1 ", "missing"})
	if len(filtered) != 1 || filtered[0].ID != "video-1" {
		t.Fatalf("unexpected filtered media: %#v", filtered)
	}
}

func TestStoryEvidenceAcceptsOnlyOwnedLinkedRecords(t *testing.T) {
	snapshot := memberSnapshot{
		VehicleRecords: []vehicleRecord{{ID: "vehicle-1", Vehicle: vehicleDetails{Registration: "AB12 CDE", ModelYear: "2020"}}},
		ServiceEvents: []serviceEventRecord{
			{ID: "service-1", VehicleID: "vehicle-1", EventType: "repair"},
			{ID: "eo-1", VehicleID: "vehicle-1", EventType: "executive-office-contact"},
			{ID: "other-car", VehicleID: "vehicle-2", EventType: "fault"},
		},
		BatteryReadings: []batteryReadingRecord{{ID: "soh-1", VehicleID: "vehicle-1"}, {ID: "other-soh", VehicleID: "vehicle-2"}},
	}
	evidence, ok := storyEvidence(snapshot, "vehicle-1", []string{"service-1", "eo-1", "eo-1"}, []string{"soh-1"})
	if !ok || evidence.ServiceEventCount != 2 || evidence.ExecutiveContacts != 1 || evidence.SOHReadingCount != 1 {
		t.Fatalf("unexpected evidence summary: %#v, ok=%v", evidence, ok)
	}
	if _, ok = storyEvidence(snapshot, "vehicle-1", []string{"other-car"}, nil); ok {
		t.Fatal("accepted a service record belonging to another vehicle")
	}
	if _, ok = storyEvidence(snapshot, "vehicle-1", nil, []string{"other-soh"}); ok {
		t.Fatal("accepted an SoH reading belonging to another vehicle")
	}
}

func TestStoryEvidenceAcceptsRegisteredVehicleWithoutRegistration(t *testing.T) {
	snapshot := memberSnapshot{VehicleRecords: []vehicleRecord{{ID: "vehicle-1", Vehicle: vehicleDetails{VINLast6: "123456", ModelYear: "2019"}}}}
	evidence, ok := storyEvidence(snapshot, "vehicle-1", nil, nil)
	if !ok || evidence.VehicleLabel != "VIN …123456" {
		t.Fatalf("VIN-only registered vehicle was rejected: %#v, ok=%v", evidence, ok)
	}
}

func TestPublicMemberStoryOmitsPrivateReviewAndEvidenceIdentifiers(t *testing.T) {
	public := publicMemberStory{ID: "story-1", DisplayName: "Owner A", Title: "My experience", BodyMarkdown: "Story", PublishedAt: time.Now(), Evidence: publicStoryEvidence{VehicleLabel: "AB12 CDE", ServiceEventCount: 2}}
	encoded, err := json.Marshal(public)
	if err != nil {
		t.Fatal(err)
	}
	text := string(encoded)
	for _, forbidden := range []string{"contactEmail", "contactName", "identityUserId", "serviceEventIds", "sohReadingIds", "adminNotes", "analysis", "consent"} {
		if containsJSONKey(text, forbidden) {
			t.Fatalf("public story exposed %q: %s", forbidden, text)
		}
	}
}

func TestStorySlugIsStableAndBounded(t *testing.T) {
	got := storySlug("Three modules replaced — and one failed again", "abcdef123456")
	if got != "three-modules-replaced-and-one-failed-again-abcdef12" {
		t.Fatalf("unexpected slug %q", got)
	}
}

func TestMemberStoryResponseKeepsClarificationButOmitsPrivateReviewMaterial(t *testing.T) {
	story := memberStory{
		ContactName: "Private name", ContactEmail: "private@example.com", AdminNotes: "Internal",
		MemberMessage: "Please clarify the date.", Analysis: &memberStoryAnalysis{Sentiment: "frustrated", Grammar: []string{"internal note"}},
		Revisions: []memberStoryRevision{{Editor: "admin"}}, ConsentHistory: []memberStoryConsent{{Website: true}},
	}
	got := memberStoryForOwner(story)
	if got.ContactName != "" || got.ContactEmail != "" || got.AdminNotes != "" || got.Revisions != nil || got.ConsentHistory != nil {
		t.Fatalf("member response retained private review data: %#v", got)
	}
	if got.Analysis == nil || got.Analysis.Sentiment != "frustrated" || len(got.Analysis.Grammar) != 0 {
		t.Fatalf("member response did not retain only the useful analysis summary: %#v", got.Analysis)
	}
	if got.MemberMessage != "Please clarify the date." {
		t.Fatalf("member clarification was removed: %#v", got)
	}
}

func TestStoryApprovalRequiresPublicationConsentAndReadyMedia(t *testing.T) {
	story := memberStory{Title: "A story", DisplayName: "Owner", BodyMarkdown: strings.Repeat("experience ", 10), Consent: memberStoryConsent{Website: true, Truthful: true}}
	if message := storyApprovalError(story); message != "" {
		t.Fatalf("valid text-only story was rejected: %s", message)
	}
	story.Consent.Truthful = false
	if message := storyApprovalError(story); message == "" {
		t.Fatal("story without truthfulness confirmation was accepted")
	}
	story.Consent.Truthful = true
	story.Media = []memberStoryMedia{{Status: "pending"}}
	story.Consent.Copyright = true
	if message := storyApprovalError(story); message == "" {
		t.Fatal("story with pending media was accepted")
	}
}

func TestStoryMarkdownLinksOnlyReferenceReadyUploadedImages(t *testing.T) {
	media := []memberStoryMedia{
		{ID: "photo-1", ContentType: "image/jpeg", Status: "ready"},
		{ID: "video-1", ContentType: "video/mp4", Status: "ready"},
		{ID: "pending-photo", ContentType: "image/png", Status: "pending"},
	}
	if message := storyMarkdownMediaError("Before\n\n![Battery warning](story-media:photo-1)\n\nAfter", media); message != "" {
		t.Fatalf("ready uploaded image was rejected: %s", message)
	}
	for _, markdown := range []string{
		"[External site](https://example.com)",
		"![Remote image](https://example.com/photo.jpg)",
		"![Pending](story-media:pending-photo)",
		"![Unknown](story-media:missing-photo)",
	} {
		if message := storyMarkdownMediaError(markdown, media); message == "" {
			t.Fatalf("unsupported link was accepted: %q", markdown)
		}
	}
	if message := storyMarkdownMediaError("![Video](story-media:video-1)", media); message != "" {
		t.Fatalf("ready uploaded video was rejected: %s", message)
	}
}

func TestStoryTitleIsDerivedFromFirstMeaningfulLine(t *testing.T) {
	got := storyTitleFromMarkdown("\n\n## What happened\n\nThe battery failed without warning.")
	if got != "The battery failed without warning." {
		t.Fatalf("derived title = %q", got)
	}
}

func TestMemberStoryNamesUsePreferenceAndLegalNameFallback(t *testing.T) {
	snapshot := memberSnapshot{JoinRecords: []joinRecord{{
		Contact:    contactRecord{Name: "Join Name"},
		Membership: membershipRecord{DisplayName: "BatteryFan"},
	}}}
	contact, display := memberStoryNamesFromRecords(snapshot, "Alexandra Owner")
	if contact != "Alexandra Owner" || display != "BatteryFan" {
		t.Fatalf("names = %q, %q", contact, display)
	}

	snapshot.JoinRecords[0].Membership.DisplayName = ""
	contact, display = memberStoryNamesFromRecords(snapshot, "Alexandra Owner")
	if contact != "Alexandra Owner" || display != "Alexandra" {
		t.Fatalf("fallback names = %q, %q", contact, display)
	}
}

func containsJSONKey(value, key string) bool {
	return len(value) > 0 && stringContains(value, `"`+key+`"`)
}

func stringContains(value, part string) bool {
	for i := 0; i+len(part) <= len(value); i++ {
		if value[i:i+len(part)] == part {
			return true
		}
	}
	return false
}

func TestVisibleMemberStoriesHidesDeleted(t *testing.T) {
	stories := []memberStory{{ID: "draft", Status: "draft"}, {ID: "deleted", Status: "deleted"}, {ID: "published", Status: "published"}}
	visible := visibleMemberStories(stories)
	if len(visible) != 2 || visible[0].ID != "draft" || visible[1].ID != "published" {
		t.Fatalf("unexpected visible stories: %#v", visible)
	}
}

func TestDeletedStoriesExcludedFromMemberExport(t *testing.T) {
	rows := memberExperienceRows([]memberStory{{ID: "removed", Status: "deleted", Title: "private deleted story"}, {ID: "active", Status: "draft", Title: "active story"}})
	for _, row := range rows {
		for _, field := range row {
			if field == "private deleted story" {
				t.Fatal("deleted story leaked into member export")
			}
		}
	}
	if len(rows) != 2 {
		t.Fatalf("got %d export rows, want heading and one story", len(rows))
	}
}

func TestStoryDeleteRequiresConfirmationBeforeStorage(t *testing.T) {
	for _, body := range []string{`{}`, `{"id":"story","confirmation":"delete"}`, `not json`} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodDelete, "/api/member/stories", strings.NewReader(body))
		memberStoryDelete(w, r, &firebaseUser{UID: "member"})
		if w.Code != http.StatusBadRequest {
			t.Fatalf("body %q returned %d", body, w.Code)
		}
	}
}

func TestAdminStoryDeleteRejectsUnauthenticatedRequest(t *testing.T) {
	response := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/admin/stories", strings.NewReader(`{"id":"story","action":"delete","confirmation":"DELETE"}`))
	AdminStories(response, request)
	if response.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated delete returned %d, want 401", response.Code)
	}
}

func TestPublishedStoryPrivacy(t *testing.T) {
	const uid = "private-uid-123"
	const filename = "private-uid-123.jpg"
	fixture := func() memberStory {
		return memberStory{
			ID: "storyID", IdentityUserID: uid, Status: "published",
			ContactEmail: "private@example.org", AdminNotes: "internal notes",
			Consent:      memberStoryConsent{Website: true, Truthful: true, Copyright: true},
			BodyMarkdown: "![" + filename + "](story-media:photoID) ![Battery warning](story-media:photoID)",
			Media:        []memberStoryMedia{{ID: "photoID", Object: "member-stories/storyID/photoID", Name: filename, ContentType: "image/jpeg", Status: "ready", URL: "https://example.org/" + uid}},
		}
	}
	story := fixture()
	if !preparePublicStory(&story) || story.Media[0].URL != "" {
		t.Fatal("safe story rejected or stale URL retained")
	}
	story.Media[0].URL = "https://example.org/" + story.Media[0].Object
	data, err := json.Marshal(publishedStoryView(story))
	if err != nil {
		t.Fatal(err)
	}
	for _, forbidden := range []string{uid, filename, story.ContactEmail, story.AdminNotes} {
		if strings.Contains(string(data), forbidden) {
			t.Fatalf("private data in public story: %s", data)
		}
	}
	if !strings.Contains(string(data), "Photo 1") || strings.Contains(string(data), "Battery warning") {
		t.Fatal("expected generated labels for all inline media")
	}
	for name, change := range map[string]func(*memberStory){
		"legacy key":          func(s *memberStory) { s.Media[0].Object = "member-stories/" + uid + "/storyID/photoID.jpg" },
		"unapproved":          func(s *memberStory) { s.Status = "submitted" },
		"deleted":             func(s *memberStory) { s.DeletedAt = time.Now() },
		"withdrawn":           func(s *memberStory) { s.Consent.Website = false },
		"missing rights":      func(s *memberStory) { s.Consent.Copyright = false },
		"pending":             func(s *memberStory) { s.Media[0].Status = "pending" },
		"pasted private path": func(s *memberStory) { s.BodyMarkdown += "member-stories/" + uid + "/storyID/photoID.jpg" },
	} {
		s := fixture()
		change(&s)
		if preparePublicStory(&s) {
			t.Errorf("allowed %s", name)
		}
	}
}

func TestStoryUploadCompletionOnlyTakesPendingObjects(t *testing.T) {
	media := memberStoryMedia{ID: "photoID", Status: "pending", Object: "pending/storyID/photoID"}
	if !pendingStoryUpload(media, "photoID") || pendingStoryUpload(media, "other") {
		t.Fatal("expected only the matching reservation")
	}
	media.Object = storyMediaObject("storyID", media.ID)
	if pendingStoryUpload(media, "photoID") {
		t.Fatal("retained objects must never be deleted on retry")
	}
}

func TestPrepareStoryPublication(t *testing.T) {
	const legacy = "member-stories/owner/story/photo.jpg"
	const retained = "member-stories/story/photo"
	for _, tc := range []struct {
		name, source string
		wantCopies   int
		wantFailure  bool
	}{
		{"legacy", legacy, 1, false},
		{"already migrated", retained, 0, false},
		{"different owner", "member-stories/other/story/photo.jpg", 0, true},
		{"unexpected path", "pending/story/photo", 0, true},
		{"second copy fails", legacy, 2, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			story := memberStory{ID: "story", Title: "My experience", IdentityUserID: "owner", Status: "approved",
				Media: []memberStoryMedia{{ID: "photo", Name: "original.jpg", Object: tc.source, Status: "ready"}}}
			if tc.wantCopies == 2 {
				story.Media = append(story.Media, memberStoryMedia{ID: "clip", Name: "movie.mp4", Object: "member-stories/owner/story/clip.mp4", Status: "ready"})
			}
			copies := 0
			err := prepareStoryPublication(t.Context(), &story, func(_ context.Context, from, to string) error {
				copies++
				if copies == 2 {
					return errors.New("storage unavailable")
				}
				if from != legacy || to != retained {
					t.Fatal("wrong copy source or destination")
				}
				return nil
			})
			if (err != nil) != tc.wantFailure || copies != tc.wantCopies {
				t.Fatalf("copies %d, error %v", copies, err)
			}
			if tc.wantFailure {
				if story.Status != "approved" || !story.PublishedAt.IsZero() || story.Slug != "" || story.Media[0].Object != tc.source {
					t.Fatal("failed migration changed the approved story")
				}
			} else if story.Status != "published" || story.PublishedAt.IsZero() || story.Slug == "" || story.Media[0].Object != retained {
				t.Fatal("incomplete publication")
			}
		})
	}
}

func TestPublicStoryMarkdownNeverUsesPrivateCaptions(t *testing.T) {
	labels := map[string]string{"a": "Photo 1", "b": "Video 2"}
	for _, alt := range []string{" Owner Name.jpg ", strings.Repeat("x", 200) + ".jpg", "A &amp; B.jpg", "Cafe\u0301.png", "Owner\nName", "Owner[1", "private-uid-123"} {
		body := "Before ![" + alt + "](story-media:a) and ![" + alt + "](story-media:b) after."
		got, ok := publicStoryMarkdown(body, labels)
		if !ok || got != "Before ![Photo 1](story-media:a) and ![Video 2](story-media:b) after." {
			t.Fatal("untrusted caption survived or surrounding prose changed")
		}
	}
	for _, body := range []string{"![Owner](story-media:unknown)", "![Owner]name](story-media:a)", "![Owner](story-media:a", "![Owner](https://example.org)"} {
		if _, ok := publicStoryMarkdown(body, labels); ok {
			t.Fatal("unsafe or malformed media reference was accepted")
		}
	}
}

type memoryStoryStore map[string]memberStory

func (m memoryStoryStore) newID() string { return "generated" }
func (m memoryStoryStore) read(id string) (memberStory, time.Time, error) {
	s, ok := m[id]
	if !ok {
		return s, time.Time{}, errStoryNotFound
	}
	return s, s.UpdatedAt, nil
}
func (m memoryStoryStore) create(s memberStory) error {
	if _, exists := m[s.ID]; exists {
		return errors.New("already exists")
	}
	m[s.ID] = s
	return nil
}
func (m memoryStoryStore) update(s memberStory, version time.Time) error {
	if old, ok := m[s.ID]; !ok || !old.UpdatedAt.Equal(version) {
		return errors.New("wrong version")
	}
	m[s.ID] = s
	return nil
}

func TestMemberStoryRetryPersistence(t *testing.T) {
	store := memoryStoryStore{}
	const id = "0f8fad5b-d9cb-469f-a165-70867728950e"
	save := func(key, uid, body string, want int) {
		t.Helper()
		w := httptest.NewRecorder()
		persistMemberStory(w, memberStory{ID: key, IdentityUserID: uid, Status: "draft", BodyMarkdown: body, UpdatedAt: time.Now().UTC()}, storySaveRequest{}, store)
		if w.Code != want {
			t.Fatalf("save %q: %d %s", key, w.Code, w.Body.String())
		}
	}
	save(id, "owner", "First save", 200)
	first := store[id]
	if first.ID != id || first.CreatedAt.IsZero() {
		t.Fatal("missing requested document")
	}
	save(id, "owner", "Retry", 200)
	retry := store[id]
	if len(store) != 1 || retry.BodyMarkdown != "Retry" || !retry.CreatedAt.Equal(first.CreatedAt) || len(retry.Revisions) != 1 {
		t.Fatal("retry did not update original document")
	}
	save("not-a-uuid", "owner", "Invalid", 400)
	save(id, "other", "Wrong owner", 403)
	if len(store) != 1 || store[id].BodyMarkdown != "Retry" || store[id].IdentityUserID != "owner" {
		t.Fatal("rejected save changed storage")
	}
}

func TestAdminStoryLookupRequiresAdmin(t *testing.T) {
	w := httptest.NewRecorder()
	AdminStories(w, httptest.NewRequest(http.MethodGet, "/api/admin/stories?id=story-1", nil))
	if w.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated detail returned %d", w.Code)
	}
}
