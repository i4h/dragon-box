import { expect, test } from 'vitest'
import { fromExport, toExport } from '../src/trial/exportFile'
import type { SavedClip } from '../src/trial/store'

test('an exported file reads back the same', () => {
  const clip: SavedClip = {
    id: '1', at: '2026-12-28T10:00:00.000Z', role: 'attempt', who: 'him', rightWords: true, stage: 'check',
    samples: Float32Array.of(0, 0.5, -0.5, 1, -1, 2),
  }
  const miss = { id: '2', at: '2026-12-28T10:01:00.000Z', group: 'check-him-right', reason: 'silent' as const }
  const back = fromExport(toExport([clip], 47, [miss]))
  expect(back.threshold).toBe(47)
  expect(back.misses).toEqual([miss])
  expect({ ...back.clips[0], samples: null }).toEqual({ ...clip, samples: null })
  const expected = [0, 0.5, -0.5, 1, -1, 1]
  back.clips[0].samples.forEach((v, i) => expect(Math.abs(v - expected[i])).toBeLessThan(0.0001))
})

test('some other file is refused', () => expect(() => fromExport('{"a":1}')).toThrow('not a dragon box recording file'))
