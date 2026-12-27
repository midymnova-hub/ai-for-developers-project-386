import { expect, test } from '@playwright/test'

const backendUrl = 'http://127.0.0.1:18080'

test('guest books a free slot created by owner and sees confirmation', async ({ page, request }) => {
  const suffix = Date.now()
  const title = `Запись на звонок ${suffix}`

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()
  await page.getByLabel('Название').fill(title)
  await page.getByLabel('Описание').fill('Консультация по проекту')
  await page.getByLabel('Длительность, минут').fill('45')
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()

  const ownerList = page.getByRole('list', { name: 'Список типов встреч' })
  await expect(ownerList.getByText(title)).toBeVisible()

  await page.getByRole('button', { name: 'Гость' }).click()
  await expect(page.getByRole('heading', { name: 'Выберите тип встречи' })).toBeVisible()
  await page.getByRole('button', { name: title }).click()
  await expect(page.getByRole('heading', { name: 'Свободное время' })).toBeVisible()

  const slots = page.locator('.slot-option')
  await expect(slots.first()).toBeVisible()
  const firstSlot = slots.first()
  const startIso = await firstSlot.locator('time').getAttribute('datetime')
  expect(startIso).not.toBeNull()

  await firstSlot.click()
  await expect(page.getByRole('heading', { name: 'Запись на звонок' })).toBeVisible()
  await page.getByLabel('Ваше имя').fill('Анна')
  await page.getByLabel('Контакт для связи').fill('anna@example.com')
  await page.getByRole('button', { name: 'Записаться' }).click()

  const confirmation = page.getByRole('status')
  await expect(confirmation).toContainText('Вы записаны на звонок')
  await expect(confirmation).toContainText(title)
  await expect(page.getByRole('heading', { name: 'Запись на звонок' })).toHaveCount(0)
  await expect(page.locator(`.slot-option time[datetime="${startIso}"]`)).toHaveCount(0)
  await expect(page.locator('.slot-option').first()).toBeVisible()

  const typesResponse = await request.get(`${backendUrl}/api/meeting-types`)
  expect(typesResponse.status()).toBe(200)
  const meetingTypes = (await typesResponse.json()) as Array<{ id: string; title: string }>
  const meetingType = meetingTypes.find((item) => item.title === title)
  expect(meetingType).toBeDefined()

  const slotsResponse = await request.get(
    `${backendUrl}/api/meeting-types/${meetingType?.id}/slots`,
  )
  expect(slotsResponse.status()).toBe(200)
  const remainingSlots = (await slotsResponse.json()) as Array<{ start: string }>
  expect(remainingSlots.some((slot) => slot.start === startIso)).toBe(false)
})

test('guest sees a clear conflict error when the slot was taken concurrently', async ({
  page,
  request,
}) => {
  const suffix = Date.now()
  const title = `Конфликт записи ${suffix}`
  const created = await request.post(`${backendUrl}/api/meeting-types`, {
    data: { title, description: 'Проверка занятого слота', durationMinutes: 60 },
  })
  expect(created.status()).toBe(201)
  const meetingType = (await created.json()) as { id: string }

  await page.goto('/')
  await page.getByRole('button', { name: 'Гость' }).click()
  await page.getByRole('button', { name: title }).click()
  await expect(page.getByRole('heading', { name: 'Свободное время' })).toBeVisible()

  const slots = page.locator('.slot-option')
  await expect(slots.last()).toBeVisible()
  const lastSlot = slots.last()
  const startIso = await lastSlot.locator('time').getAttribute('datetime')
  expect(startIso).not.toBeNull()

  await lastSlot.click()
  await expect(page.getByRole('heading', { name: 'Запись на звонок' })).toBeVisible()
  await page.getByLabel('Ваше имя').fill('Анна')
  await page.getByLabel('Контакт для связи').fill('anna@example.com')

  const concurrent = await request.post(`${backendUrl}/api/bookings`, {
    data: {
      meetingTypeId: meetingType.id,
      start: startIso,
      guestName: 'Борис',
      guestContact: 'boris@example.com',
    },
  })
  expect(concurrent.status()).toBe(201)

  await page.getByRole('button', { name: 'Записаться' }).click()

  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Это время уже занято')
  await expect(page.locator(`.slot-option time[datetime="${startIso}"]`)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Запись на звонок' })).toHaveCount(0)

  const duplicate = await request.post(`${backendUrl}/api/bookings`, {
    data: {
      meetingTypeId: meetingType.id,
      start: startIso,
      guestName: 'Вера',
      guestContact: 'vera@example.com',
    },
  })
  expect(duplicate.status()).toBe(409)
  expect(await duplicate.json()).toEqual({ message: 'slot is unavailable' })
})
