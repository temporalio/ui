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
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/assert"
	"github.com/temporalio/ui-server/v2/server/config"
)

type staticConfig struct{ cfg *config.Config }

func (s staticConfig) GetConfig() (*config.Config, error) { return s.cfg, nil }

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
	origins := []string{"https://temporal.example.com", "*"}
	for host, want := range map[string]bool{
		"localhost:8233":            true,
		"LOCALHOST":                 true,
		"app.localhost:8233":        true,
		"127.0.0.1:8233":            true,
		"[::1]:8233":                true,
		"192.168.1.20:8233":         true,
		"temporal.example.com":      true,
		"temporal.example.com:443":  true,
		"other.test:8233":           false,
		"localhost.evil.com":        false,
		"example.com":               false,
		"":                          false,
		"temporal.example.com.evil": false,
	} {
		assert.Equal(t, want, IsAllowedHost(host, origins), host)
	}
}

func TestMiddleware(t *testing.T) {
	tests := []struct {
		name     string
		bindHost string
		reqHost  string
		want     int
	}{
		{"loopback bind, localhost", "127.0.0.1", "localhost:8233", http.StatusOK},
		{"loopback bind, IP", "127.0.0.1", "127.0.0.1:8233", http.StatusOK},
		{"loopback bind, other name", "127.0.0.1", "other.test:8233", http.StatusForbidden},
		{"IPv6 loopback bind, other name", "[::1]", "other.test:8233", http.StatusForbidden},
		{"all interfaces, other name", "0.0.0.0", "other.test:8233", http.StatusOK},
		{"default bind, other name", "", "temporal.internal:8080", http.StatusOK},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			e := echo.New()
			e.Pre(Middleware(staticConfig{&config.Config{Host: tt.bindHost}}))
			e.GET("/api/v1/namespaces", func(c echo.Context) error { return c.NoContent(http.StatusOK) })

			req := httptest.NewRequest(http.MethodGet, "/api/v1/namespaces", nil)
			req.Host = tt.reqHost
			rec := httptest.NewRecorder()
			e.ServeHTTP(rec, req)
			assert.Equal(t, tt.want, rec.Code)
		})
	}
}
