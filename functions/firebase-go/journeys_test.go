package ipace

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func sampleJourneySummary() journeySummary {
	bands := make([]journeyBand, 5)
	bands[1] = journeyBand{Count: 2, Metres: 20000, Seconds: 3600, EnergyWh: 4000, EnergyCount: 2}
	return journeySummary{Version: 1, Unit: "mi", Range: 200, Groups: []journeyGroup{{Period: "before", Days: 1, Bands: bands}}}
}

func TestJourneySummarySchema(t *testing.T) {
	if !sampleJourneySummary().valid() {
		t.Fatal("valid summary rejected")
	}
	for _, change := range []func(*journeySummary){
		func(s *journeySummary) { s.Unit = "London" },
		func(s *journeySummary) { s.Speed = -1 },
		func(s *journeySummary) { s.Groups[0].Fast = 3 },
		func(s *journeySummary) { s.Groups[0].Bands[0].RegenCount = 1 },
		func(s *journeySummary) { s.Groups[0].Bands[1].RegenWh = 1 },
		func(s *journeySummary) { s.Groups[0].Period = "timestamp" },
		func(s *journeySummary) { s.Groups = append(s.Groups, s.Groups[0]) },
		func(s *journeySummary) { s.Groups[0].Days = 0 },
		func(s *journeySummary) { s.Groups[0].LongDays = 2 },
		func(s *journeySummary) { s.Groups[0].Bands = s.Groups[0].Bands[:4] },
		func(s *journeySummary) { s.Groups[0].Bands[1].Metres = 1 },
		func(s *journeySummary) { s.Groups[0].Bands[1].EnergyCount = 3 },
		func(s *journeySummary) { s.Groups[0].Bands[1].ModelWh = 10000 },
		func(s *journeySummary) { s.Groups[0].Bands[1].Count = 1 << 62 },
	} {
		s := sampleJourneySummary()
		change(&s)
		if s.valid() {
			t.Fatalf("invalid summary accepted: %+v", s)
		}
	}
}

func sampleCounts() journeyCounts {
	return journeyCounts{DailyReserve: 10, Groups: []capCounts{{Trips: 4, Days: 2}}, Returns: []int64{2, 0, 1, 0, 1}, DistanceFull: []int64{2, 1, 1, 0}, ArrivalCharge10: []int64{2, 0, 1}}
}
func TestAggregateCounts(t *testing.T) {
	c := sampleCounts()
	e := sampleCounts()
	e.Estimated = true
	legacy := sampleCounts()
	legacy.DailyReserve = 0
	totals := aggregateCounts([]journeyCounts{c, e, c, legacy, {}})
	a := totals["measured"]
	if a == nil || a.Contributions != 2 || a.Groups[0].Trips != 8 || a.Returns[0] != 4 || a.DistanceFull[0] != 4 || a.ArrivalCharge10[2] != 2 || totals["estimated"].Contributions != 1 {
		t.Fatal(totals)
	}
	for _, n := range []int64{-1, 0, 72, 80, 90, 100, 101} {
		c.Groups[0].CapLimit = &n
		if c.valid() != (n > 0 && n <= 100) {
			t.Fatal(n)
		}
	}
	c = sampleCounts()
	c.Groups = append(c.Groups, c.Groups[0])
	if c.valid() {
		t.Fatal("duplicate cap")
	}
}

func TestJourneyAccessAndReplacement(t *testing.T) {
	origUser, origStore := journeyUser, journeyStore
	t.Cleanup(func() { journeyUser = origUser; journeyStore = origStore })
	signed := false
	member := &firebaseUser{UID: "member"}
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"owners-stories":"public","incontrol-journeys":"admin,early-adopter,member-experiences-preview"}`)
	journeyUser = func(context.Context, *http.Request) (*firebaseUser, error) {
		if !signed {
			return nil, errors.New("anonymous")
		}
		return member, nil
	}
	var saved []journeyRow
	calls := 0
	journeyStore = func(_ context.Context, uid, method string, input journeyRequest) (*journeyResult, error) {
		calls++
		if uid != "member" || input.VehicleID != "car" {
			return nil, errJourneyVehicle
		}
		if method == "POST" {
			saved = input.Rows
		}
		if method == "DELETE" {
			saved = nil
		}
		return &journeyResult{Rows: saved}, nil
	}
	call := func(method, path, body string, want int) {
		t.Helper()
		w := httptest.NewRecorder()
		Api(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		if w.Code != want || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("%s %s: %d %s", method, path, w.Code, w.Body)
		}
	}
	const path = "/api/member/journeys"
	const admin = "/api/admin/journeys"
	const query = "?vehicleId=car"
	for _, method := range []string{"GET", "POST", "DELETE"} {
		call(method, path+query, "", 401)
	}
	call("GET", admin, "", 401)
	const share = path + "?contribution=1"
	call("POST", share, "", 401)
	signed = true
	for _, method := range []string{"GET", "POST", "DELETE"} {
		call(method, path+query, "", 404)
	}
	if calls != 0 {
		t.Fatal("ordinary member reached storage")
	}
	member.Claims = map[string]any{"roles": []any{memberExperiencesPreviewRole}}
	call("GET", path+query, "", 200)
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"owners-stories":"public","incontrol-journeys":"all"}`)
	member.Claims = nil
	signed = false
	call("GET", path+query, "", 401)
	signed = true
	call("GET", path+query, "", 200)
	calls = 0
	call("GET", admin, "", 403)
	call("PATCH", path, "", 405)
	orig := writeJourneyCounts
	t.Cleanup(func() { writeJourneyCounts = orig })
	docs := map[string]journeyCounts{}
	writeJourneyCounts = func(_ context.Context, id string, c *journeyCounts) error {
		if c == nil {
			delete(docs, id)
		} else {
			docs[id] = *c
		}
		return nil
	}
	receipt := strings.Repeat("a", 64)
	send := func(method, code, body string, want int) {
		t.Helper()
		r := httptest.NewRequest(method, share, strings.NewReader(body))
		r.Header.Set("X-Journey-Receipt", code)
		w := httptest.NewRecorder()
		Api(w, r)
		if w.Code != want {
			t.Fatal(w.Code, w.Body)
		}
	}
	counts, _ := json.Marshal(sampleCounts())
	send("POST", "", string(counts), 400)
	send("GET", receipt, "", 405)
	for _, field := range []string{"vehicleId", "memberId", "rows", "range", "key"} {
		send("POST", receipt, `{"`+field+`":null,`+string(counts[1:]), 400)
	}
	research := sampleCounts()
	research.Groups[0].Trips = 5
	research.Research = &drivingResearch{Profiles: []drivingProfile{{Country: "FR", Season: "JJA", Trips: 5, Seconds: 500}}}
	payload, _ := json.Marshal(research)
	send("POST", receipt, strings.Replace(string(payload), `"country"`, `"gps":null,"country"`, 1), 400)
	send("POST", receipt, string(payload), 200)
	send("POST", receipt, string(payload), 200)
	if len(docs) != 1 {
		t.Fatal("duplicate contribution")
	}
	send("POST", receipt, string(counts), 200)
	for _, stored := range docs {
		if stored.Research != nil {
			t.Fatal("opt out retained previous research")
		}
	}
	send("DELETE", strings.Repeat("b", 64), "", 200)
	if _, ok := docs[receipt]; ok || len(docs) != 1 {
		t.Fatal("invalid receipt handling")
	}
	send("DELETE", receipt, "", 200)
	if len(docs) != 0 {
		t.Fatal("withdrawal")
	}
	b, _ := json.Marshal(sampleJourneySummary())
	body := `{"vehicleId":"car","summary":` + string(b) + "}"
	for _, bad := range []string{"", "null", "{}", body + body, strings.Repeat(" ", 8193) + body, strings.Replace(body, `"count":`, `"gps":[1,2],"count":`, 1), strings.Replace(body, "car", "../other", 1)} {
		call("POST", path, bad, 400)
	}
	if calls != 0 {
		t.Fatal("invalid requests reached storage")
	}
	call("GET", path+"?vehicleId=other", "", 404)
	call("POST", path, body, 400)
	call("DELETE", path+"?vehicleId=other", "", 404)
	cap := int64(72)
	b, _ = json.Marshal(journeyRequest{VehicleID: "car", Rows: []journeyRow{{Key: strings.Repeat("a", 32), DayKey: strings.Repeat("b", 32), Seconds: 60, CapLimit: &cap}}})
	body = string(b)
	call("POST", path+"?history=1", strings.Replace(body, "car", "other", 1), 404)
	call("POST", path+"?history=1", body, 200)
	call("POST", path+"?history=1", strings.Replace(body, `"seconds":60`, `"seconds":180`, 1), 200)
	if len(saved) != 1 || saved[0].Seconds != 180 {
		t.Fatal("history not replaced")
	}
	call("DELETE", path+query, "", 200)
	if saved != nil {
		t.Fatal("summary not removed")
	}
}

func TestAdminJourneyTotalsOnly(t *testing.T) {
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"incontrol-journeys":"off"}`)
	auth, read := journeyUser, readJourneyCounts
	t.Cleanup(func() { journeyUser = auth; readJourneyCounts = read })
	journeyUser = func(context.Context, *http.Request) (*firebaseUser, error) {
		return &firebaseUser{UID: "private-id", Claims: map[string]any{"admin": true}}, nil
	}
	blocked := httptest.NewRecorder()
	Api(blocked, httptest.NewRequest("GET", "/api/admin/journeys", nil))
	if blocked.Code != 404 {
		t.Fatal("disabled journey report available")
	}
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"incontrol-journeys":"admin,early-adopter,member-experiences-preview"}`)
	readJourneyCounts = func(context.Context) ([]journeyCounts, error) { return []journeyCounts{sampleCounts()}, nil }
	w := httptest.NewRecorder()
	Api(w, httptest.NewRequest("GET", "/api/admin/journeys", nil))
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"contributions":1`) {
		t.Fatal("missing aggregate")
	}
	for _, field := range []string{"private-id", "vehicleId", "range", "speed", "consumptionTenths"} {
		if strings.Contains(w.Body.String(), field) {
			t.Fatal("individual identifiers or assumptions in aggregate")
		}
	}
}

func TestJourneyReturnTotals(t *testing.T) {
	s := sampleJourneySummary()
	s.Returns = []int64{1, 0, 1, 1, 0}
	for _, bad := range [][]int64{{1}, {1, 0, 0, 2, 0}, {1, -1, 0, 0, 0}, {0, 0, 0, 0, 0}} {
		s.Returns = bad
		if s.valid() {
			t.Fatal("invalid returns accepted")
		}
	}
}

func TestJourneyArrivalCharge10Totals(t *testing.T) {
	s := sampleJourneySummary()
	s.Returns = []int64{1, 0, 1, 1, 0}
	s.ArrivalCharge10 = []int64{1, 0, 1}
	for _, bad := range [][]int64{{}, {1, 0}, {2, 0, 1}, {1, 1, 0}, {1, 0, 2}, {1, -1, 0}} {
		s.ArrivalCharge10 = bad
		if s.valid() {
			t.Fatal("invalid 10% summary accepted")
		}
	}
	s.ArrivalCharge10 = []int64{1, 0, 1}
	s.Returns = nil
	if s.valid() {
		t.Fatal("percentage summary without matched return count accepted")
	}
}

func TestJourneyHistoryBoundary(t *testing.T) {
	summary := sampleJourneySummary()
	row := journeyRow{Key: strings.Repeat("a", 32), DayKey: strings.Repeat("b", 32), Seconds: 1800, Metres: 10000, EnergyWh: 2000, RegenWh: -1, SpeedTenths: -1}
	other := row
	other.Key = strings.Repeat("c", 32)
	input := journeyRequest{VehicleID: "car", Summary: &summary, Rows: []journeyRow{row, other}}
	if input.valid() {
		t.Fatal("private save accepted a contribution")
	}
	input.Summary = nil
	if !input.valid() {
		t.Fatal("private history")
	}
	input.Rows[0].Outing = 1
	if input.valid() {
		t.Fatal("orphan return")
	}
	input.Rows[1].Outing = 1
	if !input.valid() {
		t.Fatal("matched return")
	}
	input.Rows[0] = row
	for _, change := range []func(*journeyRow){
		func(r *journeyRow) { r.Outing = 3 },
		func(r *journeyRow) { r.Key = row.Key }, func(r *journeyRow) { r.DayKey = "2026-12-20" },
		func(r *journeyRow) { r.Period = "after" }, func(r *journeyRow) { r.Seconds = 86401 },
		func(r *journeyRow) { r.RegenWh = 500001 }, func(r *journeyRow) { r.Metres = -2 },
		func(r *journeyRow) { r.SpeedTenths = 3501 }, func(r *journeyRow) { n := int64(90); r.CapLimit = &n },
	} {
		input.Rows[1] = other
		change(&input.Rows[1])
		if input.valid() {
			t.Fatal("invalid record accepted")
		}
	}
	input.Rows[1] = other
	missing := row
	missing.Key = strings.Repeat("d", 32)
	missing.DayKey = strings.Repeat("e", 32)
	missing.Metres = -1
	input.Rows = append(input.Rows, missing)
	if !input.valid() {
		t.Fatal("complete day totals should allow omitted days without a speed")
	}
	n := int64(101)
	input.Rows[2].CapLimit = &n
	if input.valid() {
		t.Fatal("invalid cap")
	}
	input.Rows[2].CapLimit = nil
	if journeyKey("user", "car", "secret") == journeyKey("other", "car", "secret") || journeyKey("user", "car", "secret") == journeyKey("user", "second", "secret") {
		t.Fatal("shared tag keys")
	}
	b, _ := json.Marshal(input)
	for _, field := range []string{"latitude", "address", "date", "timestamp", "filename", "index"} {
		body := strings.Replace(string(b), `"seconds":`, `"`+field+`":1,"seconds":`, 1)
		var decoded journeyRequest
		if decodeJSON(httptest.NewRequest("POST", "/", strings.NewReader(body)), &decoded) == nil {
			t.Fatal("unexpected field accepted", field)
		}
	}
}

func TestDistanceReserveBaselines(t *testing.T) {
	s := sampleJourneySummary()
	s.Returns = []int64{2, 0, 1, 0, 1}
	s.DistanceFull = []int64{2, 1, 1, 0}
	for _, bad := range [][]int64{{1}, {3, 1, 1, 0}, {2, 1, 1, -1}, {2, 1, 0, 0}, {1, 1, 1, 0}, {2, 0, 1, 0}} {
		s.DistanceFull = bad
		if s.valid() {
			t.Fatalf("invalid baseline accepted %v", bad)
		}
	}
	s.Returns = nil
	if s.valid() {
		t.Fatal("unpaired baseline")
	}
}

func TestDrivingResearch(t *testing.T) {
	c := sampleCounts()
	c.Groups[0].Trips = 6
	g := drivingProfile{Country: "GB", Season: "DJF", Trips: 6, Seconds: 720, TemperatureC: &researchMeasure{Sum: -10, Count: 5}}
	c.Research = &drivingResearch{Profiles: []drivingProfile{g}}
	if !c.valid() {
		t.Fatal("valid research rejected")
	}
	if aggregateCounts([]journeyCounts{c})["measured"].Research != nil {
		t.Fatal("individual research in group response")
	}
	for _, bad := range []func(*drivingProfile){
		func(p *drivingProfile) { p.Country = "London" },
		func(p *drivingProfile) { p.Season = "2026" },
		func(p *drivingProfile) { p.Trips = 4 },
		func(p *drivingProfile) { p.EnergyWh = &researchMeasure{Sum: 10, Count: 1} },
		func(p *drivingProfile) { p.SpeedKmh = &researchMeasure{Sum: 5000, Count: 5} },
	} {
		p := g
		bad(&p)
		c.Research.Profiles[0] = p
		if c.valid() {
			t.Fatal("invalid profile accepted")
		}
	}
	c.Research.Profiles = []drivingProfile{g, g}
	if c.valid() {
		t.Fatal("duplicate profile accepted")
	}
}
