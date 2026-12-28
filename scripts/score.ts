import { readFileSync } from 'node:fs'
import { attemptOf, profileOf } from '../src/trial/evaluate'
import { fromExport } from '../src/trial/exportFile'
import { type Attempt, chooseThreshold, verdict } from '../src/trial/report'

const path = process.argv[2]
if (!path) {
  console.error('Usage: npm run score -- recordings/<file>.json')
  process.exit(1)
}
const file = fromExport(readFileSync(path, 'utf8'))
const profile = profileOf(file.clips)
if (!profile) {
  console.error('The four setup recordings are missing or do not fit together.')
  process.exit(1)
}

const attempts = file.clips
  .filter(c => c.role === 'attempt')
  .map(c => attemptOf(profile, c))
  .filter((a): a is Attempt => a !== null)
const groups = Map.groupBy(attempts, a => `${a.stage} ${a.who} ${a.rightWords ? 'right words' : 'wrong words'}`)
for (const [name, group] of groups) console.log(`${name}: ${group.map(a => a.score).join(' ')}`)

for (const [group, missed] of Map.groupBy(file.misses, m => m.group)) console.log(`${group}: not heard ${missed.length} times`)

const fresh = chooseThreshold(attempts.filter(a => a.stage === 'practice'))
const check = attempts.filter(a => a.stage === 'check')
console.log(`\nThreshold set on the phone: ${file.threshold ?? 'none'}`)
if (file.threshold !== null) console.log(verdict(check, file.threshold))
console.log(`Threshold from the practice tries now: ${fresh}`)
console.log(verdict(check, fresh))
