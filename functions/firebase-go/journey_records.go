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
	Period      string `json:"period"`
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

func (input journeyRequest) valid(history bool) bool {
	if input.Summary != nil && !input.Summary.valid() {
		return false
	}
	if !history {
		return input.Summary != nil && input.Summary.Returns == nil && input.Rows == nil
	}

	if len(input.Rows) == 0 || len(input.Rows) > journeyPages*journeyPageSize || len(input.Revision) > 64 {
		return false
	}
	keys := make(map[string]bool)
	days := make(map[string]string)
	incomplete := make(map[string]bool)
	counts := make(map[string]int64)
	dayCounts := make(map[string]int64)
	outings := make(map[int]int)
	for _, r := range input.Rows {
		if r.Outing != 0 {
			if r.Outing < 1 || r.Outing > len(input.Rows) || input.Rows[r.Outing-1].Outing != r.Outing {
				return false
			}
			outings[r.Outing]++
		}
		if !journeyTag.MatchString(r.Key) || !journeyTag.MatchString(r.DayKey) || keys[r.Key] ||
			(r.Period != "before" && r.Period != "after" && r.Period != "unknown") ||
			r.Seconds < 1 || r.Seconds > 86400 || r.Metres < -1 || r.Metres > 3000000 ||
			r.EnergyWh < -1 || r.EnergyWh > 500000 || r.RegenWh < -1 || r.RegenWh > 500000 ||
			r.SpeedTenths < -1 || r.SpeedTenths > 3500 {
			return false
		}
		if period, ok := days[r.DayKey]; ok {
			if period != r.Period {
				return false
			}
		} else {
			days[r.DayKey] = r.Period
		}
		keys[r.Key] = true
		if r.Metres < 0 {
			incomplete[r.DayKey] = true
		}
	}
	for _, count := range outings {
		if count < 2 {
			return false
		}
	}
	if input.Summary == nil {
		return true
	}
	if input.Summary.Returns != nil && input.Summary.Returns[0] > int64(len(outings)) {
		return false
	}
	// Match the browser: missing distance on one leg excludes the whole day
	// from range totals unless the member explicitly chose a speed estimate.
	for key, period := range days {
		if input.Summary.Speed > 0 || !incomplete[key] {
			dayCounts[period]++
		}
	}
	for _, r := range input.Rows {
		if input.Summary.Speed > 0 || !incomplete[r.DayKey] {
			counts[r.Period]++
		}
	}
	if len(counts) != len(input.Summary.Groups) {
		return false
	}
	for _, g := range input.Summary.Groups {
		var trips int64
		for _, b := range g.Bands {
			trips += b.Count
		}
		if counts[g.Period] != trips || dayCounts[g.Period] != g.Days {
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
	out.Summary = input.Summary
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
	if s := out.Summary; s != nil {
		if s.Returns != nil {
			fields["returns"] = s.Returns
		}
		if s.DistanceFull != nil {
			fields["distanceFull"] = s.DistanceFull
		}
		if s.ArrivalCharge10 != nil {
			fields["arrivalCharge10"] = s.ArrivalCharge10
		}
		fields["version"], fields["groups"], fields["unit"] = s.Version, s.Groups, s.Unit
		fields["speed"], fields["range"], fields["consumptionTenths"] = s.Speed, s.Range, s.ConsumptionTenths
	}
	return out, tx.Set(ref, fields)
}
