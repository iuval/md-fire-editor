// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { Sidebar, type SidebarProps } from '../src/components/Sidebar'
import type { ProviderStatus } from '../src/lib/collab/provider'
import type { Folder, Note } from '../src/lib/notes'
import { buildTagTree } from '../src/lib/tags'
import {
  TREE_DRAG_CLASS,
  currentTreeDrag,
  endTreeDrag,
  type TreeDragSource,
} from '../src/lib/treeDrag'

let roots: Root[] = []
let host: HTMLDivElement | null = null

function mount(ui: React.ReactNode) {
  host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  roots.push(root)
  act(() => root.render(ui))
  return host
}

afterEach(() => {
  roots.forEach((root) => act(() => root.unmount()))
  roots = []
  document.body.innerHTML = ''
  host = null
  endTreeDrag()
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

function note(id: string, title: string, folderId: string | null): Note {
  return {
    id,
    ownerId: 'u1',
    folderId,
    aclSource: 'own',
    title,
    markdown: '',
    tags: [],
    order: 0,
    version: 1,
    memberIds: ['u1'],
    roles: { u1: 'owner' },
    access: 'restricted',
  }
}

const folders = [folder('g', 'GUIONES'), folder('lm', 'Los Muchachos', 'g'), folder('v3', 'V3', 'lm')]
const notes = [note('n1', 'Nota raíz', null), note('n2', 'Dentro', 'v3')]

/** jsdom has no DragEvent: a MouseEvent carrying a stub dataTransfer is enough. */
function dragEvent(type: string) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'dataTransfer', {
    value: {
      setData() {},
      getData() {
        return ''
      },
      effectAllowed: '',
      dropEffect: '',
    },
  })
  return event
}

function fire(el: Element, type: string) {
  const event = dragEvent(type)
  act(() => el.dispatchEvent(event))
  return event
}

function render(overrides: Partial<SidebarProps> = {}) {
  const props: SidebarProps = {
    notes,
    folders,
    activeId: null,
    onSelect: () => {},
    onNewNote: () => {},
    onNewFolder: () => {},
    onNewCanvas: () => {},
    rootSort: 'updated',
    onFolderMenu: () => {},
    expanded: new Set(['g', 'lm', 'v3']),
    onToggleFolder: () => {},
    onClose: () => {},
    onCollapse: () => {},
    isMobile: false,
    isOpen: true,
    status: { connected: true, pendingWrites: 0, updateCount: 0, error: null } as ProviderStatus,
    loading: false,
    tagTree: buildTagTree(notes),
    selectedTags: [],
    onToggleTag: () => {},
    uid: 'u1',
    userName: 'Iuval',
    photoURL: null,
    onAccountClick: () => {},
    ...overrides,
  }
  return mount(<Sidebar {...props} />)
}

const noteRow = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-note-id="${id}"]`)!
const folderRow = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-folder-id="${id}"]`)!

describe('dragging a file onto a folder', () => {
  it('marks both rows draggable and carries the source in the session', () => {
    const el = render()
    const source = noteRow(el, 'n1')
    expect(source.getAttribute('draggable')).toBe('true')
    expect(folderRow(el, 'lm').getAttribute('draggable')).toBe('true')

    fire(source, 'dragstart')
    expect(currentTreeDrag()).toEqual({ kind: 'note', id: 'n1', folderId: null })
    expect(document.body.classList.contains(TREE_DRAG_CLASS)).toBe(true)
  })

  it('paints the folder under the pointer and allows the drop', () => {
    const el = render({ onDropItem: () => {} })
    fire(noteRow(el, 'n1'), 'dragstart')

    const target = folderRow(el, 'lm')
    const over = fire(target, 'dragover')
    expect(over.defaultPrevented).toBe(true)
    expect(target.classList.contains('folder-row--drop')).toBe(true)

    fire(target, 'dragleave')
    expect(target.classList.contains('folder-row--drop')).toBe(false)
  })

  it('hands the drop to the app and closes the drag', () => {
    const drops: [TreeDragSource, string][] = []
    const el = render({ onDropItem: (source, targetId) => drops.push([source, targetId]) })
    fire(noteRow(el, 'n1'), 'dragstart')

    const target = folderRow(el, 'g')
    fire(target, 'dragover')
    fire(target, 'drop')

    expect(drops).toEqual([[{ kind: 'note', id: 'n1', folderId: null }, 'g']])
    expect(currentTreeDrag()).toBeNull()
    expect(document.body.classList.contains(TREE_DRAG_CLASS)).toBe(false)
    expect(target.classList.contains('folder-row--drop')).toBe(false)
  })

  it('moves a folder into another folder', () => {
    const drops: [TreeDragSource, string][] = []
    const el = render({ onDropItem: (source, targetId) => drops.push([source, targetId]) })
    fire(folderRow(el, 'v3'), 'dragstart')
    fire(folderRow(el, 'g'), 'drop')
    expect(drops).toEqual([[{ kind: 'folder', id: 'v3' }, 'g']])
  })
})

describe('dropping a row back into the root', () => {
  const rootDrop = (el: HTMLElement) => el.querySelector<HTMLElement>('.root-drop')!

  it('takes a note out of its folder', () => {
    const drops: [TreeDragSource, string | null][] = []
    const el = render({ onDropItem: (source, targetId) => drops.push([source, targetId]) })
    fire(noteRow(el, 'n2'), 'dragstart')

    const strip = rootDrop(el)
    const over = fire(strip, 'dragover')
    expect(over.defaultPrevented).toBe(true)
    expect(strip.classList.contains('root-drop--over')).toBe(true)

    fire(strip, 'drop')
    expect(drops).toEqual([[{ kind: 'note', id: 'n2', folderId: 'v3' }, null]])
    expect(strip.classList.contains('root-drop--over')).toBe(false)
    expect(currentTreeDrag()).toBeNull()
  })

  it('takes a folder out of its parent', () => {
    const drops: [TreeDragSource, string | null][] = []
    const el = render({ onDropItem: (source, targetId) => drops.push([source, targetId]) })
    fire(folderRow(el, 'v3'), 'dragstart')
    fire(rootDrop(el), 'drop')
    expect(drops).toEqual([[{ kind: 'folder', id: 'v3' }, null]])
  })

  it('refuses a row that already lives at the root', () => {
    const drops: [TreeDragSource, string | null][] = []
    const el = render({ onDropItem: (source, targetId) => drops.push([source, targetId]) })

    fire(noteRow(el, 'n1'), 'dragstart')
    const strip = rootDrop(el)
    expect(fire(strip, 'dragover').defaultPrevented).toBe(false)
    fire(strip, 'drop')
    expect(drops).toEqual([])

    fire(folderRow(el, 'g'), 'dragstart')
    expect(fire(strip, 'dragover').defaultPrevented).toBe(false)
  })
})

describe('a drop that cannot happen', () => {
  it('refuses a folder into itself or into its own descendant', () => {
    const drops: [TreeDragSource, string][] = []
    const el = render({ onDropItem: (source, targetId) => drops.push([source, targetId]) })

    fire(folderRow(el, 'g'), 'dragstart')
    const descendant = folderRow(el, 'v3')
    const over = fire(descendant, 'dragover')
    expect(over.defaultPrevented).toBe(false)
    expect(descendant.classList.contains('folder-row--drop')).toBe(false)
    fire(descendant, 'drop')

    expect(drops).toEqual([])
  })

  it('does nothing when the panel was given no drop handler', () => {
    const el = render()
    fire(noteRow(el, 'n1'), 'dragstart')
    const over = fire(folderRow(el, 'g'), 'dragover')
    expect(over.defaultPrevented).toBe(false)
  })
})
