# The plan file and the phase pings

Read by `SKILL.md` in Steps 5.2.5, 5.3 and 5.4, and handed to the implementation sub-agents
(`references/sub-agents.md`). The app draws the plan from this file: the plan text itself while the
approval is pending, then a to-do list of its steps the agent ticks while it codes. The plan text
shown in the chat stays the source of truth; the file is its mirror for the app.

## 1. Where it lives

**One plan per agent**, in the **primary worktree**: the one this skill works from after Step 4
(the first worktree in a multi-repo start, Step 4.6). The path is absolute:

```text
<absolute path of the primary worktree>/.magic/plan.json
```

Call it `{PLAN_FILE}` below. Every bash block runs in its own shell, so each snippet starts by
setting `PLAN_FILE` to that literal path, never to `$(pwd)` from another directory: the app
refuses a `planPath` that is not exactly `<one of the agent's worktrees>/.magic/plan.json`.

## 2. Format

```json
{
  "strategy": "solo",
  "reviewNotes": ["Cover the empty-list case in the reducer test"],
  "steps": [
    { "id": "1", "title": "Add the endpoint", "files": ["src/routes/login.ts"], "status": "pending" },
    { "id": "2", "title": "Wire the form", "files": ["src/LoginForm.tsx"], "status": "pending" }
  ]
}
```

- `strategy`: `"solo"` or `"multi"`, as Step 5.2.5 chose. `agents`: the number of sub-agents,
  only when `multi`.
- `markdown`: the plan exactly as you display it in the chat (Step 5.2's template, filled in),
  word for word. The app draws it while the plan waits for approval. Never written by hand into
  the JSON: the snippet of §3 reads it from `.magic/plan.md`.
- `reviewNotes`: the suggestions of the plan review (Step 5.2.3) you integrated, one short line
  each. `[]` when the review was skipped or found nothing.
- `steps`: the plan's steps in order. `id` is the step's number as the plan shows it (`"1"`,
  `"2"`…), `title` its heading, `files` the files it creates or changes (repo-relative; in a
  multi-repo plan, prefix each with its repo name), `status` one of `pending`, `running`, `done`.
- Caps, applied by the snippet of §3: 20 steps, 20 files per step, 10 notes; a title is cut at
  200 characters, a file or a note at 300, the plan text at 32 KB.

## 3. Write it (Step 5.2.5, and again after every "Modifications" in Step 5.3)

From the primary worktree. First exclude `.magic/` from git with the snippet of
`references/design-context.md` §4.1 (idempotent). Then write the plan through `jq`, to a
temporary file renamed over the real one: the app may read the file at any moment, and a rename
never shows it half written.

Two blocks. The first puts the plan text, exactly as displayed in the chat, in `.magic/plan.md`
beside the plan file; its quoted heredoc keeps the shell out of it, so backticks and `$` stay as
written. The second builds the JSON and reads that text with `--rawfile`: the markdown never has to
be escaped by hand. `jq` refuses a malformed JSON, in which case nothing is renamed and the
previous file stays.

```bash
PLAN_FILE='{PLAN_FILE}'
mkdir -p "$(dirname "$PLAN_FILE")"
cat > "$(dirname "$PLAN_FILE")/plan.md" <<'MAGIC_PLAN_TEXT'
{the plan, exactly as displayed in the chat}
MAGIC_PLAN_TEXT
```

```bash
PLAN_FILE='{PLAN_FILE}'
jq --rawfile markdown "$(dirname "$PLAN_FILE")/plan.md" \
  '{strategy: (if .strategy == "multi" then "multi" else "solo" end)}
  + (if .strategy == "multi" then {agents: .agents} else {} end)
  + {reviewNotes: [(.reviewNotes // [])[:10][] | tostring | .[:300]],
     markdown: ($markdown | .[:32768]),
     steps: [(.steps // [])[:20][] | {id: (.id | tostring), title: (.title | tostring | .[:200]),
       files: [(.files // [])[:20][] | tostring | .[:300]], status: "pending"}]}' \
  > "$PLAN_FILE.tmp" <<'EOF' && mv "$PLAN_FILE.tmp" "$PLAN_FILE" || rm -f "$PLAN_FILE.tmp"
{ "strategy": "solo", "reviewNotes": [], "steps": [ { "id": "1", "title": "…", "files": ["…"] } ] }
EOF
```

After a "Modifications" answer, rewrite `.magic/plan.md` too: it is the plan the reader approves.

Every step starts `pending`: a rewritten plan starts over. Then tell the app the plan is waiting for
approval, with the same absolute path, URL-encoded:

```bash
PLAN_FILE='{PLAN_FILE}'
[ -n "$MAGIC_SLASH_PORT" ] && [ -n "$MAGIC_SLASH_TERMINAL_ID" ] && curl -s "http://127.0.0.1:$MAGIC_SLASH_PORT/metadata?id=$MAGIC_SLASH_TERMINAL_ID&phase=plan&planPath=$(echo -n "$PLAN_FILE" | jq -sRr @uri)" > /dev/null 2>&1 || true
```

**No plan** (`$START_PLAN` is `false`): write no file, and remove one a reused worktree may still
hold from an earlier ticket, in each worktree, so the app never draws a stale to-do list:

```bash
rm -f .magic/plan.json .magic/plan.md
```

## 4. Tick a step (Step 5.4)

When a step starts, set it to `running`; when it is finished, to `done`. Same temporary file and
rename, then ping the app with the path alone (no `phase`: it stays `code`):

```bash
PLAN_FILE='{PLAN_FILE}'
jq --arg id '{STEP_ID}' --arg s '{STATUS}' '(.steps[] | select(.id == $id) | .status) = $s' "$PLAN_FILE" \
  > "$PLAN_FILE.tmp" && mv "$PLAN_FILE.tmp" "$PLAN_FILE" || rm -f "$PLAN_FILE.tmp"
[ -n "$MAGIC_SLASH_PORT" ] && [ -n "$MAGIC_SLASH_TERMINAL_ID" ] && curl -s "http://127.0.0.1:$MAGIC_SLASH_PORT/metadata?id=$MAGIC_SLASH_TERMINAL_ID&planPath=$(echo -n "$PLAN_FILE" | jq -sRr @uri)" > /dev/null 2>&1 || true
```

`{STEP_ID}` is the step's `id`, `{STATUS}` is `running` or `done`. One writer only: in solo mode
the sub-agent ticks its steps itself; in multi-agent mode the orchestrator ticks them for its
sub-agents, which never touch the file (two writers would lose each other's ticks).

A tick that fails never blocks the implementation: carry on.
