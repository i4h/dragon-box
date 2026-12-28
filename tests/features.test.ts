import { expect, test } from 'vitest'
import { RATE, medianPitch, mfcc, resample, soundOf, speechSeconds } from '../src/voice/features'
import { say } from './synth'

test.each([110, 220, 320])('finds pitch %i', p =>
  expect(Math.abs(medianPitch(say(['a', 'o'], { pitch: p }))! - p)).toBeLessThan(p * 0.05))

test('whisper has no pitch', () =>
  expect(medianPitch(say(['a', 'o'], { pitch: 300, whisper: true }))).toBeNull())

test('silence has no speech', () =>
  expect(speechSeconds(new Float32Array(RATE))).toBe(0))

test('speech is measured without the ends and the gaps', () => {
  const seconds = speechSeconds(say(['a', 'i'], { pitch: 300, gapMs: 400 }))
  expect(seconds).toBeGreaterThan(0.45)
  expect(seconds).toBeLessThan(0.6)
})

test('a short knock is not speech', () => {
  const knock = new Float32Array(RATE)
  knock.fill(0.4, 3200, 3200 + 480)
  expect(speechSeconds(knock)).toBe(0)
})

test('resample keeps duration', () =>
  expect(resample(new Float32Array(48000), 48000)).toHaveLength(16000))

test('resample removes what 16 kHz cannot hold', () => {
  const tone = (hz: number) => Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * hz * i) / 48000))
  const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
  expect(rms(resample(tone(1000), 48000))).toBeGreaterThan(0.65)
  expect(rms(resample(tone(12000), 48000))).toBeLessThan(0.05)
})

test('mfcc ignores loudness', () => {
  const a = mfcc(soundOf(say(['a'], { pitch: 300 })))
  const b = mfcc(soundOf(say(['a'], { pitch: 300, gain: 0.2 })))
  expect(a.length).toBeGreaterThan(20)
  a.forEach((frame, i) => frame.forEach((v, k) => expect(Math.abs(v - b[i][k])).toBeLessThan(0.5)))
})
