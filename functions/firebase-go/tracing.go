package ipace

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/sdk/resource"
	sdk "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/trace"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/oauth"
)

// Keep this provider scoped to our own spans. Never export client payloads, URLs or error text.
var apiTracing = sync.OnceValue(func() *sdk.TracerProvider {
	opts := []sdk.TracerProviderOption{sdk.WithSampler(sdk.ParentBased(sdk.TraceIDRatioBased(0.05)))}
	if os.Getenv("K_SERVICE") != "" && projectID() != "" {
		ctx := context.Background()
		creds, err := oauth.NewApplicationDefault(ctx, "https://www.googleapis.com/auth/cloud-platform")
		if err == nil {
			exporter, e := otlptracegrpc.New(ctx,
				otlptracegrpc.WithEndpoint("telemetry.googleapis.com:443"),
				otlptracegrpc.WithHeaders(map[string]string{"x-goog-user-project": projectID()}),
				otlptracegrpc.WithDialOption(grpc.WithPerRPCCredentials(creds)),
				otlptracegrpc.WithTimeout(3*time.Second))
			err = e
			if e == nil {
				opts = append(opts, sdk.WithBatcher(exporter, sdk.WithBatchTimeout(time.Second)), sdk.WithResource(resource.NewSchemaless(attribute.String("service.name", "ipace-api"), attribute.String("gcp.project_id", projectID()))))
			}
		}
		if err != nil {
			logEvent("api", "warn", "Trace export unavailable", nil)
		}
	}
	return sdk.NewTracerProvider(opts...)
})

func requestTraceContext(r *http.Request) context.Context {
	ctx := propagation.TraceContext{}.Extract(r.Context(), propagation.HeaderCarrier(r.Header))
	if trace.SpanContextFromContext(ctx).IsValid() {
		return ctx
	}
	raw, options, _ := strings.Cut(r.Header.Get("X-Cloud-Trace-Context"), ";")
	id, span, _ := strings.Cut(raw, "/")
	tid, err := trace.TraceIDFromHex(strings.ToLower(id))
	n, e := strconv.ParseUint(span, 10, 64)
	if err != nil || e != nil || n == 0 {
		return ctx
	}
	var sid trace.SpanID
	binary.BigEndian.PutUint64(sid[:], n)
	var flags trace.TraceFlags
	if options == "o=1" {
		flags = trace.FlagsSampled
	}
	return trace.ContextWithRemoteSpanContext(ctx, trace.NewSpanContext(trace.SpanContextConfig{TraceID: tid, SpanID: sid, TraceFlags: flags}))
}

type apiWriter struct {
	http.ResponseWriter
	status int
}

func (w *apiWriter) Unwrap() http.ResponseWriter { return w.ResponseWriter }
func (w *apiWriter) WriteHeader(status int) {
	if w.status == 0 {
		w.status = status
	}
	w.ResponseWriter.WriteHeader(status)
}
func (w *apiWriter) Write(p []byte) (int, error) {
	if w.status == 0 {
		w.status = 200
	}
	return w.ResponseWriter.Write(p)
}

func Api(w http.ResponseWriter, r *http.Request) {
	provider := apiTracing()
	ctx, span := provider.Tracer("ipace").Start(requestTraceContext(r), "API", trace.WithSpanKind(trace.SpanKindServer))
	sc := span.SpanContext()
	w.Header().Set("X-Trace-Id", sc.TraceID().String())
	out := &apiWriter{ResponseWriter: w}
	r = r.WithContext(ctx)
	defer func() {
		status := out.status
		if status == 0 {
			status = 500
		}
		span.SetName(r.Pattern)
		span.SetAttributes(attribute.String("http.route", r.Pattern), attribute.Int("http.response.status_code", status))
		if status >= 400 {
			span.SetStatus(codes.Error, "request failed")
			fields := map[string]any{
				"message": "API request failed", "severity": "WARNING", "status": status, "route": r.Pattern,
				"traceId":                              sc.TraceID().String(),
				"logging.googleapis.com/trace":         "projects/" + projectID() + "/traces/" + sc.TraceID().String(),
				"logging.googleapis.com/spanId":        sc.SpanID().String(),
				"logging.googleapis.com/trace_sampled": sc.IsSampled(),
			}
			_ = json.NewEncoder(os.Stdout).Encode(addAuthTrace(fields, r))
		}
		span.End()
		if sc.IsSampled() && os.Getenv("K_SERVICE") != "" {
			flush, cancel := context.WithTimeout(context.Background(), 350*time.Millisecond)
			defer cancel()
			_ = provider.ForceFlush(flush)
		}
	}()
	routeAPI(out, r)
}

func tracedRequest(client *http.Client, req *http.Request, operation string) (*http.Response, error) {
	ctx, span := apiTracing().Tracer("ipace").Start(req.Context(), operation, trace.WithSpanKind(trace.SpanKindClient))
	defer span.End()
	res, err := client.Do(req.WithContext(ctx))
	if err != nil || res.StatusCode >= 400 {
		span.SetStatus(codes.Error, "upstream request failed")
	}
	if res != nil {
		span.SetAttributes(attribute.Int("http.response.status_code", res.StatusCode))
	}
	return res, err
}

// Only record RPC method names. Firestore request and response data are private.
func traceFirestore(ctx context.Context, method string, in, out any, cc *grpc.ClientConn, invoke grpc.UnaryInvoker, opts ...grpc.CallOption) error {
	ctx, span := apiTracing().Tracer("ipace").Start(ctx, method, trace.WithSpanKind(trace.SpanKindClient))
	defer span.End()
	err := invoke(ctx, method, in, out, cc, opts...)
	if err != nil {
		span.SetStatus(codes.Error, "Firestore RPC failed")
	}
	return err
}

// Trace the send operation regardless of which provider transport is used.
func startResendSpan(ctx context.Context) (context.Context, trace.Span) {
	return apiTracing().Tracer("ipace").Start(ctx, "Resend", trace.WithSpanKind(trace.SpanKindClient))
}
