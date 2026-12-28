import { type DBSchema, type IDBPDatabase, openDB } from 'idb'

export type Treasure = { id: string; createdAt: string; removedAt: string | null } & (
  | { kind: 'picture'; bytes: ArrayBuffer; type: string }
  | { kind: 'text'; text: string }
)

export interface Settings {
  pin: { salt: string; hash: string } | null
  /** The four recordings of his secret words. */
  setup: Float32Array[] | null
  /** The score, from 0 to 100, at which the dragon opens the box. Named anew when scores change their meaning. */
  opensAt: number
  readingLanguage: 'de-DE' | 'en-GB'
  lastBackup: string | null
}

const DEFAULTS: Settings = { pin: null, setup: null, opensAt: 45, readingLanguage: 'de-DE', lastBackup: null }
export const BIN_DAYS = 30
export const DAY = 24 * 60 * 60 * 1000

type Kept<T> = T extends unknown ? Omit<T, 'removedAt'> : never

interface BoxDB extends DBSchema {
  treasures: { key: string; value: Kept<Treasure> }
  /** When each treasure in the bin was thrown away. Apart, so that a full phone need not write the picture again. */
  removed: { key: string; value: string }
  settings: { key: string; value: Partial<Settings> }
}

let connection: Promise<IDBPDatabase<BoxDB>> | null = null

function connect(): Promise<IDBPDatabase<BoxDB>> {
  connection ??= openDB<BoxDB>('dragon-box', 1, {
    upgrade(db) {
      db.createObjectStore('treasures', { keyPath: 'id' })
      db.createObjectStore('removed')
      db.createObjectStore('settings')
    },
    terminated() {
      connection = null
    },
  })
  return connection
}

/** Safari drops the connection when the app has been in the background, so a lost one is opened again. */
async function use<T>(work: (db: IDBPDatabase<BoxDB>) => Promise<T>): Promise<T> {
  try {
    return await work(await connect())
  } catch (error) {
    connection = null
    if (!['InvalidStateError', 'UnknownError'].includes((error as Error).name)) throw error
    return work(await connect())
  }
}

let latest = 0
/** Never the same moment twice, so that "newest first" is always clear. */
function moment(): string {
  latest = Math.max(Date.now(), latest + 1)
  return new Date(latest).toISOString()
}

async function add(treasure: Treasure): Promise<Treasure> {
  const { removedAt: _, ...kept } = treasure
  await use(db => db.add('treasures', kept))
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
  return use(async db => {
    const tx = db.transaction(['treasures', 'removed'])
    const removed = tx.objectStore('removed')
    const [all, ids, dates] = await Promise.all([tx.objectStore('treasures').getAll(), removed.getAllKeys(), removed.getAll()])
    const removedAt = new Map(ids.map((id, n) => [id, dates[n]]))
    return all
      .map((t): Treasure => ({ ...t, removedAt: removedAt.get(t.id) ?? null }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  })
}

export async function treasures(): Promise<Treasure[]> {
  return (await allTreasures()).filter(t => t.removedAt === null)
}

export async function binned(): Promise<Treasure[]> {
  return (await allTreasures()).filter(t => t.removedAt !== null)
}

export async function remove(id: string): Promise<void> {
  await use(db => db.put('removed', new Date().toISOString(), id))
}

export const restore = (id: string): Promise<void> => use(db => db.delete('removed', id))

export const emptyOldBin = (now: Date): Promise<void> =>
  destroy(t => now.getTime() - Date.parse(t.removedAt!) >= BIN_DAYS * DAY)

export const emptyBin = (): Promise<void> => destroy(() => true)

async function destroy(which: (treasure: Treasure) => boolean): Promise<void> {
  const ids = (await binned()).filter(which).map(t => t.id)
  if (!ids.length) return
  await use(async db => {
    const tx = db.transaction(['treasures', 'removed'], 'readwrite')
    await Promise.all([
      ...ids.flatMap(id => [tx.objectStore('treasures').delete(id), tx.objectStore('removed').delete(id)]),
      tx.done,
    ])
  })
}

/** Adds all or nothing, skipping those already here. Returns how many were new. */
export async function addMissing(incoming: Treasure[]): Promise<number> {
  return use(async db => {
    const tx = db.transaction(['treasures', 'removed'], 'readwrite')
    let added = 0
    for (const { removedAt, ...kept } of incoming) {
      if (await tx.objectStore('treasures').getKey(kept.id)) continue
      await tx.objectStore('treasures').add(kept)
      if (removedAt) await tx.objectStore('removed').put(removedAt, kept.id)
      added++
    }
    await tx.done
    return added
  })
}

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULTS, ...(await use(db => db.get('settings', 'all'))) }
}

export async function saveSettings(change: Partial<Settings>): Promise<void> {
  await use(async db => {
    const tx = db.transaction('settings', 'readwrite')
    await tx.store.put({ ...(await tx.store.get('all')), ...change }, 'all')
    await tx.done
  })
}
