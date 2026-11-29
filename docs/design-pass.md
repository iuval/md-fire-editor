# Design pass — investigation, then an ordered skill pipeline

Goal: improve the UI/UX of the editor app without reopening decisions that are already fixed, and
without spending the pass on taste arguments. This document has two halves: what the investigation
measured (so the work targets real defects), and the order in which the available skills get run
(so each phase lowers the cost of the next and leaves a gate behind it).

---

## 1. What the pass is meant to fix — measured, not assumed

Baseline taken on the running dev server (`localhost:5173`, default design `nordico`, dark
appearance chosen, viewport 1440×900). Every number below is from a computed-style / geometry
probe, not from a screenshot.

| # | Finding | Measurement | Consequence |
|---|---------|-------------|-------------|
| M1 | **No reading measure in the note pane** | `p` width **1120px** @ 16px/26.4px → **≈142 chars/line**; `h1` also 1120px @ 24.8px → ≈91 chars/line | Body copy is roughly 2× the 60–75ch ideal; the line is hard to track and the text column grows without bound as the window widens. Highest-leverage typographic fix in the app. |
| M2 | **Heading is painted as a full-bleed tint block** | `h1` box = 1120×32px, background spans the whole column | Reads like a text selection or a giant button; it is the loudest thing on the page and it is not content. |
| M3 | **The file tree overflows its 240px sidebar** | `.file-list` clientWidth **239** / scrollWidth **352**; 599 with a long name in view; row boxes **336px** wide starting at x=8 | Rows are deliberately `width: max-content` (see CSS comment at `src/index.css:462`) so names stay readable — but the *count column* then lands at x≈544, i.e. off-canvas. The number you would compare against is the part that gets cut. Horizontal scroll in a 240px column has no visible affordance. |
| M4 | **Chrome type is tiny relative to the document** | tab label **12.5px** in a 34px strip; sidebar rows 32px tall | Chrome reads as a utility bar next to a 16px document; fine for density, but the ratio is not a decision anyone made explicitly. |
| M5 | **The product's differentiator is buried, not absent** | meter lives in Settings ▸ Usage (`AppTree.tsx:1977`), two clicks from the note; presence exists as live carets (`CollaborativeEditor.tsx:121`) but no persistent "who is here" | Nothing on the working surface says the note is collaborative or metered — exactly the two things Obsidian cannot do. `docs/design-directions.md` D4/D9 are still open for this reason. |

Reproduce (desktop, note open):

```js
// preview_evaluate on the running app; returns the numbers above
const p = [...document.querySelectorAll('.ProseMirror p')].find(x => x.textContent.length > 80)
const l = document.querySelector('.file-list')
({ pWidth: Math.round(p.getBoundingClientRect().width),
   fileList: { cw: l.clientWidth, sw: l.scrollWidth } })
```

Caution learned the hard way in this session: the same probe returned **77 chars/line** on the first
run because the tab was still at 390px wide from a mobile check. Any measure gate must assert the
viewport width first, or it reports a fake pass. That is exactly what `verify-measurement-scripts`
exists for, and it belongs in the gate list, not in the "nice to have" list.

### Static inventory (context for the phases)

- `src/index.css` — **4,697 lines**; **6** `@media` blocks, **13** `:focus-visible` rules, **4**
  `prefers-reduced-motion` blocks. Tokens exist (`--font-reading`, `--font-mono`, `--color-*`,
  `@property`-registered colors with a theme-change fade) but presentation is still largely
  per-selector.
- `src/lib/theme.ts` — **12** designs, 6 authored light + 6 authored dark, `nordico` default;
  colour is user-owned (D6/D7), so no skin can be defined by palette.
- 34 components, one global stylesheet, no design-system file in the repo beyond
  `docs/design-directions.md` (a decision log, not an argument).
- Tooling that does **not** exist: no `axe`, no `lighthouse` CLI. Accessibility/SEO/best-practices
  audits must come from Chrome DevTools MCP `lighthouse_audit` (which explicitly **excludes
  performance**) plus `performance_start_trace`; bundle budget is already enforced by
  `tests/bundle-budget.test.ts`; production reachability by `scripts/check-site.mjs`.

---

## 2. Already decided — do not reopen

From `docs/design-directions.md`: **D1** Signal as the base (7px radius, soft cards, sans, accent in
tenue fills), **D2** audience = Obsidian migrants, skeleton stays, **D2b** theme-only scope, **D5**
sans document + mono metadata, **D6** accent usage, **D7** appearance follows the chosen design,
**D10** Lucide 1.5px outline, **D13/D14** catalogue 6+6, no appearance switch.

Still open, and therefore *inside* this pass: **D4** where the prepaid usage meter lives, **D8**
which of the 4,697 CSS lines get rewritten vs. discarded, **D9** the first product "surprise".

Consequence: the pass is **not** a re-brand. It is a legibility + consistency + product-difference
pass on a system whose palette and direction are settled.

---

## 3. Ordering principles

1. **Evidence before taste.** A defect list with numbers (px, chars, ratios, node counts) before any
   edit, or every later phase turns into a preference debate.
2. **Subtract before adding.** Removing controls and full-bleed surfaces costs nothing and makes
   every following measurement cleaner. `distill` therefore precedes `normalize` and `bolder`.
3. **Structure before surface.** Measure, overflow and density first; colour, motion, personality
   later. Surface decisions made on a moving frame get paid for twice.
4. **Consistency before character.** `bolder`/`quieter`/`colorize` are multipliers; applied to an
   inconsistent surface they multiply inconsistency. `normalize` must land first.
5. **Character before motion.** `animate` amplifies the existing hierarchy — animating an unresolved
   hierarchy animates confusion.
6. **Content and edge cases before final polish.** `clarify`/`harden` change strings and box heights;
   `polish` run earlier is thrown away.
7. **Gates per phase, strictly sequential.** Never batched, never parallel (interleaved output has
   produced false clean runs in this repo's history): tests → flake repeat → lint → build → literal
   greps on the bundle → stale-reference grep → HTTP probe of the dev server → open the page.
8. **Accessibility remediation last among fixes, first among claims.** Contrast work depends on final
   tokens; the *claims* about contrast must come from the audit JSON, never from hand arithmetic.

---

## 4. The pipeline

| Phase | Skills, in order | Output | Gate (before the next phase starts) |
|-------|------------------|--------|-------------------------------------|
| **P0 Direction** | `design-direction` (with `frontend-design` as the reference library) | `DESIGN.md` — stance, signature move, constraints, "what breaks if you violate it" | Doc cites M1–M5 and closes nothing it does not own; every later skill can point at a clause instead of asking |
| **P1 Diagnosis ✓** | `critique` → `audit` → `lighthouse_audit` + `performance_start_trace` baseline | `docs/design-audit.md` — 17 findings, deduped, with evidence | Done: the list went back to the user and was applied. |
| **P2 Structure ✓** (applied) | `adapt` (+ `stacking-context-check` only if layering changes) | measure cap, heading treatment, tree overflow, 390/1024/1440 behaviour | `file-list.scrollWidth ≤ clientWidth`; **60–75 ch** in the note pane at 1440 and 1024; no target <24px; screenshots at 3 widths × light/dark |
| **P3 Subtraction ✓** (applied) | `distill` | controls and full-bleed surfaces removed | Count of interactive elements per screen goes down, not up; no capability lost |
| **P4 Consistency ◐** (applied except the spacing ladder) | `normalize` → `extract` (only if ≥3 real duplications) | per-surface exceptions collapsed into tokens; answers **D8** | No new raw hex/px in components; built CSS literals grepped (`verify-built-assets`); unit tests green |
| **P5 Character** | `quieter` (chrome) → `bolder` (product-difference surfaces only) → `colorize` (state semantics only) | **D4** usage meter + **D9** first surprise made visible; one accent gesture per screen | Every change cites a `DESIGN.md` clause; contrast of any new pair read from Lighthouse JSON; before/after pairs archived |
| **P6 Motion** | `animate` → `delight` | one duration/easing scale; reduced-motion parity | 100% of new transitions have a `prefers-reduced-motion` off-switch; no layout shift in a before/after trace |
| **P7 Human factors** | `clarify` → `onboard` → `harden` | strings in `src/i18n/en.ts`, first-visit and empty-workspace flows, edge cases | A test per hardening item (long name, 251 tags, offline, sync error, RTL); i18n key coverage |
| **P8 Perf + a11y remediation ✓** | `optimize` → `a11y-contrast-precise` → `lighthouse-stabilize` | bundle + trace fixes; contrast fixes at exact axe values | Done: CLS 0.00 across 6 cold traces, 24-combination contrast sweep green. The canvas chunk split was kept for TBT (196→158 ms) after it failed to move LCP; see the A/B table in `docs/design-audit.md`. |
| **P9 Ship** | `polish` → `verify-built-assets` → `seo-wiring-check` → `opencode-diff-scan` (pre-merge guard) | final pass + deploy evidence | Full sequential gate, `git status --short`, no commit without approval |

---

## 5. Phase detail

### P0 — write the argument, not another decision log

`docs/design-directions.md` answers *what was chosen*; no file answers *why this and what breaks*.
`design-direction` produces that file: the governing stance ("a document, not a panel"), the
signature move (whatever M2 and M4 become), and the constraints that force the rules — mono only in
metadata because it marks data as instrumentation; accent used once per screen because the palette
is user-owned.

This is also the phase that disarms the `STOP and ask the user` blocks inside `bolder` and
`normalize`: their context gate wants audience, tone and constraints, and the repo already states all
three. Writing them into one file is cheaper than answering the same questions per skill.

### P1 — diagnosis, read-only

`critique` first (design director: hierarchy, information architecture, emotional resonance) then
`audit` (a11y/perf/theming/responsive with severity). They overlap; merge into one list and drop each
duplicate. Add the baseline audits (Chrome DevTools MCP) as evidence rows rather than verdicts.

Deliberately **not** in P1: any fix. The value of this phase is a list the user can re-rank before
CSS starts moving.

### P2 — structure

`adapt` owns M1, M2, M3, M4. Acceptance is numeric:

- `p` measure ≤ 75ch (and ≥ 60ch) at 1440, 1280, 1024 — asserted with the viewport width in the probe.
- `.file-list` scrollWidth ≤ clientWidth with the longest name in the workspace; the count stays
  reachable (either it moves into the row's flex flow or the row truncates with a tooltip).
- heading no longer full-bleed; its decoration, if any, is bounded to the text.
- 390px: drawer, 44px targets (already true for the tab strip), editor usable.

`stacking-context-check` only runs if the tree/dialog layering changes; it is a checklist, not a
phase.

### P3 — subtraction

`distill` before any amplification. Chrome currently offers four header buttons, a rail, a panebar
and a tab strip; the doc's anti-Obsidian list objected to the ribbon and to chevrons and both are
still present (D2 kept the skeleton, which is defensible — but each control must earn its place).
Nothing visual goes in that cannot be justified by a task. Output: a shorter inventory.

### P4 — consistency

`normalize` is the phase that answers **D8**: it inventories every per-surface exception (the 13
focus-visible rules, 6 media queries, 4 reduced-motion blocks, the 4,697 lines) and collapses them
into tokens plus a handful of named variants. `extract` runs *only* if ≥3 duplications survive that
normalization — the YAGNI guard; a design-system component invented for one dialog is a net loss.

### P5 — character

Order matters: **quieter** on chrome first, to establish the restraint baseline; then **bolder**,
spending the accent in exactly one place per screen — and the place is chosen by the product thesis,
not by taste: presence, metered usage, per-document versioning. That is where **D4** and **D9** get
closed. `colorize` is scoped to state semantics (sync, save, error, success, collaborator colour) and
must derive from the accent, because the palette belongs to the user.

Guardrails: one `bolder` gesture per screen, no gradients/glass/neon (the AI-slop traps the skill
names explicitly), and every gesture traceable to a `DESIGN.md` clause.

### P6 — motion

`animate` defines the scale (one duration set, one easing set) and applies it to state changes that
today happen instantly. `delight` adds the single D9 moment. The gate is parity, not prettiness: every
new transition must have a reduced-motion counterpart, and none may cause layout shift.

### P7 — human factors

`clarify` (strings, error text, microcopy — through `src/i18n/en.ts`, never inline), `onboard` (first
visit, empty workspace, guest draft — `docs/onboarding-first-visit.md` exists and must not be
contradicted), `harden` (long names, 251 tags, huge trees, offline, sync error, text overflow, RTL).
Each hardening item ships with the test that proves it.

### P8 — perf and accessibility remediation

`optimize` uses the existing budget test and a trace, not guesswork. `a11y-contrast-precise` fixes only
what the audit JSON reports, using the reported values — no hand-computed ratios.
`lighthouse-stabilize` governs the numbers that get reported: repeats, medians, observed vs
throttled, cold start after deploy.

Note the tooling split: `lighthouse_audit` covers accessibility/SEO/best-practices and **not**
performance; performance comes from `performance_start_trace`. A report that claims a Lighthouse
performance score from the audit tool would be wrong.

### P9 — ship

`polish` last, then `verify-built-assets` (literal greps in the built CSS/JS + explicit-URL probes),
`seo-wiring-check` on the public pages (`/pricing`, `/downloads`, `/info/`, `llms.txt`, `sitemap.xml`,
which have their own prerender tests), and `opencode-diff-scan` as a pre-merge security guard on the
branch. Then the sequential gate and a `git status --short` report; nothing is committed without an
explicit ask.

---

## 6. Skill inventory — all 46, classified

**In the pass (23):** `design-direction`, `frontend-design` (reference for every phase), `critique`,
`audit`, `adapt`, `distill`, `normalize`, `extract`, `quieter`, `bolder`, `colorize`, `animate`,
`delight`, `clarify`, `onboard`, `harden`, `optimize`, `polish`, `a11y-contrast-precise`,
`lighthouse-stabilize`, `verify-built-assets`, `seo-wiring-check`, `stacking-context-check`
(conditional in P2).

**Execution technique (2):** `atomic-batch-edit` (every multi-file CSS/TSX batch in P2–P5 — verify each
replacement, fail loud), `verify-measurement-scripts` (any probe written for P1/P2/P6 — the 77-vs-142
chars/line incident is the exact failure it prevents).

**Conditional, decided by findings (3):** `selector-cycle` (only if P5 ships a compact selector such as
keyboard/measure/density — it is a component recipe, not a review); `ssr-smoke-test` (only if a
component must be measured without a browser, as the repo already does with jsdom);
`opencode-diff-scan` (P9 pre-merge guard).

**Out of scope for a design pass (18):** `teach-impeccable` (its questionnaire output already exists
as `design-directions.md` — a doc beats an interview here), `mvp-slice-validation` (the product is
live), `polite-style-write` (no host page whose styles we borrow), `seam-test-coordinate-contracts` and
`e2e-process-spawn-testing` (canvas/daemon contracts, untouched by this pass), `graceful-shutdown-pattern`,
`macos-app-uninstall`, `macos-launchd-app-lifecycle`, `ca-trust-audit`, `movable-dates`,
`find-skills`, `oh-my-opencode-slim`, `opencode-deep-scan`, `opencode-security-scan`,
`opencode-triage`, `opencode-validation`, `opencode-track-findings`, `opencode-fix-finding`
(security workflow — only `diff-scan` touches this pass).

---

## 7. Execution rules

- One phase at a time, each ending in its gate. No phase starts on a red gate.
- Gates run **sequentially**, with `PASS=n FAIL=n` counters read from a file when the output is
  compacted.
- Before/after screenshots land in `.shots/` named by phase (`p2-measure-1440-light.png`, …); the
  pass claims nothing visual that is not either measured or paired.
- Budget: P0 0.5h, P1 2h, P2 3h, P3 1h, P4 4h, P5 3h, P6 2h, P7 3h, P8 2h, P9 1.5h — ~22h of work,
  with P1 returnable before anything is edited.
- Working tree stays uncommitted per phase; the phase report states modified/untracked counts.

## 8. Kill criteria

Stop and re-decide (rather than push through) if any of these happens:

1. P2 cannot reach 60–75ch without breaking split-pane behaviour → measure becomes a user setting, and
   that decision returns to the direction doc before any CSS is written.
2. P4 normalization needs more than ~15 new tokens → the token system, not the CSS, is the problem;
   re-open D8 instead of adding tokens one at a time.
3. P5 needs a second accent gesture per screen to "work" → the direction is wrong, not the magnitude;
   escalate to D1 rather than stacking accents.
4. A gate cannot be run in this environment (e.g. Lighthouse MCP attached to the wrong page) → fix the
   measurement before trusting any number; never substitute an estimate.
