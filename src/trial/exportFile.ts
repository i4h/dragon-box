import type { Miss, SavedClip } from './store'

export interface TrialExport {
  version: 1
  threshold: number | null
  clips: SavedClip[]
  misses: Miss[]
}

export function toExport(clips: SavedClip[], threshold: number | null, misses: Miss[]): string {
  return JSON.stringify({ version: 1, threshold, misses, clips: clips.map(c => ({ ...c, samples: encode(c.samples) })) })
}

export function fromExport(json: string): TrialExport {
  const file = JSON.parse(json)
  if (file?.version !== 1 || !Array.isArray(file.clips)) throw new Error('not a dragon box recording file')
  return { ...file, clips: file.clips.map((c: { samples: string }) => ({ ...c, samples: decode(c.samples) })) }
}

/** Base64 of little-endian 16-bit PCM. */
function encode(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2)
  const view = new DataView(bytes.buffer)
  samples.forEach((v, i) => view.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, v)) * 32767), true))
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}

function decode(base64: string): Float32Array {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  return Float32Array.from({ length: bytes.length / 2 }, (_, i) => view.getInt16(i * 2, true) / 32767)
}
