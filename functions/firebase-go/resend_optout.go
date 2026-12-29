package ipace

import (
	"context"
	"net/http"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	"google.golang.org/api/iterator"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// Resend contacts are team-wide, unlike delivery events which have a sender
// domain. Never copy production contact preferences into the staging project.
func contactUpdate(ctx context.Context, event mailEvent) int {
	if projectID() != "ipace-owners-production" || !event.Data.Unsubscribed {
		return http.StatusNoContent
	}
	email := strings.ToLower(strings.TrimSpace(event.Data.Email))
	at := event.Data.UpdatedAt
	if at.IsZero() {
		at = event.Created
	}
	if !isEmail(email) || len(email) > 254 || at.IsZero() {
		return http.StatusBadRequest
	}
	if err := recordResendOptOut(ctx, email, at); err != nil {
		return http.StatusServiceUnavailable
	}
	return http.StatusNoContent
}

var recordResendOptOut = func(ctx context.Context, email string, at time.Time) error {
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	key := emailFingerprint(email)
	pref := db.Collection(communicationsConsentCollection).Doc(key)
	joins := db.Collection("joinSubmissions").Where("userEmailHash", "==", key).Select("consents.contact")
	return db.RunTransaction(ctx, func(ctx context.Context, tx *firestore.Transaction) error {
		docs, err := tx.GetAll([]*firestore.DocumentRef{pref})
		if err != nil {
			return err
		}
		if docs[0].Exists() {
			var prior communicationsConsentRecord
			if err := docs[0].DataTo(&prior); err != nil {
				return err
			}
			// A retry must not undo a newer explicit member choice.
			if !at.After(prior.UpdatedAt) {
				return nil
			}
		}
		it := tx.Documents(joins)
		defer it.Stop()
		var refs []*firestore.DocumentRef
		for {
			doc, err := it.Next()
			if err == iterator.Done {
				break
			}
			if err != nil {
				return err
			}
			refs = append(refs, doc.Ref)
		}
		for _, ref := range refs {
			if err := tx.Update(ref, []firestore.Update{{Path: "consents.contact", Value: false}, {Path: "updatedAt", Value: firestore.ServerTimestamp}}); err != nil {
				return err
			}
		}
		return tx.Set(pref, map[string]any{"contact": false, "source": "resend", "updatedAt": at}, firestore.MergeAll)
	})
}

// Cached joins may predate a withdrawal. Apply the current preference to
// the authenticated member view before rendering the preferences form.
func memberSnapshotWithConsent(ctx context.Context, uid, email string) (memberSnapshot, error) {
	snapshot, err := loadMemberSnapshot(ctx, uid, email)
	if err != nil || email == "" || len(snapshot.JoinRecords) == 0 {
		return snapshot, err
	}
	db, err := firestoreClient(ctx)
	if err != nil {
		return memberSnapshot{}, err
	}
	doc, err := db.Collection(communicationsConsentCollection).Doc(emailFingerprint(email)).Get(ctx)
	if status.Code(err) == codes.NotFound {
		return snapshot, nil
	}
	if err != nil {
		return memberSnapshot{}, err
	}
	if contact, ok := doc.Data()["contact"].(bool); ok && !contact {
		for i := range snapshot.JoinRecords {
			snapshot.JoinRecords[i].Consents.Contact = false
		}
	}
	return snapshot, nil
}
