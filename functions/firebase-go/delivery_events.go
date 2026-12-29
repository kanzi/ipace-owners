package ipace

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/mail"
	"os"
	"sort"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"github.com/resend/resend-go/v4"
	"google.golang.org/api/iterator"
)

const mailEvents = "mailDeliveryEvents"

type mailEvent struct {
	Type    string
	Created time.Time `json:"created_at"`
	Data    struct {
		Email        string
		Unsubscribed bool
		UpdatedAt    time.Time `json:"updated_at"`
		ID           string    `json:"email_id"`
		Broadcast    string    `json:"broadcast_id"`
		From         string
		To           []string
		Tags         map[string]string
		Bounce       struct{ Type, SubType string }
		Failed       struct{ Reason string }
		Suppressed   struct{ Type string }
	}
}

func deliveryWebhook(w http.ResponseWriter, r *http.Request) {
	if r.Method != "POST" {
		w.WriteHeader(405)
		return
	}
	secret := os.Getenv("RESEND_WEBHOOK_SECRET")
	if secret == "" {
		w.WriteHeader(503)
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 128<<10))
	if err != nil {
		w.WriteHeader(400)
		return
	}
	err = resend.NewClient("").Webhooks.Verify(&resend.VerifyWebhookOptions{Payload: string(raw), WebhookSecret: secret, Headers: resend.WebhookHeaders{
		Id: r.Header.Get("svix-id"), Timestamp: r.Header.Get("svix-timestamp"), Signature: r.Header.Get("svix-signature")}})
	if err != nil {
		w.WriteHeader(401)
		return
	}
	var e mailEvent
	if json.Unmarshal(raw, &e) != nil {
		w.WriteHeader(400)
		return
	}
	if e.Type == "contact.updated" {
		w.WriteHeader(contactUpdate(r.Context(), e))
		return
	}
	event, block := e.fields(os.Getenv("RESEND_FROM"))
	if event != nil && saveMailEvent(r.Context(), e, event, block) != nil {
		w.WriteHeader(503)
		return
	}
	w.WriteHeader(204)
}

func (e mailEvent) fields(sender string) (map[string]any, bool) {
	d := e.Data
	from, err := mail.ParseAddress(d.From)
	configured, configErr := mail.ParseAddress(sender)
	if err != nil || configErr != nil || len(d.To) != 1 || d.ID == "" || strings.Contains(d.ID, "/") || e.Created.IsZero() {
		return nil, false
	}
	// Both environments use one Resend team. Match the exact sending domain.
	if !strings.EqualFold(from.Address[strings.LastIndex(from.Address, "@"):], configured.Address[strings.LastIndex(configured.Address, "@"):]) {
		return nil, false
	}
	recipient, err := mail.ParseAddress(d.To[0])
	if err != nil {
		return nil, false
	}
	kind := strings.TrimPrefix(e.Type, "email.")
	if kind == e.Type {
		return nil, false
	}
	values := map[string]any{"broadcast": d.Broadcast, "category": "Other email"}
	if d.Broadcast != "" {
		values["category"] = "Broadcast"
	} else if d.Tags["category"] == "magic-link" {
		values["category"] = "Sign-in"
	} else if d.Tags["campaign_id"] != "" {
		values["category"] = "Member update"
	}
	block := kind == "complained" || kind == "bounced" && strings.EqualFold(d.Bounce.Type, "Permanent")
	switch kind {
	case "bounced", "complained", "failed", "suppressed", "delivery_delayed":
		values["address"] = cleanEmail(recipient.Address)
		// Map known provider details to plain labels. Never retain free-form diagnostics.
		detail := strings.ToLower(d.Bounce.SubType + " " + d.Failed.Reason + " " + d.Suppressed.Type)
		for _, match := range [][2]string{{"noemail", "Mailbox does not exist"}, {"user unknown", "Mailbox does not exist"}, {"mailboxfull", "Mailbox full"}, {"mailbox full", "Mailbox full"}, {"suppressed", "On suppression list"}, {"messagetoolarge", "Message too large"}, {"message too large", "Message too large"}, {"contentrejected", "Message content rejected"}, {"attachmentrejected", "Attachment rejected"}, {"invalid domain", "Invalid domain"}, {"rate limit", "Rate limited"}} {
			if strings.Contains(detail, match[0]) {
				values[kind+"Detail"] = match[1]
				break
			}
		}
		if kind == "bounced" {
			if block {
				kind = "hardBounce"
			} else if strings.EqualFold(d.Bounce.Type, "Transient") {
				kind = "softBounce"
			}
		}
	case "delivered", "sent", "opened", "clicked":
	default:
		return nil, false
	}
	// Separate fields preserve earlier milestones even if notifications arrive out of order.
	values[kind] = e.Created
	return values, block
}

func alreadyRecorded(existing, fields map[string]any) bool {
	for key, value := range fields {
		if _, ok := value.(time.Time); ok && existing[key] != nil {
			return true
		}
	}
	return false
}

var saveMailEvent = func(ctx context.Context, e mailEvent, fields map[string]any, block bool) error {
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	ref := db.Collection(mailEvents).Doc(e.Data.ID)
	return db.RunTransaction(ctx, func(ctx context.Context, tx *firestore.Transaction) error {
		snaps, err := tx.GetAll([]*firestore.DocumentRef{ref})
		if err != nil {
			return err
		}
		if snaps[0].Exists() {
			if alreadyRecorded(snaps[0].Data(), fields) {
				return nil
			}
		}
		fieldsCopy := map[string]any{"expires": time.Now().UTC().Add(30 * 24 * time.Hour)}
		for k, v := range fields {
			fieldsCopy[k] = v
		}
		if block {
			pref := db.Collection(communicationsConsentCollection).Doc(emailFingerprint(fields["address"].(string)))
			if err := tx.Set(pref, map[string]any{"deliveryBlocked": true}, firestore.MergeAll); err != nil {
				return err
			}
		}
		return tx.Set(ref, fieldsCopy, firestore.MergeAll)
	})
}

type mailProblem struct {
	Address, Category, Reason string
	At                        time.Time
}

func deliveryProblem(row map[string]any) *mailProblem {
	for _, item := range [][2]string{{"complained", "Spam complaint"}, {"hardBounce", "Permanent bounce"}, {"softBounce", "Temporary bounce"}, {"bounced", "Bounce"}, {"suppressed", "Suppressed by Resend"}, {"failed", "Delivery failed"}, {"delivery_delayed", "Delayed"}} {
		if at, ok := row[item[0]].(time.Time); ok {
			if item[0] == "delivery_delayed" && (row["delivered"] != nil || row["opened"] != nil || row["clicked"] != nil) {
				return nil
			}
			address, _ := row["address"].(string)
			category, _ := row["category"].(string)
			reason := item[1]
			key := item[0]
			if key == "hardBounce" || key == "softBounce" {
				key = "bounced"
			}
			if detail, ok := row[key+"Detail"].(string); ok {
				reason += " · " + detail
			}
			return &mailProblem{address, category, reason, at}
		}
	}
	return nil
}

type broadcastReport struct {
	Name                                                                                   string
	Messages, Delivered, Bounced, Complaints, Failed, Suppressed, Delayed, Opened, Clicked int
}

func (b *broadcastReport) add(row map[string]any, p *mailProblem) {
	b.Messages++
	if row["delivered"] != nil {
		b.Delivered++
	}
	if row["opened"] != nil {
		b.Opened++
	}
	if row["clicked"] != nil {
		b.Clicked++
	}
	if row["complained"] != nil {
		b.Complaints++
	}
	if row["failed"] != nil {
		b.Failed++
	}
	if row["suppressed"] != nil {
		b.Suppressed++
	}
	if row["bounced"] != nil || row["hardBounce"] != nil || row["softBounce"] != nil {
		b.Bounced++
	}
	if p != nil && p.Reason == "Delayed" {
		b.Delayed++
	}
}

func adminMailReport(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if !adminCampaignRequestAllowed(w, r) {
		return
	}
	report, err := loadMailReport(r.Context())
	if err != nil {
		writeJSON(w, 503, map[string]string{"error": "Delivery reports unavailable."})
		return
	}
	writeJSON(w, 200, report)
}
func loadMailReport(ctx context.Context) (map[string]any, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	reports := map[string]*broadcastReport{}
	campaigns := db.Collection("emailCampaigns").Where("broadcastId", "!=", "").Select("name", "broadcastId").Documents(ctx)
	defer campaigns.Stop()
	for {
		doc, err := campaigns.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return nil, err
		}
		name, _ := doc.Data()["name"].(string)
		id, _ := doc.Data()["broadcastId"].(string)
		if id != "" {
			reports[id] = &broadcastReport{Name: name}
		}
	}
	issues := []mailProblem{}
	events := db.Collection(mailEvents).Where("expires", ">", time.Now()).Documents(ctx)
	defer events.Stop()
	for {
		doc, err := events.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return nil, err
		}
		row := doc.Data()
		id, _ := row["broadcast"].(string)
		p := deliveryProblem(row)
		if b := reports[id]; b != nil {
			b.add(row, p)
			if p != nil {
				p.Category = b.Name
			}
		}
		if p != nil {
			issues = append(issues, *p)
		}
	}
	sort.Slice(issues, func(i, j int) bool { return issues[i].At.After(issues[j].At) })
	return map[string]any{"configured": os.Getenv("RESEND_WEBHOOK_SECRET") != "", "broadcasts": reports, "issues": issues}, nil
}
