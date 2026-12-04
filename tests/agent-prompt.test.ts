/**
 * The handoff prompt is the one piece of agent copy a user pastes into a chat
 * window. It must stay a pointer to `/agent.md`, not a second copy of the
 * contract: a duplicated command list drifts the first time the CLI changes.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AGENT_GUIDE_URL, AGENT_PROMPT } from '../src/lib/agentPrompt'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const agent = readFileSync(resolve(ROOT, 'public/agent.md'), 'utf8')

describe('agent handoff prompt', () => {
  it('points at the published guide', () => {
    expect(AGENT_GUIDE_URL).toBe('https://firemd.app/agent.md')
    expect(AGENT_PROMPT).toContain(AGENT_GUIDE_URL)
    expect(AGENT_PROMPT.startsWith(`Read ${AGENT_GUIDE_URL} now`)).toBe(true)
  })

  it('stays short enough to paste into a chat box', () => {
    expect(AGENT_PROMPT.length).toBeLessThan(600)
  })

  it('does not duplicate the contract', () => {
    // Commands, flags, codes and install lines belong in the guide. If one shows
    // up here, the two copies will disagree within a release.
    for (const stale of ['npx', 'npm ', 'git clone', '--etag', 'E_ETAG', 'FIREMD_ID_TOKEN']) {
      expect(AGENT_PROMPT, stale).not.toContain(stale)
    }
  })

  it('relies on fallbacks that the guide actually contains', () => {
    expect(agent).toContain('firemd login --agent')
    expect(agent).toContain('~/.config/firemd/credentials.json')
    expect(agent).toMatch(/`FIREMD_ID_TOKEN` is for tests/)
  })

  it('tells the agent that installing is its job, not the user’s', () => {
    // The prompt is what the user pastes. An agent that reads "ask me for the
    // CLI files" stops instead of installing them.
    expect(AGENT_PROMPT).toContain('Install the CLI yourself')
    expect(AGENT_PROMPT).toContain('one-command installer')
    expect(AGENT_PROMPT).not.toContain('ask me exactly what to provide')
  })

  it('uses no em dashes', () => {
    expect(AGENT_PROMPT.includes('\u2014')).toBe(false)
  })
})
