import { InputRule, type Editor } from '@tiptap/core'
import { ListItem } from '@tiptap/extension-list'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { registerOnce, type MarkdownCoreState, type MarkdownIt } from './markdownItRules'

/**
 * `[ ]`, `[x]`, `[-]`, `[/]`…: one character between brackets at the start of
 * a list item, then a space or the end of the line. Obsidian reads any single
 * character there as a task, and themes style each one (`data-task="-"`).
 */
const TASK_MARKER = /^\[([^[\]\n\r])\](?:[ \t]+|$)/

/** A space is the only open status; every other character counts as done. */
export const isDone = (task: string | null) => task !== null && task !== ' '

/**
 * Markdown-it rule: lifts the `[c] ` off the first line of a list item into a
 * `data-task` attribute on its `<li>`. It runs before inline parsing, so the
 * brackets are never seen as text (they used to come back as `\[ \]`, which
 * rewrote every checklist an Obsidian vault was imported with).
 */
function taskMarkers(state: MarkdownCoreState) {
  const tokens = state.tokens
  for (let i = 2; i < tokens.length; i += 1) {
    const inline = tokens[i]
    if (inline.type !== 'inline') continue
    if (tokens[i - 1].type !== 'paragraph_open' || tokens[i - 2].type !== 'list_item_open') continue
    const match = TASK_MARKER.exec(inline.content)
    if (!match) continue
    inline.content = inline.content.slice(match[0].length)
    tokens[i - 2].attrSet('data-task', match[1])
  }
}

interface SerializerState {
  write(text: string): void
  renderContent(node: ProseMirrorNode): void
}

/** The list item the selection's start sits in, with its position. */
function enclosingListItem(editor: Editor) {
  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const node = $from.node(depth)
    if (node.type.name === 'listItem') return { node, pos: $from.before(depth), depth }
  }
  return null
}

/** Every list item whose first line the selection touches. */
function selectedListItems(editor: Editor) {
  const { from, to } = editor.state.selection
  const items: { node: ProseMirrorNode; pos: number }[] = []
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name !== 'listItem') return true
    const firstLineEnd = pos + 1 + (node.firstChild?.nodeSize ?? 0)
    if (firstLineEnd >= from) items.push({ node, pos })
    return true
  })
  return items
}

const setTask = (editor: Editor, items: { node: ProseMirrorNode; pos: number }[], next: (task: string | null) => string | null) =>
  editor.commands.command(({ tr }) => {
    for (const { node, pos } of items) tr.setNodeMarkup(pos, undefined, { ...node.attrs, task: next(node.attrs.task) })
    return true
  })

/**
 * StarterKit's list item, made into Obsidian's: any item of a bullet or
 * numbered list can be a task, so a list may mix tasks and plain items, and
 * `- [/] doing` keeps its `/`.
 *
 * - Click the box (or Mod+L, Obsidian's "Toggle checkbox status") to tick it.
 *   Mod+L on a plain item makes it a task, and on a paragraph a task list.
 * - Typing `[ ] ` or `[x] ` at the start of an item turns it into a task.
 * - Enter on a task starts an open task; Enter on an empty one ends the list.
 * - Backspace at the start of a task takes the box away, leaving the item.
 */
export const ObsidianListItem = ListItem.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      task: {
        default: null,
        // Never inherited on split: Enter decides, below.
        keepOnSplit: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('data-task'),
        renderHTML: (attributes: { task: string | null }) =>
          attributes.task === null
            ? {}
            : { 'data-task': attributes.task, 'data-checked': String(isDone(attributes.task)) },
      },
    }
  },

  addStorage() {
    return {
      markdown: {
        serialize(state: SerializerState, node: ProseMirrorNode) {
          if (node.attrs.task !== null) state.write(`[${node.attrs.task}] `)
          state.renderContent(node)
        },
        parse: {
          setup(markdownit: MarkdownIt) {
            registerOnce(markdownit, 'obsidian_tasks', () =>
              markdownit.core.ruler.before('inline', 'obsidian_tasks', taskMarkers)
            )
          },
        },
      },
    }
  },

  addKeyboardShortcuts() {
    return {
      ...this.parent?.(),
      Enter: () => {
        const item = enclosingListItem(this.editor)
        if (item && item.node.attrs.task !== null && item.node.textContent.length > 0) {
          return this.editor.commands.splitListItem(this.name, { task: ' ' })
        }
        return this.editor.commands.splitListItem(this.name)
      },
      Backspace: () => {
        const { selection } = this.editor.state
        const item = enclosingListItem(this.editor)
        if (!item || item.node.attrs.task === null || !selection.empty) return false
        const { $from } = selection
        // Only at the very start of the item's first line.
        if ($from.parentOffset !== 0 || $from.index(item.depth) !== 0) return false
        return setTask(this.editor, [item], () => null)
      },
      'Mod-l': () => {
        if (!this.editor.isEditable) return false
        const items = selectedListItems(this.editor)
        if (items.length > 0) return setTask(this.editor, items, (task) => (task === ' ' ? 'x' : ' '))
        if (this.editor.state.selection.$from.parent.type.name !== 'paragraph') return true
        if (!this.editor.commands.toggleBulletList()) return true
        return setTask(this.editor, selectedListItems(this.editor), () => ' ')
      },
    }
  },

  addInputRules() {
    return [
      new InputRule({
        find: /^\[([ xX])\]\s$/,
        handler: ({ state, range, match }) => {
          const $start = state.doc.resolve(range.from)
          const depth = $start.depth - 1
          if (depth < 1 || $start.node(depth).type.name !== this.name) return null
          if ($start.index(depth) !== 0 || $start.node(depth).attrs.task !== null) return null
          const itemPos = $start.before(depth)
          state.tr.delete(range.from, range.to)
          state.tr.setNodeMarkup(itemPos, undefined, { ...$start.node(depth).attrs, task: match[1] })
        },
      }),
    ]
  },

  addNodeView() {
    return ({ node: initial, getPos, editor }) => {
      let node = initial
      const dom = document.createElement('li')

      if (node.attrs.task === null) {
        return {
          dom,
          contentDOM: dom,
          // A plain item that becomes a task is redrawn with a box.
          update: (next) => next.type === node.type && next.attrs.task === null,
        }
      }

      dom.className = 'task-item'
      const box = document.createElement('label')
      box.contentEditable = 'false'
      box.className = 'task-item-box'
      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.className = 'task-item-checkbox'
      checkbox.tabIndex = -1
      box.appendChild(checkbox)
      const content = document.createElement('div')
      content.className = 'task-item-content'
      dom.append(box, content)

      const render = () => {
        dom.dataset.task = node.attrs.task
        dom.dataset.checked = String(isDone(node.attrs.task))
        checkbox.checked = isDone(node.attrs.task)
        checkbox.disabled = !editor.isEditable
      }
      render()

      // Clicking the box must not move the caret or blur the note.
      checkbox.addEventListener('mousedown', (event) => event.preventDefault())
      checkbox.addEventListener('change', () => {
        const pos = typeof getPos === 'function' ? getPos() : undefined
        if (!editor.isEditable || pos === undefined) {
          render()
          return
        }
        editor.commands.command(({ tr }) => {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, task: isDone(node.attrs.task) ? ' ' : 'x' })
          return true
        })
      })

      return {
        dom,
        contentDOM: content,
        update: (next) => {
          if (next.type !== node.type || next.attrs.task === null) return false
          node = next
          render()
          return true
        },
        stopEvent: (event) => box.contains(event.target as Node),
        ignoreMutation: (mutation) =>
          box.contains(mutation.target) || (mutation.type === 'attributes' && mutation.target === dom),
      }
    }
  },
})
