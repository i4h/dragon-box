import { type Sound, colourOf, median, medianPitch, mfcc, soundOf, speechSeconds } from './features'

/** How far his words may be from the setup recordings, seen between his own variation and nonsense. */
export const WORD_TOLERANCE = 0.95
/** How far, in octaves, his voice may be from its usual height. */
export const PITCH_TOLERANCE = 0.35
/** How different his voice may sound. Loose, because distance and room change it too. */
export const COLOUR_TOLERANCE = 0.8

/** Spreads the scores, so that a small step on the slider makes a small difference. */
const STEEPNESS = 4

const SETUP_COUNT = 4
const ALL = [0, 1, 2, 3]
const SHORTEST_PHRASE = 0.4
const ODD_ONE_OUT = 1.6

export interface VoiceProfile {
  templates: Sound[]
  wordSpread: number
  pitch: number
  colour: Float32Array
}

export type EnrollResult =
  | { ok: true; profile: VoiceProfile }
  | { ok: false; redo: number; reason: 'too-quiet' | 'too-short' | 'different' }

/** Ratios are 0 for identical and 1 at the edge of normal variation; the score runs from 0 to 100. */
export type MatchResult = { kind: 'too-quiet' } | { kind: 'scored'; score: number; words: number; voice: number }

/** Learns his voice and words from four recordings, or says which one to do again. */
export function enroll(recordings: Float32Array[]): EnrollResult {
  if (recordings.length !== SETUP_COUNT) throw new Error('setup needs four recordings')
  for (const [redo, recording] of recordings.entries()) {
    if (medianPitch(recording) === null) return { ok: false, redo, reason: 'too-quiet' }
    if (speechSeconds(recording) < SHORTEST_PHRASE) return { ok: false, redo, reason: 'too-short' }
  }
  const distances = distancesBetween(recordings.map(soundOf))
  const oddness = ALL.map(i => {
    const others = ALL.filter(j => j !== i)
    return median(others.map(j => distances[i][j])) / spreadOf(distances, others)
  })
  const oddest = Math.max(...oddness)
  if (oddest > ODD_ONE_OUT) return { ok: false, redo: oddness.indexOf(oddest), reason: 'different' }
  return { ok: true, profile: learn(recordings) }
}

/** For recordings accepted before. It never refuses, so a new version cannot lock him out. */
export function learn(recordings: Float32Array[]): VoiceProfile {
  const templates = recordings.map(soundOf)
  const colours = templates.map(colourOf)
  return {
    templates,
    wordSpread: spreadOf(distancesBetween(templates), ALL),
    pitch: median(recordings.map(medianPitch).filter(pitch => pitch !== null)),
    colour: colours[0].map((_, b) => colours.reduce((sum, c) => sum + c[b], 0) / colours.length),
  }
}

const distancesBetween = (sounds: Sound[]): number[][] =>
  sounds.map(a => sounds.map(b => (a === b ? 0 : wordDistance(a, b))))

const spreadOf = (distances: number[][], indices: number[]): number =>
  median(indices.flatMap((a, n) => indices.slice(n + 1).map(b => distances[a][b])))

/** From a ratio (0 is identical, 1 the edge) to 0 to 100. */
export const scoreOf = (ratio: number): number => Math.round(100 / (1 + ratio ** STEEPNESS))

export function match(profile: VoiceProfile, recording: Float32Array): MatchResult {
  const pitch = medianPitch(recording)
  if (pitch === null) return { kind: 'too-quiet' }
  const sound = soundOf(recording)
  const [nearest, second] = profile.templates.map(t => wordDistance(t, sound)).sort((a, b) => a - b)
  // Played backwards, his words are nonsense in his own voice and room: the yardstick for "something else".
  const nonsense = Math.min(...profile.templates.slice(0, 2).map(t => wordDistance(t, sound, true)))
  const words = (nearest + second) / 2 / Math.sqrt(nonsense * profile.wordSpread) / WORD_TOLERANCE
  const colour = colourOf(sound)
  const difference = Math.sqrt(colour.reduce((sum, v, b) => sum + (v - profile.colour[b]) ** 2, 0) / colour.length)
  const voice = Math.hypot(Math.log2(pitch / profile.pitch) / PITCH_TOLERANCE, difference / COLOUR_TOLERANCE)
  return { kind: 'scored', score: scoreOf(Math.max(words, voice)), words, voice }
}

/** Dynamic time warping: the average difference once one recording is stretched to fit the other. */
function wordDistance(x: Sound, y: Sound, backwards = false): number {
  const room = x.room.map((v, i) => Math.max(v, y.room[i]))
  const a = mfcc(x, room)
  if (backwards) a.reverse()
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
