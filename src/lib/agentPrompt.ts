/**
 * The handoff prompt shown in Settings, under Connected agents.
 *
 * It is deliberately a pointer, not a copy of the contract: everything an agent
 * needs lives in `/agent.md`, and a second copy of the commands here would drift
 * from it the first time the CLI changes. The only thing this string adds is the
 * instruction to stop and ask the user when the environment cannot provide the
 * CLI files or a browser for login.
 */
export const AGENT_GUIDE_URL = 'https://firemd.app/agent.md'

export const AGENT_PROMPT = `Read ${AGENT_GUIDE_URL} now and follow it to connect to my FireMD notes.
If something it needs is missing on your side (the CLI files, or a browser for
login), stop and tell me exactly what to provide.
When done, report the note ids you changed.`
