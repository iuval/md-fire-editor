import { describe, expect, it } from 'vitest'
import { indentEdit, type TextEdit } from '../src/lib/textIndent'

/** Applies an edit the way the textarea would, `|` marking the selection. */
function run(marked: string, outdent = false) {
  const start = marked.indexOf('|')
  const rest = marked.slice(0, start) + marked.slice(start + 1)
  const second = rest.indexOf('|')
  const end = second === -1 ? start : second
  const value = second === -1 ? rest : rest.slice(0, second) + rest.slice(second + 1)
  const edit = indentEdit(value, start, end, outdent) as TextEdit | null
  if (!edit) return null
  const next = value.slice(0, edit.from) + edit.text + value.slice(edit.to)
  const { selectionStart: a, selectionEnd: b } = edit
  return a === b ? next.slice(0, a) + '|' + next.slice(a) : next.slice(0, a) + '|' + next.slice(a, b) + '|' + next.slice(b)
}

describe('Tab in a textarea', () => {
  it('types a tab at the caret, replacing a selection on one line', () => {
    expect(run('ab|c')).toBe('ab\t|c')
    expect(run('a|bc|d')).toBe('a\t|d')
  })

  it('indents every line a multi-line selection touches', () => {
    expect(run('u|no\ndos\ntr|es')).toBe('\tu|no\n\tdos\n\ttr|es')
  })

  it('leaves alone the line after a selection that ends on a newline', () => {
    expect(run('|uno\n|dos')).toBe('\t|uno\n|dos')
    expect(run('|uno\ndos\n|tres')).toBe('\t|uno\n\tdos\n|tres')
  })
})

describe('Shift+Tab in a textarea', () => {
  it('removes a leading tab or up to four spaces from the current line', () => {
    expect(run('uno\n\tdo|s', true)).toBe('uno\ndo|s')
    expect(run('      do|s', true)).toBe('  do|s')
  })

  it('outdents every selected line, keeping the selection on the text', () => {
    expect(run('\tu|no\n  dos\ntr|es', true)).toBe('u|no\ndos\ntr|es')
  })

  it('keeps the caret at the start of the line when it sat in the indent', () => {
    expect(run('\t|uno', true)).toBe('|uno')
  })

  it('does nothing when there is nothing to outdent', () => {
    expect(run('un|o', true)).toBeNull()
  })
})
