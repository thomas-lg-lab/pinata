import type { Page } from '@playwright/test'
import { expect, PHONE, PHONE_PHOTO, PHOTO, test } from './fixtures'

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
  await page.locator('code').click()
  await expect(page.getByLabel(/^First name/)).toHaveValue('Zoé')
  await expect(page.getByLabel('Dietary needs or allergies')).toHaveValue('No nuts')
  await page.getByText('I’ll regret it for the rest of my life').click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Got it, Zoé!' })).toBeVisible()

  const replies = (await party.list('rsvps')).filter((r) => r.firstName === 'Zoé')
  expect(replies).toHaveLength(1)
  expect(replies[0]).toMatchObject({ presence: 'no' })
})

test.describe('the confetti', () => {
  test.use({ viewport: { width: 390, height: 600 }, contextOptions: { reducedMotion: 'no-preference' } })

  test('falls out of a page taller than the screen instead of stopping across it', async ({ page, party }) => {
    const token = await party.addReply({ firstName: 'Lola', presence: 'yes' })
    await page.goto(`/#/thanks/${token}`)
    await expect(page.getByRole('heading', { name: 'Got it, Lola!' })).toBeVisible()
    await page.evaluate(async () => {
      await Promise.all(document.getAnimations().map((animation) => animation.finished))
      window.scrollTo(0, document.documentElement.scrollHeight)
    })
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
    await expect(page.locator('.confetti span').first()).not.toBeInViewport()
  })
})

test('confirms without celebrating to a guest who cannot come', async ({ page, party }) => {
  const token = await party.addReply({ firstName: 'Max', presence: 'no' })
  await page.goto(`/#/thanks/${token}`)
  await expect(page.getByRole('heading', { name: 'Got it, Max!' })).toBeVisible()
  await expect(page.getByText('Mia knows. She will miss you')).toBeVisible()
  await expect(page.getByText('Yesss')).toHaveCount(0)
  await expect(page.locator('.confetti')).toHaveCount(0)

  await page.goto('/#/thanks/preview-no')
  await expect(page.getByText('Mia knows. She will miss you')).toBeVisible()

  const coming = await party.addReply({ firstName: 'Ida', presence: 'maybe' })
  await page.goto(`/#/thanks/${coming}`)
  await expect(page.getByText('Yesss')).toBeVisible()
})

test('opens the reply form from the link of the confirmation organizers preview', async ({ page }) => {
  await page.goto('/#/thanks/preview')
  await page.locator('code').click()
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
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

test('sends a phone photo without its EXIF block, where the camera writes the place it was taken', async ({ page, party }) => {
  expect(PHONE_PHOTO.buffer.includes('Exif\0\0')).toBe(true)
  await page.goto('/#/gallery')
  await page.getByRole('button', { name: 'Send in a photo' }).click()
  await page.getByLabel(/Choose photos/).setInputFiles(PHONE_PHOTO)
  await page.getByLabel('Your first name').fill('Zoé')
  await page.getByLabel('A caption').fill('From my phone')
  await page.getByRole('button', { name: 'Send the photo' }).click()
  await expect(page.getByRole('status')).toContainText('Photo received!')
  const sent = (await party.list('photos')).find((photo) => photo.caption === 'From my phone')!
  const stored = await party.photoFile(sent)
  expect(stored.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]))
  expect(stored.includes('Exif\0\0')).toBe(false)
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

test('counts a catch made with the pointer, once per press, and none with a key', async ({ page }) => {
  await page.goto('/#/games/catch')
  const start = page.getByRole('button', { name: 'Let’s go' })
  await expect(start).toHaveAccessibleDescription('Played with a mouse or a finger.')
  await start.click()
  expect(await page.locator('.arena').evaluate((arena) => arena.getAttribute('aria-hidden') === 'true' && !arena.querySelector('button, a, input, [tabindex]'))).toBe(true)
  const ball = page.locator('.ball')
  await ball.focus()
  await expect(ball).not.toBeFocused()
  await ball.dispatchEvent('pointerdown', { isPrimary: true })
  await ball.dispatchEvent('pointerdown', { isPrimary: false })
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Caught/ })).toHaveText(/^Caught 1 time\./)
})

test.describe('bonk at the relaxed pace', () => {
  test('is on when the device asks for less motion, keeps the head up until it is hit, and says where it went', async ({ page }) => {
    await page.goto('/#/games/bonk')
    await expect(page.getByRole('checkbox', { name: /Relaxed pace/ })).toBeChecked()
    await page.getByRole('button', { name: 'Let’s go' }).click()
    const up = page.getByRole('button', { name: /^Hole \d: bonk/ })
    const where = page.getByRole('status').filter({ hasText: /^The head is in hole/ })
    const first = (await up.getAttribute('aria-label'))!.match(/^Hole (\d)/)![1]
    await expect(where).toHaveText(`The head is in hole ${first}.`)
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(250)
      expect(await page.locator('.hole.up').getAttribute('aria-label')).toMatch(new RegExp(`^Hole ${first}:`))
    }

    await up.press('Enter')
    await expect(up).not.toHaveAccessibleName(new RegExp(`^Hole ${first}:`))
    const second = (await up.getAttribute('aria-label'))!.match(/^Hole (\d)/)![1]
    await expect(where).toHaveText(`The head is in hole ${second}.`)
  })

  test.describe('without a wish for less motion', () => {
    test.use({ contextOptions: { reducedMotion: 'no-preference' } })

    test('is off, and the head\'s moves go unsaid', async ({ page }) => {
      await page.goto('/#/games/bonk')
      await expect(page.getByRole('checkbox', { name: /Relaxed pace/ })).not.toBeChecked()
      await page.getByRole('button', { name: 'Let’s go' }).click()
      await expect(page.getByRole('button', { name: /^Hole \d: bonk/ })).toBeVisible()
      await page.waitForTimeout(1200)
      await expect(page.getByRole('status').filter({ hasText: /hole/ })).toHaveCount(0)
    })
  })
})

test('says it is loading, not that nobody played, until the scores arrive', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/collections/scores/records?*', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/#/games/catch')
  const board = page.locator('section', { has: page.getByRole('heading', { name: 'Leaderboard' }) })
  await expect(board.getByText('Loading…')).toBeVisible()
  await expect(board.getByText(/Nobody’s played yet/)).toHaveCount(0)
  release()
  await expect(board.getByText(/Nobody’s played yet/)).toBeVisible()
})

test('says it is loading, not a count of moves, until the memory photos arrive', async ({ page, party }) => {
  for (const caption of ['Cake', 'Dance', 'Nap']) await party.addPhoto({ caption, status: 'approved', year: '2012' })
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/collections/photos/records?*', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/#/games/memory')
  await expect(page.getByText('Loading…')).toBeVisible()
  await expect(page.getByText(/^\d+ moves?$/)).toHaveCount(0)
  release()
  await expect(page.getByText('0 moves')).toBeVisible()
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
  const ball = page.locator('.ball')
  await expect(ball).toBeVisible()
  await expect(ball).toContainText('Mia')
  await ball.dispatchEvent('pointerdown', { isPrimary: true })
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

  test('keeps the viewer\'s close button in sight, clear of the photo and its caption, wherever the viewer is scrolled', async ({ page, party }) => {
    const caption = 'On the ferry to the island, soaked through, singing louder than the engine, with a cooler of lemonade, two lost hats, a sunburnt nose and grandpa asleep on the bench'
    await party.addPhoto({ caption, status: 'approved', year: '2011' })
    await party.addPhoto({ caption: 'The one after', status: 'approved', year: '2012' })
    await page.route('**/api/files/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="teal"/></svg>' }))
    await page.goto('/#/gallery')
    const thumb = page.getByRole('button', { name: /On the ferry to the island/ })
    await thumb.click()
    const dialog = page.getByRole('dialog')
    const close = dialog.getByRole('button', { name: 'Close' })
    const overlaps = () => dialog.evaluate((el) => {
      const box = (s: string) => el.querySelector(s)!.getBoundingClientRect()
      const button = box('.close')
      return ['img', 'p'].filter((s) => {
        const other = box(s)
        return button.left < other.right && other.left < button.right && button.top < other.bottom && other.top < button.bottom
      })
    })
    expect(await dialog.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    for (const top of [0, 10_000]) {
      await dialog.evaluate((el, y) => el.scrollTo(0, y), top)
      await expect(close).toBeInViewport({ ratio: 1 })
      expect(await overlaps()).toEqual([])
    }
    await close.click()
    await expect(dialog).toBeHidden()
    await expect(thumb).toBeFocused()
  })
})

test.describe('on a narrow phone held upright', () => {
  test.use({ viewport: { width: 320, height: 568 } })

  test('never lets the viewer\'s close button cover the photo while the viewer scrolls', async ({ page, party }) => {
    const caption = 'Up the lighthouse stairs, all two hundred of them, with a picnic basket, a kite that never flew, three cousins arguing about the view and grandpa counting every step aloud'
    await party.addPhoto({ caption, status: 'approved', year: '2013' })
    await party.addPhoto({ caption: 'At the top', status: 'approved', year: '2014' })
    await page.route('**/api/files/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="1200"><rect width="600" height="1200" fill="teal"/></svg>' }))
    await page.goto('/#/gallery')
    const thumb = page.getByRole('button', { name: /Up the lighthouse stairs/ })
    await thumb.click()
    const dialog = page.getByRole('dialog')
    const close = dialog.getByRole('button', { name: 'Close' })
    await expect(dialog.getByRole('img', { name: caption })).toBeVisible()
    expect(await dialog.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    for (const part of [0, 0.25, 0.5, 0.75, 1]) {
      const photoUnderClose = await dialog.evaluate(async (el, part) => {
        el.scrollTo(0, (el.scrollHeight - el.clientHeight) * part)
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const { left, right, top, bottom } = el.querySelector('.close')!.getBoundingClientRect()
        const img = el.querySelector('img')
        return [[left + 1, top + 1], [right - 1, top + 1], [left + 1, bottom - 1], [right - 1, bottom - 1], [left + 1, (top + bottom) / 2]]
          .some(([x, y]) => document.elementFromPoint(x, y) === img)
      }, part)
      expect(photoUnderClose).toBe(false)
      await expect(close).toBeInViewport({ ratio: 1 })
    }
    await expect(dialog.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 1 })
    await close.click()
    await expect(dialog).toBeHidden()
    await expect(thumb).toBeFocused()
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

test.describe('a game that does not load', () => {
  const NAP = 'The site is having a nap. Try again in a few minutes.'
  const BONK_CHUNK = /\/assets\/Bonk-[^/]*\.js$/

  test('says so after one reload, and opens on its heading once Try again gets it', async ({ page }) => {
    let down = true
    let loads = 0
    page.on('load', () => loads++)
    await page.route(BONK_CHUNK, (route) => (down ? route.abort() : route.continue()))
    await page.goto('/#/games')
    await page.getByRole('link', { name: /Bonk/ }).first().click()
    await expect(page.getByRole('alert')).toHaveText(NAP)
    await expect(page).toHaveURL(/#\/games\/bonk$/)
    // A tab left open across a redeploy asks for a file the new build no longer has: one reload fetches the new build.
    expect(loads).toBe(2)

    down = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Bonk the head' })).toBeFocused()
  })

  test('opens on its heading when it arrives after the page stopped waiting, but not on a link opened directly', async ({ page }) => {
    await page.route(BONK_CHUNK, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 4000))
      await route.continue()
    })
    await page.goto('/#/games')
    await page.getByRole('link', { name: /Bonk/ }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Bonk the head' })).toBeFocused({ timeout: 8000 })

    await page.goto('about:blank')
    await page.goto('/#/games/bonk')
    await expect(page.getByRole('heading', { level: 1, name: 'Bonk the head' })).toBeVisible({ timeout: 8000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Bonk the head' })).not.toBeFocused()
  })

  test('keeps the site on screen without a network instead of reloading into the browser\'s offline page', async ({ page, context }) => {
    await page.goto('/#/games')
    await expect(page.getByRole('link', { name: /Bonk/ }).first()).toBeVisible()
    await context.setOffline(true)
    await page.getByRole('link', { name: /Bonk/ }).first().click()
    await expect(page.getByRole('alert')).toHaveText(NAP)
    const retry = page.getByRole('button', { name: 'Try again' })
    await expect(retry).toBeFocused()
    await retry.click()
    await expect(retry).toBeEnabled()
    await expect(retry).toBeFocused()

    await context.setOffline(false)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Bonk the head' })).toBeFocused()
  })
})
