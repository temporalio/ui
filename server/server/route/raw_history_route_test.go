package route

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/coreos/go-oidc/v3/oidc"
	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.temporal.io/api/history/v1"
	"go.temporal.io/api/workflowservice/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/metadata"

	"github.com/temporalio/ui-server/v2/server/auth"
	"github.com/temporalio/ui-server/v2/server/config"
)

// historyBackend is a loopback WorkflowService that records the metadata of
// each GetWorkflowExecutionHistory call.
type historyBackend struct {
	workflowservice.UnimplementedWorkflowServiceServer

	mu    sync.Mutex
	calls []metadata.MD
}

func (b *historyBackend) GetWorkflowExecutionHistory(
	ctx context.Context,
	_ *workflowservice.GetWorkflowExecutionHistoryRequest,
) (*workflowservice.GetWorkflowExecutionHistoryResponse, error) {
	md, _ := metadata.FromIncomingContext(ctx)
	b.mu.Lock()
	b.calls = append(b.calls, md)
	b.mu.Unlock()

	return &workflowservice.GetWorkflowExecutionHistoryResponse{
		History: &history.History{Events: []*history.HistoryEvent{{EventId: 42}}},
	}, nil
}

func (b *historyBackend) callCount() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	return len(b.calls)
}

func startHistoryBackend(t *testing.T) (*historyBackend, string) {
	t.Helper()
	lis, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)

	backend := &historyBackend{}
	srv := grpc.NewServer()
	workflowservice.RegisterWorkflowServiceServer(srv, backend)
	go func() { _ = srv.Serve(lis) }()
	t.Cleanup(srv.Stop)

	return backend, lis.Addr().String()
}

const rawHistoryPath = "/api/v1/namespaces/test/workflows/synthetic/run/test-run/history.json"

func newAPIRoutesWithAuth(t *testing.T, address string) *echo.Echo {
	t.Helper()
	cfgProvider := newRouteTestConfigProvider(t, &config.Config{
		TemporalGRPCAddress: address,
		Auth:                config.Auth{Enabled: true},
	})

	auth.SetVerifier(oidc.NewVerifier("https://issuer.invalid", nil, &oidc.Config{ClientID: "test-client"}))
	t.Cleanup(func() { auth.SetVerifier(nil) })

	e := echo.New()
	require.NoError(t, SetAPIRoutes(e, cfgProvider, nil))
	return e
}

// Regression test for unauthenticated raw history downloads: with UI auth on,
// the history.json route must reject a caller the rest of the API rejects,
// before it calls the backend.
func TestRawHistoryRouteRequiresAuth(t *testing.T) {
	backend, address := startHistoryBackend(t)
	e := newAPIRoutesWithAuth(t, address)

	for _, test := range []struct {
		name          string
		authorization string
	}{
		{"no credentials", ""},
		{"malformed bearer token", "Bearer not-a-jwt"},
	} {
		t.Run(test.name, func(t *testing.T) {
			for _, path := range []string{"/api/v1/namespaces", rawHistoryPath} {
				req := httptest.NewRequest(http.MethodGet, path, nil)
				if test.authorization != "" {
					req.Header.Set(echo.HeaderAuthorization, test.authorization)
				}
				rec := httptest.NewRecorder()

				e.ServeHTTP(rec, req)

				assert.Equal(t, http.StatusUnauthorized, rec.Code, path)
				assert.NotContains(t, rec.Body.String(), "event_id", path)
			}
		})
	}

	assert.Zero(t, backend.callCount(), "the backend must not be called for an unauthenticated request")
}

// With auth off, the route still works and the caller's Authorization header
// reaches the backend, so the server's authorizer decides access.
func TestRawHistoryRouteForwardsAuthorization(t *testing.T) {
	backend, address := startHistoryBackend(t)
	cfgProvider := newRouteTestConfigProvider(t, &config.Config{TemporalGRPCAddress: address})

	e := echo.New()
	require.NoError(t, SetAPIRoutes(e, cfgProvider, nil))

	req := httptest.NewRequest(http.MethodGet, rawHistoryPath, nil)
	req.Header.Set(echo.HeaderAuthorization, "Bearer caller-token")
	rec := httptest.NewRecorder()

	e.ServeHTTP(rec, req)

	assert.Equal(t, http.StatusOK, rec.Code)
	assert.Contains(t, rec.Body.String(), `"event_id":42`)
	require.Equal(t, 1, backend.callCount())
	assert.Equal(t, []string{"Bearer caller-token"}, backend.calls[0].Get("authorization"))
}
