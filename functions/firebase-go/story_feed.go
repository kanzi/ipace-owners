package ipace

import (
	"encoding/xml"
	"html"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

const storiesFeedSite = "https://ipace-owners.org/member-stories/"

type storyFeedItem struct {
	Title       string `xml:"title"`
	Link        string `xml:"link"`
	GUID        string `xml:"guid"`
	Description string `xml:"description"`
	Date        string `xml:"pubDate,omitempty"`
}

type storyFeed struct {
	XMLName     xml.Name        `xml:"rss"`
	Version     string          `xml:"version,attr"`
	Title       string          `xml:"channel>title"`
	Link        string          `xml:"channel>link"`
	Description string          `xml:"channel>description"`
	Language    string          `xml:"channel>language"`
	Items       []storyFeedItem `xml:"channel>item"`
}

var (
	storyFeedAddress   = regexp.MustCompile(`^[a-zA-Z0-9_-]+$`)
	storyFeedHeading   = regexp.MustCompile(`(?m)^\s{0,3}#{1,6}\s+.*$`)
	storyFeedPrefix    = regexp.MustCompile(`(?m)^\s*(>\s*|[-*+]\s+|\d+[.)]\s+)`)
	storyFeedParagraph = regexp.MustCompile(`\n\s*\n`)
	storyFeedLink      = regexp.MustCompile(`\[([^\]]+)\]\([^)]*\)`)
)

// Link readers to the same short first meaningful paragraph used for public
// cards, but do not syndicate story prose without separate third-party consent.
func storyFeedExcerpt(body string) string {
	body = strings.ReplaceAll(strings.ReplaceAll(body, "\r\n", "\n"), "\r", "\n")
	for _, paragraph := range storyFeedParagraph.Split(body, -1) {
		text := publicStoryMediaRef.ReplaceAllString(paragraph, "")
		text = storyFeedHeading.ReplaceAllString(text, "")
		text = storyFeedPrefix.ReplaceAllString(text, "")
		text = storyFeedLink.ReplaceAllString(text, "$1")
		text = strings.NewReplacer("*", "", "_", "", "`", "", "~", "").Replace(text)
		text = strings.Join(strings.Fields(text), " ")
		if text == "" {
			continue
		}
		if utf8.RuneCountInString(text) > 220 {
			runes := []rune(text)
			text = string(runes[:220])
			if space := strings.LastIndex(text, " "); space > 0 {
				text = text[:space]
			}
			text = strings.TrimSpace(text) + "…"
		}
		// RSS readers can treat descriptions as HTML after XML decoding.
		return html.EscapeString(text)
	}
	return ""
}

func writeStoriesFeed(w http.ResponseWriter, stories []memberStory) {
	feed := storyFeed{
		Version: "2.0", Title: "I-PACE Owners Advocacy Group — Owners’ stories",
		Link: storiesFeedSite, Description: "Published personal experiences from I-PACE owners.", Language: "en-GB",
	}
	for _, story := range stories {
		if !storyFeedAddress.MatchString(story.ID) {
			continue
		}
		slug := story.Slug
		if !storyFeedAddress.MatchString(slug) {
			slug = story.ID
		}
		item := storyFeedItem{
			Title: story.Title, Link: storiesFeedSite + url.PathEscape(slug) + "/",
			GUID:        storiesFeedSite + url.PathEscape(story.ID) + "/",
			Description: "Read this published owner experience on our website.",
		}
		if story.Consent.ThirdParty {
			if excerpt := storyFeedExcerpt(story.BodyMarkdown); excerpt != "" {
				item.Description = excerpt
			}
		}
		if !story.PublishedAt.IsZero() {
			item.Date = story.PublishedAt.UTC().Format(time.RFC1123Z)
		}
		feed.Items = append(feed.Items, item)
	}
	data, err := xml.Marshal(feed)
	if err != nil {
		http.Error(w, "Feed unavailable", 500)
		return
	}
	w.Header().Set("Content-Type", "application/rss+xml; charset=utf-8")
	_, _ = w.Write([]byte(xml.Header))
	_, _ = w.Write(data)
}
