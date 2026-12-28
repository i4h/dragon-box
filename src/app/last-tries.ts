import { RATE } from '../voice/features'

interface LastTry { result: string; samples: Float32Array }

/** What the dragon heard lately, newest first, for a grown-up to find out why it stayed shut. Gone when the app closes. */
export const lastTries: LastTry[] = []

export function noteTry(result: string, samples: Float32Array): void {
  lastTries.unshift({ result, samples })
  lastTries.splice(5)
}

export function replay(samples: Float32Array): void {
  const context = new AudioContext()
  const buffer = context.createBuffer(1, samples.length, RATE)
  buffer.copyToChannel(new Float32Array(samples), 0)
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(context.destination)
  source.onended = () => { context.close().catch(() => {}) }
  source.start()
}
