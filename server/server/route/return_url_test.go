package route

import (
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
		{"same host", "https://ui.example.com/namespaces", true},
		{"allowed origin", "https://cloud.example.com/namespaces", true},

		{"other host", "https://evil.com/", false},
		{"protocol-relative", "//evil.com/", false},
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
	const host = "ui.example.com"

	for _, test := range []struct {
		name      string
		returnURL string
		want      string
	}{
		{"empty goes home", "", "/"},
		{"relative path kept", "/namespaces/default", "/namespaces/default"},
		{"allowed origin kept", "https://cloud.example.com/x", "https://cloud.example.com/x"},
		{"backslash in a planted cookie goes home", `/\evil.com`, "/"},
		{"other host in a planted cookie goes home", "https://evil.com/", "/"},
		{"javascript in a planted cookie goes home", "javascript:alert(1)", "/"},
	} {
		t.Run(test.name, func(t *testing.T) {
			assert.Equal(t, test.want, callbackReturnURL(test.returnURL, allowed, host))
		})
	}
}
