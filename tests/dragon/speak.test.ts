import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { speak, stopSpeaking } from '../../src/dragon/speak'

class Utterance {
  lang = ''
  voice: unknown = null
  onend?: () => void
  onerror?: () => void
  constructor(readonly text: string) {}
}
const german = { lang: 'de-DE', localService: true }
const online = { lang: 'en-US', localService: false }
const offline = { lang: 'en-GB', localService: true }
let spoken: Utterance[]
let voices: object[]
const synth = {
  getVoices: () => voices,
  speak: (u: Utterance) => void spoken.push(u),
  cancel: vi.fn(() => spoken.at(-1)?.onerror?.()),
}
beforeEach(() => {
  vi.useFakeTimers()
  spoken = []
  voices = [german, online, offline]
  vi.stubGlobal('speechSynthesis', synth)
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
async function settled(promise: Promise<unknown>): Promise<boolean> {
  let done = false
  void promise.then(() => { done = true })
  await vi.advanceTimersByTimeAsync(0)
  return done
}

test('prefers a voice of that language that works offline', () => {
  void speak('Halt!', 'en-GB')
  expect(spoken[0]).toMatchObject({ text: 'Halt!', lang: 'en-GB', voice: offline })
  void speak('Hallo', 'de-DE')
  expect(spoken[1].voice).toBe(german)
})

test('waits until it has finished speaking', async () => {
  const promise = speak('Halt!', 'en-GB')
  expect(await settled(promise)).toBe(false)
  spoken[0].onend!()
  expect(await settled(promise)).toBe(true)
})

test('a voice that never finishes is given up after the limit', async () => {
  const promise = speak('Halt!', 'en-GB', 4000)
  await vi.advanceTimersByTimeAsync(3900)
  expect(await settled(promise)).toBe(false)
  await vi.advanceTimersByTimeAsync(200)
  expect(await settled(promise)).toBe(true)
})

test('stopping ends it', async () => {
  const promise = speak('Ein langer Text', 'de-DE')
  stopSpeaking()
  expect(await settled(promise)).toBe(true)
})

test('giving up also silences it, so that the microphone does not hear it', async () => {
  void speak('Halt!', 'en-GB', 4000)
  synth.cancel.mockClear()
  await vi.advanceTimersByTimeAsync(4100)
  expect(synth.cancel).toHaveBeenCalled()
})

test('says whether it could speak', async () => {
  const promise = speak('Halt!', 'en-GB')
  spoken[0].onend!()
  expect(await promise).toBe(true)
})

test.each([['no voices', []], ['only a voice that needs the internet', [online]]])('%s: stays silent and holds nothing up', async (_, list) => {
  voices = list
  expect(await speak('Halt!', 'en-GB')).toBe(false)
  expect(spoken).toHaveLength(0)
})

test('a phone that cannot speak at all', async () => {
  vi.stubGlobal('speechSynthesis', undefined)
  expect(await speak('Halt!', 'en-GB')).toBe(false)
})
