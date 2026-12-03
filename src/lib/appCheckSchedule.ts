/**
 * When to initialise App Check, given that its reCAPTCHA Enterprise provider is
 * the single heaviest script on the boot path: 265 ms of script eval, ahead of
 * the app's own entry chunk, and the owner of both long tasks in a cold trace.
 *
 * Waiting for the page to settle is not enough on its own. A flat two-second
 * delay after `load` clears the paint, but it drops the same 265 ms block on the
 * user's first keystrokes — and this is a note app, so the first keystrokes are
 * the whole point. `requestIdleCallback` on its own is no better: it fires in
 * the gaps between module fetches, and its `timeout` fires it mid-sentence.
 *
 * So the gate watches the one signal that says "not now": recent input. It
 * starts once the page has loaded and the hands have been off the keyboard for
 * `quietMs`, or at once when the tab goes hidden (no frame and no keystroke to
 * block), or after `maxWaitMs` regardless of all of that.
 *
 * The cap is what keeps the wait honest. Someone typing a long note would never
 * be quiet, and the session would go without a token for its whole life — the
 * exact blind spot the deferral was supposed to shrink, only silent.
 */

/** Hands off the keyboard for this long counts as quiet. */
const DEFAULT_QUIET_MS = 2_000
/** Start anyway after this long, so a long typing session still gets a token. */
const DEFAULT_MAX_WAIT_MS = 30_000
/** How often the gate re-checks. Timers are throttled in a hidden tab, which is
 *  why `visibilitychange` is a listener and not a poll. */
const DEFAULT_TICK_MS = 500

/** Input that means the user is working. Passive: the gate only observes. */
const INPUT_TYPES = ['keydown', 'pointerdown', 'compositionstart'] as const

export interface AppCheckGate {
  quietMs?: number
  maxWaitMs?: number
  tickMs?: number
}

/**
 * Runs `start` when the user is not working, or when the tab is hidden, or after
 * the cap. Never runs it twice. Returns a cancel for the not-started case.
 */
export function scheduleAppCheck(start: () => void, gate: AppCheckGate = {}): () => void {
  const quietMs = gate.quietMs ?? DEFAULT_QUIET_MS
  const maxWaitMs = gate.maxWaitMs ?? DEFAULT_MAX_WAIT_MS
  const tickMs = gate.tickMs ?? DEFAULT_TICK_MS

  const doc = typeof document === 'undefined' ? undefined : document
  const win = typeof window === 'undefined' ? undefined : window

  // No document means there is no paint to defer behind: the node test
  // environment, or an SSR pass. Reading `readyState` unguarded threw here once,
  // the throw was swallowed by the caller's catch, and Firestore silently stayed
  // uninitialised — which broke id reservation.
  if (!doc || !win) {
    start()
    return () => {}
  }

  // Aliased so the hoisted handlers below see the narrowed types: control-flow
  // narrowing does not reach a function declared before the guard ran.
  const page = doc
  const shell = win

  let started = false
  let ticker: ReturnType<typeof setInterval> | undefined
  let loadedAt = 0
  let lastInput = Date.now()

  const detach = () => {
    if (ticker !== undefined) clearInterval(ticker)
    ticker = undefined
    page.removeEventListener('visibilitychange', onVisibility)
    shell.removeEventListener('load', onLoad)
    for (const type of INPUT_TYPES) shell.removeEventListener(type, onInput, { capture: true })
  }

  const startOnce = (urgent: boolean) => {
    if (started) return
    started = true
    detach()
    // The provider's eval is one uninterruptible block, so it should not land on
    // top of whatever the app happens to be doing. A hidden tab has nothing to
    // interrupt, and its idle callbacks are throttled anyway.
    if (!urgent && typeof requestIdleCallback === 'function') {
      requestIdleCallback(start, { timeout: 1_000 })
    } else {
      start()
    }
  }

  const check = () => {
    const now = Date.now()
    if (page.visibilityState === 'hidden') startOnce(true)
    else if (now - loadedAt >= maxWaitMs) startOnce(false)
    else if (now - lastInput >= quietMs) startOnce(false)
  }

  function onVisibility() {
    if (page.visibilityState === 'hidden') startOnce(true)
  }

  function onInput() {
    lastInput = Date.now()
  }

  function onLoad() {
    loadedAt = Date.now()
    page.addEventListener('visibilitychange', onVisibility)
    for (const type of INPUT_TYPES) {
      shell.addEventListener(type, onInput, { capture: true, passive: true })
    }
    ticker = setInterval(check, tickMs)
    check()
  }

  if (page.readyState === 'complete') onLoad()
  else shell.addEventListener('load', onLoad, { once: true })

  return () => {
    if (started) return
    detach()
    shell.removeEventListener('load', onLoad)
    started = true
  }
}
