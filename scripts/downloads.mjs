// Publishes the desktop installers next to the site.
//
// `desktop/` is a Tauri app built on macOS (both architectures) and Windows
// (see `.github/workflows/desktop.yml`). The bundles are unsigned and several
// MB, so they are never committed: this script copies whatever was built into
// `dist/downloads/` under stable names and writes the manifest the download
// page reads. A checkout with no built bundle produces no links at all, which
// is better than a page full of dead ones.
//
// Tauri writes per-target bundles under `desktop/target/<triple>/release/bundle/`
// when it is built with `--target`, and under `desktop/target/release/bundle/`
// when it is not. Both layouts are scanned.
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const desktop = join(root, 'desktop')

/** One entry per bundle Tauri can produce. */
export const INSTALLER_KINDS = [
  { dir: 'dmg', ext: '.dmg', platform: 'macOS', label: 'DMG' },
  { dir: 'nsis', ext: '.exe', platform: 'Windows', label: 'installer' },
  { dir: 'msi', ext: '.msi', platform: 'Windows', label: 'MSI' },
]

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

/** `FireMD-Sync-0.1.0-aarch64.dmg`, the versioned artifact. */
export function installerName(version, arch, kind) {
  return `FireMD-Sync-${version}-${arch}${kind.ext}`
}

/** `FireMD-Sync-latest-aarch64.dmg`, the stable link the UI uses. */
export function latestName(arch, kind) {
  return `FireMD-Sync-latest-${arch}${kind.ext}`
}

/**
 * macOS bundles carry the architecture in the name; Windows CI builds x64.
 * `suffix` goes in the file name, `label` is what the page shows.
 */
export function archFor(kind, file) {
  if (kind.platform !== 'macOS') return { suffix: 'x64', label: 'x64' }
  if (/universal/i.test(file)) return { suffix: 'universal', label: 'Universal' }
  if (/aarch64|arm64/i.test(file)) return { suffix: 'aarch64', label: 'Apple Silicon' }
  return { suffix: 'x64', label: 'Intel' }
}

/**
 * Finds the bundles that actually exist and describes them.
 * Pure apart from reading the bundle directories, so a test can point it at
 * temporary ones.
 */
export function collectInstallers({ version, bundleRoots }) {
  const found = new Map()
  for (const bundleRoot of bundleRoots) {
    for (const kind of INSTALLER_KINDS) {
      const dir = join(bundleRoot, kind.dir)
      if (!existsSync(dir)) continue
      const files = readdirSync(dir)
        .filter((name) => name.toLowerCase().endsWith(kind.ext))
        .sort()
      // macOS can ship one DMG per architecture; Windows builds one installer.
      const selected = kind.platform === 'macOS' ? files : files.slice(0, 1)
      for (const file of selected) {
        const path = join(dir, file)
        const { suffix, label } = archFor(kind, file)
        // The host build and a `--target` build of the same triple can both be
        // present (a stale `target/release` next to a fresh per-target one):
        // keep one artifact per platform/architecture/kind, the newest.
        const key = `${kind.platform}|${suffix}|${kind.ext}`
        const stat = statSync(path)
        const existing = found.get(key)
        if (existing && existing.mtimeMs >= stat.mtimeMs) continue
        found.set(key, {
          kind,
          path,
          platform: kind.platform,
          arch: label,
          label: kind.label,
          file: installerName(version, suffix, kind),
          latest: latestName(suffix, kind),
          size: stat.size,
          sha256: sha256(path),
          mtimeMs: stat.mtimeMs,
        })
      }
    }
  }
  return [...found.values()]
}

/** The host build plus every `--target` build Tauri left behind. */
function defaultBundleRoots() {
  const roots = [join(desktop, 'target', 'release', 'bundle')]
  const targets = join(desktop, 'target')
  if (existsSync(targets)) {
    for (const entry of readdirSync(targets, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      if (entry.name === 'release' || entry.name === 'debug') continue
      roots.push(join(targets, entry.name, 'release', 'bundle'))
    }
  }
  return roots
}

/**
 * Copies the installers into `outDir` and writes `downloads.json`.
 * Returns the manifest entries (empty when nothing was built).
 */
export function publishDownloads({ version, bundleRoots, outDir } = {}) {
  const resolvedVersion =
    version ?? JSON.parse(readFileSync(join(desktop, 'tauri.conf.json'), 'utf8')).version
  const roots = bundleRoots ?? defaultBundleRoots()
  const out = outDir ?? join(root, 'dist', 'downloads')

  const entries = collectInstallers({ version: resolvedVersion, bundleRoots: roots })
  if (entries.length === 0) {
    console.log('downloads: no desktop bundle built, the page will say so')
    return []
  }

  mkdirSync(out, { recursive: true })
  // Drop the previous build's artifacts (not the page: Vite already copied
  // `public/downloads/index.html` here).
  for (const name of readdirSync(out)) {
    if (/^FireMD-Sync-.*\.(dmg|msi|exe)$/i.test(name) || name === 'downloads.json') {
      rmSync(join(out, name), { force: true })
    }
  }

  for (const entry of entries) {
    copyFileSync(entry.path, join(out, entry.file))
    copyFileSync(entry.path, join(out, entry.latest))
  }

  const manifest = {
    version: resolvedVersion,
    files: entries.map(({ platform, arch, label, file, latest, size, sha256 }) => ({
      platform,
      arch,
      label,
      file,
      latest,
      size,
      sha256,
    })),
  }
  writeFileSync(join(out, 'downloads.json'), `${JSON.stringify(manifest, null, 2)}\n`)

  const summary = entries.map((entry) => `${entry.platform} ${entry.arch}`).join(', ')
  console.log(`downloads: ${entries.length} installer(s): ${summary} (v${resolvedVersion})`)
  return manifest.files
}
