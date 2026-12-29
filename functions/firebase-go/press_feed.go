package ipace

import (
	"encoding/xml"
	"html"
	"net/http"
	"time"
)

type pressFeedItem struct {
	Title       string `xml:"title"`
	Link        string `xml:"link"`
	GUID        string `xml:"guid"`
	Description string `xml:"description"`
	Date        string `xml:"pubDate"`
}

type pressFeed struct {
	XMLName     xml.Name        `xml:"rss"`
	Version     string          `xml:"version,attr"`
	Title       string          `xml:"channel>title"`
	Link        string          `xml:"channel>link"`
	Description string          `xml:"channel>description"`
	Items       []pressFeedItem `xml:"channel>item"`
}

func writePressFeed(w http.ResponseWriter, articles []PressArticle) {
	feed := pressFeed{Version: "2.0", Title: "I-PACE Owners Advocacy Group — In the press", Link: "https://ipace-owners.org/in-the-press/", Description: "Published press coverage of the Jaguar I-PACE and its owners."}
	for _, article := range articles {
		date, err := time.Parse(time.DateOnly, article.Date)
		if err != nil {
			continue
		}
		// RSS readers may render description text as HTML after decoding XML.
		feed.Items = append(feed.Items, pressFeedItem{Title: article.Publication + " — " + article.Title, Link: article.URL, GUID: article.URL, Description: html.EscapeString(article.Summary), Date: date.Format(time.RFC1123Z)})
	}
	data, err := xml.Marshal(feed)
	if err != nil {
		http.Error(w, "Feed unavailable", 500)
		return
	}
	w.Header().Set("Content-Type", "application/rss+xml; charset=utf-8")
	w.Write([]byte(xml.Header))
	w.Write(data)
}
