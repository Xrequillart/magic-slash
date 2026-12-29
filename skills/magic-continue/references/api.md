# API Reference — Magic Slash Desktop

These endpoints talk to the Magic Slash Desktop over `http://127.0.0.1:$MS_PORT`. The
**write** endpoints update the UI, are silent (`|| true`) and never block the workflow. The
**read** endpoints let a skill fetch the live config/metadata the app holds — the Supabase cloud
store is the single source of truth, and this API is the only way to reach it. There is no local
config file to fall back on: any `~/.config/magic-slash/config.json` predates the cloud migration
and the app archives it at launch.

**Resolving the port.** `$MAGIC_SLASH_PORT` is exported only into terminals the app spawned
itself. Everywhere else, read the port from the file the app publishes while it serves:

```bash
MS_PORT="${MAGIC_SLASH_PORT:-$(cat ~/.config/magic-slash/port 2>/dev/null)}"
```

Each example below repeats that line, because every bash block runs in its own shell and
`$MS_PORT` does not carry over from an earlier one. An empty `$MS_PORT` — or a `curl` that fails
against it, since the file can outlive a crashed app — means the app is not running. Stop and say so; never guess the config. The read endpoints
keyed to a terminal additionally need `$MAGIC_SLASH_TERMINAL_ID`.

## Read endpoints

### `GET /config`

Returns the current config as JSON (repositories, integrations, languages, …), served from the
app's in-memory cache hydrated from the cloud. This is the only source of config for a skill.
Treat an empty `.repositories` as a failure to read it, not as a user with no repositories.

```bash
MS_PORT="${MAGIC_SLASH_PORT:-$(cat ~/.config/magic-slash/port 2>/dev/null)}"
curl -sf "http://127.0.0.1:$MS_PORT/config"
```

### `GET /agent?id=<terminalId>`

Returns the agent for the given terminal, or `null` if unknown: its `repositories` and, under
`metadata`, the task fields (title, ticketId, description, status, phase, baseBranch, branchName,
prUrl, …). `id` is `$MAGIC_SLASH_TERMINAL_ID`. The current status is `.metadata.status`.

```bash
MS_PORT="${MAGIC_SLASH_PORT:-$(cat ~/.config/magic-slash/port 2>/dev/null)}"
curl -sf "http://127.0.0.1:$MS_PORT/agent?id=$MAGIC_SLASH_TERMINAL_ID"
```

## Write endpoints

These endpoints update the Magic Slash Desktop UI / cloud store. They are silent (`|| true`) and never block the workflow. All require `$MS_PORT`; the terminal-scoped ones (`/metadata`, `/repositories`, `/start/to-verify`) additionally require `$MAGIC_SLASH_TERMINAL_ID`, while `/config/worktree-files` identifies the repository by `path=` and needs only the port.

### `GET /config/worktree-files?path=<working directory>&files=<json array>`

Persists a repository's `worktreeFiles` to the cloud store. `files` is a URL-encoded JSON array of
strings. This is the only way a skill persists config: there is no local file to write.

Identify the repository with `path` — the directory you are in, the repo itself or one of its
worktrees. A bare `repo=<name>` is still accepted for compatibility, but a name is not unique: two
organizations can each have an `api`, and the app then keys the second one differently.

```bash
MS_PORT="${MAGIC_SLASH_PORT:-$(cat ~/.config/magic-slash/port 2>/dev/null)}"
curl -s "http://127.0.0.1:$MS_PORT/config/worktree-files?path=%2FUsers%2Fme%2Fapi&files=%5B%22.env%22%5D"
```

## Endpoint `/metadata`

Updates the agent metadata in the sidebar.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Terminal ID (`$MAGIC_SLASH_TERMINAL_ID`) |
| `title` | string | No | Sidebar title (URL-encoded) |
| `ticketId` | string | No | Ticket ID, canonical shape only — `PROJ-123` or `456`/`#456`. See the note below |
| `description` | string | No | Short description (URL-encoded) |
| `status` | string | No | `"in progress"`, `"committed"`, `"PR created"`, … A status other than `in progress` sent without `phase` clears the phase |
| `phase` | string | No | Where a coder agent is under `in progress`, one of `prep`, `plan`, `code`, `code-done`, `committing`. Any other value is refused (ignored, the rest of the call applies) |
| `planPath` | string | No | Absolute path (URL-encoded) to the agent's plan, exactly `<one of the agent's worktrees>/.magic/plan.json`; any other path is refused. Every call makes the app re-read the file. See the note below |
| `autoMode` | boolean | No | `true` or `false`, the user's answer to the auto mode question of `/magic:start` (Step 0.4) |
| `type` | string | No | `"coder"`, `"planner"` or `"reviewer"` (`/magic:review` only). Sent once, by the skill that establishes what the agent is; an unknown value is ignored |
| `branchName` | string | No | Task branch actually checked out. Report it only from inside the worktree, once the branch exists — see the note below |
| `baseBranch` | string | No | Dev branch (e.g.: `main`, `develop`) |
| `fullStackTaskId` | string | No | Links multiple worktrees |
| `relatedWorktrees` | JSON array | No | Absolute paths (URL-encoded) |
| `prUrl` | string | No | Created PR URL |
| `prRepo` | string | No | PR repo path |
| `specPath` | string | No | Absolute path to the spec file written by `/magic:plan` (URL-encoded) |

**Example**:
```bash
MS_PORT="${MAGIC_SLASH_PORT:-$(cat ~/.config/magic-slash/port 2>/dev/null)}"
curl -s "http://127.0.0.1:$MS_PORT/metadata?id=$MAGIC_SLASH_TERMINAL_ID&title=PROJ-123%3A%20Add%20login&status=in%20progress"
```

**Note on `ticketId`** — the app builds the tracker link from the id's SHAPE, and only two are
recognised: bare digits (optionally `#`-prefixed) link to the repository's issues URL, and a Jira
key — a prefix of letters, digits or underscores, then a hyphen and digits — links to Jira. Every
other value is accepted and stored, then rendered as text with no link and no tracker mark, for the
whole life of the agent. The one that shows up in practice is the branch/worktree form
`magic-slash-268`: the hyphen inside the prefix disqualifies it as a Jira key, so send the bare
issue number instead. It also has to round-trip — the "resume this task" launcher builds
`/magic:continue <ticketId>` from the stored value.

**Note on `branchName`** — every parameter is optional and the server MERGES what it
receives into the existing metadata, so a call may carry this one alone. Two traps:

* Send it only once the task branch is checked out and from inside the worktree.
  Both `/start` and `/continue` send their main metadata block before that point, so a
  `git branch --show-current` there returns the development branch and stores a
  plausible wrong value. A null branch is recoverable; a wrong one is not.
* Strip the trailing newline: `git branch --show-current | jq -sRr @uri` slurps it and
  encodes it as `%0A`, which lands in the database as part of the name. Use
  `echo -n "$(git branch --show-current)" | jq -sRr @uri`.

**Note on `phase` and `planPath`** — `/magic:start` writes `.magic/plan.json` in its primary
worktree (one plan per agent, even across several repositories) and pings `planPath` after every
write, ticks included. The file is a JSON object:

```json
{
  "strategy": "multi",
  "agents": 2,
  "reviewNotes": ["Cover the empty-list case"],
  "steps": [
    { "id": "1", "title": "Add the endpoint", "files": ["api/src/routes/login.ts"], "status": "done" },
    { "id": "2", "title": "Wire the form", "files": ["web/src/LoginForm.tsx"], "status": "running" }
  ]
}
```

- `strategy` is `"solo"` or `"multi"`; `agents` only with `"multi"`.
- `status` of a step is `pending`, `running` or `done`.
- At most 20 steps, 20 files per step and 10 review notes; a title is cut at 200 characters, a
  file or a note at 300.
- Write it to a temporary file renamed over the real one (`jq … > plan.json.tmp && mv
  plan.json.tmp plan.json`): the app may read it at any moment. The plan itself never goes into
  the metadata, only its path.

The phases, in order: `prep` (Step 2.5.2 of `/magic:start`), `plan` (plan written, approval
pending), `code`, `code-done` (summary shown, commit next), `committing` (`/magic:commit` at work;
its `status=committed` call, after the push, clears it).

## Endpoint `/repositories`

Attaches repositories to the agent for grouping in the sidebar.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Terminal ID (`$MAGIC_SLASH_TERMINAL_ID`) |
| `repos` | JSON array | Yes | Absolute repo paths (URL-encoded) |

**Example**:
```bash
MS_PORT="${MAGIC_SLASH_PORT:-$(cat ~/.config/magic-slash/port 2>/dev/null)}"
curl -s "http://127.0.0.1:$MS_PORT/repositories?id=$MAGIC_SLASH_TERMINAL_ID&repos=%5B%22%2Fpath%2Fto%2Frepo%22%5D"
```

## Endpoint `/start/to-verify`

Tells the app that `/magic:start` has written the list of what the agent could not verify itself,
so it shows that list as a "to test by you" card: the user answers each point, and a problem they
report is typed into the agent's session as a prompt.

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | Yes | Terminal ID (`$MAGIC_SLASH_TERMINAL_ID`) |

**What the app reads**: the file `.magic/to-verify.json` at the root of every repository attached
to the agent (its worktrees, see `/repositories`). Each file is a JSON array of
`{ "text": string, "kind": string, "how"?: string, "command"?: string }`:

```json
[
  { "text": "Check the new banner on a narrow window", "kind": "Visual rendering", "how": "Open the home page and shrink the window below 400 px. Nothing is cut." },
  { "text": "Sign in with a real Google account", "kind": "Real account" },
  { "text": "The worker picked up the job", "kind": "Terminal", "command": "npm run jobs:status -- --last 5" }
]
```

- At most 20 items, `text` at most 300 characters, `kind` at most 60 characters.
- `how` is optional: how to check it, at most 500 characters. The card shows it when the point is open.
- `command` is optional: what to run for that check (shell, SQL, curl…), at most 2000 characters.
  The card shows it in a code block with a copy button.
- `[]` means the agent verified everything: no card, and a list left from an earlier run is cleared.
- The app stores the items with the user's answers in the agent metadata, under `toVerify`. The
  ticks live only in the app: `/magic:pr` adds every item to the PR as an empty box, ticked or not.

**The second list**: on the same ping the app also reads `.magic/to-review.json` in each worktree, what
the user should read again before the PR. A JSON array of
`{ "text": string, "kind": "fragile" | "choice", "why"?: string, "file"?: string, "line"?: number, "code"?: string }`:

- At most 12 items across the worktrees, `text` 200 characters, `why` 500, `code` 600. `file` is relative to
  the worktree's root; an absolute path or one that leaves the worktree is ignored.
- The card lists the `fragile` items first. `[]` clears it.
- Stored in the agent metadata under `toReview`, with what the user has marked as seen.

**Behaviour**: always answers 200, whether the files are missing, invalid or
read. Silent (`|| true`) and never blocks the workflow.

**When to call**: once, at the end of `/magic:start` Step 5.5.3, after the file is written in every
worktree.

**Example**:
```bash
[ -n "$MAGIC_SLASH_PORT" ] && [ -n "$MAGIC_SLASH_TERMINAL_ID" ] && curl -s "http://127.0.0.1:$MAGIC_SLASH_PORT/start/to-verify?id=$MAGIC_SLASH_TERMINAL_ID" > /dev/null 2>&1 || true
```
