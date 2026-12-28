import { profileOf } from '../trial/evaluate'
import { allClips, getThreshold } from '../trial/store'

/** The four setup recordings of the voice test, if it was done on this phone. */
export async function trialSetup(): Promise<Float32Array[] | null> {
  const clips = await allClips().catch(() => [])
  return profileOf(clips) && clips.filter(c => c.role === 'setup').map(c => c.samples)
}

export async function trialThreshold(): Promise<number | undefined> {
  return (await getThreshold()) ?? undefined
}
