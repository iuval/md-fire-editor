/**
 * The slice of markdown-it the editor's parse rules use. Declared here rather
 * than imported: markdown-it ships no types, and the `@types` package that
 * happens to be installed (through tiptap-markdown) describes an older major.
 */
export interface MarkdownToken {
  type: string
  tag: string
  nesting: number
  level: number
  block: boolean
  hidden: boolean
  map: [number, number] | null
  content: string
  markup: string
  children: MarkdownToken[] | null
  attrSet(name: string, value: string): void
  attrGet(name: string): string | null
}

export interface MarkdownCoreState {
  src: string
  tokens: MarkdownToken[]
  Token: new (type: string, tag: string, nesting: number) => MarkdownToken
}

type CoreRule = (state: MarkdownCoreState) => void

export interface MarkdownIt {
  core: { ruler: { before(beforeName: string, name: string, rule: CoreRule): void; push(name: string, rule: CoreRule): void } }
  renderer: { rules: Record<string, (tokens: MarkdownToken[], index: number) => string> }
}

const registered = new WeakMap<MarkdownIt, Set<string>>()

/**
 * Registers a markdown-it rule once per parser. tiptap-markdown calls every
 * extension's `parse.setup` before *each* parse, on the same parser, so a
 * plain `ruler.push` there adds another copy of the rule on every load (and a
 * rule that strips text, like task markers, would strip it again).
 */
export function registerOnce(markdownit: MarkdownIt, name: string, register: () => void) {
  let names = registered.get(markdownit)
  if (!names) {
    names = new Set()
    registered.set(markdownit, names)
  }
  if (names.has(name)) return
  names.add(name)
  register()
}
