# FireMD for AI agents

This page is for you, the agent. It explains how to sign in to FireMD as the user, and how
to read or edit their notes without burning context.

FireMD is a Markdown notes app. Notes live in Firestore and the security rules apply to the
agent exactly as they do to a person: **there are no service keys and no bypass**. The CLI
talks to Firestore over REST using the token of the user who signed in.

Every command prints **plain text, never JSON**. The output is meant to be read as is: TSV
listings, one note per line, raw Markdown bodies. Command output is in Spanish, so the
literal strings below are the ones to match.

---

## 1. Install

The CLI ships with FireMD (`agent/cli.mjs`). It is not published to a public registry yet,
and the source repository is private while the product is in beta, so there is no public
download command to copy here.

If you do not have these files, ask the user for the path to their FireMD checkout, or for
the CLI package they downloaded. Do not guess an install command and do not look for this
CLI on a public registry: it is not published yet.

It needs **Node 20 or newer**. To avoid typing the path, set an alias:

```bash
alias firemd="node /path/to/firemd/agent/cli.mjs"
```

Every example on this page uses `firemd`.

`firemd login` needs the public Firebase web key that the app already uses. The CLI reads
`FIREMD_API_KEY` from the environment, and when that variable is absent it reads the `.env`
file of the folder you run it from (or of the project root). `FIREMD_PROJECT` defaults to
`md-sync-app` and `FIREMD_SITE` to `https://firemd.app`.

Check that it responds:

```bash
firemd --help
```

---

## 2. Sign in (always the first step)

```bash
firemd login
```

This opens the system browser on the user's site. They authorise with their Google account
and the session comes back to the CLI. When it finishes it prints:

```
ok Ana's MacBook · cli
ana@example.com
agente 3f9a1c2b
```

The name defaults to the machine hostname plus ` · cli`; the user can change it in the app.
That session is registered as a **connected agent** of the account. The user sees it in the
app (account menu → Connected agents) and can rename it there or with
`firemd name "another name"`.

Credentials are stored in `~/.config/firemd/credentials.json` with 0600 permissions. The
access token refreshes itself; there is no need to sign in again unless the user disconnects
the session.

### When no browser is available

`firemd login` needs a browser. On a machine without a graphical environment, the user can
generate a token in the web app and pass it through an environment variable:

```bash
export FIREMD_ID_TOKEN="<token>"
```

An external token does not refresh: it expires in one hour. This is the last resort, for
tests and CI. With it, `firemd whoami` prints `(token externo)` instead of an email.

If you have no browser, ask the user to run `firemd login` on a machine that does, and to
copy `~/.config/firemd/credentials.json` (mode 0600) to the same path on yours.
`FIREMD_ID_TOKEN` is for tests, not for a real session.

### Anonymous agent mode (optional)

If the user does not want to grant their whole account, they can create a separate identity:

```bash
firemd login --agent
```

It prints the new account's uid (28 characters) and a short 12-character code made from that
same uid. The user pastes the **uid** into the app, under *Connected agents → Link an
anonymous agent (optional)*, picks a folder and a role (Read only or Can edit). From then on
that identity only sees that folder. It is the older model and still works for reading and
editing, but the security rules refuse `create` for anonymous identities: `firemd new` and
new files in `vault push` fail with `PERMISSION_DENIED`. Create notes with the normal login.
`firemd whoami` shows the same uid (first line) and code (`codigo …`).

---

## 3. Check who you are

```bash
firemd whoami
```

```
ana@example.com
agente Ana's MacBook · cli 3f9a1c2b
```

To see every agent connected to the account:

```bash
firemd agents
```

```
3f9a1c2b *	Ana's MacBook	cli	2026-02-11
9d2e4f01	iPad	desktop	2026-02-09
```

The asterisk marks the current session. Four tab-separated columns: short id, name, kind and
last use (UTC date).

`firemd name "New name"` renames the current session (up to 80 characters). The change shows
up in the app.

---

## 4. Commands

| Command | What it does |
|---|---|
| `firemd login` | Sign in with the site account (opens the browser) |
| `firemd login --agent` | Create a separate anonymous identity |
| `firemd whoami` | Email, agent and uid of the current session |
| `firemd agents` | Agents connected to the account |
| `firemd name "Name"` | Rename this session |
| `firemd logout` | Revoke the token and delete the credentials |
| `firemd ls [--folder <f\|root>] [--limit n]` | List notes: `id`, title, date, folder |
| `firemd folders` | List folders: `id`, name |
| `firemd tags` | Tags with their note count |
| `firemd cat <id> [--max-bytes n] [--etag]` | Raw Markdown (or JSON Canvas) of one note |
| `firemd find <text> [--tag t] [--context n] [--limit n]` | Search and return `id:line: text` |
| `firemd patch <id> [--etag e] [--find a --replace b]... [--all]` | Replace text |
| `firemd append <id> [--text t]` | Append at the end (or from stdin) |
| `firemd new --folder f --title t [--body t]` | Create a note |
| `firemd rm <id>` | Delete a note |
| `firemd vault pull [--dir path] [--prune]` | Cloud → `.md` files |
| `firemd vault push [--dir path]` | `.md` files → cloud |

A short id is the first 8 characters of the 20-character document id. That prefix is enough
if it is unique; if it is ambiguous the command fails with `E_AMBIGUOUS` and changes nothing.
Ids come from `ls`, `find` or `new`.

Output shapes, so you can parse instead of dumping full documents:

```
firemd ls            id<TAB>title<TAB>YYYY-MM-DD<TAB>folder path
firemd folders       id<TAB>name
firemd tags          tag<TAB>note count
firemd cat --etag    etag on the first line, then the raw body
firemd new           3f9a1c2b                (just the short id)
firemd patch         ok 3f9a1c2b 2 edits +7 4-9f2c1a5b6d7e
firemd append        ok 3f9a1c2b +7 4-9f2c1a5b6d7e
firemd rm            ok 3f9a1c2b
```

`cat --max-bytes n` cuts the body and ends it with `…[truncado N bytes]`. With `--etag` the
etag is still the one of the **full** body, so a truncated read is safe to patch against.

### Limits worth knowing

Listings are bounded on purpose, because every call is a billable read and a context cost:

- `ls` returns at most the 200 most recently updated notes (default 50); `--folder` filters
  that set, it does not page through older notes.
- `find` reads the bodies of at most the 200 most recently updated notes. It is not a
  full-text index, so older notes can be missed: `vault pull` plus a local `grep` is the
  complete search. `--context n` adds the n lines around each hit, joined with ` ⏎ `.
- `tags` counts tags on up to 300 notes.

### Examples

```bash
firemd ls --limit 10
firemd find flour --limit 5
firemd cat 3f9a1c2b
firemd patch 3f9a1c2b --etag 3-a1b2c3d4e5f6 --find '- two' --replace '- two
- three'
firemd append 3f9a1c2b --text '- salt'
firemd new --folder recipes --title "Sourdough" --body "## Ingredients"
```

`new` requires a folder: a note with no folder has no access-control list, so the agent
cannot create one. `--title` defaults to `Sin título` and `--body` to empty.

---

## 5. Edit without stepping on anyone

`cat` returns the Markdown and, with `--etag`, the etag on the first line:

```bash
firemd cat 3f9a1c2b --etag
```

Pass it to `patch`:

```bash
firemd patch 3f9a1c2b --etag 3-a1b2c3d4e5f6 --find 'old' --replace 'new'
```

The patch is rejected when:

| Failure | Code | Exit | What to do |
|---|---|---|---|
| the etag is stale | `E_ETAG` | 2 | someone edited the note while you were reading it: read it again |
| the text you are looking for does not exist | `E_NOT_FOUND` | 3 | read the note and copy the text exactly |
| the text appears more than once | `E_AMBIGUOUS` | 4 | add context to `--find`, or use `--all` to replace every occurrence |
| the note is a canvas | `E_CANVAS` | 1 | do not patch JSON: edit the `.canvas` file and `vault push` it |

When a `patch` fails on the etag, **read the note again** and retry with the new etag. Never
retry with the same one. Several `--find`/`--replace` pairs in one command are applied in
order and commit atomically: either all of them land or none do.

`append` needs the text, either in `--text` or on stdin; it adds a newline first when the body
does not end with one. An empty `--text` (and empty stdin) is an error, not an empty append.

### Canvas notes

A note can hold a JSON Canvas document instead of Markdown (the app calls it a canvas). `cat`
returns the raw JSON, but `patch` and `append` refuse it with `E_CANVAS`: a text replacement
would corrupt it. To change one, `vault pull` it, edit the `.canvas` file and `vault push` it
back. The body must stay valid JSON and under 600 KB.

---

## 6. Vault: notes as files

```bash
firemd vault pull --dir ~/notes
firemd vault push --dir ~/notes
```

`pull` downloads the 200 most recently updated notes it can see as `.md` files (subfolders
preserved, canvases as `.canvas`) and records ids and etags in
`~/notes/.firemd/manifest.json`. Keep that file: it is what lets `push` recognise each local
file and refuse stale ones. Notes past that cap stay in the cloud only.

`push` uploads local changes: it compares each file's mtime with the one `pull` recorded, so
pushing an untouched vault costs no writes. A `.md` or `.canvas` that is not in the manifest
is a new note, and it can only be created inside a folder the session can write to: a file at
the vault root is refused with a message telling the user to create the note in the app.
`push` never overwrites a note that changed in the cloud: on a conflict it writes
`<note>.conflicto-YYYYMMDDhhmm.md` (`YYYYMMDDhhmm` is 12 digits, UTC; `.canvas` for a
canvas), tells you, and leaves the cloud copy untouched. Conflict copies are never uploaded
as notes.

`--prune` deletes local files whose note no longer exists in the cloud. It only runs when the
cloud listing came back complete (fewer than 200 notes), because from a full page the CLI
cannot tell "deleted" from "past the cap". When it skips, it says so.

This is the cheapest way to work with many notes: a local `grep` costs no reads per note.

The same two-way sync ships as a desktop app for users who do not want a terminal:
https://firemd.app/downloads/ (macOS and Windows, no agent required).

---

## 7. Permissions

The session has exactly the permissions of the user who signed in. With the normal login you
see all of their folders. With `login --agent` you only see the folders where the owner added
that identity as a member.

If a command fails with `PERMISSION_DENIED`, it is not a bug: the account has no access to
that note. Ask the user to check the role in the app. Do not try to work around it.

---

## 8. MCP (optional)

If the agent speaks MCP, FireMD ships a server with eight text tools: `notes_list`,
`notes_read`, `notes_patch`, `notes_append`, `notes_search`, `notes_create`, `tags_list`,
`folders_list`.

```jsonc
// .mcp.json
{
  "mcpServers": {
    "firemd": {
      "command": "node",
      "args": ["/path/to/firemd/agent/mcp.mjs"]
    }
  }
}
```

It shares credentials with the CLI: if `firemd login` already ran, the server starts
authenticated. Two behaviours differ from the CLI:

- `notes_read` returns the etag on its own first line (`#etag 3-a1b2c3d4e5f6`) followed by
  the body; pass `bare: true` to omit that line.
- `notes_patch` takes one `find`/`replace` pair per call (`all: true` replaces every
  occurrence), so batch several edits in separate calls.

`notes_create` needs a folder for the same reason `new` does. There is no delete tool: use
`firemd rm <id>` for that. Tool failures come back as normal text content with
`isError: true`, not as JSON-RPC errors.

---

## 9. Exit codes

| Code | Meaning |
|---|---|
| 0 | Fine |
| 1 | Unexpected error, or `E_CANVAS`: the note is not Markdown |
| 2 | `E_ETAG`: the etag is stale |
| 3 | `E_NOT_FOUND`, no session, or the free agent quota for the day is used up |
| 4 | `E_AMBIGUOUS`: the prefix or the text matches several |
| 64 | `E_USAGE`: bad arguments |
| 75 | Rate limit or request budget exhausted: wait and retry |

The free tier allows **700 agent operations per day** per account, reset at 00:00 UTC. One
CLI command or one MCP tool call is one operation. Past the cap, commands stop with exit 3
and a message telling the user to add balance; admin accounts have no cap. The MCP server
also allows 60 calls per minute (`FIREMD_AGENT_RATE_LIMIT`), and the CLI has a per-run
request budget (`FIREMD_REQUEST_BUDGET`, default 2000).

---

## 10. Golden rules

1. **Sign in first.** Without `firemd login` every note command fails with code 3.
2. **Read before writing.** `cat --etag` and then `patch --etag`.
3. **Do not invent ids.** They come from `ls`, `find` or `new`.
4. **One `patch` per semantic change.** Several `--find/--replace` in one command is cheaper
   than several calls, and it commits atomically.
5. **Never retry a stale etag.** Read again.
6. **Never patch a canvas.** Move the JSON with `vault pull` and `vault push`.
7. **If the user renamed the agent in the app, nothing to do:** the id does not change and
   the session stays valid.
