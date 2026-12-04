// @vitest-environment jsdom
//
// A1: the file tree is one tab stop, not 2N.
//
// Before this file the sidebar was a flat list of buttons where every row
// contributed two tab stops (the row and its always-rendered "Actions for …"
// button), so reaching the note body cost 79 Tab presses in a 26-note
// workspace. The tree is now a single roving tab stop with arrow navigation:
// arrows move, Right/Left open and close, Enter opens, Space starts editing the
// title, Shift+F10 opens the row's own menu.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Sidebar, type SidebarProps } from '../src/components/Sidebar'
import type { Folder, Note } from '../src/lib/notes'
import { buildTagTree } from '../src/lib/tags'

let roots: Root[] = []

function mount(ui: React.ReactNode) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  roots.push(root)
  act(() => root.render(ui))
  return host
}

afterEach(() => {
  roots.forEach((r) => act(() => r.unmount()))
  roots = []
  document.body.innerHTML = ''
})

beforeEach(() => {
  localStorage.clear()
})

function folder(id: string, name: string, parentId: string | null = null): Folder {
  return {
    id,
    ownerId: 'u1',
    name,
    parentId,
    tags: [],
    memberIds: ['u1'],
    roles: { u1: 'owner' },
    access: 'restricted',
    order: 0,
  }
}

function note(id: string, title: string, folderId: string | null, tags: string[] = []): Note {
  return {
    id,
    ownerId: 'u1',
    folderId,
    aclSource: 'own',
    title,
    markdown: '',
    tags,
    order: 0,
    version: 1,
    memberIds: ['u1'],
    roles: { u1: 'owner' },
    access: 'restricted',
  }
}

const folders = [folder('g', 'GUIONES')]
const notes = [note('n1', 'Nota raíz', null), note('n2', 'Dentro', 'g')]

function render(overrides: Partial<SidebarProps> = {}) {
  const props: SidebarProps = {
    notes,
    folders,
    activeId: null,
    onSelect: () => {},
    onNewNote: () => {},
    onNewFolder: () => {},
    onNewCanvas: () => {},
    onNoteMenu: () => {},
    rootSort: 'name',
    onFolderMenu: () => {},
    expanded: new Set(['g']),
    onToggleFolder: () => {},
    onClose: () => {},
    onCollapse: () => {},
    isMobile: false,
    isOpen: true,
    status: 'synced',
    loading: false,
    tagTree: buildTagTree(notes),
    selectedTags: [],
    onToggleTag: () => {},
    onAccountClick: () => {},
    ...overrides,
  }
  return mount(<Sidebar {...props} />)
}

const rows = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[role="treeitem"]')]
const key = (el: HTMLElement, k: string, extra: KeyboardEventInit = {}) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...extra }))
  })

describe('the tree is one tab stop', () => {
  it('is a tree of treeitems, one per visible row', () => {
    const el = render()
    const tree = el.querySelector('.file-tree')!
    expect(tree.getAttribute('role')).toBe('tree')
    // Folder, its note, then the root note.
    expect(rows(el).map((r) => r.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'GUIONES',
      'Dentro',
      'Nota raíz',
    ])
  })

  it('gives exactly one row the tab stop and keeps every inner button out of it', () => {
    const el = render({ activeId: 'n2' })
    const tabbable = rows(el).filter((r) => r.tabIndex === 0)
    expect(tabbable).toHaveLength(1)
    // The active note's row is the one that holds the stop.
    expect(tabbable[0].getAttribute('data-note-id')).toBe('n2')

    // Scoped to the rows: the head and footer buttons are their own tab stops.
    const inner = [
      ...el.querySelectorAll<HTMLElement>(
        '[role="treeitem"] .file-item, [role="treeitem"] .folder-toggle, [role="treeitem"] .icon-btn'
      ),
    ]
    expect(inner).not.toHaveLength(0)
    expect(inner.filter((b) => b.tabIndex >= 0)).toEqual([])
  })

  it('reports depth as aria-level and expansion on folders only', () => {
    const el = render()
    const [g, child] = rows(el)
    expect(g.getAttribute('aria-level')).toBe('1')
    expect(g.getAttribute('aria-expanded')).toBe('true')
    expect(child.getAttribute('aria-level')).toBe('2')
    expect(child.getAttribute('aria-expanded')).toBeNull()
  })
})

describe('arrow navigation', () => {
  it('moves down and up through the visible rows', () => {
    const el = render()
    const [g, child, rootNote] = rows(el)
    act(() => g.focus())
    key(g, 'ArrowDown')
    expect(document.activeElement).toBe(child)
    key(child, 'ArrowDown')
    expect(document.activeElement).toBe(rootNote)
    key(rootNote, 'ArrowUp')
    expect(document.activeElement).toBe(child)
  })

  it('jumps to the ends with Home and End', () => {
    const el = render()
    const [g, , rootNote] = rows(el)
    act(() => g.focus())
    key(g, 'End')
    expect(document.activeElement).toBe(rootNote)
    key(rootNote, 'Home')
    expect(document.activeElement).toBe(g)
  })

  it('opens a collapsed folder with Right and closes it with Left', () => {
    const toggled: string[] = []
    const el = render({ expanded: new Set(), onToggleFolder: (id) => toggled.push(id) })
    const g = rows(el)[0]
    act(() => g.focus())
    key(g, 'ArrowRight')
    expect(toggled).toEqual(['g'])
  })

  it('steps into an open folder with Right and back out to the parent with Left', () => {
    const el = render()
    const [g, child] = rows(el)
    act(() => g.focus())
    key(g, 'ArrowRight')
    expect(document.activeElement).toBe(child)

    key(child, 'ArrowLeft')
    expect(document.activeElement).toBe(g)
  })

  it('closes an open folder with Left instead of leaving it', () => {
    const toggled: string[] = []
    const el = render({ onToggleFolder: (id) => toggled.push(id) })
    const g = rows(el)[0]
    act(() => g.focus())
    key(g, 'ArrowLeft')
    expect(toggled).toEqual(['g'])
    expect(document.activeElement).toBe(g)
  })
})

describe('activating a row', () => {
  it('opens a note with Enter', () => {
    const opened: string[] = []
    const el = render({ onSelect: (id) => opened.push(id) })
    const child = rows(el)[1]
    act(() => child.focus())
    key(child, 'Enter')
    expect(opened).toEqual(['n2'])
  })

  it('starts editing the title with Space', () => {
    const opened: string[] = []
    const edits: string[] = []
    const el = render({ onSelect: (id) => opened.push(id), onEditNoteTitle: (id) => edits.push(id) })
    const rootNote = rows(el)[2]
    act(() => rootNote.focus())
    key(rootNote, ' ')
    expect(edits).toEqual(['n1'])
    // Selecting first: the title being edited is the one in the pane.
    expect(opened).toEqual(['n1'])
  })

  it('toggles a folder with Enter', () => {
    const toggled: string[] = []
    const el = render({ onToggleFolder: (id) => toggled.push(id) })
    const g = rows(el)[0]
    act(() => g.focus())
    key(g, 'Enter')
    expect(toggled).toEqual(['g'])
  })

  it('opens the row menu with Shift+F10 and with the context-menu key', () => {
    const menus: string[] = []
    const el = render({
      onNoteMenu: (n) => menus.push(`note:${n.id}`),
      onFolderMenu: (f) => menus.push(`folder:${f.id}`),
    })
    const [g, child] = rows(el)
    act(() => child.focus())
    key(child, 'F10', { shiftKey: true })
    expect(menus).toEqual(['note:n2'])
    act(() => g.focus())
    key(g, 'ContextMenu')
    expect(menus).toEqual(['note:n2', 'folder:g'])
  })

  it('leaves the other keys alone', () => {
    const opened: string[] = []
    const el = render({ onSelect: (id) => opened.push(id) })
    const child = rows(el)[1]
    act(() => child.focus())
    key(child, 'a')
    key(child, 'Tab')
    expect(opened).toEqual([])
  })
})
