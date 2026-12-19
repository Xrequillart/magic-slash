import * as http from 'http'
import * as fs from 'fs'
import * as path from 'path'
import { URL } from 'url'
import { CONFIG_DIR } from '../config/paths'
import { announcedAgentType, isValidAgentType } from '../config/defaults'
import { isSpecPath } from '../store/spec-file'
import { planRepository } from '../store/plan-file'
import { expandPath } from '../config/validation'
import { AGENT_PHASES, type AgentPhase, type PlanProposedTicket, type PlanTicket, type RepositoryMetadata, type TerminalUsage } from '../../types'

/**
 * Where the running server publishes its port.
 *
 * The port is ephemeral (listen(0)), and the MAGIC_SLASH_PORT env var only
 * reaches PTYs the app spawned itself — a Claude Code started from an external
 * terminal never inherits it. Publishing the port to a well-known file lets any
 * local process find the server, so hooks keep working outside the app.
 *
 * Per-instance (CONFIG_DIR, not the stable dir): one shared file means the last app
 * started wins it, and every session's hooks then report into that one.
 */
const PORT_FILE = path.join(CONFIG_DIR, 'port')

function publishPort(port: number): void {
  try {
    fs.mkdirSync(path.dirname(PORT_FILE), { recursive: true })
    fs.writeFileSync(PORT_FILE, String(port), { encoding: 'utf-8', mode: 0o600 })
  } catch (error) {
    // Non-fatal: in-app terminals still get the port through the environment.
    console.error('[StatusServer] Failed to publish port file:', error)
  }
}

function unpublishPort(): void {
  try {
    // Remove the file only when it still names OUR port. `server` being set is not
    // enough to prove we own it: the test suite starts and stops a real server on a
    // random port, and an unconditional rmSync there deletes the port file of the
    // installed app that is actually serving — the app then looks unreachable to
    // every out-of-app skill until its next launch. Same reasoning for two app
    // instances handing over: the outgoing one must not remove the incoming one's file.
    if (fs.readFileSync(PORT_FILE, 'utf-8').trim() !== String(serverPort)) return
    fs.rmSync(PORT_FILE, { force: true })
  } catch {
    // Unreadable or already gone: nothing of ours to remove. A leftover file is
    // harmless anyway — callers just get a connection refused.
  }
}

type StateCallback = (terminalId: string, state: string) => void
/** `null` only ever for `phase`: a status other than `in progress` clears it. */
type MetadataValue = string | boolean | number | null | string[] | PlanProposedTicket[] | Record<string, RepositoryMetadata>
type MetadataCallback = (terminalId: string, metadata: Record<string, MetadataValue>) => void
type CommandStartCallback = (terminalId: string, command: string) => void
type CommandEndCallback = (terminalId: string, exitCode: number) => void
/** Around an agent's Bash call: the hook's stdin, raw. `before` is awaited, the command waits on it. */
type CommandDiffCallback = (phase: 'before' | 'after', terminalId: string, body: string) => Promise<void>
type RepositoriesCallback = (terminalId: string, repositories: string[]) => void
type UsageCallback = (terminalId: string, usage: TerminalUsage) => void
/**
 * A question hook fired: `body` is the raw hook payload from stdin, forwarded
 * unparsed so the parsing (and its failure modes) live with the question store.
 */
type QuestionCallback = (terminalId: string, body: string) => void
/**
 * The AskUserQuestion hook, which waits on the answer: what it resolves to is the
 * hook's output, or null for none (Claude Code then shows its own dialog). See
 * holdAsk in main/questions/pending-questions.ts.
 */
type AskCallback = (terminalId: string, body: string) => Promise<string | null>
/** The agent is no longer blocked — see the clear hooks in claude-hooks-config. */
type ClearQuestionCallback = (terminalId: string) => void
/** Whether the `claude` whose hook reported (its pid) is the agent's own. */
type ReporterCheck = (terminalId: string, pid: number) => boolean
/** terminalId is undefined for sessions started outside the app (no agent). */
type SkillCallback = (terminalId: string | undefined, skill: string) => void
// Read-back providers: unlike the callbacks above (terminal → app writes), these let a
// terminal-run skill READ from the app's in-memory caches (hydrated from the cloud store).
// Loosely typed on purpose — the values are just JSON-serialized to the response.
type ConfigProvider = () => unknown
type AgentProvider = (terminalId: string) => unknown
/**
 * `path` is the skill's working directory (a repo or one of its worktrees) and
 * decides the repository, hence the flow; `skill` (`magic-commit`) picks the node
 * the answer is centred on. Either may be missing — the provider decides what that
 * means (see main/index.ts: the default flow, no node).
 */
type WorkflowProvider = (path: string | null, skill: string | null) => unknown
/**
 * What follows a magic skill once it is done: the lines to show and the one skill to
 * chain into, for the `outcome` its own table picked (`failed` with `reason` when it
 * stopped on an error). Same `path` and `skill` as WorkflowProvider. See
 * workflow/next.ts for the rules, main/index.ts for the lookup.
 */
type WorkflowNextProvider = (path: string | null, skill: string | null, outcome: string, reason: string) => unknown
/**
 * One action of the flow the calling skill's repository follows, by its node id
 * (`action:a1`): what the hidden `magic-action` skill carries out. Same `path` as
 * WorkflowProvider; null when the repository has no such action. See workflow/actions.ts.
 */
type WorkflowActionProvider = (path: string | null, id: string) => unknown
/**
 * The workflow context of a CUSTOM skill the model just invoked (#333), or null for
 * anything else: a magic skill (it asks `/workflow/next` itself), a skill in no flow, a
 * path matching no repository. `cwd` is the session's working directory, `skill` the
 * name the Skill tool was called with (`check-types`, `plugin:foo`). See
 * workflow/skillContext.ts for the text, main/index.ts for the lookup.
 */
type CustomSkillContextProvider = (cwd: string, skill: string) => string | null
/**
 * `path` is the working directory the skill is in (a repo or one of its
 * worktrees) and is the reliable identifier; `repo` is the legacy name, kept for
 * skills that have not been updated.
 */
type WorktreeFilesWriter = (files: string[], path: string | null, repo: string | null) => void
/**
 * A PR URL was attached to a repository for the first time.
 *
 * `/metadata?prUrl=&prRepo=` is the ONLY place a `prUrl` is ever written, and it
 * is `/magic:pr` that calls it. Without this signal the PR review card stays
 * empty until the watcher's next scheduled tick — up to a full poll interval
 * after the PR was created, which is exactly when the user is looking at it.
 *
 * Registered by the watcher itself (`pr-review-watcher/watcher.ts`), not by
 * `main/index.ts`: this module must stay importable without Electron.
 */
type PRUrlCallback = (terminalId: string, repoPath: string, prUrl: string) => void
/**
 * An agent announced where its spec file will be, for the first time.
 *
 * Same shape and same reason as PRUrlCallback: `/metadata?specPath=` is the only
 * place a spec path is ever written, and the app has work to do the moment it
 * arrives — the plan session is recorded from here, which is what makes a plan
 * survive an agent closed before its spec was ever written.
 */
type SpecPathCallback = (terminalId: string, specPath: string) => void
/**
 * The agent wrote (or rewrote) its spec. Carries no path and no content: the app
 * already knows where the spec is, and the whole point of this design is that the
 * spec's text never travels over a command line.
 */
type PlanSpecCallback = (terminalId: string) => void
/**
 * /magic:start wrote its "to verify" list to `<worktree>/.magic/to-verify.json`. A ping
 * like `PlanSpecCallback`, for the same reason: the app reads the file itself.
 */
type ToVerifyCallback = (terminalId: string) => void
/**
 * /magic:review wrote its sheet for this PR. A ping too: the app derives the file's path from
 * the PR's URL and reads it itself.
 */
type ReviewSheetCallback = (terminalId: string, repoPath: string, prUrl: string) => void
/**
 * /magic:start wrote (or ticked) its plan at `planPath`, already checked to be
 * `<repository>/.magic/plan.json` for one of the agent's repositories. Fired on EVERY
 * ping, unlike SpecPathCallback: the path stays the same while the file changes at each
 * tick, so a repeat is news. The app reads the file itself.
 */
type PlanPathCallback = (terminalId: string, planPath: string) => void
/** The planning session created its tickets. Parsed from the request's JSON array. */
type PlanTicketsCallback = (terminalId: string, tickets: PlanTicket[]) => void
/**
 * The user's browser came back from the Atlassian consent screen.
 *
 * The one route here that a BROWSER calls rather than a hook's `curl`, and the one
 * whose caller is a human waiting on a page. It carries an authorization `code`, or
 * an `error` when the user declined — never a token: the exchange is a separate
 * HTTPS call the main process makes itself, precisely so no credential ever reaches
 * this loopback leg or the browser's history.
 *
 * `code`, `error` and `state` are passed on RAW and unvalidated, because this module
 * cannot judge them: the nonce inside `state` only means something to the process
 * holding the pending attempt's verifier (`main/jira/connect.ts`), which is also
 * where an unknown one is refused. Registered by `ipc/jira-handlers.ts` rather than
 * by `main/index.ts`, so this module stays importable without Electron.
 */
type JiraCallbackHandler = (params: { code: string | null; error: string | null; state: string | null }) => void

let server: http.Server | null = null
let serverPort: number = 0
let stateCallback: StateCallback | null = null
let metadataCallback: MetadataCallback | null = null
let commandStartCallback: CommandStartCallback | null = null
let commandEndCallback: CommandEndCallback | null = null
let commandDiffCallback: CommandDiffCallback | null = null
let repositoriesCallback: RepositoriesCallback | null = null
let usageCallback: UsageCallback | null = null
let questionCallback: QuestionCallback | null = null
let askCallback: AskCallback | null = null
let clearQuestionCallback: ClearQuestionCallback | null = null
let reporterCheck: ReporterCheck | null = null
let skillCallback: SkillCallback | null = null
let configProvider: ConfigProvider | null = null
let agentProvider: AgentProvider | null = null
let workflowProvider: WorkflowProvider | null = null
let workflowNextProvider: WorkflowNextProvider | null = null
let workflowActionProvider: WorkflowActionProvider | null = null
let customSkillContextProvider: CustomSkillContextProvider | null = null
let worktreeFilesWriter: WorktreeFilesWriter | null = null
let prUrlCallback: PRUrlCallback | null = null
let specPathCallback: SpecPathCallback | null = null
let planSpecCallback: PlanSpecCallback | null = null
let toVerifyCallback: ToVerifyCallback | null = null
let reviewSheetCallback: ReviewSheetCallback | null = null
let planPathCallback: PlanPathCallback | null = null
let planTicketsCallback: PlanTicketsCallback | null = null
let jiraCallbackHandler: JiraCallbackHandler | null = null
/**
 * Last PR URL seen per `terminalId:repoPath`, so the callback only fires on a
 * NEW one. `/magic:pr` re-sends the same metadata on later runs, and a tick per
 * repeat would be a free GraphQL query per repeat.
 */
const lastSeenPRUrls = new Map<string, string>()
/**
 * Last spec path seen per terminal, for the same reason: `/magic:plan` re-sends its
 * title on every later metadata write, and a path it already announced is not news.
 */
const lastSeenSpecPaths = new Map<string, string>()

export function getServerPort(): number {
  return serverPort
}

export function setReporterCheck(check: ReporterCheck) {
  reporterCheck = check
}

/**
 * The routes Claude Code's own hooks and statusline call, each with the pid of the
 * `claude` running them (`$PPID`, see claude-hooks-config.ts).
 *
 * WHY: the terminal id comes from the environment, and every process the agent starts
 * inherits it, a `claude` the agent runs itself included (a test, a script, a subagent
 * run by hand). Its hooks then report under the agent's id: its transcript replaces
 * the agent's in the chat, its turns set the agent's state. Only the agent's own
 * `claude` is listened to; a report without a pid (hooks written by an older release)
 * still is, as before.
 */
const AGENT_HOOK_ROUTES = new Set(['/usage', '/status', '/question', '/question/ask', '/question/clear', '/command-diff/before', '/command-diff/after'])

function fromAnotherClaude(url: URL): boolean {
  const terminalId = url.searchParams.get('id')
  const pid = Number(url.searchParams.get('pid'))
  if (!terminalId || !reporterCheck || !AGENT_HOOK_ROUTES.has(url.pathname)) return false
  if (!Number.isInteger(pid) || pid <= 0) return false
  return !reporterCheck(terminalId, pid)
}

export function setStateCallback(callback: StateCallback) {
  stateCallback = callback
}

export function setMetadataCallback(callback: MetadataCallback) {
  metadataCallback = callback
}

export function setPRUrlCallback(callback: PRUrlCallback) {
  prUrlCallback = callback
}

export function setSpecPathCallback(callback: SpecPathCallback) {
  specPathCallback = callback
}

export function setPlanSpecCallback(callback: PlanSpecCallback) {
  planSpecCallback = callback
}

export function setToVerifyCallback(callback: ToVerifyCallback) {
  toVerifyCallback = callback
}

export function setReviewSheetCallback(callback: ReviewSheetCallback) {
  reviewSheetCallback = callback
}

export function setPlanPathCallback(callback: PlanPathCallback) {
  planPathCallback = callback
}

export function setPlanTicketsCallback(callback: PlanTicketsCallback) {
  planTicketsCallback = callback
}

export function setJiraCallbackHandler(callback: JiraCallbackHandler) {
  jiraCallbackHandler = callback
}

export function setCommandDiffCallback(callback: CommandDiffCallback) {
  commandDiffCallback = callback
}

export function setCommandStartCallback(callback: CommandStartCallback) {
  commandStartCallback = callback
}

export function setCommandEndCallback(callback: CommandEndCallback) {
  commandEndCallback = callback
}

export function setRepositoriesCallback(callback: RepositoriesCallback) {
  repositoriesCallback = callback
}

export function setUsageCallback(callback: UsageCallback) {
  usageCallback = callback
}

export function setQuestionCallback(callback: QuestionCallback) {
  questionCallback = callback
}

export function setAskCallback(callback: AskCallback) {
  askCallback = callback
}

export function setClearQuestionCallback(callback: ClearQuestionCallback) {
  clearQuestionCallback = callback
}

export function setSkillCallback(callback: SkillCallback) {
  skillCallback = callback
}

export function setConfigProvider(provider: ConfigProvider) {
  configProvider = provider
}

/**
 * Is the announced spec inside one of the agent's OWN repositories?
 *
 * `isSpecPath` checks shape only, so every absolute `.magic/spec-*.md` satisfies it —
 * including one belonging to a project this agent has nothing to do with. That is not
 * an authorisation, it is a spelling check: the path arrives on a loopback server any
 * local process can call, and the renderer then derives the preview root from the path
 * itself. Binding it to the repositories the agent actually holds is what turns the
 * shape test into a decision about whether THIS agent may name THAT file.
 *
 * The repositories are known by the time this runs: `/magic:plan` sends
 * `/repositories` immediately before `/metadata?specPath=` (skills/magic-plan/SKILL.md).
 * An agent holding none has nothing to bind to, so nothing is accepted for it — a
 * refusal here drops the path and leaves the rest of the metadata write intact.
 */
function specBelongsToAgent(terminalId: string, specPath: string): boolean {
  const agent = agentProvider?.(terminalId) as { repositories?: unknown } | null | undefined
  const repositories = Array.isArray(agent?.repositories) ? agent.repositories : []
  const normalized = path.normalize(specPath)
  return repositories.some((repo) => {
    if (typeof repo !== 'string' || repo === '') return false
    const root = path.normalize(repo)
    return normalized === root || normalized.startsWith(root + path.sep)
  })
}

/**
 * The repository of the agent whose plan `planPath` is, or null: the same binding as
 * `specBelongsToAgent`, but exact. The plan of an agent is `<repository>/.magic/plan.json`
 * for one of ITS repositories, nothing nested below one, nothing named otherwise.
 */
function planBelongsToAgent(terminalId: string, planPath: string): boolean {
  const agent = agentProvider?.(terminalId) as { repositories?: unknown } | null | undefined
  const repositories = Array.isArray(agent?.repositories) ? agent.repositories : []
  return planRepository(planPath, repositories.map((r) => (typeof r === 'string' ? expandPath(r) : r))) !== null
}

/** The `planPath` already stored on the agent, if any: a re-announce of it is not rewritten. */
function storedPlanPath(terminalId: string): string | undefined {
  const agent = agentProvider?.(terminalId) as { metadata?: { planPath?: unknown } } | null | undefined
  const stored = agent?.metadata?.planPath
  return typeof stored === 'string' ? stored : undefined
}

/** What the agent already knows about one repository's PR. */
function storedRepoMetadata(terminalId: string, repoPath: string): RepositoryMetadata | undefined {
  const agent = agentProvider?.(terminalId) as
    | { metadata?: { repositoryMetadata?: Record<string, RepositoryMetadata> } }
    | null
    | undefined
  return agent?.metadata?.repositoryMetadata?.[repoPath]
}

function isAgentPhase(value: string | null): value is AgentPhase {
  return value !== null && (AGENT_PHASES as readonly string[]).includes(value)
}

export function setAgentProvider(provider: AgentProvider) {
  agentProvider = provider
}

export function setWorkflowProvider(provider: WorkflowProvider) {
  workflowProvider = provider
}

export function setWorkflowNextProvider(provider: WorkflowNextProvider) {
  workflowNextProvider = provider
}

export function setWorkflowActionProvider(provider: WorkflowActionProvider) {
  workflowActionProvider = provider
}

export function setCustomSkillContextProvider(provider: CustomSkillContextProvider) {
  customSkillContextProvider = provider
}

/** Told the `cwd` of every prompt the user sends: what starts the workflow's chain count again (chainCounter.ts). */
let userPromptListener: ((cwd: string) => void) | null = null

export function setUserPromptListener(listener: (cwd: string) => void) {
  userPromptListener = listener
}

/**
 * The context `POST /workflow/context` injects for the Skill tool payload in `body`,
 * or null when it injects nothing.
 *
 * Every failure is a null, and deliberately a silent one: the caller is a hook on the
 * critical path of a skill that is starting, and the only useful thing to do with a
 * body it cannot read is to leave that skill exactly as it would have run without the
 * app. Nothing here logs, and not only because there is nothing to act on: the body
 * names a skill that may be the user's employer's own, and a log line is a place it
 * would outlive the request.
 */
/** The hook events that hand a custom skill its context, and so the one the answer names. */
type SkillContextEvent = 'PostToolUse' | 'UserPromptSubmit'

/**
 * The skill a hook's stdin is about, and the event it came from.
 *
 * Two ways in. The model invoking the skill: a PostToolUse on the Skill tool, whose
 * `tool_input.skill` is the bare name. The user typing it: a UserPromptSubmit whose
 * `prompt` OPENS on the command (`/check-types`, `/plugin:foo args`). Claude Code
 * expands a typed command itself, without the Skill tool, so without this second way
 * a custom skill run by hand would end on nothing, whatever its outcomes and links.
 * A prompt that only mentions a command further in is discussing it, not running it.
 */
function skillOfHookInput(payload: unknown): { cwd: string; skill: string; event: SkillContextEvent } | null {
  const { cwd, hook_event_name: eventName, tool_input: input, prompt } = (payload ?? {}) as {
    cwd?: unknown; hook_event_name?: unknown; tool_input?: { skill?: unknown } | null; prompt?: unknown
  }
  if (typeof cwd !== 'string' || !cwd) return null
  if (eventName === 'UserPromptSubmit') {
    if (typeof prompt !== 'string') return null
    const typed = prompt.match(/^\s*\/([A-Za-z0-9][A-Za-z0-9:_-]*)(?=\s|$)/)
    return typed ? { cwd, skill: typed[1], event: 'UserPromptSubmit' } : null
  }
  const raw = input?.skill
  if (typeof raw !== 'string') return null
  // Claude Code passes the bare name (`check-types`, `plugin:foo`); a leading slash is
  // what a model copying a command line would add, and never part of a node's skill.
  const skill = raw.trim().replace(/^\/+/, '')
  return skill ? { cwd, skill, event: 'PostToolUse' } : null
}

function customSkillContextFor(body: string): { context: string; event: SkillContextEvent } | null {
  if (!customSkillContextProvider) return null
  let payload: unknown
  try {
    payload = JSON.parse(body)
  } catch {
    return null
  }
  // Every prompt, a command or not, reaches this route through the UserPromptSubmit hook.
  const { cwd, hook_event_name: eventName } = (payload ?? {}) as { cwd?: unknown; hook_event_name?: unknown }
  if (eventName === 'UserPromptSubmit' && typeof cwd === 'string' && cwd) {
    try { userPromptListener?.(cwd) } catch { /* never in the way of the skill */ }
  }
  const found = skillOfHookInput(payload)
  if (!found) return null
  try {
    const context = customSkillContextProvider(found.cwd, found.skill)
    return context ? { context, event: found.event } : null
  } catch {
    return null
  }
}

/**
 * Answer a read-only route with what its provider returns, as JSON. No provider
 * (a nullish answer) or a throwing one both answer 200 with `fallback`,
 * so a skill reading the route never has to tell those apart.
 */
function sendProvided(res: http.ServerResponse, route: string, fallback: unknown, provide: () => unknown) {
  let payload = JSON.stringify(fallback)
  try {
    payload = JSON.stringify(provide() ?? fallback)
  } catch (e) {
    console.error(`[StatusServer] ${route} provider failed:`, e)
  }
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(payload)
}

export function setWorktreeFilesWriter(writer: WorktreeFilesWriter) {
  worktreeFilesWriter = writer
}

// Read the full request body (used by the POST /usage, /question and /workflow/context routes)
function readRequestBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    const MAX_BODY = 256 * 1024 // guard against runaway payloads
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new Error('Body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')))
    req.on('error', reject)
  })
}

// Effective window learned per model, so a session still under the threshold below shows
// the right total from its first render once any session of that model has crossed it.
const learnedWindowByModel = new Map<string, number>()

/** Test hook: forget the windows learned so far. */
export function resetLearnedContextWindows(): void {
  learnedWindowByModel.clear()
}

// Below this percentage the rounded used_percentage is too coarse to recover a window from.
const MIN_PERCENT_TO_DERIVE = 10
const WINDOW_STEP = 100_000

/**
 * The window Claude Code actually enforces. context_window_size is the model's nominal
 * window, but used_percentage is computed against the effective one: Opus 5.5 reports
 * 1,000,000 while compacting against 400,000 (73,905 tokens came in as 18%, not 7%). The
 * gauge was right and the "x / total" label wrong, so the total is recovered from the
 * tokens and the percentage, snapped to a 100k step since the percentage is rounded.
 */
export function effectiveContextWindow(
  reported: number | undefined,
  tokens: number | undefined,
  percent: number | undefined,
  modelId: string | undefined,
): number | undefined {
  if (reported === undefined) return undefined
  if (tokens !== undefined && tokens > 0 && percent !== undefined && percent >= MIN_PERCENT_TO_DERIVE) {
    const snapped = Math.max(WINDOW_STEP, Math.round((tokens * 100) / percent / WINDOW_STEP) * WINDOW_STEP)
    // Only override a clear disagreement: a consistent payload keeps its own exact size.
    const derived = Math.abs(snapped - reported) / reported > 0.15 ? Math.min(snapped, reported) : reported
    if (modelId) learnedWindowByModel.set(modelId, derived)
    return derived
  }
  const learned = modelId ? learnedWindowByModel.get(modelId) : undefined
  return learned !== undefined && learned <= reported ? learned : reported
}

// Parse the Claude Code statusLine JSON payload into a TerminalUsage object.
// Field names come from the statusLine stdin schema (context_window.*, cost.*, model.*).
// Exported for unit testing.
export function parseStatusLinePayload(body: string): TerminalUsage {
  const data = JSON.parse(body)
  const ctx = data?.context_window ?? {}
  const cost = data?.cost ?? {}
  const rateLimits = data?.rate_limits ?? {}
  const fiveHour = rateLimits?.five_hour ?? {}
  const sevenDay = rateLimits?.seven_day ?? {}
  const numOrUndef = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined)

  const reportedWindowSize = typeof ctx.context_window_size === 'number' ? ctx.context_window_size : undefined
  const contextPercent = typeof ctx.used_percentage === 'number' ? ctx.used_percentage : undefined
  const modelId = typeof data?.model?.id === 'string' ? data.model.id : undefined
  const contextWindowSize = effectiveContextWindow(
    reportedWindowSize,
    typeof ctx.total_input_tokens === 'number' ? ctx.total_input_tokens : undefined,
    contextPercent,
    modelId,
  )
  // Prefer the exact token count from the statusline. Deriving from used_percentage loses
  // precision (a rounded percentage on a 1M-token window jumps in 10k-token steps), so we only
  // fall back to the percentage estimate when the exact count is unavailable.
  let contextTokens: number | undefined
  if (typeof ctx.total_input_tokens === 'number') {
    contextTokens = ctx.total_input_tokens
  } else if (contextPercent !== undefined && contextWindowSize !== undefined) {
    contextTokens = Math.round((contextPercent / 100) * contextWindowSize)
  }

  return {
    costUsd: typeof cost.total_cost_usd === 'number' ? cost.total_cost_usd : undefined,
    contextPercent,
    contextTokens,
    contextWindowSize,
    model: typeof data?.model?.display_name === 'string' ? data.model.display_name : undefined,
    modelId,
    durationMs: typeof cost.total_duration_ms === 'number' ? cost.total_duration_ms : undefined,
    linesAdded: typeof cost.total_lines_added === 'number' ? cost.total_lines_added : undefined,
    linesRemoved: typeof cost.total_lines_removed === 'number' ? cost.total_lines_removed : undefined,
    fiveHourPercent: numOrUndef(fiveHour.used_percentage),
    fiveHourResetsAt: numOrUndef(fiveHour.resets_at),
    sevenDayPercent: numOrUndef(sevenDay.used_percentage),
    sevenDayResetsAt: numOrUndef(sevenDay.resets_at),
    transcriptPath: typeof data?.transcript_path === 'string' && data.transcript_path ? data.transcript_path : undefined,
    version: typeof data?.version === 'string' && data.version ? data.version : undefined,
  }
}

/**
 * Parse the `tickets` query parameter of `GET /plan/tickets` — a JSON array, sent
 * URI-encoded exactly once by the caller.
 *
 * THE WIRE SHAPE, which `/magic:plan` builds with `jq` (see its `references/api.md`):
 *   `[{ "key": "#412", "url": "https://…", "title": "Add SSO", "kind": "epic", "parent_key": null },
 *     { "key": "#413", "url": "https://…", "title": "…", "kind": "story", "parent_key": "#412" }]`
 *
 * `parent_key` is snake_case because that is the column it lands in and what the
 * skill documents; `parentKey` is accepted too, so neither side has to be right about
 * the other's convention. `title` and the parent may be null, which reads as absent.
 *
 * Entries that are not well formed are DROPPED rather than repaired: `key`, `url` and
 * `kind` are what the row is made of, and a ticket labelled neither epic nor story
 * would land in the database as a hierarchy nobody can render. A malformed entry next
 * to good ones must not take them down with it, hence per-entry filtering rather than
 * rejecting the batch. Exported for unit testing.
 */
/**
 * Whether a string is a URL safe to put behind a link a human will click.
 *
 * Only `http:` and `https:`. `WHATWG URL` parsing rather than a prefix test, so that
 * `HTTP://`, surrounding whitespace and `\njavascript:` smuggling all resolve to the
 * scheme the browser would actually use — which is the only thing that matters here.
 */
function isBrowsableUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value === '') return false
  try {
    const scheme = new URL(value).protocol
    return scheme === 'http:' || scheme === 'https:'
  } catch {
    // Not absolute, therefore not a browse link the tracker issued.
    return false
  }
}

/**
 * Parse the `tickets` parameter of `GET /plan/proposed`: the tickets a plan is about to file,
 * `[{ "title": "…", "kind": "epic" }, …]`. Titles are free text and shown as text only; an
 * entry without a title or with another kind is dropped. Capped: a breakdown of more than 50
 * tickets is not one a column lists. Exported for unit testing.
 */
export function parsePlanProposed(raw: string): PlanProposedTicket[] {
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed)) return []
  return parsed.flatMap((entry): PlanProposedTicket[] => {
    if (!entry || typeof entry !== 'object') return []
    const { title, kind } = entry as Record<string, unknown>
    if (typeof title !== 'string' || title.trim() === '') return []
    if (kind !== 'epic' && kind !== 'story') return []
    return [{ title: title.trim().slice(0, 300), kind }]
  }).slice(0, 50)
}

export function parsePlanTickets(raw: string): PlanTicket[] {
  const parsed = JSON.parse(raw)
  if (!Array.isArray(parsed)) return []

  return parsed.flatMap((entry): PlanTicket[] => {
    if (!entry || typeof entry !== 'object') return []
    const record = entry as Record<string, unknown>
    const { key, url, title, kind } = record
    const parentKey = record.parent_key ?? record.parentKey
    if (typeof key !== 'string' || key === '') return []
    // http(s) only, and checked HERE rather than only at render time. This value is
    // stored verbatim and later becomes an `href` on a page other members of the
    // organization open, so a `javascript:` or `data:` target would be a clickable
    // script in someone else's browser. The tracker only ever issues http(s) links, so
    // anything else is either a mistake or an attempt; both are dropped.
    if (!isBrowsableUrl(url)) return []
    if (kind !== 'epic' && kind !== 'story') return []
    return [{
      key,
      url,
      kind,
      ...(typeof title === 'string' && title !== '' ? { title } : {}),
      ...(typeof parentKey === 'string' && parentKey !== '' ? { parentKey } : {}),
    }]
  })
}

/**
 * The "you can close this tab" page the Atlassian callback lands on.
 *
 * FULLY STATIC, with nothing interpolated from the request — not the `code`, not
 * the `state`, not Atlassian's `error` string. Two reasons, and both matter: a
 * reflected query parameter on a loopback page is an XSS any local process could
 * fire, and echoing the `code` would put it in the rendered page (and its Reader
 * view, and its cache) after all the trouble taken to keep it out of the browser.
 *
 * English only, unlike everything the app itself renders: this module is
 * deliberately free of `electron`, so it cannot reach the user's language
 * preference — and the sentence the user actually acts on is the one waiting for
 * them in Settings.
 */
function jiraCallbackPage(failed: boolean): string {
  const title = failed ? 'Connection cancelled' : 'Atlassian account connected'
  const body = failed
    ? 'Nothing was connected. You can close this tab and try again from Magic Slash.'
    : 'You can close this tab and go back to Magic Slash.'
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Magic Slash</title>
<style>
  :root { color-scheme: light dark }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font: 15px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif }
  main { max-width: 28rem; padding: 2rem; text-align: center }
  h1 { font-size: 1.125rem; margin: 0 0 .5rem }
  p { margin: 0; opacity: .7 }
</style>
</head>
<body><main><h1>${title}</h1><p>${body}</p></main></body>
</html>
`
}

export function startStatusServer(): Promise<number> {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      // No CORS headers — server is called from shell hooks (curl), not browsers

      if (!req.url) {
        res.writeHead(400)
        res.end('Bad request')
        return
      }

      try {
        const url = new URL(req.url, `http://localhost:${serverPort}`)

        // Answered as if heard, and dropped. Empty for /question/ask: the nested
        // `claude` then shows its own dialog, as it would outside the app.
        if (fromAnotherClaude(url)) {
          req.resume()
          res.writeHead(200)
          res.end(url.pathname === '/question/ask' ? '' : 'OK')
          return
        }

        if (url.pathname === '/usage') {
          // Statusline usage report — carries cost/context/model as a raw JSON body (POST).
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          readRequestBody(req)
            .then((body) => {
              if (terminalId && body && usageCallback) {
                try {
                  const usage = parseStatusLinePayload(body)
                  usage.updatedAt = Date.now()
                  usageCallback(terminalId, usage)
                } catch (e) {
                  console.error('[Usage] Failed to parse statusline payload:', e)
                }
              }
              res.writeHead(200)
              res.end('OK')
            })
            .catch(() => {
              res.writeHead(200)
              res.end('OK')
            })
          return
        } else if (url.pathname === '/question') {
          // An agent is blocked on a question — the hook POSTs its stdin payload
          // verbatim (AskUserQuestion tool input, or a Notification message).
          //
          // Never fails loudly: a hook that errors or hangs would stall the agent
          // it is reporting on, so every path here answers 200 and the parsing
          // happens behind the callback.
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          // `.finally` rather than a 200 in each branch: "every path answers 200" is
          // the rule here, so it is written once instead of relying on three copies.
          readRequestBody(req)
            .then((body) => {
              if (terminalId && body) questionCallback?.(terminalId, body)
            })
            .catch((e) => {
              console.error('[Questions] Failed to handle question payload:', e)
            })
            .finally(() => {
              res.writeHead(200)
              res.end('OK')
            })
          return
        } else if (url.pathname === '/question/ask') {
          // The AskUserQuestion hook, which prints what this answers: the answer when
          // the app holds the question (the chat answers it), nothing otherwise. The
          // request may stay open as long as a person takes to answer, by design.
          //
          // Never fails loudly either: whatever goes wrong answers an empty 200, and
          // an empty answer is Claude Code showing its own dialog, as without the app.
          const terminalId = url.searchParams.get('id')
          readRequestBody(req)
            .then(async (body) => {
              if (!terminalId || terminalId.startsWith('sidebar-') || !body || !askCallback) return ''
              return (await askCallback(terminalId, body)) ?? ''
            })
            .catch((e) => {
              console.error('[Questions] Failed to handle an ask:', e)
              return ''
            })
            .then((output) => {
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(output)
            })
          return
        } else if (url.pathname === '/question/clear') {
          // The agent moved on (answered in the app, new prompt, or turn finished).
          //
          // ⚠️ This is the ONLY status-server route allowed to clear a question.
          // Doing it from /status would race the generic PreToolUse hook, which
          // reports `working` at the same instant AskUserQuestion is captured.
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          if (terminalId && clearQuestionCallback) {
            clearQuestionCallback(terminalId)
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/status') {
          const terminalId = url.searchParams.get('id')
          const state = url.searchParams.get('state')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          if (terminalId && state && stateCallback) {
            stateCallback(terminalId, state)
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/metadata') {
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          const title = url.searchParams.get('title')
          const branchName = url.searchParams.get('branchName')
          const ticketId = url.searchParams.get('ticketId')
          const description = url.searchParams.get('description')
          const status = url.searchParams.get('status')
          const baseBranch = url.searchParams.get('baseBranch')
          const prUrl = url.searchParams.get('prUrl')
          const prRepo = url.searchParams.get('prRepo')  // Repository path for the PR
          const fullStackTaskId = url.searchParams.get('fullStackTaskId')
          const relatedWorktreesRaw = url.searchParams.get('relatedWorktrees')
          // Absolute path to the spec the planning phase writes.
          //
          // VALIDATED, and this is a trust boundary rather than a formality: this route
          // is a loopback server whose port sits in a world-readable file, so any local
          // process can name any path here. Whatever lands in `specPath` is later read
          // and rendered in the spec panel — and the renderer resolves it by splitting
          // it into its own dirname plus basename, which means config:readFile's
          // containment check compares the file against its own parent and passes for
          // ANY path. That check therefore constrains nothing on this input, and this
          // is the only place that can.
          //
          // Two conditions, and both are needed. `isSpecPath` is the same lexical
          // whitelist plan-sync and outbox already apply before uploading a spec
          // (absolute, inside a `.magic` directory, named `spec-*.md`); it is
          // deliberately lexical, because it must run before the file exists — the
          // writer announces where the spec WILL be minutes ahead of creating it.
          // `specBelongsToAgent` supplies what shape alone cannot: that this agent has
          // any business naming that file. A path failing either is dropped, which
          // leaves a previously announced path untouched rather than clearing it.
          const specPathRaw = url.searchParams.get('specPath')
          const specPath =
            specPathRaw && terminalId && isSpecPath(specPathRaw) && specBelongsToAgent(terminalId, specPathRaw)
              ? specPathRaw
              : null
          // `coder`, `planner` or `reviewer`. VALIDATED here, unlike `status`, which is taken raw:
          // an unrecognised status renders as a neutral pill and is otherwise inert,
          // whereas the type drives the whole sidebar layout and which statuses are
          // offered — so a typo would put a planning agent in front of a coder. An
          // invalid value is dropped, which leaves the existing type untouched rather
          // than clearing it.
          const agentTypeRaw = url.searchParams.get('type')
          const agentType = isValidAgentType(agentTypeRaw) ? agentTypeRaw : null
          // `true` or `false`, the user's answer to /magic:start's auto-mode question, which
          // every later skill of this agent reads back through `/agent`. Exactly those two
          // strings: anything else is dropped and leaves the agent's mode as it was, so a
          // typo never turns questions off.
          const autoModeRaw = url.searchParams.get('autoMode')
          const autoMode = autoModeRaw === 'true' ? true : autoModeRaw === 'false' ? false : null
          // Where the agent stands inside `in progress` (`prep`, `plan`, `code`…). VALIDATED
          // against AGENT_PHASES like `type`, because it picks the card the right column
          // draws: anything else (an empty `phase=` included) is dropped and the rest of the
          // write applies. A status other than `in progress` sent WITHOUT a phase clears it,
          // so the `committed` that ends /magic:commit also ends `committing`.
          const phaseRaw = url.searchParams.get('phase')
          const phase = isAgentPhase(phaseRaw) ? phaseRaw : null
          // Absolute path to the plan /magic:start writes and ticks. VALIDATED for the
          // same reason as `specPath` (the file is read and shown), and tighter: it must be
          // exactly `<repository>/.magic/plan.json` for one of THIS agent's repositories.
          // A refused path is dropped and leaves the rest of the write intact.
          const planPathRaw = url.searchParams.get('planPath')
          const planPath =
            planPathRaw && terminalId && planBelongsToAgent(terminalId, planPathRaw) ? planPathRaw : null
          // Every tick re-sends the same path: stored once, then only the callback fires,
          // so a tick costs no disk write and no cloud upsert.
          const planPathChanged = planPath !== null && terminalId !== null && storedPlanPath(terminalId) !== planPath

          if (terminalId && metadataCallback) {
            const metadata: Record<string, MetadataValue> = {}
            if (title) metadata.title = title
            if (branchName) metadata.branchName = branchName
            if (ticketId) metadata.ticketId = ticketId
            if (description) metadata.description = description
            if (status) metadata.status = status
            if (phase) metadata.phase = phase
            else if (status && status !== 'in progress') metadata.phase = null
            if (planPath && planPathChanged) metadata.planPath = planPath
            if (baseBranch) metadata.baseBranch = baseBranch
            if (specPath) metadata.specPath = specPath
            if (agentType) {
              const current = (agentProvider?.(terminalId) as { metadata?: { type?: string } } | null)?.metadata?.type
              const kept = announcedAgentType(current, agentType, Boolean(ticketId))
              if (kept) metadata.type = kept
            }
            if (autoMode !== null) metadata.autoMode = autoMode
            if (prUrl && prRepo) {
              // Store PR URL per repository. The stored entry comes along when it is the
              // SAME PR: the metadata merge replaces a repository's entry whole, so a skill
              // run twice on one PR would otherwise blank the card, and the watcher would
              // not refill it before the PR moves. Another PR starts from nothing.
              const stored = storedRepoMetadata(terminalId, prRepo)
              metadata.repositoryMetadata = {
                [prRepo]: {
                  ...(stored?.prUrl === prUrl ? stored : { prUrl }),
                  ...(status === 'reviewing' ? { reviewStartedAt: Date.now() } : {}),
                },
              }
            }
            if (fullStackTaskId) metadata.fullStackTaskId = fullStackTaskId
            if (relatedWorktreesRaw) {
              try {
                metadata.relatedWorktrees = JSON.parse(relatedWorktreesRaw)
              } catch (e) {
                console.error('[Hook Metadata] Failed to parse relatedWorktrees:', e)
              }
            }

            // A bare tick (an unchanged planPath and nothing else) has nothing to store.
            const tickOnly = planPath !== null && !planPathChanged && Object.keys(metadata).length === 0
            if (!tickOnly) metadataCallback(terminalId, metadata)
          }

          // AFTER the metadata is stored, so a first announce is on the agent before the
          // app reads the plan back. On every ping: see PlanPathCallback.
          if (terminalId && planPath) {
            try {
              planPathCallback?.(terminalId, planPath)
            } catch (e) {
              console.error('[Hook Metadata] plan path callback failed:', e)
            }
          }

          // Fired AFTER the metadata is stored, so the tick it triggers reads the
          // URL it was told about. Only on a URL that changed for this repo: the
          // same PR re-announced on a later /magic:pr run is not news.
          if (terminalId && prUrl && prRepo) {
            const seenKey = `${terminalId}:${prRepo}`
            // A review just over may have posted its verdict: read it now, the column says it.
            if (lastSeenPRUrls.get(seenKey) !== prUrl || status === 'reviewed') {
              lastSeenPRUrls.set(seenKey, prUrl)
              try {
                prUrlCallback?.(terminalId, prRepo, prUrl)
              } catch (e) {
                console.error('[Hook Metadata] PR URL callback failed:', e)
              }
            }
          }

          // Also AFTER the metadata is stored, and also only on a path that changed:
          // this is what records the planning session, and it reads the agent back
          // from the very metadata written just above. `/magic:plan` re-sends its
          // title (with the same specPath) at several later steps, and each of those
          // would otherwise be a fresh session write for nothing.
          if (terminalId && specPath) {
            if (lastSeenSpecPaths.get(terminalId) !== specPath) {
              lastSeenSpecPaths.set(terminalId, specPath)
              try {
                specPathCallback?.(terminalId, specPath)
              } catch (e) {
                console.error('[Hook Metadata] spec path callback failed:', e)
              }
            }
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/command-diff/before' || url.pathname === '/command-diff/after') {
          // Around an agent's Bash call, for the chat's diff of what it changed. Before is
          // answered once the tree is written, since the command waits on it; after at once.
          // Never fails loudly: whatever goes wrong is a command shown without its diff.
          const terminalId = url.searchParams.get('id')
          const phase = url.pathname.endsWith('before') ? 'before' : 'after'
          const done = () => {
            res.writeHead(200)
            res.end('OK')
          }
          readRequestBody(req)
            .then((body) => {
              if (!terminalId || terminalId.startsWith('sidebar-') || !body || !commandDiffCallback) return
              const measured = commandDiffCallback(phase, terminalId, body)
              if (phase === 'after') {
                done()
                return measured.then(() => undefined)
              }
              return measured
            })
            .catch((e) => {
              console.error('[CommandDiff] Failed to measure a command:', e)
            })
            .finally(() => {
              if (!res.headersSent) done()
            })
          return
        } else if (url.pathname === '/command/start') {
          const terminalId = url.searchParams.get('id')
          const command = url.searchParams.get('cmd')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          const decodedCommand = command ? decodeURIComponent(command) : ''

          if (terminalId && decodedCommand && commandStartCallback) {
            commandStartCallback(terminalId, decodedCommand)
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/command/end') {
          const terminalId = url.searchParams.get('id')
          const exitCodeStr = url.searchParams.get('exit')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          const exitCode = parseInt(exitCodeStr || '0', 10)

          if (terminalId && commandEndCallback) {
            commandEndCallback(terminalId, exitCode)
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/skill') {
          // A skill was invoked in a Claude Code session. Fired by the PreToolUse
          // hook (matcher: "Skill"), so it counts every invocation — slash command
          // or natural-language trigger alike.
          //
          // `id` is OPTIONAL here, unlike every other route: the hook is installed
          // user-globally and also fires in terminals the app did not spawn, where
          // no agent exists. Those runs are still worth counting, unattributed.
          const terminalId = url.searchParams.get('id')
          const skill = url.searchParams.get('name')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          if (skill && skillCallback) {
            skillCallback(terminalId || undefined, skill)
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/repositories') {
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          const reposRaw = url.searchParams.get('repos')

          if (terminalId && reposRaw && repositoriesCallback) {
            try {
              const repos = JSON.parse(reposRaw)
              if (Array.isArray(repos)) {
                repositoriesCallback(terminalId, repos)
              }
            } catch (e) {
              console.error('[Hook Repositories] Failed to parse repos:', e)
            }
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/plan/spec') {
          // The agent wrote a section of its spec. A PING, deliberately: the app knows
          // where the spec is (from `/metadata?specPath=`) and reads the file itself, so
          // no markdown is ever handed to a shell — and the upload, its debounce and the
          // user's opt-out all stay in one place (main/store/plan-sync.ts).
          //
          // GET with a query even though it writes, like /config/worktree-files: these
          // routes are called by curl from a hook, and a body would buy nothing.
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          // An unknown agent, an agent with no spec path, a spec that is not written
          // yet: all no-ops behind this callback, none of them an error. The caller is
          // a `curl` inside a Claude Code turn, and there is nothing it could do with
          // a failure except waste the turn on it.
          if (terminalId && planSpecCallback) {
            try {
              planSpecCallback(terminalId)
            } catch (e) {
              console.error('[Plan] spec callback failed:', e)
            }
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/start/to-verify') {
          // /magic:start wrote what it could not verify itself to
          // `<worktree>/.magic/to-verify.json`. A PING, like /plan/spec: the app reads the
          // file from the agent's worktrees (main/store/to-verify-file.ts), so the list's
          // text never goes through a shell.
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          // An unknown agent, no worktree, a missing or invalid file: no-ops behind this
          // callback, never an error the skill would have to spend its turn on.
          if (terminalId && toVerifyCallback) {
            try {
              toVerifyCallback(terminalId)
            } catch (e) {
              console.error('[Start] to-verify callback failed:', e)
            }
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/review/sheet') {
          // /magic:review wrote what it understood of a PR (its ticket, what was asked, then
          // how the code answers). A PING, like /start/to-verify: no text goes through a shell,
          // and no path is received (main/store/review-file.ts derives it from the PR's URL).
          const terminalId = url.searchParams.get('id')
          const prUrl = url.searchParams.get('prUrl')
          const prRepo = url.searchParams.get('prRepo')

          // An unknown agent, a PR it does not hold, a missing or invalid file: no-ops behind
          // this callback. Sidebar terminals (VS Code extension) are ignored, as above.
          if (terminalId && !terminalId.startsWith('sidebar-') && prUrl && prRepo && reviewSheetCallback) {
            try {
              reviewSheetCallback(terminalId, prRepo, prUrl)
            } catch (e) {
              console.error('[Review] sheet callback failed:', e)
            }
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/plan/proposed' || url.pathname === '/plan/progress') {
          // The plan's tickets BEFORE they exist (its review), then how many are filed so far
          // (its creation). Local only, on the agent: the column lists them, nothing reaches
          // the cloud until /plan/tickets.
          const terminalId = url.searchParams.get('id')
          if (terminalId && !terminalId.startsWith('sidebar-') && metadataCallback) {
            try {
              if (url.pathname === '/plan/proposed') {
                const raw = url.searchParams.get('tickets')
                if (raw) metadataCallback(terminalId, { planProposed: parsePlanProposed(raw), planCreated: 0 })
              } else {
                const created = Number(url.searchParams.get('created'))
                if (Number.isInteger(created) && created >= 0 && created <= 50) metadataCallback(terminalId, { planCreated: created })
              }
            } catch (e) {
              console.error('[Plan] Failed to parse the proposed tickets:', e)
            }
          }
          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/plan/tickets') {
          // The tickets the planning session created, as a URI-encoded JSON array.
          // Same parse-and-guard shape as /repositories above.
          const terminalId = url.searchParams.get('id')

          // Ignore sidebar terminals (VS Code extension)
          if (terminalId?.startsWith('sidebar-')) {
            res.writeHead(200)
            res.end('OK')
            return
          }

          const ticketsRaw = url.searchParams.get('tickets')

          if (terminalId && ticketsRaw && planTicketsCallback) {
            try {
              const tickets = parsePlanTickets(ticketsRaw)
              if (tickets.length > 0) planTicketsCallback(terminalId, tickets)
            } catch (e) {
              console.error('[Plan] Failed to parse tickets:', e)
            }
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/config') {
          // Read-only: the current config from the app's in-memory cache (hydrated from the
          // cloud store). Lets skills read the live config instead of a stale local config.json.
          sendProvided(res, '/config', {}, () => configProvider?.())
        } else if (url.pathname === '/agent') {
          // Read-only: the agent/task metadata for a given terminal id (terminalId === agent.id).
          const terminalId = url.searchParams.get('id')
          sendProvided(res, '/agent', null, () => (terminalId ? agentProvider?.(terminalId) : null))
        } else if (url.pathname === '/workflow/context') {
          // The PostToolUse hook on the Skill tool, and the UserPromptSubmit one for a
          // command typed by hand, POST their stdin here, and whatever
          // this answers IS the hook's stdout, which Claude Code parses as the hook's
          // JSON (see getCustomSkillContextHookConfig in claude-hooks-config.ts). Two
          // answers only: 200 with the hook JSON carrying a custom skill's workflow
          // context, or 204 with no body for everything else. An empty stdout is a
          // hook that had nothing to say; anything else that is not the hook JSON
          // (sendProvided's `null`, an "OK") would be a malformed hook output shown in
          // every session, for every skill, magic or not.
          //
          // No telemetry, no usage and no skill callback here: the body names a skill
          // that is not necessarily ours, and this route only answers with it.
          // An oversized or aborted body is nothing to inject, and nothing worth logging.
          readRequestBody(req)
            .then(customSkillContextFor, () => null)
            .then((found) => {
              if (!found) {
                res.writeHead(204)
                res.end()
                return
              }
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ hookSpecificOutput: { hookEventName: found.event, additionalContext: found.context } }))
            })
          return
        } else if (url.pathname === '/workflow') {
          // Read-only: the workflow the calling skill's repository follows, centred on
          // that skill's node, so it can compute its next steps (#328). `null` when no
          // provider answers — a skill reading that keeps its built-in closing text.
          const path = url.searchParams.get('path')
          const skill = url.searchParams.get('skill')
          sendProvided(res, '/workflow', null, () => workflowProvider?.(path, skill))
        } else if (url.pathname === '/workflow/next') {
          // Read-only: what the calling skill shows and chains into, now that it ended on
          // `outcome`. An empty `outcome` is a custom step that ended on none of its own:
          // only the links taken whatever the outcome apply. Nothing to show (no provider,
          // no outcome at all, a throwing provider) is the empty answer, which leaves the
          // skill on its own closing text.
          const path = url.searchParams.get('path')
          const skill = url.searchParams.get('skill')
          const outcome = url.searchParams.get('outcome')
          const reason = url.searchParams.get('reason') ?? ''
          sendProvided(res, '/workflow/next', { lines: [], chain: null, actions: [] }, () =>
            (outcome !== null ? workflowNextProvider?.(path, skill, outcome, reason) : null))
        } else if (url.pathname === '/workflow/action') {
          // Read-only: one action of the repository's flow, for `magic-action` to carry out.
          // Read from here rather than handed over by the calling skill, so the admin's words
          // reach the agent as they were saved. `null` when there is no such action, which
          // the skill reads as nothing to do.
          const path = url.searchParams.get('path')
          const id = url.searchParams.get('id')
          sendProvided(res, '/workflow/action', null, () => (id ? workflowActionProvider?.(path, id) : null))
        } else if (url.pathname === '/config/worktree-files') {
          // Write: persist a repo's worktreeFiles to the cloud store (the one config mutation
          // skills perform). Kept as GET+query to match the other curl-friendly write routes.
          // `path` identifies the repo unambiguously; `repo` (a name) cannot,
          // since two organizations may each have one by that name — and it was
          // already unreliable, being the folder basename rather than the
          // configured key. Older skills send only `repo`.
          const path = url.searchParams.get('path')
          const repo = url.searchParams.get('repo')
          const filesRaw = url.searchParams.get('files')

          if ((path || repo) && filesRaw && worktreeFilesWriter) {
            try {
              const files = JSON.parse(filesRaw)
              if (Array.isArray(files)) {
                worktreeFilesWriter(files.filter((f): f is string => typeof f === 'string'), path, repo)
              }
            } catch (e) {
              console.error('[StatusServer] /config/worktree-files failed:', e)
            }
          }

          res.writeHead(200)
          res.end('OK')
        } else if (url.pathname === '/jira/callback') {
          // The browser's landing leg of the Atlassian connect flow: the webapp
          // callback validated the state and bounced the user here.
          //
          // Everything interesting happens BEHIND the handler — the code exchange is
          // an HTTPS call the main process makes on its own, so this route's only
          // job is to hand the parameters over and give the human a page saying they
          // can close the tab. It answers immediately rather than awaiting the
          // exchange: a browser staring at a spinner while a token round-trip
          // happens is worse than a page that tells the user to look at the app, and
          // the app pushes the result to Settings either way (jira:statusChanged).
          const code = url.searchParams.get('code')
          const error = url.searchParams.get('error')
          const state = url.searchParams.get('state')

          try {
            jiraCallbackHandler?.({ code, error, state })
          } catch (e) {
            // Never fails loudly: the user is looking at a browser tab, and there is
            // nothing they could do with a 500 here.
            console.error('[StatusServer] Jira callback handler failed:', e)
          }

          // A declined consent screen (or a callback with no code) is not a success,
          // and saying so in the status code keeps the two outcomes distinguishable
          // for anything that watches this route.
          const failed = Boolean(error) || !code
          res.writeHead(failed ? 400 : 200, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(jiraCallbackPage(failed))
        } else if (url.pathname === '/ping') {
          res.writeHead(200)
          res.end('pong')
        } else {
          res.writeHead(404)
          res.end('Not found')
        }
      } catch (error) {
        console.error('[StatusServer] Request error:', error)
        res.writeHead(500)
        res.end('Server error')
      }
    })

    // Listen on a random available port
    server.listen(0, '127.0.0.1', () => {
      const address = server?.address()
      if (address && typeof address === 'object') {
        serverPort = address.port
        publishPort(serverPort)
        console.log(`Magic Slash status server listening on port ${serverPort}`)
        resolve(serverPort)
      } else {
        reject(new Error('Failed to get server port'))
      }
    })

    server.on('error', (error) => {
      reject(error)
    })
  })
}

export function stopStatusServer(): Promise<void> {
  return new Promise((resolve) => {
    // Only a process that published the file may remove it. This is not
    // hypothetical: `before-quit` is registered at module scope and runs in every
    // instance, including the one that loses the single-instance lock and quits
    // without ever calling startStatusServer (see index.ts). Same build means the
    // same CONFIG_DIR, so an unconditional unpublish there would delete the port
    // file of the instance that is actually serving — and the winner only writes
    // it at startup, so nothing would restore it until the next launch.
    if (!server) {
      resolve()
      return
    }

    unpublishPort()
    server.close(() => {
      server = null
      serverPort = 0
      resolve()
    })
  })
}
