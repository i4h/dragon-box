import './theme.css'
import { Lock } from '../box/lock'
import { emptyOldBin, getSettings } from '../box/store'
import { stopSpeaking } from '../dragon/speak'
import { add } from './add'
import { el } from './dom'
import { hasDraft } from './draft'
import { grownUps } from './grown-ups'
import { guard } from './guard'
import { pin } from './pin'
import type { Go, Screen, ScreenName } from './screen'
import { setup } from './setup'
import { treasure } from './treasure'
import { treasures } from './treasures'

const SCREENS: Record<ScreenName, Screen> = { setup, guard, treasures, treasure, add, 'grown-ups': grownUps, pin }
const BEHIND_THE_LOCK: ScreenName[] = ['treasures', 'treasure', 'add', 'grown-ups']

const host = document.querySelector<HTMLElement>('#app')!
const lock = new Lock(sessionStorage, () => Date.now())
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

async function start() {
  await emptyOldBin(new Date())
  const settings = await getSettings()
  if (!settings.pin || !settings.setup) go('setup')
  else if (!lock.isOpen()) go('guard')
  else go(hasDraft() ? 'add' : 'treasures')
}

start().catch(error => {
  console.error(error)
  host.replaceChildren(el('div', { className: 'page' }, el('h1', {}, 'Dragon Box'),
    el('p', {}, 'The phone does not let the app save anything. Private browsing may be the reason. Please open it in a normal window.')))
})
