// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { Editor } from '@tiptap/core'
import { buildEditorExtensions } from '../src/lib/editor/extensions'
import { FirestoreAwareness } from '../src/lib/collab/awareness'
import { markdownOf } from '../src/components/CollaborativeEditor'
import { setContentOutsideHistory } from '../src/lib/editor/content'
import { escapeMarkdownText } from '../src/lib/editor/obsidianMarkdown'

const editors: Editor[] = []

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy())
  document.body.innerHTML = ''
})

function open(markdown: string) {
  const awareness = new FirestoreAwareness('n1', 'u1', { name: 'Ana', color: '#c25e00' }, new Y.Doc(), null)
  const element = document.createElement('div')
  document.body.appendChild(element)
  const editor = new Editor({
    element,
    extensions: buildEditorExtensions({ doc: new Y.Doc(), awareness, user: { name: 'Ana', color: '#c25e00' } }),
  })
  setContentOutsideHistory(editor, markdown)
  editors.push(editor)
  return editor
}

function press(editor: Editor, key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  return editor.view.someProp('handleKeyDown', (handler) => handler(editor.view, event)) ?? false
}

function caretAfter(editor: Editor, text: string) {
  let target = -1
  editor.state.doc.descendants((node, pos) => {
    if (target === -1 && node.isText && node.text?.includes(text)) {
      target = pos + node.text.indexOf(text) + text.length
    }
  })
  editor.commands.setTextSelection(target)
}

/** Types `text` the way the keyboard does, so input rules run. */
function type(editor: Editor, text: string) {
  for (const char of text) {
    const { from, to } = editor.state.selection
    const handled = editor.view.someProp('handleTextInput', (handler) =>
      handler(editor.view, from, to, char, () => editor.state.tr.insertText(char, from, to))
    )
    if (!handled) editor.view.dispatch(editor.state.tr.insertText(char, from, to))
  }
}

describe('an Obsidian note comes back as the same file', () => {
  // Each of these is opened and saved; the file must not change by a byte.
  const unchanged: Array<[string, string]> = [
    ['wikilinks and aliases', 'see [[My Note]] and [[Other|alias]]'],
    ['embeds', '![[image.png]]'],
    ['callouts', '> [!note] Title\n> **bold** body\n> - item'],
    ['footnotes', 'footnote[^1]\n\n[^1]: the note'],
    ['brackets in prose', 'arr[0] and [text] and a [x] b'],
    ['a link next to brackets', '[link](http://x) [ref]'],
    ['a wikilink in link text', '[see [[wiki]]](u)'],
    ['soft line breaks', 'para one\nsoft line'],
    ['line breaks in a quote', '> q1\n> q2'],
    ['a line break after bold', '**opcional**\n(solo esto)'],
    ['backslash and space hard breaks', 'line\\\nbreak and  \nmore'],
    ['a heading with its text right under', '# Title\ntext right under'],
    ['a list right after its intro', 'Items:\n- a\n- b'],
    ['a fence right after text', 'text\n```\ncode [x] *\n```'],
    ['extra blank lines', 'a\n\n\n\nb'],
    ['a list item over several lines', 'Items:\n- a\n- b\n  more of b'],
    ['a callout whose line starts bold', '> [!note] Title\n> **bold** body\n> - x'],
    ['blank lines inside a quote', '> one\n>\n> two'],
    ['star and plus bullets', '* star\n* list\n\n+ plus'],
    ['Windows paths', 'C:\\Users\\me'],
    ['arithmetic', '2 * 3 = 6 and a_b_c'],
    ['angle brackets and ampersands', 'a < b > c & d <div>raw</div>'],
    ['Obsidian-only syntax', '%%comment%% ==highlight== $x_1$ #tag'],
    ['tabs and runs of spaces', 'tab\tinside and a   gap'],
    ['tasks', '- [ ] task\n- [x] done'],
    ['custom task statuses', '- [/] doing\n- [-] dropped\n- [>] moved'],
    ['mixed tasks and bullets', '- a\n- [ ] b\n  - [/] nested\n- c'],
    ['numbered tasks', '1. [ ] one\n2. [X] two'],
    ['inline code in a link and in bold', '[`pricing.md`](pricing.md) and **`nordico`**'],
    ['a pipe in code in a table', '| cmd | what |\n| --- | --- |\n| `ls [a\\|b]` | list |'],
    ['a table at the end', '| a | b |\n| --- | --- |\n| [[x]] | 2 |'],
  ]

  it.each(unchanged)('%s', (_name, markdown) => {
    expect(markdownOf(open(markdown))).toBe(markdown)
  })

  it('still escapes what would otherwise change meaning', () => {
    const editor = open('x')
    editor.commands.setContent({
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: '# not a heading' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: '- not a list' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: 'a [link](u) in text, *stars* and `ticks`' }] },
      ],
    })
    expect(markdownOf(editor)).toBe('\\# not a heading\n\n\\- not a list\n\na [link\\](u) in text, \\*stars\\* and \\`ticks\\`')
  })

  it('escapes after a line break only what could start a block there', () => {
    expect(escapeMarkdownText('1024. The cap', 'break')).toBe('1024. The cap')
    expect(escapeMarkdownText('1. item', 'break')).toBe('1\\. item')
    expect(escapeMarkdownText('1. item', 'block')).toBe('1\\. item')
    expect(escapeMarkdownText('===', 'break')).toBe('\\===')
    expect(escapeMarkdownText('- x', 'break')).toBe('\\- x')
  })
})

describe('tasks, Obsidian style', () => {
  it('draws a checkbox, struck through when done', () => {
    const editor = open('- [ ] open\n- [x] done\n- plain')
    const items = editor.view.dom.querySelectorAll('li')
    expect(items[0].querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(false)
    expect(items[1].querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(true)
    expect(items[1].dataset.checked).toBe('true')
    expect(items[2].querySelector('input')).toBeNull()
  })

  it('ticks and unticks with a click', () => {
    const editor = open('- [ ] open')
    const box = editor.view.dom.querySelector<HTMLInputElement>('input[type=checkbox]')!
    box.checked = true
    box.dispatchEvent(new Event('change'))
    expect(markdownOf(editor)).toBe('- [x] open')
    const again = editor.view.dom.querySelector<HTMLInputElement>('input[type=checkbox]')!
    again.checked = false
    again.dispatchEvent(new Event('change'))
    expect(markdownOf(editor)).toBe('- [ ] open')
  })

  it('does not tick in a read-only note', () => {
    const editor = open('- [ ] open')
    editor.setEditable(false)
    const box = editor.view.dom.querySelector<HTMLInputElement>('input[type=checkbox]')!
    box.checked = true
    box.dispatchEvent(new Event('change'))
    expect(markdownOf(editor)).toBe('- [ ] open')
    expect(box.checked).toBe(false)
  })

  it('toggles with Mod+L, turning a line or a bullet into a task first', () => {
    const editor = open('plain line')
    caretAfter(editor, 'plain')
    expect(press(editor, 'l', { ctrlKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('- [ ] plain line')
    press(editor, 'l', { ctrlKey: true })
    expect(markdownOf(editor)).toBe('- [x] plain line')
    press(editor, 'l', { ctrlKey: true })
    expect(markdownOf(editor)).toBe('- [ ] plain line')

    const bullets = open('- one\n- two')
    caretAfter(bullets, 'two')
    press(bullets, 'l', { ctrlKey: true })
    expect(markdownOf(bullets)).toBe('- one\n- [ ] two')
  })

  it('becomes a task when `[ ] ` is typed at the start of an item', () => {
    const editor = open('- ')
    editor.commands.setTextSelection(3)
    type(editor, '[ ] buy milk')
    expect(markdownOf(editor)).toBe('- [ ] buy milk')
  })

  it('starts an open task on Enter, and ends the list on an empty one', () => {
    const editor = open('- [x] done')
    caretAfter(editor, 'done')
    press(editor, 'Enter')
    type(editor, 'next')
    expect(markdownOf(editor)).toBe('- [x] done\n- [ ] next')

    caretAfter(editor, 'next')
    press(editor, 'Enter')
    press(editor, 'Enter')
    expect(editor.state.doc.lastChild?.type.name).toBe('paragraph')
    expect(markdownOf(editor)).toBe('- [x] done\n- [ ] next')
  })

  it('loses its box, not its text, on Backspace at the start', () => {
    const editor = open('- [ ] keep me')
    caretAfter(editor, '')
    editor.commands.setTextSelection(3)
    expect(press(editor, 'Backspace')).toBe(true)
    expect(markdownOf(editor)).toBe('- keep me')
  })
})
