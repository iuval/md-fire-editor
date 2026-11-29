// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { TabStrip } from '../src/components/TabStrip'
import { beginTabDrag, endTabDrag } from '../src/lib/tabDrag'
import { MAX_PANES } from '../src/lib/panes'
import { Workspace } from '../src/components/Workspace'
import { singlePane, splitPane, type PaneLeaf } from '../src/lib/panes'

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
  roots.forEach((root) => act(() => root.unmount()))
  roots = []
  document.body.innerHTML = ''
  endTabDrag()
})

const tabs = [
  { id: 't1', title: 'Primera' },
  { id: 't2', title: 'Segunda' },
  { id: 't3', title: 'Tercera' },
]

function strip(handlers: Partial<Parameters<typeof TabStrip>[0]> = {}) {
  return mount(
    <TabStrip
      paneId="p2"
      tabs={tabs}
      activeTabId="t2"
      onActivate={() => {}}
      onClose={() => {}}
      onNewNote={() => {}}
      {...handlers}
    />
  )
}

describe('tab strip', () => {
  it('marks the active tab and activates the clicked one', () => {
    const activated: string[] = []
    const el = strip({ onActivate: (id) => activated.push(id) })
    const rendered = Array.from(el.querySelectorAll('[role="tab"]'))
    expect(rendered.map((tab) => tab.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
      'false',
    ])
    ;(rendered[2] as HTMLElement).click()
    expect(activated).toEqual(['t3'])
  })

  it('closes the tab whose × was pressed', () => {
    const closed: string[] = []
    const el = strip({ onClose: (id) => closed.push(id) })
    ;(el.querySelectorAll('.tab-close')[0] as HTMLElement).click()
    expect(closed).toEqual(['t1'])
  })

  it('keeps the × out of the tab order and closes with Delete instead', () => {
    const closed: string[] = []
    const el = strip({ onClose: (id) => closed.push(id) })
    // A picture, not a control: role="tablist" owns tabs only, so the × cannot
    // be a focusable button inside one (aria-required-children).
    const cross = el.querySelectorAll('.tab-close')[0] as HTMLElement
    expect(cross.tagName).toBe('SPAN')
    expect(cross.getAttribute('aria-hidden')).toBe('true')
    const tab = el.querySelectorAll('[role="tab"]')[1] as HTMLElement
    expect(tab.getAttribute('aria-keyshortcuts')).toBe('Delete')
    tab.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    // Middle click is the pointer equivalent.
    ;(el.querySelectorAll('.tab-close')[2] as HTMLElement).dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    )
    expect(closed).toEqual(['t2', 't3'])
  })

  it('has no ⋯ menu on the pane: no popup, no context menu', () => {
    const el = strip({ onSplitRight: () => {}, onSplitDown: () => {}, onClosePane: () => {} })
    expect(el.querySelector('[aria-label="Opciones del panel"]')).toBeNull()
    expect(el.querySelector('[aria-haspopup="menu"]')).toBeNull()
    // A right click on a tab used to open that menu; now it does nothing.
    const tab = el.querySelector('.tab')!
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    act(() => tab.dispatchEvent(event))
    expect(event.defaultPrevented).toBe(false)
  })

  it('splits right and down from two plain buttons', () => {
    const calls: string[] = []
    const el = strip({
      onSplitRight: () => calls.push('right'),
      onSplitDown: () => calls.push('down'),
    })
    ;(el.querySelector('[aria-label="Split right"]') as HTMLElement).click()
    ;(el.querySelector('[aria-label="Split down"]') as HTMLElement).click()
    expect(calls).toEqual(['right', 'down'])
  })

  it('offers no split buttons on a phone, which shows one pane', () => {
    const el = strip()
    expect(el.querySelector('[aria-label="Split right"]')).toBeNull()
    expect(el.querySelector('[aria-label="Split down"]')).toBeNull()
  })

  it('greys both splits out, with the reason, once the budget is spent', () => {
    // Built from the budget itself: a hardcoded number here would keep passing
    // after MAX_PANES changes, and would lie about the label the app shows.
    const limit = `Máximo de paneles (${MAX_PANES})`
    const el = strip({ onSplitRight: () => {}, onSplitDown: () => {}, splitLimitLabel: limit })
    for (const label of ['Split right', 'Split down']) {
      const button = el.querySelector(`[aria-label="${label}"]`) as HTMLButtonElement
      expect(button.disabled).toBe(true)
      expect(button.getAttribute('title')).toBe(limit)
    }
  })

  it('moves focus between tabs with the arrow keys, wrapping at the ends', () => {
    const activated: string[] = []
    const el = strip({ onActivate: (id) => activated.push(id) })
    const rendered = Array.from(el.querySelectorAll('[role="tab"]')) as HTMLElement[]
    rendered[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    rendered[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    expect(activated).toEqual(['t1', 't3'])
  })

  it('keeps the + out of the tablist but right after it', () => {
    const el = strip()
    const list = el.querySelector('.tabbar-tabs')!
    // A tablist owns tabs. The + used to be a direct child, which no screen
    // reader can reconcile with role="tablist" (aria-required-children: the only
    // interactive child that is not a tab).
    const buttons = [...list.children].filter((child) => child.tagName === 'BUTTON')
    expect(buttons).toHaveLength(0)
    const plus = list.nextElementSibling as HTMLElement
    expect(plus.className).toContain('tab-new')
    expect(plus.getAttribute('aria-label')).toBe('New note')
  })

  it('adds a note from the + next to the tabs', () => {
    let added = 0
    const el = strip({ onNewNote: () => added++ })
    ;(el.querySelector('.tab-new') as HTMLElement).click()
    expect(added).toBe(1)
  })

  it('paints no chrome of its own when it lives in the top bar', () => {
    const el = strip({ compact: true, onSplitRight: () => {}, onSplitDown: () => {} })
    expect(el.querySelector('.tabbar')!.className).toContain('tabbar--inline')
    expect(el.querySelector('.tab-new')).not.toBeNull()
    // Same three actions as a pane strip, just without its own bar.
    expect(el.querySelector('[aria-label="Split right"]')).not.toBeNull()
    expect(el.querySelector('[aria-label="Close pane"]')).toBeNull()
  })

  it('closes the whole pane from the X on the right', () => {
    let closed = 0
    const el = strip({ onClosePane: () => closed++ })
    const actions = Array.from(el.querySelectorAll('.tabbar-actions button')) as HTMLElement[]
    const close = actions.at(-1)!
    expect(close.getAttribute('aria-label')).toBe('Close pane')
    expect(close.querySelector('svg')).not.toBeNull()
    close.click()
    expect(closed).toBe(1)
  })

  it('offers no pane X when there is nothing to close', () => {
    const el = strip()
    expect(el.querySelector('[aria-label="Close pane"]')).toBeNull()
  })
})

describe('dragging a tab', () => {
  /** Tabs laid out 100px wide with a 2px gap, as client rects in a strip. */
  function stubTabRects() {
    const ids = ['t1', 't2', 't3']
    const original = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const index = Math.max(0, ids.indexOf(this.getAttribute('data-tab-id') ?? ''))
      const left = index * 102
      return { left, top: 0, width: 100, height: 26, right: left + 100, bottom: 26, x: left, y: 0 } as DOMRect
    }
    return () => {
      Element.prototype.getBoundingClientRect = original
    }
  }

  function drag(el: Element, type: string, x = 0) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x })
    act(() => el.dispatchEvent(event))
    return event
  }

  it('picks up a tab and fades it while it is in flight', () => {
    const restore = stubTabRects()
    try {
      const el = strip({ onDropTab: () => {} })
      const tab = el.querySelectorAll('.tab')[0] as HTMLElement
      expect(tab.getAttribute('draggable')).toBe('true')
      drag(tab, 'dragstart')
      expect(tab.className).toContain('tab--dragging')
      expect(document.body.classList.contains('tab-dragging')).toBe(true)
      drag(tab, 'dragend')
      expect(tab.className).not.toContain('tab--dragging')
      expect(document.body.classList.contains('tab-dragging')).toBe(false)
    } finally {
      restore()
    }
  })

  it('shows the gap the tab would land in, and drops it there', () => {
    const restore = stubTabRects()
    try {
      const calls: [string, string, number][] = []
      const el = strip({ onDropTab: (source, index) => calls.push([source.paneId, source.tabId, index]) })
      const list = el.querySelector('.tabbar-tabs')!
      drag(el.querySelectorAll('.tab')[0], 'dragstart')

      drag(list, 'dragover', 250)
      // The line is painted at the leading edge of the tab it would go before:
      // two midpoints (50, 152) are left of 250, so it lands before the third.
      const line = el.querySelector('.tab-drop-line') as HTMLElement
      expect(line).not.toBeNull()
      expect(line.closest('.tab')!.getAttribute('data-tab-id')).toBe('t3')

      const drop = drag(list, 'drop', 250)
      expect(drop.defaultPrevented).toBe(true)
      expect(calls).toEqual([['p2', 't1', 2]])
      expect(el.querySelector('.tab-drop-line')).toBeNull()
      expect(document.body.classList.contains('tab-dragging')).toBe(false)
    } finally {
      restore()
    }
  })

  it('puts the gap past the last tab when the pointer is at the end', () => {
    const restore = stubTabRects()
    try {
      const el = strip({ onDropTab: () => {} })
      const list = el.querySelector('.tabbar-tabs')!
      drag(el.querySelectorAll('.tab')[1], 'dragstart')
      drag(list, 'dragover', 900)
      const lines = el.querySelectorAll('.tab-drop-line')
      expect(lines).toHaveLength(1)
      // Past the last tab there is no tab to paint the line in, so the line is
      // the last child of the list and the + follows the list itself.
      expect(lines[0].nextElementSibling).toBeNull()
      expect((list.nextElementSibling as HTMLElement).className).toContain('tab-new')
    } finally {
      restore()
    }
  })

  it('keeps its tabs still when dropping is not wired up', () => {
    const el = strip()
    const tab = el.querySelectorAll('.tab')[0] as HTMLElement
    expect(tab.getAttribute('draggable')).toBe('false')
    beginTabDrag({ paneId: 'p1', tabId: 't1' })
    try {
      drag(el.querySelector('.tabbar-tabs')!, 'dragover', 250)
      expect(el.querySelector('.tab-drop-line')).toBeNull()
    } finally {
      endTabDrag()
    }
  })
})

describe('renaming a tab in place', () => {
  function doubleClick(el: HTMLElement, index: number) {
    const label = el.querySelectorAll('.tab-label')[index] as HTMLElement
    act(() => label.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
  }

  function type(input: HTMLInputElement, value: string, key?: string) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    act(() => {
      setter.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      if (key) input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    })
  }

  const inputOf = (el: HTMLElement) => el.querySelector<HTMLInputElement>('.tab-rename')

  it('opens the double-clicked title in an input, focused and selected', () => {
    const el = strip({ onRename: () => {} })
    doubleClick(el, 1)
    const input = inputOf(el)
    expect(input).not.toBeNull()
    expect(input!.value).toBe('Segunda')
    expect(document.activeElement).toBe(input)
    expect([input!.selectionStart, input!.selectionEnd]).toEqual([0, 'Segunda'.length])
  })

  it('commits the trimmed name on Enter and puts the label back', () => {
    const renamed: [string, string][] = []
    const el = strip({ onRename: (id, title) => renamed.push([id, title]) })
    doubleClick(el, 2)
    type(inputOf(el)!, '  Tercera parte  ', 'Enter')
    expect(renamed).toEqual([['t3', 'Tercera parte']])
    expect(inputOf(el)).toBeNull()
    expect(el.querySelectorAll('.tab-label')[2].textContent).toBe('Tercera')
    // Focus goes back to the tab that was being renamed, not to the body.
    expect(document.activeElement).toBe(el.querySelectorAll('.tab-label')[2])
  })

  it('leaves the name alone on Escape', () => {
    const renamed: [string, string][] = []
    const el = strip({ onRename: (id, title) => renamed.push([id, title]) })
    doubleClick(el, 0)
    type(inputOf(el)!, 'Otra cosa', 'Escape')
    expect(renamed).toEqual([])
    expect(inputOf(el)).toBeNull()
    expect(el.querySelectorAll('.tab-label')[0].textContent).toBe('Primera')
  })

  it('commits on blur, so clicking away keeps what was typed', () => {
    const renamed: [string, string][] = []
    const el = strip({ onRename: (id, title) => renamed.push([id, title]) })
    doubleClick(el, 0)
    const input = inputOf(el)!
    type(input, 'Primera bis')
    // React's onBlur listens to `focusout`, which bubbles (unlike `blur`).
    act(() => input.dispatchEvent(new FocusEvent('focusout', { bubbles: true })))
    expect(renamed).toEqual([['t1', 'Primera bis']])
    expect(inputOf(el)).toBeNull()
  })

  it('ignores an empty name and a name that did not change', () => {
    const renamed: [string, string][] = []
    const el = strip({ onRename: (id, title) => renamed.push([id, title]) })
    doubleClick(el, 0)
    type(inputOf(el)!, '   ', 'Enter')
    doubleClick(el, 0)
    type(inputOf(el)!, 'Primera', 'Enter')
    expect(renamed).toEqual([])
  })

  it('does not start renaming when the strip has nothing to write to', () => {
    const el = strip()
    doubleClick(el, 1)
    expect(inputOf(el)).toBeNull()
  })
})

function leaf(id: string): PaneLeaf {
  return singlePane(id, `note-${id}`, `tab-${id}`)
}

function renderWorkspace(tree: ReturnType<typeof splitPane>, focused: string, isMobile = false) {
  return mount(
    <Workspace
      tree={tree}
      focusedPaneId={focused}
      isMobile={isMobile}
      renderPane={(pane) => <div data-pane={pane.id}>{pane.id}</div>}
      onFocusPane={() => {}}
      onRatio={() => {}}
    />
  )
}

describe('workspace splits', () => {
  const sideBySide = splitPane(leaf('p1'), 'p1', 'row', leaf('p2'), 's1')

  it('renders both panes of a horizontal split with a draggable divider', () => {
    const el = renderWorkspace(sideBySide, 'p1')
    expect(el.querySelectorAll('[data-pane]')).toHaveLength(2)
    const divider = el.querySelector('[role="separator"]')!
    expect(divider.getAttribute('aria-orientation')).toBe('vertical')
    expect(el.querySelector('.split')!.className).toContain('split--row')
  })

  it('renders a vertical split as a column', () => {
    const tree = splitPane(leaf('p1'), 'p1', 'column', leaf('p2'), 's1')
    const el = renderWorkspace(tree, 'p1')
    expect(el.querySelector('.split')!.className).toContain('split--column')
    expect(el.querySelector('[role="separator"]')!.getAttribute('aria-orientation')).toBe(
      'horizontal'
    )
  })

  it('keeps the ratio as the flex share of each cell', () => {
    const tree = { ...(sideBySide as Extract<typeof sideBySide, { kind: 'split' }>), ratio: 0.7 }
    const el = renderWorkspace(tree, 'p1')
    const cells = Array.from(el.querySelectorAll('.split-cell')) as HTMLElement[]
    expect(cells[0].style.flex).toBe('0.7 1 0px')
    expect(cells[1].style.flex).toBe('0.3 1 0px')
  })

  it('shows only the focused pane on a phone', () => {
    const el = renderWorkspace(sideBySide, 'p2', true)
    const panes = el.querySelectorAll('[data-pane]')
    expect(panes).toHaveLength(1)
    expect(panes[0].getAttribute('data-pane')).toBe('p2')
    expect(el.querySelector('[role="separator"]')).toBeNull()
  })

  it('nests splits without a depth limit', () => {
    const tree = splitPane(
      splitPane(leaf('p1'), 'p1', 'row', leaf('p2'), 's1'),
      'p2',
      'column',
      leaf('p3'),
      's2'
    )
    const el = renderWorkspace(tree, 'p1')
    expect(el.querySelectorAll('[data-pane]')).toHaveLength(3)
    expect(el.querySelectorAll('[role="separator"]')).toHaveLength(2)
  })
})
