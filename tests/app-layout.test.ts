import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * `/` is the app. A first visit lands in the editor, not on a page about the
 * editor: the product shows itself in the first second and the explanation is a
 * note the visitor can read if they want to.
 *
 * The readable page still exists, at `/info/`, because crawlers, link previews
 * and Google's OAuth review read a document without running JavaScript. The app
 * document carries a `<noscript>` copy of the purpose sentence for the same
 * reader, so `/` can serve both.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const landing = readFileSync(resolve(ROOT, 'landing/index.html'), 'utf8')
const appIndex = readFileSync(resolve(ROOT, 'index.html'), 'utf8')
const vite = readFileSync(resolve(ROOT, 'vite.config.ts'), 'utf8')
const firebase = JSON.parse(readFileSync(resolve(ROOT, 'firebase.json'), 'utf8'))
const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'))

describe('the app lives at /', () => {
  it('serves the editor shell and explains the product without JavaScript', () => {
    expect(appIndex).toContain('<link rel="canonical" href="https://firemd.app/" />')
    expect(appIndex).toContain('<meta property="og:url" content="https://firemd.app/" />')
    expect(appIndex).toContain('<div id="root"></div>')
    // The reviewer and the link preview read this, not the React tree.
    expect(appIndex).toContain('<noscript>')
    expect(appIndex).toMatch(/FireMD is a notes app for Markdown/)
    expect(appIndex).toContain('href="/info/"')
  })

  it('the manifest starts at /, keeping the install identity', () => {
    expect(vite).toContain("start_url: '/'")
    expect(vite).toContain("scope: '/'")
    // Changing the id would orphan every existing install; only the entry moved.
    expect(vite).toContain("id: '/app/'")
  })

  it('hosting keeps the retired /app/ path working', () => {
    const rewrites = firebase.hosting.rewrites as Array<{ source: string; destination?: string }>
    const legacy = rewrites.find((rule) => rule.source === '/app/**')
    expect(legacy?.destination).toBe('/index.html')
  })

  it('the build publishes the explanation at /info/', () => {
    expect(pkg.scripts.build).toContain('node scripts/postbuild.mjs')
    const postbuild = readFileSync(resolve(ROOT, 'scripts/postbuild.mjs'), 'utf8')
    expect(postbuild).toContain("join(dist, 'info')")
    expect(postbuild).toContain("join(root, 'landing', 'index.html')")
  })
})

describe('the explanation page at /info/', () => {
  it('names the app and says what it is', () => {
    expect(landing).toContain('<html lang="en">')
    expect(landing).toContain('FireMD')
    expect(landing).toMatch(/FireMD is a notes app for Markdown/)
    expect(landing).toContain('<h1>')
    expect(landing).toMatch(/What FireMD is for/)
    expect(landing).toMatch(/Who it is for/)
  })

  it('sends the reader into the editor', () => {
    expect(landing).toContain('href="/"')
    expect(landing).toMatch(/try it without an account/)
    // Nothing on the page may read like a login wall.
    expect(landing.toLowerCase()).not.toContain('login required')
    expect(landing).not.toContain('<div id="root">')
  })

  it('declares itself canonical at /info/ and links the legal pages', () => {
    expect(landing).toContain('<link rel="canonical" href="https://firemd.app/info/" />')
    for (const href of ['/pricing/', '/terms/', '/privacy/', '/refund/', '/agent.md']) {
      expect(landing).toContain(`href="${href}"`)
    }
  })

  it('uses the exact app name the consent screen must show', () => {
    // Google compares these two strings. "firemd.app" is the domain, not the name.
    expect(landing).toMatch(/>\s*\n?\s*FireMD\s*\n?\s*</)
    expect(landing).toMatch(/<title>FireMD[ ,:]/)
    expect(landing).not.toMatch(/<title>[^<]*firemd\.app[^<]*<\/title>/)
  })
})
