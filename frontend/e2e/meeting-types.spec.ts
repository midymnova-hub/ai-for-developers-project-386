import { expect, test } from '@playwright/test'

test('owner creates a meeting type and sees it in the list after reload', async ({ page }) => {
  const title = `Звонок с клиентом ${Date.now()}`
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()

  await page.getByLabel('Название').fill(title)
  await page.getByLabel('Описание').fill('Обсуждение проекта')
  await page.getByLabel('Длительность, минут').fill('30')
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()

  const list = page.getByRole('list', { name: 'Список типов встреч' })
  await expect(list.getByText(title)).toBeVisible()
  await expect(list.getByText('Обсуждение проекта')).toBeVisible()
  await expect(list.getByText('30 минут')).toBeVisible()

  await page.reload()
  await expect(list.getByText(title)).toBeVisible()
})

test('owner sees validation error and form values are preserved', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Типы встреч' })).toBeVisible()

  await page.getByLabel('Название').fill('Некорректная встреча')
  await page.getByLabel('Описание').fill('Описание не потеряется')
  await page.getByLabel('Длительность, минут').fill('0')
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()

  await expect(page.getByRole('alert')).toContainText('duration must be between 1 and 540 minutes')
  await expect(page.getByLabel('Название')).toHaveValue('Некорректная встреча')
  await expect(page.getByLabel('Описание')).toHaveValue('Описание не потеряется')
  await expect(page.getByLabel('Длительность, минут')).toHaveValue('0')
})
