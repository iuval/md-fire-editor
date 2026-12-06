// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { Editor } from '@tiptap/core'
import { buildEditorExtensions } from '../src/lib/editor/extensions'
import { FirestoreAwareness } from '../src/lib/collab/awareness'
import { markdownOf } from '../src/components/CollaborativeEditor'
import { setContentOutsideHistory } from '../src/lib/editor/content'

const editors: Editor[] = []

afterEach(() => {
  editors.splice(0).forEach((editor) => editor.destroy())
  document.body.innerHTML = ''
})

/** The app's exact schema and keymaps, seeded the way the component seeds. */
function open(markdown: string) {
  const doc = new Y.Doc()
  const awareness = new FirestoreAwareness('n1', 'u1', { name: 'Ana', color: '#c25e00' }, new Y.Doc(), null)
  const element = document.createElement('div')
  document.body.appendChild(element)
  const editor = new Editor({
    element,
    extensions: buildEditorExtensions({ doc, awareness, user: { name: 'Ana', color: '#c25e00' } }),
  })
  setContentOutsideHistory(editor, markdown)
  editors.push(editor)
  return editor
}

/** What ProseMirror does with a keydown before the browser gets it. */
function press(editor: Editor, key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  return editor.view.someProp('handleKeyDown', (handler) => handler(editor.view, event)) ?? false
}

/** Caret at the end of the first text block containing `text`. */
function caretAfter(editor: Editor, text: string) {
  let target = -1
  editor.state.doc.descendants((node, pos) => {
    if (target === -1 && node.isText && node.text?.includes(text)) {
      target = pos + node.text.indexOf(text) + text.length
    }
  })
  editor.commands.setTextSelection(target)
}

describe('Tab never leaves the note', () => {
  it('types a tab in a paragraph, and Shift+Tab takes it back', () => {
    const editor = open('hola mundo')
    caretAfter(editor, 'hola')
    expect(press(editor, 'Tab')).toBe(true)
    expect(editor.state.doc.textContent).toBe('hola\t mundo')
    caretAfter(editor, 'mundo')
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true)
    // Nothing to remove at the start of the line: still handled, so focus stays.
    expect(editor.state.doc.textContent).toBe('hola\t mundo')
  })

  it('indents and outdents every selected line', () => {
    const editor = open('uno\n\ndos\n\ntres')
    editor.commands.setTextSelection({ from: 2, to: editor.state.doc.content.size - 2 })
    expect(press(editor, 'Tab')).toBe(true)
    const lines = () => editor.state.doc.content.content.map((node) => node.textContent)
    // The blank line between them (an empty paragraph) stays blank.
    expect(lines()).toEqual(['\tuno', '', '\tdos', '', '\ttres'])
    editor.commands.setTextSelection({ from: 2, to: editor.state.doc.content.size - 2 })
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true)
    expect(lines()).toEqual(['uno', '', 'dos', '', 'tres'])
  })

  it('nests and un-nests list items, and keeps focus on the first item', () => {
    const editor = open('- uno\n- dos')
    caretAfter(editor, 'uno')
    expect(press(editor, 'Tab')).toBe(true)
    expect(markdownOf(editor)).toBe('- uno\n- dos')

    caretAfter(editor, 'dos')
    expect(press(editor, 'Tab')).toBe(true)
    expect(markdownOf(editor)).toBe('- uno\n  - dos')
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('- uno\n- dos')
  })

  it('indents code by four spaces, line by line', () => {
    const editor = open('```\nuno\ndos\n```')
    caretAfter(editor, 'uno')
    expect(press(editor, 'Tab')).toBe(true)
    expect(markdownOf(editor)).toBe('```\nuno    \ndos\n```')

    const block = editor.state.doc.firstChild!
    editor.commands.setTextSelection({ from: 1, to: block.nodeSize - 1 })
    expect(press(editor, 'Tab')).toBe(true)
    expect(markdownOf(editor)).toBe('```\n    uno    \n    dos\n```')
    expect(press(editor, 'Tab', { shiftKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('```\nuno    \ndos\n```')
  })

  it('moves between table cells', () => {
    const editor = open('| a | b |\n| --- | --- |\n| 1 | 2 |')
    caretAfter(editor, 'a')
    expect(press(editor, 'Tab')).toBe(true)
    expect(editor.state.selection.$from.parent.textContent).toBe('b')
  })

  it('leaves Tab to the browser when the note is read-only', () => {
    const editor = open('hola')
    editor.setEditable(false)
    expect(press(editor, 'Tab')).toBe(false)
  })
})

describe('the rest of the keyboard', () => {
  it('makes a new line on Enter and a blank line on Enter twice, as Obsidian', () => {
    const editor = open('hola mundo')
    caretAfter(editor, 'hola')
    expect(press(editor, 'Enter')).toBe(true)
    expect(editor.state.doc.childCount).toBe(2)
    // One leading space is harmless in markdown, so it is written as is.
    expect(markdownOf(editor)).toBe('hola\n mundo')
    caretAfter(editor, 'mun')
    expect(press(editor, 'Enter', { shiftKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('hola\n mun\ndo')

    const twice = open('uno dos')
    caretAfter(twice, 'uno ')
    press(twice, 'Enter')
    press(twice, 'Enter')
    expect(markdownOf(twice)).toBe('uno \n\ndos')
    expect(markdownOf(open('uno\n\ndos'))).toBe('uno\n\ndos')
  })

  it('formats with the usual shortcuts', () => {
    const editor = open('hola')
    editor.commands.selectAll()
    expect(press(editor, 'b', { ctrlKey: true })).toBe(true)
    expect(press(editor, 'i', { ctrlKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('***hola***')
  })

  it('swallows Mod+S so the browser does not offer to save the page', () => {
    const editor = open('hola')
    expect(press(editor, 's', { ctrlKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('hola')
  })

  it('undoes and redoes typing, but never past the loaded note', () => {
    const editor = open('# Nota\n\ntexto')
    caretAfter(editor, 'texto')
    editor.commands.command(({ tr }) => !!tr.insertText(' nuevo'))
    expect(press(editor, 'z', { ctrlKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('# Nota\n\ntexto')
    // A second undo has nothing of ours left: the note must not empty out.
    press(editor, 'z', { ctrlKey: true })
    expect(markdownOf(editor)).toBe('# Nota\n\ntexto')
    expect(press(editor, 'z', { ctrlKey: true, shiftKey: true })).toBe(true)
    expect(markdownOf(editor)).toBe('# Nota\n\ntexto nuevo')
  })
})

describe('what Tab types survives as markdown', () => {
  it('writes a leading tab as a reference, not an indented code block', () => {
    const editor = open('hola')
    editor.commands.setTextSelection(1)
    press(editor, 'Tab')
    expect(markdownOf(editor)).toBe('&#9;hola')
    // Read back, it is the same paragraph, tab included.
    const reread = open(markdownOf(editor))
    expect(reread.state.doc.firstChild?.type.name).toBe('paragraph')
    expect(reread.state.doc.textContent).toBe('\thola')
  })

  it('keeps a tab in the middle of a line as is', () => {
    const editor = open('a')
    caretAfter(editor, 'a')
    press(editor, 'Tab')
    editor.commands.command(({ tr }) => !!tr.insertText('b'))
    expect(markdownOf(editor)).toBe('a\tb')
  })

  it('keeps indented text inside a list item from becoming a nested list', () => {
    const editor = open('- uno')
    caretAfter(editor, 'uno')
    editor.chain().setTextSelection(3).command(({ tr }) => !!tr.insertText('   - ')).run()
    expect(markdownOf(editor)).toBe('- &#32;&#32;&#32;- uno')
  })
})

describe('loading a note keeps its whitespace', () => {
  it('keeps runs of spaces and tabs inside a line', () => {
    const editor = open('a   b\tc')
    expect(editor.state.doc.textContent).toBe('a   b\tc')
    expect(markdownOf(editor)).toBe('a   b\tc')
  })

  it('keeps a single newline as a line break, the way Obsidian shows it', () => {
    const markdown = 'una línea\nsigue acá\n\n> cita\n> larga'
    const editor = open(markdown)
    // Each line is its own paragraph, the blank line an empty one.
    const lines = editor.state.doc.content.content.map((node) => [node.type.name, node.textContent])
    expect(lines.slice(0, 3)).toEqual([['paragraph', 'una línea'], ['paragraph', 'sigue acá'], ['paragraph', '']])
    expect(markdownOf(editor)).toBe(markdown)
  })

  it('adds no blank to a list item that holds a nested list', () => {
    const markdown = '- uno\n- dos\n  - tres\n\n1. a\n2. b'
    expect(markdownOf(open(markdown))).toBe(markdown)
  })

  it('keeps code, tables and hard breaks as they were', () => {
    const markdown =
      '```js\n  const a  = 1\n\tb()\n```\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nlínea\\\nnueva'
    expect(markdownOf(open(markdown))).toBe(markdown)
  })
})
