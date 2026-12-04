/**
 * The handoff prompt shown in Settings, under Connected agents.
 *
 * It is deliberately a pointer, not a copy of the contract: everything an agent
 * needs lives in `/agent.md`, and a second copy of the commands here would drift
 * from it the first time the CLI changes. The one thing this string adds is that
 * installing is the agent's job and signing in is the user's: the bare minimum
 * of the guide, so an agent cannot stop at "I do not have the CLI files".
 */
export const AGENT_GUIDE_URL = 'https://firemd.app/agent.md'

export const AGENT_PROMPT = `Read ${AGENT_GUIDE_URL} now and follow it to connect to my FireMD notes.
Install the CLI yourself with the one-command installer in the guide: you do not
need my checkout, my key or my password. The guide's sign-in step is the only
part that needs me (a uid to paste, or a browser on this machine): ask for that
one thing and wait.
When done, report the note ids you changed.`
