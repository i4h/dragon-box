import { Endpoint } from './endpoint'
import { resample } from './features'

export type Recording =
  | { kind: 'ok'; samples: Float32Array }
  | { kind: 'silent' | 'denied' | 'interrupted' }

const WORKLET = `registerProcessor('tap', class extends AudioWorkletProcessor {
  process([input]) {
    if (input[0]) this.port.postMessage(input[0].slice())
    return true
  }
})`
/** Longer than any recording: if we are still waiting then, no sound is arriving. */
const STUCK_MS = 9000
const START_MS = 4000

export interface Listener {
  /** Sound is arriving: he can speak now. */
  onReady(): void
  onLevel(level: number): void
}

/**
 * Records until he stops speaking. Call it straight from a tap, or iOS keeps the
 * sound off. The microphone opens only once `before` is done, so that it never
 * hears the dragon. `signal` ends it early, as "interrupted".
 */
export async function record(listener: Listener, before?: () => Promise<void>, signal?: AbortSignal): Promise<Recording> {
  const context = new AudioContext()
  let stream: MediaStream | undefined
  try {
    const resumed = context.resume()
    // Refused if the recording ends before the sound has started.
    resumed.catch(() => {})
    await before?.()
    if (signal?.aborted) return { kind: 'interrupted' }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
    } catch {
      return { kind: 'denied' }
    }
    const module = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }))
    const started = await Promise.race([
      // Once more, because the dragon's voice may have paused it.
      Promise.all([resumed, context.resume(), context.audioWorklet.addModule(module)]).then(() => true),
      new Promise<false>(resolve => setTimeout(resolve, START_MS, false)),
    ])
    URL.revokeObjectURL(module)
    return started && !signal?.aborted ? await listen(context, stream, listener, signal) : { kind: 'interrupted' }
  } finally {
    stream?.getTracks().forEach(track => track.stop())
    context.close().catch(() => {})
  }
}

function listen(context: AudioContext, stream: MediaStream, listener: Listener, signal?: AbortSignal): Promise<Recording> {
  return new Promise(resolve => {
    const chunks: Float32Array[] = []
    const endpoint = new Endpoint(context.sampleRate)
    const source = context.createMediaStreamSource(stream)
    const tap = new AudioWorkletNode(context, 'tap')
    const [track] = stream.getAudioTracks()
    let ready = false

    const finish = (result: Recording) => {
      clearTimeout(stuck)
      tap.port.onmessage = null
      context.onstatechange = null
      track.onended = null
      track.onmute = null
      document.removeEventListener('visibilitychange', onHide)
      signal?.removeEventListener('abort', interrupt)
      source.disconnect()
      resolve(result)
    }
    const interrupt = () => finish({ kind: 'interrupted' })
    const onHide = () => { if (document.hidden) interrupt() }
    const stuck = setTimeout(interrupt, STUCK_MS)

    document.addEventListener('visibilitychange', onHide)
    signal?.addEventListener('abort', interrupt)
    track.onended = interrupt
    // A call can take the microphone while the page stays in view.
    track.onmute = interrupt
    context.onstatechange = () => { if (context.state !== 'running') interrupt() }
    tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      chunks.push(data)
      const peak = data.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
      if (!ready && peak > 0) {
        ready = true
        listener.onReady()
      }
      listener.onLevel(peak)
      const state = endpoint.push(data)
      if (state === 'silent') finish({ kind: 'silent' })
      if (state === 'done') finish({ kind: 'ok', samples: resample(join(chunks), context.sampleRate) })
    }
    source.connect(tap)
    // Some browsers only run nodes that lead to the speaker. This one outputs silence.
    tap.connect(context.destination)
    if (document.hidden) interrupt()
  })
}

function join(chunks: Float32Array[]): Float32Array {
  const all = new Float32Array(chunks.reduce((n, chunk) => n + chunk.length, 0))
  let at = 0
  for (const chunk of chunks) {
    all.set(chunk, at)
    at += chunk.length
  }
  return all
}
