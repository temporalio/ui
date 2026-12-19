package main

import (
	"crypto/rand"
	"crypto/rsa"
	"encoding/json"
	"log"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/go-jose/go-jose/v4"
	"github.com/go-jose/go-jose/v4/jwt"

	"github.com/temporalio/ui-server/v2/server"
	"github.com/temporalio/ui-server/v2/server/config"
	"github.com/temporalio/ui-server/v2/server/server_options"
)

func newIssuer() (*httptest.Server, jose.Signer) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		log.Fatal(err)
	}
	signer, err := jose.NewSigner(jose.SigningKey{Algorithm: jose.RS256, Key: key}, nil)
	if err != nil {
		log.Fatal(err)
	}

	discovery := http.NewServeMux()
	issuer := httptest.NewTLSServer(discovery)
	discovery.HandleFunc("/.well-known/openid-configuration", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]string{"issuer": issuer.URL, "jwks_uri": issuer.URL + "/keys"})
	})
	discovery.HandleFunc("/keys", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(jose.JSONWebKeySet{Keys: []jose.JSONWebKey{{Key: &key.PublicKey}}})
	})

	return issuer, signer
}

func main() {
	issuer, signer := newIssuer()
	defer issuer.Close()
	http.DefaultClient = issuer.Client()
	provider := config.AuthProvider{Type: "oidc-proxy", ProviderURL: issuer.URL, ClientID: "temporal-ui"}
	cfg := &config.Config{
		Host:                "127.0.0.1",
		Port:                8082,
		TemporalGRPCAddress: "127.0.0.1:7233",
		EnableUI:            true,
		DefaultNamespace:    "default",
		DisableNewsFetch:    true,
		DisableWriteActions: true,
		HideLogs:            true,
		Auth:                config.Auth{Enabled: true, Providers: []config.AuthProvider{provider}},
	}
	ui := server.NewServer(server_options.WithConfigProvider(cfg))
	go func() {
		if err := ui.Start(); err != nil {
			log.Fatal(err)
		}
	}()

	log.Fatal(http.ListenAndServe("127.0.0.1:8083", newGateway(provider, signer)))
}

func newGateway(provider config.AuthProvider, signer jose.Signer) http.Handler {
	upstream := httputil.NewSingleHostReverseProxy(&url.URL{Scheme: "http", Host: "127.0.0.1:8082"})
	var sessions sync.Map
	issue := func(w http.ResponseWriter, id, name string) {
		token, err := jwt.Signed(signer).Claims(map[string]any{
			"iss":  provider.ProviderURL,
			"aud":  provider.ClientID,
			"sub":  "reader",
			"name": name,
			"exp":  time.Now().Add(time.Minute).Unix(),
		}).Serialize()
		if err != nil {
			http.Error(w, "could not sign ID token", http.StatusInternalServerError)
			return
		}
		sessions.Store(id, token)
		w.WriteHeader(http.StatusNoContent)
	}

	gateway := http.NewServeMux()
	gateway.HandleFunc("POST /gateway/login", func(w http.ResponseWriter, r *http.Request) {
		id := rand.Text()
		http.SetCookie(w, &http.Cookie{Name: "gateway", Value: id, Path: "/", HttpOnly: true})
		issue(w, id, "Example User")
	})
	gateway.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		for _, header := range []string{"Authorization", "Authorization-Extras", "Grpc-Metadata-Authorization", "Grpc-Metadata-Authorization-Extras"} {
			r.Header.Del(header)
		}
		session, err := r.Cookie("gateway")
		if err != nil {
			upstream.ServeHTTP(w, r)
			return
		}
		token, ok := sessions.Load(session.Value)
		if !ok {
			http.Error(w, "unknown session", http.StatusUnauthorized)
			return
		}
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/gateway/renew":
			issue(w, session.Value, "Updated User")
		case r.Method == http.MethodPost && r.URL.Path == "/gateway/logout":
			sessions.Delete(session.Value)
			http.SetCookie(w, &http.Cookie{Name: "gateway", Path: "/", MaxAge: -1, HttpOnly: true})
			w.WriteHeader(http.StatusNoContent)
		default:
			if strings.HasPrefix(r.URL.Path, "/api/") {
				r.Header.Set("Authorization", "Bearer "+token.(string))
			}
			upstream.ServeHTTP(w, r)
		}
	})
	return gateway
}
