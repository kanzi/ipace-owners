package ipace

import (
	"context"
	"encoding/xml"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
	"unicode/utf8"
)

func TestPublicStoriesRSS(t *testing.T) {
	old := publicStoryList
	t.Cleanup(func() { publicStoryList = old })
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"owners-stories":"public"}`)
	date := time.Date(2026, 12, 31, 12, 0, 0, 0, time.UTC)
	safe := memberStory{
		ID: "PublicID", Slug: "a-public-story-PublicID", Title: "Battery & range",
		IdentityUserID: "private-uid", ContactEmail: "private@example.org", ContactName: "private-name",
		DisplayName: "public-byline", AdminNotes: "review-note", MemberMessage: "private-message",
		Status: "published", PublishedAt: date,
		Consent:      memberStoryConsent{Website: true, ThirdParty: true, Truthful: true, Copyright: true},
		BodyMarkdown: "# Heading\n\n![original-file](story-media:photoID)\n\n**A fault** & <script>test</script>\n\nNot first paragraph",
		Media:        []memberStoryMedia{{ID: "photoID", Object: "member-stories/PublicID/photoID", Name: "original-file.jpg", Status: "ready", ContentType: "image/jpeg", URL: "https://temporary-signed.example/photo"}},
	}
	websiteOnly := safe
	websiteOnly.ID = "WebsiteID"
	websiteOnly.Slug = "website-only-WebsiteID"
	websiteOnly.Title = "Website-only story"
	websiteOnly.BodyMarkdown = "No syndication of this prose."
	websiteOnly.Media = nil
	websiteOnly.Consent.ThirdParty = false
	websiteOnly.PublishedAt = date.Add(-time.Hour)
	draft := websiteOnly
	draft.ID, draft.Title, draft.Status = "DraftID", "private draft", "draft"
	withdrawn := websiteOnly
	withdrawn.ID, withdrawn.Title, withdrawn.Consent.Website = "WithdrawnID", "withdrawn prose", false
	deleted := websiteOnly
	deleted.ID, deleted.Title, deleted.DeletedAt = "DeletedID", "deleted prose", date
	untruthful := websiteOnly
	untruthful.ID, untruthful.Title, untruthful.Consent.Truthful = "UnconfirmedID", "unconfirmed prose", false
	unsafe := websiteOnly
	unsafe.ID, unsafe.Title, unsafe.BodyMarkdown = "UnsafeID", "unsafe prose", "![unknown](story-media:missing)"
	publicStoryList = func(context.Context) ([]memberStory, error) {
		return []memberStory{draft, websiteOnly, withdrawn, deleted, untruthful, unsafe, safe}, nil
	}
	w := httptest.NewRecorder()
	Api(w, httptest.NewRequest(http.MethodGet, "/api/stories.xml", nil))
	var rss storyFeed
	if w.Code != http.StatusOK || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/rss+xml") ||
		w.Header().Get("Cache-Control") != "private, no-store" || xml.Unmarshal(w.Body.Bytes(), &rss) != nil ||
		rss.Version != "2.0" || len(rss.Items) != 2 {
		t.Fatal(w.Code, w.Body.String())
	}
	item := rss.Items[0]
	if item.Title != safe.Title || item.Link != storiesFeedSite+safe.Slug+"/" ||
		item.GUID != storiesFeedSite+safe.ID+"/" || item.Date != "Thu, 31 Dec 2026 12:00:00 +0000" ||
		item.Description != "A fault &amp; &lt;script&gt;test&lt;/script&gt;" {
		t.Fatal(item)
	}
	if rss.Items[1].Title != websiteOnly.Title || rss.Items[1].Description != "Read this published owner experience on our website." {
		t.Fatal(rss.Items[1])
	}
	for _, forbidden := range []string{"private-uid", "private@example.org", "private-name", "public-byline", "review-note", "private-message", "original-file", "story-media", "temporary-signed", "private draft", "withdrawn prose", "deleted prose", "unconfirmed prose", "unsafe prose", "No syndication", "Not first paragraph"} {
		if strings.Contains(w.Body.String(), forbidden) {
			t.Fatalf("feed contains %q", forbidden)
		}
	}
	// The same sanitised selection drives both representations; only RSS limits prose.
	selection := preparePublicStories([]memberStory{websiteOnly, draft, withdrawn, deleted, untruthful, unsafe})
	if len(selection) != 1 || selection[0].ID != websiteOnly.ID {
		t.Fatal("catalogue and feed must use one public selection")
	}

	// A slug change must not advertise a new feed item.
	safe.Slug = "revised-slug"
	safe.Media = nil
	safe.BodyMarkdown = "Revised prose"
	publicStoryList = func(context.Context) ([]memberStory, error) { return []memberStory{safe}, nil }
	w = httptest.NewRecorder()
	Api(w, httptest.NewRequest(http.MethodGet, "/api/stories.xml/", nil))
	rss = storyFeed{}
	if xml.Unmarshal(w.Body.Bytes(), &rss) != nil || len(rss.Items) != 1 || rss.Items[0].GUID != item.GUID || rss.Items[0].Link == item.Link {
		t.Fatal(w.Code, w.Body.String())
	}
	publicStoryList = func(context.Context) ([]memberStory, error) { return nil, errors.New("private storage error") }
	w = httptest.NewRecorder()
	Api(w, httptest.NewRequest(http.MethodGet, "/api/stories.xml", nil))
	if w.Code != http.StatusInternalServerError || strings.Contains(w.Body.String(), "private storage error") {
		t.Fatal(w.Code, w.Body.String())
	}
}

func TestStoriesRSSNeverLoadsMemberOnlyPreview(t *testing.T) {
	old := publicStoryList
	t.Cleanup(func() { publicStoryList = old })
	publicStoryList = func(context.Context) ([]memberStory, error) {
		t.Fatal("loaded private or unsupported stories")
		return nil, nil
	}
	for _, rule := range []string{"all", "admin", "off", "early-adopter", ""} {
		t.Setenv("MEMBER_FEATURE_ACCESS", `{"owners-stories":"`+rule+`"}`)
		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodGet, "/api/stories.xml", nil)
		r.Header.Set("Authorization", "Bearer any")
		Api(w, r)
		if w.Code != http.StatusNotFound {
			t.Fatal(rule, w.Code)
		}
	}
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"owners-stories":"public"}`)
	w := httptest.NewRecorder()
	Api(w, httptest.NewRequest(http.MethodPost, "/api/stories.xml", nil))
	if w.Code != http.StatusMethodNotAllowed {
		t.Fatal(w.Code)
	}
}

func TestStoryRSSExcerptUsesUnicodeBound(t *testing.T) {
	excerpt := storyFeedExcerpt(strings.Repeat("é", 240))
	if utf8.RuneCountInString(excerpt) != 221 || !strings.HasSuffix(excerpt, "…") {
		t.Fatal(excerpt)
	}
}
