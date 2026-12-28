import { type DBSchema, openDB } from 'idb'

export type Treasure = { id: string; createdAt: string; removedAt: string | null } & (
  | { kind: 'picture'; bytes: ArrayBuffer; type: string }
  | { kind: 'text'; text: string }
)

export interface Settings {
  pin: { salt: string; hash: string } | null
  /** The four recordings of his secret words. */
  setup: Float32Array[] | null
  /** The score, from 0 to 100, at which the dragon opens the box. */
  strictness: number
  readingLanguage: 'de-DE' | 'en-GB'
  lastBackup: string | null
}

const DEFAULTS: Settings = { pin: null, setup: null, strictness: 51, readingLanguage: 'de-DE', lastBackup: null }
export const BIN_DAYS = 30
export const DAY = 24 * 60 * 60 * 1000

interface BoxDB extends DBSchema {
  treasures: { key: string; value: Treasure }
  settings: { key: string; value: Partial<Settings> }
}

const db = openDB<BoxDB>('dragon-box', 1, {
  upgrade(db) {
    db.createObjectStore('treasures', { keyPath: 'id' })
    db.createObjectStore('settings')
  },
})

let latest = 0
/** Never the same moment twice, so that "newest first" is always clear. */
function moment(): string {
  latest = Math.max(Date.now(), latest + 1)
  return new Date(latest).toISOString()
}

async function add(treasure: Treasure): Promise<Treasure> {
  await (await db).add('treasures', treasure)
  return treasure
}

/** Kept as bytes, because some Safari versions lose stored blobs. */
export async function addPicture(blob: Blob): Promise<Treasure> {
  const bytes = await blob.arrayBuffer()
  return add({ id: crypto.randomUUID(), createdAt: moment(), removedAt: null, kind: 'picture', bytes, type: blob.type })
}

export async function addText(text: string): Promise<Treasure> {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('the text is empty')
  return add({ id: crypto.randomUUID(), createdAt: moment(), removedAt: null, kind: 'text', text: trimmed })
}

/** Everything, the bin included, newest first. */
export async function allTreasures(): Promise<Treasure[]> {
  return (await (await db).getAll('treasures')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function treasures(): Promise<Treasure[]> {
  return (await allTreasures()).filter(t => t.removedAt === null)
}

export async function binned(): Promise<Treasure[]> {
  return (await allTreasures()).filter(t => t.removedAt !== null)
}

async function setRemoved(id: string, removedAt: string | null): Promise<void> {
  const tx = (await db).transaction('treasures', 'readwrite')
  const treasure = await tx.store.get(id)
  if (treasure) await tx.store.put({ ...treasure, removedAt })
  await tx.done
}

export const remove = (id: string): Promise<void> => setRemoved(id, new Date().toISOString())
export const restore = (id: string): Promise<void> => setRemoved(id, null)

export async function emptyOldBin(now: Date): Promise<void> {
  const old = (await binned()).filter(t => now.getTime() - Date.parse(t.removedAt!) >= BIN_DAYS * DAY)
  const tx = (await db).transaction('treasures', 'readwrite')
  await Promise.all([...old.map(t => tx.store.delete(t.id)), tx.done])
}

/** Adds all or nothing, skipping those already here. Returns how many were new. */
export async function addMissing(incoming: Treasure[]): Promise<number> {
  const tx = (await db).transaction('treasures', 'readwrite')
  let added = 0
  for (const treasure of incoming) {
    if (await tx.store.getKey(treasure.id)) continue
    await tx.store.add(treasure)
    added++
  }
  await tx.done
  return added
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULTS, ...(await (await db).get('settings', 'all')) }
}

export async function saveSettings(change: Partial<Settings>): Promise<void> {
  const tx = (await db).transaction('settings', 'readwrite')
  await tx.store.put({ ...(await tx.store.get('all')), ...change }, 'all')
  await tx.done
}
