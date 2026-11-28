// @vitest-environment jsdom
/**
 * A vault import is hundreds of server writes: the bar is the only evidence the
 * run is alive, so the numbers it shows must be the real ones — never a fill
 * that overshoots the total or a count that disagrees with the fill.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ImportProgress } from '../src/components/ImportProgress'
import { t } from '../src/i18n/index.ts'

let roots: Root[] = []
let host: HTMLDivElement | null = null

function mount(done: number, total: number, variant?: 'inline' | 'floating') {
  host = document.createElement('div')
  host.id = 'root'
  document.body.appendChild(host)
  const root = createRoot(host)
  roots.push(root)
  act(() => root.render(<ImportProgress done={done} total={total} variant={variant} />))
  const bar = document.querySelector('[role="progressbar"]')
  if (!bar) throw new Error('no progressbar')
  return bar
}

function fillWidth(): string {
  const fill = document.querySelector<HTMLElement>('[data-testid="import-progress-fill"]')
  if (!fill) throw new Error('no fill')
  return fill.style.width
}

afterEach(() => {
  roots.forEach((root) => act(() => root.unmount()))
  roots = []
  document.body.innerHTML = ''
  host = null
})

describe('ImportProgress', () => {
  it('reports the running count as the accessible value', () => {
    const bar = mount(0, 12)
    expect(bar.getAttribute('aria-valuenow')).toBe('0')
    expect(bar.getAttribute('aria-valuemax')).toBe('12')
    expect(fillWidth()).toBe('0%')
    expect(document.querySelector('.import-progress-label')?.textContent).toBe(
      t('notice.importProgress', { done: 0, total: 12 })
    )
  })

  it('fills to the share of notes already written', () => {
    mount(3, 12)
    const bar = document.querySelector('[role="progressbar"]')
    expect(bar?.getAttribute('aria-valuenow')).toBe('3')
    expect(fillWidth()).toBe('25%')
    expect(document.querySelector('.import-progress-label')?.textContent).toContain('3')
    expect(document.querySelector('.import-progress-label')?.textContent).toContain('12')
  })

  it('never overfills when the count passes the plan', () => {
    const bar = mount(14, 12)
    // A full bar that reads "14 of 12" is worse than no bar: clamp both.
    expect(bar.getAttribute('aria-valuenow')).toBe('12')
    expect(fillWidth()).toBe('100%')
  })

  it('survives a plan with nothing to write', () => {
    const bar = mount(0, 0)
    expect(bar.getAttribute('aria-valuemax')).toBe('0')
    expect(fillWidth()).toBe('0%')
  })

  it('names itself from the label, not from a stray aria-label', () => {
    const bar = mount(1, 4)
    const id = bar.getAttribute('aria-labelledby')
    expect(id).toBeTruthy()
    expect(document.getElementById(id!)?.textContent).toBe(
      t('notice.importProgress', { done: 1, total: 4 })
    )
    expect(bar.hasAttribute('aria-label')).toBe(false)
  })

  it('is a card over the workspace by default', () => {
    // The popup that starts an import shows the inline one, so the floating
    // card has to stay the default for the runs that begin elsewhere.
    const bar = mount(2, 8)
    expect(bar.closest('.import-progress')?.className).toContain('import-progress--floating')
  })

  it('sits inside the popup when asked for inline', () => {
    const bar = mount(2, 8, 'inline')
    const card = bar.closest('.import-progress')
    expect(card?.className).toContain('import-progress--inline')
    expect(card?.className).not.toContain('floating')
  })
})
