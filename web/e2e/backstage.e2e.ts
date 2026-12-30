import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { PHOTO, expect, test, type Party } from './fixtures'

test.describe('logging in', () => {
  test.use({ as: 'stranger' })

  test('refuses a wrong password, then opens the backstage', async ({ page, party }) => {
    await page.goto('/#/backstage')
    await page.getByLabel('Email').fill(party.organizer.email)
    await page.getByLabel('Password', { exact: true }).fill('not-the-password')
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page.getByRole('alert')).toHaveText('Wrong email or password.')

    await page.getByLabel('Password', { exact: true }).fill(party.organizer.password)
    await page.getByRole('button', { name: 'Log in' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Replies|Before you send the link/)
  })
})

test.describe('as an organizer', () => {
  test.use({ as: 'organizer' })

  test('sees a reply arrive without reloading, then deletes it', async ({ page, party }) => {
    const subscribed = page.waitForResponse((r) => r.url().endsWith('/api/realtime') && !!r.request().postData()?.includes('rsvps'))
    await page.goto('/#/backstage/replies')
    await expect(page.getByText('No replies yet.')).toBeVisible()
    await subscribed
    await party.addReply({ firstName: 'Noah', presence: 'yes', guests: 2 })
    const remove = page.getByRole('button', { name: 'Delete Noah’s reply' })
    await expect(remove).toBeVisible()

    page.on('dialog', (dialog) => void dialog.accept())
    await remove.click()
    await expect(page.getByText('No replies yet.')).toBeVisible()
    expect(await party.list('rsvps')).toEqual([])
  })

  test('publishes a photo a guest sent, which then shows in the gallery', async ({ page, party, browser }) => {
    await party.addPhoto({ caption: 'On stage', status: 'pending', year: '2010' })
    await page.goto('/#/backstage/photos')
    await page.getByRole('button', { name: 'Publish', exact: true }).click()
    await expect(page.getByText('Nothing here.')).toBeVisible()

    const guest = await browser.newContext({ baseURL: party.url, storageState: party.guest, locale: 'en-US' })
    const gallery = await guest.newPage()
    await gallery.goto('/#/gallery')
    const photo = gallery.getByRole('button', { name: 'Enlarge: On stage' })
    await photo.click()
    await expect(gallery.getByRole('dialog', { name: 'Enlarged photo' })).toBeVisible()
    await gallery.keyboard.press('Escape')
    await expect(gallery.getByRole('dialog')).toHaveCount(0)
    await expect(photo).toBeFocused()
    await guest.close()
  })

  test('changes the venue, which guests then read', async ({ page, party, browser }) => {
    await page.goto('/#/backstage/party')
    await page.getByLabel('Venue name', { exact: true }).fill('The New Mill')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(page.getByText('Saved. The site is up to date.')).toBeVisible()

    const guest = await browser.newContext({ baseURL: party.url, storageState: party.guest, locale: 'en-US' })
    const info = await guest.newPage()
    await info.goto('/#/info')
    await expect(info.getByText('The New Mill')).toBeVisible()
    await guest.close()
  })

  test('stops asking guests for an email or phone, then asks again', async ({ page, party, browser }) => {
    const guest = await browser.newContext({ baseURL: party.url, storageState: party.guest, locale: 'en-US' })
    const reply = await guest.newPage()
    const token = await party.addReply({ firstName: 'Nour', presence: 'yes', contact: 'nour@example.test' })
    await page.goto('/#/backstage/party')
    const ask = page.getByRole('switch', { name: 'Ask for an email or phone' })
    const save = async () => {
      await page.getByRole('button', { name: 'Save', exact: true }).first().click()
      await expect(page.getByText('Saved. The site is up to date.')).toBeVisible()
    }
    await ask.uncheck()
    await save()

    await reply.goto(`/#/reply/${token}`)
    await expect(reply.getByLabel(/^First name/)).toHaveValue('Nour')
    await expect(reply.getByLabel(/^Email or phone/)).toHaveCount(0)
    await reply.getByRole('button', { name: 'Save' }).click()
    await expect(reply.getByRole('heading', { name: 'Got it, Nour!' })).toBeVisible()
    await expect(reply.getByText('Keep this link safe')).not.toContainText('inbox')
    expect((await party.list('rsvps')).find((r) => r.firstName === 'Nour')).toMatchObject({ contact: 'nour@example.test' })

    await page.reload()
    await expect(ask).not.toBeChecked()
    await ask.check()
    await save()
    await reply.goto('/#/reply')
    await reply.reload()
    await expect(reply.getByLabel(/^Email or phone/)).toBeVisible()
    await guest.close()
  })

  test('sets the party in another time zone than the device\'s', async ({ page, party }) => {
    await page.goto('/#/backstage/party')
    await page.getByLabel('Exact date and time').fill('2030-06-01T19:00')
    await page.getByLabel('Time zone of the party').selectOption('Asia/Tokyo')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(page.getByText('Saved. The site is up to date.')).toBeVisible()
    const [site] = await party.list('site')
    expect(site.config).toMatchObject({ eventDate: '2030-06-01T10:00:00.000Z', timeZone: 'Asia/Tokyo' })

    await page.reload()
    await expect(page.getByLabel('Exact date and time')).toHaveValue('2030-06-01T19:00')
    await expect(page.getByLabel('Time zone of the party')).toHaveValue('Asia/Tokyo')
  })

  test('flags two replies under one name and says when a search matches nothing', async ({ page, party }) => {
    const twin = { firstName: 'Twin', lastName: 'Reply', presence: 'yes', contact: 'twin@example.test' }
    await party.addReply(twin)
    await party.addReply({ ...twin, contact: '' })
    await party.addReply({ firstName: 'Solo', lastName: 'W'.repeat(60), presence: 'yes' })
    await page.goto('/#/backstage/replies')
    await expect(page.getByRole('row', { name: /Twin Reply/ })).toHaveCount(2)
    await expect(page.getByText('Same name or contact as another reply')).toHaveCount(2)

    const box = page.getByRole('region', { name: 'Replies' })
    expect(await box.evaluate((el) => el.querySelector('table')!.scrollWidth <= Math.max(el.clientWidth, 820))).toBe(true)

    await page.getByLabel('Search for a guest').fill('nobody-by-that-name')
    await expect(page.getByText('No reply matches this search.')).toBeVisible()
  })

  test('keeps an answer readable once its option, then its question, is removed', async ({ page, party }) => {
    type Question = { id: string; label: string; optionIds: string[]; retired?: Record<string, string> }
    const rsvp = async () => ((await party.list('site'))[0].config as { rsvp: { form: Question[]; removedQuestions?: Question[] } }).rsvp
    // The notice of the save before can still be on screen: the response is what tells this one is done.
    const save = async () => {
      const saved = page.waitForResponse((r) => r.request().method() === 'PATCH' && r.url().includes('/collections/site/records/'))
      await page.getByRole('button', { name: 'Save', exact: true }).first().click()
      expect((await saved).ok()).toBe(true)
    }
    const choices = page.getByLabel('Choices, one per line', { exact: true }).first()

    await page.goto('/#/backstage/party')
    await page.getByRole('button', { name: 'Add a question' }).click()
    await page.getByLabel('Question type').last().selectOption('choice')
    await page.getByPlaceholder('E.g. Joining the pyjama brunch').last().fill('Menu')
    await choices.fill('Meat\nFish\nVeggie')
    await save()
    const menu = (await rsvp()).form.find((q) => q.label === 'Menu')!
    const fish = menu.optionIds[1]
    await party.addReply({ firstName: 'Fanny', presence: 'yes', answers: { [menu.id]: fish } })

    await choices.fill('Meat\nVeggie')
    await save()
    expect((await rsvp()).form.find((q) => q.id === menu.id)!.retired).toEqual({ [fish]: 'Fish' })
    await page.goto('/#/backstage/replies')
    await expect(page.getByRole('row', { name: /Fanny/ }).getByRole('cell', { name: 'Fish', exact: true })).toBeVisible()

    await page.goto('/#/backstage/party')
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Delete this question' }).last().click()
    await save()
    expect((await rsvp()).removedQuestions).toMatchObject([{ id: menu.id, label: 'Menu', retired: { [fish]: 'Fish' } }])
  })

  test('says Saved on the button that saved, not after an image upload', async ({ page }) => {
    await page.goto('/#/backstage/appearance')
    const save = page.getByRole('button', { name: /^Save/ }).first()
    await page.locator('input[type=file]').first().setInputFiles(PHOTO)
    await expect(page.getByText('Image saved.')).toBeVisible()
    // Read once, not awaited: the wrong label lasted under three seconds, which a retrying assertion would wait out.
    expect((await save.textContent())?.trim()).toBe('Save')

    await save.click()
    await expect(save).toHaveText('Saved ✓')
  })

  test('asks before saving colors that make text hard to read', async ({ page, party }) => {
    const ink = async () => ((await party.list('site'))[0].config as { theme: { ink: string } }).theme.ink
    const saved = await ink()
    await page.goto('/#/backstage/appearance')
    const save = page.getByRole('button', { name: /^Save/ }).first()
    await page.getByLabel('Text and outlines').fill('#bbbbbb')
    await expect(page.getByText('Some text will be hard to read with these colors:')).toBeVisible()

    let asked = ''
    page.once('dialog', (dialog) => {
      asked = dialog.message()
      void dialog.dismiss()
    })
    await save.click()
    expect(asked).toBe('Some text will be hard to read with these colors. Save them anyway?')
    expect(await ink()).toBe(saved)

    page.once('dialog', (dialog) => void dialog.accept())
    await save.click()
    await expect(save).toHaveText('Saved ✓')
    expect(await ink()).toBe('#bbbbbb')

    await page.getByRole('button', { name: 'Back to the default colors' }).click()
    await save.click()
    await expect.poll(ink).toBe(saved)
  })

  test('saves nothing when either question before saving is refused, and closes the site without a code', async ({ page, party }) => {
    const ink = async () => ((await party.list('site'))[0].config as { theme: { ink: string } }).theme.ink
    const access = async () => (await party.list('access'))[0] as { code: string; published: boolean }
    const savedInk = await ink()
    const asked: string[] = []
    let answers: boolean[] = []
    page.on('dialog', (dialog) => {
      asked.push(dialog.message())
      void (answers.shift() ? dialog.accept() : dialog.dismiss())
    })
    const contrast = 'Some text will be hard to read with these colors. Save them anyway?'
    const removal = 'Without a code, anyone with the link can open the site. Continue?'

    await page.goto('/#/backstage/appearance')
    const save = page.getByRole('button', { name: /^Save/ }).first()
    const code = page.getByRole('textbox', { name: 'Code', exact: true })
    await expect(code).toHaveValue(party.code)
    await page.getByLabel('Text and outlines').fill('#bbbbbb')
    await code.fill('')

    answers = [false]
    await save.click()
    expect(asked.splice(0)).toEqual([contrast])

    answers = [true, false]
    await save.click()
    expect(asked.splice(0)).toEqual([contrast, removal])
    expect(await ink()).toBe(savedInk)
    expect(await access()).toMatchObject({ code: party.code, published: true })
    expect((await save.textContent())?.trim()).toBe('Save')

    answers = [false]
    const leaving = page.waitForEvent('dialog')
    await page.getByRole('link', { name: 'Replies' }).first().click()
    await leaving
    expect(asked.splice(0)).toEqual(['You have unsaved changes. Leave anyway? They will be lost.'])
    await expect(page.getByRole('heading', { name: 'Look and access', level: 1 })).toBeVisible()

    // Answered here: a new code on the server gives it a new salt, which would sign out the guest of the later tests.
    let sent: unknown
    await page.route('**/api/collections/access/records/*', async (route) => {
      if (route.request().method() !== 'PATCH') return route.continue()
      sent = route.request().postDataJSON()
      await route.fulfill({ json: { ...(await access()), code: '', published: false } })
    })
    try {
      await page.getByRole('checkbox', { name: 'Site open to guests' }).uncheck()
      answers = [true]
      await save.click()
      await expect(save).toHaveText('Saved ✓')
      expect(asked.splice(0)).toEqual([contrast])
      expect(sent).toEqual({ code: '', published: false })
      await expect(page.getByText('Saved. The site stays closed to guests until you open it.')).toBeVisible()
      expect(await ink()).toBe('#bbbbbb')
    } finally {
      await page.unroute('**/api/collections/access/records/*')
      await page.reload()
      await page.getByRole('button', { name: 'Back to the default colors' }).click()
      await save.click()
      await expect.poll(ink).toBe(savedInk)
    }
  })

  test('keeps a refused code and the closed box on screen, unsaved, once the rest is saved', async ({ page, party }) => {
    await page.goto('/#/backstage/appearance')
    const save = page.getByRole('button', { name: /^Save/ }).first()
    const code = page.getByRole('textbox', { name: 'Code', exact: true })
    const open = page.getByRole('checkbox', { name: 'Site open to guests' })
    await expect(code).toHaveValue(party.code)
    await code.fill('abc')
    await open.uncheck()
    await save.click()
    await expect(page.getByRole('alert').and(page.locator(':not(.notice)'))).toHaveText('The code needs at least 6 characters, not counting spaces.')
    expect((await save.textContent())?.trim()).toBe('Save')
    expect((await party.list('access'))[0]).toMatchObject({ code: party.code, published: true })
    await expect(code).toHaveValue('abc')
    await expect(open).not.toBeChecked()

    page.once('dialog', (dialog) => void dialog.dismiss())
    await page.getByRole('link', { name: 'Replies' }).first().click()
    await expect(page.getByRole('heading', { name: 'Look and access', level: 1 })).toBeVisible()
  })

  test('announces the backstage in the organizer\'s language, not the party\'s', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('party.uiLang', 'fr'))
    await page.goto('/#/backstage/replies')
    await expect(page.getByRole('heading', { name: 'Réponses' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await page.getByRole('link', { name: 'Voir le site' }).first().click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  })

  test('explains in words, in a tab opened from the backstage, that a text is not on the page', async ({ page }) => {
    await page.goto('/#/info?show=info.noSuchField')
    await expect(page.getByText('This text isn’t shown on this page right now', { exact: false })).toBeVisible()
  })

  test('lands on what is left to do while a required step is missing', async ({ page, party }) => {
    await party.addReply({ firstName: 'Test', lastName: 'Reply', presence: 'yes' })
    await page.goto('/#/backstage')
    await expect(page.getByRole('heading', { name: 'Before you send the link', level: 1 })).toBeVisible()
    await page.goto('/#/backstage/replies')
    await expect(page.getByRole('heading', { name: 'Replies', level: 1 })).toBeVisible()
  })

  test('opens a closed site from the checklist, and a guest then gets in', async ({ page, party, browser }) => {
    await party.setAccess({ published: false })
    const guest = await browser.newPage({ storageState: party.guest })
    try {
      await guest.goto('/')
      await expect(guest.getByRole('heading', { name: 'Coming soon…', level: 1 })).toBeVisible()
      await expect(guest.getByRole('textbox')).toHaveCount(0)

      page.on('dialog', (dialog) => void dialog.accept())
      await page.goto('/#/backstage/checklist')
      await expect(page.getByText('The site is closed: guests see a “Coming soon” page', { exact: false })).toBeVisible()
      await page.getByRole('button', { name: 'Open the site' }).click()
      await expect(page.getByRole('button', { name: 'Open the site' })).toHaveCount(0)
      expect((await party.list('access'))[0].published).toBe(true)

      await guest.reload()
      await expect(guest.getByRole('heading', { name: 'Coming soon…', level: 1 })).toHaveCount(0)
      await expect(guest.getByRole('link', { name: /reply/i }).first()).toBeVisible()
    } finally {
      await party.setAccess({ published: true })
      await guest.close()
    }
  })

  test('names each reorder arrow after its item and writes the invitation in a chosen language', async ({ page }) => {
    await page.goto('/#/backstage/party')
    await expect(page.getByRole('button', { name: 'Move Drinks up' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Move Drinks down' })).toBeVisible()
    await page.goto('/#/backstage/checklist')
    const message = page.getByRole('textbox', { name: 'The link to send' })
    await expect(message).toHaveValue(/you’re invited/)
    await page.getByRole('group', { name: 'Language of the message' }).getByRole('button', { name: 'French' }).click()
    await expect(message).toHaveValue(/tu es invité·e/)
  })

  test('shows an unsaved text, and what no page shows, in the preview of the texts tab', async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 })
    await page.goto('/#/backstage/texts')
    const field = page.locator('.text textarea').first()
    await field.fill('Typed and not saved')
    const preview = page.getByRole('complementary', { name: 'Site preview' })
    await expect(preview.frameLocator('iframe').getByText('Typed and not saved').first()).toBeVisible()
    await page.getByLabel('Confirmation e-mail subject').focus()
    await expect(preview.locator('.cover')).toBeVisible()
    await expect(preview.locator('iframe')).toBeHidden()
  })

  test('opens the preview as a dialog on a small screen and gives the page back on Escape', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/#/backstage/texts')
    const toggle = page.getByRole('button', { name: 'Preview', exact: true })
    await toggle.click()
    const dialog = page.getByRole('dialog', { name: 'Site preview' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
    expect(await page.locator('.text textarea').first().evaluate((el) => el.closest('[inert]') !== null)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(toggle).toBeFocused()
    expect(await page.locator('[inert]').count()).toBe(0)
  })

  test('closes the preview dialog on Escape from inside the site, and keeps focus when the window widens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/#/backstage/texts')
    const toggle = page.getByRole('button', { name: 'Preview', exact: true })
    await toggle.click()
    const dialog = page.getByRole('dialog', { name: 'Site preview' })
    await dialog.frameLocator('iframe').locator('body').click()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await toggle.click()
    await expect(dialog).toBeVisible()
    await page.setViewportSize({ width: 1400, height: 900 })
    const aside = page.getByRole('complementary', { name: 'Site preview' })
    await expect(aside).toBeFocused()
    expect(await page.locator('[inert]').count()).toBe(0)
  })

  test('refuses to overwrite what another organizer just saved', async ({ page, party, browser }) => {
    await page.goto('/#/backstage/party')
    await page.getByLabel('Postcode and city', { exact: true }).fill('Shelbyville')

    const other = await browser.newContext({ baseURL: party.url, storageState: party.backstage, locale: 'en-US' })
    const second = await other.newPage()
    await second.goto('/#/backstage/party')
    await second.getByLabel('Postcode and city', { exact: true }).fill('Ogdenville')
    await second.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(second.getByText('Saved. The site is up to date.')).toBeVisible()
    await other.close()

    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(page.getByRole('alert').first()).toContainText('Another organizer')
    const [site] = await party.list('site')
    expect(site.config).toMatchObject({ city: 'Ogdenville' })
  })

  test('refuses to drop a translation another organizer just saved', async ({ page, party, browser }) => {
    const save = page.getByRole('button', { name: 'Save', exact: true }).first()
    await page.goto('/#/backstage/party')
    await page.getByLabel('Address (Français)', { exact: true }).fill('2 rue Principale')
    await save.click()
    await expect(save).toHaveText(/^Save$/)
    await page.getByLabel('Address', { exact: true }).fill('2 Main Street')

    const other = await browser.newContext({ baseURL: party.url, storageState: party.backstage, locale: 'en-US' })
    const second = await other.newPage()
    await second.goto('/#/backstage/party')
    await second.getByLabel('Venue name (Français)', { exact: true }).fill('Le Vieux Moulin')
    await second.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(second.getByText('Saved. The site is up to date.')).toBeVisible()
    await other.close()

    await save.click()
    await expect(page.getByRole('alert').first()).toContainText('Another organizer')
    const [site] = await party.list('site')
    expect(site.config).toMatchObject({ address: '1 Main Street', tr: { fr: { venueName: 'Le Vieux Moulin' } } })
  })

  test('refuses to drop a translated line another organizer just saved in Games', async ({ page, party, browser }) => {
    const save = page.getByRole('button', { name: 'Save', exact: true }).first()
    await page.goto('/#/backstage/games')
    await page.getByLabel(/famous lines One per line/).fill('Ouch')
    await page.getByLabel(/famous lines \(Français\)/).fill('Aïe')
    await save.click()
    await expect(save).toHaveText(/^Save$/)

    const other = await browser.newContext({ baseURL: party.url, storageState: party.backstage, locale: 'en-US' })
    const second = await other.newPage()
    await second.goto('/#/backstage/games')
    await second.getByLabel(/famous lines \(Français\)/).fill('Ouille')
    await second.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(second.getByText('Saved. The site is up to date.')).toBeVisible()
    await other.close()

    await save.click()
    await expect(page.getByRole('alert').first()).toContainText('Another organizer')
    const [site] = await party.list('site')
    expect(site.config).toMatchObject({ quotes: ['Ouch'], tr: { fr: { quotes: ['Ouille'] } } })
  })

  test('keeps the answers under a choice whose text is corrected afterwards', async ({ page, party, browser }) => {
    await page.goto('/#/backstage/party')
    await page.getByRole('button', { name: 'Add a question' }).click()
    await page.getByLabel('Question type').last().selectOption({ label: 'Pick from a list' })
    await page.getByLabel('Question', { exact: true }).last().fill('Shirt size?')
    await page.getByLabel('Choices, one per line', { exact: true }).last().fill('Small\nMedum')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(page.getByText('Saved. The site is up to date.')).toBeVisible()

    const guest = await browser.newContext({ baseURL: party.url, storageState: party.guest, locale: 'en-US' })
    const reply = await guest.newPage()
    await reply.goto('/#/reply')
    await reply.getByLabel(/^First name/).fill('Robin')
    await reply.getByText('Obviously').click()
    await reply.getByText('Medum', { exact: true }).click()
    await reply.getByRole('button', { name: 'Send my reply' }).click()
    await expect(reply.getByRole('heading', { name: 'Got it, Robin!' })).toBeVisible()
    await guest.close()

    await page.reload()
    await page.getByLabel('Choices, one per line', { exact: true }).last().fill('Small\nMedium')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(page.getByText('Saved. The site is up to date.')).toBeVisible()

    await page.goto('/#/backstage/replies')
    await expect(page.locator('li', { hasText: 'Medium' })).toContainText('1')
    await expect(page.getByText('Options removed since')).toBeHidden()
  })
})

test.describe('status regions', () => {
  test.use({ as: 'organizer', permissions: ['clipboard-read', 'clipboard-write'] })

  // A region added with its text already in it is not announced: it has to be in the page, empty, before the action.
  test('announces the copied invitation in a region that was already there', async ({ page }) => {
    await page.goto('/#/backstage/checklist')
    const status = page.locator('.share').getByRole('status')
    await expect(status).toHaveCount(1)
    await expect(status).toHaveText('')
    await page.getByRole('button', { name: 'Copy the message' }).click()
    await expect(status).toHaveText('Message copied.')
  })

  test('announces the copied contacts in a region that was already there', async ({ page }) => {
    await page.goto('/#/backstage/replies')
    const status = page.locator('.actions').getByRole('status')
    await expect(status).toHaveCount(1)
    await expect(status).toHaveText('')
    await page.getByRole('button', { name: 'Copy the “maybe” contacts' }).click()
    await expect(status).toHaveText('Copied')
  })

  test('announces an upload in a region that was already there, and lists each file it refused', async ({ page }) => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/collections/photos/records', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      await held
      await route.fulfill({ status: 400, json: { status: 400, message: 'Failed to create record.', data: { image: { code: 'too_big', message: 'This photo is too big.' } } } })
    })
    await page.goto('/#/backstage/photos')
    const status = page.locator('section', { has: page.getByText('Choose photos') }).getByRole('status')
    await expect(status).toHaveCount(1)
    await expect(status).toHaveText('')

    await page.locator('input[type=file][multiple]').setInputFiles([PHOTO, { ...PHOTO, name: 'second.png' }])
    await expect(status).toHaveText('Uploading 2 photos…')
    release()
    await expect(page.getByRole('alert').getByRole('listitem')).toHaveText(['photo.png: This photo is too big.', 'second.png: This photo is too big.'])
    await expect(status).toHaveText('')
  })
})

test.describe('the photos tab', () => {
  test.use({ as: 'organizer' })

  const photo = (page: Page, caption: string) => page.locator('article').filter({ has: page.getByRole('img', { name: caption, exact: true }) })
  async function remove(page: Page, party: Party, captions: string[]) {
    const { token } = JSON.parse(party.backstage.origins[0].localStorage[0].value) as { token: string }
    for (const p of await party.list('photos')) {
      if (captions.includes(String(p.caption))) await page.request.delete(`/api/collections/photos/records/${String(p.id)}`, { headers: { Authorization: token } })
    }
  }

  test('applies the era suggested from the year', async ({ page, party }) => {
    await party.addPhoto({ caption: 'Suggested', status: 'approved', year: '2005' })
    try {
      await page.goto('/#/backstage/photos')
      const card = photo(page, 'Suggested')
      const suggested = await card.getByRole('combobox', { name: /Era/ }).inputValue()
      expect(suggested).not.toBe('')
      await card.getByRole('button', { name: 'Apply', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0)
      expect((await party.list('photos')).find((p) => p.caption === 'Suggested')).toMatchObject({ era: suggested })
    } finally {
      await remove(page, party, ['Suggested'])
    }
  })

  test('files each upload under the era picked for it, while another is picked and sent', async ({ page, party }) => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    // Every upload waits: one let through would finish before the counter is read at 3.
    await page.route('**/api/collections/photos/records', async (route) => {
      if (route.request().method() !== 'POST') return route.continue()
      await held
      await route.continue()
    })
    await page.goto('/#/backstage/photos')
    const upload = page.locator('section', { has: page.getByText('Choose photos') })
    const status = upload.getByRole('status')
    const names = ['earlyone', 'earlytwo', 'teenone']
    const ours = (p: Record<string, unknown>) => names.find((n) => String(p.image).startsWith(n + '_'))
    try {
      await upload.getByRole('combobox', { name: 'Era' }).selectOption('early')
      await upload.locator('input[type=file]').setInputFiles([{ ...PHOTO, name: 'earlyone.png' }, { ...PHOTO, name: 'earlytwo.png' }])
      await expect(status).toHaveText('Uploading 2 photos…')
      await upload.getByRole('combobox', { name: 'Era' }).selectOption('teen')
      await upload.locator('input[type=file]').setInputFiles([{ ...PHOTO, name: 'teenone.png' }])
      await expect(status).toHaveText('Uploading 3 photos…')
      release()
      await expect(status).toHaveText('')
      await expect.poll(async () => (await party.list('photos')).filter(ours).map((p) => `${ours(p)} ${String(p.era)}`).sort()).toEqual(['earlyone early', 'earlytwo early', 'teenone teen'])
    } finally {
      release()
      const { token } = JSON.parse(party.backstage.origins[0].localStorage[0].value) as { token: string }
      for (const p of await party.list('photos')) {
        if (ours(p)) await page.request.delete(`/api/collections/photos/records/${String(p.id)}`, { headers: { Authorization: token } })
      }
    }
  })

  test('keeps both fields of a photo changed one right after the other', async ({ page, party }) => {
    await party.addPhoto({ caption: 'Racing', status: 'approved', year: '' })
    let inFlight = 0
    let most = 0
    await page.route('**/api/collections/photos/records/*', async (route) => {
      if (route.request().method() !== 'PATCH') return route.continue()
      most = Math.max(most, ++inFlight)
      await new Promise((resolve) => setTimeout(resolve, 300))
      await route.continue()
      inFlight--
    })
    try {
      await page.goto('/#/backstage/photos')
      const card = photo(page, 'Racing')
      await card.getByRole('textbox', { name: 'Year' }).fill('1998')
      await card.getByRole('textbox', { name: 'Caption' }).fill('Raced')
      await card.getByRole('textbox', { name: 'Year' }).focus()
      await expect.poll(async () => (await party.list('photos')).find((p) => p.year === '1998')?.caption).toBe('Raced')
      expect(most).toBe(1)
    } finally {
      await remove(page, party, ['Racing', 'Raced'])
    }
  })

  test('stops a reorder at the first refusal instead of sending the rest', async ({ page, party }) => {
    const captions = ['First', 'Second', 'Third']
    for (const caption of captions) await party.addPhoto({ caption, status: 'approved', era: '' })
    try {
      let sent = 0
      await page.route('**/api/collections/photos/records/*', (route) => {
        if (route.request().method() !== 'PATCH') return route.continue()
        sent++
        return sent === 2 ? route.fulfill({ status: 429, json: { status: 429, message: 'Too many requests.', data: {} } }) : route.continue()
      })
      await page.goto('/#/backstage/photos')
      await photo(page, 'First').getByRole('button', { name: 'Show later in the gallery' }).click()
      await expect(page.getByRole('alert').and(page.locator(':not(.notice)'))).toBeVisible()
      await expect(photo(page, 'First').getByRole('button', { name: 'Show later in the gallery' })).toBeEnabled()
      expect(sent).toBe(2)
    } finally {
      await remove(page, party, captions)
    }
  })
})

test.describe('saving with a missing field', () => {
  test.use({ as: 'organizer' })

  test('ties the message to the question that needs a wording', async ({ page }) => {
    await page.goto('/#/backstage/party')
    await page.getByRole('button', { name: 'Add a question' }).click()
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    const wording = page.getByRole('textbox', { name: 'Question', exact: true }).last()
    await expect(wording).toBeFocused()
    await expect(wording).toHaveAttribute('aria-invalid', 'true')
    await expect(wording).toHaveAccessibleDescription('This question needs a wording.')
    await expect(page.getByRole('alert')).toHaveCount(0)

    await wording.fill('Staying for brunch?')
    await expect(wording).not.toHaveAttribute('aria-invalid')
    await expect(page.getByText('This question needs a wording.')).toHaveCount(0)
  })

  test('ties the message to the era that needs a title', async ({ page }) => {
    await page.goto('/#/backstage/photos')
    await page.getByRole('button', { name: 'Add an era' }).click()
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    const title = page.getByRole('textbox', { name: 'Era title', exact: true }).last()
    await expect(title).toBeFocused()
    await expect(title).toHaveAttribute('aria-invalid', 'true')
    await expect(title).toHaveAccessibleDescription('This era needs a title.')
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('takes down the error of an earlier save, which is no longer what stops this one', async ({ page }) => {
    await page.route('**/api/collections/site/records/**', (route) => (route.request().method() === 'PATCH' ? route.abort() : route.continue()))
    await page.goto('/#/backstage/party')
    await page.getByRole('button', { name: 'Add a question' }).click()
    await page.getByRole('textbox', { name: 'Question', exact: true }).last().fill('Staying for brunch?')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    // The page's own alert, not the toast that fades by itself.
    const pageAlert = page.getByRole('alert').and(page.locator(':not(.notice)'))
    await expect(pageAlert).toHaveCount(1)

    await page.getByRole('textbox', { name: 'Question', exact: true }).last().fill('')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(page.getByRole('textbox', { name: 'Question', exact: true }).last()).toBeFocused()
    await expect(pageAlert).toHaveCount(0)
  })

  test('takes down the error of an earlier save of the eras, which is no longer what stops this one', async ({ page }) => {
    await page.route('**/api/collections/site/records/**', (route) => (route.request().method() === 'PATCH' ? route.abort() : route.continue()))
    await page.goto('/#/backstage/photos')
    await page.getByRole('button', { name: 'Add an era' }).click()
    const title = page.getByRole('textbox', { name: 'Era title', exact: true }).last()
    await title.fill('Teenage years')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    const pageAlert = page.getByRole('alert').and(page.locator(':not(.notice)'))
    await expect(pageAlert).toHaveCount(1)

    await title.fill('')
    await page.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(title).toBeFocused()
    await expect(pageAlert).toHaveCount(0)
  })
})

test('asks a guest to log in', async ({ page }) => {
  await page.goto('/#/backstage/replies')
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
})

test.describe('exporting the replies', () => {
  test.use({ as: 'organizer' })

  test('writes a CSV a French spreadsheet splits into columns, in the organizer’s language', async ({ page, party }) => {
    await party.addReply({ firstName: 'Zoé', lastName: 'Martin', presence: 'yes', lang: 'fr' })
    await page.addInitScript(() => localStorage.setItem('party.uiLang', 'fr'))
    await page.goto('/#/backstage/replies')
    await expect(page.getByText('Zoé Martin')).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exporter en CSV' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe('réponses-mia30.csv')
    const bytes = await readFile(await file.path())
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const [header, row] = bytes.subarray(3).toString('utf8').split('\r\n')
    expect(header.split(';').slice(0, 5)).toEqual(['Prénom', 'Nom', 'Contact', 'Réponse', 'Langue'])
    expect(row.split(';').slice(0, 5)).toEqual(['Zoé', 'Martin', '', 'Oui', 'Français'])
  })
})
