package ipace

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"regexp"

	"cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

const journeyPageSize = 3000
const journeyPages = 10

var journeyTag = regexp.MustCompile("^[a-f0-9]{32}$")
var errJourneyConflict = errors.New("journeys changed")

// Array position + 1 is the stable import index within this member's car.
// Negative one distinguishes a missing measurement from a measured zero.
type journeyRow struct {
	Outing      int    `json:"outing,omitempty"`
	Key         string `json:"key"`
	DayKey      string `json:"dayKey"`
	Period      string `json:"period,omitempty"` // pre-release reads only
	CapLimit    *int64 `json:"capLimit"`
	Seconds     int    `json:"seconds"`
	Metres      int    `json:"metres"`
	EnergyWh    int    `json:"energyWh"`
	RegenWh     int    `json:"regenWh"`
	SpeedTenths int    `json:"speedTenths"`
}

type journeyResult struct {
	Summary  *journeySummary `json:"summary"`
	Rows     []journeyRow    `json:"rows,omitempty"`
	Revision string          `json:"revision"`
	TagKey   string          `json:"tagKey,omitempty"`
}

func (input journeyRequest) valid() bool {
	if input.Summary != nil {
		return false
	}
	if len(input.Rows) == 0 || len(input.Rows) > journeyPages*journeyPageSize || len(input.Revision) > 64 {
		return false
	}
	keys := make(map[string]bool)
	days := make(map[string]int64)
	outings := make(map[int]int)
	for _, r := range input.Rows {
		if r.Outing != 0 {
			if r.Outing < 1 || r.Outing > len(input.Rows) || input.Rows[r.Outing-1].Outing != r.Outing {
				return false
			}
			outings[r.Outing]++
		}
		if !journeyTag.MatchString(r.Key) || !journeyTag.MatchString(r.DayKey) || keys[r.Key] ||
			!validCap(r.CapLimit) || r.Period != "" ||
			r.Seconds < 1 || r.Seconds > 86400 || r.Metres < -1 || r.Metres > 3000000 ||
			r.EnergyWh < -1 || r.EnergyWh > 500000 || r.RegenWh < -1 || r.RegenWh > 500000 ||
			r.SpeedTenths < -1 || r.SpeedTenths > 3500 {
			return false
		}
		if limit, ok := days[r.DayKey]; ok && limit != capKey(r.CapLimit) {
			return false
		}
		days[r.DayKey] = capKey(r.CapLimit)
		keys[r.Key] = true
	}
	for _, count := range outings {
		if count < 2 {
			return false
		}
	}
	return true
}

// Never store the tag key alongside the hashes. Domain separation prevents
// reuse of a vehicle identifier or another member's tags as a signing key.
func journeyKey(uid, vehicle, secret string) string {
	return hmacValue("incontrol-v1\x00"+uid+"\x00"+vehicle, secret)
}

func journeyPage(ref *firestore.DocumentRef, i int) *firestore.DocumentRef {
	return ref.Collection("privateJourneys").Doc(fmt.Sprint(i))
}

// Keep private rows out of aggregate queries. Each bounded JSON page fits
// comfortably below Firestore's document limit and is never queried by field.
func journeyHistory(ctx context.Context, tx *firestore.Transaction, ref *firestore.DocumentRef, uid, method string, input journeyRequest) (*journeyResult, error) {
	out := new(journeyResult)
	if method == "DELETE" {
		for i := 0; i < journeyPages; i++ {
			if err := tx.Delete(journeyPage(ref, i)); err != nil {
				return nil, err
			}
		}
		return out, tx.Delete(ref)
	}
	secret := os.Getenv("VIN_PEPPER")
	if secret == "" {
		return nil, errors.New("journey key unavailable")
	}
	out.TagKey = journeyKey(uid, input.VehicleID, secret)
	var meta struct {
		Revision    string `firestore:"revision"`
		PrivateOnly bool   `firestore:"privateOnly"`
		Pages       int    `firestore:"pages"`
		KeyID       string `firestore:"keyID"`
	}
	doc, err := tx.Get(ref)
	if err == nil {
		if err = doc.DataTo(&meta); err != nil {
			return nil, err
		}
		if meta.Pages < 0 || meta.Pages > journeyPages || (meta.PrivateOnly && meta.Pages == 0) {
			return nil, errors.New("invalid page count")
		}
		if !meta.PrivateOnly {
			out.Summary = new(journeySummary)
			if err = doc.DataTo(out.Summary); err != nil || !out.Summary.valid() {
				return nil, errors.New("invalid summary")
			}
		}
	} else if status.Code(err) != codes.NotFound {
		return nil, err
	}
	keyID := hmacValue("identifier", out.TagKey)
	if meta.Pages > 0 && meta.KeyID != keyID {
		return nil, errors.New("journey key changed")
	}
	out.Revision = meta.Revision
	if method == "POST" && (input.Revision != out.Revision || (meta.Pages > 0 && input.Rows == nil)) {
		return nil, errJourneyConflict
	}
	for i := 0; i < meta.Pages; i++ {
		page, err := tx.Get(journeyPage(ref, i))
		if err != nil {
			return nil, err
		}
		var stored struct {
			Records []byte `firestore:"records"`
		}
		if err = page.DataTo(&stored); err != nil {
			return nil, err
		}
		var rows []journeyRow
		if err = json.Unmarshal(stored.Records, &rows); err != nil {
			return nil, err
		}
		for i := range rows {
			// Only the old unrestricted setting is unambiguous.
			if rows[i].Period == "before" {
				v := int64(100)
				rows[i].CapLimit = &v
			}
			rows[i].Period = ""
		}
		out.Rows = append(out.Rows, rows...)
	}
	if method == "GET" {
		return out, nil
	}
	for i, old := range out.Rows {
		if i >= len(input.Rows) || input.Rows[i].Key != old.Key || input.Rows[i].DayKey != old.DayKey {
			return nil, errJourneyConflict
		}
	}
	out.Summary = nil
	out.Rows = input.Rows
	out.Revision = rand.Text()
	pages := 0
	for start := 0; start < len(input.Rows); start += journeyPageSize {
		records, err := json.Marshal(input.Rows[start:min(start+journeyPageSize, len(input.Rows))])
		if err != nil {
			return nil, err
		}
		if err = tx.Set(journeyPage(ref, pages), map[string]any{"records": records}); err != nil {
			return nil, err
		}
		pages++
	}
	fields := map[string]any{"revision": out.Revision, "pages": pages, "keyID": keyID, "privateOnly": out.Summary == nil}
	return out, tx.Set(ref, fields)
}
