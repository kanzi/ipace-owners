package ipace

import (
	"context"
	"github.com/resend/resend-go/v4"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestBroadcastListAndContent(t *testing.T) {
	people := []campaignRecipient{{Name: "Private Name", Email: "B@example.org"}, {Email: "a@example.org"}}
	data, err := broadcastCSV(people)
	if err != nil || data != "email\na@example.org\nb@example.org\n" {
		t.Fatalf("email-only CSV: %q %v", data, err)
	}
	for _, bad := range [][]campaignRecipient{nil, {people[0], people[0]}, {{Email: "bad"}}} {
		if _, err := broadcastCSV(bad); err == nil {
			t.Fatal("unsafe list accepted")
		}
	}
	input := marketingMessageRequest{Subject: "Subject", Markdown: "Hello {{firstName}}"}
	if broadcastDigest(input, data) == broadcastDigest(input, strings.ReplaceAll(data, "b@", "c@")) {
		t.Fatal("recipient change missed")
	}
	t.Setenv("RESEND_FROM", "Group <members@stage.ipace-owners.org>")
	t.Setenv("RESEND_REPLY_TO", "contact@example.org")
	payload := broadcastPayload(input, "seg")
	if !payload.Send || payload.SegmentId != "seg" || !strings.Contains(payload.From, "noreply@stage.ipace-owners.org") || len(payload.ReplyTo) != 0 || !strings.Contains(payload.Text, "Hello member") || !strings.Contains(payload.Text, broadcastUnsubscribe) || !strings.Contains(payload.Html, broadcastUnsubscribe) {
		t.Fatalf("broadcast payload: %+v", payload)
	}
}

func TestResendBroadcastImportDoesNotSendOrChangeSubscription(t *testing.T) {
	useResendTestTransport(t, func(r *http.Request) map[string]any {
		switch r.URL.Path {
		case "/contacts/imports":
			if err := r.ParseMultipartForm(1 << 20); err != nil {
				t.Fatal(err)
			}
			file, _, err := r.FormFile("file")
			if err != nil {
				t.Fatal(err)
			}
			defer file.Close()
			data, err := io.ReadAll(file)
			if err != nil || string(data) != "email\na@example.org\n" || r.FormValue("column_map") != `{"email":"email"}` || r.FormValue("segments") != `[{"id":"segment"}]` || r.FormValue("topics") != "" {
				t.Fatal("unexpected import")
			}
			return map[string]any{"id": "job"}
		default:
			t.Fatalf("unexpected request %s", r.URL.Path)
			return nil
		}
	})
	job, err := importBroadcast(context.Background(), newResendEmailClient("test-key"), "segment", "email\na@example.org\n")
	if err != nil || job != "job" {
		t.Fatal("import failed", err)
	}
}

func TestResendSegmentRequiresExactActiveAudience(t *testing.T) {
	for _, scenario := range []string{"match", "swapped", "missing", "withdrawn"} {
		t.Run(scenario, func(t *testing.T) {
			useResendTestTransport(t, func(r *http.Request) map[string]any {
				if r.URL.Path != "/segments/seg/contacts" {
					t.Fatal(r.URL.Path)
				}
				address := "a@example.org"
				if scenario == "swapped" {
					address = "other@example.org"
				}
				if scenario == "missing" {
					return map[string]any{"data": []any{}}
				}
				return map[string]any{"data": []any{map[string]any{"email": address, "unsubscribed": scenario == "withdrawn"}}}
			})
			withdrawn := ""
			missing, err := segmentMissing(context.Background(), newResendEmailClient("test-key"), "seg", []campaignRecipient{{Email: "a@example.org"}}, func(email string) error { withdrawn = email; return nil })
			if (err == nil && len(missing) == 0) != (scenario == "match") || (scenario == "missing" && len(missing) != 1) || (withdrawn == "a@example.org") != (scenario == "withdrawn") {
				t.Fatalf("error=%v withdrawn=%q", err, withdrawn)
			}
		})
	}
}

func TestStagingBroadcastPreview(t *testing.T) {
	t.Setenv("RESEND_BROADCASTS", "preview")
	input := marketingMessageRequest{Subject: "Example", Markdown: "Hello"}
	for _, size := range []int{0, 3} {
		p := testBroadcastPreview(input, size)
		if !broadcastTestOnly(size) || !p.TestOnly || p.PreviewDigest == "" || p.Confirmation != "" || p.Eligible != size {
			t.Fatal(p)
		}
		for _, confirmation := range []string{"SEND 0", "SEND 3", "PREPARE 3", "BROADCAST 3"} {
			input.Confirmation = confirmation
			w := httptest.NewRecorder()
			handleBroadcast(w, httptest.NewRequest("POST", "/", nil), input, make([]campaignRecipient, size))
			if w.Code != 409 || !strings.Contains(w.Body.String(), "Only a test") {
				t.Fatal(w.Body)
			}
		}
	}
	t.Setenv("RESEND_BROADCASTS", "true")
	if !broadcastTestOnly(0) || broadcastTestOnly(3) {
		t.Fatal("incorrect production mode")
	}
}

func TestReusableSegments(t *testing.T) {
	t.Setenv("RESEND_SMALL_SEGMENT_ID", "small")
	t.Setenv("RESEND_MEMBER_SEGMENT_ID", "large")
	if broadcastSegment(36) != "small" || broadcastSegment(101) != "large" {
		t.Fatal("wrong segment")
	}
	t.Setenv("RESEND_SMALL_SEGMENT_ID", "")
	if broadcastSegment(36) != "" {
		t.Fatal("unexpected fallback")
	}
	ctx := context.Background()
	useResendTestTransport(t, func(r *http.Request) map[string]any {
		if r.Method != "GET" {
			t.Fatal(r.Method)
		}
		switch r.URL.Path {
		case "/broadcasts/done":
			return map[string]any{"status": "sent"}
		case "/broadcasts/wait":
			return map[string]any{"status": "queued"}
		case "/contacts/imports/wait":
			return map[string]any{"status": "in_progress"}
		case "/contacts/imports/done":
			return map[string]any{"status": "completed"}
		default:
			t.Fatal(r.URL.Path)
			return nil
		}
	})
	client := newResendEmailClient("test-key")
	for _, tc := range []struct {
		s              segmentState
		prepare, allow bool
	}{
		{segmentState{}, true, true},
		{segmentState{Busy: true}, true, false},
		{segmentState{BroadcastID: "wait"}, true, false},
		{segmentState{BroadcastID: "done"}, true, true},
		{segmentState{ImportID: "wait"}, true, false},
		{segmentState{ImportID: "done"}, true, true},
		{segmentState{ImportID: "different"}, false, false},
		{segmentState{ImportID: "current"}, false, true},
		{segmentState{Busy: true, ImportID: "current"}, false, false},
	} {
		if err := tc.s.check(ctx, client, tc.prepare, "current"); (err == nil) != tc.allow {
			t.Errorf("%+v: %v", tc, err)
		}
	}
}

func TestPruneOnlyStaleMembershipAfterPagination(t *testing.T) {
	calls := 0
	useResendTestTransport(t, func(r *http.Request) map[string]any {
		calls++
		switch calls {
		case 1, 2:
			if r.Method != "GET" || r.URL.Path != "/segments/seg/contacts" {
				t.Fatal(r.URL)
			}
			if calls == 1 {
				return map[string]any{"has_more": true, "data": []any{map[string]any{"id": "old", "email": "old@example.org"}}}
			}
			if r.URL.Query().Get("after") != "old" {
				t.Fatal("missing cursor")
			}
			return map[string]any{"data": []any{map[string]any{"id": "keep", "email": "Keep@example.org", "unsubscribed": false}}}
		case 3:
			if r.Method != "DELETE" || r.URL.Path != "/contacts/old/segments/seg" {
				t.Fatal(r.Method, r.URL)
			}
			return map[string]any{"deleted": true}
		default:
			t.Fatal(r.URL)
			return nil
		}
	})
	err := pruneSegment(context.Background(), newResendEmailClient("test-key"), "seg", []campaignRecipient{{Email: "keep@example.org"}})
	if err != nil || calls != 3 {
		t.Fatal(err, calls)
	}
}

func TestPruneRecordsWithdrawalBeforeImport(t *testing.T) {
	old := recordResendOptOut
	t.Cleanup(func() { recordResendOptOut = old })
	var withdrawn string
	recordResendOptOut = func(_ context.Context, address string, _ time.Time) error { withdrawn = address; return nil }
	useResendTestTransport(t, func(r *http.Request) map[string]any {
		if r.Method != "GET" {
			t.Fatal(r.Method)
		}
		return map[string]any{"data": []any{map[string]any{"email": "old@example.org", "unsubscribed": true}}}
	})
	err := pruneSegment(context.Background(), newResendEmailClient("test-key"), "seg", []campaignRecipient{{Email: "old@example.org"}})
	if err == nil || withdrawn != "old@example.org" {
		t.Fatal("unsubscribe missed")
	}
}

func TestPartialImportReview(t *testing.T) {
	r := marketingMessageRecord{ImportID: "job", Digest: "full"}
	input := marketingMessageRequest{ExpectedEligible: 3, Confirmation: "BROADCAST 3"}
	counts := &resend.ContactImportCounts{Total: 3, Created: 1, Updated: 1, Failed: 1}
	missing := []string{"missing@example.org"}
	review, err := partialReview(r, input, counts, missing)
	if err != nil || review == nil || review["confirmation"] != "BROADCAST 2 OF 3" || review["mailCount"] != 2 {
		t.Fatal(review, err)
	}
	input.PartialDigest = review["partialDigest"].(string)
	input.Confirmation = review["confirmation"].(string)
	if _, err := partialReview(r, input, counts, missing); err == nil {
		t.Fatal("unreviewed subset")
	}
	r.PartialDigest = input.PartialDigest
	if again, err := partialReview(r, input, counts, missing); err != nil || again != nil {
		t.Fatal(err)
	}
	for _, bad := range [][]string{nil, {"other@example.org"}, {"a", "b"}} {
		if _, err := partialReview(r, input, counts, bad); err == nil {
			t.Fatal("changed subset")
		}
	}
	input.Confirmation = "BROADCAST 3"
	if _, err := partialReview(r, input, counts, missing); err == nil {
		t.Fatal("wrong confirmation")
	}
	input.PartialDigest = ""
	if _, err := partialReview(r, input, &resend.ContactImportCounts{Total: 3, Failed: 3}, []string{"a", "b", "c"}); err == nil {
		t.Fatal("empty subset")
	}
	if review, err := partialReview(r, input, &resend.ContactImportCounts{Total: 3, Updated: 3}, nil); err != nil || review != nil {
		t.Fatal("complete import blocked")
	}
}
