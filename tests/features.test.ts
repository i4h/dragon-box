import { expect, test } from 'vitest'
import { RATE, medianPitch, mfcc, resample, trimSilence } from '../src/voice/features'
import { say } from './synth'

test.each([110, 220, 320])('finds pitch %i', p =>
  expect(Math.abs(medianPitch(say(['a', 'o'], { pitch: p }))! - p)).toBeLessThan(p * 0.05))

test('whisper has no pitch', () =>
  expect(medianPitch(say(['a', 'o'], { pitch: 300, whisper: true }))).toBeNull())

test('silence trims to nothing', () =>
  expect(trimSilence(new Float32Array(RATE))).toHaveLength(0))

test('trim keeps speech, drops the ends', () => {
  const seconds = trimSilence(say(['a', 'i'], { pitch: 300 })).length / RATE
  expect(seconds).toBeGreaterThan(0.45)
  expect(seconds).toBeLessThan(0.65)
})

test('trim keeps gaps inside the speech', () =>
  expect(trimSilence(say(['a', 'i'], { pitch: 300, gapMs: 400 })).length / RATE).toBeGreaterThan(0.85))

test('resample keeps duration', () =>
  expect(resample(new Float32Array(48000), 48000)).toHaveLength(16000))

test('resample removes what 16 kHz cannot hold', () => {
  const tone = (hz: number) => Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * hz * i) / 48000))
  const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
  expect(rms(resample(tone(1000), 48000))).toBeGreaterThan(0.65)
  expect(rms(resample(tone(12000), 48000))).toBeLessThan(0.05)
})

test('mfcc ignores loudness', () => {
  const a = mfcc(say(['a'], { pitch: 300 }))
  const b = mfcc(say(['a'], { pitch: 300, gain: 0.2 }))
  expect(a.length).toBeGreaterThan(20)
  a.forEach((frame, i) => frame.forEach((v, k) => expect(Math.abs(v - b[i][k])).toBeLessThan(0.5)))
})
