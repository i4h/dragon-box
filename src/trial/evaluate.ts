import { type VoiceProfile, enroll, match } from '../voice/match'
import type { Attempt } from './report'
import type { SavedClip } from './store'

/** The voice profile from the setup recordings, or null until there are four that fit together. */
export function profileOf(clips: SavedClip[]): VoiceProfile | null {
  const setup = clips.filter(c => c.role === 'setup')
  if (setup.length !== 4) return null
  const result = enroll(setup.map(c => c.samples))
  return result.ok ? result.profile : null
}

/** Null when the recording is too quiet to judge. */
export function attemptOf(profile: VoiceProfile, clip: SavedClip): Attempt | null {
  const result = match(profile, clip.samples)
  if (result.kind !== 'scored') return null
  return { who: clip.who, rightWords: clip.rightWords, stage: clip.stage, score: result.score }
}
