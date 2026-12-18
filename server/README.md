# ui-server

[![Publish Docker image](https://github.com/temporalio/ui-server/actions/workflows/docker.yml/badge.svg)](https://github.com/temporalio/ui-server/actions/workflows/docker.yml)

## Development

https://github.com/temporalio/ui-server is automatically updated to mirror
changes to https://github.com/temporalio/ui/tree/main/server; commits should be
made to the UI repository.

For contributions follow UI's development guide https://github.com/temporalio/ui

### Hot Reloading

The development server uses [Air](https://github.com/air-verse/air) for automatic hot reloading when Go source files change. Air will be automatically installed on first run in development mode, which may take a moment.

## Configuration

### Environment banner

Set `TEMPORAL_UI_BANNER_TEXT=PRODUCTION` and `TEMPORAL_UI_BANNER_COLOR=info`
when running the Docker image to show a persistent banner and prefix browser page titles
with `PRODUCTION | `. The banner also appears on the login screen and cannot
be dismissed. Fullscreen tables and payloads cover the banner until they are closed.

Set `TEMPORAL_UI_BANNER_COLOR` to choose a color preset:

```bash
export TEMPORAL_UI_BANNER_TEXT="Test"
export TEMPORAL_UI_BANNER_COLOR="Warning"
```

For a custom YAML configuration or `server/config/development.yaml`, set:

```yaml
banner:
  text: "Test"
  color: "Warning"
```

Supported colors are `neutral` (greyscale), `info` (blue), `warning` (amber),
`success` (green), `danger` (red), `error` (orange), and `accent` (purple).
Values are case-insensitive and surrounding whitespace is ignored.
Both text and color are required. Missing, empty, or invalid values disable
the banner and page-title prefix without causing an error. Presets use the UI's existing
background, border, and text colors, adapting to light and dark themes. Custom colors
are not supported.

The development configuration uses literal strings. To read environment
variables instead, use the following in a configuration with `# enable-template`
at the top, as in the Docker configuration:

```yaml
banner:
  text: {{ env "TEMPORAL_UI_BANNER_TEXT" | yamlString }}
  color: {{ env "TEMPORAL_UI_BANNER_COLOR" | yamlString }}
```

Use a single-line plain-text label. Quotes, ampersands, colons, newlines, and
control characters are not supported; labels containing them disable the banner.
The `yamlString` template helper safely quotes environment values so invalid
banner values cannot break YAML parsing.

Restart the UI server after changing the environment variable and reload
open browser tabs.

### Default workflow columns

Set `TEMPORAL_DEFAULT_WORKFLOW_COLUMNS` to a comma-separated list to choose the
columns the Workflows list shows by default:

```bash
export TEMPORAL_DEFAULT_WORKFLOW_COLUMNS="Status,Workflow ID,Type,Task Queue,CustomerId"
```

For a custom YAML configuration or `server/config/development.yaml`, set:

```yaml
defaultWorkflowColumns:
  - Status
  - Workflow ID
  - Type
  - Task Queue
  - CustomerId
```

Use the column names shown in the UI, such as `Workflow ID` or `Task Queue`, or
the names of custom search attributes. Names are case-sensitive. The list applies
to every namespace. Names a namespace cannot show, such as a custom search
attribute it does not have, are skipped there. If no name is left, the UI uses
its built-in default columns.

The default applies to users who have not changed the Workflows columns of a
namespace. Column changes are saved in the browser and take precedence. Users
can choose **Reset to default columns** in the column configuration drawer to
go back to the default.

Earlier versions saved the built-in default columns for every namespace the
first time a user changed the Workflows columns in any namespace. Those users
see the server default only after they choose **Reset to default columns** in
each namespace.

Restart the UI server after changing the environment variable and reload
open browser tabs.

### CORS Settings

The server supports flexible CORS configuration through YAML config files:

```yaml
cors:
  allowOrigins:
    - "https://example.com"
    - "https://app.example.com"
  unsafeAllowAllOrigins: false  # Default: false
  cookieInsecure: false
```

**Configuration Options:**

- `allowOrigins`: List of explicitly allowed origins for CORS requests
- `unsafeAllowAllOrigins`: **⚠️ UNSAFE** - When `true`, allows any origin that makes a request. Only enable for development/testing environments
- `cookieInsecure`: Allow CSRF cookies over insecure connections (useful for VPN scenarios)

**Security Note:** The `unsafeAllowAllOrigins` setting bypasses CORS security and should never be enabled in production. It dynamically allows the requesting origin, which can expose your API to cross-origin attacks.

### Allowed Hosts

When `host` is a loopback address (`127.0.0.1`, `::1` or `localhost`), the server
only answers requests whose `Host` header is `localhost`, a `*.localhost` name or
an IP address. `temporal server start-dev` uses this setup by default. If a
reverse proxy on the same machine forwards another name as `Host`, list it:

```yaml
host: 127.0.0.1
allowedHosts:
  - "temporal.example.com"
```

The `TEMPORAL_UI_ALLOWED_HOSTS` environment variable adds comma-separated
entries to `allowedHosts`. The server reads it directly, so it also works with
`temporal server start-dev`, which has no config file:

```sh
TEMPORAL_UI_ALLOWED_HOSTS=host.docker.internal temporal server start-dev
```

- Entries are host names; a port in the entry or the request is ignored.
- `"*"` (in the file or the variable) serves any `Host`.
- `/healthz` is served for any `Host`.
- `cors.allowOrigins` and `cors.unsafeAllowAllOrigins` do not affect this check.
  They list the pages that may call the server, and `Host` names the server.
- When `host` is empty, `0.0.0.0` or another interface, the check is off.

## To View gRPC routes:
[Temporal API Workflowservice](https://github.com/temporalio/api/blob/master/temporal/api/workflowservice/v1/service.proto)
