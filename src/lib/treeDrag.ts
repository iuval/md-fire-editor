/**
 * A file-tree drag: which note or folder is in flight over the sidebar.
 *
 * Like the tab drag, the session lives in a module instead of React state: a
 * drag emits dozens of events per second, and lifting each one to the app would
 * re-render every pane. Only the folder row under the pointer paints itself as
 * a target, and the app writes once, on the drop.
 */

import { canMoveFolder, folderDepth, MAX_FOLDER_DEPTH, subtreeHeight } from './folders'
import type { Folder } from './notes'

export type TreeDragSource =
  /** `folderId` is where the note lives now: a drop on that same place is a no-op. */
  | { kind: 'note'; id: string; folderId: string | null }
  | { kind: 'folder'; id: string }

/** Set on `<body>` while a row is in flight, so the tree can say so in CSS. */
export const TREE_DRAG_CLASS = 'tree-dragging'

/**
 * Whether `targetFolderId` may receive the dragged item; `null` is the root list.
 *
 * A note goes anywhere but where it already is. A folder cannot enter itself or
 * its own descendants (a cycle) and cannot drag its subtree past the depth cap —
 * the same two rules `moveFolder` would otherwise learn about only after the
 * write. Root is always reachable, unless that is already home.
 */
export function canDropOnFolder(
  source: TreeDragSource,
  targetFolderId: string | null,
  folders: Folder[]
): boolean {
  if (source.kind === 'note') return targetFolderId !== source.folderId

  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const folder = byId.get(source.id)
  if (!folder) return false
  if (targetFolderId === null) return (folder.parentId ?? null) !== null
  if (source.id === targetFolderId) return false
  if (!canMoveFolder(source.id, targetFolderId, byId)) return false

  // The deepest node of the moved subtree ends up under the target.
  return folderDepth(targetFolderId, byId) + subtreeHeight(source.id, folders) <= MAX_FOLDER_DEPTH
}

let dragged: TreeDragSource | null = null

function setBodyFlag(on: boolean) {
  if (typeof document === 'undefined') return
  document.body.classList.toggle(TREE_DRAG_CLASS, on)
}

export function beginTreeDrag(source: TreeDragSource): void {
  dragged = source
  setBodyFlag(true)
  if (typeof window === 'undefined') return
  // A drag can end anywhere — outside the window, on a dialog, on a row that
  // unmounted mid-gesture — and the flag has to come off wherever it ends.
  const stop = () => {
    window.removeEventListener('dragend', stop, true)
    endTreeDrag()
  }
  window.addEventListener('dragend', stop, true)
}

export function currentTreeDrag(): TreeDragSource | null {
  return dragged
}

export function endTreeDrag(): void {
  if (dragged === null) return
  dragged = null
  setBodyFlag(false)
}
