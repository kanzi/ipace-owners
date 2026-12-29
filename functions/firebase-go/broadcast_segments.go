package ipace

import (
	"context"
	"errors"
	"os"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"github.com/resend/resend-go/v4"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func broadcastSegment(size int) string {
	key := "RESEND_MEMBER_SEGMENT_ID"
	if size <= 100 {
		key = "RESEND_SMALL_SEGMENT_ID"
	}
	id := strings.TrimSpace(os.Getenv(key))
	if strings.ContainsAny(id, "/?#") || id == "." || id == ".." {
		return ""
	}
	return id
}

// One shared reservation per provider segment, across campaigns and instances.
type segmentState struct {
	Busy        bool   `firestore:"busy"`
	ImportID    string `firestore:"importId"`
	BroadcastID string `firestore:"broadcastId"`
}
type segmentLock struct {
	doc     *firestore.DocumentRef
	version time.Time
	state   segmentState
	hold    bool
}

func (s segmentState) check(ctx context.Context, c *resend.Client, preparing bool, jobID string) error {
	if s.Busy {
		return errors.New("Segment reserved. Check Resend and the segment ledger before retrying.")
	}
	if !preparing {
		if s.BroadcastID != "" || jobID == "" || s.ImportID != jobID {
			return errors.New("Another preparation replaced this list. Preview and prepare again.")
		}
		return nil
	}
	if s.BroadcastID != "" {
		b, err := c.Broadcasts.GetWithContext(ctx, s.BroadcastID)
		if err != nil || b.Status != "sent" {
			return errors.New("Previous broadcast has not been confirmed sent. Check Resend.")
		}
	}
	if s.ImportID != "" {
		job, err := c.Contacts.Imports.GetWithContext(ctx, s.ImportID)
		if err != nil || (job.Status != resend.ContactImportStatusCompleted && job.Status != resend.ContactImportStatusFailed) {
			return errors.New("Previous import still pending. Check Resend.")
		}
	}
	return nil
}

func reserveSegment(ctx context.Context, db *firestore.Client, c *resend.Client, id string, preparing bool, jobID string) (*segmentLock, error) {
	doc := db.Collection("broadcastSegments").Doc(id)
	snap, err := doc.Get(ctx)
	missing := status.Code(err) == codes.NotFound
	var state segmentState
	if !missing && (err != nil || snap.DataTo(&state) != nil) {
		return nil, errors.New("Cannot verify the segment reservation.")
	}
	if err := state.check(ctx, c, preparing, jobID); err != nil {
		return nil, err
	}
	var w *firestore.WriteResult
	if missing {
		w, err = doc.Create(ctx, segmentState{Busy: true})
	} else {
		w, err = doc.Update(ctx, []firestore.Update{{Path: "busy", Value: true}}, firestore.LastUpdateTime(snap.UpdateTime))
	}
	if err != nil {
		return nil, errors.New("Segment changed. Preview again.")
	}
	return &segmentLock{doc: doc, version: w.UpdateTime, state: state}, nil
}

// Never expire an ambiguous provider submission into an automatic retry.
func (l *segmentLock) release() {
	if l.hold {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, err := l.doc.Update(ctx, []firestore.Update{{Path: "busy", Value: false}, {Path: "importId", Value: l.state.ImportID}, {Path: "broadcastId", Value: l.state.BroadcastID}}, firestore.LastUpdateTime(l.version))
	if err != nil {
		logEvent("admin-marketing-message-send", "error", "segment reservation release failed", nil)
	}
}

func pruneSegment(ctx context.Context, c *resend.Client, id string, people []campaignRecipient) error {
	contacts, err := segmentContacts(ctx, c, id)
	if err != nil {
		return err
	}
	keep := map[string]bool{}
	for _, p := range people {
		keep[strings.ToLower(strings.TrimSpace(p.Email))] = true
	}
	withdrawn := false
	for _, p := range contacts {
		address := strings.ToLower(strings.TrimSpace(p.Email))
		if keep[address] && p.Unsubscribed {
			if err := recordResendOptOut(ctx, address, time.Now().UTC()); err != nil {
				return errors.New("Could not save an unsubscribe. No import started.")
			}
			withdrawn = true
		}
	}
	if withdrawn {
		return errors.New("Resend unsubscribes changed this list. Preview and prepare again.")
	}
	// Collect all pages before removing memberships so pagination stays stable.
	removed := 0
	for _, p := range contacts {
		if keep[strings.ToLower(strings.TrimSpace(p.Email))] {
			continue
		}
		if p.Id == "" || p.Email == "" {
			return errors.New("Incomplete Resend contact. No import started.")
		}
		if removed >= 100 {
			return errors.New("Removed 100 old memberships. Prepare again to continue. No mail sent.")
		}
		select {
		case <-ctx.Done():
			return errors.New("Preparation timed out. Prepare again.")
		case <-time.After(210 * time.Millisecond):
		}
		result, err := c.Contacts.Segments.RemoveWithContext(ctx, &resend.RemoveContactSegmentRequest{SegmentId: id, ContactId: p.Id})
		if err != nil || !result.Deleted {
			return errors.New("Could not remove a segment membership. Prepare again. No mail sent.")
		}
		removed++
	}
	return nil
}
