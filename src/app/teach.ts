import { listen } from '../voice/microphone'
import { enroll } from '../voice/match'
import { medianPitch } from '../voice/features'
import { MIC_PROBLEMS } from './problems'
import { el } from './dom'
import { button } from './icons'

/** Records his secret words four times, asking again for any that do not fit. `leaving` ends it for good. */
export function teach(onDone: (setup: Float32Array[]) => void, leaving?: AbortSignal): HTMLElement {
  const setup: Float32Array[] = []
  let busy = false
  const message = el('p', { className: 'message', testid: 'message', attrs: { role: 'status' } })
  const count = el('p', { className: 'count', testid: 'teach-count' })
  const mic = button('voice', 'Say the secret words', 'teach', () => void take(), { look: 'gold' })
  const draw = () => { count.textContent = `${setup.length} / 4` }

  async function take() {
    if (busy) return
    busy = true
    mic.disabled = true
    message.textContent = 'Get ready…'
    const answer = await attempt()
    if (leaving?.aborted) return
    message.textContent = answer
    draw()
    busy = false
    mic.disabled = setup.length === 4
    if (setup.length === 4) onDone(setup)
  }

  async function attempt(): Promise<string> {
    const result = await listen({
      onReady: () => { message.textContent = 'Speak now!' },
      onLevel: level => mic.style.setProperty('--level', String(Math.min(1, level * 3))),
    }, undefined, leaving).catch(() => ({ kind: 'interrupted' as const }))
    mic.style.setProperty('--level', '0')
    if (result.kind !== 'ok') return MIC_PROBLEMS[result.kind]
    if (medianPitch(result.samples) === null) return MIC_PROBLEMS.silent
    setup.push(result.samples)
    if (setup.length < 4) return 'Good! Say it again, the same way.'
    const fit = enroll(setup)
    if (fit.ok) return 'The dragon knows your voice!'
    setup.splice(fit.redo, 1)
    return fit.reason === 'too-short' ? 'Please use longer words.' : 'One was different. Please say it once more.'
  }

  draw()
  return el('div', { className: 'teach' }, count, mic, message)
}
