import { expect, test } from '@playwright/test'

test('renders the frontend starter page and backend health is ok', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible()

  const response = await request.get('http://127.0.0.1:18080/health')
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok' })
})
