import { type Sound, median, medianPitch, mfcc, soundOf, speechSeconds } from './features'

/** How much looser than the setup recordings his words may be. */
export const WORD_TOLERANCE = 1.5
/** How far, in octaves, his voice may be from its usual height. */
export const PITCH_TOLERANCE = 0.35

const SETUP_COUNT = 4
const SHORTEST_PHRASE = 0.4
const ODD_ONE_OUT = 1.6

export interface VoiceProfile {
  templates: Sound[]
  wordSpread: number
  pitch: number
}

export type EnrollResult =
  | { ok: true; profile: VoiceProfile }
  | { ok: false; redo: number; reason: 'too-quiet' | 'too-short' | 'different' }

/** Ratios are 0 for identical and 1 at the edge of normal variation; the score runs from 0 to 100. */
export type MatchResult = { kind: 'too-quiet' } | { kind: 'scored'; score: number; words: number; voice: number }

export function enroll(recordings: Float32Array[]): EnrollResult {
  if (recordings.length !== SETUP_COUNT) throw new Error('setup needs four recordings')
  const templates: Sound[] = []
  const pitches: number[] = []
  for (const [redo, recording] of recordings.entries()) {
    const pitch = medianPitch(recording)
    if (pitch === null) return { ok: false, redo, reason: 'too-quiet' }
    if (speechSeconds(recording) < SHORTEST_PHRASE) return { ok: false, redo, reason: 'too-short' }
    templates.push(soundOf(recording))
    pitches.push(pitch)
  }

  const distances = templates.map(a => templates.map(b => (a === b ? 0 : wordDistance(a, b))))
  const spreadOf = (indices: number[]) =>
    median(indices.flatMap((a, n) => indices.slice(n + 1).map(b => distances[a][b])))
  const all = [0, 1, 2, 3]
  const oddness = all.map(i => {
    const others = all.filter(j => j !== i)
    return median(others.map(j => distances[i][j])) / spreadOf(others)
  })
  const oddest = Math.max(...oddness)
  if (oddest > ODD_ONE_OUT) return { ok: false, redo: oddness.indexOf(oddest), reason: 'different' }

  return { ok: true, profile: { templates, wordSpread: spreadOf(all), pitch: median(pitches) } }
}

export function match(profile: VoiceProfile, recording: Float32Array): MatchResult {
  const pitch = medianPitch(recording)
  if (pitch === null) return { kind: 'too-quiet' }
  const sound = soundOf(recording)
  const [nearest, second] = profile.templates.map(t => wordDistance(t, sound)).sort((a, b) => a - b)
  const words = (nearest + second) / 2 / (WORD_TOLERANCE * profile.wordSpread)
  const voice = Math.abs(Math.log2(pitch / profile.pitch)) / PITCH_TOLERANCE
  return { kind: 'scored', score: Math.round(100 / (1 + Math.max(words, voice))), words, voice }
}

/** Dynamic time warping: the average difference once one recording is stretched to fit the other. */
function wordDistance(x: Sound, y: Sound): number {
  const room = x.room.map((v, i) => Math.max(v, y.room[i]))
  const a = mfcc(x, room)
  const b = mfcc(y, room)
  const slope = b.length / a.length
  const band = Math.max(slope, 1, 0.25 * b.length)
  let costs = new Float64Array(b.length + 1).fill(Infinity)
  let steps = new Uint32Array(b.length + 1)
  costs[0] = 0
  for (let i = 1; i <= a.length; i++) {
    const nextCosts = new Float64Array(b.length + 1).fill(Infinity)
    const nextSteps = new Uint32Array(b.length + 1)
    const from = Math.max(1, Math.floor(i * slope - band))
    const to = Math.min(b.length, Math.ceil(i * slope + band))
    for (let j = from; j <= to; j++) {
      let cost = costs[j - 1]
      let count = steps[j - 1]
      if (costs[j] < cost) { cost = costs[j]; count = steps[j] }
      if (nextCosts[j - 1] < cost) { cost = nextCosts[j - 1]; count = nextSteps[j - 1] }
      nextCosts[j] = cost + distance(a[i - 1], b[j - 1])
      nextSteps[j] = count + 1
    }
    costs = nextCosts
    steps = nextSteps
  }
  return costs[b.length] / steps[b.length]
}

function distance(a: Float32Array, b: Float32Array): number {
  let sum = 0
  for (let k = 0; k < a.length; k++) sum += (a[k] - b[k]) ** 2
  return Math.sqrt(sum)
}
