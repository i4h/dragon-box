import { expect, test } from '@playwright/test'
import { LINES } from '../../src/dragon/lines'
import {
  APP, enterPin, fakeMicrophone, fakeVoice, grownup, him, himWrong, holdShield, openBox, setUp, whisper,
} from './microphone'

const log = (page: any) => page.evaluate(() => (window as any).__log as string[])

test('first start leads through setup to the dragon, and it stays set up', async ({ page }) => {
  await setUp(page)
  await expect(page.getByTestId('say')).toHaveText(new RegExp(LINES.guard.map(l => l.replace('?', '\\?')).join('|')))
  await page.reload()
  await expect(page.getByTestId('dragon')).toBeVisible()
})

test('two different PINs are asked for again', async ({ page }) => {
  await page.goto(APP)
  await page.getByTestId('continue-here').click()
  await enterPin(page, '1234')
  await enterPin(page, '1235')
  await expect(page.getByTestId('message')).toHaveText('That was different. Choose a PIN again.')
  await enterPin(page, '1234')
  await enterPin(page, '1234')
  await expect(page.getByTestId('teach')).toBeVisible()
})

test('his voice opens the box', async ({ page }) => {
  const next = await setUp(page)
  await openBox(page, next)
})

for (const [who, sound] of [["a grown-up's voice", grownup], ['the wrong words', himWrong]] as const) {
  test(`${who}: fire, and the box stays shut`, async ({ page }) => {
    const next = await setUp(page)
    next.push(sound())
    await page.getByTestId('dragon').click()
    await expect(page.locator('[data-mood=no-match]')).toBeVisible()
    await expect(page.getByTestId('add')).toHaveCount(0)
    await openBox(page, next)
  })
}

test('a whisper gets "louder", not fire', async ({ page }) => {
  const next = await setUp(page)
  next.push(whisper())
  await page.getByTestId('dragon').click()
  await expect(page.locator('[data-mood=too-quiet]')).toBeVisible()
  await expect(page.locator('[data-mood=no-match]')).toHaveCount(0)
})

test('three misses suggest a grown-up and the dragon still listens', async ({ page }) => {
  const next = await setUp(page)
  for (let n = 0; n < 3; n++) {
    await expect(page.getByTestId('dragon')).toBeEnabled()
    next.push(grownup(n))
    await page.getByTestId('dragon').click()
    await expect(page.locator('[data-mood=no-match]')).toBeVisible()
  }
  await expect(page.getByTestId('say')).toHaveText('Ask a grown-up to help you.')
  await openBox(page, next)
})

test('ten quick taps make one recording', async ({ page }) => {
  const next = await setUp(page)
  await page.evaluate(() => { (window as any).__log.length = 0 })
  next.push(him())
  await page.getByTestId('dragon').evaluate((dragon: HTMLElement) => { for (let i = 0; i < 10; i++) dragon.click() })
  await expect(page.getByTestId('add')).toBeVisible()
  expect((await log(page)).filter((e: string) => e === 'microphone')).toHaveLength(1)
})

test('the dragon asks only once the microphone listens, and is silent until he has answered', async ({ page }) => {
  const next = await setUp(page)
  await page.evaluate(() => {
    const w = window as any
    w.__log.length = 0
    const real = w.__record
    w.__record = async (listener: any) => {
      await new Promise(r => setTimeout(r, 1200))
      return real(listener)
    }
  })
  next.push(him())
  await page.getByTestId('dragon').click()
  await expect(page.getByTestId('say')).toHaveText('Get ready…')
  await page.waitForTimeout(600)
  await expect(page.getByTestId('say')).toHaveText('Get ready…')
  await expect(page.getByTestId('add')).toBeVisible()
  expect((await log(page)).slice(0, 2)).toEqual(['microphone', 'voice starts'])
})

test('the grown-up can see and hear the last tries at the vault', async ({ page }) => {
  const next = await setUp(page)
  next.push(whisper())
  await page.getByTestId('dragon').click()
  await expect(page.locator('[data-mood=too-quiet]')).toBeVisible()
  await expect(page.getByTestId('dragon')).toBeEnabled()
  next.push(grownup())
  await page.getByTestId('dragon').click()
  await expect(page.locator('[data-mood=no-match]')).toBeVisible()
  await holdShield(page)
  await enterPin(page, '1234')
  await expect(page.getByTestId('last-try')).toHaveCount(2)
  await expect(page.getByTestId('last-try').first()).toHaveText(/Stayed shut\. Words \d+, voice \d+/)
  await expect(page.getByTestId('last-try').last()).toHaveText(/Too quiet/)
  await page.getByTestId('hear-try').first().click()
  await expect(page.getByTestId('open-vault')).toBeVisible()
})

test('the recordings from the voice test can be reused', async ({ page }) => {
  const next = await fakeMicrophone(page)
  await fakeVoice(page)
  await page.goto('/dragon-box/trial/')
  for (let n = 0; n < 4; n++) {
    next.push(him(n))
    await page.getByTestId('setup').click()
    await expect(page.getByTestId('setup-count')).toHaveText(`${n + 1} / 4`)
    await expect(page.getByTestId('undo')).toBeEnabled()
  }
  await page.goto(APP)
  await page.getByTestId('continue-here').click()
  await enterPin(page, '1234')
  await enterPin(page, '1234')
  await page.getByTestId('reuse').click()
  await page.getByTestId('finish-setup').click()
  await openBox(page, next)
})

test('microphone refused: says so, and the PIN still works', async ({ page }) => {
  const next = await setUp(page)
  next.push({ kind: 'denied' })
  await page.getByTestId('dragon').click()
  await expect(page.getByTestId('say')).toHaveText('The microphone is off. Ask a grown-up.')
  await holdShield(page)
  await enterPin(page, '1234')
  await expect(page.getByTestId('open-vault')).toBeVisible()
})

test('a short tap on the shield does nothing', async ({ page }) => {
  await setUp(page)
  await page.getByTestId('shield').click()
  await page.waitForTimeout(1200)
  await expect(page.getByTestId('digit-1')).toHaveCount(0)
})

test('a phone without a voice still shows the lines', async ({ page }) => {
  const next = await setUp(page)
  await page.evaluate(() => { (window as any).speechSynthesis.getVoices = () => []; (window as any).speechSynthesis.speak = () => {} })
  await openBox(page, next)
})

test('leaving while the microphone starts ends the try', async ({ page }) => {
  const next = await setUp(page)
  await page.evaluate(() => { (window as any).__slow = 1500 })
  next.push(him())
  await page.getByTestId('dragon').click()
  await holdShield(page)
  await page.waitForTimeout(1500)
  await expect(page.getByTestId('digit-1')).toBeVisible()
  await expect(page.getByTestId('add')).toHaveCount(0)
})

test('a full phone does not stop the app from starting', async ({ page }) => {
  await setUp(page)
  await page.addInitScript(() => {
    const real = IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction = function (stores, mode, ...rest) {
      if (mode === 'readwrite') throw new DOMException('full', 'QuotaExceededError')
      return real.call(this, stores, mode, ...rest)
    }
  })
  await page.reload()
  await expect(page.getByTestId('dragon')).toBeVisible()
})

test('going away while the dragon says welcome does not leave the box open', async ({ page }) => {
  const next = await setUp(page)
  await page.evaluate(() => { (window as any).speechSynthesis.speak = (u: any) => setTimeout(() => u.onend(), 1000) })
  next.push(him())
  await page.getByTestId('dragon').click()
  await page.locator('[data-mood=match]').waitFor()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByTestId('add')).toBeVisible()
  await page.evaluate(() => {
    const real = Date.now.bind(Date)
    Date.now = () => real() + 3 * 3_600_000
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByTestId('dragon')).toBeVisible()
})
