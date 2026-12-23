package ipace

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (fn roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) { return fn(req) }

func setVeoTestConfig(t *testing.T) veoConfig {
	t.Helper()
	t.Setenv("FIREBASE_PROJECT_ID", "ipace-owners-staging")
	t.Setenv("CAMPAIGN_MEDIA_BUCKET", "ipace-owners-staging-campaign-media")
	t.Setenv("VEO_LOCATION", "us-central1")
	t.Setenv("VEO_MODEL_ID", "veo-3.1-generate-001")
	config, err := currentVeoConfig()
	if err != nil {
		t.Fatal(err)
	}
	return config
}

func TestVeoConfigurationRejectsGlobalRoutingAlias(t *testing.T) {
	t.Setenv("FIREBASE_PROJECT_ID", "ipace-owners-staging")
	t.Setenv("CAMPAIGN_MEDIA_BUCKET", "ipace-owners-staging-campaign-media")
	t.Setenv("VEO_LOCATION", "global")
	t.Setenv("VEO_MODEL_ID", "veo-3.1-generate-001")
	if _, err := currentVeoConfig(); err == nil || !strings.Contains(err.Error(), "unsupported Veo location") {
		t.Fatalf("expected global routing alias to be rejected, got %v", err)
	}
}

func TestVeoStartBuildsAuthenticatedTemporalVideoRequests(t *testing.T) {
	config := setVeoTestConfig(t)
	originalClient := veoHTTPClient
	t.Cleanup(func() { veoHTTPClient = originalClient })

	var requests []*http.Request
	var bodies []map[string]any
	veoHTTPClient = func(context.Context) (*http.Client, error) {
		return &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
			var body map[string]any
			if err := json.NewDecoder(req.Body).Decode(&body); err != nil {
				t.Fatal(err)
			}
			requests = append(requests, req)
			bodies = append(bodies, body)
			operationName := "projects/ipace-owners-staging/locations/us-central1/publishers/google/models/veo-3.1-generate-001/operations/test-operation"
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(`{"name":"` + operationName + `"}`)), Header: make(http.Header)}, nil
		})}, nil
	}

	if _, err := startVeoOperation(context.Background(), config, "veo-aaaaaaaaaaaaaaaaaaaaaaaa", "master prompt", "", "initial"); err != nil {
		t.Fatal(err)
	}
	inputURI := "gs://ipace-owners-staging-campaign-media/work/veo-aaaaaaaaaaaaaaaaaaaaaaaa/initial/sample_0.mp4"
	if _, err := startVeoOperation(context.Background(), config, "veo-aaaaaaaaaaaaaaaaaaaaaaaa", "master prompt", inputURI, "extension"); err != nil {
		t.Fatal(err)
	}

	if len(requests) != 2 || requests[0].URL.Host != "us-central1-aiplatform.googleapis.com" || !strings.HasSuffix(requests[0].URL.Path, ":predictLongRunning") {
		t.Fatalf("unexpected requests: %#v", requests)
	}
	initialParameters := bodies[0]["parameters"].(map[string]any)
	if initialParameters["aspectRatio"] != "9:16" || initialParameters["resolution"] != "1080p" || initialParameters["generateAudio"] != true || initialParameters["durationSeconds"] != float64(8) {
		t.Fatalf("unexpected initial parameters: %#v", initialParameters)
	}
	extensionParameters := bodies[1]["parameters"].(map[string]any)
	if _, exists := extensionParameters["durationSeconds"]; exists {
		t.Fatalf("extension must use Veo's fixed seven-second continuation: %#v", extensionParameters)
	}
	extensionInstances := bodies[1]["instances"].([]any)
	extension := extensionInstances[0].(map[string]any)
	video := extension["video"].(map[string]any)
	for i, body := range bodies {
		instance := body["instances"].([]any)[0].(map[string]any)
		params := body["parameters"].(map[string]any)
		if instance["prompt"] != "master prompt" || params["personGeneration"] != "allow_adult" {
			t.Fatalf("stage %d changed the brief or excluded adults: %#v", i, body)
		}
		if _, ok := params["negativePrompt"]; ok {
			t.Fatalf("stage %d added a hidden negative prompt", i)
		}
	}
	if video["gcsUri"] != inputURI {
		t.Fatalf("unexpected extension request: %#v", extension)
	}
}

func TestInstagramGenerateRequiresExplicitBillableConfirmation(t *testing.T) {
	setVeoTestConfig(t)
	originalAuth := veoAuthorize
	originalReserve := veoReserveJob
	t.Cleanup(func() {
		veoAuthorize = originalAuth
		veoReserveJob = originalReserve
	})
	veoAuthorize = func(context.Context, *http.Request) error { return nil }
	called := false
	veoReserveJob = func(context.Context, string, string, int, veoConfig) (veoGenerationJob, bool, error) {
		called = true
		return veoGenerationJob{}, false, nil
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-generate", strings.NewReader(`{"requestId":"1234567890abcdef","prompt":"car","confirmation":"yes"}`))
	res := httptest.NewRecorder()
	AdminInstagramGenerate(res, req)
	if res.Code != http.StatusConflict || called {
		t.Fatalf("status=%d called=%v body=%s", res.Code, called, res.Body.String())
	}
}

func TestInstagramGenerateStartsOneIdempotentVertexOperation(t *testing.T) {
	config := setVeoTestConfig(t)
	originalAuth, originalReserve, originalStart, originalUpdate := veoAuthorize, veoReserveJob, veoStartOperation, veoUpdateJob
	t.Cleanup(func() {
		veoAuthorize, veoReserveJob, veoStartOperation, veoUpdateJob = originalAuth, originalReserve, originalStart, originalUpdate
	})
	veoAuthorize = func(context.Context, *http.Request) error { return nil }
	job := veoGenerationJob{ID: "veo-aaaaaaaaaaaaaaaaaaaaaaaa", Prompt: "car", Status: "starting", Phase: "initial", ModelID: config.ModelID, Location: config.Location}
	veoReserveJob = func(_ context.Context, _, _ string, duration int, _ veoConfig) (veoGenerationJob, bool, error) {
		if duration != 8 {
			t.Fatalf("default duration = %d", duration)
		}
		job.DurationSeconds = duration
		return job, true, nil
	}
	starts := 0
	veoStartOperation = func(context.Context, veoConfig, string, string, string, string) (string, error) {
		starts++
		return "projects/ipace-owners-staging/locations/us-central1/publishers/google/models/veo-3.1-generate-001/operations/initial", nil
	}
	veoUpdateJob = func(context.Context, veoGenerationJob) error { return nil }
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-generate", strings.NewReader(`{"requestId":"1234567890abcdef","prompt":"car","confirmation":"GENERATE VIDEO"}`))
	res := httptest.NewRecorder()
	AdminInstagramGenerate(res, req)
	if res.Code != http.StatusAccepted || starts != 1 || !strings.Contains(res.Body.String(), `"status":"processing"`) {
		t.Fatalf("status=%d starts=%d body=%s", res.Code, starts, res.Body.String())
	}
}

func TestVeoRejectsUnsupportedDurationBeforeReservation(t *testing.T) {
	setVeoTestConfig(t)
	originalAuth, originalReserve := veoAuthorize, veoReserveJob
	t.Cleanup(func() { veoAuthorize, veoReserveJob = originalAuth, originalReserve })
	veoAuthorize = func(context.Context, *http.Request) error { return nil }
	veoReserveJob = func(context.Context, string, string, int, veoConfig) (veoGenerationJob, bool, error) {
		t.Fatal("invalid duration reserved a billable job")
		return veoGenerationJob{}, false, nil
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-generate", strings.NewReader(`{"requestId":"1234567890abcdef","durationSeconds":12,"prompt":"car","confirmation":"GENERATE VIDEO"}`))
	res := httptest.NewRecorder()
	AdminInstagramGenerate(res, req)
	if res.Code != http.StatusBadRequest {
		t.Fatalf("status = %d", res.Code)
	}
}

func TestVeoEightSecondsPromotesInitialClipDirectly(t *testing.T) {
	config := setVeoTestConfig(t)
	fetch, claim, promote, update, issue := veoFetchOperation, veoClaimExtension, veoPromoteMaster, veoUpdateJob, veoIssueDelivery
	t.Cleanup(func() {
		veoFetchOperation, veoClaimExtension, veoPromoteMaster, veoUpdateJob, veoIssueDelivery = fetch, claim, promote, update, issue
	})
	job := veoGenerationJob{ID: "veo-aaaaaaaaaaaaaaaaaaaaaaaa", DurationSeconds: 8, ModelID: "veo-3.1-fast-generate-001", Status: "processing", Phase: "initial", OperationName: "initial"}
	uri := "gs://" + config.Bucket + "/work/" + job.ID + "/initial/sample_0.mp4"
	veoFetchOperation = func(_ context.Context, cfg veoConfig, _ string) (veoOperation, error) {
		if cfg.ModelID != job.ModelID {
			t.Fatalf("poll used %s", cfg.ModelID)
		}
		var op veoOperation
		err := json.Unmarshal([]byte(`{"done":true,"response":{"videos":[{"gcsUri":"`+uri+`"}]}}`), &op)
		return op, err
	}
	veoClaimExtension = func(context.Context, veoGenerationJob, string) (veoGenerationJob, bool, error) {
		t.Fatal("eight-second job requested extension")
		return veoGenerationJob{}, false, nil
	}
	veoPromoteMaster = func(_ context.Context, _ veoConfig, id, source string) (string, error) {
		if id != job.ID || source != uri {
			t.Fatal("unexpected source", id, source)
		}
		return "masters/test.mp4", nil
	}
	var saved veoGenerationJob
	veoUpdateJob = func(_ context.Context, j veoGenerationJob) error { saved = j; return nil }
	veoIssueDelivery = func(context.Context, veoGenerationJob) (string, error) { return "/test.mp4", nil }
	result, err := progressVeoGeneration(context.Background(), job)
	if err != nil || saved.Status != "completed" || saved.MasterObject != "masters/test.mp4" || saved.OperationName != "" {
		t.Fatalf("saved=%#v err=%v", saved, err)
	}
	response, err := veoResponse(context.Background(), result)
	if err != nil || response.DurationSeconds != 8 || response.MediaPath != "/test.mp4" || !strings.Contains(response.Message, "8-second") {
		t.Fatalf("response=%#v err=%v", response, err)
	}
}

func TestProgressVeoGenerationStartsSevenSecondExtension(t *testing.T) {
	config := setVeoTestConfig(t)
	originalFetch, originalClaim, originalStart, originalUpdate := veoFetchOperation, veoClaimExtension, veoStartOperation, veoUpdateJob
	t.Cleanup(func() {
		veoFetchOperation, veoClaimExtension, veoStartOperation, veoUpdateJob = originalFetch, originalClaim, originalStart, originalUpdate
	})
	inputURI := "gs://" + config.Bucket + "/work/veo-aaaaaaaaaaaaaaaaaaaaaaaa/initial/sample_0.mp4"
	veoFetchOperation = func(context.Context, veoConfig, string) (veoOperation, error) {
		var operation veoOperation
		operation.Done = true
		operation.Response.Videos = append(operation.Response.Videos, struct {
			GCSURI   string `json:"gcsUri"`
			MimeType string `json:"mimeType"`
		}{GCSURI: inputURI, MimeType: "video/mp4"})
		return operation, nil
	}
	veoClaimExtension = func(_ context.Context, job veoGenerationJob, videoURI string) (veoGenerationJob, bool, error) {
		job.Status = "starting_extension"
		job.OperationName = ""
		job.InitialGCSURI = videoURI
		return job, true, nil
	}
	startedWith := ""
	veoStartOperation = func(_ context.Context, _ veoConfig, _ string, _ string, videoURI string, phase string) (string, error) {
		startedWith = videoURI + ":" + phase
		return "extension-operation", nil
	}
	veoUpdateJob = func(context.Context, veoGenerationJob) error { return nil }
	job := veoGenerationJob{DurationSeconds: 15, ID: "veo-aaaaaaaaaaaaaaaaaaaaaaaa", Prompt: "master", Status: "processing", Phase: "initial", OperationName: "initial-operation", ModelID: config.ModelID}
	progressed, err := progressVeoGeneration(context.Background(), job)
	if err != nil {
		t.Fatal(err)
	}
	if progressed.Phase != "extension" || progressed.InitialGCSURI != inputURI || startedWith != inputURI+":extension" {
		t.Fatalf("unexpected progression: %#v started=%q", progressed, startedWith)
	}
}

func TestProgressVeoGenerationDoesNotStartDuplicateExtension(t *testing.T) {
	config := setVeoTestConfig(t)
	originalFetch, originalClaim, originalStart := veoFetchOperation, veoClaimExtension, veoStartOperation
	t.Cleanup(func() {
		veoFetchOperation, veoClaimExtension, veoStartOperation = originalFetch, originalClaim, originalStart
	})
	inputURI := "gs://" + config.Bucket + "/work/veo-aaaaaaaaaaaaaaaaaaaaaaaa/initial/sample_0.mp4"
	veoFetchOperation = func(context.Context, veoConfig, string) (veoOperation, error) {
		var operation veoOperation
		operation.Done = true
		operation.Response.Videos = append(operation.Response.Videos, struct {
			GCSURI   string `json:"gcsUri"`
			MimeType string `json:"mimeType"`
		}{GCSURI: inputURI, MimeType: "video/mp4"})
		return operation, nil
	}
	veoClaimExtension = func(_ context.Context, job veoGenerationJob, _ string) (veoGenerationJob, bool, error) {
		job.Status = "starting_extension"
		job.OperationName = ""
		return job, false, nil
	}
	starts := 0
	veoStartOperation = func(context.Context, veoConfig, string, string, string, string) (string, error) {
		starts++
		return "unexpected", nil
	}
	job := veoGenerationJob{ID: "veo-aaaaaaaaaaaaaaaaaaaaaaaa", Prompt: "master", Status: "processing", Phase: "initial", OperationName: "initial-operation", ModelID: config.ModelID}
	progressed, err := progressVeoGeneration(context.Background(), job)
	if err != nil || starts != 0 || progressed.Status != "starting_extension" {
		t.Fatalf("progressed=%#v starts=%d err=%v", progressed, starts, err)
	}
}

func TestVeoFilteredOpeningExplainsFailureWithoutProviderDetails(t *testing.T) {
	setVeoTestConfig(t)
	originalFetch, originalUpdate := veoFetchOperation, veoUpdateJob
	t.Cleanup(func() { veoFetchOperation, veoUpdateJob = originalFetch, originalUpdate })
	veoFetchOperation = func(context.Context, veoConfig, string) (veoOperation, error) {
		op := veoOperation{Done: true}
		op.Response.FilteredCount = 1
		op.Response.FilteredReasons = []string{"settings for people/face generation filtered one output. Private diagnostics"}
		return op, nil
	}
	var saved veoGenerationJob
	veoUpdateJob = func(_ context.Context, job veoGenerationJob) error {
		saved = job
		return nil
	}
	job, err := progressVeoGeneration(context.Background(), veoGenerationJob{
		Status: "processing", Phase: "initial", OperationName: "test-operation",
	})
	if err != nil || saved.Status != "failed" || saved.FailureCode != "vertex_output_filtered" {
		t.Fatalf("filtered job: %#v, err=%v", saved, err)
	}
	response, err := veoResponse(context.Background(), job)
	if err != nil || response.MediaPath != "" || !strings.Contains(response.Message, "people or face") || strings.Contains(response.Message, "Private") {
		t.Fatalf("unexpected filter response: %#v, err=%v", response, err)
	}
}

func TestProgressVeoGenerationReportsServiceIdentityProvisioningFailure(t *testing.T) {
	setVeoTestConfig(t)
	originalFetch, originalUpdate := veoFetchOperation, veoUpdateJob
	t.Cleanup(func() {
		veoFetchOperation, veoUpdateJob = originalFetch, originalUpdate
	})
	veoFetchOperation = func(context.Context, veoConfig, string) (veoOperation, error) {
		return veoOperation{
			Done: true,
			Error: &veoOperationError{
				Code:    9,
				Status:  "FAILED_PRECONDITION",
				Message: "Service agents are being provisioned. Service agents are needed to read the Cloud Storage file provided.",
			},
		}, nil
	}
	var saved veoGenerationJob
	veoUpdateJob = func(_ context.Context, job veoGenerationJob) error {
		saved = job
		return nil
	}
	job := veoGenerationJob{
		ID: "veo-aaaaaaaaaaaaaaaaaaaaaaaa", Status: "processing", Phase: "initial",
		OperationName: "initial-operation", ModelID: "veo-3.1-generate-001", Location: "us-central1",
	}
	progressed, err := progressVeoGeneration(context.Background(), job)
	if err != nil {
		t.Fatal(err)
	}
	if progressed.FailureCode != "vertex_service_agent_provisioning" ||
		progressed.ProviderCode != 9 || progressed.ProviderStatus != "FAILED_PRECONDITION" ||
		!strings.Contains(progressed.FailureDetail, "service identity") {
		t.Fatalf("unexpected classified failure: %#v", progressed)
	}
	if saved.FailureCode != progressed.FailureCode {
		t.Fatalf("classified failure was not persisted: %#v", saved)
	}
	response, err := veoResponse(context.Background(), progressed)
	if err != nil {
		t.Fatal(err)
	}
	if response.FailureCode != progressed.FailureCode || response.Location != "us-central1" ||
		!strings.Contains(response.Message, "IAM propagation") ||
		strings.Contains(response.Message, "Cloud Storage file provided") {
		t.Fatalf("unexpected safe admin response: %#v", response)
	}
}

func TestClassifyVeoOperationErrorDoesNotExposeUnknownProviderMessage(t *testing.T) {
	code, detail := classifyVeoOperationError(&veoOperationError{
		Code: 13, Status: "INTERNAL", Message: "internal detail that must not reach the browser",
	})
	if code != "vertex_operation_failed" || strings.Contains(detail, "internal detail") {
		t.Fatalf("unsafe classification: code=%q detail=%q", code, detail)
	}
}

func TestVeoDeliveryPathsAndRangesAreStrict(t *testing.T) {
	jobID := "veo-aaaaaaaaaaaaaaaaaaaaaaaa"
	token := strings.Repeat("A", 43)
	if gotJob, gotToken, ok := parseVeoMediaPath("/api/instagram-media/" + jobID + "/" + token + ".mp4"); !ok || gotJob != jobID || gotToken != token {
		t.Fatalf("valid delivery path rejected: %q %q %v", gotJob, gotToken, ok)
	}
	if _, _, ok := parseVeoMediaPath("/api/instagram-media/" + jobID + "/../secret.mp4"); ok {
		t.Fatal("path traversal accepted")
	}
	start, length, partial, err := parseByteRange("bytes=100-199", 1000)
	if err != nil || start != 100 || length != 100 || !partial {
		t.Fatalf("unexpected range: start=%d length=%d partial=%v err=%v", start, length, partial, err)
	}
	if _, _, _, err := parseByteRange("bytes=1000-", 1000); err == nil {
		t.Fatal("out-of-bounds range accepted")
	}
}

func TestVeoOutputMustStayInsideReservedWorkingPrefix(t *testing.T) {
	config := setVeoTestConfig(t)
	jobID := "veo-aaaaaaaaaaaaaaaaaaaaaaaa"
	if err := validateVeoOutputURI(config, jobID, "gs://"+config.Bucket+"/work/"+jobID+"/extension/sample_0.mp4"); err != nil {
		t.Fatal(err)
	}
	if err := validateVeoOutputURI(config, jobID, "gs://attacker-bucket/work/"+jobID+"/sample.mp4"); err == nil {
		t.Fatal("cross-bucket output accepted")
	}
}

func TestInstagramGenerationModelSelection(t *testing.T) {
	setVeoTestConfig(t)
	auth, reserve, start, update := veoAuthorize, veoReserveJob, veoStartOperation, veoUpdateJob
	t.Cleanup(func() { veoAuthorize, veoReserveJob, veoStartOperation, veoUpdateJob = auth, reserve, start, update })
	veoAuthorize = func(context.Context, *http.Request) error { return nil }
	veoUpdateJob = func(context.Context, veoGenerationJob) error { return nil }
	for _, model := range []string{"veo-3.1-generate-001", "veo-3.1-fast-generate-001", "veo-3.1-lite-generate-001", "veo-unknown"} {
		t.Run(model, func(t *testing.T) {
			var reserved, started string
			veoReserveJob = func(_ context.Context, _, _ string, _ int, c veoConfig) (veoGenerationJob, bool, error) {
				reserved = c.ModelID
				return veoGenerationJob{ID: "veo-aaaaaaaaaaaaaaaaaaaaaaaa", ModelID: c.ModelID, DurationSeconds: 8, Phase: "initial"}, true, nil
			}
			veoStartOperation = func(_ context.Context, c veoConfig, _, _, _, _ string) (string, error) {
				started = c.ModelID
				return "operation", nil
			}
			req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-generate", strings.NewReader(`{"requestId":"1234567890abcdef","modelId":"`+model+`","prompt":"car","confirmation":"GENERATE VIDEO"}`))
			res := httptest.NewRecorder()
			AdminInstagramGenerate(res, req)
			if model == "veo-unknown" {
				if res.Code != http.StatusBadRequest || reserved != "" || started != "" {
					t.Fatal("unknown model reached generation", res.Code, reserved, started)
				}
				return
			}
			if res.Code != http.StatusAccepted || reserved != model || started != model || !strings.Contains(res.Body.String(), model) {
				t.Fatal(res.Code, reserved, started, res.Body.String())
			}
		})
	}
}
