import { medianPitch } from '../voice/features'
import { type VoiceProfile, enroll } from '../voice/match'
import { type Recording, record } from '../voice/record'
import { attemptOf, profileOf } from './evaluate'
import { toExport } from './exportFile'
import { type Attempt, MARKS, type Who, chooseThreshold, verdict } from './report'
import { type Miss, type SavedClip, addClip, addMiss, allClips, allMisses, clearAll, getThreshold, removeClip, setThreshold } from './store'
import './style.css'

interface Group { id: string; stage: 'practice' | 'check'; who: Who; rightWords: boolean; target: number; label: string }

const GROUPS: Group[] = [
  { id: 'practice-him-right', stage: 'practice', who: 'him', rightWords: true, target: 6, label: '🧒 Him, secret words' },
  { id: 'practice-him-wrong', stage: 'practice', who: 'him', rightWords: false, target: 5, label: '🧒 Him, wrong words' },
  { id: 'practice-grownup-right', stage: 'practice', who: 'grownup', rightWords: true, target: 10, label: '🧑 Grown-up, secret words' },
  { id: 'practice-grownup-wrong', stage: 'practice', who: 'grownup', rightWords: false, target: 5, label: '🧑 Grown-up, wrong words' },
  { id: 'check-him-right', stage: 'check', who: 'him', rightWords: true, target: 20, label: '🧒 Him, secret words' },
  { id: 'check-him-wrong', stage: 'check', who: 'him', rightWords: false, target: 5, label: '🧒 Him, wrong words' },
  { id: 'check-grownup-right', stage: 'check', who: 'grownup', rightWords: true, target: 10, label: '🧑 Grown-up, secret words' },
  { id: 'check-grownup-wrong', stage: 'check', who: 'grownup', rightWords: false, target: 5, label: '🧑 Grown-up, wrong words' },
  { id: 'check-child', stage: 'check', who: 'child', rightWords: true, target: 10, label: '👧 Another child, secret words (if you like)' },
]
const PROBLEMS = {
  denied: 'The microphone is off. Please allow it and try again.',
  interrupted: 'Oops, that stopped. Try again!',
  silent: 'Louder, please!',
}

/** Tests stand in for the microphone here; other builds leave this out. */
const listen: typeof record =
  import.meta.env.MODE === 'test' && '__record' in window ? (window.__record as typeof record) : record

const page = document.querySelector<HTMLElement>('#page')!
let clips: SavedClip[] = []
let misses: Miss[] = []
let threshold: number | null = null
let profile: VoiceProfile | null = null
let attempts: Attempt[] = []
let status = ''
let busy = false

async function load() {
  clips = await allClips()
  misses = await allMisses()
  threshold = await getThreshold()
  score()
}

function score() {
  profile = profileOf(clips)
  attempts = []
  if (!profile) return
  for (const clip of clips) {
    const attempt = clip.role === 'attempt' ? attemptOf(profile, clip) : null
    if (attempt) attempts.push(attempt)
  }
}

async function missed(group: string, reason: Miss['reason']) {
  const miss: Miss = { id: crypto.randomUUID(), at: new Date().toISOString(), group, reason }
  await addMiss(miss)
  misses.push(miss)
}

async function takeRecording(group: string): Promise<Float32Array | null> {
  let result: Recording
  try {
    result = await listen({
      onReady() {
        status = 'Speak now!'
        render()
      },
      onLevel: level => page.style.setProperty('--level', String(Math.min(1, level * 3))),
    })
  } catch {
    result = { kind: 'interrupted' }
  }
  page.style.setProperty('--level', '0')
  if (result.kind !== 'ok') {
    status = PROBLEMS[result.kind]
    if (result.kind === 'silent') await missed(group, 'silent')
    return null
  }
  status = 'One moment…'
  render()
  await new Promise(resolve => setTimeout(resolve))
  if (medianPitch(result.samples) === null) {
    await missed(group, 'too-quiet')
    status = PROBLEMS.silent
    return null
  }
  return result.samples
}

const newClip = (fields: Omit<SavedClip, 'id' | 'at'>): SavedClip =>
  ({ id: crypto.randomUUID(), at: new Date().toISOString(), ...fields })

async function recordSetup() {
  const samples = await takeRecording('setup')
  if (!samples) return
  const clip = newClip({ role: 'setup', who: 'him', rightWords: true, stage: 'practice', samples })
  await addClip(clip)
  clips.push(clip)
  const setup = clips.filter(c => c.role === 'setup')
  status = 'Good!'
  if (setup.length < 4) return
  const result = enroll(setup.map(c => c.samples))
  if (!result.ok) {
    await removeClip(setup[result.redo].id)
    status = result.reason === 'too-short' ? 'Please use longer words' : "Let's do this one again"
  } else {
    status = 'The dragon knows your voice!'
  }
  await load()
}

async function recordAttempt(group: Group) {
  const samples = await takeRecording(group.id)
  if (!samples || !profile) return
  const clip = newClip({ role: 'attempt', who: group.who, rightWords: group.rightWords, stage: group.stage, samples })
  const attempt = attemptOf(profile, clip)
  if (!attempt) {
    status = PROBLEMS.silent
    return
  }
  await addClip(clip)
  clips.push(clip)
  attempts.push(attempt)
  if (group.stage === 'practice') status = `Saved. Score ${attempt.score}`
  else status = attempt.score >= threshold! ? '🐲 The box opens!' : '🔥 The box stays shut!'
}

async function undo() {
  const last = clips.at(-1)
  if (!last) return
  await removeClip(last.id)
  await load()
  status = 'Last recording removed'
}

async function setDragon() {
  threshold = chooseThreshold(attempts.filter(a => a.stage === 'practice'))
  await setThreshold(threshold)
  status = `The dragon is set (${threshold})`
}

function exportClips() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([toExport(clips, threshold, misses)], { type: 'application/json' }))
  link.download = 'dragon-voices.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

async function deleteAll() {
  if (!confirm('Delete all recordings from this phone?')) return
  await clearAll()
  await load()
  status = 'All recordings deleted'
}

async function run(action: string) {
  if (busy) return
  busy = true
  const group = GROUPS.find(g => g.id === action)
  if (group || action === 'setup') {
    status = 'Get ready…'
    render()
  }
  try {
    if (group) await recordAttempt(group)
    else if (action === 'setup') await recordSetup()
    else if (action === 'undo') await undo()
    else if (action === 'set-threshold') await setDragon()
    else if (action === 'export') exportClips()
    else if (action === 'delete') await deleteAll()
  } catch (error) {
    console.error(error)
    status = 'Something went wrong. Please try again.'
    await load().catch(() => {})
  }
  busy = false
  render()
}

function done(group: Group): number {
  return attempts.filter(a => a.stage === group.stage && a.who === group.who && a.rightWords === group.rightWords).length
}

function button(action: string, label: string, enabled = true): string {
  return `<button data-action="${action}" data-testid="${action}" ${enabled && !busy ? '' : 'disabled'}>${label}</button>`
}

function groupRow(group: Group, open: boolean): string {
  const n = done(group)
  const unheard = misses.filter(m => m.group === group.id).length
  return `<div class="row">${button(group.id, group.label, open && n < group.target)}
    <span data-testid="${group.id}-count">${n} / ${group.target}</span></div>
    ${unheard ? `<p class="missed" data-testid="${group.id}-missed">not heard: ${unheard}</p>` : ''}`
}

function render() {
  const setupCount = clips.filter(c => c.role === 'setup').length
  const practice = GROUPS.filter(g => g.stage === 'practice')
  const check = GROUPS.filter(g => g.stage === 'check')
  const checking = attempts.some(a => a.stage === 'check')
  const practised = practice.every(g => done(g) >= g.target)
  page.classList.toggle('listening', status === 'Speak now!')
  page.innerHTML = `
    <h1>🐲 Dragon voice test</h1>
    <p>The recordings stay on this phone.</p>
    <p class="status" data-testid="status" role="status">${status}</p>
    <section>
      <h2>1. Meet the dragon</h2>
      <p>Pick at least two secret words. Say them the same way four times.</p>
      <div class="row">${button('setup', '🧒 Say the secret words', setupCount < 4)}
        <span data-testid="setup-count">${setupCount} / 4</span></div>
    </section>
    <section>
      <h2>2. Practice</h2>
      <p>The grown-up uses a normal voice. For wrong words, say something different each time.</p>
      ${practice.map(g => groupRow(g, profile !== null && !checking)).join('')}
      ${button('set-threshold', '🐲 Set the dragon', practised && !checking)}
    </section>
    <section>
      <h2>3. Check</h2>
      <p>Best on another day. Short rounds are fine.</p>
      ${check.map(g => groupRow(g, profile !== null && threshold !== null)).join('')}
    </section>
    ${threshold === null ? '' : result(threshold)}
    <section>
      <h2>Recordings</h2>
      ${button('undo', '↩️ Undo the last one', clips.length > 0)}
      ${button('export', '💾 Save to a file', clips.length > 0)}
      <p>The file contains real voices. Share it with care.</p>
      ${button('delete', '🗑️ Delete everything', clips.length > 0)}
    </section>`
}

function result(limit: number): string {
  const check = attempts.filter(a => a.stage === 'check')
  const { enough, pass, rates } = verdict(check, limit)
  const percent = (share: number) => (Number.isNaN(share) ? '–' : `${Math.round(share * 100)}%`)
  const line = (label: string, share: number, mark: number) =>
    `<li>${share >= mark ? '✅' : '⬜'} ${label}: <b>${percent(share)}</b> (needs ${percent(mark)})</li>`
  const child = check.filter(a => a.who === 'child')
  const childRefused = child.filter(a => a.score < limit).length / child.length
  return `<section>
    <h2>4. Result</h2>
    <p class="verdict" data-testid="verdict">${enough ? (pass ? 'Pass' : 'Not yet') : 'More tries needed'}</p>
    <ul>
      ${line('He gets in within two tries', rates.himTwoTries, MARKS.himTwoTries)}
      ${line('Grown-up kept out', rates.grownupRefused, MARKS.grownupRefused)}
      ${line('His wrong words kept out', rates.himWrongRefused, MARKS.himWrongRefused)}
      ${line("Grown-up's wrong words kept out", rates.grownupWrongRefused, MARKS.grownupWrongRefused)}
      ${child.length ? `<li>Other child kept out: ${percent(childRefused)} (just for information)</li>` : ''}
    </ul>
  </section>`
}

page.addEventListener('click', event => {
  const action = (event.target as Element).closest<HTMLElement>('[data-action]')?.dataset.action
  if (action) void run(action)
})

await load()
void navigator.storage?.persist?.()
render()
