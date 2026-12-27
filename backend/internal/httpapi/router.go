package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"

	"github.com/midymnova-hub/ai-for-developers-project-386/backend/internal/booking"
)

type meetingTypeResponse struct {
	ID              string `json:"id"`
	Title           string `json:"title"`
	Description     string `json:"description"`
	DurationMinutes int    `json:"durationMinutes"`
}

type createMeetingTypeRequest struct {
	Title           string `json:"title"`
	Description     string `json:"description"`
	DurationMinutes int    `json:"durationMinutes"`
}

type apiError struct {
	Message string `json:"message"`
}

// NewRouter builds the HTTP API for the booking service.
func NewRouter(svc *booking.Service) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", handleHealth)
	mux.HandleFunc("GET /api/meeting-types", handleListMeetingTypes(svc))
	mux.HandleFunc("POST /api/meeting-types", handleCreateMeetingType(svc))
	return mux
}

func handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func handleListMeetingTypes(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		types := svc.ListMeetingTypes()
		out := make([]meetingTypeResponse, 0, len(types))
		for _, mt := range types {
			out = append(out, toMeetingTypeResponse(mt))
		}
		writeJSON(w, http.StatusOK, out)
	}
}

func handleCreateMeetingType(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req createMeetingTypeRequest
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, "invalid request body")
			return
		}

		mt, err := svc.CreateMeetingType(req.Title, req.Description, req.DurationMinutes)
		if err != nil {
			if errors.Is(err, booking.ErrInvalidInput) {
				writeError(w, http.StatusBadRequest, validationMessage(err))
				return
			}
			writeError(w, http.StatusInternalServerError, "internal server error")
			return
		}

		writeJSON(w, http.StatusCreated, toMeetingTypeResponse(mt))
	}
}

func toMeetingTypeResponse(mt booking.MeetingType) meetingTypeResponse {
	return meetingTypeResponse{
		ID:              mt.ID,
		Title:           mt.Title,
		Description:     mt.Description,
		DurationMinutes: mt.DurationMinutes,
	}
}

func validationMessage(err error) string {
	return strings.TrimPrefix(err.Error(), booking.ErrInvalidInput.Error()+": ")
}

func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	if err := dec.Decode(dst); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); err != io.EOF {
		return errors.New("unexpected trailing data")
	}
	return nil
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, apiError{Message: message})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
