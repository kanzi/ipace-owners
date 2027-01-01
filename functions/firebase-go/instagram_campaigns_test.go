package ipace

import (
	"context"
	"crypto/sha256"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestInstagramPreviewSavesNamedDraft(t *testing.T) {
	originalAuth, originalSave := instagramCampaignAuthorize, instagramCampaignSaveDraft
	t.Cleanup(func() {
		instagramCampaignAuthorize = originalAuth
		instagramCampaignSaveDraft = originalSave
	})
	instagramCampaignAuthorize = func(context.Context, *http.Request) error { return nil }
	instagramCampaignSaveDraft = func(_ context.Context, input instagramDraftRequest, preview instagramPreview) (instagramCampaignRecord, error) {
		if input.Name != "Launch follow-up" {
			t.Fatalf("name=%q", input.Name)
		}
		return instagramCampaignRecord{
			CampaignID: "instagram-aaaaaaaaaa", Name: preview.Name,
			MediaPath: preview.MediaPath, Caption: preview.Caption, Status: "draft",
		}, nil
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-preview", strings.NewReader(`{"name":"Launch follow-up","mediaPath":"/reel.mp4","caption":"Hello","mediaReviewed":true}`))
	res := httptest.NewRecorder()
	AdminInstagramPreview(res, req)
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), `"campaignId":"instagram-aaaaaaaaaa"`) {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestInstagramPreviewRequiresAdmin(t *testing.T) {
	original := instagramCampaignAuthorize
	t.Cleanup(func() { instagramCampaignAuthorize = original })
	instagramCampaignAuthorize = func(context.Context, *http.Request) error { return context.Canceled }
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-preview", strings.NewReader(`{"mediaPath":"/reel.mp4","caption":"Hello","mediaReviewed":true}`))
	res := httptest.NewRecorder()
	AdminInstagramPreview(res, req)
	if res.Code != http.StatusForbidden {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestInstagramPreviewPreservesInvalidTokenStatus(t *testing.T) {
	original := instagramCampaignAuthorize
	t.Cleanup(func() { instagramCampaignAuthorize = original })
	instagramCampaignAuthorize = func(context.Context, *http.Request) error {
		return authorizationFailure(http.StatusUnauthorized, "Sign in required", context.Canceled)
	}
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-preview", strings.NewReader(`{}`))
	res := httptest.NewRecorder()
	AdminInstagramPreview(res, req)
	if res.Code != http.StatusUnauthorized {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestInstagramPreviewRejectsUnreviewedOrExternalMedia(t *testing.T) {
	if _, err := previewInstagramCampaign(instagramDraftRequest{MediaPath: "/reel.mp4", Caption: "Hello"}); err == nil {
		t.Fatal("expected unreviewed media to be rejected")
	}
	if _, err := previewInstagramCampaign(instagramDraftRequest{MediaPath: "https://attacker.example/reel.mp4", Caption: "Hello", MediaReviewed: true}); err == nil {
		t.Fatal("expected external media URL to be rejected")
	}
}

func TestInstagramPreviewIsDeterministicAndDoesNotExposeToken(t *testing.T) {
	t.Setenv("INSTAGRAM_MEDIA_BASE_URL", "https://ipace-owners.org")
	t.Setenv("INSTAGRAM_GRAPH_API_VERSION", "v99.0")
	t.Setenv("INSTAGRAM_USER_ID", "123")
	t.Setenv("INSTAGRAM_ACCESS_TOKEN", "never-return-this")
	input := instagramDraftRequest{MediaPath: "/reel.mp4", Caption: " Hello owners ", MediaReviewed: true}
	first, err := previewInstagramCampaign(input)
	if err != nil {
		t.Fatal(err)
	}
	second, err := previewInstagramCampaign(input)
	if err != nil {
		t.Fatal(err)
	}
	if first.CampaignID != second.CampaignID || first.Confirmation != second.Confirmation {
		t.Fatalf("previews differ: %#v %#v", first, second)
	}
	if !first.Configured || first.MediaURL != "https://ipace-owners.org/reel.mp4" || strings.Contains(first.Confirmation, "never-return-this") {
		t.Fatalf("unexpected preview: %#v", first)
	}
}

func TestInstagramPublishRequiresExactPreviewConfirmation(t *testing.T) {
	originalAuth, originalPublish, originalReserve, originalComplete := instagramCampaignAuthorize, instagramCampaignPublish, instagramCampaignReserve, instagramCampaignComplete
	t.Cleanup(func() {
		instagramCampaignAuthorize = originalAuth
		instagramCampaignPublish = originalPublish
		instagramCampaignReserve = originalReserve
		instagramCampaignComplete = originalComplete
	})
	instagramCampaignAuthorize = func(context.Context, *http.Request) error { return nil }
	called := false
	instagramCampaignPublish = func(context.Context, instagramPreview) (string, error) { called = true; return "published", nil }
	instagramCampaignReserve = func(context.Context, instagramPreview) (string, error) { return "", nil }
	instagramCampaignComplete = func(context.Context, string, string, error) error { return nil }
	t.Setenv("INSTAGRAM_MEDIA_BASE_URL", "https://ipace-owners.org")
	t.Setenv("INSTAGRAM_GRAPH_API_VERSION", "v99.0")
	t.Setenv("INSTAGRAM_USER_ID", "123")
	t.Setenv("INSTAGRAM_ACCESS_TOKEN", "token")
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-publish", strings.NewReader(`{"campaignId":"wrong","mediaPath":"/reel.mp4","caption":"Hello","mediaReviewed":true,"confirmation":"wrong"}`))
	res := httptest.NewRecorder()
	AdminInstagramPublish(res, req)
	if res.Code != http.StatusConflict || called {
		t.Fatalf("status=%d called=%v body=%s", res.Code, called, res.Body.String())
	}
}

func TestInstagramPublishCallsProviderAfterExactConfirmation(t *testing.T) {
	originalAuth, originalPublish, originalReserve, originalComplete := instagramCampaignAuthorize, instagramCampaignPublish, instagramCampaignReserve, instagramCampaignComplete
	originalLoad := instagramCampaignLoad
	t.Cleanup(func() {
		instagramCampaignAuthorize = originalAuth
		instagramCampaignPublish = originalPublish
		instagramCampaignReserve = originalReserve
		instagramCampaignComplete = originalComplete
		instagramCampaignLoad = originalLoad
	})
	instagramCampaignAuthorize = func(context.Context, *http.Request) error { return nil }
	instagramCampaignPublish = func(_ context.Context, preview instagramPreview) (string, error) {
		if preview.MediaURL != "https://ipace-owners.org/reel.mp4" {
			t.Fatalf("media=%q", preview.MediaURL)
		}
		return "17890000000000000", nil
	}
	instagramCampaignReserve = func(context.Context, instagramPreview) (string, error) { return "", nil }
	instagramCampaignComplete = func(context.Context, string, string, error) error { return nil }
	t.Setenv("INSTAGRAM_MEDIA_BASE_URL", "https://ipace-owners.org")
	t.Setenv("INSTAGRAM_GRAPH_API_VERSION", "v99.0")
	t.Setenv("INSTAGRAM_USER_ID", "123")
	t.Setenv("INSTAGRAM_ACCESS_TOKEN", "token")
	preview, err := previewInstagramCampaign(instagramDraftRequest{MediaPath: "/reel.mp4", Caption: "Hello", MediaReviewed: true})
	if err != nil {
		t.Fatal(err)
	}
	instagramCampaignLoad = func(context.Context, string) (instagramCampaignRecord, error) {
		return instagramCampaignRecord{
			CampaignID: preview.CampaignID, Name: preview.Name,
			MediaPath: preview.MediaPath, Caption: preview.Caption, Status: "draft",
		}, nil
	}
	body := `{"campaignId":"` + preview.CampaignID + `","mediaPath":"/reel.mp4","caption":"Hello","mediaReviewed":true,"confirmation":"` + preview.Confirmation + `"}`
	req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-publish", strings.NewReader(body))
	res := httptest.NewRecorder()
	AdminInstagramPublish(res, req)
	if res.Code != http.StatusOK || !strings.Contains(res.Body.String(), "17890000000000000") {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}

func TestFetchInstagramInsightsParsesSupportedMetrics(t *testing.T) {
	originalClient := instagramHTTPClient
	t.Cleanup(func() { instagramHTTPClient = originalClient })
	t.Setenv("INSTAGRAM_MEDIA_BASE_URL", "https://ipace-owners.org")
	t.Setenv("INSTAGRAM_GRAPH_API_VERSION", "v99.0")
	t.Setenv("INSTAGRAM_USER_ID", "123")
	t.Setenv("INSTAGRAM_ACCESS_TOKEN", "token")
	instagramHTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("Authorization") != "Bearer token" || req.URL.Query().Get("metric") == "" {
			t.Fatalf("request=%s auth=%q", req.URL, req.Header.Get("Authorization"))
		}
		return &http.Response{
			StatusCode: http.StatusOK,
			Header:     make(http.Header),
			Body: io.NopCloser(strings.NewReader(`{"data":[
				{"name":"views","values":[{"value":1200}]},
				{"name":"reach","values":[{"value":900}]},
				{"name":"total_interactions","total_value":{"value":73}}
			]}`)),
		}, nil
	})}
	result, err := fetchInstagramInsights(context.Background(), "17890000000000000")
	if err != nil || !result.Available || result.Views != 1200 || result.Reach != 900 || result.TotalInteractions != 73 {
		t.Fatalf("result=%#v err=%v", result, err)
	}
}

func TestInstagramSaveIncompleteDraft(t *testing.T) {
	auth, save := instagramCampaignAuthorize, instagramCampaignSaveDraft
	t.Cleanup(func() { instagramCampaignAuthorize, instagramCampaignSaveDraft = auth, save })
	instagramCampaignAuthorize = func(context.Context, *http.Request) error { return nil }
	calls := 0
	instagramCampaignSaveDraft = func(_ context.Context, in instagramDraftRequest, p instagramPreview) (instagramCampaignRecord, error) {
		calls++
		if !in.SaveOnly || in.MediaReviewed || in.Prompt != "Winter drive" || in.DurationSeconds != 8 || in.ModelID != "veo-3.1-fast-generate-001" || p.Name != "Winter drive" || p.Confirmation != "" || !instagramCampaignIDRegexp.MatchString(p.CampaignID) {
			t.Fatalf("invalid draft %#v %#v", in, p)
		}
		return instagramCampaignRecord{CampaignID: p.CampaignID, Name: p.Name, Status: "draft", Prompt: in.Prompt}, nil
	}
	for _, tc := range []struct {
		body string
		want int
	}{
		{`{"saveOnly":true,"prompt":"Winter drive","modelId":"veo-3.1-fast-generate-001","durationSeconds":8}`, 200},
		{`{"saveOnly":true}`, 400},
		{`{"saveOnly":true,"name":"Draft","mediaPath":"https://example.org/reel.mp4"}`, 400},
		{`{"saveOnly":true,"name":"Draft","durationSeconds":6}`, 400},
		{`{"saveOnly":true,"name":"Draft","modelId":"unknown"}`, 400},
		{`{"saveOnly":true,"prompt":"` + strings.Repeat("a", 12001) + `"}`, 400},
		{`{"prompt":"Winter drive"}`, 400},
	} {
		req := httptest.NewRequest("POST", "/api/admin/instagram-preview", strings.NewReader(tc.body))
		res := httptest.NewRecorder()
		AdminInstagramPreview(res, req)
		if res.Code != tc.want || strings.Contains(res.Body.String(), "confirmation") {
			t.Fatalf("%d %s", res.Code, res.Body.String())
		}
	}
	if calls != 1 {
		t.Fatal("unexpected saves", calls)
	}
}

func TestInstagramSavedDraftRequiresNewPreview(t *testing.T) {
	auth, load, reserve := instagramCampaignAuthorize, instagramCampaignLoad, instagramCampaignReserve
	t.Cleanup(func() {
		instagramCampaignAuthorize, instagramCampaignLoad, instagramCampaignReserve = auth, load, reserve
	})
	instagramCampaignAuthorize = func(context.Context, *http.Request) error { return nil }
	instagramCampaignLoad = func(context.Context, string) (instagramCampaignRecord, error) {
		return instagramCampaignRecord{Status: "draft", Name: "Winter", Caption: "Hello", MediaPath: "/reel.mp4", NeedsPreview: true}, nil
	}
	instagramCampaignReserve = func(context.Context, instagramPreview) (string, error) {
		t.Fatal("unreviewed draft reserved")
		return "", nil
	}
	p, err := previewInstagramCampaign(instagramDraftRequest{Name: "Winter", Caption: "Hello", MediaPath: "/reel.mp4", MediaReviewed: true})
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("POST", "/api/admin/instagram-publish", strings.NewReader(`{"campaignId":"instagram-aaaaaaaaaa","name":"Winter","caption":"Hello","mediaPath":"/reel.mp4","mediaReviewed":true,"confirmation":"`+p.Confirmation+`"}`))
	res := httptest.NewRecorder()
	AdminInstagramPublish(res, req)
	if res.Code != 409 || !strings.Contains(res.Body.String(), "preview again") {
		t.Fatal(res.Code, res.Body.String())
	}
}

func TestInstagramDraftRenewCannotAdvanceGeneration(t *testing.T) {
	auth, load, fetch := veoAuthorize, veoLoadJob, veoFetchOperation
	t.Cleanup(func() { veoAuthorize, veoLoadJob, veoFetchOperation = auth, load, fetch })
	veoAuthorize = func(context.Context, *http.Request) error { return nil }
	veoLoadJob = func(context.Context, string) (veoGenerationJob, error) {
		return veoGenerationJob{Status: "processing", OperationName: "processing"}, nil
	}
	veoFetchOperation = func(context.Context, veoConfig, string) (veoOperation, error) {
		t.Fatal("unexpected Veo call")
		return veoOperation{}, nil
	}
	req := httptest.NewRequest("POST", "/api/admin/instagram-generation-status", strings.NewReader(`{"jobId":"veo-aaaaaaaaaaaaaaaaaaaaaaaa","restoreOnly":true}`))
	res := httptest.NewRecorder()
	AdminInstagramGenerationStatus(res, req)
	if res.Code != 409 {
		t.Fatal(res.Code, res.Body.String())
	}
}

func TestNewYearTemplateRefreshPreservesEdits(t *testing.T) {
	const previous = "old prompt"
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte(previous)))
	for _, test := range []struct{ saved, want string }{
		{previous, "current"}, {previous + "!", previous + "!"}, {"   ", "current"},
	} {
		if got := newYearDraftText(test.saved, "current", "", "", digest); got != test.want {
			t.Errorf("got %q, want %q", got, test.want)
		}
	}
	saved := instagramCampaignRecord{CampaignID: "instagram-new-year-2027", Name: "New Year 2027 — Stronger Together", Status: "draft", Prompt: "Custom scene"}
	got := withNewYearDraft([]instagramCampaignRecord{saved})[0]
	if got.Name != "New Year 2027 — Together Stronger" || got.Prompt != saved.Prompt {
		t.Fatal("expected current default name with the edited prompt intact")
	}
}

func TestPreparedNewYearInstagramDraft(t *testing.T) {
	records := withNewYearDraft(nil)
	if len(records) != 1 {
		t.Fatalf("want one prepared campaign, got %d", len(records))
	}
	draft := records[0]
	if draft.Status != "draft" || !draft.NeedsPreview || draft.MediaID != "" || !instagramCampaignIDRegexp.MatchString(draft.CampaignID) || draft.DurationSeconds != 15 || draft.MediaPath != "/i-pace-new-year-2027-laurels.mp4" {
		t.Fatal("expected a reviewable, unpublished New Year Reel")
	}
	for _, detail := range []string{"founding member", "UK I-PACE Forum", "On 17 July 2026, five members launched the campaign and the owner advocacy platform.", "Over 3,500", "100+ members", "safe and joyful 2027", "Together Stronger.", "https://ipace-owners.org/join/"} {
		if !strings.Contains(draft.Caption, detail) {
			t.Errorf("missing %q", detail)
		}
	}
	for _, detail := range []string{"facing straight at the camera", "HAPPY", "We’ve come a long way", "fixed circular wreath of gold racing laurels", "100% opacity", "QR code for https://ipace-owners.org/join/", "Only the words inside the wreath change", "entire URL inside the wreath", "Together Stronger.", "ipace-owners.org/join/"} {
		if !strings.Contains(draft.Prompt, detail) {
			t.Errorf("missing generation direction %q", detail)
		}
	}
	input := instagramDraftRequest{Prompt: draft.Prompt, CampaignID: draft.CampaignID, Name: draft.Name, MediaPath: draft.MediaPath, Caption: draft.Caption, DurationSeconds: draft.DurationSeconds}
	if _, err := previewInstagramCampaign(input); err == nil {
		t.Fatal("unreviewed Reel accepted")
	}
	input.SaveOnly = true
	if preview, err := previewInstagramCampaign(input); err != nil || preview.Confirmation != "" {
		t.Fatalf("save-only draft should not authorise publishing: %v", err)
	}
	for _, tc := range []struct{ prompt, caption, wantPrompt, wantCaption string }{
		{" ", "Edited caption", draft.Prompt, "Edited caption"},
		{"Edited prompt", "", "Edited prompt", draft.Caption},
		{"", "", draft.Prompt, draft.Caption},
	} {
		saved := instagramCampaignRecord{CampaignID: draft.CampaignID, Status: "draft", Prompt: tc.prompt, Caption: tc.caption}
		want := saved
		want.Prompt, want.Caption = tc.wantPrompt, tc.wantCaption
		if got := withNewYearDraft([]instagramCampaignRecord{saved}); len(got) != 1 || got[0] != want {
			t.Errorf("missing text should be restored without replacing edits for %+v", tc)
		}
	}
	for _, state := range []string{"draft", "publishing", "failed", "published"} {
		saved := instagramCampaignRecord{CampaignID: draft.CampaignID, Status: state}
		if state == "draft" {
			saved.Prompt, saved.Caption = "Edited prompt", "Edited caption"
		}
		merged := withNewYearDraft([]instagramCampaignRecord{{CampaignID: "instagram-other-record"}, saved})
		if len(merged) != 2 || merged[1] != saved {
			t.Errorf("saved %s campaign was duplicated or changed", state)
		}
	}
}

func TestInstagramHistoryIncludesPreparedDraftOnlyForAdmins(t *testing.T) {
	auth, load := campaignAuthorize, instagramCampaignHistoryLoad
	t.Cleanup(func() {
		campaignAuthorize, instagramCampaignHistoryLoad = auth, load
	})
	allowed := false
	campaignAuthorize = func(context.Context, *http.Request) error {
		if !allowed {
			return context.Canceled
		}
		return nil
	}
	instagramCampaignHistoryLoad = func(context.Context) (instagramCampaignHistory, error) {
		if !allowed {
			t.Fatal("loaded Instagram history without authorisation")
		}
		return instagramCampaignHistory{}, nil
	}
	for _, permitted := range []bool{false, true} {
		allowed = permitted
		req := httptest.NewRequest(http.MethodPost, "/api/admin/instagram-campaign-history", nil)
		res := httptest.NewRecorder()
		AdminInstagramCampaignHistory(res, req)
		if (res.Code == http.StatusOK) != allowed || strings.Contains(res.Body.String(), "instagram-new-year-2027") != allowed || strings.Contains(res.Body.String(), "circular wreath of gold racing laurels") != allowed {
			t.Fatalf("admin=%v status=%d body=%s", allowed, res.Code, res.Body.String())
		}
	}
}
