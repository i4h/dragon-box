import { readFileSync } from 'node:fs'
import { type Page, expect, test } from '@playwright/test'
import { addText, enterPin, grownup, heard, him, holdShield, openBox, setUp, words } from './microphone'
import { say } from '../synth'

async function enter(page: Page) {
  await holdShield(page)
  await enterPin(page, '1234')
  await expect(page.getByTestId('open-vault')).toBeVisible()
}
/** Adds a text, then goes to the grown-up area. */
async function withTreasure(page: Page) {
  const next = await setUp(page)
  await openBox(page, next)
  await addText(page, 'Mein Geheimnis')
  await page.getByTestId('close-vault').click()
  await enter(page)
  return next
}
const setClock = (page: Page, days: number) => page.addInitScript(days => {
  const real = Date
  const shift = days * 86_400_000
  ;(window as any).Date = class extends real {
    constructor(...args: any[]) { if (args.length) super(...(args as [])); else super(real.now() + shift) }
    static now() { return real.now() + shift }
  }
}, days)

test('a wrong PIN stays out, without a lockout, and the right one opens the vault', async ({ page }) => {
  await setUp(page)
  await holdShield(page)
  for (let n = 0; n < 5; n++) {
    await enterPin(page, '9999')
    await expect(page.getByTestId('message')).toHaveText('Wrong PIN. Try again.')
  }
  await enterPin(page, '1234')
  await page.getByTestId('open-vault').click()
  await expect(page.getByTestId('add')).toBeVisible()
})

test('a stricter dragon refuses what it accepted before', async ({ page }) => {
  const next = await setUp(page)
  const fair = () => heard(say(words, { pitch: 331 }))
  await enter(page)
  await expect(page.getByTestId('strictness')).toHaveValue('45')
  next.push(fair())
  await page.getByTestId('try-voice').click()
  await expect(page.getByTestId('try-result')).toHaveText(/^Score \d+: the vault opens$/)
  await expect(page.getByTestId('try-parts')).toHaveText(/^Words \d+, voice \d+\. The lower one counts\.$/)
  await page.getByTestId('strictness').fill('70')
  next.push(fair())
  await page.getByTestId('try-voice').click()
  await expect(page.getByTestId('try-result')).toHaveText(/^Score \d+: the vault stays shut$/)
  await page.getByTestId('back').click()
  next.push(fair())
  await page.getByTestId('dragon').click()
  await expect(page.locator('[data-mood=no-match]')).toBeVisible()
})

test('a new voice replaces the old one only when complete, and treasures stay', async ({ page }) => {
  const next = await withTreasure(page)
  await page.getByTestId('new-voice').click()
  next.push(grownup(0))
  await page.getByTestId('teach').click()
  await expect(page.getByTestId('teach-count')).toHaveText('1 / 4')
  await page.getByTestId('back').click()
  await page.getByTestId('back').click()
  await openBox(page, next)
  await page.getByTestId('close-vault').click()
  await enter(page)
  await page.getByTestId('new-voice').click()
  for (let n = 0; n < 4; n++) {
    next.push(grownup(n))
    await page.getByTestId('teach').click()
    if (n < 3) await expect(page.getByTestId('teach-count')).toHaveText(`${n + 1} / 4`)
  }
  await expect(page.getByTestId('open-vault')).toBeVisible()
  await page.getByTestId('back').click()
  next.push(him())
  await page.getByTestId('dragon').click()
  await expect(page.locator('[data-mood=no-match]')).toBeVisible()
  await expect(page.getByTestId('dragon')).toBeEnabled()
  next.push(grownup(1))
  await page.getByTestId('dragon').click()
  await expect(page.getByTestId('tile')).toHaveCount(1)
})

test('backup, new phone, restore: everything is back', async ({ page, browser }) => {
  await withTreasure(page)
  const download = page.waitForEvent('download')
  await page.getByTestId('backup').click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^dragon-box-\d{4}-\d\d-\d\d\.dragonbox$/)
  await expect(page.getByTestId('backup-date')).toContainText('Last backup: today')
  const buffer = readFileSync(await file.path())

  const phone = await (await browser.newContext()).newPage()
  await setUp(phone)
  await enter(phone)
  await phone.getByTestId('restore-file').setInputFiles({ name: 'x.dragonbox', mimeType: 'application/octet-stream', buffer: buffer.subarray(0, 60) })
  await expect(phone.getByTestId('restore-result')).toHaveText('This is not a dragon box file.')
  await phone.getByTestId('restore-file').setInputFiles({ name: 'x.dragonbox', mimeType: 'application/octet-stream', buffer })
  await expect(phone.getByTestId('restore-result')).toHaveText('Treasures added: 1')
  await phone.getByTestId('open-vault').click()
  await expect(phone.getByTestId('tile')).toHaveText('Mein Geheimnis')
})

test('sharing the backup: only a finished share counts', async ({ page }) => {
  await withTreasure(page)
  await page.evaluate(() => {
    const n = navigator as any
    n.canShare = () => true
    n.share = async () => { throw new DOMException('cancelled', 'AbortError') }
  })
  await page.getByTestId('backup').click()
  await expect(page.getByTestId('backup-result')).toHaveText('No backup was saved.')
  await expect(page.getByTestId('backup-date')).toHaveText('No backup yet')
  await page.evaluate(() => { (navigator as any).share = async () => {} })
  await page.getByTestId('backup').click()
  await expect(page.getByTestId('backup-date')).toContainText('Last backup: today')
})

test('a phone that will not share such files downloads the backup instead', async ({ page }) => {
  await withTreasure(page)
  await page.evaluate(() => {
    const n = navigator as any
    n.canShare = () => true
    n.share = async () => { throw new DOMException('Permission denied', 'NotAllowedError') }
  })
  const download = page.waitForEvent('download')
  await page.getByTestId('backup').click()
  await download
  await expect(page.getByTestId('backup-date')).toContainText('Last backup: today')
})

test('leaving during the last recording keeps the old voice', async ({ page }) => {
  const next = await withTreasure(page)
  await page.getByTestId('new-voice').click()
  for (let n = 0; n < 3; n++) {
    next.push(grownup(n))
    await page.getByTestId('teach').click()
    await expect(page.getByTestId('teach-count')).toHaveText(`${n + 1} / 4`)
  }
  await page.evaluate(() => { (window as any).__slow = 1500 })
  next.push(grownup(3))
  await page.getByTestId('teach').click()
  await page.getByTestId('back').click()
  await expect(page.getByTestId('open-vault')).toBeVisible()
  await page.waitForTimeout(2500)
  await page.evaluate(() => { (window as any).__slow = 0 })
  await page.getByTestId('back').click()
  await openBox(page, next)
})

test('the bin can be emptied', async ({ page }) => {
  await withTreasure(page)
  await page.getByTestId('open-vault').click()
  await page.getByTestId('tile').click()
  await page.getByTestId('bin').click()
  await page.getByTestId('yes').click()
  await page.getByTestId('close-vault').click()
  await enter(page)
  page.on('dialog', d => d.accept())
  await page.getByTestId('empty-bin').click()
  await expect(page.getByTestId('binned')).toHaveCount(0)
})

for (const [days, shown] of [[29, false], [31, true]] as const) {
  test(`${days} days after a backup the reminder is ${shown ? 'shown' : 'not shown'}`, async ({ page }) => {
    await withTreasure(page)
    await expect(page.getByTestId('reminder')).toBeVisible()
    const download = page.waitForEvent('download')
    await page.getByTestId('backup').click()
    await download
    await expect(page.getByTestId('reminder')).toHaveCount(0)
    await setClock(page, days)
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await enter(page)
    await expect(page.getByTestId('backup-date')).toContainText('Last backup')
    await expect(page.getByTestId('reminder')).toHaveCount(shown ? 1 : 0)
  })
}

test('a removed treasure can be restored', async ({ page }) => {
  await withTreasure(page)
  await page.getByTestId('open-vault').click()
  await page.getByTestId('tile').click()
  await page.getByTestId('bin').click()
  await page.getByTestId('yes').click()
  await page.getByTestId('close-vault').click()
  await enter(page)
  await expect(page.getByTestId('binned')).toContainText('30 days left')
  await page.getByTestId('restore-treasure').click()
  await expect(page.getByTestId('binned')).toHaveCount(0)
  await page.getByTestId('open-vault').click()
  await expect(page.getByTestId('tile')).toHaveText('Mein Geheimnis')
})

test('English reads treasures in English', async ({ page }) => {
  await withTreasure(page)
  await page.getByTestId('language').selectOption('en-GB')
  await page.getByTestId('open-vault').click()
  await page.getByTestId('tile').click()
  await page.getByTestId('play').click()
  expect(await page.evaluate(() => (window as any).__spoken.at(-1).lang)).toBe('en-GB')
})

test('the PIN can be changed', async ({ page }) => {
  await setUp(page)
  await enter(page)
  await page.getByTestId('change-pin').click()
  await enterPin(page, '5678')
  await enterPin(page, '5678')
  await page.getByTestId('back').click()
  await holdShield(page)
  await enterPin(page, '1234')
  await expect(page.getByTestId('message')).toHaveText('Wrong PIN. Try again.')
  await enterPin(page, '5678')
  await expect(page.getByTestId('open-vault')).toBeVisible()
})
