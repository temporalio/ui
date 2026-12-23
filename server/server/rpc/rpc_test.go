package rpc

import (
	"context"
	"net"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

func TestUserAgent(t *testing.T) {
	tests := []struct {
		name                string
		uiVersion           string
		distribution        string
		distributionVersion string
		want                string
	}{
		{
			name:                "cli with a distribution version",
			uiVersion:           "2.50.1",
			distribution:        "cli",
			distributionVersion: "1.8.3",
			want:                "temporal-ui/2.50.1 (cli; 1.8.3)",
		},
		{
			name:         "docker with no distribution version",
			uiVersion:    "2.57.0",
			distribution: "docker",
			want:         "temporal-ui/2.57.0 (docker)",
		},
		{
			name:      "no distribution",
			uiVersion: "2.60.1",
			want:      "temporal-ui/2.60.1",
		},
		{
			name:                "distribution version without a distribution",
			uiVersion:           "2.60.1",
			distributionVersion: "1.8.3",
			want:                "temporal-ui/2.60.1",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assert.Equal(t, tt.want, UserAgent(tt.uiVersion, tt.distribution, tt.distributionVersion))
		})
	}
}

func TestDialSendsUserAgent(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)

	received := make(chan []string, 1)
	server := grpc.NewServer(grpc.UnknownServiceHandler(func(_ any, stream grpc.ServerStream) error {
		md, _ := metadata.FromIncomingContext(stream.Context())
		received <- md.Get("user-agent")
		return status.Error(codes.Unimplemented, "test")
	}))
	go func() { _ = server.Serve(listener) }()
	t.Cleanup(server.Stop)

	conn, err := Dial(listener.Addr().String(), nil, "temporal-ui/2.50.1 (cli; 1.8.3)")
	require.NoError(t, err)
	t.Cleanup(func() { _ = conn.Close() })

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err = conn.Invoke(ctx, "/test.Service/Method", &emptyMessage{}, &emptyMessage{})
	require.Equal(t, codes.Unimplemented, status.Code(err))

	userAgent := <-received
	require.Len(t, userAgent, 1)
	assert.Regexp(t, `^temporal-ui/2\.50\.1 \(cli; 1\.8\.3\) grpc-go/`, userAgent[0])
}

type emptyMessage struct{}

func (*emptyMessage) Reset()         {}
func (*emptyMessage) String() string { return "" }
func (*emptyMessage) ProtoMessage()  {}
