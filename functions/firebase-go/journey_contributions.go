package ipace

import (
	"context"
	"crypto/sha256"
	"fmt"
	"net/http"
	"regexp"
)

// Deliberately separate from the private history schema. Never persist the
// Firebase principal, vehicle, receipt, individual journeys or assumptions here.
type capCounts struct {
	CapLimit   *int64 `json:"capLimit" firestore:"capLimit"`
	Trips      int64  `json:"trips" firestore:"trips"`
	Days       int64  `json:"days" firestore:"days"`
	ExtraDays  int64  `json:"extraDays" firestore:"extraDays"`
	LongDays   int64  `json:"longDays" firestore:"longDays"`
	ExtraTrips int64  `json:"extraTrips" firestore:"extraTrips"`
	LongTrips  int64  `json:"longTrips" firestore:"longTrips"`
}
type researchMeasure struct {
	Sum   int64 `json:"sum" firestore:"sum"`
	Count int64 `json:"count" firestore:"count"`
}
type drivingProfile struct {
	Country      string           `json:"country" firestore:"country"`
	CrossBorder  *bool            `json:"crossBorder" firestore:"crossBorder"`
	Season       string           `json:"season" firestore:"season"`
	CapLimit     *int64           `json:"capLimit" firestore:"capLimit"`
	Trips        int64            `json:"trips" firestore:"trips"`
	Seconds      int64            `json:"seconds" firestore:"seconds"`
	Metres       *researchMeasure `json:"metres,omitempty" firestore:"metres,omitempty"`
	EnergyWh     *researchMeasure `json:"energyWh,omitempty" firestore:"energyWh,omitempty"`
	RegenWh      *researchMeasure `json:"regenWh,omitempty" firestore:"regenWh,omitempty"`
	SpeedKmh     *researchMeasure `json:"speedKmh,omitempty" firestore:"speedKmh,omitempty"`
	TemperatureC *researchMeasure `json:"temperatureC,omitempty" firestore:"temperatureC,omitempty"`
	GainM        *researchMeasure `json:"gainM,omitempty" firestore:"gainM,omitempty"`
	LossM        *researchMeasure `json:"lossM,omitempty" firestore:"lossM,omitempty"`
}

type drivingResearch struct {
	LatestSohBand *int64           `json:"latestSohBand,omitempty" firestore:"latestSohBand,omitempty"`
	Profiles      []drivingProfile `json:"profiles" firestore:"profiles"`
}

var researchCountry = regexp.MustCompile("^(unknown|[A-Z]{2})$")

func (r *drivingResearch) valid() bool {
	if r == nil {
		return true
	}
	if b := r.LatestSohBand; b != nil && (*b < 0 || *b > 100 || *b%5 != 0) {
		return false
	}
	if len(r.Profiles) == 0 || len(r.Profiles) > 256 {
		return false
	}
	seen := map[string]bool{}
	var total int64
	for _, g := range r.Profiles {
		if !researchCountry.MatchString(g.Country) || !validCap(g.CapLimit) || g.Trips < 5 || g.Trips > 30000 || g.Seconds < g.Trips || g.Seconds > 86400*g.Trips {
			return false
		}
		switch g.Season {
		case "DJF", "MAM", "JJA", "SON", "unknown":
		default:
			return false
		}
		border := "unknown"
		if g.CrossBorder != nil {
			if g.Country == "unknown" {
				return false
			}
			border = fmt.Sprint(*g.CrossBorder)
		}
		key := fmt.Sprintf("%s/%s/%s/%d", g.Country, border, g.Season, capKey(g.CapLimit))
		if seen[key] {
			return false
		}
		seen[key] = true
		total += g.Trips
		valid := func(m *researchMeasure, min, max int64) bool {
			return m == nil || m.Count >= 5 && m.Count <= g.Trips && m.Sum >= min*m.Count && m.Sum <= max*m.Count
		}
		if !valid(g.Metres, 0, 3000000) || !valid(g.EnergyWh, 0, 500000) || !valid(g.RegenWh, 0, 500000) || !valid(g.SpeedKmh, 0, 350) || !valid(g.TemperatureC, -80, 70) || !valid(g.GainM, 0, 50000) || !valid(g.LossM, 0, 50000) {
			return false
		}
	}
	return total <= 30000
}

type journeyCounts struct {
	Research *drivingResearch `json:"research,omitempty" firestore:"research,omitempty"`
	// Earlier preview submissions used the entire range. Never mix the two baselines.
	DailyReserve    int64       `json:"dailyReserve" firestore:"dailyReserve"`
	Estimated       bool        `json:"estimated" firestore:"estimated"`
	Groups          []capCounts `json:"groups" firestore:"groups"`
	Returns         []int64     `json:"returns,omitempty" firestore:"returns,omitempty"`
	DistanceFull    []int64     `json:"distanceFull,omitempty" firestore:"distanceFull,omitempty"`
	ArrivalCharge10 []int64     `json:"arrivalCharge10,omitempty" firestore:"arrivalCharge10,omitempty"`
}

func validCap(cap *int64) bool { return cap == nil || *cap >= 1 && *cap <= 100 }
func capKey(cap *int64) int64 {
	if cap == nil {
		return 0
	}
	return *cap
}
func (c journeyCounts) valid() bool {
	if !c.Research.valid() || c.DailyReserve != 10 || len(c.Groups) == 0 || len(c.Groups) > 101 {
		return false
	}
	seen := map[int64]bool{}
	var total int64
	for _, g := range c.Groups {
		key := capKey(g.CapLimit)
		if !validCap(g.CapLimit) || seen[key] || g.Trips < 1 || g.Trips > 30000 || g.Days < 1 || g.Days > g.Trips ||
			g.ExtraDays < 0 || g.ExtraDays > g.Days || g.LongDays < 0 || g.LongDays > g.Days-g.ExtraDays ||
			g.ExtraTrips < 0 || g.ExtraTrips > g.Trips || g.LongTrips < 0 || g.LongTrips > g.Trips-g.ExtraTrips {
			return false
		}
		total += g.Trips
		seen[key] = true
	}
	if total > 30000 {
		return false
	}
	if c.Returns == nil {
		return c.DistanceFull == nil && c.ArrivalCharge10 == nil
	}
	checks := journeySummary{Returns: c.Returns, DistanceFull: c.DistanceFull, ArrivalCharge10: c.ArrivalCharge10}
	return len(c.DistanceFull) == 4 && len(c.ArrivalCharge10) == 3 && checks.validReturns()
}

var receiptPattern = regexp.MustCompile("^[a-f0-9]{64}$")

const contributionCollection = "journeyContributions"

var writeJourneyCounts = func(ctx context.Context, doc string, counts *journeyCounts) error {
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	ref := db.Collection(contributionCollection).Doc(doc)
	if counts == nil {
		_, err = ref.Delete(ctx)
	} else {
		_, err = ref.Set(ctx, *counts)
	}
	return err
}

func submitJourneyCounts(w http.ResponseWriter, r *http.Request) {
	receipt := r.Header.Get("X-Journey-Receipt")
	if !receiptPattern.MatchString(receipt) || r.URL.RawQuery != "contribution=1" {
		writeJSON(w, 400, map[string]string{"error": "Invalid contribution request"})
		return
	}
	var c *journeyCounts
	switch r.Method {
	case "POST":
		r.Body = http.MaxBytesReader(w, r.Body, 128<<10)
		c = &journeyCounts{}
		if decodeJSON(r, c) != nil || !c.valid() {
			writeJSON(w, 400, map[string]string{"error": "Invalid counts"})
			return
		}
	case "DELETE":
	default:
		writeJSON(w, 405, map[string]string{"error": "Method not allowed"})
		return
	}
	// A random 256-bit bearer receipt allows replacement/removal without a member index.
	doc := fmt.Sprintf("%x", sha256.Sum256([]byte(receipt)))
	if err := writeJourneyCounts(r.Context(), doc, c); err != nil {
		writeJSON(w, 500, map[string]string{"error": "Contribution unavailable"})
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

var readJourneyCounts = func(ctx context.Context) ([]journeyCounts, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return nil, err
	}
	var summaries []journeyCounts
	err = readCollection(ctx, db.Collection(contributionCollection).Query, &summaries)
	return summaries, err
}

type contributionTotals struct {
	journeyCounts
	Contributions int `json:"contributions"`
}

func aggregateCounts(summaries []journeyCounts) map[string]*contributionTotals {
	totals := map[string]*contributionTotals{}
	add := func(dst *[]int64, src []int64) {
		if len(src) == 0 {
			return
		}
		if *dst == nil {
			*dst = make([]int64, len(src))
		}
		for i, n := range src {
			(*dst)[i] += n
		}
	}
	for _, c := range summaries {
		if !c.valid() {
			continue
		}
		source := "measured"
		if c.Estimated {
			source = "estimated"
		}
		t := totals[source]
		if t == nil {
			t = &contributionTotals{}
			t.DailyReserve = c.DailyReserve
			t.Estimated = c.Estimated
			totals[source] = t
		}
		t.Contributions++
		add(&t.Returns, c.Returns)
		add(&t.ArrivalCharge10, c.ArrivalCharge10)
		add(&t.DistanceFull, c.DistanceFull)
		for _, g := range c.Groups {
			i := 0
			for i < len(t.Groups) && capKey(t.Groups[i].CapLimit) != capKey(g.CapLimit) {
				i++
			}
			if i == len(t.Groups) {
				t.Groups = append(t.Groups, capCounts{CapLimit: g.CapLimit})
			}
			d := &t.Groups[i]
			d.Trips += g.Trips
			d.Days += g.Days
			d.LongDays += g.LongDays
			d.ExtraDays += g.ExtraDays
			d.LongTrips += g.LongTrips
			d.ExtraTrips += g.ExtraTrips
		}
	}
	return totals
}
