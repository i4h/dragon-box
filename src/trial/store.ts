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

interface TrialDB extends DBSchema {
  clips: { key: string; value: SavedClip; indexes: { at: string } }
  settings: { key: string; value: number }
}

const db = openDB<TrialDB>('voice-trial', 1, {
  upgrade(db) {
    db.createObjectStore('clips', { keyPath: 'id' }).createIndex('at', 'at')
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

export async function clearAll(): Promise<void> {
  await (await db).clear('clips')
  await (await db).clear('settings')
}

export async function getThreshold(): Promise<number | null> {
  return (await (await db).get('settings', 'threshold')) ?? null
}

export async function setThreshold(threshold: number): Promise<void> {
  await (await db).put('settings', threshold, 'threshold')
}
