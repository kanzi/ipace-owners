package ipace

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
)

const (
	jlrFeature = "jlr-journeys"
	jlrAuth    = "https://auth.jlr-vcdp.com/realms/public/protocol/openid-connect/"
	jlrToken   = jlrAuth + "token"
	jlrData    = "https://data.jlr-vcdp.com/v1/vehicles/"
)

var jlrVehicle = loadOwnedVehicle
var jlrHTTP = &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
var errJLR = errors.New("JLR unavailable")

type jlrClient struct {
	ClientID   string
	Origin     string
	PrivateKey string
	key        *rsa.PrivateKey
}

func (c *jlrClient) configure(origin string) bool {
	if json.Unmarshal([]byte(os.Getenv("JLR_CONFIG")), c) != nil || c.ClientID == "" || c.Origin != origin || !strings.HasPrefix(origin, "https://") {
		return false
	}
	block, _ := pem.Decode([]byte(c.PrivateKey))
	if block == nil {
		return false
	}
	key, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	c.key, _ = key.(*rsa.PrivateKey)
	return err == nil && c.key != nil && c.key.N.BitLen() >= 2048
}

func jlrHash(value string) string {
	digest := sha256.Sum256([]byte(value))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}

func importJLR(w http.ResponseWriter, r *http.Request, uid string) {
	fail := func(status int) { writeJSON(w, status, map[string]string{"error": "Journey import unavailable"}) }
	if r.Method != http.MethodPost {
		fail(405)
		return
	}
	var c jlrClient
	pepper := os.Getenv("VIN_PEPPER")
	if pepper == "" || !c.configure(r.Header.Get("Origin")) {
		fail(503)
		return
	}
	var in struct{ VehicleID, VIN, State, Code string }
	r.Body = http.MaxBytesReader(w, r.Body, 8192)
	if decodeJSON(r, &in) != nil || !journeyVehicleID.MatchString(in.VehicleID) || !vinRE.MatchString(in.VIN) {
		fail(400)
		return
	}
	v, err := jlrVehicle(r.Context(), in.VehicleID, uid)
	if err != nil || v.Vehicle.VINHash != hmacValue(in.VIN, pepper) {
		fail(404)
		return
	}
	redirect := c.Origin + "/member/jlr-callback/"
	// Bind the PKCE verifier to this member and car without storing an OAuth session.
	bind := func(purpose, state string) string {
		return hmacValue(purpose+"\x00"+uid+"\x00"+in.VehicleID+"\x00"+in.VIN+"\x00"+state, pepper)
	}
	switch r.URL.Query().Get("jlr") {
	case "start":
		nonce := strconv.FormatInt(time.Now().Add(5*time.Minute).Unix(), 10) + "." + rand.Text()
		state := nonce + "." + bind("jlr-state", nonce)
		params := url.Values{"response_type": {"code"}, "client_id": {c.ClientID},
			"redirect_uri": {redirect}, "state": {state},
			"code_challenge_method": {"S256"}, "code_challenge": {jlrHash(bind("jlr-pkce", state))}}
		writeJSON(w, 200, map[string]string{"url": jlrAuth + "auth?" + params.Encode(), "state": state})
	case "preview":
		expiry, rest, _ := strings.Cut(in.State, ".")
		random, mac, _ := strings.Cut(rest, ".")
		until, err := strconv.ParseInt(expiry, 10, 64)
		expected := bind("jlr-state", expiry+"."+random)
		if err != nil || time.Now().Unix() >= until || !hmac.Equal([]byte(mac), []byte(expected)) || in.Code == "" {
			fail(400)
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
		defer cancel()
		trips, err := c.preview(ctx, in.VIN, in.Code, bind("jlr-pkce", in.State), redirect)
		if err != nil {
			fail(502)
			return
		}
		writeJSON(w, 200, map[string]any{"items": trips})
	default:
		fail(400)
	}
}

func (c jlrClient) sign(kind string, claims map[string]any) (string, error) {
	opts := new(jose.SignerOptions).WithType(jose.ContentType(kind))
	opts.EmbedJWK = kind == "dpop+jwt"
	signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.PS256, Key: c.key}, opts)
	if err != nil {
		return "", err
	}
	claims["iat"] = time.Now().Unix()
	claims["jti"] = rand.Text()
	return jwt.Signed(signer).Claims(claims).Serialize()
}

func (c jlrClient) send(req *http.Request, token string, out any) error {
	proof := map[string]any{"htm": req.Method, "htu": req.URL.Scheme + "://" + req.URL.Host + req.URL.Path}
	if token != "" {
		proof["ath"] = jlrHash(token)
		req.Header.Set("Authorization", "DPoP "+token)
	} else {
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	}
	signed, err := c.sign("dpop+jwt", proof)
	if err != nil {
		return err
	}
	req.Header.Set("DPoP", signed)
	res, err := jlrHTTP.Do(req)
	if err != nil {
		return errJLR
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return errJLR
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil || json.Unmarshal(body, out) != nil {
		return errJLR
	}
	return nil
}

// Allowlist only calculator inputs. JLR may also send IDs and precise coordinates.
type jlrMeasure struct {
	Value *float64 `json:"value"`
	Unit  string   `json:"unit"`
}
type jlrTrip struct {
	Start    time.Time  `json:"startTime"`
	End      time.Time  `json:"endTime"`
	Distance jlrMeasure `json:"distance"`
	Energy   jlrMeasure `json:"energyUsed"`
	Speed    jlrMeasure `json:"averageSpeed"`
}

func (c jlrClient) preview(ctx context.Context, vin, code, verifier, redirect string) ([]jlrTrip, error) {
	assertion, err := c.sign("JWT", map[string]any{"iss": c.ClientID, "sub": c.ClientID, "aud": jlrToken, "exp": time.Now().Add(time.Minute).Unix()})
	if err != nil {
		return nil, err
	}
	form := url.Values{"grant_type": {"authorization_code"}, "client_id": {c.ClientID},
		"client_assertion_type": {"urn:ietf:params:oauth:client-assertion-type:jwt-bearer"},
		"client_assertion":      {assertion}, "code": {code}, "code_verifier": {verifier},
		"redirect_uri": {redirect}}
	req, err := http.NewRequestWithContext(ctx, "POST", jlrToken, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	var token struct {
		Access string `json:"access_token"`
		Type   string `json:"token_type"`
	}
	if c.send(req, "", &token) != nil || token.Access == "" || !strings.EqualFold(token.Type, "DPoP") {
		return nil, errJLR
	}
	now := time.Now().UTC().Truncate(time.Second)
	from := now.AddDate(0, 0, -30)
	query := url.Values{"size": {"100"}, "from": {from.Format(time.RFC3339)}, "to": {now.Format(time.RFC3339)}}
	trips := []jlrTrip{}
	for i := 0; i < 10; i++ {
		query.Set("page", strconv.Itoa(i))
		req, err = http.NewRequestWithContext(ctx, "GET", jlrData+vin+"/journeys?"+query.Encode(), nil)
		if err != nil {
			return nil, err
		}
		var page struct {
			Items []jlrTrip
			Page  *struct{ TotalPages, CurrentPage int }
		}
		if c.send(req, token.Access, &page) != nil || page.Page == nil || page.Page.CurrentPage != i || len(page.Items) > 100 || page.Items == nil {
			return nil, errJLR
		}
		for _, trip := range page.Items {
			if trip.Start.Before(from) || trip.Start.After(now) || !trip.End.After(trip.Start) || trip.End.After(now) || trip.Distance.Unit != "km" || trip.Distance.Value == nil || *trip.Distance.Value <= 0 {
				continue
			}
			if trip.Energy.Unit != "kWh" {
				trip.Energy = jlrMeasure{}
			}
			if trip.Speed.Unit != "km/h" {
				trip.Speed = jlrMeasure{}
			}
			trips = append(trips, trip)
		}
		if i+1 >= page.Page.TotalPages {
			return trips, nil
		}
	}
	return nil, errJLR
}
