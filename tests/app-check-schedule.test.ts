import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { scheduleAppCheck } from '../src/lib/appCheckSchedule'

/**
 * The gate exists because App Check's provider is the heaviest script on the
 * boot path (265 ms of eval, both long tasks in a cold trace). Deferring it by a
 * flat 2 s moved that cost from the paint to the first keystroke, which is worse
 * for a note app: these tests pin the cost away from the user's hands and pin
 * the cap that keeps a typing session from losing its token entirely.
 */

interface FakeWindow extends EventTarget {
  document?: never
}

let win: FakeWindow
let doc: {
  readyState: string
  visibilityState: string
  addEventListener: EventTarget['addEventListener']
  removeEventListener: EventTarget['removeEventListener']
}

function installDom(readyState = 'loading') {
  win = new EventTarget() as FakeWindow
  const docTarget = new EventTarget()
  doc = {
    readyState,
    visibilityState: 'visible',
    addEventListener: docTarget.addEventListener.bind(docTarget),
    removeEventListener: docTarget.removeEventListener.bind(docTarget),
  }
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', doc)
  return { docTarget, win }
}

let docTarget: EventTarget

const hide = () => {
  doc.visibilityState = 'hidden'
  docTarget.dispatchEvent(new Event('visibilitychange'))
}

const key = () => win.dispatchEvent(new Event('keydown'))
const load = () => win.dispatchEvent(new Event('load'))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('requestIdleCallback', undefined)
  ;({ docTarget } = installDom())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('app check gate', () => {
  it('starts nothing before the page has loaded', () => {
    const start = vi.fn()
    scheduleAppCheck(start)
    vi.advanceTimersByTime(10_000)
    expect(start).not.toHaveBeenCalled()
  })

  it('starts once the page has been loaded and quiet for two seconds', () => {
    const start = vi.fn()
    scheduleAppCheck(start)
    load()
    vi.advanceTimersByTime(1_999)
    expect(start).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('a keystroke restarts the quiet window instead of counting down through it', () => {
    const start = vi.fn()
    scheduleAppCheck(start)
    load()
    vi.advanceTimersByTime(1_500)
    key()
    vi.advanceTimersByTime(1_000)
    expect(start).not.toHaveBeenCalled() // 2.5 s after load, but 1 s after the keystroke
    vi.advanceTimersByTime(1_000) // 2 s since the keystroke
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('starts at once when the tab is hidden: no frame, no keystroke to block', () => {
    const start = vi.fn()
    scheduleAppCheck(start)
    load()
    vi.advanceTimersByTime(500)
    expect(start).not.toHaveBeenCalled()
    hide()
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('starts anyway after thirty seconds, so a long typing session still gets a token', () => {
    const start = vi.fn()
    scheduleAppCheck(start)
    load()
    for (let i = 0; i < 300; i++) {
      vi.advanceTimersByTime(100)
      key() // never quiet
    }
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('starts only once, however many ticks pass afterwards', () => {
    const start = vi.fn()
    scheduleAppCheck(start)
    load()
    vi.advanceTimersByTime(2_000)
    vi.advanceTimersByTime(60_000)
    hide()
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('cancel stops a start that has not happened yet, and marks nothing started', () => {
    const start = vi.fn()
    const cancel = scheduleAppCheck(start)
    load()
    cancel()
    vi.advanceTimersByTime(60_000)
    hide()
    expect(start).not.toHaveBeenCalled()
  })

  it('starts immediately when there is no document to defer behind', () => {
    // The node test environment, and an SSR pass: reading readyState unguarded
    // threw, the throw was swallowed by the caller's catch, and Firestore stayed
    // uninitialised.
    vi.stubGlobal('document', undefined)
    vi.stubGlobal('window', undefined)
    const start = vi.fn()
    scheduleAppCheck(start)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('starts immediately when the page had already loaded before the call', () => {
    ;({ docTarget } = installDom('complete'))
    const start = vi.fn()
    scheduleAppCheck(start)
    vi.advanceTimersByTime(0)
    // Loaded long ago: the quiet window still applies, but from now, not from a
    // load event that will never fire again.
    expect(start).not.toHaveBeenCalled()
    vi.advanceTimersByTime(2_000)
    expect(start).toHaveBeenCalledTimes(1)
  })
})
