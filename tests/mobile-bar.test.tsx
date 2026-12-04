// @vitest-environment jsdom
//
// The phone's document bar: one document at a time, and the open documents
// managed from the bottom of the window instead of a tab strip. Search reads
// the notes the workspace already holds — there is no server-side index — so
// the tests below fix what it promises: titles first, then bodies, and nothing
// at all until the query is worth searching for.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MobileBar, type MobileTab, type SearchableNote } from '../src/components/MobileBar'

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

const tabs: MobileTab[] = [
  { id: 't1', noteId: 'n1', title: 'Nota raíz' },
  { id: 't2', noteId: 'n2', title: 'Diseño de sincronización' },
  { id: 't3', noteId: 'n3', title: 'Sin título' },
]

const notes: SearchableNote[] = [
  { id: 'n1', title: 'Nota raíz', markdown: 'texto cualquiera' },
  { id: 'n2', title: 'Diseño de sincronización', markdown: 'habla de la sincronización entre pares' },
  { id: 'n3', title: 'Sin título', markdown: 'nada que ver' },
  { id: 'n4', title: 'Reunión', markdown: 'la sincronización se rompe con dos pares' },
]

function render(overrides: Partial<React.ComponentProps<typeof MobileBar>> = {}) {
  const calls: Record<string, unknown[]> = {}
  const record = (name: string, value: unknown) => {
    calls[name] = [...(calls[name] ?? []), value]
  }
  const el = mount(
    <MobileBar
      tabs={tabs}
      activeTabId="t2"
      notes={notes}
      onActivate={(id) => record('activate', id)}
      onClose={(id) => record('close', id)}
      onOpenNote={(id) => record('open', id)}
      onNewNote={() => record('new', true)}
      onMenu={(pos) => record('menu', pos)}
      {...overrides}
    />
  )
  return { el, calls }
}

const button = (el: HTMLElement, label: string) =>
  el.querySelector<HTMLButtonElement>(`.mobile-bar-inner [aria-label="${label}"]`)!

function type(el: HTMLElement, value: string) {
  const input = el.querySelector<HTMLInputElement>('.mobile-search-field')!
  act(() => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    setValue.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  return input
}

describe('the bar', () => {
  it('carries previous, next, search, new, the count and the menu', () => {
    const { el } = render()
    const labels = [...el.querySelectorAll('.mobile-bar-inner button')].map((b) =>
      b.getAttribute('aria-label')
    )
    expect(labels).toEqual([
      'Previous note',
      'Next note',
      'Search notes',
      'New note',
      '3 open notes',
      'Note actions',
    ])
  })

  it('steps to the next and previous document, wrapping at both ends', () => {
    const { el, calls } = render()
    act(() => button(el, 'Next note').click())
    expect(calls.activate).toEqual(['t3'])
    act(() => button(el, 'Previous note').click())
    expect(calls.activate).toEqual(['t3', 't1'])
  })

  it('disables the arrows when only one document is open', () => {
    const { el } = render({ tabs: [tabs[0]], activeTabId: 't1' })
    expect(button(el, 'Next note').disabled).toBe(true)
    expect(button(el, 'Previous note').disabled).toBe(true)
  })

  it('starts a note and opens the active note menu above the bar', () => {
    const { el, calls } = render()
    act(() => button(el, 'New note').click())
    expect(calls.new).toHaveLength(1)

    act(() => button(el, 'Note actions').click())
    expect(calls.menu).toHaveLength(1)
    const pos = calls.menu[0] as { x: number; y: number }
    // The bar is fixed to the bottom: a menu opening downward would leave the
    // screen, so the position handed to the menu is above the button.
    expect(pos.y).toBeLessThan(window.innerHeight)
  })
})

describe('the open-documents panel', () => {
  it('lists the open documents, activates one and closes another', () => {
    const { el, calls } = render()
    act(() => button(el, '3 open notes').click())

    const rows = [...el.querySelectorAll<HTMLButtonElement>('.mobile-sheet-row')]
    expect(rows.map((r) => r.textContent)).toEqual([
      'Nota raíz',
      'Diseño de sincronización',
      'Sin título',
    ])
    expect(rows[1].getAttribute('aria-current')).toBe('true')

    act(() => rows[0].click())
    expect(calls.activate).toEqual(['t1'])

    act(() => button(el, '3 open notes').click())
    const close = el.querySelector<HTMLButtonElement>('[aria-label="Close Sin título"]')!
    act(() => close.click())
    expect(calls.close).toEqual(['t3'])
  })

  it('closes on Escape', () => {
    const { el } = render()
    act(() => button(el, '3 open notes').click())
    expect(el.querySelector('.mobile-sheet')).not.toBeNull()
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(el.querySelector('.mobile-sheet')).toBeNull()
  })
})

describe('search', () => {
  it('waits for a query worth searching for', () => {
    const { el } = render()
    act(() => button(el, 'Search notes').click())
    expect(el.querySelector('.mobile-sheet-list')).toBeNull()
    type(el, 's')
    expect(el.querySelector('.mobile-sheet-list')).toBeNull()
  })

  it('puts title matches before body matches', () => {
    const { el } = render()
    act(() => button(el, 'Search notes').click())
    type(el, 'sincronización')

    const rows = [...el.querySelectorAll('.mobile-sheet-row')]
    // "Diseño de sincronización" carries the word in its name; "Reunión" only
    // in its body.
    expect(rows.map((r) => r.querySelector('.mobile-sheet-name')!.textContent)).toEqual([
      'Diseño de sincronización',
      'Reunión',
    ])
  })

  it('shows why a body match matched, as a snippet', () => {
    const { el } = render()
    act(() => button(el, 'Search notes').click())
    type(el, 'rompe')
    const snippet = el.querySelector('.mobile-sheet-snippet')
    expect(snippet?.textContent).toContain('rompe')
  })

  it('quotes the text, not the markdown', () => {
    const { el } = render({
      notes: [
        ...notes,
        { id: 'n5', title: 'Encabezado', markdown: '# Título\n\n## Sección\n\n**negrita** y `código`' },
      ],
    })
    act(() => button(el, 'Search notes').click())
    type(el, 'negrita')
    const snippet = el.querySelector('.mobile-sheet-snippet')!.textContent!
    expect(snippet).toContain('negrita')
    expect(snippet).not.toContain('**')
    expect(snippet).not.toContain('`')
    expect(snippet).not.toContain('##')
  })

  it('opens a result and puts the panel away', () => {
    const { el, calls } = render()
    act(() => button(el, 'Search notes').click())
    type(el, 'reunión')
    act(() => el.querySelector<HTMLButtonElement>('.mobile-sheet-row')!.click())
    expect(calls.open).toEqual(['n4'])
    expect(el.querySelector('.mobile-sheet')).toBeNull()
  })

  it('opens the first result on Enter', () => {
    const { el, calls } = render()
    act(() => button(el, 'Search notes').click())
    const input = type(el, 'reunión')
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(calls.open).toEqual(['n4'])
  })

  it('says so when nothing matches', () => {
    const { el } = render()
    act(() => button(el, 'Search notes').click())
    type(el, 'zzzz')
    expect(el.querySelector('.mobile-search-empty')!.textContent).toContain('zzzz')
    expect(el.querySelector('.mobile-sheet-row')).toBeNull()
  })

  it('forgets the query when the panel closes', () => {
    const { el } = render()
    act(() => button(el, 'Search notes').click())
    type(el, 'reunión')
    // Inside the panel, not the bar: the helper only reaches the pill.
    act(() => el.querySelector<HTMLButtonElement>('[aria-label="Clear search"]')!.click())
    act(() => button(el, 'Search notes').click())
    expect(el.querySelector<HTMLInputElement>('.mobile-search-field')!.value).toBe('')
  })
})
