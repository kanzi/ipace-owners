package ipace

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestSignedDeliveryEvent(t *testing.T) {
	t.Setenv("RESEND_FROM", "Group <contact@example.org>")
	key := []byte("fixture-only")
	t.Setenv("RESEND_WEBHOOK_SECRET", "whsec_"+base64.StdEncoding.EncodeToString(key))
	old := saveMailEvent
	t.Cleanup(func() { saveMailEvent = old })
	calls := 0
	saveMailEvent = func(_ context.Context, e mailEvent, row map[string]any, block bool) error {
		calls++
		if !block || row["category"] != "Sign-in" || row["address"] != "owner@example.com" || row["hardBounce"] == nil || len(row) != 4 {
			t.Fatalf("unexpected event %v", row)
		}
		return nil
	}
	body := `{"created_at":"2026-12-29T14:00:00Z","type":"email.bounced","data":{"email_id":"mail1","from":"noreply@example.org","to":["owner@example.com"],"tags":{"category":"magic-link"},"bounce":{"type":"Permanent","message":"private"},"subject":"private"}}`
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte("id." + ts + "." + body))
	for _, tc := range []struct {
		body string
		want int
	}{{body, 204}, {body + " ", 401}} {
		req := httptest.NewRequest("POST", "/api/resend/events", strings.NewReader(tc.body))
		req.Header.Set("svix-id", "id")
		req.Header.Set("svix-timestamp", ts)
		req.Header.Set("svix-signature", "v1,"+base64.StdEncoding.EncodeToString(mac.Sum(nil)))
		res := httptest.NewRecorder()
		routeAPI(res, req)
		if res.Code != tc.want {
			t.Fatal(res.Code)
		}
	}
	if calls != 1 {
		t.Fatal(calls)
	}
}

func TestMailReportAccess(t *testing.T) {
	old := campaignAuthorize
	t.Cleanup(func() { campaignAuthorize = old })
	campaignAuthorize = func(context.Context, *http.Request) error { return context.Canceled }
	res := httptest.NewRecorder()
	routeAPI(res, httptest.NewRequest("POST", "/api/admin/mail-report", nil))
	if res.Code != 403 {
		t.Fatal(res.Code)
	}
}

func TestMailEvents(t *testing.T) {
	var e mailEvent
	e.Created = time.Now()
	e.Data.ID = "message"
	e.Data.From = "sender@example.org"
	e.Data.To = []string{"a@example.com"}
	e.Type = "email.complained"
	if v, _ := e.fields("sender@stage.example.org"); v != nil {
		t.Fatal("cross environment")
	}
	if _, blocked := e.fields(e.Data.From); !blocked {
		t.Fatal("complaint")
	}
	prefs := map[string]communicationsConsentRecord{emailFingerprint("a@example.com"): {Contact: true, DeliveryBlocked: true}}
	if marketingRecipientContactAllowed("A@example.com", prefs) {
		t.Fatal("blocked recipient")
	}
	e.Type = "email.bounced"
	e.Data.Bounce.Type = "Transient"
	row, blocked := e.fields(e.Data.From)
	if blocked || deliveryProblem(row).Reason != "Temporary bounce" {
		t.Fatal(row)
	}
	e.Type = "email.delivered"
	row, _ = e.fields(e.Data.From)
	if row["address"] != nil {
		t.Fatal(row)
	}
	row["delivery_delayed"] = time.Now()
	if deliveryProblem(row) != nil {
		t.Fatal("resolved delay")
	}
	row["complained"] = time.Now()
	var stats broadcastReport
	stats.add(row, deliveryProblem(row))
	if stats.Messages != 1 || stats.Delivered != 1 || stats.Complaints != 1 || stats.Delayed != 0 {
		t.Fatal(stats)
	}
}

func TestFailureDetailAndReplay(t *testing.T) {
	var e mailEvent
	e.Created = time.Now()
	e.Data.ID = "mail"
	e.Data.From = "sender@example.org"
	e.Data.To = []string{"a@example.com"}
	e.Type = "email.failed"
	e.Data.Failed.Reason = "Mailbox full: private server diagnostic"
	row, block := e.fields(e.Data.From)
	if block || deliveryProblem(row).Reason != "Delivery failed · Mailbox full" {
		t.Fatal(row)
	}
	if !alreadyRecorded(row, row) || alreadyRecorded(map[string]any{"sent": e.Created}, row) {
		t.Fatal("incorrect duplicate detection")
	}
}
