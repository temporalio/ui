package route

import (
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"
	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"github.com/stretchr/testify/require"

	"github.com/temporalio/ui-server/v2/server/config"
	"github.com/temporalio/ui-server/v2/server/csrf"
)

func TestProxyIdentity(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	require.NoError(t, err)
	mux := http.NewServeMux()
	issuer := httptest.NewTLSServer(mux)
	t.Cleanup(issuer.Close)
	mux.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{"issuer": issuer.URL, "jwks_uri": issuer.URL + "/keys"})
	})
	mux.HandleFunc("/keys", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: &key.PublicKey}}})
	})
	sign := func(key *rsa.PrivateKey, overrides map[string]any) string {
		t.Helper()
		claims := map[string]any{
			"sub":            "user-1",
			"iss":            issuer.URL,
			"aud":            "ui",
			"exp":            time.Now().Add(time.Minute).Unix(),
			"name":           "Example User",
			"email":          "verified-user",
			"email_verified": true,
			"private_claim":  "do-not-return",
		}
		for k, v := range overrides {
			claims[k] = v
		}
		signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: key}, nil)
		require.NoError(t, err)
		token, err := jwt.Signed(signer).Claims(claims).Serialize()
		require.NoError(t, err)
		return "Bearer " + token
	}
	backend, address := startHistoryBackend(t)
	provider := newRouteTestConfigProvider(t, &config.Config{
		TemporalGRPCAddress: address,
		Auth: config.Auth{
			Enabled: true,
			Providers: []config.AuthProvider{
				{Type: "oidc-proxy", ProviderURL: issuer.URL, ClientID: "ui"},
			},
		},
	})
	e := echo.New()
	e.Use(middleware.CSRFWithConfig(csrf.MiddlewareConfig(provider, true)))
	require.NoError(t, setAPIRoutes(oidc.ClientContext(t.Context(), issuer.Client()), e, provider, nil))
	SetAuthRoutes(e, provider)
	for _, route := range e.Routes() {
		require.False(t, strings.HasPrefix(route.Path, "/auth/"))
	}

	get := func(path, bearer, extra string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		if bearer != "" {
			req.Header.Set(echo.HeaderAuthorization, bearer)
		}
		if extra != "" {
			req.Header.Add(extra, bearer)
		}
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		return rec
	}
	const settings = "/api/v1/settings"
	valid := sign(key, nil)
	other, err := rsa.GenerateKey(rand.Reader, 2048)
	require.NoError(t, err)
	for name, bearer := range map[string]string{
		"missing":         "",
		"wrong scheme":    "Basic invalid",
		"unknown signer":  sign(other, nil),
		"wrong issuer":    sign(key, map[string]any{"iss": "https://other.invalid"}),
		"wrong audience":  sign(key, map[string]any{"aud": "other"}),
		"expired":         sign(key, map[string]any{"exp": time.Now().Add(-time.Minute).Unix()}),
		"missing subject": sign(key, map[string]any{"sub": ""}),
	} {
		t.Run(name, func(t *testing.T) {
			for _, path := range []string{settings, rawHistoryPath, "/api/v1/namespaces", "/api/v1/ui-extensions", "/api/v1/releases"} {
				rec := get(path, bearer, "")
				require.Equal(t, http.StatusUnauthorized, rec.Code, path)
				require.Equal(t, `Bearer realm="temporal-external"`, rec.Header().Get("WWW-Authenticate"))
			}
		})
	}
	for _, header := range []string{"Authorization", "Authorization-Extras", "Grpc-Metadata-Authorization", "Grpc-Metadata-Authorization-Extras"} {
		t.Run("rejects extra "+header, func(t *testing.T) {
			require.Equal(t, http.StatusUnauthorized, get(rawHistoryPath, valid, header).Code)
		})
	}
	t.Run("proxy session enforces CSRF", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/namespaces", nil)
		req.Header.Set(echo.HeaderAuthorization, valid)
		req.Header.Set(echo.HeaderSecFetchSite, "cross-site")
		req.Header.Set(echo.HeaderOrigin, "https://other.invalid")
		rec := httptest.NewRecorder()
		e.ServeHTTP(rec, req)
		require.Equal(t, http.StatusForbidden, rec.Code)
	})
	require.Zero(t, backend.callCount())
	for name, test := range map[string]struct{ bearer, display string }{
		"verified email":   {valid, "verified-user"},
		"name fallback":    {sign(key, map[string]any{"email_verified": false}), "Example User"},
		"subject fallback": {sign(key, map[string]any{"email_verified": false, "name": ""}), "user-1"},
	} {
		t.Run(name, func(t *testing.T) {
			rec := get(settings, test.bearer, "")
			require.Equal(t, http.StatusOK, rec.Code)
			require.Equal(t, "private, no-store", rec.Header().Get("Cache-Control"))
			var response struct{ Auth map[string]any }
			require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &response))
			require.Equal(t, "external", response.Auth["SessionManagement"])
			require.Equal(t, map[string]any{"DisplayName": test.display}, response.Auth["User"])
			require.False(t, strings.Contains(rec.Body.String(), strings.TrimPrefix(test.bearer, "Bearer ")))
			require.NotContains(t, rec.Body.String(), "do-not-return")
			for _, cookie := range rec.Result().Cookies() {
				require.Equal(t, "_csrf", cookie.Name)
			}
		})
	}
	require.Equal(t, http.StatusOK, get(rawHistoryPath, valid, "").Code)
	require.Equal(t, 1, backend.callCount())
	values := backend.calls[0].Get("authorization")
	require.Len(t, values, 1)
	require.True(t, values[0] == valid)
}
