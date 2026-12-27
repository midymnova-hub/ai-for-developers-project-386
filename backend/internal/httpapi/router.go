package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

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

type slotResponse struct {
	Start string `json:"start"`
	End   string `json:"end"`
}

type createBookingRequest struct {
	MeetingTypeID string `json:"meetingTypeId"`
	Start         string `json:"start"`
	GuestName     string `json:"guestName"`
	GuestContact  string `json:"guestContact"`
}

type bookingResponse struct {
	ID              string `json:"id"`
	MeetingTypeID   string `json:"meetingTypeId"`
	MeetingTypeName string `json:"meetingTypeName"`
	Start           string `json:"start"`
	End             string `json:"end"`
	GuestName       string `json:"guestName"`
	GuestContact    string `json:"guestContact"`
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
	mux.HandleFunc("GET /api/meeting-types/{id}/slots", handleListSlots(svc))
	mux.HandleFunc("GET /api/bookings", handleListBookings(svc))
	mux.HandleFunc("POST /api/bookings", handleCreateBooking(svc))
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

func handleListSlots(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		slots, err := svc.AvailableSlots(r.PathValue("id"))
		if err != nil {
			if errors.Is(err, booking.ErrNotFound) {
				writeError(w, http.StatusNotFound, "meeting type not found")
				return
			}
			writeError(w, http.StatusInternalServerError, "internal server error")
			return
		}

		out := make([]slotResponse, 0, len(slots))
		for _, slot := range slots {
			out = append(out, slotResponse{
				Start: slot.Start.UTC().Format(time.RFC3339),
				End:   slot.End.UTC().Format(time.RFC3339),
			})
		}
		writeJSON(w, http.StatusOK, out)
	}
}

func handleListBookings(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		bookings := svc.ListUpcomingBookings()
		out := make([]bookingResponse, 0, len(bookings))
		for _, b := range bookings {
			out = append(out, toBookingResponse(b))
		}
		writeJSON(w, http.StatusOK, out)
	}
}

func handleCreateBooking(svc *booking.Service) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var req createBookingRequest
		if err := decodeJSON(r, &req); err != nil {
			writeError(w, http.StatusBadRequest, "invalid request body")
			return
		}
		start, err := time.Parse(time.RFC3339, req.Start)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid start time")
			return
		}

		b, err := svc.Book(req.MeetingTypeID, start, req.GuestName, req.GuestContact)
		if err != nil {
			switch {
			case errors.Is(err, booking.ErrInvalidInput):
				writeError(w, http.StatusBadRequest, validationMessage(err))
			case errors.Is(err, booking.ErrNotFound):
				writeError(w, http.StatusNotFound, "meeting type not found")
			case errors.Is(err, booking.ErrSlotUnavailable):
				writeError(w, http.StatusConflict, "slot is unavailable")
			default:
				writeError(w, http.StatusInternalServerError, "internal server error")
			}
			return
		}

		writeJSON(w, http.StatusCreated, toBookingResponse(b))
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

func toBookingResponse(b booking.Booking) bookingResponse {
	return bookingResponse{
		ID:              b.ID,
		MeetingTypeID:   b.MeetingTypeID,
		MeetingTypeName: b.MeetingTypeName,
		Start:           b.Start.UTC().Format(time.RFC3339),
		End:             b.End.UTC().Format(time.RFC3339),
		GuestName:       b.GuestName,
		GuestContact:    b.GuestContact,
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
