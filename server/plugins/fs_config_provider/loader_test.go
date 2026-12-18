// The MIT License
//
// Copyright (c) 2020 Temporal Technologies Inc.  All rights reserved.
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
// THE SOFTWARE.

package fs_config_provider

import (
	"io/ioutil"
	"os"
	"testing"
	"time"

	"github.com/stretchr/testify/require"
	"github.com/stretchr/testify/suite"
	"github.com/temporalio/ui-server/v2/server/config"
)

const fileMode = os.FileMode(0644)

type (
	LoaderSuite struct {
		*require.Assertions
		suite.Suite
	}

	itemsConfig struct {
		Item1 string `yaml:"item1"`
		Item2 string `yaml:"item2"`
	}

	testConfig struct {
		Items itemsConfig `yaml:"items"`
	}
)

func TestLoaderSuite(t *testing.T) {
	suite.Run(t, new(LoaderSuite))
}

func TestBannerFromEnv(t *testing.T) {
	// The old environment variable must not configure the banner.
	t.Setenv("TEMPORAL_BANNER_TEXT", "STAGING")

	for _, test := range []struct {
		name  string
		text  string
		color string
		set   bool
		want  config.Banner
	}{
		{name: "unset"},
		{name: "empty", set: true},
		{name: "text only", text: "PRODUCTION us-east-1", set: true},
		{name: "text and color", text: "Test", color: "Warning", set: true, want: config.Banner{Text: "Test", Color: "warning"}},
		{name: "trimmed values", text: " Test ", color: " INFO ", set: true, want: config.Banner{Text: "Test", Color: "info"}},
		{name: "success", text: "Test", color: "SUCCESS", set: true, want: config.Banner{Text: "Test", Color: "success"}},
		{name: "neutral", text: "Test", color: " Neutral ", set: true, want: config.Banner{Text: "Test", Color: "neutral"}},
		{name: "danger", text: "Test", color: "DANGER", set: true, want: config.Banner{Text: "Test", Color: "danger"}},
		{name: "error", text: "Test", color: "error", set: true, want: config.Banner{Text: "Test", Color: "error"}},
		{name: "accent", text: "Test", color: "Accent", set: true, want: config.Banner{Text: "Test", Color: "accent"}},
		{name: "backslash", text: `Test\region`, color: "info", set: true, want: config.Banner{Text: `Test\region`, Color: "info"}},
		{name: "color only", color: "success", set: true},
		{name: "unknown color", text: "Test", color: "purple", set: true},
		{name: "custom color", text: "Test", color: "#ff0000", set: true},
		{name: "blank color", text: "Test", color: "   ", set: true},
		{name: "blank text", text: "   ", color: "info", set: true},
		{name: "double quotes", text: `"Test"`, color: "info", set: true},
		{name: "single quotes", text: "'Test'", color: "info", set: true},
		{name: "ampersand", text: "Test & staging", color: "info", set: true},
		{name: "colon", text: "Test: staging", color: "info", set: true},
		{name: "newlines", text: " Test\nregion", color: "info", set: true},
		{name: "control characters", text: "Test\x01region", color: "info", set: true},
		{name: "malformed color", text: "Test", color: "\"warning\"\nother: [", set: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Setenv("TEMPORAL_UI_BANNER_TEXT", test.text)
			t.Setenv("TEMPORAL_UI_BANNER_COLOR", test.color)
			if !test.set {
				require.NoError(t, os.Unsetenv("TEMPORAL_UI_BANNER_TEXT"))
				require.NoError(t, os.Unsetenv("TEMPORAL_UI_BANNER_COLOR"))
			}

			cfg, err := LoadConfig("../../config", "docker")

			require.NoError(t, err)
			require.Equal(t, test.want, cfg.Banner)
		})
	}
}

func TestDefaultWorkflowColumnsFromEnv(t *testing.T) {
	for _, test := range []struct {
		name  string
		value string
		set   bool
		want  []string
	}{
		{name: "unset"},
		{name: "empty", set: true},
		{name: "trimmed values", value: "Status, Workflow ID ,Type,Task Queue", set: true, want: []string{"Status", "Workflow ID", "Type", "Task Queue"}},
		{name: "order kept past ten entries", value: "A,B,C,D,E,F,G,H,I,J,K,L", set: true, want: []string{"A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"}},
		{name: "yaml special characters", value: `Team: Owner,#Priority,"Quoted",a\b`, set: true, want: []string{"Team: Owner", "#Priority", `"Quoted"`, `a\b`}},
	} {
		t.Run(test.name, func(t *testing.T) {
			t.Setenv("TEMPORAL_DEFAULT_WORKFLOW_COLUMNS", test.value)
			if !test.set {
				require.NoError(t, os.Unsetenv("TEMPORAL_DEFAULT_WORKFLOW_COLUMNS"))
			}

			cfg, err := LoadConfig("../../config", "docker")

			require.NoError(t, err)
			require.Equal(t, test.want, cfg.DefaultWorkflowColumns)
		})
	}
}

func TestBannerFromYAML(t *testing.T) {
	for _, test := range []struct {
		name string
		yaml string
		want config.Banner
	}{
		{name: "omitted", yaml: "enableUi: true\n"},
		{name: "text only", yaml: "banner:\n  text: Test\n"},
		{name: "color only", yaml: "banner:\n  color: Warning\n"},
		{name: "text and color", yaml: "banner:\n  text: \"Test\"\n  color: \"Warning\"\n", want: config.Banner{Text: "Test", Color: "warning"}},
		{name: "null banner", yaml: "banner: null\n"},
		{name: "empty banner", yaml: "banner: {}\n"},
		{name: "string banner", yaml: "banner: invalid\n"},
		{name: "number banner", yaml: "banner: 42\n"},
		{name: "boolean banner", yaml: "banner: true\n"},
		{name: "array banner", yaml: "banner: [Test, Warning]\n"},
		{name: "number text", yaml: "banner:\n  text: 42\n  color: info\n"},
		{name: "boolean text", yaml: "banner:\n  text: true\n  color: info\n"},
		{name: "array text", yaml: "banner:\n  text: [Test]\n  color: info\n"},
		{name: "object text", yaml: "banner:\n  text: {label: Test}\n  color: info\n"},
		{name: "null text", yaml: "banner:\n  text: null\n  color: info\n"},
		{name: "number color", yaml: "banner:\n  text: Test\n  color: 42\n"},
		{name: "object color", yaml: "banner:\n  text: Test\n  color: {name: info}\n"},
		{name: "null color", yaml: "banner:\n  text: Test\n  color: null\n"},
		{name: "unknown color", yaml: "banner:\n  text: Test\n  color: purple\n"},
		{name: "misspelled field", yaml: "banner:\n  text: Test\n  colour: warning\n"},
	} {
		t.Run(test.name, func(t *testing.T) {
			dir := t.TempDir()
			require.NoError(t, os.WriteFile(path(dir, "development.yaml"), []byte(test.yaml), fileMode))

			cfg, err := LoadConfig(dir, "development")

			require.NoError(t, err)
			require.Equal(t, test.want, cfg.Banner)
		})
	}
}

func TestDevelopmentExtensionExampleIsOptIn(t *testing.T) {
	t.Setenv("TEMPORAL_UI_EXTENSION_EXAMPLE_ENABLED", "")
	t.Setenv("TEMPORAL_UI_EXTENSION_AUTH_EXAMPLE_ENABLED", "")

	cfg, err := LoadConfig("../../config", "development")
	require.NoError(t, err)
	require.False(t, cfg.CustomUI.Enabled)
	require.Len(t, cfg.CustomUI.IframeExtensions, 2)
}

func TestDevelopmentExtensionExampleCanBeEnabled(t *testing.T) {
	t.Setenv("TEMPORAL_UI_EXTENSION_EXAMPLE_ENABLED", "true")
	t.Setenv("TEMPORAL_UI_EXTENSION_AUTH_EXAMPLE_ENABLED", "")

	cfg, err := LoadConfig("../../config", "development")
	require.NoError(t, err)
	require.True(t, cfg.CustomUI.Enabled)
	require.Equal(t, "local-extension-example", cfg.CustomUI.IframeExtensions[0].ID)
	require.Equal(t, "http://127.0.0.1:8090", cfg.CustomUI.IframeExtensions[0].AllowedOrigin)
	require.Empty(t, cfg.CustomUI.IframeExtensions[0].Permissions)
}

func TestDevelopmentExtensionAuthExampleCanBeEnabled(t *testing.T) {
	t.Setenv("TEMPORAL_UI_EXTENSION_EXAMPLE_ENABLED", "")
	t.Setenv("TEMPORAL_UI_EXTENSION_AUTH_EXAMPLE_ENABLED", "true")

	cfg, err := LoadConfig("../../config", "development")
	require.NoError(t, err)
	require.True(t, cfg.CustomUI.Enabled)
	require.Equal(t, "local-extension-auth-example", cfg.CustomUI.IframeExtensions[1].ID)
	require.Equal(t, "http://127.0.0.1:8091", cfg.CustomUI.IframeExtensions[1].AllowedOrigin)
	// Loopback HTTP extensions are never privileged, so the auth example
	// establishes its own session instead of receiving host context.
	require.Empty(t, cfg.CustomUI.IframeExtensions[1].Permissions)
	require.False(t, cfg.CustomUI.IframeExtensions[1].Sandbox.AllowSameOrigin)
}

func (s *LoaderSuite) SetupTest() {
	s.Assertions = require.New(s.T())
}

func (s *LoaderSuite) TestBaseYaml() {

	dir, err := ioutil.TempDir("", "loader.testBaseYaml")
	s.Nil(err)
	defer os.RemoveAll(dir)

	data := buildConfig("")
	err = ioutil.WriteFile(path(dir, "base.yaml"), []byte(data), fileMode)
	s.Nil(err)

	envs := []string{"", "prod"}

	for _, env := range envs {
		var cfg testConfig
		err = Load(dir, &cfg, env)
		s.Nil(err)
		s.Equal("hello_", cfg.Items.Item1)
		s.Equal("world_", cfg.Items.Item2)
	}
}

func (s *LoaderSuite) TestHierarchy() {
	dir, err := ioutil.TempDir("", "loader.testHierarchy")
	s.Nil(err)
	defer os.RemoveAll(dir)

	s.createFile(dir, "base.yaml", "")
	s.createFile(dir, "development.yaml", "development")
	s.createFile(dir, "prod.yaml", "prod")
	s.createFile(dir, "prod_dca.yaml", "prod")

	testCases := []struct {
		env   string
		item1 string
		item2 string
	}{
		{"", "hello_development", "world_development"},
		{"development", "hello_development", "world_development"},
		{"prod", "hello_prod", "world_prod"},
	}

	for _, tc := range testCases {
		var cfg testConfig
		err = Load(dir, &cfg, tc.env)
		s.Nil(err)
		s.Equal(tc.item1, cfg.Items.Item1)
		s.Equal(tc.item2, cfg.Items.Item2)
	}
}

func (s *LoaderSuite) TestInvalidPath() {
	var cfg testConfig
	err := Load("", &cfg, "prod")
	s.NotNil(err)
}

func (s *LoaderSuite) createFile(dir string, file string, env string) {
	err := ioutil.WriteFile(path(dir, file), []byte(buildConfig(env)), fileMode)
	s.Nil(err)
}

func buildConfig(env string) string {
	item1 := "hello_" + env
	item2 := "world_" + env
	return `
    items:
      item1: ` + item1 + `
      item2: ` + item2
}

// TestDockerConfigSessionDefaultsAreUnset pins the defaults for the auth duration
// settings in docker.yaml. Both must render to an unset duration, so that adding
// them does not silently start expiring sessions, or shorten refresh cookies, for
// Docker deployments that set neither environment variable.
func TestDockerConfigSessionDefaultsAreUnset(t *testing.T) {
	t.Setenv("TEMPORAL_AUTH_ENABLED", "true")

	cfg, err := LoadConfig("../../config", "docker")
	require.NoError(t, err)

	require.Zero(t, cfg.Auth.MaxSessionDuration, "TEMPORAL_MAX_SESSION_DURATION must default to unset")
	require.Len(t, cfg.Auth.Providers, 1)
	require.Zero(t, cfg.Auth.Providers[0].RefreshTokenDuration, "TEMPORAL_AUTH_REFRESH_TOKEN_DURATION must default to unset")
}

// TestDockerConfigSessionDurationsFromEnv covers the reason these fields were added
// to docker.yaml: without them a Docker operator has no way to set either value
// short of supplying a wholly custom config file.
func TestDockerConfigSessionDurationsFromEnv(t *testing.T) {
	t.Setenv("TEMPORAL_AUTH_ENABLED", "true")
	t.Setenv("TEMPORAL_MAX_SESSION_DURATION", "8h")
	t.Setenv("TEMPORAL_AUTH_REFRESH_TOKEN_DURATION", "24h")

	cfg, err := LoadConfig("../../config", "docker")
	require.NoError(t, err)

	require.Equal(t, 8*time.Hour, cfg.Auth.MaxSessionDuration)
	require.Len(t, cfg.Auth.Providers, 1)
	require.Equal(t, 24*time.Hour, cfg.Auth.Providers[0].RefreshTokenDuration)
}
