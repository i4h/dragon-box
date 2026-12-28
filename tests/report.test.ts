import { expect, test } from 'vitest'
import { type Attempt, type Who, chooseThreshold, rates, verdict } from '../src/trial/report'

const tries = (who: Who, rightWords: boolean, scores: number[], stage: Attempt['stage'] = 'check'): Attempt[] =>
  scores.map(score => ({ who, rightWords, stage, score }))
const times = (n: number, score: number) => Array<number>(n).fill(score)

test('two tries are consecutive pairs', () =>
  expect(rates(tries('him', true, [40, 60, 40, 40]), 50).himTwoTries).toBe(0.5))

test('wrong words are counted apart for him and the grown-up', () =>
  expect(rates([...tries('him', false, [60, 40]), ...tries('grownup', false, [40, 40, 40])], 50))
    .toMatchObject({ himWrongRefused: 0.5, grownupWrongRefused: 1 }))

test('other children do not affect the rates', () =>
  expect(rates([...tries('grownup', true, [40]), ...tries('child', true, [90])], 50).grownupRefused).toBe(1))

test('threshold is the middle of the passing range', () =>
  expect(chooseThreshold([...tries('him', true, [60, 60]), ...tries('grownup', true, [40]),
    ...tries('grownup', false, [30]), ...tries('him', false, [30])])).toBe(50))

test('he comes first when nothing passes', () =>
  expect(chooseThreshold([...tries('him', true, [45, 45]), ...tries('grownup', true, [70]),
    ...tries('grownup', false, [70]), ...tries('him', false, [70])])).toBe(45))

test('too few tries is not a verdict', () =>
  expect(verdict(tries('him', true, [90, 90]), 50)).toMatchObject({ enough: false, pass: false }))

const onTheMarks = [
  ...tries('him', true, [...times(18, 80), 20, 20]),
  ...tries('grownup', true, [...times(3, 80), ...times(7, 20)]),
  ...tries('him', false, [80, ...times(4, 20)]),
  ...tries('grownup', false, [80, ...times(4, 20)]),
]

test('exactly on the marks passes', () =>
  expect(verdict(onTheMarks, 50)).toEqual({
    enough: true, pass: true, rates: { himTwoTries: 0.9, grownupRefused: 0.7, himWrongRefused: 0.8, grownupWrongRefused: 0.8 },
  }))

test('just below a mark fails', () =>
  expect(verdict([...onTheMarks, ...tries('grownup', true, [80])], 50)).toMatchObject({ enough: true, pass: false }))

test('both must try the wrong words', () =>
  expect(verdict([...onTheMarks.filter(a => a.rightWords), ...tries('grownup', false, times(10, 20))], 50).enough).toBe(false))

test('his own wrong words opening the box is not hidden by the grown-up', () =>
  expect(verdict([...onTheMarks, ...tries('him', false, [80]), ...tries('grownup', false, times(20, 20))], 50).pass).toBe(false))
