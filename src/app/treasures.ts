import type { Screen } from './screen'
import { button } from './icons'
export const treasures: Screen = (host, go) => host.replaceChildren(button('add', 'Add', 'add', () => go('add')))
