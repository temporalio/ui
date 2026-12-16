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
	"os"
	"strings"

	"github.com/labstack/echo/v4"
	"github.com/temporalio/ui-server/v2/server/config"
)

// HealthPath is served for any Host, since probes often use a service name.
const HealthPath = "/healthz"

// AllowedHostsEnv adds comma-separated entries to allowedHosts. It is read
// directly, not through a config file, so it also works where the config is
// built in code, such as `temporal server start-dev`.
const AllowedHostsEnv = "TEMPORAL_UI_ALLOWED_HOSTS"

// Middleware checks the Host header when the server listens on a loopback
// address, as `temporal server start-dev` does by default. It then serves
// only requests whose Host is localhost, an IP address, or listed in
// allowedHosts or TEMPORAL_UI_ALLOWED_HOSTS; "*" in either turns the check
// off. Everything else gets a 403.
//
// The Host header names this server, which is a different list from
// cors.allowOrigins (the pages that may call it), so CORS settings, including
// a "*" origin or cors.unsafeAllowAllOrigins, do not allow extra hosts.
//
// A server bound to 0.0.0.0 or another interface is reached under names it
// cannot know, so the check is skipped there.
func Middleware(cfgProvider config.ConfigProvider) echo.MiddlewareFunc {
	envHosts := splitHosts(os.Getenv(AllowedHostsEnv))
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			if c.Path() == HealthPath {
				return next(c)
			}
			cfg, err := cfgProvider.GetConfig()
			if err != nil {
				c.Logger().Errorf("host check: reading config: %v", err)
				return echo.NewHTTPError(http.StatusInternalServerError)
			}
			if !IsLoopbackBind(cfg.Host) {
				return next(c)
			}
			allowed := append(append([]string{}, cfg.AllowedHosts...), envHosts...)
			if IsAllowedHost(c.Request().Host, allowed) {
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
// port) may be served by a loopback-bound server. Entries in allowedHosts are
// host names, with or without a port; the port is not compared.
func IsAllowedHost(requestHost string, allowedHosts []string) bool {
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
	for _, allowed := range allowedHosts {
		if allowed == "*" {
			return true
		}
		if strings.EqualFold(normalize(stripPort(allowed)), normalize(hostname)) {
			return true
		}
	}
	return false
}

func isLocalhostName(hostname string) bool {
	hostname = normalize(hostname)
	return hostname == "localhost" || strings.HasSuffix(hostname, ".localhost")
}

func normalize(hostname string) string {
	return strings.ToLower(strings.TrimSuffix(strings.TrimSpace(hostname), "."))
}

func stripPort(hostport string) string {
	if host, _, err := net.SplitHostPort(hostport); err == nil {
		return strings.Trim(host, "[]")
	}
	return strings.Trim(hostport, "[]")
}

func splitHosts(value string) []string {
	var hosts []string
	for _, h := range strings.Split(value, ",") {
		if h = strings.TrimSpace(h); h != "" {
			hosts = append(hosts, h)
		}
	}
	return hosts
}
