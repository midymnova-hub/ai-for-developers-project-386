import { useEffect, useState, type FormEvent } from 'react'
import './api'
import './App.css'
import { createMeetingType, listMeetingTypes, type MeetingType } from './sdk'

type FormState = {
  title: string
  description: string
  durationMinutes: string
}

const EMPTY_FORM: FormState = {
  title: '',
  description: '',
  durationMinutes: '',
}

function apiErrorMessage(error: unknown, fallback: string): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    !(error instanceof Error) &&
    'message' in error
  ) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message.trim() !== '') {
      return message
    }
  }
  return fallback
}

function App() {
  const [meetingTypes, setMeetingTypes] = useState<MeetingType[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const { data, error } = await listMeetingTypes()
      if (cancelled) {
        return
      }
      if (error !== undefined || data === undefined) {
        setLoadError(
          apiErrorMessage(error, 'Не удалось загрузить типы встреч. Попробуйте обновить страницу.'),
        )
      } else {
        setMeetingTypes(data)
      }
      setLoading(false)
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setSubmitError(null)

    const { data, error } = await createMeetingType({
      body: {
        title: form.title,
        description: form.description,
        durationMinutes: Number(form.durationMinutes),
      },
    })

    setSubmitting(false)

    if (error !== undefined || data === undefined) {
      setSubmitError(
        apiErrorMessage(error, 'Не удалось создать тип встречи. Попробуйте ещё раз.'),
      )
      return
    }

    setMeetingTypes((prev) => [...prev, data])
    setForm(EMPTY_FORM)
  }

  return (
    <main className="app">
      <header className="app-header">
        <h1>Календарь звонков</h1>
        <p>Создавайте типы встреч, чтобы гости могли выбрать удобное время.</p>
      </header>

      <section className="panel" aria-labelledby="create-meeting-type-heading">
        <h2 id="create-meeting-type-heading">Новый тип встречи</h2>
        <form className="meeting-type-form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="meeting-title">Название</label>
            <input
              id="meeting-title"
              name="title"
              type="text"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="meeting-description">Описание</label>
            <textarea
              id="meeting-description"
              name="description"
              rows={3}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="meeting-duration">Длительность, минут</label>
            <input
              id="meeting-duration"
              name="durationMinutes"
              type="number"
              value={form.durationMinutes}
              onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })}
            />
          </div>
          {submitError !== null && (
            <p className="error" role="alert">
              {submitError}
            </p>
          )}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Создаём…' : 'Создать тип встречи'}
          </button>
        </form>
      </section>

      <section className="panel" aria-labelledby="meeting-types-heading">
        <h2 id="meeting-types-heading">Типы встреч</h2>
        {loading ? (
          <p>Загрузка…</p>
        ) : loadError !== null ? (
          <p className="error" role="alert">
            {loadError}
          </p>
        ) : meetingTypes.length === 0 ? (
          <p>Пока нет типов встреч</p>
        ) : (
          <ul className="meeting-types" aria-label="Список типов встреч">
            {meetingTypes.map((meetingType) => (
              <li key={meetingType.id} className="meeting-type-card">
                <h3>{meetingType.title}</h3>
                {meetingType.description !== '' && <p>{meetingType.description}</p>}
                <p className="meeting-type-duration">{meetingType.durationMinutes} минут</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

export default App
