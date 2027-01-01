package ipace

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
	"mime"
	"net/http"
	"net/mail"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type supportInput struct {
	Action     string `json:"action"`
	Key        string `json:"locator"`
	ReplyEmail string `json:"replyEmail"`
	ID         string `json:"id"`
	Message    string `json:"message"`
	TraceID    string `json:"traceId"`
	AuthTrace  string `json:"authTrace"`
	Area       string `json:"area"`
	Kind       string `json:"kind"`
	Website    string `json:"website"`
	Version    int    `json:"version"`
}

type supportMessage struct {
	Author string    `json:"author" firestore:"author"`
	Text   string    `json:"text" firestore:"text"`
	At     time.Time `json:"at" firestore:"at"`
}

type supportTicket struct {
	ReplyEmail   string           `json:"replyEmail,omitempty" firestore:"replyEmail,omitempty"`
	MemberThread bool             `json:"memberThread" firestore:"memberThread"`
	ID           string           `json:"id" firestore:"-"`
	Area         string           `json:"area" firestore:"area"`
	Kind         string           `json:"kind,omitempty" firestore:"kind"`
	TraceID      string           `json:"traceId,omitempty" firestore:"traceId"`
	AuthTrace    string           `json:"authTrace,omitempty" firestore:"authTrace"`
	Status       string           `json:"status" firestore:"status"`
	Version      int              `json:"version" firestore:"version"`
	Updated      time.Time        `json:"updated" firestore:"updated"`
	Messages     []supportMessage `json:"messages" firestore:"messages"`
}

var supportKey = regexp.MustCompile("^[0-9a-f]{64}$")
var supportSecret = regexp.MustCompile(`(?i)(oobcode|idtoken|access_token|refresh_token|apikey)\s*=|bearer\s+|/support/?#|eyJ[A-Za-z0-9_-]{10,}\.`)
var supportConflict = errors.New("support thread changed")
var supportBusy = errors.New("support rate limited")

func (in *supportInput) valid(admin bool) bool {
	if in.Website != "" {
		return false
	}
	if admin {
		if in.Key != "" || in.ReplyEmail != "" {
			return false
		}
		if in.Action == "list" {
			return in.ID == "" || supportKey.MatchString(in.ID)
		}
		if !supportKey.MatchString(in.ID) || in.Version < 1 {
			return false
		}
		if in.Action == "close" || in.Action == "reopen" {
			return true
		}
		if in.Action != "reply" {
			return false
		}
	} else {
		if in.ReplyEmail != "" {
			address, err := mail.ParseAddress(in.ReplyEmail)
			if err != nil || address.Address != in.ReplyEmail || !isEmail(in.ReplyEmail) || len(in.ReplyEmail) > 254 ||
				strings.ContainsAny(in.ReplyEmail, "%?#&,;:") || in.Action != "create" || in.Area != "Sign-in" || in.Kind != "Bug" || in.Key != "" || in.ID != "" {
				return false
			}
		} else if in.ID != "" || !supportKey.MatchString(in.Key) {
			return false
		}
		if in.Action == "read" {
			return true
		}
		if in.Action == "create" {
			switch in.Area {
			case "Sign-in", "Member", "Admin", "Instagram", "Website", "Impact calculator":
			default:
				return false
			}
			if in.Kind == "" {
				in.Kind = "Bug"
			}
			if in.Kind != "Bug" && in.Kind != "Feature request" {
				return false
			}
			if in.TraceID != "" && (!cloudTraceRE.MatchString(in.TraceID) || in.TraceID == strings.Repeat("0", 32)) {
				return false
			}
			if in.AuthTrace != "" && authTraceCode(in.AuthTrace) == "" {
				return false
			}
		} else if in.Action != "reply" || in.Version < 1 {
			return false
		}
	}
	in.Message = strings.TrimSpace(in.Message)
	return in.Message != "" && utf8.RuneCountInString(in.Message) <= 1000 && !supportSecret.MatchString(in.Message)
}

func Support(w http.ResponseWriter, r *http.Request)      { serveSupport(w, r, false) }
func AdminSupport(w http.ResponseWriter, r *http.Request) { serveSupport(w, r, true) }

var supportStore = storeSupport
var supportRequireUser = requireUser

// Scope every reporter lookup to a verified principal. Never fall back to
// legacy link-only document IDs, even when the caller knows the fragment.
func bindSupportOwner(r *http.Request, in *supportInput) bool {
	if in.ReplyEmail != "" {
		if r.Header.Get("Authorization") != "" {
			return false
		}
		var id [32]byte
		rand.Read(id[:])
		in.ID = fmt.Sprintf("%x", id)
		return true
	}
	if r.Header.Get("Authorization") == "" {
		return false
	}
	user, err := supportRequireUser(r.Context(), r)
	if err != nil || user == nil || user.UID == "" {
		return false
	}
	in.ID = fmt.Sprintf("%x", sha256.Sum256([]byte("support:v2:"+in.Key+":member:"+user.UID)))
	in.Key = ""
	return true
}

func serveSupport(w http.ResponseWriter, r *http.Request, admin bool) {
	w.Header().Set("Cache-Control", "private, no-store")
	if cors(w, r) || rejectMissingOrDisallowedOrigin(w, r) {
		return
	}
	fail := func(code int, message string) { writeJSON(w, code, map[string]any{"error": message}) }
	if r.Method != http.MethodPost {
		fail(405, "POST required")
		return
	}
	if admin {
		if _, err := adminGateRequireAdmin(r.Context(), r); err != nil {
			writeAdminAuthorizationError(w, err)
			return
		}
	}
	var in supportInput
	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if media != "application/json" || decodeJSON(r, &in) != nil || !in.valid(admin) {
		fail(400, "Check your message and remove private links or codes.")
		return
	}
	if !admin && !bindSupportOwner(r, &in) {
		fail(401, "Sign in with the account that created the report.")
		return
	}
	ctx, span := apiTracing().Tracer("ipace").Start(r.Context(), "Firestore support "+in.Action)
	defer span.End()
	if in.Action == "create" && in.TraceID == "" {
		in.TraceID = span.SpanContext().TraceID().String()
	}
	result, err := supportStore(ctx, in, admin)
	switch {
	case errors.Is(err, supportBusy):
		fail(429, "Please try again in a minute.")
	case errors.Is(err, supportConflict):
		fail(409, "This conversation changed. Refresh before replying.")
	case status.Code(err) == codes.NotFound:
		fail(404, "Report not found.")
	case err != nil:
		fail(503, "Support is unavailable. Please try again.")
	default:
		if in.ReplyEmail != "" {
			writeJSON(w, 200, map[string]string{"traceId": in.TraceID})
			return
		}
		writeJSON(w, 200, result)
	}
}

func updateSupport(t *supportTicket, in supportInput, admin bool, now time.Time) error {
	if t.Version != in.Version {
		return supportConflict
	}
	switch in.Action {
	case "close":
		t.Status = "Closed"
	case "reopen":
		t.Status = "Open"
	case "reply":
		if !t.MemberThread || t.Status == "Closed" || len(t.Messages) >= 100 {
			return supportConflict
		}
		author := "Reporter"
		t.Status = "Open"
		if admin {
			author = "Support"
			t.Status = "Replied"
		}
		t.Messages = append(t.Messages, supportMessage{author, in.Message, now})
	default:
		return supportConflict
	}
	t.Updated = now
	t.Version++
	return nil
}

func storeSupport(ctx context.Context, in supportInput, admin bool) (any, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	col := db.Collection("supportTickets")
	if in.Action == "list" {
		q := col.OrderBy("updated", firestore.Desc).OrderBy(firestore.DocumentID, firestore.Desc).Limit(21)
		if in.ID != "" {
			cursor, e := col.Doc(in.ID).Get(ctx)
			if e != nil {
				return nil, e
			}
			q = q.StartAfter(cursor)
		}
		docs, e := q.Documents(ctx).GetAll()
		if e != nil {
			return nil, e
		}
		tickets := []supportTicket{}
		for _, doc := range docs[:min(len(docs), 20)] {
			var t supportTicket
			if e := doc.DataTo(&t); e != nil {
				return nil, e
			}
			t.ID = doc.Ref.ID
			tickets = append(tickets, t)
		}
		return map[string]any{"tickets": tickets, "more": len(docs) > 20}, nil
	}
	ref := col.Doc(in.ID)
	var t supportTicket
	if in.Action == "read" {
		doc, e := ref.Get(ctx)
		if e != nil {
			return nil, e
		}
		if e = doc.DataTo(&t); e != nil {
			return nil, e
		}
	} else {
		err = db.RunTransaction(ctx, func(ctx context.Context, tx *firestore.Transaction) error {
			t = supportTicket{}
			now := time.Now().UTC()
			doc, e := tx.Get(ref)
			if in.Action == "create" {
				if e == nil {
					return supportConflict
				}
				if status.Code(e) != codes.NotFound {
					return e
				}
				// A fixed set of minute buckets bounds public submissions without storing IPs.
				bucket := db.Collection("supportLimits").Doc(fmt.Sprintf("%02d", now.Minute()))
				snap, e := tx.Get(bucket)
				var counter struct {
					Minute int64
					Count  int
				}
				if e == nil {
					if e = snap.DataTo(&counter); e != nil {
						return e
					}
				} else if status.Code(e) != codes.NotFound {
					return e
				}
				if counter.Minute != now.Unix()/60 {
					counter.Minute = now.Unix() / 60
					counter.Count = 0
				}
				if counter.Count >= 30 {
					return supportBusy
				}
				counter.Count++
				if e = tx.Set(bucket, counter); e != nil {
					return e
				}
				t = supportTicket{ReplyEmail: in.ReplyEmail, MemberThread: in.ReplyEmail == "", Area: in.Area, Kind: in.Kind, TraceID: in.TraceID, AuthTrace: authTraceCode(in.AuthTrace), Updated: now, Status: "Open", Version: 1, Messages: []supportMessage{{"Reporter", in.Message, now}}}
				return tx.Create(ref, t)
			}
			if e != nil {
				return e
			}
			if e = doc.DataTo(&t); e != nil {
				return e
			}
			if e = updateSupport(&t, in, admin, now); e != nil {
				return e
			}
			return tx.Set(ref, t)
		})
		if err != nil {
			return nil, err
		}
	}
	if admin {
		t.ID = in.ID
	} else {
		t.TraceID = ""
		t.AuthTrace = ""
	}
	return t, nil
}
