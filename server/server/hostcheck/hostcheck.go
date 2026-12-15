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

// Package hostcheck rejects requests whose Host header does not name the
// server when it listens only on a loopback address.
package hostcheck

import (
	"net"
	"net/http"
	"net/url"
	"strings"

	"github.com/labstack/echo/v4"
	"github.com/temporalio/ui-server/v2/server/config"
)

// Middleware returns a middleware that, when the server listens on a loopback
// address (as `temporal server start-dev` does by default), only serves
// requests whose Host header is localhost, an IP address, or the host of an
// origin in cors.allowOrigins. A server bound to any other address is reached
// under names this server cannot know, so the check is skipped there.
func Middleware(cfgProvider config.ConfigProvider) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			cfg, err := cfgProvider.GetConfig()
			if err != nil {
				return next(c)
			}
			if !IsLoopbackBind(cfg.Host) {
				return next(c)
			}
			if IsAllowedHost(c.Request().Host, cfg.CORS.AllowOrigins) {
				return next(c)
			}
			return echo.NewHTTPError(http.StatusForbidden, "host not allowed")
		}
	}
}

// IsLoopbackBind reports whether the configured listen host is a loopback
// address. An empty host or 0.0.0.0 listens on every interface and is not.
func IsLoopbackBind(host string) bool {
	host = strings.Trim(host, "[]")
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

// IsAllowedHost reports whether a request Host header (with or without a
// port) may be served by a loopback-bound server.
func IsAllowedHost(requestHost string, allowOrigins []string) bool {
	hostname := stripPort(requestHost)
	if hostname == "" {
		return false
	}
	if isLocalhostName(hostname) {
		return true
	}
	// An IP address names a machine directly, so it is always allowed.
	if net.ParseIP(hostname) != nil {
		return true
	}
	for _, origin := range allowOrigins {
		u, err := url.Parse(origin)
		if err != nil || u.Hostname() == "" {
			continue
		}
		if strings.EqualFold(u.Hostname(), hostname) {
			return true
		}
	}
	return false
}

func isLocalhostName(hostname string) bool {
	hostname = strings.ToLower(strings.TrimSuffix(hostname, "."))
	return hostname == "localhost" || strings.HasSuffix(hostname, ".localhost")
}

func stripPort(hostport string) string {
	if host, _, err := net.SplitHostPort(hostport); err == nil {
		return strings.Trim(host, "[]")
	}
	return strings.Trim(hostport, "[]")
}
