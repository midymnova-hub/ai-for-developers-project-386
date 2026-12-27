import { expect, test } from '@playwright/test'
import { backendUrl } from './helpers'

test('renders the owner screen and backend health is ok', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Календарь звонков' })).toBeVisible()

  const response = await request.get(`${backendUrl}/health`)
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok' })
})
