// The boot path leans on two Firebase internals (see `DeferredPopupResolver` in
// src/firebase.ts): Auth awaits `resolver._initialize(auth)` at startup when
// `resolver._shouldInitProactively` is true. Overriding the getter takes the
// sign-in iframe off the first frame on phones and Safari; calling
// `_initialize` later warms it before the tap.
//
// Both fail safe if renamed, which is exactly why they need a test: a safe
// failure is a silent one. This reads the installed SDK, so an upgrade that
// renames either fails here instead of quietly slowing every phone's first
// paint (or blocking Safari's first sign-in popup).
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const dir = `${process.cwd()}/node_modules/@firebase/auth/dist/esm`
const source = readdirSync(dir)
  .filter((name) => name.endsWith('.js'))
  .map((name) => readFileSync(`${dir}/${name}`, 'utf8'))
  .join('\n')

describe('the Firebase internals the boot path depends on', () => {
  it('still awaits the resolver at startup only when it asks to initialise proactively', () => {
    expect(source).toMatch(/if \(this\._popupRedirectResolver\?\._shouldInitProactively\) \{[\s\S]{0,200}await this\._popupRedirectResolver\._initialize\(this\)/)
  })

  it('still gives the browser resolver an `_initialize(auth)` to warm it with', () => {
    expect(source).toMatch(/get _shouldInitProactively\(\)/)
    expect(source).toMatch(/async _initialize\(auth\)/)
  })
})
