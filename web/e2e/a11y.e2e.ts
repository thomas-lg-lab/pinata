import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, PHONE, test } from './fixtures'

const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

async function expectNoViolation(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle')
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze()
  const found = violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} (${n.failureSummary?.split('\n')[1]?.trim()})`))
  expect(found).toEqual([])
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 })

test.beforeAll(async ({ party }) => {
  for (const caption of ['At the beach', 'On stage', 'Asleep']) await party.addPhoto({ caption, status: 'approved', year: '2010' })
  await party.addPhoto({ caption: 'To review', status: 'pending', submittedBy: 'Zoé' })
  await party.addReply({ firstName: 'Noah', presence: 'yes', guests: 1, diet: 'No nuts', song: 'Wannabe', message: 'Hello' })
})

test.describe('guest pages', () => {
  test.use({ viewport: PHONE })

  for (const path of ['', 'info', 'reply', 'gallery', 'games', 'games/bonk', 'games/catch', 'games/memory', 'games/quiz', 'games/dress-up', 'nowhere']) {
    test(`/${path}`, async ({ page }) => {
      await page.goto(`/#/${path}`)
      await expect(heading(page)).toBeVisible()
      await expectNoViolation(page)
    })
  }

  test('the reply form, filled in and with its errors', async ({ page }) => {
    await page.goto('/#/reply')
    await page.getByText('Obviously').click()
    await page.getByRole('button', { name: 'Add a plus-one' }).click()
    await page.getByRole('button', { name: 'Send my reply' }).click()
    await expect(page.getByText('We need at least your first name.')).toBeVisible()
    await expectNoViolation(page)
  })

  test('the confirmation', async ({ page, party }) => {
    const token = await party.addReply({ firstName: 'Ada', presence: 'yes' })
    await page.goto(`/#/thanks/${token}`)
    await expect(page.getByRole('heading', { name: 'Got it, Ada!' })).toBeVisible()
    await expectNoViolation(page)
  })

  test('the confirmation\'s link, hovered on the pink screen, stays in the text color', async ({ page, party }) => {
    const token = await party.addReply({ firstName: 'Lin', presence: 'yes' })
    await page.goto(`/#/thanks/${token}`)
    const home = page.getByRole('link', { name: 'Back to home' })
    await home.hover()
    await expect(home).toHaveCSS('color', 'rgb(27, 16, 51)')
  })

  test('a selected language still shows in forced colors', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await page.goto('/#/')
    // Forced colors paint both backgrounds as the white of the bar, transparent or not: the text color tells them apart.
    const text = (name: RegExp) => page.getByRole('button', { name }).evaluate((b) => getComputedStyle(b).color)
    expect(await text(/^EN/)).not.toBe(await text(/^FR/))
  })

  test('the focus ring of the current tab still shows in forced colors', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' })
    await page.goto('/#/info')
    const tab = page.locator('a[aria-current="page"]').first()
    await tab.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(tab).toBeFocused()
    // Computed styles report the same outline with or without the ring on Canvas: only the drawn pixels tell.
    const png = (await tab.screenshot()).toString('base64')
    const [edge, inside] = await page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const at = (x: number) => ctx.getImageData(x, Math.round(img.height / 2), 1, 1).data.slice(0, 3).join()
      return [at(3), at(9)]
    }, png)
    expect(edge).not.toBe(inside)
  })

  test('an enlarged photo', async ({ page }) => {
    await page.goto('/#/gallery')
    await page.getByRole('button', { name: 'Enlarge: At the beach' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expectNoViolation(page)
  })

  test('the photo form', async ({ page }) => {
    await page.goto('/#/gallery')
    await page.getByRole('button', { name: 'Send in a photo' }).click()
    await page.getByRole('button', { name: 'Send the photo' }).click()
    await expect(page.getByText('Pick a photo first.')).toBeVisible()
    await expectNoViolation(page)
  })
})

test.describe('entry screens', () => {
  test.use({ as: 'stranger', viewport: PHONE })

  test('the access code and its error', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Access code').fill('wrong guess')
    await page.getByRole('button', { name: 'Let me in' }).click()
    await expect(page.getByRole('alert')).toBeVisible()
    await expectNoViolation(page)
  })

  test('the login', async ({ page }) => {
    await page.goto('/#/backstage')
    await expect(page.getByLabel('Email')).toBeVisible()
    await expectNoViolation(page)
  })
})

test.describe('backstage', () => {
  test.use({ as: 'organizer' })

  for (const tab of ['replies', 'messages', 'photos', 'checklist', 'party', 'games', 'texts', 'appearance']) {
    test(tab, async ({ page }) => {
      await page.goto(`/#/backstage/${tab}`)
      await expect(heading(page)).toBeVisible()
      await expectNoViolation(page)
    })
  }

  test('the menu on a phone', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.goto('/#/backstage/replies')
    await page.getByRole('button', { name: 'The site' }).click()
    await expect(page.getByRole('link', { name: 'Look and access' })).toBeVisible()
    await expectNoViolation(page)
  })
})
