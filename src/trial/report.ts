export type Who = 'him' | 'grownup' | 'child'

export interface Attempt {
  who: Who
  rightWords: boolean
  stage: 'practice' | 'check'
  score: number
}

/** Shares from 0 to 1. NaN when nobody has tried. */
export interface Rates {
  himTwoTries: number
  grownupRefused: number
  himWrongRefused: number
  grownupWrongRefused: number
}

export const MARKS: Rates = { himTwoTries: 0.9, grownupRefused: 0.7, himWrongRefused: 0.8, grownupWrongRefused: 0.8 }

/** A score at or above the threshold opens the box. */
export function rates(attempts: Attempt[], threshold: number): Rates {
  const opened = (who: Who, rightWords: boolean) =>
    attempts.filter(a => a.who === who && a.rightWords === rightWords).map(a => a.score >= threshold)
  const share = (results: boolean[]) => results.filter(Boolean).length / results.length

  const him = opened('him', true)
  const pairs: boolean[] = []
  for (let i = 0; i + 1 < him.length; i += 2) pairs.push(him[i] || him[i + 1])
  return {
    himTwoTries: share(pairs),
    grownupRefused: share(opened('grownup', true).map(open => !open)),
    himWrongRefused: share(opened('him', false).map(open => !open)),
    grownupWrongRefused: share(opened('grownup', false).map(open => !open)),
  }
}

/** The middle of the thresholds that meet every mark, or else the strictest that still lets him in. */
export function chooseThreshold(practice: Attempt[]): number {
  const all = Array.from({ length: 101 }, (_, threshold) => threshold)
  const passing = all.filter(threshold => meetsMarks(rates(practice, threshold)))
  if (passing.length) return Math.floor((passing[0] + passing.at(-1)!) / 2)
  return all.findLast(threshold => rates(practice, threshold).himTwoTries >= MARKS.himTwoTries) ?? 0
}

export function verdict(check: Attempt[], threshold: number): { enough: boolean; pass: boolean; rates: Rates } {
  const count = (who: Who, rightWords: boolean) =>
    check.filter(a => a.who === who && a.rightWords === rightWords).length
  const enough = count('him', true) >= 20 && count('grownup', true) >= 10
    && count('him', false) >= 5 && count('grownup', false) >= 5
  const result = rates(check, threshold)
  return { enough, pass: enough && meetsMarks(result), rates: result }
}

function meetsMarks(r: Rates): boolean {
  return (Object.keys(MARKS) as (keyof Rates)[]).every(name => r[name] >= MARKS[name])
}
