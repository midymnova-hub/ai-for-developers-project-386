import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { MeetingType } from './sdk'

function installFetchMock(initial: MeetingType[] = []) {
  const meetingTypes = [...initial]
  let nextId = meetingTypes.length + 1

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)

    if (request.method === 'GET' && url.pathname === '/api/meeting-types') {
      return Response.json(meetingTypes)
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
  return { meetingTypes, fetchMock }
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
