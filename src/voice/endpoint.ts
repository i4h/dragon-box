import { rms, speechFrames } from './features'

const FRAME = 0.02
const LEAST_SPEECH = 0.3
const SILENCE_AFTER = 1
const GIVE_UP = 4
const LONGEST = 6

/** Decides when he has finished speaking. Feed it the sound as it arrives. */
export class Endpoint {
  private readonly frameLength: number
  private readonly frame: Float32Array
  private filled = 0
  private readonly levels: number[] = []

  constructor(rate: number) {
    this.frameLength = Math.round(rate * FRAME)
    this.frame = new Float32Array(this.frameLength)
  }

  push(chunk: Float32Array): 'listening' | 'done' | 'silent' {
    for (const v of chunk) {
      this.frame[this.filled++] = v
      if (this.filled < this.frameLength) continue
      this.filled = 0
      const state = this.step(rms(this.frame))
      if (state !== 'listening') return state
    }
    return 'listening'
  }

  private step(level: number): 'listening' | 'done' | 'silent' {
    this.levels.push(level)
    // Judged afresh each time: the longer it listens, the better it knows the room.
    const speech = speechFrames(this.levels)
    const spoke = seconds(speech.filter(Boolean).length) >= LEAST_SPEECH
    const quiet = seconds(speech.length - 1 - speech.lastIndexOf(true))
    const time = seconds(speech.length)
    if (spoke && (quiet >= SILENCE_AFTER || time >= LONGEST)) return 'done'
    if (!spoke && time >= GIVE_UP) return 'silent'
    return 'listening'
  }
}

const seconds = (frames: number) => Math.round(frames * FRAME * 1000) / 1000
