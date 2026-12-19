package auth

import (
	"context"
	"errors"
	"net/http"
	"net/url"
	"strings"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/labstack/echo/v4"

	"github.com/temporalio/ui-server/v2/server/config"
)

type UserProfile struct {
	DisplayName string
}

const verifiedUserKey = "temporal.auth.verifiedUser"

func VerifiedUser(c echo.Context) *UserProfile {
	user, _ := c.Get(verifiedUserKey).(*UserProfile)
	return user
}

func NewProxyMiddleware(ctx context.Context, cfg config.AuthProvider) (echo.MiddlewareFunc, error) {
	provider, err := oidc.NewProvider(ctx, cfg.ProviderURL)
	if err != nil {
		return nil, err
	}
	var discovery struct {
		Keys string `json:"jwks_uri"`
	}
	if err := provider.Claims(&discovery); err != nil {
		return nil, err
	}
	keys, err := url.Parse(discovery.Keys)
	if err != nil || keys.Scheme != "https" || keys.Hostname() == "" {
		return nil, errors.New("oidc-proxy requires an HTTPS signing key endpoint")
	}
	verifier := provider.Verifier(&oidc.Config{ClientID: cfg.ClientID})
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			req := c.Request()
			user := verifyIdentity(req, verifier)
			if user == nil {
				c.Response().Header().Set("WWW-Authenticate", `Bearer realm="temporal-external"`)
				return echo.ErrUnauthorized
			}
			c.Set(verifiedUserKey, user)
			return next(c)
		}
	}, nil
}

func verifyIdentity(req *http.Request, verifier *oidc.IDTokenVerifier) *UserProfile {
	values := req.Header.Values(echo.HeaderAuthorization)
	if len(values) != 1 || len(req.Header.Values(AuthorizationExtrasHeader)) != 0 ||
		len(req.Header.Values("Grpc-Metadata-Authorization")) != 0 ||
		len(req.Header.Values("Grpc-Metadata-Authorization-Extras")) != 0 {
		return nil
	}
	scheme, raw, ok := strings.Cut(values[0], " ")
	if !ok || !strings.EqualFold(scheme, "Bearer") || raw == "" {
		return nil
	}
	token, err := verifier.Verify(req.Context(), raw)
	if err != nil || strings.TrimSpace(token.Subject) == "" {
		return nil
	}
	var claims Claims
	if err := token.Claims(&claims); err != nil {
		return nil
	}
	displayName := strings.TrimSpace(claims.Name)
	if email := strings.TrimSpace(claims.Email); claims.EmailVerified && email != "" {
		displayName = email
	}
	if displayName == "" {
		displayName = strings.TrimSpace(token.Subject)
	}
	return &UserProfile{DisplayName: displayName}
}
