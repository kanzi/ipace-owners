package ipace

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
)

func TestJLRImport(t *testing.T) {
	oldUser, oldVehicle, oldHTTP := journeyUser, jlrVehicle, jlrHTTP
	t.Cleanup(func() { journeyUser, jlrVehicle, jlrHTTP = oldUser, oldVehicle, oldHTTP })
	const origin = "https://example.test"
	const vin = "XXXXXXXXXXXXXXXXX"
	t.Setenv("ALLOWED_ORIGINS", origin)
	t.Setenv("VIN_PEPPER", "example")
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	der, err := x509.MarshalPKCS8PrivateKey(key)
	if err != nil {
		t.Fatal(err)
	}
	conf, _ := json.Marshal(jlrClient{Origin: origin, ClientID: "example", PrivateKey: string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der}))})
	t.Setenv("JLR_CONFIG", string(conf))
	signed := false
	journeyUser = func(context.Context, *http.Request) (*firebaseUser, error) {
		if !signed {
			return nil, errJLR
		}
		return &firebaseUser{UID: "member"}, nil
	}
	jlrVehicle = func(_ context.Context, id, uid string) (vehicleRecord, error) {
		if uid != "member" || id != "car" {
			return vehicleRecord{}, errJourneyVehicle
		}
		return vehicleRecord{Vehicle: vehicleDetails{VINHash: hmacValue(vin, "example")}}, nil
	}
	var challenge string
	calls := 0
	checkJWT := func(raw string) map[string]any {
		t.Helper()
		token, err := jwt.ParseSigned(raw, []jose.SignatureAlgorithm{jose.PS256})
		if err != nil {
			t.Fatal(err)
		}
		var claims map[string]any
		if err := token.Claims(&key.PublicKey, &claims); err != nil || claims["jti"] == nil {
			t.Fatal("invalid signature or claims")
		}
		return claims
	}
	jlrHTTP = &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		proof := checkJWT(r.Header.Get("DPoP"))
		if proof["htm"] != r.Method || proof["htu"] != strings.Split(r.URL.String(), "?")[0] {
			t.Fatal("proof target")
		}
		var body string
		if r.URL.String() == jlrToken {
			if err := r.ParseForm(); err != nil {
				t.Fatal(err)
			}
			assertion := checkJWT(r.Form.Get("client_assertion"))
			if assertion["aud"] != jlrToken || assertion["iss"] != "example" || jlrHash(r.Form.Get("code_verifier")) != challenge {
				t.Fatal("client assertion or PKCE mismatch")
			}
			if r.Form.Get("code") != "sample" {
				return &http.Response{StatusCode: 403, Body: io.NopCloser(strings.NewReader("sensitive"))}, nil
			}
			body = `{"access_token":"sensitive","token_type":"DPoP","refresh_token":"private"}`
		} else {
			q := r.URL.Query()
			if r.Header.Get("Authorization") != "DPoP sensitive" || proof["ath"] != jlrHash("sensitive") || r.URL.Path != "/v1/vehicles/"+vin+"/journeys" || q.Get("from") == "" || q.Get("to") == "" || q.Get("size") != "100" {
				t.Fatal("invalid vehicle request")
			}
			start := time.Now().UTC().Add(-time.Duration(calls) * time.Hour)
			body = fmt.Sprintf(`{"items":[{"startTime":%q,"endTime":%q,"distance":{"unit":"km","value":12},"energyUsed":{"unit":"kWh","value":3},"journeyId":"private","startLocation":{"latitude":123}}],"page":{"currentPage":%s,"totalPages":2}}`, start.Format(time.RFC3339), start.Add(time.Minute).Format(time.RFC3339), q.Get("page"))
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body))}, nil
	})}
	post := func(action, body string, want int) string {
		t.Helper()
		r := httptest.NewRequest("POST", "/api/member/journeys?jlr="+action, strings.NewReader(body))
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		MemberJourneys(w, r)
		result := w.Body.String()
		if w.Code != want || !strings.Contains(w.Header().Get("Cache-Control"), "no-store") {
			t.Fatalf("status %d expected %d", w.Code, want)
		}
		for _, value := range []string{vin, "latitude", "private", "sensitive", "journeyId"} {
			if strings.Contains(result, value) {
				t.Fatal("unexpected data returned")
			}
		}
		return result
	}
	valid := `{"vehicleId":"car","vin":"` + vin + `"}`
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"incontrol-journeys":"all"}`)
	post("start", valid, 401)
	signed = true
	post("start", valid, 404)
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"jlr-journeys":"all"}`)
	post("start", valid, 404)
	t.Setenv("MEMBER_FEATURE_ACCESS", `{"incontrol-journeys":"all","jlr-journeys":"all"}`)
	post("start", "{}", 400)
	post("start", strings.Replace(valid, "car", "other", 1), 404)
	post("start", strings.Replace(valid, "X", "Y", 1), 404)
	post("preview", valid, 400)
	var auth struct{ URL, State string }
	if err := json.Unmarshal([]byte(post("start", valid, 200)), &auth); err != nil {
		t.Fatal(err)
	}
	u, err := url.Parse(auth.URL)
	if err != nil || u.Query().Get("state") != auth.State || auth.State == "" || u.Query().Get("redirect_uri") != origin+"/member/jlr-callback/" || calls != 0 {
		t.Fatal("bad start")
	}
	challenge = u.Query().Get("code_challenge")
	input := strings.TrimSuffix(valid, "}") + `,"state":"` + auth.State + `","code":"sample"}`
	post("preview", strings.Replace(input, auth.State, auth.State+"x", 1), 400)
	if result := post("preview", input, 200); calls != 3 || strings.Count(result, "energyUsed") != 2 {
		t.Fatal("expected two pages")
	}
	post("preview", strings.Replace(input, "sample", "denied", 1), 502)
}
