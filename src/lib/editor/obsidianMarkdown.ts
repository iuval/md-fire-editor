import { Extension, Node } from '@tiptap/core'
import Code from '@tiptap/extension-code'
import { BulletList } from '@tiptap/extension-list'
import HardBreak from '@tiptap/extension-hard-break'
import Paragraph from '@tiptap/extension-paragraph'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { registerOnce, type MarkdownCoreState, type MarkdownIt } from './markdownItRules'

/**
 * How notes are written back as markdown, tuned so that a note opened from an
 * Obsidian vault and saved again is the same file, byte for byte, wherever the
 * editor can tell what the writer meant.
 *
 * tiptap-markdown leans on prosemirror-markdown's escaping, which is built for
 * strict CommonMark and escapes anything that *might* be syntax: every `[`,
 * `]`, `*`, `_`, `\`, `<` and `&`. In a vault that rewrote `[[wikilinks]]` as
 * `\[\[wikilinks\]\]` (a dead link in Obsidian), `> [!note]` callouts,
 * `![[embeds]]`, `C:\path`, `2 * 3` and `a < b`. Here a character is escaped
 * only when leaving it bare would change what the markdown means.
 */

interface SerializerState {
  out: string
  delim?: string
  atBlockStart?: boolean
  inTable?: boolean
  text(text: string, escape?: boolean): void
  write(text?: string): void
  closeBlock(node: ProseMirrorNode): void
  renderInline(node: ProseMirrorNode): void
  renderList(node: ProseMirrorNode, delim: string, firstDelim: (index: number) => string): void
}

const ASCII_PUNCTUATION = /[!-/:-@[-`{-~]/
const WHITESPACE = /\s/
const WORD = /[\p{L}\p{N}]/u

/** CommonMark's delimiter-run rules, which decide whether `*`/`_` can open or close emphasis. */
function flanking(prev: string, next: string) {
  const prevSpace = WHITESPACE.test(prev)
  const nextSpace = WHITESPACE.test(next)
  const prevPunct = ASCII_PUNCTUATION.test(prev)
  const nextPunct = ASCII_PUNCTUATION.test(next)
  const left = !nextSpace && (!nextPunct || prevSpace || prevPunct)
  const right = !prevSpace && (!prevPunct || nextSpace || nextPunct)
  return { left, right }
}

/**
 * A run of whitespace at the start of a line, as character references when
 * markdown would read it as syntax: a tab or four spaces (an indented code
 * block, in Obsidian too), or spaces before `-`, `+`, `*` or `>`. One to three
 * plain spaces are written as they are.
 */
function protectLeadingWhitespace(run: string, rest: string): string {
  const syntax = run.includes('\t') || run.length >= 4 || /^[-+*>]/.test(rest)
  return syntax ? run.replace(/\t/g, '&#9;').replace(/ /g, '&#32;') : run
}

/**
 * Where a piece of text starts: a new block, a new line inside a paragraph
 * (after a line break), or the middle of a line.
 */
type LinePosition = 'block' | 'break' | 'inline'

/**
 * Line-start syntax: the first characters of a line that would open a block.
 * After a line break only what can interrupt a paragraph matters — a list
 * there must start at 1 and have content, and `[label]:` or `[x]` cannot.
 */
function escapeLineStart(text: string, position: 'block' | 'break'): string {
  let out = text
    // `# heading` (but not `#tag`)
    .replace(/^(#{1,6})(?=[ \t]|$)/, '\\$1')
    // `---`, `***`, `___` (a rule, or a setext heading under the line before)
    .replace(/^([-*_])(?=(?:[ \t]*\1){2,}[ \t]*$)/, '\\$1')
    // `> quote`
    .replace(/^>/, '\\>')
    // `| table |`
    .replace(/^\|/, '\\|')
  if (position === 'block') {
    out = out
      // `- item`, `+ item`, `* item`
      .replace(/^([-+*])(?=[ \t]|$)/, '\\$1')
      // `1. item`, `1) item`
      .replace(/^(\d{1,9})([.)])(?=[ \t]|$)/, '$1\\$2')
      // `[label]: url` (a link reference definition; `[^1]:` is a footnote)
      .replace(/^\[(?!\^)(?=[^\]]*\]:)/, '\\[')
      // `[x] text` at the start of a list item: a task marker
      .replace(/^\[(?=[^[\]\n]\](?:[ \t]|$))/, '\\[')
      // `===` under the line before: a setext heading (lines follow each
      // other with no blank line, so a paragraph can sit right under text)
      .replace(/^=(?==*[ \t]*$)/, '\\=')
  } else {
    out = out
      .replace(/^([-+*])(?=[ \t]+\S)/, '\\$1')
      .replace(/^1([.)])(?=[ \t]+\S)/, '1\\$1')
      // `===` under a line: a setext heading
      .replace(/^=(?==*[ \t]*$)/, '\\=')
  }
  return out
}

/** Positions of brackets in `text` that have no partner. */
function unbalancedBrackets(text: string): Set<number> {
  const open: number[] = []
  const stray = new Set<number>()
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '[') open.push(i)
    else if (text[i] === ']') {
      if (open.length > 0) open.pop()
      else stray.add(i)
    }
  }
  for (const i of open) stray.add(i)
  return stray
}

/**
 * Escapes `text` for markdown, leaving every character that is not syntax in
 * its place alone.
 *
 * `position` says whether the text begins a block, begins a line after a
 * break, or continues a line. Characters just outside this text node are unknown (another mark
 * may open there), so they are taken to be punctuation, which errs towards
 * escaping.
 */
export function escapeMarkdownText(
  text: string,
  position: LinePosition,
  { inLink = false, blockEnd = false, inTable = false }: { inLink?: boolean; blockEnd?: boolean; inTable?: boolean } = {}
): string {
  const lineStart = position !== 'inline'
  const outside = '.'
  // Inside link text, balanced brackets are allowed; only a stray one would
  // end the text early or open a nested link.
  const unbalanced = inLink ? unbalancedBrackets(text) : new Set<number>()
  let out = ''
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    const prev = i > 0 ? text[i - 1] : lineStart ? ' ' : outside
    // The end of the block reads as whitespace (and ends any escape).
    const next = i + 1 < text.length ? text[i + 1] : blockEnd ? ' ' : outside
    switch (c) {
      case '\\':
        // `C:\path` stays; `\*` must not become an escaped star.
        out += ASCII_PUNCTUATION.test(next) ? '\\\\' : '\\'
        break
      case '`':
        out += '\\`'
        break
      case '*': {
        const { left, right } = flanking(prev, next)
        out += left || right ? '\\*' : '*'
        break
      }
      case '_': {
        const { left, right } = flanking(prev, next)
        const intraword = WORD.test(prev) && WORD.test(next)
        out += (left || right) && !intraword ? '\\_' : '_'
        break
      }
      case '~':
        // Only `~~` is strikethrough.
        out += prev === '~' || next === '~' ? '\\~' : '~'
        break
      case '[':
        out += unbalanced.has(i) ? '\\[' : '['
        break
      case ']':
        // `[text](url)` is the only bracket syntax that needs no definition:
        // wikilinks, embeds, callouts and footnotes are left as written.
        out += unbalanced.has(i) || (!inLink && next === '(') ? '\\]' : ']'
        break
      case '<':
        // `<https://…>` and `<me@x.com>` are links; any other `<` is text.
        out += /^<(?:[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*|[^\s<>@]+@[^\s<>@]+)>/.test(text.slice(i))
          ? '&lt;'
          : '<'
        break
      case '|':
        // A bare pipe ends a table cell.
        out += inTable ? '\\|' : '|'
        break
      case '&':
        // `&amp;`, `&#9;`: a character reference would be decoded on load.
        out += /^&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});/.test(text.slice(i))
          ? '&amp;'
          : '&'
        break
      default:
        out += c
    }
  }
  return position === 'inline' ? out : escapeLineStart(out, position)
}

/**
 * StarterKit's text node, written with {@link escapeMarkdownText}, and with
 * whitespace at the start of a line kept from turning into an indented code
 * block or a list.
 */
export const MarkdownSafeText = Node.create({
  name: 'text',
  group: 'inline',

  addStorage() {
    return {
      markdown: {
        serialize(state: SerializerState, node: ProseMirrorNode, parent: ProseMirrorNode, index: number) {
          const text = node.text ?? ''
          const inTable = Boolean(state.inTable)
          // A table cell is never the start of a line in the source.
          const position: LinePosition = inTable
            ? 'inline'
            : state.atBlockStart
              ? 'block'
              : state.out.endsWith(`\n${state.delim ?? ''}`) || state.out.endsWith('\n')
                ? 'break'
                : 'inline'
          const options = {
            inLink: node.marks.some((mark) => mark.type.name === 'link'),
            blockEnd: index === parent.childCount - 1,
            inTable,
          }
          if (position === 'inline') {
            state.text(escapeMarkdownText(text, 'inline', options), false)
            return
          }
          const run = /^[ \t]*/.exec(text)?.[0] ?? ''
          const rest = text.slice(run.length)
          const lead = protectLeadingWhitespace(run, rest)
          // Written as references, the run puts `&` first on the line, so
          // nothing after it can open a block any more.
          const encoded = lead !== run
          state.text(lead + escapeMarkdownText(rest, encoded ? 'inline' : position, options), false)
        },
      },
    }
  },
})

/**
 * Line breaks inside a paragraph. Most lines are paragraphs of their own (see
 * {@link splitSoftBreaks}); a break stays a node only inside inline markup
 * (`**bold⏎still bold**`), where it is the plain newline Obsidian wrote, and
 * where the file spelled it out as `\` or two trailing spaces.
 */
export const ObsidianHardBreak = HardBreak.extend({
  addAttributes() {
    return {
      soft: {
        // A break typed in the editor is the newline Obsidian would write.
        default: true,
        parseHTML: (element: HTMLElement) => element.hasAttribute('data-soft'),
        renderHTML: (attributes: { soft: boolean }) => (attributes.soft ? { 'data-soft': '' } : {}),
      },
      // A hard break written as trailing spaces keeps them (`null`: a `\`).
      spaces: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const spaces = Number(element.getAttribute('data-spaces'))
          return Number.isInteger(spaces) && spaces >= 2 ? spaces : null
        },
        renderHTML: (attributes: { spaces: number | null }) =>
          attributes.spaces ? { 'data-spaces': String(attributes.spaces) } : {},
      },
    }
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      // Obsidian has no separate "line break" key: Shift+Enter is a new line,
      // like Enter (in a list item, a new line of the same item).
      'Shift-Enter': () =>
        this.editor.commands.first(({ commands }) => [
          () => commands.newlineInCode(),
          () => commands.splitBlock(),
        ]),
    }
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: SerializerState, node: ProseMirrorNode, parent: ProseMirrorNode, index: number) {
          // A break with nothing after it on the line is dropped, as before.
          let contentAfter = false
          for (let i = index + 1; i < parent.childCount; i += 1) {
            if (parent.child(i).type !== node.type) contentAfter = true
          }
          if (!contentAfter) return
          if (state.inTable) {
            state.write('<br>')
            return
          }
          const before = index > 0 ? parent.child(index - 1) : null
          const after = parent.child(index + 1)
          const alone = before?.type !== node.type && after.type !== node.type
          if (alone && node.attrs.soft) state.write('\n')
          else if (alone && node.attrs.spaces) state.write(`${' '.repeat(node.attrs.spaces)}\n`)
          else state.write('\\\n')
          // Write the next line's prefix (`> `, a list's indent) now. Left to
          // the next write, it lands after tiptap-markdown has recorded where
          // a following `**` starts, and its trimming then eats the prefix:
          // `> a⏎> **b**` came back as `> a⏎****b**`.
          state.write()
        },
        parse: {
          setup(markdownit: MarkdownIt) {
            registerOnce(markdownit, 'obsidian_break_markup', () => {
              markdownit.core.ruler.push('obsidian_break_markup', breakMarkup)
              // After `breakMarkup`, which reads the paragraph's lines whole.
              markdownit.core.ruler.push('obsidian_split_soft_breaks', splitSoftBreaks)
              // A soft break is drawn as a line break, as Obsidian draws it. As
              // a tag rather than a newline: tiptap-markdown strips the newline
              // that follows any inline element (`**bold**⏎text` lost it).
              markdownit.renderer.rules.softbreak = () => '<br data-soft="">'
              // Same output as tiptap-markdown's patched rule (no newline after
              // the tag), plus the attribute.
              markdownit.renderer.rules.hardbreak = (tokens, index) => {
                const spaces = tokens[index].attrGet('data-spaces')
                return spaces ? `<br data-spaces="${spaces}">` : '<br>'
              }
            })
          },
        },
      },
    }
  },
})

/**
 * Markdown-it rule: notes which hard breaks were written as trailing spaces
 * rather than `\`. Each line ending of a paragraph is one soft or hard break
 * token, in order; when the counts disagree (a code span over two lines) the
 * break keeps the default.
 */
function breakMarkup(state: MarkdownCoreState) {
  for (const token of state.tokens) {
    if (token.type !== 'inline' || !token.children) continue
    const lines = token.content.split('\n')
    const breaks = token.children.filter((child) => child.type === 'softbreak' || child.type === 'hardbreak')
    if (breaks.length !== lines.length - 1) continue
    breaks.forEach((child, line) => {
      if (child.type !== 'hardbreak') return
      const spaces = / {2,}$/.exec(lines[line])?.[0].length
      if (spaces && !lines[line].endsWith('\\')) child.attrSet('data-spaces', String(spaces))
    })
  }
}

/** A paragraph with no content: a blank line of the file. */
export const isBlankParagraph = (node: ProseMirrorNode | null | undefined) =>
  !!node && node.type.name === 'paragraph' && node.childCount === 0

/** Containers whose children are lines of text (not list items or table rows). */
const FLOW_CONTAINERS = new Set(['blockquote_open', 'list_item_open'])

/**
 * Markdown-it rule: every blank line between two blocks becomes an empty
 * paragraph — Obsidian's line model, where a blank line is a line like any
 * other. Between list items blank lines only make the list loose, so they
 * stay out.
 */
function blankLines(state: MarkdownCoreState) {
  const tokens = state.tokens
  const lines = state.src.split('\n')
  // Inside a quote a blank line is a bare `>`.
  const isBlankLine = (line: number) => /^[ \t>]*$/.test(lines[line] ?? '')
  const result: typeof tokens = []
  // Last line with content of the previous block, per nesting level.
  const previousEnd = new Map<number, number>()
  const containers: string[] = []
  for (const token of tokens) {
    if (token.map && token.nesting !== -1) {
      const level = token.level
      const end = previousEnd.get(level)
      const container = containers[containers.length - 1]
      if (end !== undefined && (container === undefined || FLOW_CONTAINERS.has(container))) {
        for (let blank = token.map[0] - end; blank > 0; blank -= 1) {
          const open = new state.Token('paragraph_open', 'p', 1)
          const inline = new state.Token('inline', '', 0)
          inline.content = ''
          inline.children = []
          const close = new state.Token('paragraph_close', 'p', -1)
          for (const made of [open, inline, close]) {
            made.level = level + (made === inline ? 1 : 0)
            made.block = true
          }
          result.push(open, inline, close)
        }
      }
      // A list's range takes in the blank line after it: count from the
      // block's last line with content.
      let last = token.map[1]
      while (last > token.map[0] + 1 && isBlankLine(last - 1)) last -= 1
      previousEnd.set(level, last)
      // A container starts its children afresh.
      if (token.nesting === 1) previousEnd.delete(level + 1)
    }
    if (token.nesting === 1) containers.push(token.type)
    else if (token.nesting === -1) containers.pop()
    result.push(token)
  }
  state.tokens = result
}

/**
 * Markdown-it rule: a paragraph's soft line breaks split it into one
 * paragraph per line, so each line of the file is a line of the editor (and
 * `# `, `- ` or `> ` typed at the start of any line works, as in Obsidian).
 * A break inside bold, a link or other inline markup stays a line break
 * within its paragraph: splitting there would cut the markup in two.
 */
function splitSoftBreaks(state: MarkdownCoreState) {
  const tokens = state.tokens
  // A tight list is told apart by its paragraphs having no `<p>`; once a
  // multi-line item is split into paragraphs that tell is gone, so say it.
  tokens.forEach((token, index) => {
    if (token.type !== 'bullet_list_open' && token.type !== 'ordered_list_open') return
    for (let j = index + 1; j < tokens.length && tokens[j].level > token.level; j += 1) {
      if (tokens[j].type === 'paragraph_open' && tokens[j].level === token.level + 2 && tokens[j].hidden) {
        token.attrSet('data-tight', 'true')
        return
      }
    }
  })
  const result: typeof tokens = []
  for (let i = 0; i < tokens.length; i += 1) {
    const open = tokens[i]
    const inline = tokens[i + 1]
    const close = tokens[i + 2]
    if (open.type !== 'paragraph_open' || inline?.type !== 'inline' || !inline.children) {
      result.push(open)
      continue
    }
    const segments: (typeof inline.children)[] = [[]]
    let depth = 0
    for (const child of inline.children) {
      if (child.type === 'softbreak' && depth === 0) {
        segments.push([])
        continue
      }
      depth += child.nesting
      segments[segments.length - 1].push(child)
    }
    if (segments.length === 1) {
      result.push(open)
      continue
    }
    for (const children of segments) {
      const lineOpen = new state.Token('paragraph_open', 'p', 1)
      const lineInline = new state.Token('inline', '', 0)
      const lineClose = new state.Token('paragraph_close', 'p', -1)
      lineInline.children = children
      lineInline.content = ''
      for (const made of [lineOpen, lineInline, lineClose]) {
        made.level = made === lineInline ? inline.level : open.level
        made.block = true
      }
      result.push(lineOpen, lineInline, lineClose)
    }
    i += 2
    void close
  }
  state.tokens = result
}

/**
 * Paragraphs are lines. A paragraph with text writes its line; an empty one
 * writes nothing itself — the next block counts it as a blank line (see
 * {@link LineLayout}).
 */
export const ObsidianParagraph = Paragraph.extend({
  addStorage() {
    return {
      markdown: {
        serialize(state: SerializerState, node: ProseMirrorNode) {
          if (node.childCount === 0) return
          state.renderInline(node)
          state.closeBlock(node)
        },
        parse: {
          setup(markdownit: MarkdownIt) {
            registerOnce(markdownit, 'obsidian_blank_lines', () =>
              markdownit.core.ruler.before('inline', 'obsidian_blank_lines', blankLines)
            )
          },
        },
      },
    }
  },
})

/** Markdown-it rule: remember which bullet (`-`, `*`, `+`) each list was written with. */
function bulletMarkers(state: MarkdownCoreState) {
  for (const token of state.tokens) {
    if (token.type === 'bullet_list_open' && token.markup) token.attrSet('data-marker', token.markup)
  }
}

/** Bullet lists keep the marker they were written with. */
export const ObsidianBulletList = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      marker: {
        default: '-',
        parseHTML: (element: HTMLElement) => {
          const marker = element.getAttribute('data-marker')
          return marker === '*' || marker === '+' ? marker : '-'
        },
        renderHTML: (attributes: { marker: string }) =>
          attributes.marker === '-' ? {} : { 'data-marker': attributes.marker },
      },
    }
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: SerializerState & { closed?: ProseMirrorNode | null; flushClose(size?: number): void }, node: ProseMirrorNode) {
          // Two lists in a row get an extra blank line so they do not merge;
          // with different bullets they cannot merge, so the usual one does.
          const previous = state.closed
          if (previous && previous.type === node.type && previous.attrs.marker !== node.attrs.marker) {
            state.flushClose(2)
          }
          state.renderList(node, '  ', () => `${node.attrs.marker ?? '-'} `)
        },
        parse: {
          setup(markdownit: MarkdownIt) {
            registerOnce(markdownit, 'obsidian_bullet_markers', () =>
              markdownit.core.ruler.push('obsidian_bullet_markers', bulletMarkers)
            )
          },
        },
      },
    }
  },
})

/**
 * Inline code is written verbatim, so a `|` in it would end its table cell;
 * GFM reads `\|` there as a pipe. Applied to each written table row.
 */
function escapePipesInCode(table: string): string {
  return table
    .split('\n')
    .map((row) => {
      let out = ''
      let fence = ''
      for (let i = 0; i < row.length; i += 1) {
        if (row[i] === '\\' && !fence) {
          out += row.slice(i, i + 2)
          i += 1
          continue
        }
        if (row[i] === '`') {
          const run = /^`+/.exec(row.slice(i))![0]
          if (!fence) fence = run
          else if (run === fence) fence = ''
          out += run
          i += run.length - 1
          continue
        }
        out += row[i] === '|' && fence && row[i - 1] !== '\\' ? '\\|' : row[i]
      }
      return out
    })
    .join('\n')
}

type FlushingState = SerializerState & { closed?: ProseMirrorNode | null; flushClose(size?: number): void }
type NodeSerializer = (state: FlushingState, node: ProseMirrorNode, parent: ProseMirrorNode, index: number) => void

const LISTS = new Set(['bulletList', 'orderedList'])

/**
 * Whether markdown needs a blank line between two blocks to keep them apart.
 * Text right under a list or a quote would join it (a lazy continuation),
 * anything under a table becomes a row, and `---` under text turns the text
 * into a heading.
 */
function needsBlankLine(previous: ProseMirrorNode, next: ProseMirrorNode): boolean {
  const before = previous.type.name
  const after = next.type.name
  if (before === 'table') return true
  if ((LISTS.has(before) || before === 'blockquote') && after === 'paragraph') return true
  if (before === 'blockquote' && after === 'blockquote') return true
  if (before === 'paragraph' && after === 'horizontalRule') return true
  return false
}

/**
 * Obsidian's line model for the whole document: blocks are written one line
 * after another, each empty paragraph before a block is one blank line, and a
 * blank line is added only where markdown needs it to keep two blocks apart.
 *
 * markdown separates every block with a blank line; Obsidian writes exactly
 * the lines the writer typed. Enter is a new line (a single newline), Enter on
 * an empty line a blank line — which is also what starts a new paragraph.
 */
export const LineLayout = Extension.create({
  name: 'lineLayout',
  // After tiptap-markdown (50), whose serializer this wraps.
  priority: 40,

  onBeforeCreate() {
    const storage = this.editor.storage as unknown as { markdown?: { serializer?: object } }
    const serializer = storage.markdown?.serializer
    if (!serializer) return
    const getNodes = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(serializer), 'nodes')?.get
    if (!getNodes) return
    // A table ends its last row with a newline; at the end of the note that
    // was one more line than the file had.
    const target = serializer as { serialize(content: ProseMirrorNode): string }
    const serialize = target.serialize.bind(serializer)
    target.serialize = (content) => serialize(content).replace(/\n+$/, '')
    Object.defineProperty(serializer, 'nodes', {
      configurable: true,
      get() {
        const nodes = getNodes.call(this) as Record<string, NodeSerializer>
        const wrapped: Record<string, NodeSerializer> = {}
        for (const [name, serializeNode] of Object.entries(nodes)) {
          wrapped[name] = (state, node, parent, index) => {
            const flow = node.isBlock && parent && !LISTS.has(parent.type.name) && !parent.type.name.startsWith('table')
            if (flow && !isBlankParagraph(node)) {
              let blanks = 0
              let previousIndex = index - 1
              while (previousIndex >= 0 && isBlankParagraph(parent.child(previousIndex))) {
                blanks += 1
                previousIndex -= 1
              }
              const previous = previousIndex >= 0 ? parent.child(previousIndex) : null
              // Two lists of one kind in a row: the list serializer separates
              // them itself, so they do not merge into one.
              const sameList = previous && LISTS.has(name) && previous.type === node.type && blanks === 0
              if (previous && state.closed && !sameList) {
                state.flushClose(1 + Math.max(blanks, needsBlankLine(previous, node) ? 1 : 0))
                // Write the line's prefix (`> `, a list's indent) now. Left to
                // the first write, it lands after tiptap-markdown has recorded
                // where a leading `**` starts, and its trimming eats the
                // prefix: `> a⏎> **b**` came back as `> a⏎****b**`.
                state.write()
              }
            }
            if (name !== 'table') {
              serializeNode(state, node, parent, index)
              return
            }
            const start = state.out.length
            serializeNode(state, node, parent, index)
            state.out = state.out.slice(0, start) + escapePipesInCode(state.out.slice(start))
          }
        }
        return wrapped
      },
    })
  },
})

/**
 * Inline code that can sit inside a link or bold text. Tiptap's code mark
 * excludes every other mark, so ``[`file.md`](file.md)`` lost its link and
 * ``**`name`**`` its bold on load — markdown and Obsidian allow both.
 */
export const LinkableCode = Code.extend({
  excludes: 'code',
})
