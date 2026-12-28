import { Tries } from '../box/lock'
import { getSettings } from '../box/store'
import { Dragon } from '../dragon/dragon'
import { stopSpeaking } from '../dragon/speak'
import { type VoiceProfile, enroll, match } from '../voice/match'
import { listen } from '../voice/microphone'
import { el } from './dom'
import { button } from './icons'
import { MIC_PROBLEMS } from './problems'
import type { Screen } from './screen'

const HOLD_MS = 1000
const tries = new Tries()

export const guard: Screen = (host, go) => {
  const leaving = new AbortController()
  let profile: VoiceProfile | null = null
  let strictness = 0
  const stage = el('button', { className: 'stage', testid: 'dragon', ariaLabel: 'Wake the dragon', onclick: () => void challenge() })
  const dragon = new Dragon(stage)
  stage.disabled = true
  host.replaceChildren(stage, shield(() => go('pin')))
  void dragon.show('guard')

  void getSettings().then(settings => {
    const fit = enroll(settings.setup!)
    if (fit.ok) profile = fit.profile
    strictness = settings.strictness
    stage.disabled = false
  })

  async function challenge() {
    if (stage.disabled) return
    stage.disabled = true
    const opened = await answer()
    if (leaving.signal.aborted) return
    if (opened) go('treasures')
    stage.disabled = false
  }

  async function answer(): Promise<boolean> {
    const heard = await listen({
      onReady: () => { stage.dataset.recording = '' },
      onLevel: level => dragon.level(Math.min(1, level * 3)),
    }, () => dragon.show('listen'), leaving.signal).catch(() => ({ kind: 'interrupted' as const }))
    delete stage.dataset.recording
    dragon.level(0)
    if (leaving.signal.aborted) return false
    if (heard.kind === 'denied' || heard.kind === 'interrupted') {
      await dragon.show('too-quiet', MIC_PROBLEMS[heard.kind])
      return false
    }
    const result = heard.kind === 'ok' && profile ? match(profile, heard.samples) : null
    if (result?.kind !== 'scored') {
      await dragon.show('too-quiet')
      return false
    }
    if (result.score >= strictness) {
      tries.hit()
      await dragon.show('match')
      return true
    }
    const advice = tries.miss()
    await dragon.show('no-match')
    if (!leaving.signal.aborted && advice === 'ask-a-grown-up') await dragon.show('no-match', 'Ask a grown-up to help you.')
    return false
  }

  return () => {
    leaving.abort()
    stopSpeaking()
  }
}

/** The grown-ups' way in. It has to be held, so that he does not land there by accident. */
function shield(onHeld: () => void): HTMLElement {
  let timer: ReturnType<typeof setTimeout> | undefined
  const release = () => {
    clearTimeout(timer)
    delete handle.dataset.held
  }
  const handle = button('shield', 'Grown-ups: hold for one second', 'shield', () => {}, { quiet: true, look: 'shield' })
  handle.onpointerdown = () => {
    handle.dataset.held = ''
    timer = setTimeout(onHeld, HOLD_MS)
  }
  handle.onpointerup = handle.onpointerleave = handle.onpointercancel = release
  handle.oncontextmenu = event => event.preventDefault()
  return handle
}
