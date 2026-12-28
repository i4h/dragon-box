import { expect, test } from '@playwright/test'
import { APP, addText, enterPin, him, holdShield, openBox, setUp } from './microphone'

const ready = (page: any) => page.evaluate(async () => { await navigator.serviceWorker.ready })

test('opens offline after one visit, with treasures, and so does the voice test', async ({ page, context }) => {
  const next = await setUp(page)
  await openBox(page, next)
  await addText(page, 'Mein Geheimnis')
  await page.getByTestId('close-vault').click()
  await ready(page)
  await context.setOffline(true)
  await page.goto(APP)
  await openBox(page, next)
  await expect(page.getByTestId('tile')).toHaveText('Mein Geheimnis')
  await page.goto(`${APP}trial/`)
  await expect(page.getByTestId('setup')).toBeVisible()
})

test('can be put on the home screen', async ({ page, request }) => {
  await page.goto(APP)
  const manifest = await (await request.get(`${APP}manifest.webmanifest`)).json()
  expect(manifest).toMatchObject({ name: 'Dragon Box', display: 'standalone', orientation: 'portrait' })
  for (const { src } of manifest.icons) expect((await request.get(`${APP}${src}`)).status()).toBe(200)
  const touch = await page.locator('link[rel=apple-touch-icon]').getAttribute('href')
  expect((await request.get(touch!)).status()).toBe(200)
})

test('a full run sends nothing', async ({ page }) => {
  const suspicious: string[] = []
  page.on('request', r => {
    const local = /^(http:\/\/localhost:4179\/|blob:|data:)/.test(r.url())
    if (!local || r.method() !== 'GET') suspicious.push(`${r.method()} ${r.url()}`)
  })
  const next = await setUp(page)
  await openBox(page, next)
  await addText(page, 'Mein Geheimnis')
  await page.getByTestId('tile').click()
  await page.getByTestId('play').click()
  await page.getByTestId('back').click()
  await page.getByTestId('close-vault').click()
  await holdShield(page)
  await enterPin(page, '1234')
  next.push(him())
  await page.getByTestId('try-voice').click()
  const download = page.waitForEvent('download')
  await page.getByTestId('backup').click()
  await download
  expect(suspicious).toEqual([])
})
