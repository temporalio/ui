package route

import (
	"encoding/base64"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/assert"
	"golang.org/x/oauth2"
)

func TestCookieSecureForCallbackURL(t *testing.T) {
	tests := map[string]struct {
		callbackURL string
		want        bool
		wantErr     bool
	}{
		"https": {
			callbackURL: "https://temporal.example.com/auth/sso/callback",
			want:        true,
		},
		"https with port": {
			callbackURL: "https://temporal.example.com:8080/auth/sso/callback",
			want:        true,
		},
		"http": {
			callbackURL: "http://localhost:8080/auth/sso/callback",
			want:        false,
		},
		"uppercase scheme is normalized": {
			callbackURL: "HTTPS://temporal.example.com/auth/sso/callback",
			want:        true,
		},
		"missing scheme": {
			callbackURL: "temporal.example.com/auth/sso/callback",
			wantErr:     true,
		},
		"empty": {
			callbackURL: "",
			wantErr:     true,
		},
		"unsupported scheme": {
			callbackURL: "ftp://temporal.example.com/auth/sso/callback",
			wantErr:     true,
		},
		"unparseable": {
			callbackURL: "https://temporal.example.com/auth/sso/callback\x7f",
			wantErr:     true,
		},
	}

	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			a := assert.New(t)

			got, err := cookieSecureForCallbackURL(tt.callbackURL)

			if tt.wantErr {
				a.Error(err)
				a.False(got, "must not report Secure when the callback URL is rejected")
				return
			}

			a.NoError(err)
			a.Equal(tt.want, got)
		})
	}
}

func TestAuthenticateKeepsNonceShort(t *testing.T) {
	cfg := &oauth2.Config{
		ClientID:    "client",
		RedirectURL: "https://ui.example.com/auth/sso/callback",
		Endpoint:    oauth2.Endpoint{AuthURL: "https://idp.example.com/authorize"},
	}
	returnURL := "/namespaces/default/workflows?query=" + strings.Repeat("a", 80)

	e := echo.New()
	req := httptest.NewRequest(http.MethodGet, "/auth/sso?returnUrl="+url.QueryEscape(returnURL), nil)
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)

	assert.NoError(t, authenticate(cfg, nil, nil, true)(c))

	loc, err := url.Parse(rec.Header().Get("Location"))
	assert.NoError(t, err)
	nonce := loc.Query().Get("nonce")
	assert.NotEmpty(t, nonce)
	// FAPI 2.0 identity providers reject nonces longer than 64 characters.
	assert.LessOrEqual(t, len(nonce), 64)

	cookies := map[string]string{}
	for _, ck := range rec.Result().Cookies() {
		cookies[ck.Name] = ck.Value
	}
	assert.Equal(t, nonce, cookies["nonce"])

	callback := httptest.NewRequest(http.MethodGet, "/auth/sso/callback", nil)
	for _, ck := range rec.Result().Cookies() {
		if ck.MaxAge > 0 {
			callback.AddCookie(ck)
		}
	}
	assert.Equal(t, returnURL, returnURLFromRequest(e.NewContext(callback, httptest.NewRecorder()), nil))
}

func TestAuthenticateClearsStaleReturnURL(t *testing.T) {
	cfg := &oauth2.Config{Endpoint: oauth2.Endpoint{AuthURL: "https://idp.example.com/authorize"}}
	e := echo.New()
	req := httptest.NewRequest(http.MethodGet, "/auth/sso", nil)
	req.AddCookie(&http.Cookie{Name: "return_url", Value: "/old"})
	rec := httptest.NewRecorder()
	c := e.NewContext(req, rec)

	assert.NoError(t, authenticate(cfg, nil, nil, true)(c))

	cleared := false
	for _, ck := range rec.Result().Cookies() {
		if ck.Name == "return_url" {
			assert.Negative(t, ck.MaxAge)
			cleared = true
		}
	}
	assert.True(t, cleared, "return_url cookie should be cleared")
}

func TestAuthenticateRejectsDisallowedReturnURL(t *testing.T) {
	cfg := &oauth2.Config{Endpoint: oauth2.Endpoint{AuthURL: "https://idp.example.com/authorize"}}
	e := echo.New()
	req := httptest.NewRequest(http.MethodGet, "/auth/sso?returnUrl="+url.QueryEscape("https://evil.example.org/x"), nil)
	c := e.NewContext(req, httptest.NewRecorder())

	err := authenticate(cfg, nil, nil, true)(c)
	var httpErr *echo.HTTPError
	assert.ErrorAs(t, err, &httpErr)
	assert.Equal(t, http.StatusBadRequest, httpErr.Code)
}

func TestReturnURLFromRequest(t *testing.T) {
	encode := func(v string) string { return base64.RawURLEncoding.EncodeToString([]byte(v)) }
	legacy := func(returnURL string) string {
		return encode(`{"nonce":"abc","return_url":` + strconv.Quote(returnURL) + `}`)
	}
	bound := func(returnURL string) []*http.Cookie {
		nonce, err := newNonce(returnURL)
		assert.NoError(t, err)
		return []*http.Cookie{{Name: "nonce", Value: nonce}, {Name: "return_url", Value: encode(returnURL)}}
	}
	altered := bound("/new")
	altered[1].Value = encode("/other")

	tests := []struct {
		name    string
		cookies []*http.Cookie
		want    string
	}{
		{"return_url cookie", bound("/new"), "/new"},
		{"characters not allowed in cookies", bound(`/w?query=a="b";c`), `/w?query=a="b";c`},
		{"allowed origin", bound("https://app.example.com/x"), "https://app.example.com/x"},
		{"disallowed origin", bound("https://evil.example.org/x"), "/"},
		{"altered return_url cookie", altered, "/"},
		{"return_url cookie without a bound nonce", []*http.Cookie{{Name: "nonce", Value: "opaque"}, {Name: "return_url", Value: encode("/new")}}, "/"},
		{"legacy JSON nonce", []*http.Cookie{{Name: "nonce", Value: legacy("/legacy")}}, "/legacy"},
		{"legacy JSON nonce with disallowed origin", []*http.Cookie{{Name: "nonce", Value: legacy("https://evil.example.org/x")}}, "/"},
		{"legacy JSON nonce with stray return_url cookie", []*http.Cookie{{Name: "nonce", Value: legacy("/legacy")}, {Name: "return_url", Value: encode("/other")}}, "/legacy"},
		{"opaque nonce only", []*http.Cookie{{Name: "nonce", Value: "opaque"}}, "/"},
		{"no cookies", nil, "/"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/auth/sso/callback", nil)
			for _, ck := range tt.cookies {
				req.AddCookie(ck)
			}
			c := echo.New().NewContext(req, httptest.NewRecorder())
			assert.Equal(t, tt.want, returnURLFromRequest(c, []string{"https://app.example.com"}))
		})
	}
}
