package ipace

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"sort"
	"strconv"
	"strings"
	"time"

	"firebase.google.com/go/v4/auth"
	"google.golang.org/api/iterator"
)

const publicStatsSchemaVersion = 8

type firebaseAuthUserIterator interface {
	Next() (*auth.ExportedUserRecord, error)
}

var firebaseAuthUsers = func(ctx context.Context) (firebaseAuthUserIterator, error) {
	client, err := firebaseAuth(ctx)
	if err != nil {
		return nil, err
	}
	return client.Users(ctx, ""), nil
}

func PublicStats(w http.ResponseWriter, r *http.Request) {
	serveStats(w, r, false)
}

func serveStats(w http.ResponseWriter, r *http.Request, admin bool) {
	if admin {
		w.Header().Set("Cache-Control", "private, no-store")
	}
	if cors(w, r) {
		return
	}
	if rejectDisallowedOrigin(w, r) {
		return
	}
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}
	if admin {
		if _, err := adminStatsRequireAdmin(r.Context(), r); err != nil {
			writeAdminAuthorizationError(w, err)
			return
		}
	}
	snapshot, err := readPublicStatsObject(r.Context())
	builtSnapshot := false
	if err == nil && snapshot.SchemaVersion < publicStatsSchemaVersion {
		err = fmt.Errorf("public statistics snapshot schema is outdated")
	}
	if err != nil {
		snapshot, err = buildPublicStatsSnapshot(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load public statistics"})
			return
		}
		builtSnapshot = true
		_ = writePublicStatsObject(r.Context(), snapshot)
	}
	if !builtSnapshot {
		var updated bool
		snapshot, updated = refreshRegisteredMemberCount(r.Context(), snapshot, time.Now().UTC())
		if updated {
			_ = writePublicStatsObject(r.Context(), snapshot)
		}
	}
	writeEvidenceSnapshot(w, snapshot, admin)
}

// Keep the existing array fields and the model-year estimates used by the member calculator.
// Filter only the outgoing copy, never the snapshot used by the admin dashboard.
func writeEvidenceSnapshot(w http.ResponseWriter, snapshot publicStatsSnapshot, admin bool) {
	if !admin {
		w.Header().Set("Cache-Control", "public, max-age=300, stale-while-revalidate=3600")
		snapshot.SOHByMileage = []publicSOHCohort{}
		snapshot.SOHByModelYearAndMileage = []publicSOHCohort{}
		snapshot.SOHDistribution = []publicDistributionBucket{}
		snapshot.ModelYearDistribution = append([]publicDistributionBucket{}, snapshot.PublicModelYears...)
	}
	snapshot.PublicModelYears = nil
	writeJSON(w, http.StatusOK, snapshot)
}

func regeneratePublicStatsSnapshot(ctx context.Context) error {
	snapshot, err := buildPublicStatsSnapshot(ctx)
	if err != nil {
		return err
	}
	return writePublicStatsObject(ctx, snapshot)
}

func buildPublicStatsSnapshot(ctx context.Context) (publicStatsSnapshot, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return publicStatsSnapshot{}, err
	}
	joins := []joinRecord{}
	vehicles := []vehicleRecord{}
	readings := []batteryReadingRecord{}
	serviceEvents := []serviceEventRecord{}
	if err := readCollection(ctx, db.Collection("joinSubmissions").Query, &joins); err != nil {
		return publicStatsSnapshot{}, err
	}
	if err := readCollection(ctx, db.Collection("vehicles").Query, &vehicles); err != nil {
		return publicStatsSnapshot{}, err
	}
	if err := readCollection(ctx, db.Collection("batteryReadings").Query, &readings); err != nil {
		return publicStatsSnapshot{}, err
	}
	if err := readCollection(ctx, db.Collection("serviceEvents").Query, &serviceEvents); err != nil {
		return publicStatsSnapshot{}, err
	}
	consented := consentedJoinHashes(joins)
	registeredMembers, err := registeredFirebaseAuthUsers(ctx)
	if err != nil {
		return publicStatsSnapshot{}, err
	}
	return aggregatePublicStats(vehicles, readings, serviceEvents, consented, joinedOwnerCount(joins), registeredMembers, time.Now().UTC()), nil
}

func joinedOwnerCount(joins []joinRecord) int {
	owners := make(map[string]bool)
	for _, record := range joins {
		if !record.Consents.Contact {
			continue
		}
		if email := canonicalJoinEmail(record.Contact.Email); email != "" {
			owners[email] = true
		}
	}
	return len(owners)
}

func canonicalJoinEmail(value string) string {
	email := strings.ToLower(strings.TrimSpace(value))
	parts := strings.Split(email, "@")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return ""
	}
	if plus := strings.IndexByte(parts[0], '+'); plus >= 0 {
		parts[0] = parts[0][:plus]
	}
	if parts[0] == "" {
		return ""
	}
	return parts[0] + "@" + parts[1]
}

func registeredFirebaseAuthUsers(ctx context.Context) (int, error) {
	users, err := firebaseAuthUsers(ctx)
	if err != nil {
		return 0, err
	}
	count := 0
	for {
		_, err := users.Next()
		if err == iterator.Done {
			return count, nil
		}
		if err != nil {
			return 0, err
		}
		count++
	}
}

func refreshRegisteredMemberCount(ctx context.Context, snapshot publicStatsSnapshot, generatedAt time.Time) (publicStatsSnapshot, bool) {
	registeredMembers, err := registeredFirebaseAuthUsers(ctx)
	if err != nil || registeredMembers == snapshot.RegisteredMembers {
		return snapshot, false
	}
	snapshot.RegisteredMembers = registeredMembers
	snapshot.GeneratedAt = generatedAt
	return snapshot, true
}

// Count records but require distinct contributors before publishing each bar.
type evidenceBars map[string]*evidenceBar
type evidenceBar struct {
	count  int
	owners map[string]bool
}

func (bars evidenceBars) add(label, owner string) {
	if owner == "" || label == "" {
		return
	}
	if bars[label] == nil {
		bars[label] = &evidenceBar{owners: map[string]bool{}}
	}
	bars[label].count++
	bars[label].owners[owner] = true
}

func (bars evidenceBars) publish(labels []string) []publicDistributionBucket {
	result := []publicDistributionBucket{}
	for _, label := range labels {
		if bar := bars[label]; bar != nil && len(bar.owners) >= 10 {
			result = append(result, publicDistributionBucket{Label: label, Count: bar.count})
		}
	}
	return result
}

func aggregatePublicStats(vehicles []vehicleRecord, readings []batteryReadingRecord, serviceEvents []serviceEventRecord, consented map[string]bool, joinedOwners int, registeredMembers int, generatedAt time.Time) publicStatsSnapshot {
	filteredVehicles := map[string]vehicleRecord{}
	owners := map[string]bool{}
	modelYears := map[string]int{}
	yearsByOwner, serviceTypes, fixTimes := evidenceBars{}, evidenceBars{}, evidenceBars{}
	serviceLabels := map[string]string{"executive-office-contact": "Executive Office", "fault": "Fault", "repair": "Repair", "service": "Service", "recall": "Recall", "inspection": "Inspection", "other": "Other"}
	bands := []string{"0–6 days", "7–27 days", "28–89 days", "90+ days"}
	for _, vehicle := range vehicles {
		if vehicle.Review.Status == "excluded" || recordDeleted(vehicle.Review) || !consented[vehicle.UserEmailHash] {
			continue
		}
		filteredVehicles[vehicle.ID] = vehicle
		owners[vehicle.IdentityUserID] = true
		if vehicle.Vehicle.ModelYear != "" {
			modelYears[vehicle.Vehicle.ModelYear]++
			yearsByOwner.add(cleanEnum(vehicle.Vehicle.ModelYear, modelYearValues), vehicle.IdentityUserID)
		}
	}

	byVehicle := map[string][]batteryReadingRecord{}
	hasExplicitReading := map[string]bool{}
	for _, reading := range readings {
		hasExplicitReading[reading.VehicleID] = true
		if _, ok := filteredVehicles[reading.VehicleID]; !ok || reading.Review.Status == "excluded" || recordDeleted(reading.Review) || reading.Battery.StateOfHealth == nil {
			continue
		}
		byVehicle[reading.VehicleID] = append(byVehicle[reading.VehicleID], reading)
	}
	for id, vehicle := range filteredVehicles {
		if len(byVehicle[id]) == 0 && !hasExplicitReading[id] {
			if reading := initialBatteryReading(vehicle); reading != nil {
				byVehicle[id] = append(byVehicle[id], *reading)
			}
		}
	}

	serviceEventCount := 0
	for _, event := range serviceEvents {
		if vehicle, ok := filteredVehicles[event.VehicleID]; ok && event.Review.Status != "excluded" && !recordDeleted(event.Review) {
			serviceEventCount++
			serviceTypes.add(serviceLabels[event.EventType], vehicle.IdentityUserID)
			if event.EventType == "fault" {
				days := serviceEventResolutionDays(event.OccurredAt, event.FinalFixAt)
				if days == nil || event.FinalFixAt > generatedAt.UTC().Format(time.DateOnly) {
					continue
				}
				band := sort.SearchInts([]int{6, 27, 89}, *days)
				fixTimes.add(bands[band], vehicle.IdentityUserID)
			}
		}
	}

	latestValues := []float64{}
	mileageCohorts := map[string]*sohCohortValues{}
	modelYearCohorts := map[string]*sohCohortValues{}
	combinedCohorts := map[string]*sohCohortValues{}
	changeValues := []float64{}
	readingCount := 0
	repeatVehicles := 0
	for vehicleID, vehicleReadings := range byVehicle {
		sort.Slice(vehicleReadings, func(i, j int) bool {
			iDate := normalisedMeasurementDate(vehicleReadings[i])
			jDate := normalisedMeasurementDate(vehicleReadings[j])
			if iDate.Equal(jDate) {
				return vehicleReadings[i].CreatedAt.Before(vehicleReadings[j].CreatedAt)
			}
			return iDate.Before(jDate)
		})
		readingCount += len(vehicleReadings)
		latestReading := vehicleReadings[len(vehicleReadings)-1]
		latest := latestReading.Battery.StateOfHealth
		if latest != nil {
			latestValues = append(latestValues, *latest)
			vehicle := filteredVehicles[vehicleID]
			modelYear := cleanEnum(vehicle.Vehicle.ModelYear, modelYearValues)
			age := approximateAgeAtReading(modelYear, latestReading.Battery.MeasuredAt)
			mileageKey, mileageLabel := sohMileageBand(latestReading.Battery.MileageAtMeasurement)
			if modelYear != "" {
				addSOHCohort(modelYearCohorts, modelYear, modelYear, *latest, age)
			}
			if mileageKey != "" {
				addSOHCohort(mileageCohorts, mileageKey, mileageLabel, *latest, age)
			}
			if modelYear != "" && mileageKey != "" {
				addSOHCohort(combinedCohorts, modelYear+":"+mileageKey, modelYear+" · "+mileageLabel, *latest, age)
			}
		}
		if len(vehicleReadings) >= 2 {
			first := vehicleReadings[0].Battery.StateOfHealth
			firstDate := normalisedMeasurementDate(vehicleReadings[0])
			latestDate := normalisedMeasurementDate(vehicleReadings[len(vehicleReadings)-1])
			if first != nil && latest != nil && firstDate.Before(latestDate) {
				repeatVehicles++
				changeValues = append(changeValues, *latest-*first)
			}
		}
	}

	modes, modeCount := reportedSOHModes(latestValues)
	snapshot := publicStatsSnapshot{
		SchemaVersion:            publicStatsSchemaVersion,
		GeneratedAt:              generatedAt,
		JoinedOwners:             joinedOwners,
		RegisteredMembers:        registeredMembers,
		OwnersContributed:        len(owners),
		VehiclesRegistered:       len(filteredVehicles),
		VehiclesWithSOH:          len(byVehicle),
		SOHReadings:              readingCount,
		ServiceEventsLogged:      serviceEventCount,
		PublicModelYears:         yearsByOwner.publish(modelYearValues),
		ServiceTypes:             serviceTypes.publish([]string{"Executive Office", "Fault", "Repair", "Service", "Recall", "Inspection", "Other"}),
		FaultFixTimes:            fixTimes.publish(bands),
		VehiclesWithRepeatSOH:    repeatVehicles,
		AverageReportedSOH:       averageRounded(latestValues),
		MedianReportedSOH:        medianSOH(latestValues),
		ModalReportedSOH:         modes,
		SOHModeCount:             modeCount,
		SOHByMileage:             publishedSOHCohorts(mileageCohorts),
		SOHByModelYear:           publishedSOHCohorts(modelYearCohorts),
		SOHByModelYearAndMileage: publishedSOHCohorts(combinedCohorts),
		AverageSOHChange:         averageRounded(changeValues),
		SOHDistribution: []publicDistributionBucket{
			{Label: "90-100%"}, {Label: "80-89.9%"}, {Label: "70-79.9%"}, {Label: "Below 70%"},
		},
		ModelYearDistribution: []publicDistributionBucket{},
	}
	for _, value := range latestValues {
		switch {
		case value >= 90:
			snapshot.SOHDistribution[0].Count++
		case value >= 80:
			snapshot.SOHDistribution[1].Count++
		case value >= 70:
			snapshot.SOHDistribution[2].Count++
		default:
			snapshot.SOHDistribution[3].Count++
		}
	}
	years := make([]string, 0, len(modelYears))
	for year := range modelYears {
		years = append(years, year)
	}
	sort.Strings(years)
	for _, year := range years {
		snapshot.ModelYearDistribution = append(snapshot.ModelYearDistribution, publicDistributionBucket{Label: year, Count: modelYears[year]})
	}
	return snapshot
}

// Measurements are stored to a tenth of a percentage point; the middle pair can yield a hundredth.
func medianSOH(values []float64) *float64 {
	if len(values) == 0 {
		return nil
	}
	ordered := append([]float64(nil), values...)
	sort.Float64s(ordered)
	m := len(ordered) / 2
	result := ordered[m]
	if len(ordered)%2 == 0 {
		result = (ordered[m-1] + ordered[m]) / 2
	}
	result = math.Round(result*100) / 100
	return &result
}

// All tied most-frequent reported values are returned, with no mode when none repeats.
func reportedSOHModes(values []float64) ([]float64, int) {
	counts := map[float64]int{}
	max := 1
	for _, v := range values {
		counts[v]++
		if counts[v] > max {
			max = counts[v]
		}
	}
	modes := []float64{}
	if max < 2 {
		return modes, 0
	}
	for v, count := range counts {
		if count == max {
			modes = append(modes, v)
		}
	}
	sort.Float64s(modes)
	return modes, max
}

const minPublicSOHCohort = 10

type sohCohortValues struct {
	label    string
	readings []float64
	ages     []float64
}

func approximateAgeAtReading(modelYear, measuredAt string) *float64 {
	year, err := strconv.Atoi(modelYear)
	date, dateErr := time.Parse("2006-01-02", measuredAt)
	if err != nil || dateErr != nil || date.Year() < year || date.Year()-year > 30 {
		return nil
	}
	age := float64(date.Year() - year)
	return &age
}

func sohMileageBand(mileage *int) (string, string) {
	if mileage == nil || *mileage < 0 {
		return "", ""
	}
	switch {
	case *mileage < 25000:
		return "1", "Under 25,000 miles"
	case *mileage < 50000:
		return "2", "25,000–49,999 miles"
	case *mileage < 75000:
		return "3", "50,000–74,999 miles"
	case *mileage < 100000:
		return "4", "75,000–99,999 miles"
	default:
		return "5", "100,000+ miles"
	}
}

func addSOHCohort(groups map[string]*sohCohortValues, key, label string, value float64, age *float64) {
	group := groups[key]
	if group == nil {
		group = &sohCohortValues{label: label}
		groups[key] = group
	}
	group.readings = append(group.readings, value)
	if age != nil {
		group.ages = append(group.ages, *age)
	}
}

func publishedSOHCohorts(groups map[string]*sohCohortValues) []publicSOHCohort {
	keys := []string{}
	for key, group := range groups {
		if len(group.readings) >= minPublicSOHCohort {
			keys = append(keys, key)
		}
	}
	sort.Strings(keys)
	result := []publicSOHCohort{}
	for _, key := range keys {
		group := groups[key]
		row := publicSOHCohort{Label: group.label, Count: len(group.readings), AverageReportedSOH: averageRounded(group.readings), MedianReportedSOH: medianSOH(group.readings)}
		if len(group.ages) >= minPublicSOHCohort {
			row.ApproxMedianAgeYears = medianSOH(group.ages)
		}
		result = append(result, row)
	}
	return result
}

func averageRounded(values []float64) *float64 {
	if len(values) == 0 {
		return nil
	}
	total := 0.0
	for _, value := range values {
		total += value
	}
	result := math.Round((total/float64(len(values)))*10) / 10
	return &result
}

func writePublicStatsObject(ctx context.Context, snapshot publicStatsSnapshot) error {
	bucketName := os.Getenv("SNAPSHOT_BUCKET")
	if bucketName == "" {
		return fmt.Errorf("SNAPSHOT_BUCKET is not configured")
	}
	client, err := gcsClient(ctx)
	if err != nil {
		return err
	}
	writer := client.Bucket(bucketName).Object("public/stats.json").NewWriter(ctx)
	writer.ContentType = "application/json"
	writer.CacheControl = "public, max-age=300"
	if err := json.NewEncoder(writer).Encode(snapshot); err != nil {
		_ = writer.Close()
		return err
	}
	return writer.Close()
}

func readPublicStatsObject(ctx context.Context) (publicStatsSnapshot, error) {
	bucketName := os.Getenv("SNAPSHOT_BUCKET")
	if bucketName == "" {
		return publicStatsSnapshot{}, fmt.Errorf("SNAPSHOT_BUCKET is not configured")
	}
	client, err := gcsClient(ctx)
	if err != nil {
		return publicStatsSnapshot{}, err
	}
	reader, err := client.Bucket(bucketName).Object("public/stats.json").NewReader(ctx)
	if err != nil {
		return publicStatsSnapshot{}, err
	}
	defer reader.Close()
	var snapshot publicStatsSnapshot
	if err := json.NewDecoder(reader).Decode(&snapshot); err != nil {
		return publicStatsSnapshot{}, err
	}
	return snapshot, nil
}
