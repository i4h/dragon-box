import { writeFileSync } from 'node:fs'
import { type Page, chromium, expect, test } from '@playwright/test'
import { type Syllable, say } from '../synth'

const URL = '/dragon-box/trial/'
const words: Syllable[] = ['a', 'i', 'u', 'o']
const wrong: Syllable[] = ['o', 'o', 'a', 'i']
type Fake = { kind: 'ok'; samples: number[] } | { kind: 'silent' | 'denied' | 'interrupted' }

const heard = (samples: Float32Array): Fake => ({ kind: 'ok', samples: Array.from(samples, v => Math.round(v * 1e4) / 1e4) })
const him = (n = 0) => heard(say(words, { pitch: 300 + (n % 4) * 4, tempo: 1 + (n % 3) * 0.05 }))
const himWrong = () => heard(say(wrong, { pitch: 304 }))
const grownup = (n = 0) => heard(say(words, { pitch: 115 + (n % 4) * 5 }))
const grownupWrong = () => heard(say(wrong, { pitch: 120 }))

/** Replaces the microphone; `next` holds what the following recordings return. */
async function open(page: Page) {
  const next: Fake[] = []
  await page.exposeFunction('__next', () => next.shift())
  await page.addInitScript(() => {
    const w = window as any
    w.__record = async () => {
      const fake = await w.__next()
      return fake.kind === 'ok' ? { kind: 'ok', samples: Float32Array.from(fake.samples) } : fake
    }
  })
  await page.goto(URL)
  const press = async (button: string, sound: Fake) => {
    next.push(sound)
    await page.getByTestId(button).click()
    await expect(page.getByTestId('status')).not.toHaveText(/Get ready|Speak now|One moment/)
  }
  const setup = async () => {
    for (let n = 0; n < 4; n++) await press('setup', him(n))
    await expect(page.getByTestId('setup-count')).toHaveText('4 / 4')
  }
  return { press, setup }
}

const count = (page: Page, group: string) => page.getByTestId(`${group}-count`)

test('full run passes, and sends nothing', async ({ page }) => {
  const elsewhere: string[] = []
  page.on('request', r => { if (!/^(http:\/\/localhost:4179|blob:|data:)/.test(r.url())) elsewhere.push(r.url()) })
  page.on('request', r => { if (r.method() !== 'GET') elsewhere.push(`${r.method()} ${r.url()}`) })
  const { press, setup } = await open(page)
  await setup()
  for (let n = 0; n < 6; n++) await press('practice-him-right', him(n))
  for (let n = 0; n < 5; n++) await press('practice-him-wrong', himWrong())
  for (let n = 0; n < 10; n++) await press('practice-grownup-right', grownup(n))
  for (let n = 0; n < 5; n++) await press('practice-grownup-wrong', grownupWrong())
  await page.getByTestId('set-threshold').click()
  await expect(page.getByTestId('verdict')).toHaveText('More tries needed')
  for (let n = 0; n < 20; n++) await press('check-him-right', him(n))
  for (let n = 0; n < 5; n++) await press('check-him-wrong', himWrong())
  for (let n = 0; n < 10; n++) await press('check-grownup-right', grownup(n))
  for (let n = 0; n < 5; n++) await press('check-grownup-wrong', grownupWrong())
  await expect(page.getByTestId('verdict')).toHaveText('Pass')
  expect(elsewhere).toEqual([])
})

test('reload keeps the counts', async ({ page }) => {
  const { press, setup } = await open(page)
  await setup()
  await press('practice-him-right', him())
  await page.reload()
  await expect(page.getByTestId('setup-count')).toHaveText('4 / 4')
  await expect(count(page, 'practice-him-right')).toHaveText('1 / 6')
})

test('setup asks again for the odd one out', async ({ page }) => {
  const { press } = await open(page)
  await press('setup', him(0))
  await press('setup', him(1))
  await press('setup', himWrong())
  await press('setup', him(2))
  await expect(page.getByTestId('status')).toHaveText("Let's do this one again")
  await expect(page.getByTestId('setup-count')).toHaveText('3 / 4')
})

test('undo removes the last recording', async ({ page }) => {
  const { press, setup } = await open(page)
  await setup()
  await press('practice-him-right', him())
  await page.getByTestId('undo').click()
  await expect(count(page, 'practice-him-right')).toHaveText('0 / 6')
  await expect(page.getByTestId('setup-count')).toHaveText('4 / 4')
})

test('tries it could not hear are counted and shown', async ({ page }) => {
  const { press, setup } = await open(page)
  await setup()
  await press('practice-him-right', { kind: 'silent' })
  await press('practice-him-right', heard(say(words, { pitch: 300, whisper: true })))
  await press('practice-him-right', { kind: 'denied' })
  await expect(page.getByTestId('practice-him-right-missed')).toHaveText('not heard: 2')
  await page.reload()
  await expect(page.getByTestId('practice-him-right-missed')).toHaveText('not heard: 2')
})

const failures: [string, Fake, string][] = [
  ['denied', { kind: 'denied' }, 'The microphone is off. Please allow it and try again.'],
  ['interrupted', { kind: 'interrupted' }, 'Oops, that stopped. Try again!'],
  ['silent', { kind: 'silent' }, 'Louder, please!'],
  ['whisper', heard(say(words, { pitch: 300, whisper: true })), 'Louder, please!'],
]
for (const [name, sound, message] of failures) {
  test(`${name}: says so and counts nothing`, async ({ page }) => {
    const { press, setup } = await open(page)
    await setup()
    await press('practice-him-right', sound)
    await expect(page.getByTestId('status')).toHaveText(message)
    await expect(count(page, 'practice-him-right')).toHaveText('0 / 6')
    await press('practice-him-right', him())
    await expect(count(page, 'practice-him-right')).toHaveText('1 / 6')
  })
}

test.describe('real microphone code', () => {
  /** Chrome plays this file, on repeat, as the microphone. */
  async function withSound(path: string, samples: Float32Array, run: (page: Page) => Promise<void>) {
    const data = Buffer.alloc(44 + samples.length * 2)
    data.write('RIFF', 0); data.writeUInt32LE(36 + samples.length * 2, 4); data.write('WAVEfmt ', 8)
    data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22)
    data.writeUInt32LE(16000, 24); data.writeUInt32LE(32000, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34)
    data.write('data', 36); data.writeUInt32LE(samples.length * 2, 40)
    samples.forEach((v, i) => data.writeInt16LE(Math.round(v * 32000), 44 + i * 2))
    writeFileSync(path, data)
    const browser = await chromium.launch({
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${path}`],
    })
    try {
      await run(await browser.newPage())
    } finally {
      await browser.close()
    }
  }
  const phrase = say(words, { pitch: 300 })
  const phraseThenQuiet = new Float32Array(16000 * 4).map((_, i) => phrase[i] ?? 0.0005 * Math.sin(i))

  test('records a phrase and stops by itself', async ({}, info) => {
    await withSound(info.outputPath('mic.wav'), phraseThenQuiet, async page => {
      await page.goto(`http://localhost:4179${URL}`)
      await page.getByTestId('setup').click()
      await expect(page.getByTestId('setup-count')).toHaveText('1 / 4', { timeout: 10_000 })
    })
  })

  test('drops the recording when the page is hidden', async ({}, info) => {
    await withSound(info.outputPath('mic.wav'), phraseThenQuiet, async page => {
      await page.goto(`http://localhost:4179${URL}`)
      await page.getByTestId('setup').click()
      await expect(page.getByTestId('status')).toHaveText('Speak now!')
      await page.waitForTimeout(300)
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await expect(page.getByTestId('status')).toHaveText('Oops, that stopped. Try again!')
      await expect(page.getByTestId('setup-count')).toHaveText('0 / 4')
    })
  })

  const start = async (page: Page) => {
    await page.goto(`http://localhost:4179${URL}`)
    await page.getByTestId('setup').click()
  }
  const status = (page: Page) => page.getByTestId('status')

  test('says "Speak now!" only once it is listening', async ({}, info) => {
    await withSound(info.outputPath('mic.wav'), phraseThenQuiet, async page => {
      await page.addInitScript(() => {
        const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
        navigator.mediaDevices.getUserMedia = async c => { await new Promise(r => setTimeout(r, 1500)); return real(c) }
      })
      await start(page)
      await expect(status(page)).toHaveText('Get ready…')
      await page.waitForTimeout(800)
      await expect(status(page)).toHaveText('Get ready…')
      await expect(status(page)).toHaveText('Speak now!')
    })
  })

  test('drops the recording when a call mutes the microphone', async ({}, info) => {
    await withSound(info.outputPath('mic.wav'), phraseThenQuiet, async page => {
      await page.addInitScript(() => {
        const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
        navigator.mediaDevices.getUserMedia = async c => ((window as any).__stream = await real(c))
      })
      await start(page)
      await expect(status(page)).toHaveText('Speak now!')
      await page.evaluate(() => (window as any).__stream.getAudioTracks()[0].dispatchEvent(new Event('mute')))
      await expect(status(page)).toHaveText('Oops, that stopped. Try again!', { timeout: 1000 })
    })
  })

  test('gives up when the sound system never starts', async ({}, info) => {
    await withSound(info.outputPath('mic.wav'), phraseThenQuiet, async page => {
      await page.addInitScript(() => { AudioContext.prototype.resume = () => new Promise(() => {}) })
      await start(page)
      await expect(status(page)).toHaveText('Oops, that stopped. Try again!', { timeout: 8000 })
      await expect(page.getByTestId('setup')).toBeEnabled()
    })
  })
})
