// The scale, as a test.
//
// `normalize` collapsed the sheet's drift once (17 radii → 3, 17 type sizes → 10,
// five durations → 3). A one-off cleanup is not a system: without a gate the next
// selector that "needs" 9px and the next 250ms fade reintroduce exactly what was
// removed, one defensible exception at a time. This file is that gate.
//
// It reads `src/index.css` as text on purpose: computed styles cannot see a
// declaration that never applies to a mounted element, and most of the sheet is
// dialogs, menus and phones.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

/** Chrome: label, fact, control, row, section title. Document: body. Display: numbers and headlines. */
const TYPE_SCALE = ['10.5px', '11.5px', '12.5px', '13.5px', '15px', '16px', '20px', '22px', '24px', '28px']

/** controls, panels/cards/menus, pills. `50%` is an avatar, `0` a seam. */
const RADIUS_SCALE = ['4px', '7px', '999px', '50%', '0', '1px', 'inherit']

const MOTION = ['var(--motion-fast)', 'var(--motion-base)', 'var(--motion-slow)', '0s', 'none']

describe('the sheet keeps its scale', () => {
  it('sets no font size outside the ratified ladder', () => {
    const sizes = [...css.matchAll(/font-size: ([^;\n]+)/g)].map((match) => match[1].trim())
    // The editor's own scale is relative (`em`), so it follows the reader's size.
    const literal = sizes.filter((size) => /px$/.test(size))
    expect(literal.length).toBeGreaterThan(100)
    expect([...new Set(literal)].sort()).toEqual([...TYPE_SCALE].sort())
  })

  it('uses three radii, not ten', () => {
    const radii = [...css.matchAll(/border-radius: ([^;\n]+)/g)].map((match) => match[1].trim())
    const allowed = [...RADIUS_SCALE, 'var(--radius-control)', 'var(--radius-panel)']
    const shapes = radii.filter((radius) => !allowed.includes(radius))
    // Corner shorthands are the same tokens in a different order.
    const shorthand = /^(7px 7px 0 0|var\(--radius-control\) var\(--radius-control\) 0 0)$/
    expect(shapes.filter((radius) => !shorthand.test(radius))).toEqual([])
  })

  it('measures the text column in rem, never em or ch', () => {
    // `em` resolves against the element's own size (the 29.6px note title got a
    // 1065px cap), and `ch` is the width of a `0`, which overshoots Inter by a fifth.
    expect(css).toMatch(/--measure: 36rem;/)
    expect(css).not.toMatch(/--measure: [0-9.]+(em|ch);/)
  })

  it('animates with the three motion tokens and nothing else', () => {
    const lines = css.split('\n').filter((line) => /transition:/.test(line))
    expect(lines.length).toBeGreaterThan(10)
    for (const line of lines) {
      // `transition: none` and the palette's `color-scheme 0s` stay as they are.
      if (/transition: none/.test(line)) continue
      const durations = [...line.matchAll(/(^|[\s,(])([0-9.]+m?s|cubic-bezier[^,\n]*)/g)].map((m) => m[2])
      for (const value of durations) {
        if (value.startsWith('cubic-bezier')) continue
        expect(MOTION, line.trim()).toContain(value)
      }
    }
  })

  it('keeps one easing for every transition it declares', () => {
    const bare = new Set(['ease', 'ease-in', 'ease-out', 'ease-in-out'])
    const offenders: string[] = []
    for (const line of css.split('\n').filter((l) => /transition:/.test(l))) {
      for (const token of line.replace(/transition:/, '').split(/[\s,]+/)) {
        // `linear` is the spinner; a bare easing name means the token was bypassed.
        if (bare.has(token)) offenders.push(`${token} in ${line.trim()}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('defines the motion tokens as literals, never as references to themselves', () => {
    // A find/replace once rewrote `--motion-fast: 120ms` into
    // `--motion-fast: var(--motion-fast)`, which is valid CSS, resolves to
    // nothing, and silently removed every fade in the app. The text assertions
    // above cannot see that; this one can.
    for (const token of ['--motion-fast', '--motion-base', '--motion-slow', '--ease-out']) {
      const declaration = css.match(new RegExp(`${token}: ([^;\n]+)`))
      expect(declaration, token).not.toBeNull()
      expect(declaration![1].trim(), token).not.toContain('var(')
    }
    expect(css).toMatch(/--motion-fast: 120ms;/)
    expect(css).toMatch(/--motion-base: 160ms;/)
  })

  it('switches every transition off when the reader asks for no motion', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(block).toMatch(/transition-duration: 0\.01ms !important/)
    expect(block).toMatch(/animation-duration: 0\.01ms !important/)
  })

  it('moves only what a layout pass does not have to re-run', () => {
    // The sidebar is the one exception: the shell's flex line gives its width
    // back, so the collapse has to move a margin, not a transform.
    const layout = css
      .split('\n')
      .filter((line) => /transition:/.test(line))
      .filter((line) => /(margin|padding|width|height|top|left)/.test(line))
      .map((line) => line.trim())
    for (const line of layout) {
      const allowed = /margin-left \S+ |transition: width \S+ |visibility /
      expect(allowed.test(line), line).toBe(true)
    }
  })
})
