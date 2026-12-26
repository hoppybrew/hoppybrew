/** The phone menu by keyboard: focus goes in, stays in and comes back (#160). */
import { expect, test } from '@playwright/test'
import { seedSession, stubNetwork } from './stubApi'

test.use({ viewport: { width: 390, height: 780 } })

test('the phone menu keeps the focus until Escape', async ({ context, page, baseURL }) => {
  await seedSession(context)
  await stubNetwork(context, baseURL as string)
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' })
  const button = page.getByTestId('app-bar-menu')
  await button.focus()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await expect(menu).toBeVisible()

  const inside = () => menu.evaluate((element) => element.contains(document.activeElement))
  for (let press = 0; press < 40; press++) {
    await page.keyboard.press('Tab')
    expect(await inside(), `after ${press + 1} times Tab`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(button).toBeFocused()

  await page.keyboard.press('Enter')
  await menu.getByRole('link', { name: 'Recipes', exact: true }).click()
  await expect(page).toHaveURL(/\/recipes$/)
  await expect(menu).toBeHidden()
})
