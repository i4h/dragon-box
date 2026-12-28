import { expect, test } from 'vitest'
import { RATE } from '../src/voice/features'
import { enroll, match } from '../src/voice/match'
import { type Syllable, say } from './synth'

const words: Syllable[] = ['a', 'i', 'u', 'o']
const wrong: Syllable[] = ['o', 'o', 'a', 'i']
const good1 = say(words, { pitch: 300, tempo: 1 })
const good2 = say(words, { pitch: 310, tempo: 1.1 })
const good3 = say(words, { pitch: 295, tempo: 0.95 })
const good4 = say(words, { pitch: 305, tempo: 1.05 })
const whispered = say(words, { pitch: 300, whisper: true })

const enrolled = enroll([good1, good2, good3, good4])
if (!enrolled.ok) throw new Error(`setup failed: ${enrolled.reason} ${enrolled.redo}`)
const { profile } = enrolled

function score(recording: Float32Array): number {
  const result = match(profile, recording)
  if (result.kind !== 'scored') throw new Error(result.kind)
  return result.score
}
const him = score(say(words, { pitch: 305, tempo: 1.08 }))

test('he beats a grown-up with the right words', () => {
  expect(him).toBeGreaterThan(score(say(words, { pitch: 120 })) + 15)
  expect(him).toBeGreaterThan(score(say(words, { pitch: 210 })) + 5)
})

test('right words beat wrong words', () =>
  expect(him).toBeGreaterThan(score(say(wrong, { pitch: 305 })) + 10))

test('loudness does not matter', () =>
  expect(Math.abs(score(say(words, { pitch: 305, tempo: 1.08, gain: 0.2 })) - him)).toBeLessThanOrEqual(5))

test('whisper and silence are too quiet', () => {
  expect(match(profile, whispered).kind).toBe('too-quiet')
  expect(match(profile, new Float32Array(RATE)).kind).toBe('too-quiet')
})

test('setup finds the odd one out', () =>
  expect(enroll([good1, good2, say(wrong, { pitch: 300 }), good3]))
    .toEqual({ ok: false, redo: 2, reason: 'different' }))

test('setup rejects a whisper', () =>
  expect(enroll([good1, whispered, good2, good3]))
    .toEqual({ ok: false, redo: 1, reason: 'too-quiet' }))

test('setup rejects a very short phrase', () =>
  expect(enroll([say(['a'], { pitch: 300 }), good1, good2, good3]))
    .toEqual({ ok: false, redo: 0, reason: 'too-short' }))

test('setup needs four recordings', () =>
  expect(() => enroll([good1, good2])).toThrow('four'))

test('a profile survives being stored', () =>
  expect(match(structuredClone(profile), good1)).toEqual(match(profile, good1)))
