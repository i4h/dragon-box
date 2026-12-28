import type { Screen } from './screen'
import { button } from './icons'
export const grownUps: Screen = (host, go) => host.replaceChildren(button('close', 'Open the vault', 'open-vault', () => go('treasures')))
