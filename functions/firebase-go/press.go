package ipace

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

//go:embed press-seed.json
var pressSeed []byte

// Only explicitly public fields belong here. Do not embed the private record in API responses.
type PressArticle struct {
	URL         string `json:"url" firestore:"url"`
	Publication string `json:"publication" firestore:"publication"`
	Title       string `json:"title" firestore:"title"`
	Date        string `json:"date" firestore:"date"`
	Author      string `json:"author" firestore:"author"`
	Summary     string `json:"summary" firestore:"summary"`
	Mention     string `json:"mention" firestore:"mention"`
}
type pressRecord struct {
	PressArticle
	Published bool   `json:"published" firestore:"published"`
	Contact   string `json:"contact" firestore:"contact"`
	Status    string `json:"status" firestore:"status"`
	Notes     string `json:"notes" firestore:"notes"`
	Revision  int64  `json:"revision" firestore:"revision"`
}

var (
	pressAdmin       = requireAdmin
	pressList        = loadPress
	pressSave        = savePress
	pressDraft       = analysePress
	errPressConflict = errors.New("press record changed")
)

var pressDomain = regexp.MustCompile(`^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$`)

func pressURL(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.User != nil || !strings.Contains(u.Hostname(), ".") || strings.ContainsAny(u.Host, ":%\\") || len(raw) > 2048 {
		return ""
	}
	u.Host = strings.ToLower(u.Host)
	if !pressDomain.MatchString(u.Host) || strings.HasSuffix(u.Host, ".localhost") || strings.HasSuffix(u.Host, ".local") || strings.HasSuffix(u.Host, ".internal") {
		return ""
	}
	u.Fragment = ""
	q, err := url.ParseQuery(u.RawQuery)
	if err != nil {
		return ""
	}
	for k := range q {
		key := strings.ToLower(k)
		if strings.HasPrefix(key, "utm_") || key == "fbclid" || key == "gclid" {
			q.Del(k)
		}
	}
	u.RawQuery = q.Encode()
	u.ForceQuery = false
	if u.Path == "" {
		u.Path = "/"
	}
	if len(u.String()) > 2048 {
		return ""
	}
	return u.String()
}

func (r *pressRecord) valid() bool {
	r.URL = pressURL(r.URL)
	if r.URL == "" || r.Revision < 0 || r.Revision > 1e9 {
		return false
	}
	for field, max := range map[*string]int{&r.Publication: 120, &r.Title: 300, &r.Author: 160, &r.Summary: 800, &r.Contact: 1000, &r.Notes: 4000} {
		*field = strings.TrimSpace(*field)
		if utf8.RuneCountInString(*field) > max {
			return false
		}
	}
	if r.Date != "" {
		if _, err := time.Parse(time.DateOnly, r.Date); err != nil {
			return false
		}
	}
	switch r.Mention {
	case "named", "related", "unknown":
	default:
		return false
	}
	switch r.Status {
	case "Not contacted", "Contacted", "Replied", "Follow-up", "Closed":
	default:
		return false
	}
	return !r.Published || (r.Title != "" && r.Publication != "" && r.Summary != "" && r.Date != "" && r.Mention != "unknown")
}

func pressKey(u string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(u))) }

func pressDefaults() (map[string]pressRecord, error) {
	var entries []pressRecord
	if err := json.Unmarshal(pressSeed, &entries); err != nil {
		return nil, err
	}
	byKey := map[string]pressRecord{}
	for _, entry := range entries {
		if !entry.valid() {
			return nil, errors.New("invalid press seed")
		}
		entry.Revision = 1
		byKey[pressKey(entry.URL)] = entry
	}
	return byKey, nil
}

func loadPress(ctx context.Context) ([]pressRecord, error) {
	byKey, err := pressDefaults()
	if err != nil {
		return nil, err
	}
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	docs, err := db.Collection("pressReferences").Documents(ctx).GetAll()
	if err != nil {
		return nil, err
	}
	for _, doc := range docs {
		var r pressRecord
		if err = doc.DataTo(&r); err != nil {
			return nil, err
		}
		// A withdrawn seed must never reappear because its override was invalid.
		delete(byKey, doc.Ref.ID)
		if r.valid() && doc.Ref.ID == pressKey(r.URL) {
			byKey[doc.Ref.ID] = r
		}
	}
	result := make([]pressRecord, 0, len(byKey))
	for _, r := range byKey {
		result = append(result, r)
	}
	sort.Slice(result, func(i, j int) bool {
		a, b := result[i], result[j]
		if a.Date != b.Date {
			return a.Date > b.Date
		}
		if a.Publication != b.Publication {
			return a.Publication < b.Publication
		}
		return a.URL < b.URL
	})
	return result, nil
}

func savePress(ctx context.Context, r pressRecord) error {
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	key := pressKey(r.URL)
	ref := db.Collection("pressReferences").Doc(key)
	defaults, err := pressDefaults()
	if err != nil {
		return err
	}
	return db.RunTransaction(ctx, func(ctx context.Context, tx *firestore.Transaction) error {
		doc, e := tx.Get(ref)
		var previous pressRecord
		if status.Code(e) == codes.NotFound {
			previous = defaults[key]
		} else if e != nil {
			return e
		} else if e = doc.DataTo(&previous); e != nil {
			return e
		}
		if previous.Revision != r.Revision {
			return errPressConflict
		}
		next := r
		next.Revision++
		return tx.Set(ref, next)
	})
}

func pressAPI(w http.ResponseWriter, r *http.Request, admin bool) {
	w.Header().Set("Cache-Control", "private, no-store")
	if cors(w, r) || rejectDisallowedOrigin(w, r) {
		return
	}
	if r.Method != "GET" && !(admin && r.Method == "POST") {
		writeJSON(w, 405, map[string]string{"error": "Method not allowed"})
		return
	}
	ctx := r.Context()
	if admin {
		if _, err := pressAdmin(ctx, r); err != nil {
			writeAdminAuthorizationError(w, err)
			return
		}
	}
	fail := func(code int, message string) { writeJSON(w, code, map[string]string{"error": message}) }
	if r.Method == "GET" {
		rows, err := pressList(ctx)
		if err != nil {
			fail(500, "Could not load press coverage.")
			return
		}
		if admin {
			writeJSON(w, 200, map[string]any{"records": rows})
			return
		}
		articles := []PressArticle{}
		for _, row := range rows {
			if row.Published && row.valid() {
				articles = append(articles, row.PressArticle)
			}
		}
		if r.Pattern == "/api/press.xml" {
			writePressFeed(w, articles)
			return
		}
		writeJSON(w, 200, map[string]any{"articles": articles})
		return
	}
	var input struct {
		Action  string      `json:"action"`
		Record  pressRecord `json:"record"`
		Extract string      `json:"extract"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 96<<10)
	if decodeJSON(r, &input) != nil || !input.Record.valid() || len(input.Extract) > 60000 {
		fail(400, "Check the HTTPS address, field lengths and publication details.")
		return
	}
	switch input.Action {
	case "analyse":
		ctx, cancel := context.WithTimeout(ctx, 55*time.Second)
		defer cancel()
		result, err := pressDraft(ctx, input.Record.URL, input.Extract)
		if err != nil {
			fail(422, "Could not analyse this article. Paste an accessible excerpt or complete the draft manually.")
			return
		}
		writeJSON(w, 200, result)
	case "save":
		if input.Extract != "" {
			fail(400, "Save only the reviewed fields.")
			return
		}
		if err := pressSave(ctx, input.Record); errors.Is(err, errPressConflict) {
			fail(409, "This link already exists or was edited elsewhere. Reload before saving.")
			return
		} else if err != nil {
			fail(500, "Could not save this reference.")
			return
		}
		input.Record.Revision++
		writeJSON(w, 200, input.Record)
	default:
		fail(400, "Unknown press action.")
	}
}
