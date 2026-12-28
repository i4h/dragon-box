import { type Page, expect } from '@playwright/test'
import { type Syllable, say } from '../synth'

export const words: Syllable[] = ['a', 'i', 'u', 'o']
export const wrong: Syllable[] = ['o', 'o', 'a', 'i']
export type Fake = { kind: 'ok'; samples: number[] } | { kind: 'silent' | 'denied' | 'interrupted' }

export const heard = (samples: Float32Array): Fake =>
  ({ kind: 'ok', samples: Array.from(samples, v => Math.round(v * 1e4) / 1e4) })
export const him = (n = 0) => heard(say(words, { pitch: 300 + (n % 4) * 4, tempo: 1 + (n % 3) * 0.05 }))
export const himWrong = () => heard(say(wrong, { pitch: 304 }))
export const grownup = (n = 0) => heard(say(words, { pitch: 115 + (n % 4) * 5 }))
export const grownupWrong = () => heard(say(wrong, { pitch: 120 }))
export const whisper = () => heard(say(words, { pitch: 300, whisper: true }))

/** Replaces the microphone: each recording takes the next sound from the returned list. */
export async function fakeMicrophone(page: Page): Promise<Fake[]> {
  const next: Fake[] = []
  await page.exposeFunction('__next', () => next.shift())
  await page.addInitScript(() => {
    const w = window as any
    w.__log = []
    w.__record = async (listener: any) => {
      w.__log.push('microphone')
      listener.onReady()
      const fake = await w.__next()
      await new Promise(r => setTimeout(r, w.__slow || 30))
      return fake.kind === 'ok' ? { kind: 'ok', samples: Float32Array.from(fake.samples) } : fake
    }
  })
  return next
}

/** Replaces the phone's voice: notes what is said and finishes after `ms`. */
export async function fakeVoice(page: Page, ms = 30): Promise<void> {
  await page.addInitScript(ms => {
    const w = window as any
    w.__spoken = []
    let current: any
    w.SpeechSynthesisUtterance = class { lang = ''; voice = null; text: string; constructor(text: string) { this.text = text } }
    const synth = {
      getVoices: () => [{ lang: 'en-GB', localService: true }, { lang: 'de-DE', localService: true }],
      speak(u: any) {
        current = u
        w.__spoken.push({ text: u.text, lang: u.lang })
        w.__log?.push('voice starts')
        const length = u.lang === 'de-DE' ? 60_000 : ms
        setTimeout(() => { if (current === u) { w.__log?.push('voice ends'); u.onend?.() } }, length)
      },
      cancel() {
        const u = current
        current = undefined
        w.__cancelled = (w.__cancelled ?? 0) + 1
        u?.onerror?.()
      },
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth })
  }, ms)
}

export const APP = '/dragon-box/'
export async function enterPin(page: Page, digits: string) {
  for (const digit of digits) await page.getByTestId(`digit-${digit}`).click()
}

/** From a new phone to the dragon, with PIN 1234. */
export async function setUp(page: Page): Promise<Fake[]> {
  const next = await fakeMicrophone(page)
  await fakeVoice(page)
  await page.goto(APP)
  await page.getByTestId('continue-here').click()
  await enterPin(page, '1234')
  await enterPin(page, '1234')
  for (let n = 0; n < 4; n++) {
    next.push(him(n))
    await page.getByTestId('teach').click()
    if (n < 3) await expect(page.getByTestId('teach-count')).toHaveText(`${n + 1} / 4`)
  }
  await page.getByTestId('finish-setup').click()
  await expect(page.getByTestId('dragon')).toBeVisible()
  return next
}

export async function openBox(page: Page, next: Fake[]) {
  next.push(him())
  await page.getByTestId('dragon').click()
  await expect(page.getByTestId('add')).toBeVisible()
}

export async function holdShield(page: Page) {
  await page.getByTestId('shield').hover()
  await page.mouse.down()
  await expect(page.getByTestId('digit-1')).toBeVisible()
  await page.mouse.up()
}

/** Switches to another app for some seconds and comes back. */
export async function away(page: Page, seconds: number) {
  await page.evaluate(seconds => {
    const hidden = (value: boolean) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    hidden(true)
    const real = Date.now.bind(Date)
    Date.now = () => real() + seconds * 1000
    hidden(false)
  }, seconds)
}

export async function addText(page: Page, text: string) {
  await page.getByTestId('add').click()
  await page.getByTestId('write').click()
  await page.getByTestId('text').fill(text)
  await page.getByTestId('save').click()
  await expect(page.getByTestId('add')).toBeVisible()
}
