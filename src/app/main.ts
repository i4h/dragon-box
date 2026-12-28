import './theme.css'
import { Lock } from '../box/lock'
import { emptyOldBin, getSettings } from '../box/store'
import { stopSpeaking } from '../dragon/speak'
import { add } from './add'
import { el } from './dom'
import { hasDraft } from './draft'
import { grownUps } from './grown-ups'
import { guard } from './guard'
import { button } from './icons'
import { pin } from './pin'
import type { Go, Screen, ScreenName } from './screen'
import { setup } from './setup'
import { treasure } from './treasure'
import { treasures } from './treasures'

const SCREENS: Record<ScreenName, Screen> = { setup, guard, treasures, treasure, add, 'grown-ups': grownUps, pin }
const BEHIND_THE_LOCK: ScreenName[] = ['treasures', 'treasure', 'add', 'grown-ups']

const host = document.querySelector<HTMLElement>('#app')!
const lock = new Lock(localStorage, () => Date.now())
let current: ScreenName = 'guard'
let cleanUp: void | (() => void)

const go: Go = (name, id) => {
  cleanUp?.()
  cleanUp = undefined
  if (BEHIND_THE_LOCK.includes(name)) lock.open()
  else lock.close()
  current = name
  host.dataset.screen = name
  delete host.dataset.mood
  scrollTo(0, 0)
  cleanUp = SCREENS[name](host, go, id)
  if (document.hidden) lock.left()
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    lock.left()
    stopSpeaking()
  } else if (BEHIND_THE_LOCK.includes(current) && !lock.isOpen()) {
    go('guard')
  }
})
addEventListener('pagehide', () => lock.left())
setInterval(() => lock.touch(), 10_000)

/** Whatever goes wrong, he is never stuck: a fresh start is one tap away. */
addEventListener('unhandledrejection', ({ reason }) => {
  console.error(reason)
  cleanUp?.()
  cleanUp = undefined
  delete host.dataset.mood
  host.replaceChildren(el('div', { className: 'page' },
    el('h1', {}, 'Oops! Something went wrong.'),
    (reason as Error)?.name === 'QuotaExceededError' ? el('p', { className: 'message' }, 'The phone is full. Ask a grown-up.') : null,
    button('yes', 'Start again', 'start-again', () => location.reload(), { look: 'gold' })))
})

async function start() {
  // Tidying up can wait if the phone is too full for it.
  await emptyOldBin(new Date()).catch(console.error)
  const settings = await getSettings()
  if (!settings.pin || !settings.setup) go('setup')
  else if (!lock.isOpen()) go('guard')
  else if (hasDraft()) go('add', 'draft')
  else go('treasures')
  if (settings.setup) navigator.storage?.persist?.().catch(() => {})
}

start().catch(error => {
  console.error(error)
  host.replaceChildren(el('div', { className: 'page' }, el('h1', {}, 'Dragon Box'),
    el('p', {}, 'The phone does not let the app save anything. Private browsing may be the reason. Please open it in a normal window.')))
})
