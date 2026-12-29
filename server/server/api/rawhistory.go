package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"

	"github.com/grpc-ecosystem/grpc-gateway/v2/runtime"
	"github.com/labstack/echo/v4"
	"go.temporal.io/api/common/v1"
	"go.temporal.io/api/workflowservice/v1"
	"golang.org/x/net/context"
	"google.golang.org/grpc"

	"github.com/temporalio/ui-server/v2/server/auth"
	"github.com/temporalio/ui-server/v2/server/config"
)

const WorkflowRawHistoryUrl = "/namespaces/:namespace/workflows/:workflow/run/:runid/history.json"

const getWorkflowExecutionHistoryMethod = "/temporal.api.workflowservice.v1.WorkflowService/GetWorkflowExecutionHistory"

// WorkflowRawHistoryHandler streams a workflow's full history as a JSON array.
//
// It applies the same checks as TemporalAPIHandler: the caller must pass
// auth.ValidateAuthHeaderExists, and the backend call carries the caller's
// Authorization header and the configured forward headers, so the server's
// claim mapper and authorizer decide access for this caller rather than for
// the UI server's own connection.
func WorkflowRawHistoryHandler(
	cfgProvider *config.ConfigProviderWithRefresh,
	apiMiddleware []Middleware,
	service IWorkflowService,
) echo.HandlerFunc {
	return func(c echo.Context) error {
		if err := auth.ValidateAuthHeaderExists(c, cfgProvider); err != nil {
			return err
		}

		// url decode workflow param
		value := c.Param("workflow")
		decodedValue, err := url.QueryUnescape(value)
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, fmt.Sprintf("Invalid workflow ID: %s", value))
		}

		req := c.Request()
		mux := newTemporalServeMux(c, apiMiddleware)
		ctx, err := runtime.AnnotateContext(req.Context(), mux, req, getWorkflowExecutionHistoryMethod)
		if err != nil {
			return echo.NewHTTPError(http.StatusBadRequest, err.Error())
		}

		rh := NewRawHistory().
			SetIDs(
				c.Param("namespace"),
				decodedValue,
				c.Param("runid"),
			).
			SetContext(ctx).
			SetWorkflowService(service)

		// Fetch the first page before writing anything, so that a denied or
		// failed request gets a real error status instead of a 200.
		if err := rh.FetchFirstPage(); err != nil {
			_, outbound := runtime.MarshalerForRequest(mux, req)
			runtime.HTTPError(ctx, mux, outbound, c.Response(), req, err)
			return nil
		}

		// Set headers for JSON streaming
		c.Response().Header().Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
		c.Response().WriteHeader(http.StatusOK)

		// Stream the history events
		return rh.SetWriter(c.Response().Writer).StreamEvents()
	}
}

type IWorkflowService interface {
	GetWorkflowExecutionHistory(
		ctx context.Context,
		in *workflowservice.GetWorkflowExecutionHistoryRequest,
		opts ...grpc.CallOption,
	) (*workflowservice.GetWorkflowExecutionHistoryResponse, error)
}

func NewRawHistory() *RawHistory {
	return &RawHistory{}
}

type RawHistory struct {
	namespace  string
	workflowID string
	runID      string

	writtenCount int
	firstPage    *workflowservice.GetWorkflowExecutionHistoryResponse

	context context.Context
	writer  http.ResponseWriter
	encoder *json.Encoder
	service IWorkflowService
}

func (rh *RawHistory) SetIDs(
	namespace string,
	workflowID string,
	runID string,
) *RawHistory {
	rh.namespace = namespace
	rh.workflowID = workflowID
	rh.runID = runID

	return rh
}

func (rh *RawHistory) SetContext(c context.Context) *RawHistory {
	rh.context = c

	return rh
}

func (rh *RawHistory) SetWriter(w http.ResponseWriter) *RawHistory {
	rh.writer = w
	rh.encoder = json.NewEncoder(rh.writer)

	return rh
}

func (rh *RawHistory) SetWorkflowService(service IWorkflowService) *RawHistory {
	rh.service = service

	return rh
}

// FetchFirstPage requests the first page of history now. StreamEvents then
// writes it before requesting the rest.
func (rh *RawHistory) FetchFirstPage() error {
	response, err := rh.fetchPage(nil)
	if err != nil {
		return err
	}

	rh.firstPage = response
	return nil
}

func (rh *RawHistory) StreamEvents() error {
	// Write opening of response object
	fmt.Fprint(rh.writer, "[")

	// Write the history events
	err := rh.streamEvents()
	if err != nil {
		rh.handleError(err)
	}

	fmt.Fprint(rh.writer, "]")
	return nil
}

// streamEvents handles the actual event streaming with pagination
func (rh *RawHistory) streamEvents() error {
	var nextPageToken []byte
	isFirstEvent := true

	writer := rh.writer
	encoder := rh.encoder

	for {
		// Get a page of history
		var response *workflowservice.GetWorkflowExecutionHistoryResponse
		if rh.firstPage != nil {
			response = rh.firstPage
			rh.firstPage = nil
		} else {
			var err error
			response, err = rh.fetchPage(nextPageToken)
			if err != nil {
				return err
			}
		}

		// Stream each event in this page
		for _, event := range response.History.Events {
			// Add comma separator between events
			if !isFirstEvent {
				fmt.Fprint(writer, ",")
			} else {
				isFirstEvent = false
			}

			// Write event directly to response
			if err := encoder.Encode(event); err != nil {
				return err
			}

			// Flush to ensure streaming
			writer.(http.Flusher).Flush()
			rh.writtenCount++
		}

		// Check if we're done
		nextPageToken = response.NextPageToken
		if len(nextPageToken) == 0 {
			break
		}
	}

	return nil
}

// fetchHistoryPage gets a single page of workflow history
func (rh *RawHistory) fetchPage(
	nextPageToken []byte,
) (*workflowservice.GetWorkflowExecutionHistoryResponse, error) {
	request := &workflowservice.GetWorkflowExecutionHistoryRequest{
		Namespace: rh.namespace,
		Execution: &common.WorkflowExecution{
			WorkflowId: rh.workflowID,
			RunId:      rh.runID,
		},
		NextPageToken: nextPageToken,
	}

	return rh.service.GetWorkflowExecutionHistory(rh.context, request)
}

func (rh *RawHistory) handleError(err error) {
	if rh.writtenCount > 0 {
		fmt.Fprint(rh.writer, ",")
	}

	fmt.Fprintf(rh.writer, `{"error": "%s"}`, err)
}
