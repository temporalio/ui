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
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/temporalio/ui-server/v2/server/config"
)

const seenPathHeader = "X-Seen-Path"

func newEchoWithWriteGuard(t *testing.T, publicPath string, disableWriteActions bool) *echo.Echo {
	t.Helper()

	cfgProvider, err := config.NewConfigProviderWithRefresh(&config.Config{DisableWriteActions: disableWriteActions})
	require.NoError(t, err)

	e := echo.New()
	e.Pre(PublicPath(publicPath))
	e.Group("/api/v1").Match(
		[]string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete},
		"/*",
		func(c echo.Context) error {
			c.Response().Header().Set(seenPathHeader, c.Request().URL.Path)
			return c.NoContent(http.StatusOK)
		},
		DisableWriteMiddleware(cfgProvider),
	)
	return e
}

func TestDisableWriteMiddleware(t *testing.T) {
	const ns = "/api/v1/namespaces/default"

	tests := []struct {
		name     string
		method   string
		path     string
		expected int
	}{
		{"get is allowed", http.MethodGet, ns + "/workflows/wf-1", http.StatusOK},
		{"query is allowed", http.MethodPost, ns + "/workflows/wf-1/query/__stack_trace", http.StatusOK},
		{"query on workflow id with encoded slash is allowed", http.MethodPost, ns + "/workflows/a%2Fb/query/q", http.StatusOK},
		{"query on workflow id named query is allowed", http.MethodPost, ns + "/workflows/query/query/q", http.StatusOK},
		{"query with query string is allowed", http.MethodPost, ns + "/workflows/wf-1/query/q?x=1", http.StatusOK},

		{"plain signal is refused", http.MethodPost, ns + "/workflows/wf-1/signal/sig", http.StatusMethodNotAllowed},
		{"terminate is refused", http.MethodPost, ns + "/workflows/wf-1/terminate", http.StatusMethodNotAllowed},
		{"signal with encoded query in name is refused", http.MethodPost, ns + "/workflows/wf-1/signal/zz%2Fquery%2Fs", http.StatusMethodNotAllowed},
		{"lowercase encoded slash is refused", http.MethodPost, ns + "/workflows/wf-1/signal/zz%2fquery%2fs", http.StatusMethodNotAllowed},
		{"signal-with-start with encoded query is refused", http.MethodPost, ns + "/workflows/wf-2/signal-with-start/zz%2Fquery%2Fs", http.StatusMethodNotAllowed},
		{"batch operation with encoded job id is refused", http.MethodPost, ns + "/batch-operations/zz%2Fworkflows%2Fquery%2F1", http.StatusMethodNotAllowed},
		{"start workflow with encoded id is refused", http.MethodPost, ns + "/workflows/x%2Fworkflows%2Fquery%2Fy", http.StatusMethodNotAllowed},
		{"terminate workflow named query is refused", http.MethodPost, ns + "/workflows/query/terminate", http.StatusMethodNotAllowed},
		{"signal-with-start workflow named query is refused", http.MethodPost, ns + "/workflows/query/signal-with-start/sig", http.StatusMethodNotAllowed},
		{"query with extra segment is refused", http.MethodPost, ns + "/workflows/wf-1/query/q/extra", http.StatusMethodNotAllowed},
		{"query with trailing slash is refused", http.MethodPost, ns + "/workflows/wf-1/query/q/", http.StatusMethodNotAllowed},
		{"query with empty query type is refused", http.MethodPost, ns + "/workflows/wf-1/query/", http.StatusMethodNotAllowed},
		{"query path with put is refused", http.MethodPut, ns + "/workflows/wf-1/query/q", http.StatusMethodNotAllowed},
		{"delete is refused", http.MethodDelete, ns + "/workflows/wf-1", http.StatusMethodNotAllowed},
	}

	for _, publicPath := range []string{"", "/custom"} {
		for _, tt := range tests {
			t.Run(publicPath+" "+tt.name, func(t *testing.T) {
				e := newEchoWithWriteGuard(t, publicPath, true)
				req := httptest.NewRequest(tt.method, publicPath+tt.path, nil)
				rec := httptest.NewRecorder()
				e.ServeHTTP(rec, req)

				assert.Equal(t, tt.expected, rec.Code)
			})
		}
	}
}

func TestIsWorkflowQueryRoute(t *testing.T) {
	const ns = "/api/v1/namespaces/default"

	tests := []struct {
		name     string
		url      *url.URL
		expected bool
	}{
		{"query route matches", &url.URL{Path: ns + "/workflows/wf-1/query/q"}, true},
		{"encoded workflow id stays one segment", &url.URL{Path: ns + "/workflows/a/b/query/q", RawPath: ns + "/workflows/a%2Fb/query/q"}, true},
		{"dot workflow id does not match", &url.URL{Path: ns + "/workflows/./query/q"}, false},
		{"dot-dot workflow id does not match", &url.URL{Path: ns + "/workflows/../query/q"}, false},
		{"dot namespace does not match", &url.URL{Path: "/api/v1/namespaces/./workflows/wf-1/query/q"}, false},
		{"dot-dot query type does not match", &url.URL{Path: ns + "/workflows/wf-1/query/.."}, false},
		{"raw path is used when set", &url.URL{Path: ns + "/workflows/wf-1/query/q", RawPath: ns + "/workflows/wf-1/signal/s"}, false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assert.Equal(t, tt.expected, isWorkflowQueryRoute(tt.url))
		})
	}
}

func TestDisableWriteMiddleware_ResolvesDotSegments(t *testing.T) {
	const ns = "/api/v1/namespaces/default"

	tests := []struct {
		name     string
		path     string
		seenPath string
		expected int
	}{
		{
			"path resolving to a query is allowed",
			ns + "/workflows/wf-1/signal/s/../../query/q",
			ns + "/workflows/wf-1/query/q",
			http.StatusOK,
		},
		{
			"query path resolving to a signal is refused",
			ns + "/workflows/wf-1/query/q/../../signal/s",
			"",
			http.StatusMethodNotAllowed,
		},
	}

	for _, publicPath := range []string{"", "/custom"} {
		for _, tt := range tests {
			t.Run(publicPath+" "+tt.name, func(t *testing.T) {
				e := newEchoWithWriteGuard(t, publicPath, true)
				req := httptest.NewRequest(http.MethodPost, publicPath+tt.path, nil)
				rec := httptest.NewRecorder()
				e.ServeHTTP(rec, req)

				assert.Equal(t, tt.expected, rec.Code)
				assert.Equal(t, tt.seenPath, rec.Header().Get(seenPathHeader))
			})
		}
	}
}

func TestDisableWriteMiddleware_WritesAllowedWhenWriteActionsEnabled(t *testing.T) {
	e := newEchoWithWriteGuard(t, "", false)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/namespaces/default/workflows/wf-1/terminate", nil)
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusOK, rec.Code)
}
