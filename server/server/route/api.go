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
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strings"

	"github.com/labstack/echo/v4"
	"go.temporal.io/api/workflowservice/v1"

	"github.com/temporalio/ui-server/v2/server/api"
	"github.com/temporalio/ui-server/v2/server/auth"
	"github.com/temporalio/ui-server/v2/server/config"
)

func DisableWriteMiddleware(cfgProvider *config.ConfigProviderWithRefresh) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			cfg, err := cfgProvider.GetConfig()
			if err != nil {
				return c.JSON(http.StatusInternalServerError, err)
			}

			if c.Request().Method == http.MethodGet {
				return next(c)
			}

			if cfg.DisableWriteActions {
				if c.Request().Method == http.MethodPost && isWorkflowQueryRoute(c.Request().URL) {
					return next(c)
				}

				return echo.ErrMethodNotAllowed
			}

			return next(c)
		}
	}
}

var workflowQueryRouteSegments = []string{"api", "v1", "namespaces", "", "workflows", "", "query", ""}

func isWorkflowQueryRoute(u *url.URL) bool {
	path := u.Path
	if u.RawPath != "" {
		path = u.RawPath
	}

	segments := strings.Split(strings.TrimPrefix(path, "/"), "/")
	if len(segments) != len(workflowQueryRouteSegments) {
		return false
	}

	for i, want := range workflowQueryRouteSegments {
		segment := segments[i]
		if want != "" {
			if segment != want {
				return false
			}
			continue
		}

		if segment == "" || segment == "." || segment == ".." {
			return false
		}
	}

	return true
}

// SetAPIRoutes sets api routes
func SetAPIRoutes(e *echo.Echo, cfgProvider *config.ConfigProviderWithRefresh, apiMiddleware []api.Middleware) error {
	return setAPIRoutes(context.Background(), e, cfgProvider, apiMiddleware)
}

func setAPIRoutes(ctx context.Context, e *echo.Echo, cfgProvider *config.ConfigProviderWithRefresh, apiMiddleware []api.Middleware) error {
	conn, err := api.CreateGRPCConnection(cfgProvider)
	if err != nil {
		return fmt.Errorf("Failed to create gRPC connection to Temporal server: %w", err)
	}

	cfg, err := cfgProvider.GetConfig()
	if err != nil {
		return err
	}
	route := e.Group("/api/v1")
	if cfg.Auth.IsProxy() {
		if err := cfg.Auth.Validate(); err != nil {
			return err
		}
		verify, err := auth.NewProxyMiddleware(ctx, cfg.Auth.Providers[0])
		if err != nil {
			return err
		}
		route.Use(verify)
	}
	route.GET("/settings", api.GetSettings(cfgProvider))
	route.GET("/releases", api.GetLatestReleases(cfgProvider, api.NewReleaseChecker()))
	route.GET("/ui-extensions", api.GetUIExtensions(cfgProvider, api.TemporalAccessCheck(conn, apiMiddleware)))

	writeControlMiddleware := DisableWriteMiddleware(cfgProvider)

	route.GET(
		api.WorkflowRawHistoryUrl,
		api.WorkflowRawHistoryHandler(cfgProvider, apiMiddleware, workflowservice.NewWorkflowServiceClient(conn)),
		writeControlMiddleware,
	)

	route.Match([]string{"GET", "POST", "PUT", "PATCH", "DELETE"}, "/*", api.TemporalAPIHandler(cfgProvider, apiMiddleware, conn), writeControlMiddleware)

	// New api paths with removed prefix. Need to figure out how to handle when ui and ui server are on same host
	// e.GET("/settings", api.GetSettings(cfgProvider))
	// e.GET("/cluster", api.TemporalAPIHandler(cfgProvider, apiMiddleware, conn), writeControlMiddleware)
	// e.GET("/system-info", api.TemporalAPIHandler(cfgProvider, apiMiddleware, conn), writeControlMiddleware)

	// cluster := e.Group("/cluster")
	// cluster.Match([]string{"GET", "POST", "PUT", "PATCH", "DELETE"}, "/*", api.TemporalAPIHandler(cfgProvider, apiMiddleware, conn), writeControlMiddleware)

	// namespaces := e.Group("/namespaces")
	// namespaces.Match([]string{"GET", "POST", "PUT", "PATCH", "DELETE"}, "/*", api.TemporalAPIHandler(cfgProvider, apiMiddleware, conn), writeControlMiddleware)

	return nil
}
