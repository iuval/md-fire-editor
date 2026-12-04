/**
 * The published CLI bundle: `/cli/*.mjs` plus a generated `install.sh`.
 *
 * The guide has to be enough on its own: an agent that reads `/agent.md` must be
 * able to install the CLI with one command, without a checkout, a registry or a
 * human copying files. What ships is the same modules that live in `agent/`,
 * so these tests pin the two things that can silently rot: the file list (a new
 * relative import the bundle forgets) and the installer (a sha256 that stops
 * matching, or a path that leaks the developer's machine).
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CLI_FILES, installScript, publishCli, readCliFiles } from '../scripts/cli-bundle.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const AGENT_DIR = join(ROOT, 'agent')
const API_KEY = 'AIzaSyPublicWebKeyForTests'
const BASE = 'https://firemd.app/cli'

function bundle() {
  const outDir = mkdtempSync(join(tmpdir(), 'firemd-cli-bundle-'))
  const published = publishCli({ outDir, apiKey: API_KEY, baseUrl: BASE, version: '9.9.9' })
  return { outDir, published, script: readFileSync(join(outDir, 'install.sh'), 'utf8') }
}

describe('published files', () => {
  it('copies every module that ships in agent/', () => {
    const { outDir, published } = bundle()
    expect(published.files.map((file) => file.name).sort()).toEqual([...CLI_FILES].sort())
    for (const file of published.files) {
      const shipped = readFileSync(join(outDir, file.name))
      expect(shipped.equals(readFileSync(join(AGENT_DIR, file.name))), file.name).toBe(true)
      expect(createHash('sha256').update(shipped).digest('hex')).toBe(file.sha256)
      expect(statSync(join(outDir, file.name)).size).toBe(file.size)
    }
  })

  it('ships every relative import the CLI reaches, or the install is broken', () => {
    // A module that is imported but not published fails at runtime on the
    // user's machine, which no other test would catch.
    const imported = new Set()
    for (const name of readdirSync(AGENT_DIR).filter((entry) => entry.endsWith('.mjs'))) {
      const source = readFileSync(join(AGENT_DIR, name), 'utf8')
      for (const match of source.matchAll(/from\s+'(\.\/[^']+)'/g)) imported.add(match[1].slice(2))
    }
    for (const target of imported) expect(CLI_FILES, target).toContain(target)
    expect(readCliFiles().length).toBe(CLI_FILES.length)
  })

  it('publishes its own entry point and the MCP server', () => {
    expect(CLI_FILES).toContain('cli.mjs')
    expect(CLI_FILES).toContain('mcp.mjs')
  })
})

describe('install.sh', () => {
  it('is a valid POSIX shell script', () => {
    const { outDir } = bundle()
    expect(() => execFileSync('sh', ['-n', join(outDir, 'install.sh')], { stdio: 'pipe' })).not.toThrow()
    const { script } = bundle()
    expect(script.startsWith('#!/bin/sh\n')).toBe(true)
    expect(script).toContain('set -eu')
    // bashisms that would break on a minimal image
    expect(script).not.toContain('[[')
    expect(script).not.toContain('local ')
  })

  it('carries one checksum per file and verifies it', () => {
    const { script, published } = bundle()
    for (const file of published.files) {
      expect(script, file.name).toContain(file.name)
      expect(script, file.name).toContain(file.sha256)
    }
    expect(script).toContain('sha256sum')
    expect(script).toContain('shasum')
    expect(script).toContain('checksum mismatch')
  })

  it('installs into the XDG dirs, writes the key 0600 and links a launcher', () => {
    const { script } = bundle()
    expect(script).toContain('XDG_DATA_HOME')
    expect(script).toContain('XDG_CONFIG_HOME')
    expect(script).toContain('/firemd/cli')
    expect(script).toContain('$HOME/.config')
    expect(script).toContain('.env')
    expect(script).toContain('umask 077')
    expect(script).toContain('$HOME/.local/bin')
    expect(script).toContain(`API_KEY='${API_KEY}'`)
    expect(script).toContain("printf 'FIREMD_API_KEY=%s")
  })

  it('honours a mirror and leaks nothing about this checkout', () => {
    const { script } = bundle()
    expect(script).toContain(`FIREMD_CLI_BASE:-${BASE}`)
    expect(script).not.toContain(ROOT)
    expect(script).not.toContain('/Users/')
  })

  it('refuses to install without Node 20 or newer', () => {
    const { script } = bundle()
    expect(script).toContain('20 or newer')
    expect(script).toContain('process.versions.node')
  })

  it('stamps the version it was built from', () => {
    const { script } = bundle()
    expect(script).toContain("VERSION='9.9.9'")
  })

  it('is generated, never hand-edited', () => {
    const script = installScript({ version: '1.2.3', apiKey: API_KEY, baseUrl: BASE, files: readCliFiles() })
    expect(script).toContain("VERSION='1.2.3'")
    expect(script).toContain('Generated by the FireMD build')
  })

  it('refuses to publish without the public Firebase key', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'firemd-cli-nokey-'))
    expect(() => publishCli({ outDir, apiKey: '' })).toThrow(/public Firebase web key/)
  })
})
