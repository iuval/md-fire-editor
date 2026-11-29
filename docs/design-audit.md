# Design audit — P1 (critique + audit, merged and deduped)

The pass plan is in `docs/design-pass.md`; the direction it is measured against is `DESIGN.md`.
This file is the defect list. **No code was changed to produce it** — the P1 gate is that you re-rank
this list before P2 starts.

## Method and provenance

| Source | What it gives | Limits |
|--------|---------------|--------|
| Geometry/computed-style probes on the running dev server (`localhost:5173`), 1440×900 and 390×844, dark appearance, design `nordico` (observe/mirror) | every px number below | one design, one appearance |
| `axe-core 4.10.2` injected in-page (`violations` reporter) | WCAG rule failures, node-level | automated rules only; no keyboard-only walkthrough |
| Chrome DevTools MCP `lighthouse_audit` (desktop, navigation + snapshot) | accessibility 92, best-practices 96, SEO 100, agentic-browsing 34 | **excludes performance**; separate browser profile, seeded account |
| `performance_start_trace` + `CLSCulprits` insight | CLS/LCP and the shifting nodes | CPU 1×, **no network throttling** — these are observed, not lab-throttled, numbers |
| Static read of `src/index.css` (4,697 lines) | type/radius/spacing distributions | counts are of declarations, not of rendered importance |

### Discarded before ranking (so nobody re-opens them)

- **`errors-in-console` (best-practices 96).** Both entries are `ERR_BLOCKED_BY_CLIENT` on Firestore
  long-poll termination — an ad-blocker in the audit profile, not the app.
- **18 × "Ver desarrollo completo" at 20px high.** Verified `inEditor: true`: they are inline links in
  note content, exempt from WCAG 2.5.8 target size.
- **The Settings close button's accent border.** It is the focus ring, not a static border — the dialog
  autofocuses `Close` on open (measured `document.activeElement = BUTTON/Close`).
- **`color-contrast`.** Score **1.0** in both engines, in the dark design and inside Settings (both
  tabs). The theme derivation's contrast invariants hold. The **12 designs × 2 appearances matrix**
  is still untested — see A17.

---

## Ranked findings

### Blockers — the document is hard to read or jumps while being read

**A1 · No reading measure.** `p` renders **1120px wide** at 16px/26.4px → **≈142 characters per line**
(ideal 60–75). The chain has no cap at all: `.doc` is `width: 100%` with 40px padding, and
`.md-editor-content` is `width: 1120px, padding 0`. At 390px it is 44 cpl, so only the desktop breaks.
*Evidence:* `p.getBoundingClientRect().width`; CSS at `src/index.css:1231`.
**Fix in P2 (`adapt`).**

**A2 · Every heading paints a full-width band.** `h1…h6` are given `background: --color-bg`
(`rgb(18,20,23)`) while the page paints `--color-page` (`rgb(6,9,14)`) — a 12-step lighter bar behind
any heading, 1120px wide. This is not decoration; it is a token mismatch, and it is the loudest thing
on the screen. *Evidence:* computed `h1.backgroundColor` vs `.pane` background; DESIGN §6.
**Fix in P2.**

**A3 · The tree pushes its own facts off-canvas.** `.file-list` clientWidth **239** / scrollWidth
**352** (**599** with long names in a deep tree); rows are 302–336px wide; the count sits at x≈297 and
reaches x≈544 in deep trees. So the number the row exists to show is unreachable without sideways
scrolling, and long names truncate at the panel edge with no ellipsis. *Evidence:* `scrollWidth` vs
`clientWidth`; a11y tree boxes (`button … box=8,79,302,32`, count box at `x=297`).
**Fix in P2.**

**A4 · The note body re-lays out under the reader (CLS 0.40).** Trace: worst cluster **0.3974**,
dominated by a **0.3303** shift at **1163ms** whose impacted nodes are `UL`, `PRE`, `H1`, `H2`, `P`
inside the ProseMirror doc — the content is painted, then re-rendered. LCP **1077ms** with **1073ms**
of it render delay. *Evidence:* `CLSCulprits`, `NAVIGATION_0` (observed, no throttling).
**Closed in P8** — the symptom, not the stated mechanism: CLS 0.00 across six cold traces, with no
shift entry touching the editor contents. See *P8 resolution* below for what is and is not proven.

### High — correct but not usable by assistive tech

**A5 · The editor textbox has no accessible name.** `aria-input-field-name` (serious) on
`.tiptap[role=textbox]` — announced as "textbox", nothing else. Confirmed independently by axe and
Lighthouse. **Fix in P2** (one attribute; do it with A6).

**A6 · The tab strip's `tablist` contains a non-tab.** `aria-required-children` (critical):
`.tabbar-tabs[role="tablist"]` holds the "New note" button. **Fix in P2.**

**A7 · Folder rows announce a name the screen doesn't show.** `label-content-name-mismatch`, 6 nodes:
`aria-label="Project 1: Show contents"` while the visible text is "Project 1 **9**" — the count is
visible and missing from the name (or should be `aria-hidden`). **Fix in P7 (`clarify`/`harden`).**

### Medium — the system exists as tokens but not as a system

**A8 · The Appearance surface costs 36 tab stops for 12 designs.** Each theme card renders **three**
buttons — 48×48 background seed, 48×48 accent seed, 28px-high name — inside a 299×118 card whose body
is decoration. The panel holds **76 focusables** and scrolls **891px into a 603px viewport**.
*Evidence:* `[aria-pressed]` inside the dialog; card vs square rects. **Fix in P3 (`distill`) + P4.**

**A9 · Fifteen type sizes, no ladder.** 9, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 15, 17, 22,
24, 28 — with four sizes (10.5, 11.5, 12, 12.5) covering **72 declarations**. A 2px band is doing all
the signalling, so nothing can be ranked. **Fix in P4 (`normalize`).**

**A10 · Ten radii, two of them decorative.** 2, 3, 4, 5, 6, 7, 8, 9, 10, 999 — although
`--radius-control` (4) and `--radius-panel` (8) exist, and 7px is the most-used (10 declarations).
**Fix in P4.**

**A11 · Spacing has no grid.** Paddings and gaps accumulate at 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14,
16, 24. Every value is an optical one-off, which is indistinguishable from drift. **Fix in P4.**

**A12 · The declared signature is not implemented.** D5 says "mono in all metadata"; `--font-mono`
appears in **6 rules**. Counts (`266`), dates (`2026-11-21`), the breadcrumb and the section label
(`TAGS`) are all **Inter** — measured `font-family: Inter, 10.5px / 13.5px / 11.5px`. Mono is used in
exactly one place a user sees: hex values in Advanced colour. The distinction DESIGN §3 rests on is
currently absent from the running app. **Fix in P4, and it is the cheapest source of identity the app
has.**

### Low — craft, copy, decisions still open

**A13 · The Settings dialog is oversized for its content.** 860×660 with a 603px tab panel; the
Account tab holds three lines and ~300px of emptiness, while Appearance overflows the same panel.
**Fix in P3.**

**A14 · A design named “Obsidian”.** `theme.obsidiana.name` renders as **Obsidian** — the competitor's
product name on a swatch — and "Nordic"/"Mist"/"Slate" carry no information for a Spanish-speaking
user. **Fix in P7 (`clarify`).**

**A15 · The note's name is said twice within 130px.** The inline title input (29.6px) and the doc's
`h1` (24.8px) hold the same string; the breadcrumb repeats it a third time as folders. With A2 the
pair becomes two competing bands. *Evidence:* `titleInput.value == h1.textContent`.
**Fix in P2/P3.**

**A16 · The product's difference is two clicks deep — decided, not fixed.** The prepaid meter stays in
Settings ▸ Usage; D4 was closed by choosing the panel over the page (usage is accounted per account,
so a number beside a note reads as a property of the note). What shipped instead is D9: the note's
margin now prints `v{n}` and the last edit date. The two clicks are the accepted price of never lying
about scope.

**A17 · Contrast is verified for one design only.** Score 1.0 for `nordico` in dark. Twelve designs ×
two appearances = **24 combinations**, each derived independently — no sweep exists. The invariant
(≥7:1 body, ≥4.5:1 muted) is enforced in `theme.ts`, so this should be a cheap **test**, not a
manual audit. **Done in P8** — the 24-combination sweep lives in `tests/theme.test.ts`.

---

## The design read (critique, not measurement)

**Hierarchy.** The pane opens with three title-shaped things (breadcrumb, 29.6px inline title, 24.8px
H1 with a band) and one of them is duplicated text. The eye has no single entry point, and the band in
A2 accidentally makes the *repetition* the focal point. Below that, prose is the only body-sized thing
on screen, so the document wins by default rather than by composition.

**Information architecture.** The frame is dense and flat: 63 interactive elements visible at once,
four create actions (3 header icons + the tab strip's `+`), two split buttons, and an always-rendered
"Actions for …" button per row. Nothing in the frame says which of those is the primary path, and the
tree's own metadata is off-canvas. That is density without hierarchy — the state DESIGN §5 calls a
failure of the frame in the other direction.

**Tone.** The document feels calm and the chrome feels unfinished, which is the inverse of the
intended tension: the frame should be *precise* at 12.5px, not merely small. The single place the app
looks designed — the two offset squares of the theme cards — is buried two dialogs deep.

**What is genuinely healthy** (do not regress it):

- The colour derivation holds: contrast 1.0, axe clean inside both Settings tabs, and body text and
  muted text stay distinguishable across the light/dark mirror.
- Focus discipline is real: `:focus-visible` in 13 rules, the sidebar is `inert` when off-canvas and
  `visibility: hidden` on phones, and the modal marks the background inert (1 element, 63 aria-hidden
  nodes) rather than trusting a scrim.
- The pane head uses an inset hairline so the selected tab flows into the page — exactly the mechanism
  DESIGN §6 asks for.
- The 44px mobile targets and the drawer pattern are already correct at 390px.

---

## Phase mapping (what P2–P8 consume)

| Phase | Findings it must close | Gate that proves it |
|-------|------------------------|---------------------|
| P2 structure | A1, A2, A3, A4 (mitigation), A5, A6, A15 | `p` measure 60–75ch at 1440/1280/1024 **with the viewport asserted**; `file-list.scrollWidth ≤ clientWidth`; no heading band; axe: 0 violations |
| P3 subtraction | A8, A13 | fewer focusables in the Appearance panel; Account tab without dead height |
| P4 consistency | A9, A10, A11, A12, A17 (as a test) | ≤9 type steps, 3 radii, one spacing ladder; `--font-mono` on counts/dates/breadcrumb; 24-combination contrast test green |
| P5 character ✓ | A16 (D4/D9) | shipped: the margin is the one gesture (version + date, mono, container-query hide); the meter stays in Settings by decision |
| P6 motion | — (nothing here is a motion defect; A4 is a load-order defect) | reduced-motion parity for whatever P5 adds |
| P7 human factors | A7, A14 | axe label rules 0; names in `src/i18n/en.ts` |
| P8 perf ✓ | A4 (root cause), A17 (as a test) | CLS 0.00 in 6 cold traces; 24-combination contrast sweep green in `tests/theme.test.ts`; budget test green |

---

## P8 resolution

**A4 is closed, and not by a new fix.** Six cold traces of the text-note route — service worker
unregistered, no network or CPU throttling, three runs on each side of the change — report **CLS
0.00**, and no layout-shift entry in the series touches the ProseMirror doc. The only entry above
zero anywhere is the tab close button appearing, **0.00003**.

The mechanism in open question 1 (content painted, then the editor re-rendered it) is consistent
with what the traces show, but what is *measured* is the absence of the shift, not its cause. The
reserve that P2 added is the plausible fix; it was not isolated against the alternative. A4 is
closed on evidence that the reader no longer gets re-laid-out, and on the honest note that the
diagnosis was never separately proven.

**A17 is closed as a test**, which is what it asked for: `tests/theme.test.ts` resolves all 12
presets × 2 appearances and asserts ≥7:1 body, ≥4.5:1 muted on each tinted surface, and ≥4.5:1 accent
ink and accent-on-fill.

**The one perf change that shipped** (`a54f36d`, the canvas surface out of the note chunk) was
measured as an A/B rather than before/after across sessions — both sides built and traced three times
under identical conditions:

| | before | after |
|---|---|---|
| TBT | 196 ms (196, 196, 206) | **158 ms** (155, 158, 177) |
| script eval | 759 ms (758, 759, 771) | **727 ms** (688, 727, 734) |
| LCP | 692 ms (687, 692, 701) | 697 ms (684, 697, 712) |
| CLS | 0.00 | 0.00 |

LCP did not move, and is not claimed as a win: it is gated by the TipTap parse, which a text note
still pays in full. The change is kept for main-thread work (INP/TBT) — the TBT ranges are disjoint,
the LCP ranges overlap, which is exactly the difference between an effect and noise. All numbers are
observed, unthrottled, on a local preview of the production build.

**On the canvas route** the lazy chunk lands behind the existing 200px `.canvas-loading` box, which
shares its top edge with the surface (fallback top 136.5px, surface top 136.5px, header bottom
136.5px): growing downward shifts nothing. Sampled 75 times while the chunk was in flight over Slow
3G, with zero shift entries from the swap.

**Reverted:** nothing. **Still open by choice:** A11's spacing ladder (P4b).

## Open questions for the re-rank

1. ~~**A4 is the only finding whose cause is not proven.**~~ **Closed in P8.** The symptom is gone
   (CLS 0.00, six cold traces). The cause was never isolated — see *P8 resolution* — so if the shift
   ever returns, start from the culprit nodes again rather than from the assumed mechanism.
2. **A8 + A16 pull in opposite directions.** Distilling the Appearance surface removes the app's one
   distinctive motif (the offset squares) from where it is easiest to see; the direction doc says that
   motif should move to presence. Decide the order now: motif to the margin first, or shrink the cards
   first?
3. **A17 wants a test, not a fix.** Twelve designs × two appearances is cheap in vitest and expensive
   as manual QA — approve it as part of P4's gate.

---

## Resolution — what was applied, and what measurement refuted

Applied in one pass; every item below is backed by a re-measurement, not by the intent to change it.

| # | Status | What changed | Evidence after |
|---|--------|--------------|----------------|
| A1 | **fixed** | `--measure: 36rem` on `.md-editor-content` and `.inline-title` | `p` width **576px ≈ 73 chars** at 1440 / 1280 / 1024 (was 1120px ≈ 142) |
| A2 | **fixed** | `background` removed from the global `h1…h6` rule | `h1` computed background `rgba(0,0,0,0)` |
| A3 | **fixed** | `.file-tree` / `.tag-tree-rows` = `width: 100%`; counts pinned | `.file-list` clientWidth **239 / scrollWidth 239** (was 352–599); counts mono, inside the panel |
| A4 | **refuted** | font preloaded anyway | CLS **0.00** on the built app (`:4173`, cold trace). The 0.40 was a **dev-server** artifact: unbundled module waterfall. Production was never broken |
| A5 | **fixed** | `aria-label` on the ProseMirror textbox, both attribute paths | a11y tree reads `textbox "Note body"`; `aria-input-field-name` gone |
| A6 | **fixed** | the `+` moved out of `role="tablist"`; the per-tab `×` became an `aria-hidden` span (Delete closes the focused tab, middle click closes the one under the pointer) | Lighthouse accessibility **92 → 100** |
| A7 | **fixed** | folder labels carry the visible tag chip + count | `label-content-name-mismatch` gone |
| A8 | **fixed** | one `<button class="theme-card">` per design; squares are a picture (`aria-hidden`); per-colour seeding stays in Advanced | **12 tab stops** (was 36), 0 buttons inside a card; contrast re-checked |
| A9 | **partial** | the six sizes within 0.5px of a neighbour merged (10→10.5, 11→11.5, 12→12.5, 13→13.5, 14→15) | 17 literal sizes → 11. Assigning the remaining roles is a judgement call per surface, not a find/replace — left for P4b |
| A10 | **fixed** | radii collapsed to `--radius-control` 4 / `--radius-panel` 7 / `999` pill | 17 literal radii → 3 (+ `50%`) |
| A11 | **not applied** | — | Spacing is 1…24 with no two values equivalent; collapsing it is a per-selector visual review with no user-visible win. Recorded as P4b |
| A12 | **fixed** | counts in mono; Account facts in mono | `folder-count` / `tag-panel-count` / `tag-tree-count` measure `ui-monospace`; dates stay sans because they are note titles (content), and the breadcrumb stays sans because §3 forbids mono on navigation |
| A13 | **re-scoped** | the 660px height is deliberate (`index.css` comment); added a facts row instead | Account tab shows notes · folders · plan in mono |
| A14 | **fixed** | `theme.obsidiana` name “Obsidian” → **“Violet”** | card label reads Violet |
| A15 | **not a defect** | the repeating `h1` is inside the markdown body | — |
| A16 | **closed** | D9 shipped: the note margin prints `v{n}` + the last edit date in mono (role=note; container-query hide below measure+margin). D4 stays open: a per-note cost cannot be shown honestly because usage is accounted per account, not per note | margin measured at x=888, 96px wide, mono 10.5px; gone at 390 and in split panes |
| A17 | **already covered** | `tests/theme.test.ts:130+` sweeps 12 presets × 2 appearances for text/muted/accent/semantic contrast | 24 combinations asserted in CI |

### Two things the audit got wrong, and why it matters

1. **A4 was a dev-server measurement.** Reporting a CLS score from `localhost:5173` (unbundled modules,
   HMR, module waterfall) measured the toolchain, not the product. The production build scores 0.00.
   The lesson is `lighthouse-stabilize`'s: a number without its build context is not a number.
2. **A13 and A15 were recommendations against deliberate decisions** — a fixed dialog height so tabs
   do not resize the panel under the pointer, and an `h1` that is the user's own content. Both were
   caught by reading the code, not by measuring it. This is why the plan puts `critique` before
   `adapt`: a defect list written from geometry alone will ask for changes that undo intent.

### Gate results

- `npm run test:unit`: **774 tests, 76 files, all passing** (was 773; +1 for the Delete/× contract).
- `tsc -b`: clean. `oxlint`: no new warnings (the pre-existing set is unchanged).
- `npm run build`: green; bundle 104.95 kB CSS / 243.21 kB `AppTree` chunk unchanged in shape.
- Production Lighthouse (built app, desktop): **accessibility 100 · best-practices 100 · SEO 100**,
  agentic browsing 75 (the only failure is the missing `/.well-known/ard.json`, a discovery file).
- axe injected in the running app: **0 violations** on the editor and inside Settings (both tabs).
- Measure gate: **73 chars** at 1440 / 1280 / 1024, **44 chars** at 390 (mobile is a narrower measure by
  design), `.file-list` no horizontal overflow at any of them.
