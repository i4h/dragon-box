import { expect, test } from 'vitest'
import { Endpoint } from '../src/voice/endpoint'
import { mix, noise, say } from './synth'

const RATE = 48000
/** Feeds [seconds, loudness] parts in 20 ms chunks; returns how and when it ended. */
function run(...parts: [number, number][]) {
  const endpoint = new Endpoint(RATE)
  let time = 0
  for (const [seconds, loudness] of parts) {
    for (let n = 0; n < Math.round(seconds / 0.02); n++) {
      const chunk = Float32Array.from({ length: RATE * 0.02 }, (_, i) => loudness * Math.sin(i / 10))
      time += 0.02
      const state = endpoint.push(chunk)
      if (state !== 'listening') return { state, time }
    }
  }
  return { state: 'listening', time }
}

test('stops 1 s after speech', () => {
  const end = run([1, 0.3], [3, 0.001])
  expect(end.state).toBe('done')
  expect(Math.abs(end.time - 2)).toBeLessThanOrEqual(0.1)
})

test('survives a 700 ms pause between words', () => {
  const end = run([0.5, 0.001], [0.5, 0.3], [0.7, 0.001], [0.5, 0.3], [2, 0.001])
  expect(end.state).toBe('done')
  expect(Math.abs(end.time - 3.2)).toBeLessThanOrEqual(0.1)
})

test('gives up after 4 s of silence', () => {
  const end = run([8, 0.001])
  expect(end.state).toBe('silent')
  expect(Math.abs(end.time - 4)).toBeLessThanOrEqual(0.1)
})

test('stops after 6 s of non-stop sound', () => {
  const end = run([0.2, 0.001], [10, 0.3])
  expect(end.state).toBe('done')
  expect(Math.abs(end.time - 6)).toBeLessThanOrEqual(0.1)
})

test('a knock is not speech', () =>
  expect(run([0.5, 0.001], [0.06, 0.5], [6, 0.001]).state).toBe('silent'))

test('hears him over steady background noise', () => {
  const end = run([0.5, 0.02], [1, 0.3], [2, 0.02])
  expect(end.state).toBe('done')
  expect(Math.abs(end.time - 2.5)).toBeLessThanOrEqual(0.1)
})

/** Feeds 16 kHz sound in chunks as a phone would. */
function hear(sound: Float32Array) {
  const endpoint = new Endpoint(16000)
  for (let i = 0; i < sound.length; i += 128) {
    const state = endpoint.push(sound.subarray(i, i + 128))
    if (state !== 'listening') return { state, time: i / 16000 }
  }
  return { state: 'listening', time: sound.length / 16000 }
}
const phrase = say(['a', 'i', 'u', 'o'], { pitch: 300 })
/** The phrase from 0.8 s to 1.8 s, in 7 s of silence. */
const inSilence = (gain: number) => {
  const sound = new Float32Array(16000 * 7)
  sound.set(phrase.map(v => v * gain), 16000 * 0.6)
  return sound
}

test.each([[0.015, false], [0.01, true]])('stops in time over wandering noise of %f', (loudness, rumble) => {
  const end = hear(mix(inSilence(1), noise(16000 * 7, loudness, rumble)))
  expect(end.state).toBe('done')
  expect(Math.abs(end.time - 2.8)).toBeLessThanOrEqual(0.15)
})

test('a microphone fading in does not spoil the estimate of the room', () => {
  const sound = mix(inSilence(1), noise(16000 * 7, 0.015))
  for (let i = 0; i < 800; i++) sound[i] *= 1e-4 * (i / 800)
  const end = hear(sound)
  expect(end.state).toBe('done')
  expect(Math.abs(end.time - 2.8)).toBeLessThanOrEqual(0.15)
})

test('hears him on a quiet phone', () => {
  const level = Math.sqrt(phrase.reduce((sum, v) => sum + v * v, 0) / phrase.length)
  expect(hear(inSilence(0.006 / level)).state).toBe('done')
})
