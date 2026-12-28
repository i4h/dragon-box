import { expect, test } from 'vitest'
import { RATE } from '../src/voice/features'
import { enroll, learn, match, scoreOf } from '../src/voice/match'
import { type Syllable, mix, noise, say } from './synth'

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

const wrongScore = score(say(wrong, { pitch: 305 }))

test.each([50, 100, 300, 700])('a %i ms pause between words is still him', gapMs =>
  expect(score(say(words, { pitch: 305, gapMs }))).toBeGreaterThan(wrongScore + 25))

test('a knock before he speaks does not matter', () => {
  const knocked = new Float32Array(RATE * 2.2)
  knocked.fill(0.4, 800, 800 + 480)
  knocked.set(say(words, { pitch: 305 }), RATE * 0.7)
  expect(score(knocked)).toBeGreaterThan(wrongScore + 25)
})

test.each([1, 0.5, 0.2])('in a room with noise, at loudness %f, it is still him', gain => {
  const inRoom = (recording: Float32Array) => mix(recording, noise(recording.length, 0.004))
  const setup = enroll([good1, good2, good3, good4].map(inRoom))
  if (!setup.ok) throw new Error(setup.reason)
  const right = match(setup.profile, inRoom(say(words, { pitch: 305, tempo: 1.08, gain })))
  const other = match(setup.profile, inRoom(say(wrong, { pitch: 305, gain })))
  if (right.kind !== 'scored' || other.kind !== 'scored') throw new Error('too quiet')
  expect(right.score).toBeGreaterThan(45)
  expect(right.score).toBeGreaterThan(other.score + 20)
})

test.each([[0.006, false], [0.01, true]])('a normal voice over noise of %f is heard', (loudness, rumble) => {
  const quiet = say(words, { pitch: 305, gain: 0.3 })
  expect(match(profile, mix(quiet, noise(quiet.length, loudness, rumble))).kind).toBe('scored')
})

test('scores are spread out: the slider has room between him and anything else', () => {
  expect(him).toBeGreaterThan(65)
  expect(wrongScore).toBeLessThan(35)
  expect(score(say(words, { pitch: 120 }))).toBeLessThan(35)
})

test('recordings accepted by an older version still work, even if one would be refused today', () => {
  const old = learn([good1, whispered, good2, good3])
  const result = match(old, good4)
  expect(result.kind === 'scored' && result.score).toBeGreaterThan(50)
})

test('the score is that of the weaker of words and voice', () => {
  const result = match(profile, say(words, { pitch: 210 }))
  if (result.kind !== 'scored') throw new Error('too quiet')
  expect(result.score).toBe(Math.min(scoreOf(result.words), scoreOf(result.voice)))
  expect(scoreOf(result.words)).toBeGreaterThan(scoreOf(result.voice))
})
