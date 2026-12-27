package ipace

import (
	"context"
	"errors"
	"net/http"
	"regexp"

	"cloud.google.com/go/firestore"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type journeyBand struct {
	RegenWh     int64 `json:"regenWh" firestore:"regenWh"`
	RegenCount  int64 `json:"regenCount" firestore:"regenCount"`
	ModelWh     int64 `json:"modelWh" firestore:"modelWh"`
	Count       int64 `json:"count" firestore:"count"`
	Metres      int64 `json:"metres" firestore:"metres"`
	Seconds     int64 `json:"seconds" firestore:"seconds"`
	EnergyWh    int64 `json:"energyWh" firestore:"energyWh"`
	EnergyCount int64 `json:"energyCount" firestore:"energyCount"`
}

type journeyGroup struct {
	Slow       int64         `json:"slow" firestore:"slow"`
	Middle     int64         `json:"middle" firestore:"middle"`
	Fast       int64         `json:"fast" firestore:"fast"`
	Period     string        `json:"period" firestore:"period"`
	Days       int64         `json:"days" firestore:"days"`
	ExtraDays  int64         `json:"extraDays" firestore:"extraDays"`
	LongDays   int64         `json:"longDays" firestore:"longDays"`
	ExtraTrips int64         `json:"extraTrips" firestore:"extraTrips"`
	LongTrips  int64         `json:"longTrips" firestore:"longTrips"`
	Bands      []journeyBand `json:"bands" firestore:"bands"`
}

type journeySummary struct {
	// Full-charge top-ups at the four reserves, in the same order as Returns[1:].
	DistanceFull []int64 `json:"distanceFull,omitempty" firestore:"distanceFull,omitempty"`
	// Matched returns, then new top-ups at 40, 20, 10 and zero miles.
	Returns []int64 `json:"returns,omitempty" firestore:"returns,omitempty"`
	// Optional matched total, below 10% at full charge, below 10% at 90%.
	ArrivalCharge10   []int64        `json:"arrivalCharge10,omitempty" firestore:"arrivalCharge10,omitempty"`
	ConsumptionTenths int64          `json:"consumptionTenths" firestore:"consumptionTenths"`
	Version           int64          `json:"version" firestore:"version"`
	Unit              string         `json:"unit" firestore:"unit"`
	Range             int64          `json:"range" firestore:"range"`
	Speed             int64          `json:"speed" firestore:"speed"`
	Groups            []journeyGroup `json:"groups" firestore:"groups"`
}

var journeyVehicleID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,100}$`)

// The only strings accepted are fixed choices. Band boundaries are miles,
// converted to whole metres by the browser for both display units.
func (s journeySummary) valid() bool {
	if s.ConsumptionTenths < 0 || s.ConsumptionTenths > 1600 || (s.Unit == "km" && s.ConsumptionTenths > 1000) || s.Version != 1 || (s.Unit != "mi" && s.Unit != "km") || s.Range < 10 || s.Range > 1000 || s.Speed < 0 || s.Speed > 200 ||
		(s.Unit == "mi" && (s.Speed > 124 || s.Range > 621)) || len(s.Groups) < 1 || len(s.Groups) > 3 {
		return false
	}
	seen := map[string]bool{}
	edges := []int64{0, 8047, 32187, 96561, 241402, 4800001}
	var total int64
	for _, g := range s.Groups {
		if seen[g.Period] || (g.Period != "before" && g.Period != "after" && g.Period != "unknown") || len(g.Bands) != 5 {
			return false
		}
		seen[g.Period] = true
		var trips int64
		for i, b := range g.Bands {
			if b.RegenCount < 0 || b.RegenCount > b.Count || b.RegenWh < 0 || b.RegenWh > 500000*b.RegenCount {
				return false
			}
			if b.ModelWh < 0 || b.ModelWh > b.Metres+b.Count || ((s.ConsumptionTenths == 0 || b.EnergyCount == b.Count) && b.ModelWh != 0) || b.Count < 0 || b.Count > 100000 || b.Metres < edges[i]*b.Count || b.Metres > (edges[i+1]-1)*b.Count ||
				b.Seconds < b.Count || b.Seconds > 86400*b.Count || b.EnergyCount < 0 || b.EnergyCount > b.Count || b.EnergyWh < 0 || b.EnergyWh > 500000*b.EnergyCount {
				return false
			}
			trips += b.Count
		}
		if g.Slow < 0 || g.Middle < 0 || g.Fast < 0 || g.Slow > trips || g.Middle > trips-g.Slow || g.Fast > trips-g.Slow-g.Middle {
			return false
		}
		total += trips
		if total > 100000 || g.Days < 1 || g.Days > trips || g.ExtraDays < 0 || g.ExtraDays > g.Days || g.LongDays < 0 || g.LongDays > g.Days-g.ExtraDays ||
			g.ExtraTrips < 0 || g.ExtraTrips > trips || g.LongTrips < 0 || g.LongTrips > trips-g.ExtraTrips {
			return false
		}
	}
	if s.Returns != nil {
		if len(s.Returns) != 5 || s.Returns[0] < 1 || s.Returns[0] > 15000 {
			return false
		}
		for _, n := range s.Returns[1:] {
			if n < 0 || n > s.Returns[0] {
				return false
			}
		}
	}
	if s.DistanceFull != nil {
		if len(s.DistanceFull) != 4 || len(s.Returns) != 5 {
			return false
		}
		full, capped := s.Returns[0], s.Returns[0]
		for i, n := range s.DistanceFull {
			if n < 0 || n > full || n+s.Returns[i+1] > capped {
				return false
			}
			full, capped = n, n+s.Returns[i+1]
		}
	}
	if s.ArrivalCharge10 != nil {
		a := s.ArrivalCharge10
		if len(a) != 3 || len(s.Returns) != 5 || a[0] != s.Returns[0] || a[1] < 0 || a[2] < a[1] || a[2] > a[0] {
			return false
		}
	}
	return true
}

type journeyRequest struct {
	Rows      []journeyRow    `json:"rows"`
	Revision  string          `json:"revision"`
	VehicleID string          `json:"vehicleId"`
	Summary   *journeySummary `json:"summary"`
}

var journeyUser = requireUser
var journeyStore = storeJourneys
var errJourneyVehicle = errors.New("vehicle unavailable")

func MemberJourneys(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if cors(w, r) || rejectDisallowedOrigin(w, r) {
		return
	}
	if r.Method != "POST" && r.Method != "GET" && r.Method != "DELETE" {
		writeJSON(w, 405, map[string]string{"error": "Method not allowed"})
		return
	}
	user, err := journeyUser(r.Context(), r)
	if err != nil {
		writeJSON(w, 401, map[string]string{"error": "Sign in required"})
		return
	}
	if !requireMemberFeature(w, user, journeyFeature) {
		return
	}
	var input journeyRequest
	if r.Method == "POST" {
		limit := int64(8192)
		history := r.URL.Query().Get("history") == "1"
		if history {
			limit = 7 << 20
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		if decodeJSON(r, &input) != nil || !input.valid(history) {
			writeJSON(w, 400, map[string]string{"error": "Invalid journey summary"})
			return
		}
	} else {
		input.VehicleID = r.URL.Query().Get("vehicleId")
	}
	if !journeyVehicleID.MatchString(input.VehicleID) {
		writeJSON(w, 400, map[string]string{"error": "Select a vehicle"})
		return
	}
	result, err := journeyStore(r.Context(), user.UID, r.Method, input)
	if errors.Is(err, errJourneyConflict) {
		writeJSON(w, 409, map[string]string{"error": "Refresh to load saved journeys before importing again"})
		return
	}
	if errors.Is(err, errJourneyVehicle) {
		writeJSON(w, 404, map[string]string{"error": "Vehicle unavailable"})
		return
	}
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "Journey summary unavailable"})
		return
	}
	writeJSON(w, 200, result)
}

// Read ownership in the transaction so a concurrent vehicle deletion cannot
// leave an orphan summary. A replacement never increments an existing total.
func storeJourneys(ctx context.Context, uid, method string, input journeyRequest) (*journeyResult, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	ref := db.Collection("journeySummaries").Doc(input.VehicleID)
	var result *journeyResult
	err = db.RunTransaction(ctx, func(ctx context.Context, tx *firestore.Transaction) error {
		result = nil
		doc, e := tx.Get(db.Collection("vehicles").Doc(input.VehicleID))
		if status.Code(e) == codes.NotFound {
			return errJourneyVehicle
		}
		if e != nil {
			return e
		}
		var v vehicleRecord
		if doc.DataTo(&v) != nil || !vehicleOwnedBy(v, uid) || recordDeleted(v.Review) {
			return errJourneyVehicle
		}
		result, e = journeyHistory(ctx, tx, ref, uid, method, input)
		return e
	})
	return result, err
}

type journeyTotals struct {
	DistanceFull    []int64        `json:"distanceFull,omitempty"`
	PairedReturns   []int64        `json:"pairedReturns,omitempty"`
	Returns         []int64        `json:"returns,omitempty"`
	ArrivalCharge10 []int64        `json:"arrivalCharge10,omitempty"`
	Vehicles        int            `json:"vehicles"`
	Groups          []journeyGroup `json:"groups"`
}

func aggregateJourneys(summaries []journeySummary) map[string]*journeyTotals {
	totals := map[string]*journeyTotals{}
	for _, summary := range summaries {
		if !summary.valid() {
			continue
		}
		source := "measured"
		if summary.Speed > 0 {
			source = "estimated"
		}
		if totals[source] == nil {
			totals[source] = &journeyTotals{Groups: []journeyGroup{}}
		}
		t := totals[source]
		t.Vehicles++
		if summary.Returns != nil {
			if t.Returns == nil {
				t.Returns = make([]int64, 5)
			}
			for i, n := range summary.Returns {
				t.Returns[i] += n
			}
		}
		// Only compare like-for-like totals when older contributions lack baselines.
		if summary.DistanceFull != nil {
			if t.DistanceFull == nil {
				t.DistanceFull = make([]int64, 4)
				t.PairedReturns = make([]int64, 5)
			}
			for i, n := range summary.DistanceFull {
				t.DistanceFull[i] += n
			}
			for i, n := range summary.Returns {
				t.PairedReturns[i] += n
			}
		}
		if summary.ArrivalCharge10 != nil {
			if t.ArrivalCharge10 == nil {
				t.ArrivalCharge10 = make([]int64, 3)
			}
			for i, n := range summary.ArrivalCharge10 {
				t.ArrivalCharge10[i] += n
			}
		}
		for _, g := range summary.Groups {
			var target *journeyGroup
			for i := range t.Groups {
				if t.Groups[i].Period == g.Period {
					target = &t.Groups[i]
					break
				}
			}
			if target == nil {
				t.Groups = append(t.Groups, journeyGroup{Period: g.Period, Bands: make([]journeyBand, 5)})
				target = &t.Groups[len(t.Groups)-1]
			}
			target.Slow += g.Slow
			target.Middle += g.Middle
			target.Fast += g.Fast
			target.Days += g.Days
			target.ExtraDays += g.ExtraDays
			target.LongDays += g.LongDays
			target.ExtraTrips += g.ExtraTrips
			target.LongTrips += g.LongTrips
			for i, b := range g.Bands {
				a := &target.Bands[i]
				a.Count += b.Count
				a.Metres += b.Metres
				a.Seconds += b.Seconds
				a.EnergyCount += b.EnergyCount
				a.EnergyWh += b.EnergyWh
				a.ModelWh += b.ModelWh
				a.RegenWh += b.RegenWh
				a.RegenCount += b.RegenCount
			}
		}
	}
	return totals
}

var readJourneySummaries = func(ctx context.Context) ([]journeySummary, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	var summaries []journeySummary
	err = readCollection(ctx, db.Collection("journeySummaries").Query, &summaries)
	return summaries, err
}

func AdminJourneys(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "private, no-store")
	if cors(w, r) || rejectDisallowedOrigin(w, r) {
		return
	}
	if r.Method != "GET" {
		writeJSON(w, 405, map[string]string{"error": "Method not allowed"})
		return
	}
	user, err := journeyUser(r.Context(), r)
	if err != nil {
		writeJSON(w, 401, map[string]string{"error": "Sign in required"})
		return
	}
	if !isAdmin(user) {
		writeJSON(w, 403, map[string]string{"error": "Admin required"})
		return
	}
	if !requireMemberFeature(w, user, journeyFeature) {
		return
	}
	summaries, err := readJourneySummaries(r.Context())
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "Journey totals unavailable"})
		return
	}
	writeJSON(w, 200, aggregateJourneys(summaries))
}
