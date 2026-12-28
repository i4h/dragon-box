/** All sound inside the engine is mono at this rate, with samples from -1 to 1. */
export const RATE = 16000

/** 20 ms, the step in which loudness is judged. */
const FRAME = 320
const WARM_UP = 10
const SHORTEST_SOUND = 3
const QUIETEST_SPEECH = 0.003
const LOUDEST_ROOM = 0.05
const ABOVE_ROOM = 3
const WINDOW = 400
const HOP = 160
const FFT_SIZE = 512
const MEL_BANDS = 26
const MEL_FLOOR = 1e-5
const COLOUR_FLOOR = 1e-4
const COEFFICIENTS = 12
/** Measured on real speech: voices show a pitch in over a fifth of their frames, whispers in under a sixth. */
const VOICED_SHARE = 0.18
const REPEATS = 0.18

export function resample(samples: Float32Array, fromRate: number): Float32Array {
  if (fromRate === RATE) return samples
  const step = fromRate / RATE
  const cutoff = Math.min(1, 1 / step) * 0.9
  const reach = Math.ceil(16 * Math.max(1, step))
  const out = new Float32Array(Math.round(samples.length / step))
  for (let i = 0; i < out.length; i++) {
    const centre = i * step
    let sum = 0
    let weights = 0
    for (let j = Math.max(0, Math.ceil(centre - reach)); j <= Math.min(samples.length - 1, centre + reach); j++) {
      const x = (j - centre) * cutoff
      const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)
      const weight = sinc * (0.5 + 0.5 * Math.cos((Math.PI * (j - centre)) / reach))
      sum += samples[j] * weight
      weights += weight
    }
    out[i] = sum / weights
  }
  return out
}

export function rms(samples: Float32Array): number {
  let sum = 0
  for (const v of samples) sum += v * v
  return Math.sqrt(sum / (samples.length || 1))
}

/** Cuts the quiet start and end, keeping gaps between words. Empty if nobody spoke. */
/**
 * Which 20 ms frames hold speech, from their loudness. The room's own noise is
 * the level of the quietest tenth, so one odd frame cannot upset it.
 */
export function speechFrames(levels: number[]): boolean[] {
  // Microphones fade in, and some start with digital silence: neither is the room.
  const heard = [...(levels.length > 2 * WARM_UP ? levels.slice(WARM_UP) : levels)].sort((a, b) => a - b)
  const room = Math.min(LOUDEST_ROOM, heard[Math.floor(heard.length / 10)] ?? 0)
  const limit = Math.max(QUIETEST_SPEECH, ABOVE_ROOM * room)
  const speech = levels.map(level => level > limit)
  for (let start = 0; start < speech.length;) {
    let end = start
    while (end < speech.length && speech[end] === speech[start]) end++
    // Shorter than any syllable: a knock.
    if (speech[start] && end - start < SHORTEST_SOUND) speech.fill(false, start, end)
    start = end
  }
  return speech
}

export function speechSeconds(samples: Float32Array): number {
  return (speechFrames(levelsOf(samples)).filter(Boolean).length * FRAME) / RATE
}

function levelsOf(samples: Float32Array): number[] {
  const levels: number[] = []
  for (let i = 0; i + FRAME <= samples.length; i += FRAME) levels.push(rms(samples.subarray(i, i + FRAME)))
  return levels
}

/** One recording's speech: loudness per band every 10 ms (1 is the loudest), and the room's noise per band. */
export interface Sound {
  bands: Float32Array[]
  room: Float32Array
}

/** Pauses are left out, because he will not hesitate the same way twice. */
export function soundOf(samples: Float32Array): Sound {
  const speech = speechFrames(levelsOf(samples))
  const bands: Float32Array[] = []
  const room = new Float32Array(MEL_BANDS)
  let quiet = 0
  for (let i = 0; i + WINDOW <= samples.length; i += HOP) {
    const from = Math.floor(i / FRAME)
    const to = Math.min(speech.length - 1, Math.floor((i + WINDOW - 1) / FRAME))
    if (speech[from] && speech[to]) {
      bands.push(melEnergies(samples.subarray(i, i + WINDOW)))
    } else if (!speech[from] && !speech[to]) {
      melEnergies(samples.subarray(i, i + WINDOW)).forEach((v, b) => { room[b] += v })
      quiet++
    }
  }
  let loudest = 1e-20
  for (const frame of bands) for (const v of frame) loudest = Math.max(loudest, v)
  return {
    bands: bands.map(frame => frame.map((v, b) => Math.max(0, v - room[b] / (quiet || 1)) / loudest)),
    room: room.map(v => v / (quiet || 1) / loudest),
  }
}

/**
 * The shape of the sound every 10 ms, independent of loudness. Anything quieter
 * than `room` is blurred, so that recordings can be compared as if both were
 * made in the noisier of their two rooms.
 */
export function mfcc(sound: Sound, room = sound.room): Float32Array[] {
  const frames = sound.bands.map(bands => {
    const logs = bands.map((v, b) => Math.log(v + Math.max(MEL_FLOOR, room[b])))
    return Float32Array.from({ length: COEFFICIENTS }, (_, k) =>
      logs.reduce((sum, v, b) => sum + v * cosines[k][b], 0))
  })
  scale(frames, 0.1)
  // How the sound is changing says more about the words than how it is.
  const at = (i: number, k: number) => frames[Math.max(0, Math.min(frames.length - 1, i))][k]
  const changes = frames.map((_, i) => Float32Array.from({ length: COEFFICIENTS }, (_, k) =>
    [1, 2, 3].reduce((sum, d) => sum + d * (at(i + d, k) - at(i - d, k)), 0) / 28))
  scale(changes, 0.01)
  return frames.map((frame, i) => Float32Array.of(...frame, ...changes[i].map(v => 0.7 * v)))
}

/** Brings every column to mean 0 and spread 1, which takes out most of who is speaking and from where. */
function scale(frames: Float32Array[], least: number): void {
  for (let k = 0; k < COEFFICIENTS; k++) {
    const mean = frames.reduce((sum, frame) => sum + frame[k], 0) / frames.length
    const spread = Math.sqrt(frames.reduce((sum, frame) => sum + (frame[k] - mean) ** 2, 0) / frames.length) + least
    for (const frame of frames) frame[k] = (frame[k] - mean) / spread
  }
}

/** What the voice is like, whatever it says: its average sound per band, independent of loudness. */
export function colourOf(sound: Sound): Float32Array {
  const colour = new Float32Array(MEL_BANDS)
  for (const bands of sound.bands) {
    bands.forEach((v, b) => { colour[b] += Math.log(v + Math.max(COLOUR_FLOOR, sound.room[b])) / sound.bands.length })
  }
  const level = colour.reduce((sum, v) => sum + v, 0) / MEL_BANDS
  return colour.map(v => v - level)
}

/** How high the voice is, in Hz. Null when it has no pitch, as in a whisper. */
export function medianPitch(samples: Float32Array): number | null {
  const speech = speechFrames(levelsOf(samples))
  const pitches: number[] = []
  let spoken = 0
  for (let n = 0; n + 1 < speech.length; n++) {
    if (!speech[n] || !speech[n + 1]) continue
    spoken++
    const pitch = framePitch(samples.subarray(n * FRAME, (n + 2) * FRAME))
    if (pitch !== null) pitches.push(pitch)
  }
  return pitches.length === 0 || pitches.length < VOICED_SHARE * spoken ? null : median(pitches)
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function framePitch(frame: Float32Array): number | null {
  const shortest = Math.floor(RATE / 600)
  const longest = Math.ceil(RATE / 70)
  const similarity: number[] = []
  for (let lag = shortest - 1; lag <= longest + 1; lag++) similarity.push(similarityAt(frame, lag))
  // The mouth's resonances can look periodic too, even in a whisper. With them
  // filtered out, only a real voice still repeats.
  const source = flatten(frame)
  const repeats = (lag: number) =>
    Math.max(similarityAt(source, lag - 1), similarityAt(source, lag), similarityAt(source, lag + 1)) > REPEATS

  const peaks: number[] = []
  for (let n = 1; n < similarity.length - 1; n++) {
    if (similarity[n] > similarity[n - 1] && similarity[n] >= similarity[n + 1] && repeats(n + shortest - 1)) peaks.push(n)
  }
  const best = Math.max(0, ...peaks.map(n => similarity[n]))
  if (best <= 0.5) return null
  // The shortest good lag: longer ones are multiples of the true period.
  const lag = peaks.find(n => similarity[n] >= 0.9 * best)! + shortest - 1
  return RATE / lag
}

function similarityAt(x: Float32Array, lag: number): number {
  let cross = 0
  let a = 0
  let b = 0
  for (let i = 0; i + lag < x.length; i++) {
    cross += x[i] * x[i + lag]
    a += x[i] ** 2
    b += x[i + lag] ** 2
  }
  return cross / Math.sqrt(a * b || 1)
}

/** Removes the resonances with an 8th-order linear predictor (Levinson-Durbin). */
function flatten(x: Float32Array): Float32Array {
  const order = 8
  const r = Array.from({ length: order + 1 }, (_, lag) => {
    let sum = 0
    for (let i = 0; i + lag < x.length; i++) sum += x[i] * x[i + lag]
    return sum
  })
  let predictor = [1]
  let error = r[0] * (1 + 1e-6) + 1e-20
  for (let k = 1; k <= order; k++) {
    let sum = 0
    for (let j = 0; j < k; j++) sum += predictor[j] * r[k - j]
    const reflection = -sum / error
    const previous = [...predictor, 0]
    predictor = previous.map((v, j) => v + reflection * previous[k - j])
    error *= 1 - reflection ** 2
  }
  return x.map((_, i) => predictor.reduce((sum, c, j) => sum + (i >= j ? c * x[i - j] : 0), 0))
}

const hamming = Float32Array.from({ length: WINDOW }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (WINDOW - 1)))

const cosines = Array.from({ length: COEFFICIENTS }, (_, k) =>
  Float32Array.from({ length: MEL_BANDS }, (_, b) =>
    Math.sqrt(2 / MEL_BANDS) * Math.cos((Math.PI * (k + 1) * (b + 0.5)) / MEL_BANDS)))

const melFilters = (() => {
  const toMel = (hz: number) => 2595 * Math.log10(1 + hz / 700)
  const toBin = (mel: number) => ((700 * (10 ** (mel / 2595) - 1)) / RATE) * FFT_SIZE
  const top = toMel(RATE / 2)
  const edges = Array.from({ length: MEL_BANDS + 2 }, (_, i) => toBin((top * i) / (MEL_BANDS + 1)))
  return Array.from({ length: MEL_BANDS }, (_, b) =>
    Float32Array.from({ length: FFT_SIZE / 2 + 1 }, (_, bin) =>
      Math.max(0, Math.min((bin - edges[b]) / (edges[b + 1] - edges[b]), (edges[b + 2] - bin) / (edges[b + 2] - edges[b + 1])))))
})()

function melEnergies(window: Float32Array): Float32Array {
  const re = new Float64Array(FFT_SIZE)
  const im = new Float64Array(FFT_SIZE)
  for (let i = 0; i < WINDOW; i++) re[i] = window[i] * hamming[i]
  fft(re, im)
  return Float32Array.from(melFilters, filter => {
    let sum = 0
    for (let bin = 0; bin < filter.length; bin++) sum += filter[bin] * (re[bin] ** 2 + im[bin] ** 2)
    return sum
  })
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const angle = (-2 * Math.PI) / size
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const c = Math.cos(angle * k)
        const s = Math.sin(angle * k)
        const a = start + k
        const b = a + size / 2
        const x = re[b] * c - im[b] * s
        const y = re[b] * s + im[b] * c
        re[b] = re[a] - x
        im[b] = im[a] - y
        re[a] += x
        im[a] += y
      }
    }
  }
}
