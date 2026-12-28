import { RATE } from '../src/voice/features'

export type Syllable = 'a' | 'i' | 'u' | 'o'
export interface SayOptions { pitch: number; tempo?: number; gain?: number; whisper?: boolean; gapMs?: number }

const FORMANTS: Record<Syllable, [number, number]> = {
  a: [800, 1200], i: [300, 2300], u: [320, 800], o: [500, 900],
}

/** A crude synthetic voice: pulses (or noise, for a whisper) through two resonators per vowel. */
export function say(syllables: Syllable[], opts: SayOptions): Float32Array {
  const { pitch, tempo = 1, gain = 1, whisper = false, gapMs = 0 } = opts
  let seed = 42
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 2 ** 31 - 1
  }
  const pad = Math.round(0.2 * RATE)
  const length = Math.round((0.25 / tempo) * RATE)
  const gap = Math.round((gapMs / 1000) * RATE)
  const out = new Float32Array(2 * pad + syllables.length * length + (syllables.length - 1) * gap)
  syllables.forEach((syllable, n) => {
    const start = pad + n * (length + gap)
    let phase = 0
    let voice = new Float32Array(length)
    for (let i = 0; i < length; i++) {
      phase += pitch / RATE
      if (phase >= 1) { phase -= 1; voice[i] = 1 }
      if (whisper) voice[i] = random()
    }
    for (const formant of FORMANTS[syllable]) voice = resonate(voice, formant)
    const peak = voice.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    for (let i = 0; i < length; i++) out[start + i] = (0.5 * voice[i]) / peak
  })
  return out.map(v => (v + 0.001 * random()) * gain)
}

/** Room noise whose loudness wanders, as real noise does. `rumble` keeps only the low end, like a fan. */
export function noise(length: number, loudness: number, rumble = false): Float32Array {
  let seed = 7
  let low = 0
  const raw = Float32Array.from({ length }, (_, i) => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const white = seed / 2 ** 31 - 1
    low += 0.03 * (white - low)
    return (rumble ? low : white) * (1 + 0.4 * Math.sin(i / 3000))
  })
  const level = Math.sqrt(raw.reduce((sum, v) => sum + v * v, 0) / length)
  return raw.map(v => (v * loudness) / level)
}

export function mix(a: Float32Array, b: Float32Array): Float32Array {
  return a.map((v, i) => v + (b[i] ?? 0))
}

function resonate(x: Float32Array<ArrayBuffer>, frequency: number): Float32Array<ArrayBuffer> {
  const r = Math.exp((-Math.PI * 100) / RATE)
  const a = 2 * r * Math.cos((2 * Math.PI * frequency) / RATE)
  const y = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) y[i] = x[i] + a * (y[i - 1] ?? 0) - r * r * (y[i - 2] ?? 0)
  return y
}
