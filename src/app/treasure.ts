import { getSettings, remove, treasures } from '../box/store'
import { speak, stopSpeaking } from '../dragon/speak'
import { el } from './dom'
import { button } from './icons'
import type { Screen } from './screen'

export const treasure: Screen = (host, go, id) => {
  let here = true
  let url = ''

  void Promise.all([treasures(), getSettings()]).then(([all, settings]) => {
    const found = all.find(t => t.id === id)
    if (!here) return
    if (!found) return go('treasures')

    const tools = el('footer', { className: 'tools' })
    const showTools = () => tools.replaceChildren(
      ...(found.kind === 'text' ? [reader(found.text, settings.readingLanguage)] : []),
      button('bin', 'Throw away', 'bin', ask, { quiet: true }))
    const ask = () => {
      stopSpeaking()
      tools.replaceChildren(el('p', { className: 'message' }, 'Throw it away?'),
        button('yes', 'Yes', 'yes', () => void remove(found.id).then(() => go('treasures')), { quiet: true, look: 'red' }),
        button('no', 'No', 'no', showTools, { quiet: true }))
    }
    showTools()

    let content: HTMLElement
    if (found.kind === 'text') {
      content = el('p', { className: `words ${found.text.length > 120 ? 'long' : ''}`, testid: 'words' }, found.text)
    } else {
      url = URL.createObjectURL(new Blob([found.bytes], { type: found.type }))
      content = el('img', { className: 'picture', testid: 'picture', src: url, alt: 'Your picture' })
    }
    host.replaceChildren(el('div', { className: 'page single' },
      el('header', {}, button('back', 'Back', 'back', () => go('treasures'), { quiet: true })),
      content, tools))
  })

  return () => {
    here = false
    stopSpeaking()
    URL.revokeObjectURL(url)
  }
}

/** One button that starts and stops reading aloud. */
function reader(text: string, language: string): HTMLElement {
  const holder = el('div', { className: 'reader' })
  const message = el('p', { className: 'message', testid: 'message', attrs: { role: 'status' } })
  const idle = () => holder.replaceChildren(message, button('play', 'Read it to me', 'play', () => {
    message.textContent = ''
    holder.replaceChildren(button('stop', 'Stop', 'stop', () => { stopSpeaking(); idle() }, { look: 'gold' }))
    void speak(text, language).then(spoken => {
      if (!spoken) message.textContent = 'This phone has no voice for that.'
      idle()
    })
  }, { look: 'gold' }))
  idle()
  return holder
}
