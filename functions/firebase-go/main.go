package ipace

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
	"time"

	"cloud.google.com/go/firestore"
	firebaseauth "firebase.google.com/go/v4/auth"
	"github.com/GoogleCloudPlatform/functions-framework-go/functions"
	"google.golang.org/api/iterator"
)

var relationshipValues = []string{
	"current-owner-one",
	"current-owner-multiple",
	"former-owner",
	"prospective-buyer",
	"helping-owner",
	"trade-specialist",
	"other",
}

var skillValues = []string{
	"legal",
	"technical",
	"data",
	"media",
	"web",
	"consumer-rights",
	"dealer",
	"general",
}

var countryValues = []string{
	"GB", "IE", "DE", "FR", "NL", "NO", "SE", "DK", "AT", "CH", "BE", "ES", "IT", "GR", "PT", "US", "CA", "AU", "NZ", "other",
}

var modelYearValues = []string{"2018", "2019", "2020", "2021", "2022", "2023", "2024"}
var sohSourceValues = []string{"dealer-report", "diagnostic-app", "service-paperwork", "jlr-communication", "estimate-unsure"}

func init() {
	functions.HTTP("Api", Api)
	functions.HTTP("AuthDiagnostics", AuthDiagnostics)
	functions.HTTP("SendMagicLink", SendMagicLink)
	functions.HTTP("SubmitJoin", SubmitJoin)
	functions.HTTP("SubmitVehicleBasics", SubmitVehicleBasics)
	functions.HTTP("SubmitSOH", SubmitSOH)
	functions.HTTP("UpsertServiceEvent", UpsertServiceEvent)
	functions.HTTP("UpdateMemberPreferences", UpdateMemberPreferences)
	functions.HTTP("DeleteVehicle", DeleteVehicle)
	functions.HTTP("DeleteSOH", DeleteSOH)
	functions.HTTP("DeleteServiceEvent", DeleteServiceEvent)
	functions.HTTP("MemberData", MemberData)
	functions.HTTP("MemberExport", MemberExport)
	functions.HTTP("MemberFeatures", MemberFeatures)
	functions.HTTP("MemberNotifications", MemberNotifications)
	functions.HTTP("MemberStories", MemberStories)
	functions.HTTP("MemberStoryUpload", MemberStoryUpload)
	functions.HTTP("MemberStoryUploadComplete", MemberStoryUploadComplete)
	functions.HTTP("MemberStoryWithdraw", MemberStoryWithdraw)
	functions.HTTP("AdminStories", AdminStories)
	functions.HTTP("AdminMemberSearch", AdminMemberSearch)
	functions.HTTP("PublicStories", PublicStories)
	functions.HTTP("StoryEvent", StoryEvent)
	functions.HTTP("AdminData", AdminData)
	functions.HTTP("AdminAuthorize", AdminAuthorize)
	functions.HTTP("PublicStats", PublicStats)
	functions.HTTP("AdminStats", AdminStats)
	functions.HTTP("AdminSurveys", AdminSurveys)
	functions.HTTP("MemberSurveys", MemberSurveys)
	functions.HTTP("SubmitSurveyResponse", SubmitSurveyResponse)
}

func routeAPI(w http.ResponseWriter, r *http.Request) {
	r.Pattern = strings.TrimRight(r.URL.Path, "/")
	switch r.Pattern {
	case "/api/resend/events":
		deliveryWebhook(w, r)
	case "/api/admin/mail-report":
		adminMailReport(w, r)
	case "/api/support":
		Support(w, r)
	case "/api/admin/support":
		AdminSupport(w, r)
	case "/api/send-magic-link":
		SendMagicLink(w, r)
	case "/api/auth-diagnostics":
		AuthDiagnostics(w, r)
	case "/api/submit-join":
		SubmitJoin(w, r)
	case "/api/submit-vehicle-basics":
		SubmitVehicleBasics(w, r)
	case "/api/member/journeys":
		MemberJourneys(w, r)
	case "/api/admin/journeys":
		AdminJourneys(w, r)
	case "/api/submit-soh":
		SubmitSOH(w, r)
	case "/api/upsert-service-event":
		UpsertServiceEvent(w, r)
	case "/api/update-member-preferences":
		UpdateMemberPreferences(w, r)
	case "/api/member-profile":
		MemberProfile(w, r)
	case "/api/member-address-lookup":
		MemberAddressLookup(w, r)
	case "/api/admin/member-verification":
		AdminMemberVerification(w, r)
	case "/api/delete-vehicle":
		DeleteVehicle(w, r)
	case "/api/delete-soh":
		DeleteSOH(w, r)
	case "/api/delete-service-event":
		DeleteServiceEvent(w, r)
	case "/api/member-data":
		MemberData(w, r)
	case "/api/member-export":
		MemberExport(w, r)
	case "/api/member/features":
		MemberFeatures(w, r)
	case "/api/member/notifications":
		MemberNotifications(w, r)
	case "/api/member/stories":
		MemberStories(w, r)
	case "/api/member/story-upload":
		MemberStoryUpload(w, r)
	case "/api/member/story-upload-complete":
		MemberStoryUploadComplete(w, r)
	case "/api/member/story-withdraw":
		MemberStoryWithdraw(w, r)
	case "/api/admin/stories":
		AdminStories(w, r)
	case "/api/admin/members":
		AdminMemberSearch(w, r)
	case "/api/admin/feature-testers":
		AdminFeatureTesterApproval(w, r)
	case "/api/press", "/api/press.xml":
		pressAPI(w, r, false)
	case "/api/admin/press":
		pressAPI(w, r, true)
	case "/api/stories", "/api/stories.xml":
		PublicStories(w, r)
	case "/api/story-event":
		StoryEvent(w, r)
	case "/api/admin-data":
		AdminData(w, r)
	case "/api/admin/authorize":
		AdminAuthorize(w, r)
	case "/api/admin/reengagement-preview":
		AdminReengagementPreview(w, r)
	case "/api/admin/reengagement-send":
		AdminReengagementSend(w, r)
	case "/api/admin/marketing-message-preview":
		AdminMarketingMessagePreview(w, r)
	case "/api/admin/marketing-message-send":
		AdminMarketingMessageSend(w, r)
	case "/api/admin/marketing-message-templates":
		AdminMarketingMessageTemplates(w, r)
	case "/api/admin/marketing-message-deliveries":
		AdminMarketingMessageDeliveries(w, r)
	case "/api/email-unsubscribe":
		MarketingMessageUnsubscribe(w, r)
	case "/api/admin/instagram-preview":
		AdminInstagramPreview(w, r)
	case "/api/admin/instagram-publish":
		AdminInstagramPublish(w, r)
	case "/api/admin/instagram-generate":
		AdminInstagramGenerate(w, r)
	case "/api/admin/instagram-generation-status":
		AdminInstagramGenerationStatus(w, r)
	case "/api/admin/instagram-campaign-history":
		AdminInstagramCampaignHistory(w, r)
	case "/api/admin/campaign-summary":
		AdminCampaignSummary(w, r)
	case "/api/admin/surveys":
		AdminSurveys(w, r)
	case "/api/admin/survey-results":
		AdminSurveyResults(w, r)
	case "/api/admin/survey-insights":
		AdminSurveyInsights(w, r)
	case "/api/admin/survey-insights-summary":
		AdminSurveyInsightSummary(w, r)
	case "/api/admin/survey-insight-archive":
		AdminSurveyInsightArchive(w, r)
	case "/api/admin/survey-insight-deck":
		AdminSurveyInsightDeck(w, r)
	case "/api/admin/survey-preview":
		AdminSurveyPreview(w, r)
	case "/api/member/surveys":
		MemberSurveys(w, r)
	case "/api/member/survey-response":
		SubmitSurveyResponse(w, r)
	case "/api/survey-participation":
		SurveyParticipation(w, r)
	case "/api/public-survey-results":
		PublicSurveyResults(w, r)
	case "/api/admin/evidence":
		serveStats(w, r, true)
	case "/api/public-stats":
		PublicStats(w, r)
	case "/api/admin/service-export":
		AdminServiceExport(w, r)
	case "/api/admin/stats":
		AdminStats(w, r)
	default:
		r.Pattern = "unmatched"
		if strings.HasPrefix(strings.TrimRight(r.URL.Path, "/"), "/api/instagram-media/") {
			r.Pattern = "/api/instagram-media/{token}"
			InstagramGeneratedMedia(w, r)
			return
		}
		if cors(w, r) {
			return
		}
		if rejectDisallowedOrigin(w, r) {
			return
		}
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "API route not found"})
	}
}

func SendMagicLink(w http.ResponseWriter, r *http.Request) {
	if cors(w, r) {
		return
	}
	if rejectDisallowedOrigin(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		logEvent("send-magic-link", "warn", "request rejected: method not allowed", map[string]any{
			"method": r.Method,
			"origin": r.Header.Get("Origin"),
		})
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}

	var req magicLinkRequest
	if err := decodeJSON(r, &req); err != nil {
		logEvent("send-magic-link", "warn", "request rejected: invalid body", map[string]any{
			"origin": r.Header.Get("Origin"),
			"error":  err.Error(),
		})
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid request body"})
		return
	}

	email := cleanEmail(req.Email)
	if !isEmail(email) {
		logEvent("send-magic-link", "warn", "request rejected: invalid email", map[string]any{
			"origin":      r.Header.Get("Origin"),
			"emailMasked": maskedEmail(req.Email),
		})
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Valid email address required"})
		return
	}

	fields := addAuthTrace(emailLogFields(email), r)
	fields["origin"] = r.Header.Get("Origin")

	joinCount, joinErr := joinSubmissionCount(r.Context(), emailFingerprint(email))
	registered := joinErr == nil && joinCount > 0
	registrationSource := "join-submission"
	if !registered {
		authRegistered, authErr := firebaseEmailRegistered(r.Context(), email)
		if authErr != nil {
			if joinErr != nil {
				fields["joinLookupError"] = joinErr.Error()
			}
			fields["authLookupError"] = authErr.Error()
			logEvent("send-magic-link", "warn", "registration checks failed; email link suppressed", fields)
			writeJSON(w, http.StatusOK, map[string]any{"ok": true})
			return
		}
		registered = authRegistered
		registrationSource = "firebase-auth"
	}
	if !registered {
		logEvent("send-magic-link", "info", "email link suppressed for unregistered address", fields)
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}

	if joinCount > 0 {
		fields["joinSubmissionCount"] = joinCount
	}
	fields["registrationSource"] = registrationSource
	logEvent("send-magic-link", "info", "firebase email link handoff starting", fields)

	if err := sendFirebaseEmailLink(contextWithAuthTrace(r.Context(), r), email, r.Header.Get("Origin")); err != nil {
		fields := addAuthTrace(emailLogFields(email), r)
		fields["origin"] = r.Header.Get("Origin")
		fields["error"] = err.Error()
		logEvent("send-magic-link", "warn", "firebase email link handoff failed", fields)
	} else {
		fields := addAuthTrace(emailLogFields(email), r)
		fields["origin"] = r.Header.Get("Origin")
		logEvent("send-magic-link", "info", "firebase email link handoff accepted", fields)
	}

	// Do not expose whether Firebase Auth recognised the account.
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

var authDiagnosticStages = map[string]bool{
	"magic-link-request":    true,
	"email-link-completion": true,
	"persistence":           true,
	"identity-observer":     true,
	"member-verification":   true,
	"admin-verification":    true,
}

var authDiagnosticOutcomes = map[string]bool{
	"email-required":             true,
	"started":                    true,
	"accepted":                   true,
	"completed":                  true,
	"failed":                     true,
	"token-refresh-retry":        true,
	"unauthorized-after-refresh": true,
	"access-rejected":            true,
	"access-restricted":          true,
	"token-unavailable":          true,
	"ready":                      true,
	"signed-in":                  true,
	"signed-out":                 true,
}

const authDiagnosticsMaxBodyBytes = 1024

// Only recognised routes may enter sign-in diagnostics. Drop credentials,
// parameters, fragments and unrecognised paths before logging.
func signInRoute(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.User != nil || u.Scheme != "https" || !originAllowed("https://"+u.Host) {
		return ""
	}
	switch u.EscapedPath() {
	case "/auth/action", "/__/auth/action", "/member/account/":
		return "https://" + u.Host + u.EscapedPath()
	}
	return ""
}

// AuthDiagnostics records a deliberately small, PII-free lifecycle event for a
// passwordless sign-in. It allows support to correlate a member-reported code
// with Function logs without recording their email address, Firebase token, or
// browser error text.
func AuthDiagnostics(w http.ResponseWriter, r *http.Request) {
	if cors(w, r) {
		return
	}
	if rejectMissingOrDisallowedOrigin(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, authDiagnosticsMaxBodyBytes)
	var req authDiagnosticRequest
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid request body"})
		return
	}
	traceCode := authTraceCode(req.TraceCode)
	if traceCode == "" || !authDiagnosticStages[req.Stage] || !authDiagnosticOutcomes[req.Outcome] {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid diagnostic event"})
		return
	}
	requestTrace := authTraceCode(r.Header.Get("X-Ipace-Auth-Trace"))
	if requestTrace == "" || requestTrace != traceCode {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid diagnostic event"})
		return
	}

	logEvent("auth-diagnostics", "info", "passwordless sign-in lifecycle", map[string]any{
		"authTrace":    traceCode,
		"landingRoute": signInRoute(r.Header.Get("Origin") + req.LandingPath),
		"stage":        req.Stage,
		"outcome":      req.Outcome,
		"origin":       r.Header.Get("Origin"),
	})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func SubmitJoin(w http.ResponseWriter, r *http.Request) {
	if cors(w, r) {
		return
	}
	if rejectDisallowedOrigin(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}

	var req joinRequest
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid request body"})
		return
	}
	if cleanString(req.BotField, 100) != "" {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}

	email := cleanEmail(req.Email)
	name := cleanString(req.Name, 200)
	if name == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Name is required"})
		return
	}
	if !isEmail(email) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Valid email address required"})
		return
	}
	if req.ConsentContact != "yes" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Contact consent is required"})
		return
	}
	if req.ConsentNotLegal != "yes" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Participation acknowledgement is required"})
		return
	}
	if !validMemberCountry(req.Country) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Choose a valid country or region"})
		return
	}

	user, err := optionalUser(r.Context(), r)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "Invalid sign-in token"})
		return
	}
	if req.StoryID != "" && !validPublishedStoryAttribution(r.Context(), req.StoryID) {
		req.StoryID, req.Campaign, req.ReaderID = "", "", ""
	}

	record := joinRecordFromRequest(req, name, email, time.Now().UTC())
	if user != nil {
		record.IdentityUserID = user.UID
	}

	previousJoinCount, err := joinSubmissionCount(r.Context(), record.UserEmailHash)
	if err != nil {
		fields := emailLogFields(email)
		fields["error"] = err.Error()
		logEvent("submit-join", "warn", "repeat join check failed", fields)
	} else if previousJoinCount > 0 {
		fields := emailLogFields(email)
		fields["previousJoinCount"] = previousJoinCount
		fields["signedIn"] = user != nil
		logEvent("submit-join", "info", "repeat join email received", fields)
	}

	if err := saveJoin(r.Context(), record); err != nil {
		fields := emailLogFields(email)
		fields["error"] = err.Error()
		logEvent("submit-join", "error", "record save failed", fields)
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Could not save submission"})
		return
	}
	if err := regeneratePublicStatsSnapshot(r.Context()); err != nil {
		logEvent("submit-join", "warn", "public snapshot regeneration failed", map[string]any{"error": err.Error()})
	}

	magicLinkSent := true
	if user == nil {
		fields := emailLogFields(email)
		fields["origin"] = r.Header.Get("Origin")
		logEvent("submit-join", "info", "firebase email link handoff starting", fields)
		if err := sendFirebaseEmailLink(contextWithAuthTrace(r.Context(), r), email, r.Header.Get("Origin")); err != nil {
			magicLinkSent = false
			fields := emailLogFields(email)
			fields["origin"] = r.Header.Get("Origin")
			fields["error"] = err.Error()
			logEvent("submit-join", "warn", "firebase email link handoff failed", fields)
		} else {
			fields := emailLogFields(email)
			fields["origin"] = r.Header.Get("Origin")
			logEvent("submit-join", "info", "firebase email link handoff accepted", fields)
		}
	} else {
		if err := regenerateMemberSnapshot(r.Context(), user.UID, user.Email); err != nil {
			logEvent("submit-join", "warn", "snapshot regeneration failed", map[string]any{"uid": user.UID, "error": err.Error()})
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":            true,
		"id":            record.ID,
		"magicLinkSent": magicLinkSent,
		"signedIn":      user != nil,
	})
}

func validPublishedStoryAttribution(ctx context.Context, storyID string) bool {
	db, err := firestoreClient(ctx)
	if err != nil {
		return false
	}
	doc, err := db.Collection("memberStories").Doc(cleanString(storyID, 100)).Get(ctx)
	if err != nil {
		return false
	}
	var story memberStory
	return doc.DataTo(&story) == nil && story.Status == "published"
}

func validMemberCountry(country string) bool {
	return cleanEnum(country, countryValues) != ""
}

func joinRecordFromRequest(req joinRequest, name string, email string, now time.Time) joinRecord {
	return joinRecord{
		ID:             submissionID("join"),
		Type:           "join",
		CreatedAt:      now,
		UpdatedAt:      now,
		IdentityUserID: "",
		UserEmailHash:  emailFingerprint(email),
		Contact: contactRecord{
			Name:    name,
			Email:   email,
			Country: cleanEnum(req.Country, countryValues),
		},
		Membership: membershipRecord{
			Relationship: cleanEnum(req.Relationship, relationshipValues),
			Skills:       cleanEnums([]string(req.Skills), skillValues),
		},
		Consents: consentRecord{
			Contact:            true,
			NotLegalClaim:      true,
			AnonymisedAnalysis: req.ConsentData == "yes",
		},
		Review:      reviewRecord{Status: "new", VerificationLevel: "self-reported"},
		Attribution: attributionRecord{StoryID: cleanString(req.StoryID, 100), Campaign: cleanString(req.Campaign, 120), ReaderID: cleanString(req.ReaderID, 100)},
	}
}

func SubmitVehicleBasics(w http.ResponseWriter, r *http.Request) {
	if cors(w, r) {
		return
	}
	if rejectDisallowedOrigin(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}

	user, err := requireUser(r.Context(), r)
	if err != nil {
		writeMemberAuthorizationError(w, err)
		return
	}

	var req vehicleRequest
	if err := decodeJSON(r, &req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Invalid request body"})
		return
	}

	var existing vehicleRecord
	if req.ID != "" {
		existing, err = loadOwnedVehicle(r.Context(), cleanString(req.ID, 100), user.UID)
		if err != nil {
			writeJSON(w, http.StatusNotFound, map[string]any{"error": "Vehicle not found"})
			return
		}
		if cleanString(req.Registration, 40) == "" {
			req.Registration = existing.Vehicle.Registration
		}
	}
	vin, registration, ignoredInvalidVIN, validationMessage := vehicleIdentifiers(req)
	if validationMessage != "" {
		logEvent("submit-vehicle-basics", "warn", "request rejected: invalid vehicle identifiers", map[string]any{
			"uid":             user.UID,
			"reason":          validationMessage,
			"hasVin":          cleanString(req.VIN, 40) != "",
			"vinLength":       len(normalizeVIN(req.VIN)),
			"hasRegistration": cleanString(req.Registration, 40) != "",
		})
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": validationMessage})
		return
	}
	if ignoredInvalidVIN {
		logEvent("submit-vehicle-basics", "warn", "invalid optional VIN ignored for registration-based save", map[string]any{
			"uid":             user.UID,
			"vinLength":       len(normalizeVIN(req.VIN)),
			"hasRegistration": true,
		})
	}
	if validationMessage := vehicleDateValidationMessage(req, time.Now().UTC()); validationMessage != "" {
		logEvent("submit-vehicle-basics", "warn", "request rejected: future vehicle date", map[string]any{
			"uid":    user.UID,
			"reason": validationMessage,
		})
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": validationMessage})
		return
	}

	pepper := os.Getenv("VIN_PEPPER")
	if vin != "" && pepper == "" && registration == "" {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Vehicle identifier storage is not configured. Provide registration instead, or try again later."})
		return
	}

	now := time.Now().UTC()
	vehicle := vehicleDetails{
		Registration:          registration,
		Country:               cleanEnum(req.Country, countryValues),
		ModelYear:             cleanEnum(req.ModelYear, modelYearValues),
		Mileage:               cleanInt(req.Mileage, 0, 500000),
		OwnedSince:            cleanDate(req.OwnedSince),
		FirstRegistrationDate: cleanDate(req.FirstReg),
	}
	if vin != "" && pepper != "" {
		vehicle.VINHash = hmacValue(vin, pepper)
		vehicle.VINLast6 = vin[len(vin)-6:]
	}

	record := vehicleRecord{
		ID:             submissionID("vehicle"),
		Type:           "vehicle-basics",
		CreatedAt:      now,
		UpdatedAt:      now,
		IdentityUserID: user.UID,
		UserEmailHash:  emailFingerprint(user.Email),
		Vehicle:        vehicle,
		Battery: batteryDetails{
			StateOfHealth:        cleanDecimal(req.SOH, 0, 100),
			MeasuredAt:           cleanDate(req.SOHDate),
			MileageAtMeasurement: cleanInt(req.SOHMileage, 0, 500000),
			Source:               cleanEnum(req.SOHSource, sohSourceValues),
		},
		Review: reviewRecord{Status: "new", VerificationLevel: "self-reported"},
	}
	if existing.ID != "" {
		record.ID = existing.ID
		record.CreatedAt = existing.CreatedAt
		record.Review = existing.Review
		record.Vehicle.VINHash = existing.Vehicle.VINHash
		record.Vehicle.VINLast6 = existing.Vehicle.VINLast6
		record.Battery = existing.Battery
	}

	var reading *batteryReadingRecord
	if existing.ID == "" {
		reading = initialBatteryReading(record)
	}
	if err := saveVehicle(r.Context(), record, reading); err != nil {
		logEvent("submit-vehicle-basics", "error", "record save failed", map[string]any{"uid": user.UID, "error": err.Error()})
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Could not save vehicle basics"})
		return
	}
	if err := regenerateMemberSnapshot(r.Context(), user.UID, user.Email); err != nil {
		logEvent("submit-vehicle-basics", "warn", "snapshot regeneration failed", map[string]any{"uid": user.UID, "error": err.Error()})
	}
	if err := regeneratePublicStatsSnapshot(r.Context()); err != nil {
		logEvent("submit-vehicle-basics", "warn", "public snapshot regeneration failed", map[string]any{"error": err.Error()})
	}

	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": record.ID})
}

func normalizeVIN(value string) string {
	value = strings.ToUpper(cleanString(value, 40))
	value = strings.ReplaceAll(value, " ", "")
	value = strings.ReplaceAll(value, "-", "")
	return value
}

func vehicleIdentifiers(req vehicleRequest) (string, string, bool, string) {
	vin := normalizeVIN(req.VIN)
	registration := strings.ToUpper(cleanString(req.Registration, 40))
	hasVIN := vin != ""
	hasRegistration := registration != ""

	if !hasVIN && !hasRegistration {
		return "", "", false, "VIN or registration is required"
	}
	if hasVIN && !vinRE.MatchString(vin) {
		if hasRegistration {
			return "", registration, true, ""
		}
		return "", "", false, "VIN must be 17 characters and cannot contain I, O, or Q"
	}
	return vin, registration, false, ""
}

func vehicleDateValidationMessage(req vehicleRequest, now time.Time) string {
	if dateIsFuture(req.OwnedSince, now) {
		return "Owned since cannot be in the future"
	}
	if dateIsFuture(req.FirstReg, now) {
		return "First registration date cannot be in the future"
	}
	if dateIsFuture(req.SOHDate, now) {
		return "State of Health measurement date cannot be in the future"
	}
	return ""
}

func dateIsFuture(value string, now time.Time) bool {
	value = cleanString(value, 20)
	if value == "" {
		return false
	}
	parsed, err := time.Parse("2006-01-02", value)
	if err != nil {
		return false
	}
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	return parsed.After(today)
}

var memberDataRequireUser = requireUser
var memberDataLoadSnapshot = memberSnapshotWithConsent

func MemberData(w http.ResponseWriter, r *http.Request) {
	if cors(w, r) {
		return
	}
	if rejectDisallowedOrigin(w, r) {
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}
	user, err := memberDataRequireUser(r.Context(), r)
	if err != nil {
		writeMemberAuthorizationError(w, err)
		return
	}
	snapshot, err := memberDataLoadSnapshot(r.Context(), user.UID, user.Email)
	if err != nil {
		logEvent("member-data", "error", "snapshot load failed", addAuthTrace(map[string]any{"error": err.Error()}, r))
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load member data"})
		return
	}
	writeJSON(w, http.StatusOK, snapshot)
}

var adminGateRequireAdmin = requireAdmin

// AdminAuthorize is the minimal server-verified gate used by admin pages that
// do not need review-queue records. It deliberately returns no member data.
func AdminAuthorize(w http.ResponseWriter, r *http.Request) {
	if cors(w, r) {
		return
	}
	if rejectDisallowedOrigin(w, r) {
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}
	if _, err := adminGateRequireAdmin(r.Context(), r); err != nil {
		writeAdminAuthorizationError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"authorized": true})
}

func AdminData(w http.ResponseWriter, r *http.Request) {
	if cors(w, r) {
		return
	}
	if rejectDisallowedOrigin(w, r) {
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "Method Not Allowed"})
		return
	}
	_, err := requireAdmin(r.Context(), r)
	if err != nil {
		writeAdminAuthorizationError(w, err)
		return
	}

	db, err := firestoreClient(r.Context())
	if err != nil {
		logEvent("admin-data", "error", "data store connection failed", addAuthTrace(map[string]any{"error": err.Error()}, r))
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not connect to data store"})
		return
	}
	data := adminData{JoinRecords: []joinRecord{}, VehicleRecords: []vehicleRecord{}}
	if err := readCollection(r.Context(), db.Collection("joinSubmissions").OrderBy("createdAt", firestore.Desc), &data.JoinRecords); err != nil {
		logEvent("admin-data", "error", "join records load failed", addAuthTrace(map[string]any{"error": err.Error()}, r))
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load join submissions"})
		return
	}
	if err := readCollection(r.Context(), db.Collection("vehicles").OrderBy("createdAt", firestore.Desc), &data.VehicleRecords); err != nil {
		logEvent("admin-data", "error", "vehicle records load failed", addAuthTrace(map[string]any{"error": err.Error()}, r))
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Could not load vehicle submissions"})
		return
	}
	writeJSON(w, http.StatusOK, data)
}

var sendFirebaseEmailLink = sendFirebaseEmailLinkRequest

func sendFirebaseEmailLinkRequest(ctx context.Context, email string, origin string) error {
	apiKey := os.Getenv("FIREBASE_WEB_API_KEY")
	if apiKey == "" {
		return fmt.Errorf("FIREBASE_WEB_API_KEY is not configured")
	}
	continueURL := appendAuthTraceToContinueURL(emailContinueURLForOrigin(origin), authTraceFromContext(ctx))
	linkDomain := os.Getenv("FIREBASE_EMAIL_LINK_DOMAIN")
	if linkDomain == "" {
		linkDomain = firebaseEmailLinkDomainForContinueURL(continueURL)
	}
	fields := emailLogFields(email)
	fields["continueHost"] = urlHost(continueURL)
	fields["continueRoute"] = signInRoute(continueURL)
	fields["authTrace"] = authTraceFromContext(ctx)
	if linkDomain != "" {
		fields["linkDomain"] = linkDomain
	}
	if resendEmailConfigured() {
		fields["provider"] = "resend"
		logEvent("firebase-email-link", "info", "custom email link request prepared", fields)
		actionLink, err := generateFirebaseEmailSignInLink(ctx, email, continueURL, linkDomain)
		if err == nil {
			fields["actionRoute"] = signInRoute(actionLink)
			err = sendResendMagicLinkEmail(ctx, email, actionLink, continueURL)
		}
		if err == nil {
			logEvent("firebase-email-link", "info", "custom email link request accepted", fields)
			return nil
		}
		fields["error"] = err.Error()
		logEvent("firebase-email-link", "warn", "custom email link failed; falling back to Firebase default email", fields)
		delete(fields, "error")
	}
	fields["provider"] = "firebase-default"
	logEvent("firebase-email-link", "info", "identity toolkit request prepared", fields)
	payload := firebaseEmailLinkPayload(email, continueURL, linkDomain)
	body, _ := json.Marshal(payload)
	endpoint := "https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=" + url.QueryEscape(apiKey)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(string(body)))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := tracedRequest(http.DefaultClient, req, "Firebase Auth")
	if err != nil {
		return err
	}
	defer res.Body.Close()
	responseBody, readErr := io.ReadAll(io.LimitReader(res.Body, 4096))
	if readErr != nil {
		return fmt.Errorf("identity toolkit response read failed: %w", readErr)
	}
	if res.StatusCode < 200 || res.StatusCode > 299 {
		return fmt.Errorf("identity toolkit returned %d: %s", res.StatusCode, identityToolkitErrorMessage(strings.NewReader(string(responseBody))))
	}
	fields = identityToolkitSuccessFields(responseBody, email, continueURL)
	logEvent("firebase-email-link", "info", "identity toolkit request accepted", fields)
	return nil
}

func firebaseEmailLinkPayload(email string, continueURL string, linkDomain string) map[string]any {
	payload := map[string]any{
		"requestType":        "EMAIL_SIGNIN",
		"email":              email,
		"continueUrl":        continueURL,
		"canHandleCodeInApp": true,
	}
	if linkDomain != "" {
		payload["linkDomain"] = linkDomain
	}
	return payload
}

func identityToolkitSuccessFields(body []byte, email string, continueURL string) map[string]any {
	var response struct {
		Email string `json:"email"`
	}
	_ = json.Unmarshal(body, &response)
	fields := emailLogFields(email)
	fields["continueHost"] = urlHost(continueURL)
	fields["providerEmailMatched"] = cleanEmail(response.Email) == cleanEmail(email)
	fields["responseBytes"] = len(body)
	return fields
}

func identityToolkitErrorMessage(body io.Reader) string {
	data, err := io.ReadAll(io.LimitReader(body, 4096))
	if err != nil || len(data) == 0 {
		return "empty error response"
	}
	var parsed struct {
		Error struct {
			Message string `json:"message"`
			Status  string `json:"status"`
		} `json:"error"`
	}
	if err := json.Unmarshal(data, &parsed); err == nil {
		message := cleanString(parsed.Error.Message, 300)
		status := cleanString(parsed.Error.Status, 100)
		if message != "" && status != "" {
			return status + ": " + message
		}
		if message != "" {
			return message
		}
		if status != "" {
			return status
		}
	}
	return cleanString(string(data), 300)
}

func saveJoin(ctx context.Context, record joinRecord) error {
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	_, err = db.Collection("joinSubmissions").Doc(record.ID).Set(ctx, record)
	if err != nil {
		return err
	}
	if record.IdentityUserID != "" {
		return upsertMember(ctx, record.IdentityUserID, record.Contact.Email, record.Contact.Name, record.Contact.Country, record.Membership.Relationship)
	}
	return nil
}

var joinSubmissionCount = countJoinSubmissions
var firebaseEmailRegistered = firebaseEmailRegisteredRequest

func firebaseEmailRegisteredRequest(ctx context.Context, email string) (bool, error) {
	client, err := firebaseAuth(ctx)
	if err != nil {
		return false, err
	}
	if _, err = client.GetUserByEmail(ctx, email); err != nil {
		if firebaseauth.IsUserNotFound(err) {
			return false, nil
		}
		return false, err
	}
	return true, nil
}

func countJoinSubmissions(ctx context.Context, emailHash string) (int, error) {
	if emailHash == "" {
		return 0, nil
	}
	db, err := firestoreClient(ctx)
	if err != nil {
		return 0, err
	}
	iter := db.Collection("joinSubmissions").Where("userEmailHash", "==", emailHash).Documents(ctx)
	defer iter.Stop()
	count := 0
	for {
		_, err := iter.Next()
		if err == iterator.Done {
			return count, nil
		}
		if err != nil {
			return count, err
		}
		count++
	}
}

func saveVehicle(ctx context.Context, record vehicleRecord, reading *batteryReadingRecord) error {
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	batch := db.Batch()
	batch.Set(db.Collection("vehicles").Doc(record.ID), record)
	if reading != nil {
		batch.Set(db.Collection("batteryReadings").Doc(reading.ID), reading)
	}
	batch.Set(db.Collection("members").Doc(record.IdentityUserID), map[string]any{
		"identityUserId": record.IdentityUserID,
		"updatedAt":      time.Now().UTC(),
	}, firestore.MergeAll)
	_, err = batch.Commit(ctx)
	return err
}

func upsertMember(ctx context.Context, uid string, email string, name string, country string, relationship string) error {
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	update := map[string]any{
		"identityUserId": uid,
		"updatedAt":      time.Now().UTC(),
	}
	if email != "" {
		update["emailHash"] = emailFingerprint(email)
	}
	if name != "" {
		update["displayName"] = name
	}
	if country != "" {
		update["country"] = country
	}
	if relationship != "" {
		update["relationship"] = relationship
	}
	_, err = db.Collection("members").Doc(uid).Set(ctx, update, firestore.MergeAll)
	return err
}

func regenerateMemberSnapshot(ctx context.Context, uid string, email string) error {
	snapshot, err := buildMemberSnapshot(ctx, uid, email)
	if err != nil {
		return err
	}
	db, err := firestoreClient(ctx)
	if err != nil {
		return err
	}
	if _, err := db.Collection("memberSnapshots").Doc(uid).Set(ctx, snapshot); err != nil {
		return err
	}
	return writeSnapshotObject(ctx, snapshot)
}

func loadMemberSnapshot(ctx context.Context, uid string, email string) (memberSnapshot, error) {
	if snapshot, err := readSnapshotObject(ctx, uid); err == nil {
		return snapshot, nil
	}
	db, err := firestoreClient(ctx)
	if err != nil {
		return memberSnapshot{}, err
	}
	var snapshot memberSnapshot
	doc, err := db.Collection("memberSnapshots").Doc(uid).Get(ctx)
	if err == nil && doc.Exists() {
		if err := doc.DataTo(&snapshot); err == nil {
			return snapshot, nil
		}
	}
	snapshot, err = buildMemberSnapshot(ctx, uid, email)
	if err != nil {
		return memberSnapshot{}, err
	}
	_, _ = db.Collection("memberSnapshots").Doc(uid).Set(ctx, snapshot)
	_ = writeSnapshotObject(ctx, snapshot)
	return snapshot, nil
}

func buildMemberSnapshot(ctx context.Context, uid string, email string) (memberSnapshot, error) {
	db, err := firestoreClient(ctx)
	if err != nil {
		return memberSnapshot{}, err
	}
	snapshot := memberSnapshot{
		IdentityUserID:  uid,
		Email:           email,
		GeneratedAt:     time.Now().UTC(),
		JoinRecords:     []joinRecord{},
		VehicleRecords:  []vehicleRecord{},
		BatteryReadings: []batteryReadingRecord{},
		ServiceEvents:   []serviceEventRecord{},
	}
	if email != "" {
		emailHash := emailFingerprint(email)
		iter := db.Collection("joinSubmissions").Where("userEmailHash", "==", emailHash).Documents(ctx)
		for {
			doc, err := iter.Next()
			if err == iterator.Done {
				break
			}
			if err != nil {
				return memberSnapshot{}, err
			}
			var record joinRecord
			if err := doc.DataTo(&record); err == nil && !recordDeleted(record.Review) {
				record.IdentityUserID = uid
				record.Contact.Email = ""
				snapshot.JoinRecords = append(snapshot.JoinRecords, record)
			}
		}
	}
	iter := db.Collection("vehicles").Where("identityUserId", "==", uid).Documents(ctx)
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return memberSnapshot{}, err
		}
		var record vehicleRecord
		if err := doc.DataTo(&record); err == nil && !recordDeleted(record.Review) {
			snapshot.VehicleRecords = append(snapshot.VehicleRecords, record)
		}
	}
	readingIter := db.Collection("batteryReadings").Where("identityUserId", "==", uid).Documents(ctx)
	for {
		doc, err := readingIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return memberSnapshot{}, err
		}
		var record batteryReadingRecord
		if err := doc.DataTo(&record); err == nil && !recordDeleted(record.Review) {
			snapshot.BatteryReadings = append(snapshot.BatteryReadings, record)
		}
	}
	eventIter := db.Collection("serviceEvents").Where("identityUserId", "==", uid).Documents(ctx)
	for {
		doc, err := eventIter.Next()
		if err == iterator.Done {
			break
		}
		if err != nil {
			return memberSnapshot{}, err
		}
		var record serviceEventRecord
		if err := doc.DataTo(&record); err == nil && !recordDeleted(record.Review) {
			snapshot.ServiceEvents = append(snapshot.ServiceEvents, record)
		}
	}
	readVehicles := map[string]bool{}
	for _, reading := range snapshot.BatteryReadings {
		readVehicles[reading.VehicleID] = true
	}
	for _, vehicle := range snapshot.VehicleRecords {
		if !readVehicles[vehicle.ID] {
			if reading := initialBatteryReading(vehicle); reading != nil {
				snapshot.BatteryReadings = append(snapshot.BatteryReadings, *reading)
			}
		}
	}
	sort.Slice(snapshot.JoinRecords, func(i, j int) bool {
		return snapshot.JoinRecords[i].CreatedAt.After(snapshot.JoinRecords[j].CreatedAt)
	})
	sort.Slice(snapshot.VehicleRecords, func(i, j int) bool {
		return snapshot.VehicleRecords[i].CreatedAt.After(snapshot.VehicleRecords[j].CreatedAt)
	})
	sort.Slice(snapshot.BatteryReadings, func(i, j int) bool {
		return normalisedMeasurementDate(snapshot.BatteryReadings[i]).After(normalisedMeasurementDate(snapshot.BatteryReadings[j]))
	})
	sort.Slice(snapshot.ServiceEvents, func(i, j int) bool {
		if snapshot.ServiceEvents[i].OccurredAt == snapshot.ServiceEvents[j].OccurredAt {
			return snapshot.ServiceEvents[i].UpdatedAt.After(snapshot.ServiceEvents[j].UpdatedAt)
		}
		return snapshot.ServiceEvents[i].OccurredAt > snapshot.ServiceEvents[j].OccurredAt
	})
	return snapshot, nil
}

func recordDeleted(review reviewRecord) bool {
	return review.Status == "deleted" || !review.DeletedAt.IsZero()
}

func readCollection[T any](ctx context.Context, query firestore.Query, dest *[]T) error {
	iter := query.Documents(ctx)
	for {
		doc, err := iter.Next()
		if err == iterator.Done {
			return nil
		}
		if err != nil {
			return err
		}
		var item T
		if err := doc.DataTo(&item); err == nil {
			*dest = append(*dest, item)
		}
	}
}

func writeSnapshotObject(ctx context.Context, snapshot memberSnapshot) error {
	bucketName := os.Getenv("SNAPSHOT_BUCKET")
	if bucketName == "" {
		return nil
	}
	client, err := gcsClient(ctx)
	if err != nil {
		return err
	}
	writer := client.Bucket(bucketName).Object("members/" + snapshot.IdentityUserID + ".json").NewWriter(ctx)
	writer.ContentType = "application/json"
	if err := json.NewEncoder(writer).Encode(snapshot); err != nil {
		_ = writer.Close()
		return err
	}
	return writer.Close()
}

func readSnapshotObject(ctx context.Context, uid string) (memberSnapshot, error) {
	bucketName := os.Getenv("SNAPSHOT_BUCKET")
	if bucketName == "" {
		return memberSnapshot{}, fmt.Errorf("SNAPSHOT_BUCKET is not configured")
	}
	client, err := gcsClient(ctx)
	if err != nil {
		return memberSnapshot{}, err
	}
	reader, err := client.Bucket(bucketName).Object("members/" + uid + ".json").NewReader(ctx)
	if err != nil {
		return memberSnapshot{}, err
	}
	defer reader.Close()
	var snapshot memberSnapshot
	if err := json.NewDecoder(reader).Decode(&snapshot); err != nil {
		return memberSnapshot{}, err
	}
	return snapshot, nil
}
