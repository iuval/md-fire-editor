import { describe, expect, it } from 'vitest'
import {
  MAX_PANES,
  activeNoteId,
  canSplit,
  activeTab,
  closeNote,
  closePane,
  closeTab,
  findNote,
  findPane,
  listPanes,
  mergeIntoPane,
  moveTabToNewPane,
  moveTabToPane,
  openNoteIds,
  openTab,
  pruneUnknownNotes,
  replaceActiveTab,
  sanitizeLayout,
  setActiveTab,
  setRatio,
  singlePane,
  splitPane,
  splitPaneWithActiveTab,
  type PaneLeaf,
  type PaneTree,
} from '../src/lib/panes'

function pane(id: string, noteId: string, tabId = `${id}-tab`): PaneLeaf {
  return { kind: 'pane', id, tabs: [{ id: tabId, noteId }], activeTabId: tabId }
}

describe('panes: tabs', () => {
  it('starts a pane with one active tab', () => {
    const tree = singlePane('p1', 'n1', 't1')
    expect(listPanes(tree)).toHaveLength(1)
    expect(activeTab(tree)).toEqual({ id: 't1', noteId: 'n1' })
    expect(activeNoteId(tree, 'p1')).toBe('n1')
  })

  it('an empty pane opens the current tab in place', () => {
    const tree = replaceActiveTab(singlePane('p1'), 'p1', 'n1', 't1')
    expect(activeTab(tree)).toEqual({ id: 't1', noteId: 'n1' })
  })

  it('opens a note in the current tab, keeping the tab id', () => {
    const tree = replaceActiveTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    expect(listPanes(tree)[0].tabs).toEqual([{ id: 'p1-tab', noteId: 'n2' }])
  })

  it('appends a tab when opening a new note with openTab', () => {
    const tree = openTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    const first = listPanes(tree)[0]
    expect(first.tabs).toEqual([
      { id: 'p1-tab', noteId: 'n1' },
      { id: 't2', noteId: 'n2' },
    ])
    expect(first.activeTabId).toBe('t2')
  })

  it('activates the existing tab instead of duplicating a note', () => {
    const base = openTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    const back = openTab(base, 'p1', 'n1', 't3')
    const first = listPanes(back)[0]
    expect(first.tabs).toHaveLength(2)
    expect(first.activeTabId).toBe('p1-tab')
  })

  it('sets the active tab only inside the target pane', () => {
    const base = openTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    const tree = setActiveTab(base, 'p1', 'p1-tab')
    expect(listPanes(tree)[0].activeTabId).toBe('p1-tab')
    expect(setActiveTab(base, 'nope', 't2')).toBe(base)
  })

  it('closing the active tab activates the next one, then the previous', () => {
    let tree = openTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    tree = openTab(tree, 'p1', 'n3', 't3')
    tree = closeTab(tree, 'p1', 't2')
    expect(listPanes(tree)[0].activeTabId).toBe('t3')
    tree = closeTab(tree, 'p1', 't3')
    expect(listPanes(tree)[0].activeTabId).toBe('p1-tab')
    expect(listPanes(tree)[0].tabs).toHaveLength(1)
  })

  it('closing the last tab of the only pane leaves it empty', () => {
    const tree = closeTab(singlePane('p1', 'n1'), 'p1', 'p1-tab')
    const panes = listPanes(tree)
    expect(panes).toHaveLength(1)
    expect(panes[0].tabs).toHaveLength(0)
    expect(panes[0].activeTabId).toBeNull()
  })

  it('closing the last tab collapses the pane into its sibling', () => {
    const tree = splitPane(singlePane('p1', 'n1'), 'p1', 'row', pane('p2', 'n2'), 's1')
    const collapsed = closeTab(tree, 'p2', 'p2-tab')
    expect(listPanes(collapsed)).toHaveLength(1)
    expect(findPane(collapsed, 'p1')).not.toBeNull()
    expect(findPane(collapsed, 'p2')).toBeNull()
  })

  it('lists open notes once, in pane order', () => {
    let tree = openTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    tree = splitPane(tree, 'p1', 'row', pane('p2', 'n3'), 's1')
    expect(openNoteIds(tree)).toEqual(['n1', 'n2', 'n3'])
    expect(findNote(tree, 'n2')).toEqual({ paneId: 'p1', tabId: 't2' })
    expect(findNote(tree, 'n3')).toEqual({ paneId: 'p2', tabId: 'p2-tab' })
    expect(findNote(tree, 'zzz')).toBeNull()
  })
})

describe('panes: splitting', () => {
  it('puts the new pane to the right and keeps the old one first', () => {
    const tree = splitPane(singlePane('p1', 'n1'), 'p1', 'row', pane('p2', 'n2'), 's1')
    expect(tree.kind).toBe('split')
    if (tree.kind !== 'split') return
    expect(tree.direction).toBe('row')
    expect(tree.ratio).toBe(0.5)
    expect(listPanes(tree).map((p) => p.id)).toEqual(['p1', 'p2'])
  })

  it('splits below with a column direction', () => {
    const tree = splitPane(singlePane('p1', 'n1'), 'p1', 'column', pane('p2', 'n2'), 's1')
    expect(tree.kind === 'split' && tree.direction).toBe('column')
  })

  it('can split a nested pane without limit', () => {
    let tree = splitPane(singlePane('p1', 'n1'), 'p1', 'row', pane('p2', 'n2'), 's1')
    tree = splitPane(tree, 'p2', 'column', pane('p3', 'n3'), 's2')
    tree = splitPane(tree, 'p3', 'row', pane('p4', 'n4'), 's3')
    expect(listPanes(tree).map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(findPane(tree, 'p1')).not.toBeNull()
  })

  it('closes a pane and lets its sibling take the space', () => {
    const tree = splitPane(singlePane('p1', 'n1'), 'p1', 'row', pane('p2', 'n2'), 's1')
    const closed = closePane(tree, 'p2')
    expect(listPanes(closed).map((p) => p.id)).toEqual(['p1'])
    expect(closed.kind).toBe('pane')
  })

  it('empties the last pane instead of removing the workspace', () => {
    const closed = closePane(singlePane('p1', 'n1'), 'p1')
    const panes = listPanes(closed)
    expect(panes).toHaveLength(1)
    expect(panes[0].tabs).toEqual([])
    expect(panes[0].activeTabId).toBeNull()
  })

  it('ignores an unknown pane when closing', () => {
    const base = splitPane(singlePane('p1', 'n1'), 'p1', 'row', pane('p2', 'n2'), 's1')
    expect(closePane(base, 'nope')).toBe(base)
  })

  it('merges every pane into one tab set for a phone', () => {
    let tree = openTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    tree = splitPane(tree, 'p1', 'row', pane('p2', 'n3'), 's1')
    const merged = mergeIntoPane(tree, 'p2')
    expect(merged.id).toBe('p2')
    expect(merged.tabs.map((tab) => tab.noteId)).toEqual(['n3', 'n1', 'n2'])
    expect(merged.activeTabId).toBe('p2-tab')
  })

  it('keeps a single pane untouched when merging the focused one', () => {
    const base = openTab(singlePane('p1', 'n1'), 'p1', 'n2', 't2')
    const merged = mergeIntoPane(base, 'p1')
    expect(merged.tabs).toEqual(listPanes(base)[0].tabs)
    expect(merged.activeTabId).toBe('t2')
  })

  it('opens a copy of the active page in the new pane', () => {
    const tree = splitPaneWithActiveTab(singlePane('p1', 'n1'), 'p1', 'row', {
      paneId: 'p2',
      tabId: 't2',
      splitId: 's1',
    })
    const panes = listPanes(tree)
    expect(panes.map((p) => p.id)).toEqual(['p1', 'p2'])
    expect(panes.map((p) => activeTab(p)?.noteId)).toEqual(['n1', 'n1'])
    // Distinct tabs: the same note in two panes, not the same tab twice.
    expect(activeTab(panes[0])?.id).not.toBe(activeTab(panes[1])?.id)
  })

  it('splits an empty pane into another empty pane', () => {
    const tree = splitPaneWithActiveTab(singlePane('p1'), 'p1', 'column', {
      paneId: 'p2',
      tabId: 't2',
      splitId: 's1',
    })
    const panes = listPanes(tree)
    expect(panes[1].tabs).toEqual([])
    expect(panes[1].activeTabId).toBeNull()
  })

  it('ignores an unknown pane id when splitting', () => {
    const base = singlePane('p1', 'n1')
    expect(
      splitPaneWithActiveTab(base, 'nope', 'row', { paneId: 'p2', tabId: 't2', splitId: 's1' })
    ).toBe(base)
  })

  it('ignores an unknown pane id', () => {
    const base = singlePane('p1', 'n1')
    expect(splitPane(base, 'nope', 'row', pane('p2', 'n2'), 's1')).toBe(base)
  })

  it('clamps the split ratio', () => {
    const tree = splitPane(singlePane('p1', 'n1'), 'p1', 'row', pane('p2', 'n2'), 's1')
    const tight = setRatio(tree, 's1', 0.99)
    expect(tight.kind === 'split' && tight.ratio).toBe(0.85)
    const wide = setRatio(tree, 's1', 0)
    expect(wide.kind === 'split' && wide.ratio).toBe(0.15)
  })
})

describe('panes: persisted layout', () => {
  it('round-trips a valid layout', () => {
    const tree = splitPane(singlePane('p1', 'n1'), 'p1', 'row', pane('p2', 'n2'), 's1')
    expect(sanitizeLayout(JSON.parse(JSON.stringify(tree)))).toEqual(tree)
  })

  it('rejects garbage', () => {
    expect(sanitizeLayout(null)).toBeNull()
    expect(sanitizeLayout('nope')).toBeNull()
    expect(sanitizeLayout({ kind: 'weird' })).toBeNull()
    expect(sanitizeLayout({ kind: 'pane', id: '', tabs: [], activeTabId: null })).toBeNull()
  })

  it('repairs a dangling active tab and duplicate pane ids', () => {
    const repaired = sanitizeLayout({
      kind: 'pane',
      id: 'p1',
      tabs: [
        { id: 't1', noteId: 'n1' },
        { id: 't1', noteId: 'n2' },
      ],
      activeTabId: 'gone',
    })
    expect(repaired).not.toBeNull()
    if (!repaired || repaired.kind !== 'pane') return
    expect(repaired.activeTabId).toBe('t1')
    expect(repaired.tabs).toHaveLength(1)

    const rejected = sanitizeLayout({
      kind: 'split',
      id: 's1',
      direction: 'row',
      ratio: 0.5,
      first: { kind: 'pane', id: 'p1', tabs: [], activeTabId: null },
      second: { kind: 'pane', id: 'p1', tabs: [], activeTabId: null },
    })
    expect(rejected).toBeNull()
  })

  it('keeps the same note in two panes but never twice in one', () => {
    const layout = sanitizeLayout({
      kind: 'split',
      id: 's1',
      direction: 'row',
      ratio: 0.5,
      first: { kind: 'pane', id: 'p1', tabs: [{ id: 't1', noteId: 'n1' }], activeTabId: 't1' },
      second: {
        kind: 'pane',
        id: 'p2',
        tabs: [
          { id: 't2', noteId: 'n1' },
          { id: 't3', noteId: 'n1' },
          { id: 't4', noteId: 'n2' },
        ],
        activeTabId: 't2',
      },
    })
    expect(layout).not.toBeNull()
    if (!layout || layout.kind !== 'split') return
    expect(listPanes(layout)[0].tabs.map((tab) => tab.noteId)).toEqual(['n1'])
    expect(listPanes(layout)[1].tabs.map((tab) => tab.noteId)).toEqual(['n1', 'n2'])
  })

  it('clamps a persisted ratio', () => {
    const layout = sanitizeLayout({
      kind: 'split',
      id: 's1',
      direction: 'column',
      ratio: 4,
      first: { kind: 'pane', id: 'p1', tabs: [], activeTabId: null },
      second: { kind: 'pane', id: 'p2', tabs: [], activeTabId: null },
    })
    expect(layout?.kind === 'split' && layout.ratio).toBe(0.85)
  })
})

describe('panes: how many, and why', () => {
  it('allows splitting until the pane cap, then stops', () => {
    let tree = singlePane('p1', 'n1', 't1')
    let count = 1
    while (canSplit(tree)) {
      const ids = { paneId: `p${count + 1}`, tabId: `t${count + 1}`, splitId: `s${count}` }
      tree = splitPaneWithActiveTab(tree, `p${count}`, 'row', ids)
      count++
      // Guard against a runaway loop if the cap is ever removed by accident.
      if (count > 32) break
    }
    expect(count).toBe(MAX_PANES)
    expect(listPanes(tree)).toHaveLength(MAX_PANES)
    expect(canSplit(tree)).toBe(false)
  })

  it('counts a closed pane back into the budget', () => {
    let tree = singlePane('p1', 'n1', 't1')
    for (let i = 2; i <= MAX_PANES; i++) {
      tree = splitPaneWithActiveTab(tree, `p${i - 1}`, 'row', {
        paneId: `p${i}`,
        tabId: `t${i}`,
        splitId: `s${i}`,
      })
    }
    expect(canSplit(tree)).toBe(false)
    const reduced = closePane(tree, 'p2')
    expect(listPanes(reduced)).toHaveLength(MAX_PANES - 1)
    expect(canSplit(reduced)).toBe(true)
  })
})

describe('panes: deleting a note', () => {
  it('closes every tab that shows it, in every pane', () => {
    // The same note can be open twice: a split copies the active tab.
    const tree = splitPaneWithActiveTab(singlePane('p1', 'n1', 't1'), 'p1', 'row', {
      paneId: 'p2',
      tabId: 't2',
      splitId: 's1',
    })
    expect(openNoteIds(tree)).toEqual(['n1'])

    const closed = closeNote(tree, 'n1')
    expect(openNoteIds(closed)).toEqual([])
    expect(listPanes(closed)).toHaveLength(1)
  })

  it('leaves the other tabs and their active one alone', () => {
    let tree = singlePane('p1', 'n1', 't1')
    tree = openTab(tree, 'p1', 'n2', 't2')
    tree = openTab(tree, 'p1', 'n3', 't3')
    tree = setActiveTab(tree, 'p1', 't3')

    const closed = closeNote(tree, 'n2')
    const pane = listPanes(closed)[0]
    expect(pane.tabs.map((tab) => tab.noteId)).toEqual(['n1', 'n3'])
    expect(pane.activeTabId).toBe('t3')
  })

  it('is a no-op when the note is not open', () => {
    const tree = singlePane('p1', 'n1', 't1')
    expect(closeNote(tree, 'n9')).toBe(tree)
  })
})

/** p1: t1 (n1), t2 (n2) — p2 is opened by the caller when it needs one. */
function twoTabs() {
  return openTab(singlePane('p1', 'n1', 't1'), 'p1', 'n2', 't2')
}

const from = (paneId: string, tabId: string) => ({ paneId, tabId })

function splitPair() {
  return splitPane(twoTabs(), 'p1', 'row', pane('p2', 'n3', 't3'), 's1')
}

describe('panes: moving a tab between panes', () => {
  it('moves a tab to the end of another pane and activates it there', () => {
    const tree = moveTabToPane(splitPair(), from('p1', 't2'), 'p2')
    const [first, second] = listPanes(tree)
    expect(first.tabs.map((tab) => tab.id)).toEqual(['t1'])
    expect(first.activeTabId).toBe('t1')
    expect(second.tabs.map((tab) => tab.id)).toEqual(['t3', 't2'])
    expect(second.activeTabId).toBe('t2')
  })

  it('inserts before the tab at the given index', () => {
    let tree = splitPane(
      twoTabs(),
      'p1',
      'row',
      openTab(pane('p2', 'n3', 't3'), 'p2', 'n4', 't4'),
      's1'
    )
    tree = moveTabToPane(tree, from('p1', 't2'), 'p2', 1)
    expect(listPanes(tree)[1].tabs.map((tab) => tab.id)).toEqual(['t3', 't2', 't4'])
  })

  it('reorders the tabs of one pane without leaving the pane', () => {
    const moved = moveTabToPane(twoTabs(), from('p1', 't2'), 'p1', 0)
    expect(listPanes(moved)[0].tabs.map((tab) => tab.id)).toEqual(['t2', 't1'])
    expect(listPanes(moved)[0].activeTabId).toBe('t2')
  })

  it('is a no-op when a tab is dropped back on its own spot', () => {
    const tree = twoTabs()
    // Dropping before itself, and before the tab right after it, both keep order.
    expect(moveTabToPane(tree, from('p1', 't2'), 'p1', 1)).toBe(tree)
    expect(moveTabToPane(tree, from('p1', 't2'), 'p1', 2)).toBe(tree)
  })

  it('leaves the source pane alone when other tabs stay in it', () => {
    const tree = openTab(splitPair(), 'p1', 'n9', 't9')
    const moved = moveTabToPane(tree, from('p1', 't2'), 'p2')
    expect(listPanes(moved)[0].tabs.map((tab) => tab.id)).toEqual(['t1', 't9'])
  })

  it('closes the source pane once its last tab leaves', () => {
    const tree = splitPane(singlePane('p1', 'n1', 't1'), 'p1', 'row', pane('p2', 'n2', 't2'), 's1')
    const moved = moveTabToPane(tree, from('p1', 't1'), 'p2')
    const panes = listPanes(moved)
    expect(panes.map((p) => p.id)).toEqual(['p2'])
    expect(panes[0].tabs.map((tab) => tab.id)).toEqual(['t2', 't1'])
    expect(moved.kind).toBe('pane')
  })

  it('activates the tab that already has the note instead of a duplicate', () => {
    // The same note open in both panes: a split copies the active tab.
    const tree = splitPaneWithActiveTab(singlePane('p1', 'n1', 't1'), 'p1', 'row', {
      paneId: 'p2',
      tabId: 't2',
      splitId: 's1',
    })
    const moved = moveTabToPane(tree, from('p1', 't1'), 'p2')
    const panes = listPanes(moved)
    expect(panes.map((p) => p.id)).toEqual(['p2'])
    expect(panes[0].tabs.map((tab) => tab.id)).toEqual(['t2'])
    expect(panes[0].activeTabId).toBe('t2')
  })

  it('ignores an unknown pane or tab', () => {
    const tree = splitPair()
    expect(moveTabToPane(tree, from('nope', 't1'), 'p2')).toBe(tree)
    expect(moveTabToPane(tree, from('p1', 'nope'), 'p2')).toBe(tree)
    expect(moveTabToPane(tree, from('p1', 't1'), 'nope')).toBe(tree)
  })
})

describe('panes: splitting with a dropped tab', () => {
  const ids = { paneId: 'p9', splitId: 's9' }

  it('splits to the right with the tab alone in the new pane', () => {
    const tree = moveTabToNewPane(splitPair(), from('p1', 't2'), 'p1', 'right', ids)
    const panes = listPanes(tree)
    expect(panes.map((p) => p.id)).toEqual(['p1', 'p9', 'p2'])
    expect(panes[0].tabs.map((tab) => tab.id)).toEqual(['t1'])
    expect(panes[1].tabs).toEqual([{ id: 't2', noteId: 'n2' }])
    expect(panes[1].activeTabId).toBe('t2')
    expect(tree.kind === 'split' && tree.first.kind === 'split').toBe(true)
    if (tree.kind === 'split' && tree.first.kind === 'split') {
      expect(tree.first.direction).toBe('row')
      expect(tree.first.second.kind).toBe('pane')
    }
  })

  it('splits to the left, the new pane first', () => {
    const tree = moveTabToNewPane(splitPair(), from('p1', 't2'), 'p1', 'left', ids)
    const panes = listPanes(tree)
    expect(panes.map((p) => p.id)).toEqual(['p9', 'p1', 'p2'])
    expect(panes[0].tabs).toEqual([{ id: 't2', noteId: 'n2' }])
  })

  it('splits above and below with a column', () => {
    const below = moveTabToNewPane(splitPair(), from('p1', 't2'), 'p1', 'bottom', ids)
    const above = moveTabToNewPane(splitPair(), from('p1', 't2'), 'p1', 'top', ids)
    expect(listPanes(below).map((p) => p.id)).toEqual(['p1', 'p9', 'p2'])
    expect(listPanes(above).map((p) => p.id)).toEqual(['p9', 'p1', 'p2'])
    for (const tree of [below, above]) {
      const split = tree.kind === 'split' ? tree.first : tree
      expect(split.kind === 'split' && split.direction).toBe('column')
    }
  })

  it('moves the tab across panes and leaves the source pane intact', () => {
    const tree = moveTabToNewPane(splitPair(), from('p1', 't2'), 'p2', 'right', ids)
    expect(listPanes(tree).map((p) => p.id)).toEqual(['p1', 'p2', 'p9'])
    expect(listPanes(tree)[0].tabs.map((tab) => tab.id)).toEqual(['t1'])
  })

  it('collapses the source pane when the last tab is dropped on another split', () => {
    const tree = splitPane(singlePane('p1', 'n1', 't1'), 'p1', 'row', pane('p2', 'n2', 't2'), 's1')
    const moved = moveTabToNewPane(tree, from('p1', 't1'), 'p2', 'right', ids)
    expect(listPanes(moved).map((p) => p.id)).toEqual(['p2', 'p9'])
    expect(listPanes(moved)[1].tabs).toEqual([{ id: 't1', noteId: 'n1' }])
  })

  it('is a no-op when a pane is split against its own only tab', () => {
    const tree = singlePane('p1', 'n1', 't1')
    expect(moveTabToNewPane(tree, from('p1', 't1'), 'p1', 'right', ids)).toBe(tree)
  })

  it('ignores an unknown pane', () => {
    const tree = splitPair()
    expect(moveTabToNewPane(tree, from('p1', 't1'), 'nope', 'right', ids)).toBe(tree)
    expect(moveTabToNewPane(tree, from('nope', 't1'), 'p1', 'right', ids)).toBe(tree)
  })
})

/**
 * A tab restored from `localStorage` can outlive its note: another device
 * deletes it, or the account is wiped. The pane then subscribed to a document
 * the rules refuse to read and showed the raw "Missing or insufficient
 * permissions" instead of an empty state.
 */
describe('panes: tabs restored from an older session', () => {
  const known = new Set(['a', 'b'])

  it('closes a tab whose note is gone', () => {
    const tree = pane('p1', 'gone')
    expect(pruneUnknownNotes(tree, known)).toBeNull()
  })

  it('keeps the tabs that still exist and drops the rest', () => {
    const tree = openTab(pane('p1', 'a'), 'p1', 'gone', 't2')
    const pruned = pruneUnknownNotes(tree, known)
    expect(pruned).not.toBeNull()
    expect(openNoteIds(pruned!)).toEqual(['a'])
  })

  it('collapses a split whose only tab was pruned', () => {
    const split: PaneTree = {
      kind: 'split',
      id: 's1',
      direction: 'row',
      ratio: 0.5,
      first: pane('p1', 'a', 'p1-tab'),
      second: pane('p2', 'gone', 'p2-tab'),
    }
    const pruned = pruneUnknownNotes(split, known)
    expect(pruned?.kind).toBe('pane')
    expect(openNoteIds(pruned!)).toEqual(['a'])
  })

  it('never prunes a note it was told to keep (deep link, note still being created)', () => {
    const tree = pane('p1', 'linked')
    expect(pruneUnknownNotes(tree, known, ['linked'])).not.toBeNull()
  })

  it('leaves a fully known workspace untouched, by identity', () => {
    const tree = openTab(pane('p1', 'a'), 'p1', 'b', 't2')
    expect(pruneUnknownNotes(tree, known)).toBe(tree)
  })
})

