import { type Page, expect, test } from '@playwright/test'
import { addText, away, openBox, setUp } from './microphone'

test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } })

async function start(page: Page) {
  const next = await setUp(page)
  await openBox(page, next)
  return next
}
const spoken = (page: Page) => page.evaluate(() => (window as any).__spoken.at(-1))
const tiles = (page: Page) => page.getByTestId('tile')

/** A JPEG, dark in its left half; `turned` marks it as taken with the phone upright (EXIF orientation 6). */
async function jpeg(page: Page, width: number, height: number, turned = false): Promise<Buffer> {
  const base64 = await page.evaluate(([width, height]) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const c = canvas.getContext('2d')!
    c.fillStyle = '#fff'
    c.fillRect(0, 0, width, height)
    c.fillStyle = '#000'
    c.fillRect(0, 0, width / 2, height)
    return canvas.toDataURL('image/jpeg').split(',')[1]
  }, [width, height])
  const plain = Buffer.from(base64, 'base64')
  if (!turned) return plain
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  return Buffer.concat([plain.subarray(0, 2), exif, plain.subarray(2)])
}
async function pick(page: Page, buffer: Buffer) {
  await page.getByTestId('add').click()
  await page.getByTestId('camera').click()
  await page.getByTestId('photo-file').setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer })
  await page.getByTestId('keep').click()
  await tiles(page).first().click()
}
const size = (page: Page) => page.getByTestId('picture').evaluate(async (img: HTMLImageElement) => {
  await img.decode()
  return [img.naturalWidth, img.naturalHeight]
})

test('an empty vault says what to do', async ({ page }) => {
  await start(page)
  await expect(page.getByText('Your vault is empty. Add your first treasure!')).toBeVisible()
})

test('a text can be added, opened and is read in German', async ({ page }) => {
  await start(page)
  await addText(page, 'Mein Geheimnis')
  await tiles(page).click()
  await expect(page.getByTestId('words')).toHaveText('Mein Geheimnis')
  await page.getByTestId('play').click()
  expect(await spoken(page)).toEqual({ text: 'Mein Geheimnis', lang: 'de-DE' })
  await page.getByTestId('stop').click()
  await expect(page.getByTestId('play')).toBeVisible()
})

test('leaving stops the reading', async ({ page }) => {
  await start(page)
  await addText(page, 'Mein Geheimnis')
  await tiles(page).click()
  const before = await page.evaluate(() => (window as any).__cancelled ?? 0)
  await page.getByTestId('play').click()
  await page.getByTestId('back').click()
  expect(await page.evaluate(() => (window as any).__cancelled)).toBeGreaterThan(before)
})

test('the draft and the open box survive a reload', async ({ page }) => {
  await start(page)
  await page.getByTestId('add').click()
  await page.getByTestId('write').click()
  await page.getByTestId('text').fill('Halb fertig')
  await page.reload()
  await expect(page.getByTestId('text')).toHaveValue('Halb fertig')
  await page.getByTestId('save').click()
  await expect(tiles(page)).toHaveText('Halb fertig')
  await page.reload()
  await expect(tiles(page)).toHaveCount(1)
})

test('one wrong tap on back does not lose his words', async ({ page }) => {
  await start(page)
  await page.getByTestId('add').click()
  await page.getByTestId('write').click()
  await page.getByTestId('text').fill('Halb fertig')
  await page.getByTestId('back').click()
  await page.getByTestId('add').click()
  await page.getByTestId('write').click()
  await expect(page.getByTestId('text')).toHaveValue('Halb fertig')
})

test('the draft survives when the phone ends the whole app', async ({ page, context }) => {
  await start(page)
  await page.getByTestId('add').click()
  await page.getByTestId('write').click()
  await page.getByTestId('text').fill('Halb fertig')
  await page.close()
  const again = await context.newPage()
  await again.goto('/dragon-box/')
  await expect(again.getByTestId('text')).toHaveValue('Halb fertig')
})

test('stop works even if the phone never reports the end', async ({ page }) => {
  await start(page)
  await addText(page, 'Mein Geheimnis')
  await tiles(page).click()
  await page.evaluate(() => { (window as any).speechSynthesis.cancel = () => {} })
  await page.getByTestId('play').click()
  await page.getByTestId('stop').click()
  await expect(page.getByTestId('play')).toBeVisible()
})

test('without a German voice it says so', async ({ page }) => {
  await start(page)
  await addText(page, 'Mein Geheimnis')
  await tiles(page).click()
  await page.evaluate(() => { (window as any).speechSynthesis.getVoices = () => [] })
  await page.getByTestId('play').click()
  await expect(page.getByTestId('message')).toHaveText('This phone has no voice for that.')
})

test('an empty text cannot be saved', async ({ page }) => {
  await start(page)
  await page.getByTestId('add').click()
  await page.getByTestId('write').click()
  await page.getByTestId('text').fill('   ')
  await expect(page.getByTestId('save')).toBeDisabled()
})

test('a camera picture can be kept, and the camera light goes off', async ({ page }) => {
  await page.addInitScript(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    ;(window as any).__tracks = []
    navigator.mediaDevices.getUserMedia = async c => {
      const stream = await real(c)
      ;(window as any).__tracks.push(...stream.getTracks())
      return stream
    }
  })
  await start(page)
  const live = () => page.evaluate(() => (window as any).__tracks.filter((t: any) => t.readyState === 'live').length)
  await page.getByTestId('add').click()
  await page.getByTestId('camera').click()
  await page.getByTestId('shutter').click()
  await page.getByTestId('again').click()
  await page.getByTestId('shutter').click()
  await page.getByTestId('keep').click()
  await expect(tiles(page).locator('img')).toHaveCount(1)
  expect(await live()).toBe(0)
  await page.getByTestId('add').click()
  await page.getByTestId('camera').click()
  await expect(page.getByTestId('shutter')).toBeEnabled()
  expect(await live()).toBe(1)
  await page.getByTestId('back').click()
  expect(await live()).toBe(0)
})

test('a very large photo is scaled down', async ({ page }) => {
  await start(page)
  await pick(page, await jpeg(page, 6000, 4000))
  expect(await size(page)).toEqual([1600, 1067])
})

test('a small photo is not blown up', async ({ page }) => {
  await start(page)
  await pick(page, await jpeg(page, 300, 200))
  expect(await size(page)).toEqual([300, 200])
})

test('a turned phone photo is upright', async ({ page }) => {
  await start(page)
  await pick(page, await jpeg(page, 400, 200, true))
  expect(await size(page)).toEqual([200, 400])
})

test('a file that is no picture is refused kindly', async ({ page }) => {
  await start(page)
  await page.getByTestId('add').click()
  await page.getByTestId('camera').click()
  await page.getByTestId('photo-file').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') })
  await expect(page.getByTestId('message')).toHaveText('That is not a picture. Try another one.')
})

test('camera refused: picking a photo still works', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError') }
  })
  await start(page)
  await pick(page, await jpeg(page, 300, 200))
  expect(await size(page)).toEqual([300, 200])
})

test('removing asks first', async ({ page }) => {
  await start(page)
  await addText(page, 'Weg damit')
  await tiles(page).click()
  await page.getByTestId('bin').click()
  await page.getByTestId('no').click()
  await expect(page.getByTestId('words')).toBeVisible()
  await page.getByTestId('bin').click()
  await page.getByTestId('yes').click()
  await expect(page.getByTestId('add')).toBeVisible()
  await expect(tiles(page)).toHaveCount(0)
})

test('a full phone says so and keeps the old treasures and the draft', async ({ page }) => {
  await start(page)
  await addText(page, 'Alt')
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => { throw new DOMException('full', 'QuotaExceededError') }
  })
  await page.getByTestId('add').click()
  await page.getByTestId('write').click()
  await page.getByTestId('text').fill('Neu')
  await page.getByTestId('save').click()
  await expect(page.getByTestId('message')).toHaveText('The phone is full. Ask a grown-up.')
  await expect(page.getByTestId('text')).toHaveValue('Neu')
  await page.getByTestId('back').click()
  await expect(tiles(page)).toHaveText('Alt')
})

test('back within two minutes stays open, later shows the dragon', async ({ page }) => {
  await start(page)
  await away(page, 100)
  await expect(page.getByTestId('add')).toBeVisible()
  await away(page, 130)
  await expect(page.getByTestId('dragon')).toBeVisible()
  await expect(page.getByTestId('add')).toHaveCount(0)
})

test('closing the vault wakes the dragon, and a reload keeps it shut', async ({ page }) => {
  await start(page)
  await page.getByTestId('close-vault').click()
  await expect(page.getByTestId('dragon')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('dragon')).toBeVisible()
})

test('text that looks like HTML is shown as text', async ({ page }) => {
  await start(page)
  await addText(page, '<img src=x onerror="document.title=1">')
  await expect(tiles(page)).toHaveText('<img src=x onerror="document.title=1">')
  await tiles(page).click()
  await expect(page.getByTestId('words').locator('img')).toHaveCount(0)
})

const breakStorage = (page: Page, name: string) => page.evaluate(name => {
  IDBDatabase.prototype.transaction = () => { throw new DOMException('broken', name) }
}, name)

test('if the storage breaks he can start again', async ({ page }) => {
  await start(page)
  await addText(page, 'Alt')
  await breakStorage(page, 'InvalidStateError')
  await tiles(page).click()
  await expect(page.getByText('Oops! Something went wrong.')).toBeVisible()
  await page.getByTestId('start-again').click()
  await expect(tiles(page)).toHaveText('Alt')
})

test('a full phone is named when throwing away fails', async ({ page }) => {
  await start(page)
  await addText(page, 'Alt')
  await tiles(page).click()
  await page.getByTestId('bin').click()
  await breakStorage(page, 'QuotaExceededError')
  await page.getByTestId('yes').click()
  await expect(page.getByText('The phone is full. Ask a grown-up.')).toBeVisible()
})
