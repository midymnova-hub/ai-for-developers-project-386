import { expect, test } from '@playwright/test'

const backendUrl = 'http://127.0.0.1:18080'

test('guest selects a meeting type and sees available slots', async ({ page, request }) => {
  const suffix = Date.now()
  const title = `Звонок гостю ${suffix}`
  const created = await request.post(`${backendUrl}/api/meeting-types`, {
    data: { title, description: `Гостевая консультация ${suffix}`, durationMinutes: 45 },
  })
  expect(created.status()).toBe(201)
  const meetingType = (await created.json()) as { id: string }

  const slotsResponse = await request.get(
    `${backendUrl}/api/meeting-types/${meetingType.id}/slots`,
  )
  expect(slotsResponse.status()).toBe(200)
  const slots = (await slotsResponse.json()) as Array<{ start: string; end: string }>
  expect(slots.length).toBeGreaterThan(0)

  await page.goto('/')
  await page.getByRole('button', { name: 'Гость' }).click()
  await expect(page.getByRole('heading', { name: 'Выберите тип встречи' })).toBeVisible()

  await page.getByRole('button', { name: title }).click()
  await expect(page.getByRole('heading', { name: 'Свободное время' })).toBeVisible()

  const calendar = page.getByLabel('Календарь свободных слотов')
  await expect(calendar).toBeVisible()
  await expect(calendar.locator('.slot-item').first()).toHaveText(/\d{2}:\d{2}–\d{2}:\d{2}/)
  await expect(calendar.locator('.slot-day').first()).toBeVisible()
})

test('slots API returns 404 for an unknown meeting type', async ({ request }) => {
  const response = await request.get(`${backendUrl}/api/meeting-types/missing/slots`)
  expect(response.status()).toBe(404)
  expect(await response.json()).toEqual({ message: 'meeting type not found' })
})
