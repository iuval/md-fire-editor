import { Extension } from '@tiptap/core'
import type { Editor } from '@tiptap/core'

const TAB = '\t'
/** What Tab indents code by: four columns, as spaces so it reads the same everywhere. */
const CODE_INDENT = '    '

/** Every text block the selection touches, as the position its text starts at. */
function selectedTextblocks(editor: Editor) {
  const { from, to } = editor.state.selection
  const blocks: { pos: number; text: string }[] = []
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    blocks.push({ pos: pos + 1, text: node.textContent })
    return false
  })
  return blocks
}

/**
 * Inside a single code block, where each line the selection touches starts
 * (and its text). `null` anywhere else.
 */
function selectedCodeLines(editor: Editor) {
  const { $from, $to } = editor.state.selection
  if (!$from.parent.type.spec.code || !$from.sameParent($to)) return null
  const base = $from.start()
  const lines: { pos: number; text: string }[] = []
  let pos = base
  for (const text of $from.parent.textContent.split('\n')) {
    const end = pos + text.length
    if (pos <= $to.pos && end >= $from.pos) lines.push({ pos, text })
    pos = end + 1
  }
  return lines
}

function insideListItem(editor: Editor): boolean {
  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name
    if (name === 'listItem' || name === 'taskItem') return true
  }
  return false
}

/**
 * Inserts `text` at each position, bottom-up so earlier positions stay valid.
 *
 * Always `insertText`, never `insertContent`: tiptap-markdown reads inserted
 * content as markdown, and markdown collapses a tab or a run of spaces.
 */
function insertAtEach(editor: Editor, positions: number[], text: string) {
  return editor.commands.command(({ tr }) => {
    for (const pos of [...positions].sort((a, b) => b - a)) tr.insertText(text, pos)
    return true
  })
}

function deleteAtEach(editor: Editor, ranges: { pos: number; length: number }[]) {
  const real = ranges.filter((range) => range.length > 0)
  // Nothing to outdent is still "handled": Shift+Tab must not leave the note.
  if (real.length === 0) return true
  return editor.commands.command(({ tr }) => {
    for (const range of [...real].sort((a, b) => b.pos - a.pos)) {
      tr.delete(range.pos, range.pos + range.length)
    }
    return true
  })
}

/**
 * The keys a writer expects from any text editor that the schema's own
 * extensions leave to the browser.
 *
 * Runs after every other keymap (lists nest with Tab, tables move between
 * cells), so it only decides what is left over:
 *
 * - **Tab** never moves focus out of the note. In a list item that cannot
 *   nest any deeper it does nothing; in code it indents by four spaces; in
 *   text it types a tab. With several lines selected it indents each of them.
 * - **Shift+Tab** takes one level of indentation back off the line(s), and
 *   never moves focus to the previous control either.
 * - **Mod+S** is swallowed: notes save on their own, and the browser's "Save
 *   page as…" dialog is never what someone typing in a note meant.
 *
 * Read-only notes keep the browser's Tab, so the keyboard can still move on.
 */
export const EditorKeys = Extension.create({
  name: 'editorKeys',
  // Lowest of the editor's keymaps: this is the fallback.
  priority: 10,

  addKeyboardShortcuts() {
    return {
      Tab: ({ editor }) => {
        if (!editor.isEditable) return false
        if (insideListItem(editor)) return true
        const { empty, from } = editor.state.selection
        const code = selectedCodeLines(editor)
        if (code) {
          if (empty) return insertAtEach(editor, [from], CODE_INDENT)
          return insertAtEach(editor, code.map((line) => line.pos), CODE_INDENT)
        }
        const blocks = selectedTextblocks(editor)
        if (empty || blocks.length <= 1) {
          return editor.commands.command(({ tr, state }) => {
            // At the start of a line the tab is plain text, not bold or
            // italic: markdown moves whitespace outside `**`, which would put
            // the tab at the line start unprotected (an indented code block).
            const atLineStart = state.selection.$from.parentOffset === 0
            if (atLineStart) tr.replaceSelectionWith(state.schema.text(TAB), false)
            else tr.insertText(TAB)
            return true
          })
        }
        // Blank lines stay blank, as in Obsidian: a lone tab is invisible
        // and would be written out as `&#9;`.
        return insertAtEach(editor, blocks.filter((block) => block.text).map((block) => block.pos), TAB)
      },
      'Shift-Tab': ({ editor }) => {
        if (!editor.isEditable) return false
        if (insideListItem(editor)) return true
        const code = selectedCodeLines(editor)
        if (code) {
          return deleteAtEach(
            editor,
            code.map((line) => ({
              pos: line.pos,
              length: line.text.startsWith(TAB) ? 1 : (/^ {0,4}/.exec(line.text)?.[0].length ?? 0),
            }))
          )
        }
        return deleteAtEach(
          editor,
          selectedTextblocks(editor).map((block) => ({
            pos: block.pos,
            length: block.text.startsWith(TAB) ? 1 : 0,
          }))
        )
      },
      'Mod-s': () => true,
    }
  },
})
