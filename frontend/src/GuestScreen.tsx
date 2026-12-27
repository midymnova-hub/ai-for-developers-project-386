import { useEffect, useMemo, useState } from 'react'
import './api'
import { apiErrorMessage } from './errors'
import { listMeetingTypes, listSlots, type MeetingType, type Slot } from './sdk'
import { formatMoscowTime, groupSlotsByDay } from './slots'

function GuestScreen() {
  const [meetingTypes, setMeetingTypes] = useState<MeetingType[]>([])
  const [typesLoading, setTypesLoading] = useState(true)
  const [typesError, setTypesError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [slots, setSlots] = useState<Slot[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slotsError, setSlotsError] = useState<string | null>(null)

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
  }, [selectedId])

  const selectedMeetingType = useMemo(
    () => meetingTypes.find((meetingType) => meetingType.id === selectedId) ?? null,
    [meetingTypes, selectedId],
  )
  const slotDays = useMemo(() => groupSlotsByDay(slots), [slots])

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
                  onClick={() => setSelectedId(meetingType.id)}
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
                        <time dateTime={slot.start}>
                          {formatMoscowTime(slot.start)}–{formatMoscowTime(slot.end)}
                        </time>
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
