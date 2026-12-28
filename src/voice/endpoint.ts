import { rms } from './features'

const FRAME = 0.02
const SPEECH_RMS = 0.01
const ABOVE_BACKGROUND = 3
const LOUDEST_BACKGROUND = 0.05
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
    // Judged afresh each time: if he starts at once, the room is only heard after he stops.
    // Digital silence while the microphone warms up says nothing about the room.
    const background = Math.min(LOUDEST_BACKGROUND, ...this.levels.filter(l => l > 0))
    const limit = Math.max(SPEECH_RMS, ABOVE_BACKGROUND * background)
    const spoke = seconds(this.levels.filter(l => l > limit).length) >= LEAST_SPEECH
    const quiet = seconds(this.levels.length - 1 - this.levels.findLastIndex(l => l > limit))
    const time = seconds(this.levels.length)
    if (spoke && (quiet >= SILENCE_AFTER || time >= LONGEST)) return 'done'
    if (!spoke && time >= GIVE_UP) return 'silent'
    return 'listening'
  }
}

const seconds = (frames: number) => Math.round(frames * FRAME * 1000) / 1000
