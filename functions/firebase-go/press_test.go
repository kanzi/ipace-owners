package ipace

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"net/url"
	"strings"
	"testing"
)

func TestPressNormalisation(t *testing.T) {
	if got := pressURL("https://NEWS.example/report?utm_medium=feed&id=45&fbclid=abc#title"); got != "https://news.example/report?id=45" {
		t.Fatal(got)
	}
	for _, v := range []string{"http://news.example/a", "javascript:alert(1)", "https://user@news.example", "https://news.example:8080/", "https://127.0.0.1/", "https://host.local/", "https://example.org/?a=%zz", "https://news.example/" + strings.Repeat("a", 2048)} {
		if pressURL(v) != "" {
			t.Errorf("accepted %.48s", v)
		}
	}
	for _, v := range []string{"127.0.0.1:443", "169.254.169.254:443", "10.0.0.1:443", "172.16.1.1:443", "192.168.2.3:443", "100.64.0.1:443", "[::1]:443", "[::ffff:127.0.0.1]:443", "[2001:db8::1]:443", "8.8.8.8:80", "203.0.113.1:443"} {
		if pressDestination(v) {
			t.Errorf("allowed %s", v)
		}
	}
	if !pressDestination("8.8.8.8:443") {
		t.Fatal("blocked public HTTPS")
	}
}

func TestPressRoutes(t *testing.T) {
	a, l, s, d := pressAdmin, pressList, pressSave, pressDraft
	t.Cleanup(func() { pressAdmin, pressList, pressSave, pressDraft = a, l, s, d })
	entries, err := pressDefaults()
	if err != nil || len(entries) != 10 {
		t.Fatal("press seed", err, len(entries))
	}
	calls := 0
	pressList = func(context.Context) ([]pressRecord, error) {
		calls++
		var rows []pressRecord
		for _, r := range entries {
			r.Notes = "internal"
			r.Contact = "private@example.org"
			rows = append(rows, r)
		}
		return rows, nil
	}
	auth := 401
	pressAdmin = func(context.Context, *http.Request) (*firebaseUser, error) {
		if auth != 200 {
			return nil, authorizationFailure(auth, "restricted", nil)
		}
		return &firebaseUser{UID: "editor"}, nil
	}
	call := func(method, path, body string, want int) string {
		t.Helper()
		w := httptest.NewRecorder()
		Api(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		if w.Code != want || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("%s %d %.120s", path, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	const public = "/api/press"
	const admin = "/api/admin/press"
	for _, auth = range []int{401, 403} {
		call("GET", admin, "", auth)
		call("POST", admin, "{}", auth)
	}
	call("POST", public, "{}", 405)
	if calls != 0 {
		t.Fatal("unauthorised store access")
	}
	raw := call("GET", public, "", 200)
	for _, k := range []string{"private@example", "internal", "contact", "notes", "revision", "published", "status", "msn.com", "www.telegraph.co.uk", "www.nacionale.com", "utm_source"} {
		if strings.Contains(raw, k) {
			t.Errorf("unexpected public field or draft %s", k)
		}
	}
	var page struct {
		Articles []PressArticle `json:"articles"`
	}
	if err = json.Unmarshal([]byte(raw), &page); err != nil || len(page.Articles) != 7 || strings.Count(raw, `"mention":"named"`) != 3 {
		t.Fatal("unexpected catalogue", err)
	}
	auth = 200
	if !strings.Contains(call("GET", admin, "", 200), "private@example") {
		t.Fatal("missing private fields")
	}
	const record = `{"url":"https://news.example/post?utm_source=x","status":"Not contacted","mention":"unknown"}`
	const save = `{"action":"save","record":` + record + `}`
	for _, bad := range []string{"", "null", "{}", "{", save + save, strings.Repeat(" ", 100000) + save, strings.Replace(save, "unknown", "fake", 1), strings.Replace(save, "https", "http", 1), strings.Replace(save, `"url"`, `"published":true,"url"`, 1), strings.Replace(save, `"url"`, `"date":"2026-02-30","url"`, 1), strings.Replace(save, `"action"`, `"extract":"discard","action"`, 1), strings.Replace(save, `"action"`, `"extra":true,"action"`, 1)} {
		call("POST", admin, bad, 400)
	}
	pressSave = func(_ context.Context, r pressRecord) error {
		if r.URL != "https://news.example/post" || r.Published {
			t.Fatal("unexpected saved draft")
		}
		return nil
	}
	if !strings.Contains(call("POST", admin, save, 200), `"revision":1`) {
		t.Fatal("revision missing")
	}
	pressSave = func(context.Context, pressRecord) error { return errPressConflict }
	call("POST", admin, save, 409)
	pressDraft = func(context.Context, string, string) (pressSuggestion, error) {
		return pressSuggestion{}, errors.New("sensitive cause")
	}
	if strings.Contains(call("POST", admin, strings.Replace(save, "save", "analyse", 1), 422), "sensitive cause") {
		t.Fatal("source error leaked")
	}
}

func TestPressAnalysis(t *testing.T) {
	m, f := pressModel, pressRead
	t.Cleanup(func() { pressModel, pressRead = m, f })
	base, _ := url.Parse("https://news.example/story")
	body := "<script>secret</script><article>Report on the I-PACE Owners Advocacy Group and the battery restrictions reported by owners in December 2026. <a href='/contact'>Contact</a></article>"
	source, err := pressText(strings.NewReader(body), base)
	if err != nil || strings.Contains(source, "secret") || !strings.Contains(source, "https://news.example/contact") {
		t.Fatal(source, err)
	}
	if _, err := pressText(strings.NewReader(strings.Repeat("x", 2<<20+1)), base); err == nil {
		t.Fatal("oversize response")
	}
	fetches := 0
	pressRead = func(context.Context, string) (string, error) { fetches++; return source, nil }
	pressModel = func(_ context.Context, prompt string, _ map[string]any, dest any) error {
		if !strings.Contains(prompt, "I-PACE Owners Advocacy Group") {
			t.Fatal("missing source")
		}
		*dest.(*pressSuggestion) = pressSuggestion{Summary: "Report", Mention: "named", Evidence: "I-PACE Owners Advocacy Group", Contact: "https://news.example/contact"}
		return nil
	}
	result, err := analysePress(context.Background(), base.String(), "")
	if err != nil || result.Mention != "named" || result.Contact == "" {
		t.Fatal(result, err)
	}
	pressModel = func(_ context.Context, _ string, _ map[string]any, dest any) error {
		*dest.(*pressSuggestion) = pressSuggestion{Summary: "Report", Mention: "named", Evidence: "made up", Contact: "invented@example.org"}
		return nil
	}
	result, err = analysePress(context.Background(), base.String(), source)
	if err != nil || fetches != 1 || result.Mention != "unknown" || result.Contact != "" {
		t.Fatal(result, err)
	}
}

func TestPressPinnedRequest(t *testing.T) {
	ips := []netip.Addr{netip.MustParseAddr("8.8.8.8")}
	lookup := func(_ context.Context, network, name string) ([]netip.Addr, error) {
		if network != "ip4" || name != "news.example." {
			t.Fatalf("unexpected resolution %q %q", network, name)
		}
		return ips, nil
	}
	u, _ := url.Parse("https://news.example/item%2Fpress?id=5")
	req, err := pressRequest(context.Background(), u, lookup)
	if err != nil || req.URL.String() != "https://8.8.8.8/item%2Fpress?id=5" || req.Host != "news.example" {
		t.Fatal(req, err)
	}
	ips = append(ips, netip.MustParseAddr("127.0.0.1"))
	if _, err := pressRequest(context.Background(), u, lookup); err == nil {
		t.Fatal("mixed destination accepted")
	}
	for _, location := range []string{"http://news.example/report", "https://localhost/", "https://news.example:444/", "https://name@news.example/"} {
		next, _ := u.Parse(location)
		if _, err := pressRequest(context.Background(), next, lookup); err == nil {
			t.Error(location)
		}
	}
}

func TestPublicPressRSS(t *testing.T) {
	old := pressList
	t.Cleanup(func() { pressList = old })
	published := pressRecord{Published: true, Status: "Not contacted", Notes: "private note", Contact: "private contact", PressArticle: PressArticle{
		URL: "https://news.example/report?a=1&b=2", Title: "Battery & range", Date: "2026-12-24", Publication: "News", Summary: "Owners <comment> & respond", Mention: "named"}}
	draft := published
	draft.Published = false
	draft.Title = "secret draft"
	invalid := published
	invalid.URL = "javascript:untrusted"
	pressList = func(context.Context) ([]pressRecord, error) { return []pressRecord{draft, published, invalid}, nil }
	w := httptest.NewRecorder()
	Api(w, httptest.NewRequest("GET", "/api/press.xml", nil))
	var rss pressFeed
	if w.Code != 200 || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/rss+xml") || xml.Unmarshal(w.Body.Bytes(), &rss) != nil || rss.Version != "2.0" || len(rss.Items) != 1 {
		t.Fatal(w.Code, w.Body.String())
	}
	item := rss.Items[0]
	if item.Link != published.URL || item.GUID != item.Link || item.Title != "News — Battery & range" || item.Date != "Thu, 24 Dec 2026 00:00:00 +0000" || item.Description != "Owners &lt;comment&gt; &amp; respond" || strings.Contains(w.Body.String(), "private") {
		t.Fatal(w.Body.String())
	}
}
