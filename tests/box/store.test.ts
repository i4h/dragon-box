import { IDBFactory } from 'fake-indexeddb'
import 'fake-indexeddb/auto'
import { beforeEach, expect, test, vi } from 'vitest'

let store: typeof import('../../src/box/store')
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  vi.resetModules()
  store = await import('../../src/box/store')
})
const day = 24 * 60 * 60 * 1000
const picture = () => new Blob([Uint8Array.of(1, 2, 3)], { type: 'image/jpeg' })

test('newest first', async () => {
  await store.addText('one')
  await store.addPicture(picture())
  await store.addText('three')
  const all = await store.treasures()
  expect(all.map(t => (t.kind === 'text' ? t.text : t.kind))).toEqual(['three', 'picture', 'one'])
})

test('a picture keeps its bytes and type', async () => {
  const { id } = await store.addPicture(picture())
  const saved = (await store.treasures()).find(t => t.id === id)!
  if (saved.kind !== 'picture') throw new Error('not a picture')
  expect([...new Uint8Array(saved.bytes)]).toEqual([1, 2, 3])
  expect(saved.type).toBe('image/jpeg')
})

test('text is trimmed, empty text is refused', async () => {
  expect(await store.addText('  hallo \n')).toMatchObject({ kind: 'text', text: 'hallo' })
  await expect(store.addText('  \n')).rejects.toThrow('empty')
  expect(await store.treasures()).toHaveLength(1)
})

test('removed goes to the bin and comes back', async () => {
  const { id } = await store.addText('one')
  await store.remove(id)
  expect(await store.treasures()).toEqual([])
  expect((await store.binned()).map(t => t.id)).toEqual([id])
  await store.restore(id)
  expect((await store.treasures()).map(t => t.id)).toEqual([id])
  expect(await store.binned()).toEqual([])
})

test('the bin empties after 30 days, not after 29', async () => {
  const { id } = await store.addText('old')
  await store.addText('kept')
  await store.remove(id)
  await store.emptyOldBin(new Date(Date.now() + 29 * day))
  expect(await store.binned()).toHaveLength(1)
  await store.emptyOldBin(new Date(Date.now() + 30 * day + 1000))
  expect(await store.binned()).toEqual([])
  expect(await store.treasures()).toHaveLength(1)
})

test('settings keep what was not changed', async () => {
  expect(await store.getSettings()).toEqual({
    pin: null, setup: null, opensAt: 45, readingLanguage: 'de-DE', lastBackup: null,
  })
  await store.saveSettings({ opensAt: 60 })
  await store.saveSettings({ readingLanguage: 'en-GB' })
  expect(await store.getSettings()).toMatchObject({ opensAt: 60, readingLanguage: 'en-GB', pin: null })
})

test('throwing away writes no picture again, so it works on a full phone', async () => {
  const { id } = await store.addPicture(picture())
  const written: string[] = []
  const put = IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put = function (...args) {
    written.push(this.name)
    return put.apply(this, args)
  }
  await store.remove(id)
  IDBObjectStore.prototype.put = put
  expect(written).not.toContain('treasures')
  expect(await store.binned()).toHaveLength(1)
})

test('the bin can be emptied at once', async () => {
  await store.remove((await store.addText('weg')).id)
  await store.addText('kept')
  await store.emptyBin()
  expect(await store.binned()).toEqual([])
  expect(await store.treasures()).toHaveLength(1)
})

test('a lost connection is opened again', async () => {
  await store.addText('one')
  const real = IDBDatabase.prototype.transaction
  let failures = 1
  IDBDatabase.prototype.transaction = function (...args) {
    if (failures-- > 0) throw new DOMException('Connection to Indexed Database server lost', 'InvalidStateError')
    return real.apply(this, args)
  }
  try {
    expect(await store.treasures()).toHaveLength(1)
  } finally {
    IDBDatabase.prototype.transaction = real
  }
})

test('a strictness from the old matching is forgotten, his recordings are not', async () => {
  const setup = [Float32Array.of(1)]
  await store.saveSettings({ setup, strictness: 40 } as object)
  expect(await store.getSettings()).toMatchObject({ opensAt: 45, setup })
})
