package ipace

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"go.opentelemetry.io/otel/trace"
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
		if in.Action == "create" && in.Kind != "Bug" && in.Kind != "Feature request" {
			t.Fatal("invalid feedback kind reached storage")
		}
		if !admin && (in.ID == key || in.Key != "" || !supportKey.MatchString(in.ID)) {
			t.Fatal("raw key reached storage")
		}
		return map[string]any{"ok": true}, nil
	}
	create := `{"action":"create","message":"Link expired","area":"Sign-in","key":"` + key + `","authTrace":"IP-ABCD-2345"}`
	for _, tc := range []struct {
		path, body string
		want       int
	}{
		{"/api/support", create, 200},
		{"/api/support", strings.Replace(create, `"area":"Sign-in"`, `"area":"Impact calculator","kind":"Feature request"`, 1), 200},
		{"/api/support", strings.Replace(create, `"area":"Sign-in"`, `"area":"Impact calculator","kind":"anything else"`, 1), 400},
		{"/api/support", `{"action":"read","key":"` + key + `"}`, 200},
		{"/api/support", `{"action":"list"}`, 400},
		{"/api/support", `{"action":"read","id":"` + key + `"}`, 400},
		{"/api/support", `{"action":"close","key":"` + key + `"}`, 400},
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
	ticket := supportTicket{Status: "Open", Version: 1}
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
