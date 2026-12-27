package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/midymnova-hub/ai-for-developers-project-386/backend/internal/booking"
)

func newTestRouter(t *testing.T) http.Handler {
	t.Helper()
	svc, err := booking.NewService(func() time.Time {
		return time.Date(2026, 1, 15, 10, 0, 0, 0, time.UTC)
	})
	if err != nil {
		t.Fatalf("new service: %v", err)
	}
	return NewRouter(svc)
}

func doRequest(t *testing.T, handler http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, path, nil)
	} else {
		req = httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	return rec
}

func TestCreateMeetingTypeReturnsCreated(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodPost, "/api/meeting-types",
		`{"title":"Звонок с клиентом","description":"Обсуждение проекта","durationMinutes":30}`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusCreated, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", ct)
	}

	var got map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	if got["id"] == "" || got["id"] == nil {
		t.Fatalf("missing id in response: %v", got)
	}
	if got["title"] != "Звонок с клиентом" || got["description"] != "Обсуждение проекта" || got["durationMinutes"] != float64(30) {
		t.Fatalf("unexpected response body: %v", got)
	}
}

func TestListMeetingTypesReturnsEmptyArray(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types", "")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("Content-Type = %q, want application/json", ct)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != "[]" {
		t.Fatalf("body = %s, want []", got)
	}
}

func TestListMeetingTypesIncludesCreatedType(t *testing.T) {
	handler := newTestRouter(t)

	created := doRequest(t, handler, http.MethodPost, "/api/meeting-types",
		`{"title":"Звонок с клиентом","description":"Обсуждение проекта","durationMinutes":30}`)
	if created.Code != http.StatusCreated {
		t.Fatalf("create status = %d, want %d; body = %s", created.Code, http.StatusCreated, created.Body)
	}
	second := doRequest(t, handler, http.MethodPost, "/api/meeting-types",
		`{"title":"Знакомство","durationMinutes":60}`)
	if second.Code != http.StatusCreated {
		t.Fatalf("create second status = %d, want %d; body = %s", second.Code, http.StatusCreated, second.Body)
	}

	rec := doRequest(t, handler, http.MethodGet, "/api/meeting-types", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("list status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}

	var got []map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	if len(got) != 2 {
		t.Fatalf("meeting types count = %d, want 2: %v", len(got), got)
	}
	if got[0]["id"] == "" || got[0]["id"] == nil {
		t.Fatalf("missing id in first type: %v", got[0])
	}
	if got[0]["title"] != "Звонок с клиентом" || got[0]["description"] != "Обсуждение проекта" || got[0]["durationMinutes"] != float64(30) {
		t.Fatalf("unexpected first meeting type: %v", got[0])
	}
	if got[1]["title"] != "Знакомство" || got[1]["description"] != "" || got[1]["durationMinutes"] != float64(60) {
		t.Fatalf("unexpected second meeting type: %v", got[1])
	}
}

func TestCreateMeetingTypeRejectsInvalidInput(t *testing.T) {
	cases := []struct {
		name string
		body string
	}{
		{name: "empty title", body: `{"title":"","description":"Описание","durationMinutes":30}`},
		{name: "blank title", body: `{"title":"   ","durationMinutes":30}`},
		{name: "zero duration", body: `{"title":"Звонок","durationMinutes":0}`},
		{name: "negative duration", body: `{"title":"Звонок","durationMinutes":-15}`},
		{name: "duration longer than workday", body: `{"title":"Звонок","durationMinutes":541}`},
		{name: "malformed json", body: `{"title":`},
		{name: "wrong duration type", body: `{"title":"Звонок","durationMinutes":"30"}`},
		{name: "empty body", body: ``},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			handler := newTestRouter(t)

			rec := doRequest(t, handler, http.MethodPost, "/api/meeting-types", tc.body)

			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusBadRequest, rec.Body)
			}
			if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
				t.Fatalf("Content-Type = %q, want application/json", ct)
			}
			var got map[string]any
			if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
				t.Fatalf("decode error response: %v; body = %s", err, rec.Body)
			}
			message, ok := got["message"].(string)
			if !ok || strings.TrimSpace(message) == "" {
				t.Fatalf("expected non-empty message, got %v", got)
			}
			if len(got) != 1 {
				t.Fatalf("error response should contain only message, got %v", got)
			}

			list := doRequest(t, handler, http.MethodGet, "/api/meeting-types", "")
			if got := strings.TrimSpace(list.Body.String()); got != "[]" {
				t.Fatalf("invalid request was stored: %s", got)
			}
		})
	}
}

func TestHealthReturnsOK(t *testing.T) {
	handler := newTestRouter(t)

	rec := doRequest(t, handler, http.MethodGet, "/health", "")

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusOK, rec.Body)
	}
	var got map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v; body = %s", err, rec.Body)
	}
	if got["status"] != "ok" {
		t.Fatalf("health body = %v, want status ok", got)
	}
}
