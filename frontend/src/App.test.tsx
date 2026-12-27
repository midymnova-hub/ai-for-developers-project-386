import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { Booking, BookingCreate, MeetingType, Slot } from './sdk'

type SlotsFixture = Slot[] | { status: number; message: string }
type BookingsFixture = Booking[] | { status: number; message: string }

function installFetchMock(
  initial: MeetingType[] = [],
  slotsByType: Record<string, SlotsFixture> = {},
  bookingsFixture: BookingsFixture = [],
) {
  const meetingTypes = [...initial]
  let nextId = meetingTypes.length + 1
  const slots = new Map<string, Slot[]>()
  const slotErrors = new Map<string, { status: number; message: string }>()
  for (const [id, fixture] of Object.entries(slotsByType)) {
    if (Array.isArray(fixture)) {
      slots.set(
        id,
        fixture.map((slot) => ({ ...slot })),
      )
    } else {
      slotErrors.set(id, fixture)
    }
  }
  const bookings: Booking[] = Array.isArray(bookingsFixture)
    ? bookingsFixture.map((booking) => ({ ...booking }))
    : []
  const bookingsError = Array.isArray(bookingsFixture) ? null : bookingsFixture

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/api/meeting-types') {
      return Response.json(meetingTypes)
    }

    const slotsMatch = url.pathname.match(/^\/api\/meeting-types\/([^/]+)\/slots$/)
    if (request.method === 'GET' && slotsMatch !== null) {
      const id = decodeURIComponent(slotsMatch[1])
      const slotError = slotErrors.get(id)
      if (slotError !== undefined) {
        return Response.json({ message: slotError.message }, { status: slotError.status })
      }
      if (!meetingTypes.some((meetingType) => meetingType.id === id)) {
        return Response.json({ message: 'meeting type not found' }, { status: 404 })
      }
      return Response.json(slots.get(id) ?? [])
    }

    if (request.method === 'GET' && url.pathname === '/api/bookings') {
      if (bookingsError !== null) {
        return Response.json(
          { message: bookingsError.message },
          { status: bookingsError.status },
        )
      }
      const upcoming = [...bookings].sort(
        (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
      )
      return Response.json(upcoming)
    }

    if (request.method === 'POST' && url.pathname === '/api/bookings') {
      const body = (await request.json()) as Partial<BookingCreate>
      const guestName = (body.guestName ?? '').trim()
      const guestContact = (body.guestContact ?? '').trim()
      if (guestName === '' || guestContact === '') {
        return Response.json({ message: 'guest name and contact are required' }, { status: 400 })
      }
      const meetingType = meetingTypes.find((item) => item.id === body.meetingTypeId)
      if (meetingType === undefined) {
        return Response.json({ message: 'meeting type not found' }, { status: 404 })
      }
      const typeSlots = slots.get(meetingType.id) ?? []
      const slot = typeSlots.find((item) => item.start === body.start)
      if (slot === undefined) {
        return Response.json({ message: 'slot is unavailable' }, { status: 409 })
      }
      const created: Booking = {
        id: `bk-${bookings.length + 1}`,
        meetingTypeId: meetingType.id,
        meetingTypeName: meetingType.title,
        start: slot.start,
        end: slot.end,
        guestName,
        guestContact,
      }
      bookings.push(created)
      for (const [id, list] of slots) {
        slots.set(
          id,
          list.filter(
            (item) =>
              !(new Date(item.start) < new Date(slot.end) && new Date(slot.start) < new Date(item.end)),
          ),
        )
      }
      return Response.json(created, { status: 201 })
    }

    if (request.method === 'POST' && url.pathname === '/api/meeting-types') {
      const body = (await request.json()) as {
        title?: string
        description?: string
        durationMinutes?: number
      }
      const title = (body.title ?? '').trim()
      if (title === '') {
        return Response.json({ message: 'title is required' }, { status: 400 })
      }
      const durationMinutes = body.durationMinutes ?? 0
      if (!Number.isInteger(durationMinutes) || durationMinutes <= 0 || durationMinutes > 540) {
        return Response.json(
          { message: 'duration must be between 1 and 540 minutes' },
          { status: 400 },
        )
      }
      const created: MeetingType = {
        id: `mt-${nextId++}`,
        title,
        description: (body.description ?? '').trim(),
        durationMinutes,
      }
      meetingTypes.push(created)
      return Response.json(created, { status: 201 })
    }

    return Response.json({ message: 'not found' }, { status: 404 })
  })

  vi.stubGlobal('fetch', fetchMock)
  return { meetingTypes, fetchMock, bookings, slots }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('shows meeting types loaded from the API', async () => {
    installFetchMock([
      {
        id: 'mt-1',
        title: 'Звонок с клиентом',
        description: 'Обсуждение проекта',
        durationMinutes: 30,
      },
    ])

    render(<App />)

    expect(await screen.findByText('Звонок с клиентом')).toBeInTheDocument()
    expect(screen.getByText('Обсуждение проекта')).toBeInTheDocument()
    expect(screen.getByText('30 минут')).toBeInTheDocument()
  })

  it('creates a meeting type and immediately shows it in the list', async () => {
    const user = userEvent.setup()
    const { meetingTypes } = installFetchMock()

    render(<App />)
    expect(await screen.findByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Название'), 'Знакомство')
    await user.type(screen.getByLabelText('Описание'), 'Короткий звонок')
    await user.type(screen.getByLabelText('Длительность, минут'), '30')
    await user.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const list = screen.getByRole('list', { name: 'Список типов встреч' })
    expect(await within(list).findByText('Знакомство')).toBeInTheDocument()
    expect(within(list).getByText('Короткий звонок')).toBeInTheDocument()
    expect(within(list).getByText('30 минут')).toBeInTheDocument()
    expect(screen.getByLabelText('Название')).toHaveValue('')
    expect(screen.getByLabelText('Описание')).toHaveValue('')
    expect(screen.getByLabelText('Длительность, минут')).toHaveValue(null)
    expect(meetingTypes).toHaveLength(1)
  })

  it('keeps meeting types visible after the screen is reopened', async () => {
    const { meetingTypes } = installFetchMock()
    meetingTypes.push({
      id: 'mt-1',
      title: 'Звонок с клиентом',
      description: 'Обсуждение проекта',
      durationMinutes: 45,
    })

    const first = render(<App />)
    expect(await screen.findByText('Звонок с клиентом')).toBeInTheDocument()
    first.unmount()

    render(<App />)
    expect(await screen.findByText('Звонок с клиентом')).toBeInTheDocument()
    expect(screen.getByText('45 минут')).toBeInTheDocument()
  })

  it('shows a validation error from the API and preserves form values', async () => {
    const user = userEvent.setup()
    const { meetingTypes } = installFetchMock()

    render(<App />)
    expect(await screen.findByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Название'), 'Звонок')
    await user.type(screen.getByLabelText('Описание'), 'Важная встреча')
    await user.type(screen.getByLabelText('Длительность, минут'), '0')
    await user.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('duration must be between 1 and 540 minutes')
    expect(screen.getByLabelText('Название')).toHaveValue('Звонок')
    expect(screen.getByLabelText('Описание')).toHaveValue('Важная встреча')
    expect(screen.getByLabelText('Длительность, минут')).toHaveValue(0)
    expect(meetingTypes).toHaveLength(0)
  })

  it('shows a validation error for an empty title without losing the description', async () => {
    const user = userEvent.setup()
    const { meetingTypes } = installFetchMock()

    render(<App />)
    expect(await screen.findByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Описание'), 'Описание останется')
    await user.type(screen.getByLabelText('Длительность, минут'), '30')
    await user.click(screen.getByRole('button', { name: 'Создать тип встречи' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('title is required')
    expect(screen.getByLabelText('Описание')).toHaveValue('Описание останется')
    expect(screen.getByLabelText('Длительность, минут')).toHaveValue(30)
    expect(meetingTypes).toHaveLength(0)
  })
})

describe('Owner upcoming bookings', () => {
  const bookingA: Booking = {
    id: 'bk-1',
    meetingTypeId: 'mt-1',
    meetingTypeName: 'Звонок с клиентом',
    // 10:00–10:30 in Europe/Moscow (UTC+3).
    start: '2026-01-15T07:00:00Z',
    end: '2026-01-15T07:30:00Z',
    guestName: 'Анна',
    guestContact: 'anna@example.com',
  }
  const bookingB: Booking = {
    id: 'bk-2',
    meetingTypeId: 'mt-2',
    meetingTypeName: 'Знакомство',
    // 09:00–10:00 in Europe/Moscow (UTC+3).
    start: '2026-01-16T06:00:00Z',
    end: '2026-01-16T07:00:00Z',
    guestName: 'Борис',
    guestContact: '+7 999 123-45-67',
  }

  it('shows upcoming bookings with type, Moscow date and time, and guest details', async () => {
    installFetchMock([], {}, [bookingB, bookingA])

    render(<App />)

    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)

    expect(within(items[0]).getByText('Звонок с клиентом')).toBeInTheDocument()
    expect(within(items[0]).getByText(/15 января 2026/)).toBeInTheDocument()
    expect(within(items[0]).getByText(/10:00–10:30/)).toBeInTheDocument()
    expect(within(items[0]).getByText('Анна')).toBeInTheDocument()
    expect(within(items[0]).getByText('anna@example.com')).toBeInTheDocument()

    expect(within(items[1]).getByText('Знакомство')).toBeInTheDocument()
    expect(within(items[1]).getByText(/16 января 2026/)).toBeInTheDocument()
    expect(within(items[1]).getByText(/09:00–10:00/)).toBeInTheDocument()
    expect(within(items[1]).getByText('Борис')).toBeInTheDocument()
    expect(within(items[1]).getByText('+7 999 123-45-67')).toBeInTheDocument()
  })

  it('shows an empty state when there are no upcoming bookings', async () => {
    installFetchMock([], {}, [])

    render(<App />)

    expect(await screen.findByText('Пока нет предстоящих встреч')).toBeInTheDocument()
  })

  it('shows an API error when upcoming bookings cannot be loaded', async () => {
    installFetchMock([], {}, { status: 500, message: 'internal server error' })

    render(<App />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('internal server error')
  })

  it('refreshes upcoming bookings when the owner clicks the refresh button', async () => {
    const user = userEvent.setup()
    const mock = installFetchMock([], {}, [bookingA])

    render(<App />)
    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    expect(within(list).getByText('Анна')).toBeInTheDocument()
    expect(within(list).queryByText('Борис')).not.toBeInTheDocument()

    mock.bookings.push(bookingB)
    await user.click(screen.getByRole('button', { name: 'Обновить' }))

    const refreshed = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    expect(await within(refreshed).findByText('Борис')).toBeInTheDocument()
    expect(within(refreshed).getByText('Анна')).toBeInTheDocument()
  })

  it('shows a new guest booking in the owner list after returning from the guest tab', async () => {
    const user = userEvent.setup()
    const meetingType: MeetingType = {
      id: 'mt-1',
      title: 'Звонок с клиентом',
      description: 'Обсуждение проекта',
      durationMinutes: 30,
    }
    installFetchMock([meetingType], {
      'mt-1': [{ start: '2026-01-15T07:00:00Z', end: '2026-01-15T07:30:00Z' }],
    })

    render(<App />)
    expect(await screen.findByText('Пока нет предстоящих встреч')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Гость' }))
    await user.click(await screen.findByRole('button', { name: 'Звонок с клиентом' }))
    await user.click(await screen.findByRole('button', { name: '10:00–10:30' }))
    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.type(screen.getByLabelText('Контакт для связи'), 'anna@example.com')
    await user.click(screen.getByRole('button', { name: 'Записаться' }))
    await screen.findByRole('status')

    await user.click(screen.getByRole('button', { name: 'Владелец' }))

    const list = await screen.findByRole('list', { name: 'Список предстоящих встреч' })
    const item = within(list).getByRole('listitem')
    expect(within(item).getByText('Звонок с клиентом')).toBeInTheDocument()
    expect(within(item).getByText(/10:00–10:30/)).toBeInTheDocument()
    expect(within(item).getByText('Анна')).toBeInTheDocument()
    expect(within(item).getByText('anna@example.com')).toBeInTheDocument()
  })
})

describe('Guest slot calendar', () => {
  const meetingType: MeetingType = {
    id: 'mt-1',
    title: 'Звонок с клиентом',
    description: 'Обсуждение проекта',
    durationMinutes: 30,
  }

  it('shows available slots for the selected meeting type grouped by Moscow day', async () => {
    const user = userEvent.setup()
    const { fetchMock } = installFetchMock([meetingType], {
      'mt-1': [
        // 10:00–10:30 and 10:30–11:00 in Europe/Moscow (UTC+3).
        { start: '2026-01-15T07:00:00Z', end: '2026-01-15T07:30:00Z' },
        { start: '2026-01-15T07:30:00Z', end: '2026-01-15T08:00:00Z' },
        // 09:00–09:30 in Europe/Moscow.
        { start: '2026-01-16T06:00:00Z', end: '2026-01-16T06:30:00Z' },
      ],
    })

    render(<App />)
    await screen.findByText('Звонок с клиентом')

    await user.click(screen.getByRole('button', { name: 'Гость' }))
    expect(await screen.findByRole('heading', { name: 'Выберите тип встречи' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/slots'))).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Звонок с клиентом' }))

    expect(await screen.findByText('10:00–10:30')).toBeInTheDocument()
    expect(screen.getByText('10:30–11:00')).toBeInTheDocument()
    expect(screen.getByText('09:00–09:30')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /15 января/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /16 января/ })).toBeInTheDocument()
    expect(screen.getByText(/Europe\/Moscow/)).toBeInTheDocument()
  })

  it('shows an empty state when the selected meeting type has no available slots', async () => {
    const user = userEvent.setup()
    installFetchMock([meetingType], { 'mt-1': [] })

    render(<App />)
    await screen.findByText('Звонок с клиентом')

    await user.click(screen.getByRole('button', { name: 'Гость' }))
    await user.click(await screen.findByRole('button', { name: 'Звонок с клиентом' }))

    expect(await screen.findByText('Нет свободных слотов')).toBeInTheDocument()
  })

  it('shows an API error when slots cannot be loaded', async () => {
    const user = userEvent.setup()
    installFetchMock([meetingType], {
      'mt-1': { status: 404, message: 'meeting type not found' },
    })

    render(<App />)
    await screen.findByText('Звонок с клиентом')

    await user.click(screen.getByRole('button', { name: 'Гость' }))
    await user.click(await screen.findByRole('button', { name: 'Звонок с клиентом' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('meeting type not found')
  })

  const slots: Slot[] = [
    // 10:00–10:30 and 10:30–11:00 in Europe/Moscow (UTC+3).
    { start: '2026-01-15T07:00:00Z', end: '2026-01-15T07:30:00Z' },
    { start: '2026-01-15T07:30:00Z', end: '2026-01-15T08:00:00Z' },
  ]

  async function openGuestSlots(user: ReturnType<typeof userEvent.setup>) {
    const mock = installFetchMock([meetingType], { 'mt-1': slots })
    render(<App />)
    await screen.findByText('Звонок с клиентом')
    await user.click(screen.getByRole('button', { name: 'Гость' }))
    await user.click(await screen.findByRole('button', { name: 'Звонок с клиентом' }))
    await screen.findByRole('button', { name: '10:00–10:30' })
    return mock
  }

  it('books a free slot, shows confirmation and removes the slot from available ones', async () => {
    const user = userEvent.setup()
    const { bookings } = await openGuestSlots(user)

    await user.click(screen.getByRole('button', { name: '10:00–10:30' }))
    expect(await screen.findByRole('heading', { name: 'Запись на звонок' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.type(screen.getByLabelText('Контакт для связи'), 'anna@example.com')
    await user.click(screen.getByRole('button', { name: 'Записаться' }))

    const confirmation = await screen.findByRole('status')
    expect(confirmation).toHaveTextContent('Вы записаны на звонок')
    expect(confirmation).toHaveTextContent('Звонок с клиентом')
    expect(confirmation).toHaveTextContent('10:00–10:30')

    expect(bookings).toHaveLength(1)
    expect(bookings[0]).toMatchObject({
      meetingTypeId: 'mt-1',
      start: '2026-01-15T07:00:00Z',
      guestName: 'Анна',
      guestContact: 'anna@example.com',
    })
    expect(screen.queryByRole('button', { name: '10:00–10:30' })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '10:30–11:00' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Ваше имя')).not.toBeInTheDocument()
  })

  it('shows a validation error and keeps form values when guest data is missing', async () => {
    const user = userEvent.setup()
    const { bookings } = await openGuestSlots(user)

    await user.click(screen.getByRole('button', { name: '10:00–10:30' }))
    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.click(screen.getByRole('button', { name: 'Записаться' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('guest name and contact are required')
    expect(bookings).toHaveLength(0)
    expect(screen.getByLabelText('Ваше имя')).toHaveValue('Анна')
    expect(screen.getByLabelText('Контакт для связи')).toHaveValue('')
  })

  it('shows a clear conflict error and refreshes slots when the slot was booked concurrently', async () => {
    const user = userEvent.setup()
    const { bookings } = await openGuestSlots(user)

    await user.click(screen.getByRole('button', { name: '10:00–10:30' }))
    await user.type(screen.getByLabelText('Ваше имя'), 'Анна')
    await user.type(screen.getByLabelText('Контакт для связи'), 'anna@example.com')

    // Another guest books the same slot after the calendar was loaded.
    const concurrent = await fetch(`${window.location.origin}/api/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        meetingTypeId: 'mt-1',
        start: '2026-01-15T07:00:00Z',
        guestName: 'Борис',
        guestContact: 'boris@example.com',
      }),
    })
    expect(concurrent.status).toBe(201)

    await user.click(screen.getByRole('button', { name: 'Записаться' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Это время уже занято')
    expect(bookings).toHaveLength(1)
    expect(screen.queryByRole('button', { name: '10:00–10:30' })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: '10:30–11:00' })).toBeInTheDocument()
  })

  it('lets the guest switch back to the owner screen', async () => {
    const user = userEvent.setup()
    installFetchMock()

    render(<App />)
    await screen.findByText('Пока нет типов встреч')

    await user.click(screen.getByRole('button', { name: 'Гость' }))
    expect(await screen.findByRole('heading', { name: 'Выберите тип встречи' })).toBeInTheDocument()
    expect(screen.getByText('Пока нет типов встреч')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Владелец' }))
    expect(screen.getByRole('heading', { name: 'Типы встреч' })).toBeInTheDocument()
    expect(screen.getByLabelText('Название')).toBeInTheDocument()
  })
})
