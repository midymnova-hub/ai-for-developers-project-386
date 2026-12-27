import { useEffect, useMemo, useState, type FormEvent } from 'react'
import './api'
import { apiErrorMessage } from './errors'
import {
  createBooking,
  listMeetingTypes,
  listSlots,
  type Booking,
  type MeetingType,
  type Slot,
} from './sdk'
import { formatMoscowTime, groupSlotsByDay } from './slots'

const CONFLICT_MESSAGE = 'Это время уже занято. Пожалуйста, выберите другой слот.'

function GuestScreen() {
  const [meetingTypes, setMeetingTypes] = useState<MeetingType[]>([])
  const [typesLoading, setTypesLoading] = useState(true)
  const [typesError, setTypesError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [slots, setSlots] = useState<Slot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slotsError, setSlotsError] = useState<string | null>(null)
  const [slotsVersion, setSlotsVersion] = useState(0)
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)
  const [guestName, setGuestName] = useState('')
  const [guestContact, setGuestContact] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<Booking | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const { data, error } = await listMeetingTypes()
      if (cancelled) {
        return
      }
      if (error !== undefined || data === undefined) {
        setTypesError(
          apiErrorMessage(error, 'Не удалось загрузить типы встреч. Попробуйте обновить страницу.'),
        )
      } else {
        setMeetingTypes(data)
      }
      setTypesLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (selectedId === null) {
      return
    }
    const id = selectedId
    let cancelled = false

    async function load() {
      setSlotsLoading(true)
      setSlotsError(null)
      setSlots([])

      const { data, error } = await listSlots({ path: { id } })
      if (cancelled) {
        return
      }
      if (error !== undefined || data === undefined) {
        setSlotsError(
          apiErrorMessage(error, 'Не удалось загрузить свободные слоты. Попробуйте ещё раз.'),
        )
      } else {
        setSlots(data)
      }
      setSlotsLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [selectedId, slotsVersion])

  const selectedMeetingType = useMemo(
    () => meetingTypes.find((meetingType) => meetingType.id === selectedId) ?? null,
    [meetingTypes, selectedId],
  )
  const slotDays = useMemo(() => groupSlotsByDay(slots), [slots])

  function selectMeetingType(id: string) {
    setSelectedId(id)
    setSelectedSlot(null)
    setBookingError(null)
    setConfirmation(null)
  }

  function selectSlot(slot: Slot) {
    setSelectedSlot(slot)
    setBookingError(null)
    setConfirmation(null)
  }

  async function handleBookingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (selectedMeetingType === null || selectedSlot === null || submitting) {
      return
    }
    setSubmitting(true)
    setBookingError(null)
    setConfirmation(null)

    const { data, error, response } = await createBooking({
      body: {
        meetingTypeId: selectedMeetingType.id,
        start: selectedSlot.start,
        guestName,
        guestContact,
      },
    })

    setSubmitting(false)

    if (error !== undefined || data === undefined) {
      if (response?.status === 409) {
        setBookingError(CONFLICT_MESSAGE)
        setSelectedSlot(null)
        setSlotsVersion((version) => version + 1)
        return
      }
      setBookingError(apiErrorMessage(error, 'Не удалось записаться. Попробуйте ещё раз.'))
      return
    }

    setConfirmation(data)
    setSelectedSlot(null)
    setGuestName('')
    setGuestContact('')
    setSlotsVersion((version) => version + 1)
  }

  return (
    <>
      <section className="panel" aria-labelledby="guest-meeting-types-heading">
        <h2 id="guest-meeting-types-heading">Выберите тип встречи</h2>
        {typesLoading ? (
          <p>Загрузка…</p>
        ) : typesError !== null ? (
          <p className="error" role="alert">
            {typesError}
          </p>
        ) : meetingTypes.length === 0 ? (
          <p>Пока нет типов встреч</p>
        ) : (
          <ul className="meeting-types" aria-label="Доступные типы встреч">
            {meetingTypes.map((meetingType) => (
              <li key={meetingType.id}>
                <button
                  type="button"
                  className="meeting-type-option"
                  aria-label={meetingType.title}
                  aria-pressed={selectedId === meetingType.id}
                  onClick={() => selectMeetingType(meetingType.id)}
                >
                  <span className="meeting-type-option-title">{meetingType.title}</span>
                  {meetingType.description !== '' && (
                    <span className="meeting-type-option-description">
                      {meetingType.description}
                    </span>
                  )}
                  <span className="meeting-type-duration">{meetingType.durationMinutes} минут</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selectedMeetingType !== null && (
        <section className="panel" aria-labelledby="guest-slots-heading">
          <h2 id="guest-slots-heading">Свободное время</h2>
          <p className="guest-timezone">
            Время указано в часовом поясе Europe/Moscow (МСК).
          </p>
          {confirmation !== null && (
            <p className="success" role="status">
              Вы записаны на звонок «{confirmation.meetingTypeName}» на{' '}
              {formatMoscowTime(confirmation.start)}–{formatMoscowTime(confirmation.end)} (МСК).
            </p>
          )}
          {bookingError !== null && (
            <p className="error" role="alert">
              {bookingError}
            </p>
          )}
          {selectedSlot !== null && (
            <section className="booking-panel" aria-labelledby="booking-form-heading">
              <h3 id="booking-form-heading">Запись на звонок</h3>
              <p className="booking-summary">
                {selectedMeetingType.title}: {formatMoscowTime(selectedSlot.start)}–
                {formatMoscowTime(selectedSlot.end)} (МСК)
              </p>
              <form className="booking-form" onSubmit={handleBookingSubmit} noValidate>
                <div className="field">
                  <label htmlFor="guest-name">Ваше имя</label>
                  <input
                    id="guest-name"
                    name="guestName"
                    type="text"
                    value={guestName}
                    onChange={(event) => setGuestName(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="guest-contact">Контакт для связи</label>
                  <input
                    id="guest-contact"
                    name="guestContact"
                    type="text"
                    placeholder="email или телефон"
                    value={guestContact}
                    onChange={(event) => setGuestContact(event.target.value)}
                  />
                </div>
                <button type="submit" disabled={submitting}>
                  {submitting ? 'Записываем…' : 'Записаться'}
                </button>
              </form>
            </section>
          )}
          {slotsLoading ? (
            <p>Загрузка…</p>
          ) : slotsError !== null ? (
            <p className="error" role="alert">
              {slotsError}
            </p>
          ) : slotDays.length === 0 ? (
            <p>Нет свободных слотов</p>
          ) : (
            <div className="slot-calendar" aria-label="Календарь свободных слотов">
              {slotDays.map((day) => (
                <section key={day.key} className="slot-day">
                  <h3>{day.label}</h3>
                  <ul className="slot-list" aria-label={`Слоты на ${day.label}`}>
                    {day.slots.map((slot) => (
                      <li key={slot.start} className="slot-item">
                        <button
                          type="button"
                          className="slot-option"
                          aria-pressed={selectedSlot?.start === slot.start}
                          onClick={() => selectSlot(slot)}
                        >
                          <time dateTime={slot.start}>
                            {formatMoscowTime(slot.start)}–{formatMoscowTime(slot.end)}
                          </time>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  )
}

export default GuestScreen
