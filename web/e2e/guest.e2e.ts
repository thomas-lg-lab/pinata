import type { Page } from '@playwright/test'
import { expect, PHONE, PHOTO, test } from './fixtures'

test.use({ viewport: PHONE })

test.describe('the access code', () => {
  test.use({ as: 'stranger' })

  test('refuses a wrong code, lets the right one in and remembers it', async ({ page, party }) => {
    await page.goto('/')
    await page.getByLabel('Access code').fill('wrong guess')
    await page.getByRole('button', { name: 'Let me in' }).click()
    await expect(page.getByRole('alert')).toHaveText('That’s not the right code.')
    await expect(page.getByLabel('Access code')).toBeFocused()

    await page.getByLabel('Access code').fill(party.code)
    await page.getByRole('button', { name: 'Let me in' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Mia')

    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Mia')
  })

  test('offers to try again when the site did not answer', async ({ page }) => {
    let down = true
    await page.route('**/api/party/access', (route) => (down ? route.abort() : route.continue()))
    await page.goto('/')
    // Until the site has answered, the page cannot know which languages the party offers: it speaks the default one.
    await expect(page.getByRole('alert')).toContainText('Le site fait la sieste')
    down = false
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByLabel('Access code')).toBeVisible()
  })
})

test('replies, then changes the reply with its link', async ({ page, party }) => {
  await page.goto('/#/reply')
  await page.getByRole('button', { name: 'Send my reply' }).click()
  await expect(page.getByText('We need at least your first name.')).toBeVisible()
  await expect(page.getByLabel(/^First name/)).toBeFocused()

  await page.getByLabel(/^First name/).fill('Zoé')
  await page.getByText('Obviously').click()
  await page.getByRole('button', { name: 'Add a plus-one' }).click()
  await page.getByLabel('Dietary needs or allergies').fill('No nuts')
  await page.getByRole('button', { name: 'Send my reply' }).click()
  await expect(page.getByRole('heading', { name: 'Got it, Zoé!' })).toBeVisible()
  const link = await page.locator('code').innerText()

  await page.goto('/')
  await page.goto(link)
  await expect(page.getByLabel(/^First name/)).toHaveValue('Zoé')
  await expect(page.getByLabel('Dietary needs or allergies')).toHaveValue('No nuts')
  await page.getByText('I’ll regret it for the rest of my life').click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Got it, Zoé!' })).toBeVisible()

  const replies = (await party.list('rsvps')).filter((r) => r.firstName === 'Zoé')
  expect(replies).toHaveLength(1)
  expect(replies[0]).toMatchObject({ presence: 'no' })
})

test('points back to the reply already sent, and keeps it when another guest\'s link is opened', async ({ page, party }) => {
  const theirs = await party.addReply({ firstName: 'Sacha', presence: 'yes' })
  await page.goto('/#/reply')
  await page.getByLabel(/^First name/).fill('Lou')
  await page.getByText('Obviously').click()
  await page.getByRole('button', { name: 'Send my reply' }).click()
  await expect(page.getByRole('heading', { name: 'Got it, Lou!' })).toBeVisible()

  await page.goto(`/#/reply/${theirs}`)
  await expect(page.getByLabel(/^First name/)).toHaveValue('Sacha')

  await page.goto('/#/reply')
  await expect(page.getByText('A reply was already sent from this device.')).toBeVisible()
  await page.getByRole('link', { name: 'Change my reply' }).click()
  await expect(page.getByLabel(/^First name/)).toHaveValue('Lou')
})

test('keeps the changes to a reply when the guest switches language', async ({ page, party }) => {
  const token = await party.addReply({ firstName: 'Noa', presence: 'yes' })
  let loads = 0
  page.on('request', (request) => {
    if (request.method() === 'GET' && request.url().endsWith('/api/party/rsvp/mine')) loads += 1
  })
  await page.goto(`/#/reply/${token}`)
  await expect(page.getByLabel(/^First name/)).toHaveValue('Noa')
  await page.getByLabel(/^First name/).fill('Noah')

  await page.getByRole('button', { name: 'FR – Français' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByLabel(/^Prénom/)).toHaveValue('Noah')
  expect(loads).toBe(1)
})

test('asks before leaving a reply that is not sent', async ({ page }) => {
  await page.goto('/#/reply')
  await page.getByLabel(/^First name/).fill('Lou')
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('Your reply is not sent yet.')
    void dialog.dismiss()
  })
  await page.evaluate(() => (location.hash = '#/info'))
  await expect(page.getByLabel(/^First name/)).toHaveValue('Lou')
  expect(page.url()).toContain('#/reply')
})

test('sends a photo, which waits for review', async ({ page, party }) => {
  await page.goto('/#/gallery')
  await page.getByRole('button', { name: 'Send in a photo' }).click()
  await page.getByLabel(/Choose photos/).setInputFiles(PHOTO)
  await expect(page.getByLabel('Your first name')).toHaveAttribute('autocomplete', 'given-name')
  await page.getByLabel('Your first name').fill('Zoé')
  await page.getByLabel('A caption').fill('At the beach')
  // A live region is announced reliably only if it is already there, empty, when its text arrives.
  await expect(page.getByRole('status')).toHaveText('')
  await page.getByRole('button', { name: 'Send the photo' }).click()
  await expect(page.getByRole('status')).toContainText('Photo received!')

  expect(await party.list('photos')).toEqual([expect.objectContaining({ caption: 'At the beach', status: 'pending', submittedBy: 'Zoé' })])
  await page.reload()
  await expect(page.getByText('Photos are coming soon.')).toBeVisible()
  await expect(page.getByText('At the beach')).toHaveCount(0)
})

test('plays the quiz to the score', async ({ page }) => {
  await page.goto('/#/games')
  await page.getByRole('link', { name: 'Who knows Mia?' }).click()
  await expect(page.getByRole('status')).toHaveText('')
  await page.getByRole('button', { name: 'Lyon' }).click()
  await expect(page.getByRole('status')).toHaveText('Spot on!')
  await page.getByRole('button', { name: 'Next question' }).click()
  await page.getByRole('button', { name: 'Chocolate' }).click()
  await expect(page.getByRole('status')).toHaveText('Nope.')
  await page.getByRole('button', { name: 'See my score' }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
})

test('keeps the keyboard where the game goes on, each time the pressed button goes away', async ({ page }) => {
  await page.goto('/#/games')
  await page.getByRole('link', { name: 'Who knows Mia?' }).click()
  await page.getByRole('button', { name: 'Lyon' }).press('Enter')
  await page.getByRole('button', { name: 'Next question' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'What is her favourite cake?' })).toBeFocused()
  await page.getByRole('button', { name: 'Lemon' }).press('Enter')
  await page.getByRole('button', { name: 'See my score' }).press('Enter')
  await expect(page.getByText('2 / 2')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start over' })).toBeFocused()
})

test('plays memory to the end with the keyboard, hearing each turn', async ({ page, party }) => {
  for (const caption of ['Cake', 'Dance', 'Nap']) await party.addPhoto({ caption, status: 'approved', year: '2012' })
  // With this shuffle the first two cards are never a pair, so the first turn is always a miss.
  await page.addInitScript(() => (Math.random = () => 0))
  await page.goto('/#/games/memory')
  const status = page.getByRole('status')
  const card = (n: number) => page.getByRole('button', { name: new RegExp(`^Card ${n}[:,]`) })
  const photoOn = async (n: number) => (await card(n).getAttribute('aria-label'))!.replace(/^Card \d+: /, '').replace(/, pair found$/, '')
  await expect(card(1)).toHaveAccessibleName('Card 1, face down')
  const total = await page.getByRole('button', { name: /^Card \d+, face down$/ }).count()
  expect(total).toBeGreaterThanOrEqual(6)

  const photos = new Map<number, string>()
  const found = new Set<number>()
  let misses = 0
  const turn = async (a: number, b: number) => {
    await card(a).press('Enter')
    photos.set(a, await photoOn(a))
    await expect(status).toHaveText(photos.get(a)!)
    await card(b).press('Enter')
    photos.set(b, await photoOn(b))
    if (photos.get(a) === photos.get(b)) {
      found.add(a).add(b)
      await expect(status).toContainText(`A pair: ${photos.get(a)}!`)
    } else {
      misses += 1
      await expect(status).toHaveText(`Not a pair: ${photos.get(a)} and ${photos.get(b)}.`)
      await page.waitForTimeout(1500)
      await expect(card(a)).toHaveAccessibleName(`Card ${a}: ${photos.get(a)}`)
      await expect(card(b)).toHaveAccessibleName(`Card ${b}: ${photos.get(b)}`)
    }
  }

  for (let n = 1; n + 1 <= total; n += 2) await turn(n, n + 1)
  for (let n = 1; n <= total; n++) {
    if (found.has(n)) continue
    const twin = [...photos].find(([m, photo]) => m !== n && !found.has(m) && photo === photos.get(n))![0]
    await turn(n, twin)
  }
  expect(misses).toBeGreaterThan(0)
  await expect(status).toContainText('Won in')
  await expect(card(1)).toHaveAccessibleName(/, pair found$/)
})

test('counts a held Enter key once in catch', async ({ page }) => {
  await page.goto('/#/games/catch')
  await page.getByRole('button', { name: 'Let’s go' }).click()
  await page.getByRole('button', { name: 'Catch Mia’s head' }).focus()
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Caught/ })).toHaveText(/^Caught 1 time\./)
})

/** Points the site at a face image the server does not have, as when the file fails to load. */
async function breakFace(page: Page): Promise<void> {
  await page.route('**/api/collections/site/records?*', async (route) => {
    const response = await route.fetch()
    const body = (await response.json()) as { items: Record<string, unknown>[] }
    await route.fulfill({ response, json: { ...body, items: body.items.map((item) => ({ ...item, face: 'missing.png' })) } })
  })
}

test('keeps catch playable when the face image fails to load', async ({ page }) => {
  await breakFace(page)
  const failed = page.waitForResponse((response) => response.url().includes('missing.png') && response.status() === 404)
  await page.goto('/#/games/catch')
  await failed
  await page.getByRole('button', { name: 'Let’s go' }).click()
  const ball = page.getByRole('button', { name: 'Catch Mia’s head' })
  await expect(ball).toBeVisible()
  await expect(ball).toContainText('Mia')
  await ball.press('Enter')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Caught/ })).toHaveText(/^Caught 1 time\./)
})

test('still downloads the dress-up when the face image fails to load', async ({ page }) => {
  await breakFace(page)
  await page.goto('/#/games/dress-up')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download the masterpiece' }).click()
  expect((await download).suggestedFilename()).toBe('mia-makeover.png')
})

test('gives focus back to the photo when its viewer is closed, and reads the tab bar after the page', async ({ page, party }) => {
  await party.addPhoto({ caption: 'At the beach', status: 'approved', year: '2010' })
  await page.goto('/#/gallery')
  const photo = page.getByRole('button', { name: /At the beach/ }).first()
  await photo.press('Enter')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(photo).toBeFocused()
  expect(await page.evaluate(() => !!(document.querySelector('main')!.compareDocumentPosition(document.querySelector('nav.gbar')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true)
})

test.describe('on a small phone held sideways', () => {
  test.use({ viewport: { width: 568, height: 320 } })

  test('lets the whole photo be seen in its viewer, under a long caption', async ({ page, party }) => {
    const caption = 'The whole family on the pier, the summer the boat sank and nobody minded, with the dog, the three cousins, grandma in her hat and a cake that had seen better days'
    await party.addPhoto({ caption, status: 'approved', year: '2011' })
    await party.addPhoto({ caption: 'The next one', status: 'approved', year: '2012' })
    // The fixture's photo is a single pixel: a large one is what has to fit.
    await page.route('**/api/files/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="teal"/></svg>' }))
    await page.goto('/#/gallery')
    await page.getByRole('button', { name: /The whole family on the pier/ }).click()
    const photo = page.getByRole('dialog').getByRole('img', { name: caption })
    await photo.scrollIntoViewIfNeeded()
    await expect(photo).toBeInViewport({ ratio: 1 })
  })
})

test('tells the guest when the browser refuses to copy their link, and selects it to copy by hand', async ({ page, party }) => {
  const token = await party.addReply({ firstName: 'Inès', presence: 'yes' })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) } })
  })
  await page.goto(`/#/thanks/${token}`)
  await expect(page.getByRole('status')).toHaveText('')
  await page.getByRole('button', { name: 'Copy my link' }).click()
  await expect(page.getByRole('status')).toHaveText('Your browser refused to copy the link: it is selected above, copy it by hand.')
  await expect(page.getByRole('status')).toBeVisible()
  expect(await page.evaluate(() => getSelection()?.toString())).toContain(`#/reply/${token}`)
})

test('tells the guest that a site on plain http cannot copy their link, and selects it to copy by hand', async ({ page, party }) => {
  const token = await party.addReply({ firstName: 'Inès', presence: 'yes' })
  // The test site runs on localhost, which browsers treat as secure: this is what a party served over http looks like.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'isSecureContext', { value: false })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await page.goto(`/#/thanks/${token}`)
  await page.getByRole('button', { name: 'Copy my link' }).click()
  await expect(page.getByRole('status')).toHaveText('Your browser only copies on an https address: the link is selected above, copy it by hand.')
  expect(await page.evaluate(() => getSelection()?.toString())).toContain(`#/reply/${token}`)
})

test('downloads none of the backstage\'s texts as a guest', async ({ page }) => {
  // By content, not by file name: texts imported by mistake are folded into the site's own script, under its name.
  const scripts: Promise<string>[] = []
  page.on('response', (response) => {
    if (response.request().resourceType() === 'script') scripts.push(response.text())
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByRole('link', { name: 'Gallery' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const loaded = (await Promise.all(scripts)).join('\n')
  expect(loaded.length).toBeGreaterThan(10_000)
  expect(loaded).not.toContain('Before sending')
  expect(loaded).not.toContain('Avant d’envoyer')
})

test('keeps the chosen language from page to page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'FR – Français' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await page.getByRole('link', { name: 'Galerie' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Proposer une photo' })).toBeVisible()
})

test('counts down in the singular for one of a unit, in each language', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-04-16T16:58:30.000Z'))
  await page.goto('/')
  const cells = page.getByRole('region', { name: 'Countdown' }).locator('.grid > div')
  await expect(cells).toHaveText(['1 day', '1 hour', '1 minute', '30 seconds'], { useInnerText: true })

  await page.getByRole('button', { name: 'FR – Français' }).click()
  await expect(page.getByRole('region', { name: 'Compte à rebours' }).locator('.grid > div')).toHaveText(['1 jour', '1 heure', '1 minute', '30 secondes'], { useInnerText: true })
})

test('shows a way home on an unknown page', async ({ page }) => {
  await page.goto('/#/nowhere')
  await page.getByRole('link', { name: 'Back to home' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Mia')
})
