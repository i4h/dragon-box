import { type DBSchema, openDB } from 'idb'
import type { Who } from './report'

export interface SavedClip {
  id: string
  at: string
  role: 'setup' | 'attempt'
  who: Who
  rightWords: boolean
  stage: 'practice' | 'check'
  samples: Float32Array
}

/** A try the dragon could not hear. It is not scored, only counted. */
export interface Miss {
  id: string
  at: string
  group: string
  reason: 'silent' | 'too-quiet'
}

interface TrialDB extends DBSchema {
  clips: { key: string; value: SavedClip; indexes: { at: string } }
  misses: { key: string; value: Miss }
  settings: { key: string; value: number }
}

/** Named anew when scores change their meaning, so that an old threshold is not kept. */
const THRESHOLD = 'threshold-2'

const db = openDB<TrialDB>('voice-trial', 1, {
  upgrade(db) {
    db.createObjectStore('clips', { keyPath: 'id' }).createIndex('at', 'at')
    db.createObjectStore('misses', { keyPath: 'id' })
    db.createObjectStore('settings')
  },
})

export async function addClip(clip: SavedClip): Promise<void> {
  await (await db).put('clips', clip)
}

/** Oldest first. */
export async function allClips(): Promise<SavedClip[]> {
  return (await db).getAllFromIndex('clips', 'at')
}

export async function removeClip(id: string): Promise<void> {
  await (await db).delete('clips', id)
}

export async function addMiss(miss: Miss): Promise<void> {
  await (await db).put('misses', miss)
}

export async function allMisses(): Promise<Miss[]> {
  return (await db).getAll('misses')
}

export async function clearAll(): Promise<void> {
  await (await db).clear('clips')
  await (await db).clear('misses')
  await (await db).clear('settings')
}

export async function getThreshold(): Promise<number | null> {
  return (await (await db).get('settings', THRESHOLD)) ?? null
}

export async function setThreshold(threshold: number): Promise<void> {
  await (await db).put('settings', threshold, THRESHOLD)
}
