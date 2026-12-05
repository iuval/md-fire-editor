/**
 * Tab and Shift+Tab for a plain `<textarea>`, the way a code editor does
 * them: Tab types a tab (or indents every selected line), Shift+Tab takes one
 * level off the line(s) the selection touches.
 *
 * The result is a single replacement, so it can be applied as one native
 * `insertText` and undone with Cmd+Z like anything else typed.
 */
export interface TextEdit {
  /** Range of the current value to replace. */
  from: number
  to: number
  text: string
  /** Selection to restore afterwards. */
  selectionStart: number
  selectionEnd: number
}

const TAB = '\t'

/** One level of indentation at the start of `line`: a tab, or up to four spaces. */
const indentOf = (line: string) => (line.startsWith(TAB) ? 1 : (/^ {1,4}/.exec(line)?.[0].length ?? 0))

export function indentEdit(value: string, start: number, end: number, outdent: boolean): TextEdit | null {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  // A selection that ends right after a newline does not touch the next line.
  const lastLineEnd = end > start && value[end - 1] === '\n' ? end - 1 : end
  // Any newline in the selection (a whole line, as triple-click selects it)
  // makes Tab indent lines rather than replace the text with a tab.
  const multiline = value.slice(start, end).includes('\n')

  if (!outdent && !multiline) {
    return { from: start, to: end, text: TAB, selectionStart: start + 1, selectionEnd: start + 1 }
  }

  const nextBreak = value.indexOf('\n', lastLineEnd)
  const blockEnd = nextBreak === -1 ? value.length : nextBreak
  const lines = value.slice(lineStart, blockEnd).split('\n')

  if (!outdent) {
    return {
      from: lineStart,
      to: blockEnd,
      text: lines.map((line) => TAB + line).join('\n'),
      selectionStart: start + 1,
      selectionEnd: end + lines.length,
    }
  }

  const removed = lines.map(indentOf)
  const total = removed.reduce((sum, count) => sum + count, 0)
  if (total === 0) return null
  return {
    from: lineStart,
    to: blockEnd,
    text: lines.map((line, index) => line.slice(removed[index])).join('\n'),
    selectionStart: Math.max(lineStart, start - removed[0]),
    selectionEnd: Math.max(lineStart, end - total),
  }
}

/**
 * Applies an edit to a textarea through the browser's own typing path, so it
 * joins the native undo stack and React sees an ordinary `input` event. Where
 * `insertText` is unavailable (old engines, jsdom) it falls back to
 * `setRangeText`, which React still picks up from the `input` event.
 */
export function applyTextEdit(textarea: HTMLTextAreaElement, edit: TextEdit) {
  textarea.setSelectionRange(edit.from, edit.to)
  let typed = false
  try {
    typed = document.execCommand('insertText', false, edit.text)
  } catch {
    typed = false
  }
  if (!typed) {
    textarea.setRangeText(edit.text, edit.from, edit.to, 'end')
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  }
  textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd)
}
