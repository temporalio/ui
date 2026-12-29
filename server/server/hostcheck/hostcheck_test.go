// The MIT License
//
// Copyright (c) 2022 Temporal Technologies Inc.  All rights reserved.
//
// Copyright (c) 2020 Uber Technologies, Inc.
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

package hostcheck

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/assert"
	"github.com/temporalio/ui-server/v2/server/config"
)

type staticConfig struct {
	cfg *config.Config
	err error
}

func (s staticConfig) GetConfig() (*config.Config, error) { return s.cfg, s.err }

func TestIsLoopbackBind(t *testing.T) {
	for host, want := range map[string]bool{
		"127.0.0.1": true,
		"127.0.0.2": true,
		"localhost": true,
		"::1":       true,
		"[::1]":     true,
		"":          false,
		"0.0.0.0":   false,
		"::":        false,
		"10.0.0.5":  false,
		"ui.local":  false,
	} {
		assert.Equal(t, want, IsLoopbackBind(host), host)
	}
}

func TestIsAllowedHost(t *testing.T) {
	allowed := []string{"temporal.example.com", "Proxy.Example.com:8443"}
	for host, want := range map[string]bool{
		"localhost:8233":            true,
		"LOCALHOST":                 true,
		"app.localhost:8233":        true,
		"127.0.0.1:8233":            true,
		"[::1]:8233":                true,
		"192.168.1.20:8233":         true,
		"temporal.example.com":      true,
		"temporal.example.com:443":  true,
		"temporal.example.com.":     true,
		"proxy.example.com":         true,
		"other.test:8233":           false,
		"localhost.other.test":      false,
		"example.com":               false,
		"":                          false,
		"temporal.example.com.test": false,
	} {
		assert.Equal(t, want, IsAllowedHost(host, allowed), host)
	}
}

func TestIsAllowedHostWildcard(t *testing.T) {
	assert.True(t, IsAllowedHost("other.test:8233", []string{"*"}))
	assert.False(t, IsAllowedHost("other.test:8233", nil))
}

func serve(t *testing.T, cfgProvider config.ConfigProvider, path, host string) int {
	t.Helper()
	e := echo.New()
	e.Use(Middleware(cfgProvider))
	e.GET(HealthPath, func(c echo.Context) error { return c.NoContent(http.StatusOK) })
	e.GET("/api/v1/namespaces", func(c echo.Context) error { return c.NoContent(http.StatusOK) })

	req := httptest.NewRequest(http.MethodGet, path, nil)
	req.Host = host
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)
	return rec.Code
}

func TestMiddleware(t *testing.T) {
	tests := []struct {
		name string
		cfg  config.Config
		path string
		host string
		want int
	}{
		{"loopback bind, localhost", config.Config{Host: "127.0.0.1"}, "/api/v1/namespaces", "localhost:8233", http.StatusOK},
		{"loopback bind, IP", config.Config{Host: "127.0.0.1"}, "/api/v1/namespaces", "127.0.0.1:8233", http.StatusOK},
		{"loopback bind, other name", config.Config{Host: "127.0.0.1"}, "/api/v1/namespaces", "other.test:8233", http.StatusForbidden},
		{"loopback bind, unknown path, other name", config.Config{Host: "127.0.0.1"}, "/nope", "other.test:8233", http.StatusForbidden},
		{"IPv6 loopback bind, other name", config.Config{Host: "[::1]"}, "/api/v1/namespaces", "other.test:8233", http.StatusForbidden},
		{"loopback bind, name in allowedHosts", config.Config{Host: "127.0.0.1", AllowedHosts: []string{"temporal.corp.example"}}, "/api/v1/namespaces", "temporal.corp.example", http.StatusOK},
		{"loopback bind, allowedHosts wildcard", config.Config{Host: "127.0.0.1", AllowedHosts: []string{"*"}}, "/api/v1/namespaces", "other.test:8233", http.StatusOK},
		{"wildcard CORS origin does not allow other hosts", config.Config{Host: "localhost", CORS: config.CORS{AllowOrigins: []string{"*"}, UnsafeAllowAllOrigins: true}}, "/api/v1/namespaces", "other.test:8233", http.StatusForbidden},
		{"CORS origin is not an allowed host", config.Config{Host: "127.0.0.1", CORS: config.CORS{AllowOrigins: []string{"http://other.test:8233"}}}, "/api/v1/namespaces", "other.test:8233", http.StatusForbidden},
		{"health check serves any host", config.Config{Host: "127.0.0.1"}, HealthPath, "ui-svc:8080", http.StatusOK},
		{"all interfaces, other name", config.Config{Host: "0.0.0.0"}, "/api/v1/namespaces", "other.test:8233", http.StatusOK},
		{"default bind, other name", config.Config{Host: ""}, "/api/v1/namespaces", "temporal.internal:8080", http.StatusOK},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			cfg := tt.cfg
			assert.Equal(t, tt.want, serve(t, staticConfig{cfg: &cfg}, tt.path, tt.host))
		})
	}
}

func TestMiddlewareConfigError(t *testing.T) {
	assert.Equal(t, http.StatusInternalServerError,
		serve(t, staticConfig{err: errors.New("boom")}, "/api/v1/namespaces", "localhost:8233"))
}

func TestMiddlewareAllowedHostsEnv(t *testing.T) {
	t.Setenv(AllowedHostsEnv, " host.docker.internal , temporal.test")
	cfg := staticConfig{cfg: &config.Config{Host: "127.0.0.1"}}

	assert.Equal(t, http.StatusOK, serve(t, cfg, "/api/v1/namespaces", "host.docker.internal:8233"))
	assert.Equal(t, http.StatusOK, serve(t, cfg, "/api/v1/namespaces", "temporal.test"))
	assert.Equal(t, http.StatusForbidden, serve(t, cfg, "/api/v1/namespaces", "other.test:8233"))
}

func TestMiddlewareAllowedHostsEnvWildcard(t *testing.T) {
	t.Setenv(AllowedHostsEnv, "*")
	cfg := staticConfig{cfg: &config.Config{Host: "127.0.0.1"}}

	assert.Equal(t, http.StatusOK, serve(t, cfg, "/api/v1/namespaces", "other.test:8233"))
}

func TestSplitHosts(t *testing.T) {
	assert.Equal(t, []string{"a.test", "b.test"}, splitHosts(" a.test, ,b.test ,"))
	assert.Nil(t, splitHosts(""))
}
