import { afterEach, describe, expect, it } from 'vitest'
import {
  beginTreeDrag,
  canDropOnFolder,
  currentTreeDrag,
  endTreeDrag,
} from '../src/lib/treeDrag'
import { MAX_FOLDER_DEPTH } from '../src/lib/folders'
import type { Folder } from '../src/lib/notes'

function folder(id: string, parentId: string | null = null): Folder {
  return {
    id,
    ownerId: 'u1',
    name: id,
    parentId,
    order: 0,
    tags: [],
    memberIds: ['u1'],
    roles: { u1: 'owner' },
    access: 'restricted',
  }
}

afterEach(() => endTreeDrag())

describe('the drag session', () => {
  it('holds one source at a time and forgets it on end', () => {
    expect(currentTreeDrag()).toBeNull()
    beginTreeDrag({ kind: 'note', id: 'n1', folderId: null })
    expect(currentTreeDrag()).toEqual({ kind: 'note', id: 'n1', folderId: null })
    beginTreeDrag({ kind: 'folder', id: 'g' })
    expect(currentTreeDrag()).toEqual({ kind: 'folder', id: 'g' })
    endTreeDrag()
    expect(currentTreeDrag()).toBeNull()
  })
})

describe('which folders accept a drop', () => {
  const folders = [folder('g'), folder('lm', 'g'), folder('v3', 'lm'), folder('otro')]

  it('a note goes into any folder but the one it is already in', () => {
    expect(canDropOnFolder({ kind: 'note', id: 'n1', folderId: null }, 'g', folders)).toBe(true)
    expect(canDropOnFolder({ kind: 'note', id: 'n1', folderId: 'g' }, 'otro', folders)).toBe(true)
    expect(canDropOnFolder({ kind: 'note', id: 'n1', folderId: 'g' }, 'g', folders)).toBe(false)
  })

  it('a note comes back to the root unless it is already there', () => {
    expect(canDropOnFolder({ kind: 'note', id: 'n1', folderId: 'v3' }, null, folders)).toBe(true)
    expect(canDropOnFolder({ kind: 'note', id: 'n1', folderId: null }, null, folders)).toBe(false)
  })

  it('a folder cannot go into itself or its own descendant', () => {
    expect(canDropOnFolder({ kind: 'folder', id: 'g' }, 'g', folders)).toBe(false)
    expect(canDropOnFolder({ kind: 'folder', id: 'g' }, 'lm', folders)).toBe(false)
    expect(canDropOnFolder({ kind: 'folder', id: 'g' }, 'v3', folders)).toBe(false)
  })

  it('a folder can go into an unrelated folder or its own parent', () => {
    expect(canDropOnFolder({ kind: 'folder', id: 'v3' }, 'otro', folders)).toBe(true)
    expect(canDropOnFolder({ kind: 'folder', id: 'v3' }, 'lm', folders)).toBe(true)
  })

  it('a folder comes back to the root unless it is already there', () => {
    expect(canDropOnFolder({ kind: 'folder', id: 'v3' }, null, folders)).toBe(true)
    expect(canDropOnFolder({ kind: 'folder', id: 'g' }, null, folders)).toBe(false)
  })

  it('refuses a source that is not in the tree it was dropped on', () => {
    expect(canDropOnFolder({ kind: 'folder', id: 'gone' }, 'g', folders)).toBe(false)
  })

  it('refuses a move that would nest the subtree past the depth cap', () => {
    // A six-deep chain: `f6` is the deepest folder the cap allows.
    const chain: Folder[] = []
    for (let i = 1; i <= MAX_FOLDER_DEPTH; i++) chain.push(folder(`f${i}`, i === 1 ? null : `f${i - 1}`))
    // `x` carries `y`, so the subtree is two levels tall.
    chain.push(folder('x'), folder('y', 'x'))

    expect(canDropOnFolder({ kind: 'folder', id: 'x' }, 'f6', chain)).toBe(false)
    // Two levels under the fifth folder: 5 + 1 = 6, exactly the cap.
    expect(canDropOnFolder({ kind: 'folder', id: 'x' }, 'f5', chain)).toBe(true)
  })
})
