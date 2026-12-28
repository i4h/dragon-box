/** All sound inside the engine is mono at this rate, with samples from -1 to 1. */
export const RATE = 16000

const TRIM_FRAME = 320
const SPEECH_RMS = 0.005
const WINDOW = 400
const HOP = 160
const FFT_SIZE = 512
const MEL_BANDS = 26
const COEFFICIENTS = 12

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
export function trimSilence(samples: Float32Array): Float32Array {
  const levels: number[] = []
  for (let i = 0; i + TRIM_FRAME <= samples.length; i += TRIM_FRAME) {
    levels.push(rms(samples.subarray(i, i + TRIM_FRAME)))
  }
  const limit = Math.max(SPEECH_RMS, 0.1 * Math.max(0, ...levels))
  const first = levels.findIndex(level => level > limit)
  if (first < 0) return new Float32Array(0)
  const last = levels.findLastIndex(level => level > limit)
  return samples.slice(first * TRIM_FRAME, (last + 1) * TRIM_FRAME)
}

/** What was said: the shape of the sound every 10 ms, independent of loudness. */
export function mfcc(samples: Float32Array): Float32Array[] {
  const spectra: Float32Array[] = []
  for (let i = 0; i + WINDOW <= samples.length; i += HOP) {
    spectra.push(melEnergies(samples.subarray(i, i + WINDOW)))
  }
  let loudest = 0
  for (const bands of spectra) for (const v of bands) loudest = Math.max(loudest, v)
  const floor = loudest * 1e-6 + 1e-20

  const frames = spectra.map(bands => {
    const frame = new Float32Array(COEFFICIENTS)
    for (let k = 1; k <= COEFFICIENTS; k++) {
      let sum = 0
      for (let b = 0; b < MEL_BANDS; b++) {
        sum += Math.log(bands[b] + floor) * Math.cos((Math.PI * k * (b + 0.5)) / MEL_BANDS)
      }
      frame[k - 1] = sum * Math.sqrt(2 / MEL_BANDS)
    }
    return frame
  })
  for (let k = 0; k < COEFFICIENTS; k++) {
    const mean = frames.reduce((sum, frame) => sum + frame[k], 0) / frames.length
    for (const frame of frames) frame[k] -= mean
  }
  return frames
}

/** How high the voice is, in Hz. Null when it has no pitch, as in a whisper. */
export function medianPitch(samples: Float32Array): number | null {
  const speech = trimSilence(samples)
  const size = RATE * 0.04
  const limit = 0.1 * rms(speech)
  const pitches: number[] = []
  let spoken = 0
  for (let i = 0; i + size <= speech.length; i += size / 2) {
    const frame = speech.subarray(i, i + size)
    if (rms(frame) <= limit) continue
    spoken++
    const pitch = framePitch(frame)
    if (pitch !== null) pitches.push(pitch)
  }
  return pitches.length === 0 || pitches.length < 0.2 * spoken ? null : median(pitches)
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
    Math.max(similarityAt(source, lag - 1), similarityAt(source, lag), similarityAt(source, lag + 1)) > 0.25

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
