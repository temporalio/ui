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
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestValidateReturnURL(t *testing.T) {
	allowed := []string{"https://cloud.example.com"}
	const host = "ui.example.com"

	for _, test := range []struct {
		name      string
		returnURL string
		ok        bool
	}{
		{"empty", "", true},
		{"relative path", "/namespaces/default/workflows", true},
		{"relative path with query", "/namespaces?query=a%2Fb", true},
		{"backslash in query", `/namespaces/default/workflows?query=WorkflowId%3D%22a\b%22`, true},
		{"backslash in fragment", `/namespaces/default#a\b`, true},
		{"same host", "https://ui.example.com/namespaces", true},
		{"allowed origin", "https://cloud.example.com/namespaces", true},

		{"other host", "https://evil.com/", false},
		{"protocol-relative", "//evil.com/", false},
		{"three slashes", "///evil.com", false},
		{"four slashes", "////evil.com", false},
		{"leading space", " //evil.com", false},
		{"trailing space", "/namespaces ", false},
		{"backslash after slash", `/\evil.com`, false},
		{"two backslashes", `\\evil.com`, false},
		{"backslash in absolute URL", `https:\\evil.com`, false},
		{"opaque https", "https:evil.com", false},
		{"javascript", "javascript:alert(1)", false},
		{"data", "data:text/html,hi", false},
		{"userinfo on same host", "https://user@ui.example.com/", false},
		{"userinfo hiding host", "https://ui.example.com@evil.com/", false},
		{"same host other scheme", "ftp://ui.example.com/", false},
		{"allowed host wrong scheme", "http://cloud.example.com/", false},
		{"tab in path", "/\t/evil.com", false},
		{"newline in path", "/\n/evil.com", false},
	} {
		t.Run(test.name, func(t *testing.T) {
			err := validateReturnURL(test.returnURL, allowed, host)
			if test.ok {
				assert.NoError(t, err)
			} else {
				assert.Error(t, err)
			}
		})
	}
}

func TestCallbackReturnURL(t *testing.T) {
	allowed := []string{"https://cloud.example.com"}
	const callbackHost = "ui.example.com"

	for _, test := range []struct {
		name      string
		returnURL string
		want      string
	}{
		{"empty goes home", "", "/"},
		{"relative path kept", "/namespaces/default", "/namespaces/default"},
		{"allowed origin kept", "https://cloud.example.com/x", "https://cloud.example.com/x"},
		{"callback host kept", "https://ui.example.com/x", "https://ui.example.com/x"},
		{"backslash in a planted cookie goes home", `/\evil.com`, "/"},
		{"three slashes in a planted cookie goes home", "///evil.com", "/"},
		{"other host in a planted cookie goes home", "https://evil.com/", "/"},
		{"javascript in a planted cookie goes home", "javascript:alert(1)", "/"},
	} {
		t.Run(test.name, func(t *testing.T) {
			assert.Equal(t, test.want, callbackReturnURL(test.returnURL, allowed, callbackHost))
		})
	}
}

func TestPlantedNonceHostIsIgnored(t *testing.T) {
	// Extra fields in a planted cookie, such as a host, must not widen what
	// the callback accepts.
	n, err := nonceFromString(base64.RawURLEncoding.EncodeToString(
		[]byte(`{"nonce":"n","return_url":"https://xyz.com/","host":"xyz.com"}`)))
	assert.NoError(t, err)
	assert.Equal(t, "/", callbackReturnURL(n.ReturnURL, nil, "ui.example.com"))
}

func TestSameHostReturnPath(t *testing.T) {
	const host = "127.0.0.1:8080"

	for _, test := range []struct {
		name      string
		returnURL string
		want      string
	}{
		{"same host becomes a path", "http://127.0.0.1:8080/namespaces/default/workflows?query=a%2Fb#top", "/namespaces/default/workflows?query=a%2Fb#top"},
		{"same host root", "http://127.0.0.1:8080", "/"},
		{"same host with double slash path goes home", "http://127.0.0.1:8080//evil.com", "/"},
		{"relative path unchanged", "/namespaces", "/namespaces"},
		{"other host unchanged", "https://cloud.example.com/x", "https://cloud.example.com/x"},
		{"empty unchanged", "", ""},
	} {
		t.Run(test.name, func(t *testing.T) {
			assert.Equal(t, test.want, sameHostReturnPath(test.returnURL, host))
		})
	}
}
