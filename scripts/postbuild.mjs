// Publishing layout, after `vite build`:
//
//   /        the single-page app, built by Vite: the editor, first frame
//   /info/   the static page that explains the product, for crawlers, link
//            previews and the OAuth review
//
// Vite writes the app to the output root and this script used to move it down to
// `/app/`, because Google's review fetched `/` without JavaScript and read an
// empty shell as "behind a login". The app now carries the explanation in a
// `<noscript>` block, so `/` can be the editor itself and the readable page can
// live at `/info/`.
import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const appIndex = join(dist, 'index.html')
const infoDir = join(dist, 'info')
const landing = join(root, 'landing', 'index.html')

if (!existsSync(appIndex)) {
  console.error('postbuild: dist/index.html is missing, run `vite build` first')
  process.exit(1)
}
if (!existsSync(landing)) {
  console.error('postbuild: landing/index.html is missing')
  process.exit(1)
}
if (!existsSync(infoDir)) mkdirSync(infoDir, { recursive: true })
copyFileSync(landing, join(infoDir, 'index.html'))

// A stale copy of the old layout (`dist/app/index.html`) would keep serving the
// app from its retired path; firebase.json redirects that path home.
if (existsSync(join(dist, 'app'))) rmSync(join(dist, 'app'), { recursive: true })

// Desktop installers are build artifacts, not source: copy whatever `desktop/`
// produced and write the manifest `/downloads/` reads.
const { publishDownloads } = await import('./downloads.mjs')
publishDownloads()

console.log('postbuild: / is the app, /info/ is the page that explains it')
