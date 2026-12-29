// The MIT License
//
// Copyright (c) 2020 Temporal Technologies Inc.  All rights reserved.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.

package route

import (
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/gorilla/securecookie"
	"github.com/labstack/echo/v4"
	"github.com/temporalio/ui-server/v2/server/auth"
	"github.com/temporalio/ui-server/v2/server/config"
	"golang.org/x/net/context"
	"golang.org/x/oauth2"
)

// validateReturnURL checks that the returnURL is either a relative path, same-host,
// or belongs to one of the configured CORS allowed origins.
//
// The check is on what a browser will do with the URL, which is not always
// what url.Parse reports:
//   - browsers read "\" as "/" in the scheme, host and path of http(s) URLs,
//     so "/\evil.com" is "//evil.com" to them though url.Parse sees no host;
//   - browsers treat any run of slashes after the scheme as "//", so
//     "///evil.com" goes to evil.com though url.Parse reads it as a path;
//   - browsers and Go trim spaces around a Location value, so " //evil.com"
//     becomes "//evil.com";
//   - a scheme with no "//" ("https:evil.com", "javascript:...") parses as
//     an opaque URL with no host.
func validateReturnURL(returnURL string, allowedOrigins []string, requestHost string) error {
	if returnURL == "" {
		return nil
	}

	if strings.TrimSpace(returnURL) != returnURL {
		return errors.New("invalid returnUrl: leading or trailing space")
	}

	// A backslash only changes how the browser reads the URL before the query
	// or fragment, and the frontend sends query strings that can contain one.
	head, _, _ := strings.Cut(returnURL, "?")
	head, _, _ = strings.Cut(head, "#")
	if strings.Contains(head, `\`) {
		return errors.New("invalid returnUrl: backslash not allowed")
	}

	u, err := url.Parse(returnURL)
	if err != nil {
		return fmt.Errorf("invalid returnUrl: %w", err)
	}

	if u.Opaque != "" || u.User != nil {
		return errors.New("invalid returnUrl")
	}

	// Allow relative paths, but not ones starting with "//": with two slashes
	// url.Parse finds a host, and with three or more the browser does.
	if u.Scheme == "" && u.Host == "" {
		if strings.HasPrefix(returnURL, "//") {
			return errors.New("invalid returnUrl")
		}
		return nil
	}

	if u.Scheme != "http" && u.Scheme != "https" {
		return fmt.Errorf("invalid returnUrl scheme %q", u.Scheme)
	}

	if u.Host == requestHost {
		return nil
	}

	// Allow redirects to configured CORS origins
	returnOrigin := fmt.Sprintf("%s://%s", u.Scheme, u.Host)
	for _, origin := range allowedOrigins {
		if returnOrigin == origin {
			return nil
		}
	}

	return fmt.Errorf("returnUrl host %s not in allowed origins", u.Host)
}

// callbackReturnURL is where the login callback sends the user. The return URL
// comes back from the client in the nonce cookie, which is not signed, so it is
// validated again here, against the callback's own host and the allowed
// origins only, and replaced with "/" when it fails. Nothing else in the
// cookie is trusted.
func callbackReturnURL(returnURL string, allowedOrigins []string, callbackHost string) string {
	if returnURL == "" {
		return "/"
	}

	if err := validateReturnURL(returnURL, allowedOrigins, callbackHost); err != nil {
		log.Printf("[Auth] Ignoring returnUrl from nonce cookie: %v", err)
		return "/"
	}

	return returnURL
}

// sameHostReturnPath turns a return URL that points at this request's host
// into a relative path. The login cookies are set on the host that serves the
// callback, which can be another name for this server (such as 127.0.0.1 and
// localhost), so the user should come back to the same path on that host.
// Other return URLs are left as they are.
func sameHostReturnPath(returnURL string, requestHost string) string {
	u, err := url.Parse(returnURL)
	if err != nil || u.Host == "" || u.Host != requestHost {
		return returnURL
	}

	rel := (&url.URL{
		Path:        u.Path,
		RawPath:     u.RawPath,
		RawQuery:    u.RawQuery,
		Fragment:    u.Fragment,
		RawFragment: u.RawFragment,
	}).String()
	if rel == "" || !strings.HasPrefix(rel, "/") || validateReturnURL(rel, nil, requestHost) != nil {
		return "/"
	}

	return rel
}

// SetAuthRoutes sets routes used by auth
func SetAuthRoutes(e *echo.Echo, cfgProvider *config.ConfigProviderWithRefresh) {
	ctx := context.Background()
	serverCfg, err := cfgProvider.GetConfig()
	if err != nil {
		fmt.Printf("unable to get auth config: %s\n", err)
	}

	if !serverCfg.Auth.Enabled {
		return
	}

	if len(serverCfg.Auth.Providers) == 0 {
		log.Fatal(`auth providers configuration is empty. Configure an auth provider or disable auth`)
	}

	providerCfg := serverCfg.Auth.Providers[0] // only single provider is currently supported

	if len(providerCfg.IssuerUrl) > 0 {
		ctx = oidc.InsecureIssuerURLContext(ctx, providerCfg.IssuerUrl)
	}
	provider, err := oidc.NewProvider(ctx, providerCfg.ProviderURL)
	if err != nil {
		log.Fatal(err)
	}

	oidcConfig := &oidc.Config{ClientID: providerCfg.ClientID}
	verifier := provider.Verifier(oidcConfig)
	auth.SetVerifier(verifier)

	oauthCfg := oauth2.Config{
		ClientID:     providerCfg.ClientID,
		ClientSecret: providerCfg.ClientSecret,
		Endpoint:     provider.Endpoint(),
		RedirectURL:  providerCfg.CallbackURL,
		Scopes:       providerCfg.Scopes,
	}
	if providerCfg.ClientAssertionFile != "" {
		oauthCfg.ClientSecret = ""
		oauthCfg.Endpoint.AuthStyle = oauth2.AuthStyleInParams
		ctx = auth.WithClientAssertionFile(ctx, providerCfg.ClientAssertionFile)
	}

	secure, err := cookieSecureForCallbackURL(providerCfg.CallbackURL)
	if err != nil {
		log.Fatal(err)
	}

	maxSessionDuration := serverCfg.Auth.MaxSessionDuration
	refreshTokenDuration := providerCfg.RefreshTokenDuration

	api := e.Group("/auth")
	api.GET("/sso", authenticate(&oauthCfg, providerCfg.Options, serverCfg.CORS.AllowOrigins, secure, serverCfg.Auth.PKCEEnabled))
	api.GET("/sso/callback", authenticateCb(ctx, &oauthCfg, provider, maxSessionDuration, refreshTokenDuration, serverCfg.CORS.AllowOrigins, secure))
	api.GET("/sso_callback", authenticateCb(ctx, &oauthCfg, provider, maxSessionDuration, refreshTokenDuration, serverCfg.CORS.AllowOrigins, secure)) // compatibility with UI v1
	api.GET("/refresh", refreshTokens(ctx, &oauthCfg, provider, maxSessionDuration, refreshTokenDuration, secure))
	api.GET("/logout", logout(secure))

	if serverCfg.Auth.PKCEEnabled {
		warnIfProviderLacksS256(provider, providerCfg.ProviderURL)
	}
}

func warnIfProviderLacksS256(provider *oidc.Provider, providerURL string) {
	var discovery struct {
		CodeChallengeMethodsSupported []string `json:"code_challenge_methods_supported"`
	}
	if err := provider.Claims(&discovery); err != nil {
		log.Printf("auth_pkce_warning unable to read code_challenge_methods_supported from %s: %s", providerURL, err)
		return
	}

	for _, method := range discovery.CodeChallengeMethodsSupported {
		if method == "S256" {
			return
		}
	}

	log.Printf("auth_pkce_warning provider %s does not advertise code_challenge_methods_supported S256; PKCE may be silently ignored", providerURL)
}

// cookieSecureForCallbackURL reports whether the auth cookies may carry the Secure
// attribute, based on the scheme of the OIDC callback URL. That URL is the
// browser-facing address the identity provider redirects back to, so it is the
// authoritative record of how a browser reaches this deployment.
//
// An unrecognized scheme is an error rather than a false return, so that a malformed
// callback URL fails loudly at startup.
func cookieSecureForCallbackURL(callbackURL string) (bool, error) {
	u, err := url.Parse(callbackURL)
	if err != nil {
		return false, fmt.Errorf("unable to parse auth callback url: %w", err)
	}

	switch u.Scheme {
	case "https":
		return true, nil
	case "http":
		return false, nil
	default:
		return false, fmt.Errorf("auth callback url must use http or https, got %q", callbackURL)
	}
}

func authenticate(config *oauth2.Config, options map[string]interface{}, allowedOrigins []string, secure bool, pkceEnabled bool) func(echo.Context) error {
	return func(c echo.Context) error {
		state, err := randString()
		if err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, err)
		}
		nonce, err := randNonce(c, allowedOrigins)
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, err.Error())
		}
		setCallbackCookie(c, "state", state, secure)
		setCallbackCookie(c, "nonce", nonce, secure)

		opts := []oauth2.AuthCodeOption{oidc.Nonce(nonce)}

		for k, v := range options {
			var value string
			if vStr, ok := v.(string); ok {
				value = vStr
			}

			// Some options, ex Auth0 invitation code, may be undefined in config as they are unknowns beforehand
			// These may come from outside, ex in an invitation email
			vOverride := c.QueryParam(k)
			if vOverride != "" {
				value = vOverride
			}

			opts = append(opts, oauth2.SetAuthURLParam(k, value))
		}

		if pkceEnabled {
			codeVerifier := oauth2.GenerateVerifier()
			setPKCECookie(c, codeVerifier, secure)
			opts = append(opts, oauth2.S256ChallengeOption(codeVerifier))
		}

		url := config.AuthCodeURL(state, opts...)

		return c.Redirect(http.StatusFound, url)
	}
}

func authenticateCb(ctx context.Context, oauthCfg *oauth2.Config, provider *oidc.Provider, maxSessionDuration time.Duration, refreshTokenDuration time.Duration, allowedOrigins []string, secure bool) func(echo.Context) error {
	return func(c echo.Context) error {
		clearCookie(c, "code_verifier", secure)

		user, err := auth.ExchangeCode(ctx, c.Request(), oauthCfg, provider)
		if err != nil {
			return err
		}

		// The session starts now, so SetSessionStart below records this same instant.
		var sessionExpiresAt time.Time
		if maxSessionDuration > 0 {
			sessionExpiresAt = time.Now().Add(maxSessionDuration)
		}

		err = auth.SetUser(c, user, auth.CookieOptions{
			Secure:               secure,
			SessionExpiresAt:     sessionExpiresAt,
			RefreshTokenDuration: refreshTokenDuration,
		})
		if err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, "unable to set user: "+err.Error())
		}

		// Set session start time for max session duration enforcement
		auth.SetSessionStart(c, maxSessionDuration, secure)

		nonceS, err := c.Request().Cookie("nonce")
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, "nonce is not provided")
		}
		nonce, err := nonceFromString(nonceS.Value)
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, "nonce is invalid")
		}

		return c.Redirect(http.StatusSeeOther, callbackReturnURL(nonce.ReturnURL, allowedOrigins, c.Request().Host))
	}
}

// refreshTokens exchanges a refresh token (stored in an HttpOnly cookie) for a new access token
// and optionally a new ID token. It resets the cookies using auth.SetUser and returns 200.
func refreshTokens(ctx context.Context, oauthCfg *oauth2.Config, provider *oidc.Provider, maxSessionDuration time.Duration, refreshTokenDuration time.Duration, secure bool) func(echo.Context) error {
	return func(c echo.Context) error {
		startTime := time.Now()
		clientIP := c.RealIP()

		log.Printf("token_refresh_attempt ip=%s", clientIP)

		if err := auth.ValidateSessionDuration(c, maxSessionDuration); err != nil {
			log.Printf("token_refresh_denied reason=session_expired ip=%s", clientIP)
			return echo.NewHTTPError(http.StatusUnauthorized, err.Error())
		}

		// Read refresh cookie
		refreshCookie, err := c.Request().Cookie("refresh")
		if err != nil || refreshCookie.Value == "" {
			duration := time.Since(startTime).Milliseconds()
			log.Printf("token_refresh_failed reason=missing_refresh_token ip=%s duration_ms=%d", clientIP, duration)
			return echo.NewHTTPError(http.StatusUnauthorized, "missing refresh token")
		}

		// Use the refresh token to obtain a new token set
		ts := oauthCfg.TokenSource(ctx, &oauth2.Token{RefreshToken: refreshCookie.Value})
		newTok, err := ts.Token()
		if err != nil {
			duration := time.Since(startTime).Milliseconds()
			log.Printf("token_refresh_failed reason=token_exchange_failed ip=%s error=%q duration_ms=%d", clientIP, err.Error(), duration)
			return echo.NewHTTPError(http.StatusUnauthorized, "unable to refresh token")
		}

		log.Printf("token_exchange_success ip=%s expiry=%s", clientIP, newTok.Expiry.Format(time.RFC3339))

		var user auth.User
		user.OAuth2Token = newTok

		// Try to capture a new ID token if provided and verify it
		if raw, ok := newTok.Extra("id_token").(string); ok && raw != "" {
			oidcConfig := &oidc.Config{ClientID: oauthCfg.ClientID}
			verifier := provider.Verifier(oidcConfig)
			idTok, verr := verifier.Verify(ctx, raw)
			if verr == nil {
				var claims auth.Claims
				// If claims fail, we still proceed with tokens
				_ = idTok.Claims(&claims)
				user.IDToken = &auth.IDToken{RawToken: raw, Claims: &claims}
			} else {
				log.Printf("id_token_verification_failed ip=%s error=%q", clientIP, verr.Error())
				user.IDToken = nil
			}
		}

		// The session began at the session_start cookie, not now: a refresh extends
		// the tokens but never the session.
		opts := auth.CookieOptions{
			Secure:               secure,
			SessionExpiresAt:     auth.SessionExpiresAt(c, maxSessionDuration),
			RefreshTokenDuration: refreshTokenDuration,
		}

		if err := auth.SetUser(c, &user, opts); err != nil {
			duration := time.Since(startTime).Milliseconds()
			log.Printf("token_refresh_failed reason=set_user_failed ip=%s error=%q duration_ms=%d", clientIP, err.Error(), duration)
			return echo.NewHTTPError(http.StatusInternalServerError, "unable to set refreshed user: "+err.Error())
		}

		duration := time.Since(startTime).Milliseconds()
		log.Printf("token_refresh_complete ip=%s duration_ms=%d", clientIP, duration)

		// Respond OK. UI can read the short-lived 'user*' cookie to pick up tokens.
		return c.NoContent(http.StatusOK)
	}
}

// logout clears authentication cookies and redirects to root
func logout(secure bool) func(echo.Context) error {
	return func(c echo.Context) error {
		log.Printf("[Auth] User logout initiated from %s", c.RealIP())

		// Clear PKCE code verifier
		clearCookie(c, "code_verifier", secure)

		// Clear refresh token cookie
		clearCookie(c, "refresh", secure)
		log.Printf("[Auth] Cleared refresh token cookie")

		// Clear session start cookie
		clearCookie(c, "session_start", secure)

		// Clear user data cookies (user0, user1, etc.)
		// We don't know how many chunks exist, so clear up to 10
		for i := 0; i < 10; i++ {
			cookieName := "user" + strconv.Itoa(i)
			clearCookie(c, cookieName, secure)
		}
		log.Printf("[Auth] Cleared user data cookies")

		// Redirect to root (or login page)
		return c.Redirect(http.StatusSeeOther, "/")
	}
}

// clearCookie sets a cookie with MaxAge=-1 to delete it
func clearCookie(c echo.Context, name string, secure bool) {
	cookie := &http.Cookie{
		Name:     name,
		Value:    "",
		MaxAge:   -1, // Instructs browser to delete cookie
		Path:     "/",
		Secure:   secure,
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
	}
	c.SetCookie(cookie)
}

func setCallbackCookie(c echo.Context, name, value string, secure bool) {
	// Explicitly expire pre v2.8.0 state and nonce cookies.
	// As they had different path, they were not being cleared and in some cases result in "state did not match" error.
	cookiePreV280 := &http.Cookie{
		Name:     name,
		Value:    "",
		MaxAge:   -1,
		Secure:   secure,
		Path:     "",
		HttpOnly: true,
	}
	c.SetCookie(cookiePreV280)

	cookie := &http.Cookie{
		Name:     name,
		Value:    value,
		MaxAge:   int(time.Hour.Seconds()),
		Secure:   secure,
		Path:     "/",
		HttpOnly: true,
	}
	c.SetCookie(cookie)
}

func setPKCECookie(c echo.Context, value string, secure bool) {
	cookie := &http.Cookie{
		Name:     "code_verifier",
		Value:    value,
		MaxAge:   int(time.Hour.Seconds()),
		Secure:   secure,
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
	}
	c.SetCookie(cookie)
}

func randString() (string, error) {
	b := securecookie.GenerateRandomKey(16)
	if b == nil {
		return "", errors.New("unable to generate rand string for auth")
	}

	return base64.RawURLEncoding.EncodeToString(b), nil
}

func randNonce(c echo.Context, allowedOrigins []string) (string, error) {
	v, err := randString()
	if err != nil {
		return "", err
	}

	returnURL := c.QueryParam("returnUrl")
	if err := validateReturnURL(returnURL, allowedOrigins, c.Request().Host); err != nil {
		return "", err
	}

	n := &Nonce{
		Nonce:     v,
		ReturnURL: sameHostReturnPath(returnURL, c.Request().Host),
	}

	bytes, err := json.Marshal(n)
	if err != nil {
		return "", err
	}

	return base64.RawURLEncoding.EncodeToString(bytes), nil
}

func nonceFromString(nonce string) (*Nonce, error) {
	var n Nonce

	bytes, err := base64.RawURLEncoding.DecodeString(nonce)
	if err != nil {
		return nil, err
	}

	if err := json.Unmarshal(bytes, &n); err != nil {
		return nil, err
	}

	return &n, nil
}

type Nonce struct {
	Nonce     string `json:"nonce"`
	ReturnURL string `json:"return_url"`
}
