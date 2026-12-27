package ipace

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"go.opentelemetry.io/otel/trace"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestSupportAccessAndTrace(t *testing.T) {
	old, auth := supportStore, adminGateRequireAdmin
	t.Cleanup(func() { supportStore, adminGateRequireAdmin = old, auth })
	key := strings.Repeat("c", 64)
	id := "0123456789abcdef0123456789abcdef"
	allowed := false
	adminGateRequireAdmin = func(context.Context, *http.Request) (*firebaseUser, error) {
		if !allowed {
			return nil, authorizationFailure(403, "Admin role required", nil)
		}
		return &firebaseUser{UID: "admin"}, nil
	}
	calls := 0
	supportStore = func(ctx context.Context, in supportInput, admin bool) (any, error) {
		calls++
		if trace.SpanContextFromContext(ctx).TraceID().String() != id {
			t.Fatal("lost W3C context")
		}
		if in.Action == "create" && in.TraceID != id {
			t.Fatal("missing fallback trace")
		}
		if in.Action == "create" && in.Kind != "Bug" && in.Kind != "Feature request" {
			t.Fatal("invalid feedback kind reached storage")
		}
		if !admin && (in.ID == key || in.Key != "" || !supportKey.MatchString(in.ID)) {
			t.Fatal("raw key reached storage")
		}
		return map[string]any{"ok": true}, nil
	}
	create := `{"action":"create","message":"Link expired","area":"Sign-in","kind":"Bug","replyEmail":"owner@example.org","authTrace":"IP-ABCD-2345"}`
	for _, tc := range []struct {
		path, body string
		want       int
	}{
		{"/api/support", create, 200},
		{"/api/support", `{"action":"read","locator":"` + key + `"}`, 401},
		{"/api/support", `{"action":"reply","locator":"` + key + `","version":1,"message":"test"}`, 401},
		{"/api/support", `{"action":"read","key":"` + key + `"}`, 400},
		{"/api/support", strings.Replace(create, "Sign-in", "Website", 1), 400},
		{"/api/support", strings.Replace(create, "Bug", "Feature request", 1), 400},
		{"/api/support", strings.Replace(create, "owner@example.org", "bad", 1), 400},
		{"/api/support", strings.Replace(create, "owner@example.org", "owner@example.org?bcc=test", 1), 400},
		{"/api/support", `{"action":"create","locator":"` + key + `","area":"Website","message":"Hello"}`, 401},
		{"/api/support", `{"action":"list"}`, 400},
		{"/api/support", `{"action":"read","id":"` + key + `"}`, 400},
		{"/api/support", `{"action":"close","locator":"` + key + `"}`, 400},
		{"/api/support", strings.Replace(create, "Link expired", "oobCode=secret", 1), 400},
		{"/api/support", strings.Replace(create, "Link expired", strings.Repeat("z", 1001), 1), 400},
		{"/api/support", strings.Replace(create, "Link expired", " ", 1), 400},
		{"/api/support", strings.Replace(create, "Link expired", strings.Repeat("z", 9000), 1), 400},
		{"/api/support", strings.Replace(create, "Link expired", `broken","website":"spam`, 1), 400},
		{"/api/support", strings.Replace(create, "Link expired", `broken","traceId":"bad`, 1), 400},
		{"/api/support", strings.Replace(create, "Link expired", `broken","email":"test@example.org`, 1), 400},
		{"/api/support", "{", 400},
		{"/api/admin/support", `{"action":"list"}`, 403},
		{"/api/admin/support", `{"action":"list"}`, 200},
	} {
		before := calls
		allowed = tc.path == "/api/admin/support" && tc.want == 200
		r := httptest.NewRequest("POST", tc.path, strings.NewReader(tc.body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Origin", "https://ipace-owners.org")
		r.Header.Set("traceparent", "00-"+id+"-0123456789abcdef-01")
		r.Header.Set("X-Cloud-Trace-Context", strings.Repeat("a", 32)+"/7;o=1")
		w := httptest.NewRecorder()
		Api(w, r)
		if w.Code != tc.want || (calls > before) != (tc.want == 200) || w.Header().Get("X-Trace-Id") != id || w.Header().Get("Cache-Control") != "private, no-store" || (w.Code >= 400 && !strings.Contains(w.Body.String(), id)) || strings.Contains(w.Body.String(), key) {
			t.Fatalf("%s got %d %s want %d", tc.path, w.Code, w.Body.String(), tc.want)
		}
	}
	for _, origin := range []string{"", "https://bad.example"} {
		r := httptest.NewRequest("POST", "/api/support", strings.NewReader(create))
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		Api(w, r)
		if w.Code != 403 {
			t.Fatal("accepted incorrect origin")
		}
	}
}
func TestSupportThread(t *testing.T) {
	for _, tkt := range []supportTicket{{ReplyEmail: "owner@example.org"}, {}} {
		if updateSupport(&tkt, supportInput{Action: "reply"}, true, time.Now()) == nil {
			t.Fatal("replied to non-member report")
		}
	}
	ticket := supportTicket{MemberThread: true, Status: "Open", Version: 1}
	for _, tc := range []struct {
		action  string
		admin   bool
		version int
		want    string
		fail    bool
	}{
		{"reply", true, 1, "Replied", false}, {"reply", true, 1, "Replied", true}, {"reply", false, 2, "Open", false},
		{"close", true, 3, "Closed", false}, {"reply", false, 4, "Closed", true}, {"reopen", true, 4, "Open", false},
	} {
		err := updateSupport(&ticket, supportInput{Action: tc.action, Message: "hello", Version: tc.version}, tc.admin, time.Now())
		if (err != nil) != tc.fail || ticket.Status != tc.want {
			t.Fatal(tc, err, ticket)
		}
	}
	if len(ticket.Messages) != 2 || ticket.Messages[0].Author != "Support" || ticket.Messages[1].Author != "Reporter" {
		t.Fatal(ticket)
	}
}
func TestAPITraceFallback(t *testing.T) {
	r := httptest.NewRequest("GET", "/api/unknown", nil)
	r.Header.Set("traceparent", "invalid")
	r.Header.Set("X-Cloud-Trace-Context", strings.Repeat("e", 32)+"/12;o=1")
	sc := trace.SpanContextFromContext(requestTraceContext(r))
	if !sc.IsSampled() || sc.TraceID().String() != strings.Repeat("e", 32) || sc.SpanID().String() != "000000000000000c" {
		t.Fatal(sc)
	}
	r.Header.Del("X-Cloud-Trace-Context")
	w := httptest.NewRecorder()
	Api(w, r)
	id := w.Header().Get("X-Trace-Id")
	if !cloudTraceRE.MatchString(id) || !strings.Contains(w.Body.String(), id) {
		t.Fatal(id)
	}
}

func TestSupportOwnerIsolation(t *testing.T) {
	old := supportRequireUser
	t.Cleanup(func() { supportRequireUser = old })
	supportRequireUser = func(_ context.Context, r *http.Request) (*firebaseUser, error) {
		switch r.Header.Get("Authorization") {
		case "Bearer A", "Bearer B":
			return &firebaseUser{UID: r.Header.Get("Authorization")}, nil
		}
		return nil, context.Canceled
	}
	locator := strings.Repeat("f", 64)
	id := func(token string) string {
		r := httptest.NewRequest("POST", "/api/support", nil)
		if token != "" {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		in := supportInput{Key: locator}
		if !bindSupportOwner(r, &in) {
			return ""
		}
		if in.Key != "" {
			t.Fatal("raw credential retained")
		}
		return in.ID
	}
	if id("A") == "" || id("B") == "" || id("A") == id("B") || id("A") != id("A") || id("invalid") != "" || id("") != "" {
		t.Fatal("reporter isolation failed")
	}
}

func TestSafeSignInRoute(t *testing.T) {
	for _, route := range []string{"/member/account/", "/auth/action", "/__/auth/action"} {
		base := "https://ipace-owners.org" + route
		if signInRoute(base+"?oobCode=private&email=test#secret") != base {
			t.Fatal("safe route missing")
		}
	}
	for _, raw := range []string{"https://bad.example/member/account/", "https://ipace-owners.org/private/", "https://user@ipace-owners.org/auth/action", "https://ipace-owners.org/%61uth/action"} {
		if signInRoute(raw) != "" {
			t.Fatal("unexpected route accepted")
		}
	}
}

func TestSupportMemberRequestsAreOwnerScoped(t *testing.T) {
	oldStore, oldAuth := supportStore, supportRequireUser
	t.Cleanup(func() { supportStore, supportRequireUser = oldStore, oldAuth })
	supportRequireUser = func(_ context.Context, r *http.Request) (*firebaseUser, error) {
		if r.Header.Get("Authorization") == "Bearer invalid" {
			return nil, context.Canceled
		}
		return &firebaseUser{UID: r.Header.Get("Authorization")}, nil
	}
	var ownerID string
	supportStore = func(_ context.Context, in supportInput, admin bool) (any, error) {
		if admin || in.Key != "" || in.ID == "" {
			t.Fatal("unexpected storage input")
		}
		if in.Action == "create" {
			ownerID = in.ID
		}
		if in.ID != ownerID {
			return nil, status.Error(codes.NotFound, "missing")
		}
		return map[string]string{"status": "Open"}, nil
	}
	for _, action := range []string{"create", "read", "reply"} {
		for _, token := range []string{"owner", "other", "invalid", ""} {
			if action == "create" && token != "owner" {
				continue
			}
			r := httptest.NewRequest("POST", "/api/support", strings.NewReader(`{"action":"`+action+`","locator":"`+strings.Repeat("a", 64)+`","message":"test","version":1,"area":"Member"}`))
			r.Header.Set("Origin", "https://ipace-owners.org")
			r.Header.Set("Content-Type", "application/json")
			if token != "" {
				r.Header.Set("Authorization", "Bearer "+token)
			}
			w := httptest.NewRecorder()
			Api(w, r)
			want := map[string]int{"owner": 200, "other": 404, "invalid": 401, "": 401}[token]
			if w.Code != want {
				t.Fatalf("%s %s got %d want %d", action, token, w.Code, want)
			}
		}
	}
}
