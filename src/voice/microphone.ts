import { record } from './record'

declare global {
  interface Window { __record?: typeof record }
}

/** Tests stand in for the microphone here; other builds leave this out. */
export const listen: typeof record = async (listener, before, signal) => {
  if (import.meta.env.MODE === 'test' && window.__record) {
    await before?.()
    return signal?.aborted ? { kind: 'interrupted' } : window.__record(listener)
  }
  return record(listener, before, signal)
}
