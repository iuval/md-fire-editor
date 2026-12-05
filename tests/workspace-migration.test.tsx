// @vitest-environment jsdom
/**
 * The once-per-browser v1 → v2 migration belongs to real accounts. Run for the
 * visitor's LOCAL_UID it queried Firestore (`users/local/notes`) on every
 * guest's first load and spent the flag, so a visitor who then signed in to an
 * old account never had their notes moved.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'

const migrateLegacyNotes = vi.fn(async () => 0)

vi.mock('../src/firebase', () => ({
  auth: null,
  isFirebaseReady: () => true,
  signInWithGoogle: vi.fn(),
  signOutUser: vi.fn(),
  warmSignIn: vi.fn(),
}))

vi.mock('../src/lib/notes', () => ({
  MIGRATION_FLAG: 'firemd-migrated-v2',
  migrateLegacyNotes,
  migrateNoteBodies: vi.fn(async () => ({ migrated: [], failed: [] })),
  subscribeMyNotes: () => () => undefined,
  subscribeMyFolders: () => () => undefined,
  createFolder: vi.fn(),
  createNote: vi.fn(),
  deleteFolder: vi.fn(),
  deleteNote: vi.fn(),
  reserveFolderId: vi.fn(),
}))

const { useWorkspace } = await import('../src/hooks/useFirebase')
const { LOCAL_UID, setLocalMode } = await import('../src/lib/localStore')

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function Probe({ uid }: { uid: string }) {
  useWorkspace(uid)
  return null
}

describe('useWorkspace legacy migration', () => {
  let root: Root
  let host: HTMLElement

  beforeEach(() => {
    localStorage.clear()
    migrateLegacyNotes.mockClear()
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  })

  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    setLocalMode(false)
  })

  it('leaves Firestore and the flag alone for the visitor', () => {
    setLocalMode(true)
    act(() => root.render(createElement(Probe, { uid: LOCAL_UID })))
    expect(migrateLegacyNotes).not.toHaveBeenCalled()
    expect(localStorage.getItem('firemd-migrated-v2')).toBeNull()
  })

  it('still migrates once for a signed-in account', () => {
    act(() => root.render(createElement(Probe, { uid: 'user-1' })))
    expect(migrateLegacyNotes).toHaveBeenCalledWith('user-1')
    expect(localStorage.getItem('firemd-migrated-v2')).toBe('1')
  })
})
