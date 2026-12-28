type Props<T> = Partial<Omit<T, 'style' | 'dataset'>> & {
  testid?: string
  data?: Record<string, string>
  attrs?: Record<string, string>
}

/** Creates an element. Strings become text, never markup, so his treasures cannot break the page. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Props<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const { testid, data, attrs, ...rest } = props as Props<HTMLElement>
  const element = Object.assign(document.createElement(tag), rest)
  if (testid) element.dataset.testid = testid
  Object.assign(element.dataset, data)
  for (const [name, value] of Object.entries(attrs ?? {})) element.setAttribute(name, value)
  element.append(...children.filter(c => c !== null))
  return element
}

/** For the app's own drawings only. */
export function drawing(svg: string): Element {
  const holder = document.createElement('div')
  holder.innerHTML = svg
  return holder.firstElementChild!
}
