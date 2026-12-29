package ipace

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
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
		case "/segments":
			return map[string]any{"id": "segment"}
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
	segment, job, err := importBroadcast(context.Background(), newResendEmailClient("test-key"), "name", "email\na@example.org\n")
	if err != nil || segment != "segment" || job != "job" {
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
			err := verifySegment(context.Background(), newResendEmailClient("test-key"), "seg", []campaignRecipient{{Email: "a@example.org"}}, func(email string) error { withdrawn = email; return nil })
			if (err == nil) != (scenario == "match") || (withdrawn == "a@example.org") != (scenario == "withdrawn") {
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
