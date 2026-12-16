import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { AvatarSourceResult, AvatarWriteResult } from '../avatar'
import type { UsernameCheckResult, UsernameSaveResult } from '../username'
import type { ResolvedWorkflow } from '../workflow/model'
import { parseRemotePairing, parseRemoteState } from './remote-guards'
import type { WorkflowOverlay } from '../workflow/overlay'
import type { ChatSendKey, ChatToolDetail, ChatDiffDisplay, ChatTimestamps, ChatPromptColor } from '../types'
import type { AccountSettings, AgentDisplayMode, AgentPlan, AgentSortMode, ChatPush, ClaudeSessionEntry, PRReviewThread, PRStatusError, PRThreadMutationResult, TerminalMetadata, PlanSettingsInput, RepositoryConfig, UserProfile, ClaudeAccount, SpendSummary, Config, AuthStatus, AccountSession, GitHubAuthStatus, JiraAuthStatus, JiraConnectResult, JiraDisconnectReason, Org, Member, Invitation, MembershipRole, OrgSharedConfig, OrgActivity, OrgAgent, OrgAgentChange, RealtimeStatus, SkillCounts, SkillHours, UsageStats, TelemetryHealth, ThemeId, CodeSample, CodeSampleLanguage, CodeSyntaxChoice, ClaudeModelOption, SplitNewAgentPane, LaunchMode, SidebarPageId, LanguageId, SetupStatus, GhCliStatus, McpServerId, McpHealthReport, McpServerState, PrerequisiteId, SetupHealthSnapshot, TrayState, TrayQuestion, TrayAnswerChoice, TrayAnswerResult, FilePreviewResult, MenuCommand, NewPlanComment, NumberedChatSnapshot, NewPlanLink, PlanCollaboratorWriteResult, PlanCommentsRead, PlanLinksRead, PlanHistoryRead, PlanRevisionDiff, PlanDetail, PlanEditPolicy, PlanEditPolicyUpdateResult, PlanLiveChange, PlanOverview, PlanPresence, PlanLocalSpec, PlanSpecUpdate, PlanSpecUpdateResult, PlanStatus, PlanStatusUpdateResult, PlanTicketOrigin, PlanTicketStates, TicketHeader, RemotePairing, RemoteState, TasksSnapshot, TaskIssueDetail, JiraTaskIssue, JiraTaskIssueDetail, JiraTaskStatusError, InitialPromptMode, LaunchMetadata, RepositoryWorkflowOverlay, RepositoryWorkflowSaveResult, SkillShareResult, WorkflowChange, WorkflowHistoryRead, WorkflowSettings } from '../types'

export type TerminalState = 'idle' | 'working' | 'waiting' | 'completed' | 'error'

export interface TerminalInfo {
  id: string
  name: string
  state: TerminalState
  repositories: string[]
  createdAt?: Date
}

// The chat pushes, by agent: one IPC listener for all of them (see `onChat`).
const chatListeners = new Map<string, Set<(push: ChatPush) => void>>()
ipcRenderer.on('terminal:chat', (_event: IpcRendererEvent, push: ChatPush) => {
  chatListeners.get(push.id)?.forEach((listener) => listener(push))
})

// Config API
const configApi = {
  getConfig: () => ipcRenderer.invoke('config:get'),

  addRepository: (name: string, path: string, keywords: string[]) =>
    ipcRenderer.invoke('config:addRepository', { name, path, keywords }),

  updateRepository: (name: string, updates: Partial<RepositoryConfig>) =>
    ipcRenderer.invoke('config:updateRepository', { name, updates }),

  deleteRepository: (name: string) =>
    ipcRenderer.invoke('config:deleteRepository', { name }),

  renameRepository: (oldName: string, newName: string) =>
    ipcRenderer.invoke('config:renameRepository', { oldName, newName }),

  setRepositoryOrg: (name: string, orgId: string | null) =>
    ipcRenderer.invoke('config:setRepositoryOrg', { name, orgId }),

  updateRepositoryLanguages: (name: string, languages: Record<string, string | null>) =>
    ipcRenderer.invoke('config:updateRepositoryLanguages', { name, languages }),

  updateRepositoryCommitSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['commit']>>) =>
    ipcRenderer.invoke('config:updateRepositoryCommitSettings', { name, settings }),

  updateRepositoryResolveSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['resolve']>>) =>
    ipcRenderer.invoke('config:updateRepositoryResolveSettings', { name, settings }),

  updateRepositoryStartSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['start']>>) =>
    ipcRenderer.invoke('config:updateRepositoryStartSettings', { name, settings }),
  updateRepositoryReviewSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['review']>>) =>
    ipcRenderer.invoke('config:updateRepositoryReviewSettings', { name, settings }),

  updateRepositoryPullRequestSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['pullRequest']>>) =>
    ipcRenderer.invoke('config:updateRepositoryPullRequestSettings', { name, settings }),

  updateRepositoryIssuesSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['issues']>>) =>
    ipcRenderer.invoke('config:updateRepositoryIssuesSettings', { name, settings }),

  // Annotated, unlike its siblings: this is the only config channel whose renderer
  // branches on a field beyond `config`, so an unannotated `any` would let a rename
  // in main compile on both sides and fail at runtime.
  updateRepositoryPlanSettings: (name: string, settings: PlanSettingsInput): Promise<{ config: Config; rejected: string[] }> =>
    ipcRenderer.invoke('config:updateRepositoryPlanSettings', { name, settings }),

  updateRepositoryJiraSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['jira']>>) =>
    ipcRenderer.invoke('config:updateRepositoryJiraSettings', { name, settings }),

  updateRepositoryBranchSettings: (name: string, settings: Partial<NonNullable<RepositoryConfig['branches']>>) =>
    ipcRenderer.invoke('config:updateRepositoryBranchSettings', { name, settings }),

  updateRepositoryWorktreeFilesSettings: (name: string, settings: string[]) =>
    ipcRenderer.invoke('config:updateRepositoryWorktreeFilesSettings', { name, settings }),

  setSyncClaudeTheme: (enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setSyncClaudeTheme', { enabled }),

  setCodeSyntax: (choice: CodeSyntaxChoice): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setCodeSyntax', { choice }),

  setCodeFontSize: (size: number): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setCodeFontSize', { size }),

  setMaxSessions: (count: number): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setMaxSessions', { count }),

  setSessionSleepMinutes: (minutes: number): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setSessionSleepMinutes', { minutes }),

  codeSample: (language: CodeSampleLanguage): Promise<CodeSample> =>
    ipcRenderer.invoke('config:codeSample', { language }),

  setUsageCardEnabled: (enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setUsageCardEnabled', { enabled }),
  setAgentContextEnabled: (enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setAgentContextEnabled', { enabled }),
  setAgentContextMinimized: (minimized: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setAgentContextMinimized', { minimized }),
  setNotifications: (patch: Partial<NonNullable<Config['notifications']>>): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setNotifications', { patch }),
  setUsageLogsEnabled: (enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setUsageLogsEnabled', { enabled }),
  setPlanSyncEnabled: (enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setPlanSyncEnabled', { enabled }),
  setInfoSidebarOnCreate: (open: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setInfoSidebarOnCreate', { open }),
  setDefaultModel: (model: string | null): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setDefaultModel', { model }),
  setConfirmAgentArchive: (enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setConfirmAgentArchive', { enabled }),
  setWorkflowSettings: (patch: WorkflowSettings): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setWorkflowSettings', patch),
  listClaudeModels: (): Promise<ClaudeModelOption[]> => ipcRenderer.invoke('claude:listModels'),
  getClaudeEmojiCompletion: (terminalId?: string): Promise<boolean> =>
    ipcRenderer.invoke('claude:getEmojiCompletion', { terminalId }),
  setClaudeEmojiCompletion: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('claude:setEmojiCompletion', { enabled }),
  setQuickLaunch: (patch: { repo?: string; background?: boolean; launchMode?: LaunchMode | null }): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setQuickLaunch', patch),
  setSidebarPages: (patch: { order?: SidebarPageId[]; hidden?: SidebarPageId[]; shown?: SidebarPageId[]; compact?: boolean }): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setSidebarPages', patch),
  setDefaultDisplayMode: (mode: AgentDisplayMode): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setDefaultDisplayMode', { mode }),
  setChatStickyPrompt: (sticky: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setChatStickyPrompt', { sticky }),

  setChatSettings: (patch: { sendKey?: ChatSendKey; toolDetail?: ChatToolDetail; diffs?: ChatDiffDisplay; timestamps?: ChatTimestamps; promptColor?: ChatPromptColor }): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setChatSettings', patch),

  setSplitNewAgentPane: (pane: SplitNewAgentPane): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setSplitNewAgentPane', { pane }),
  setDailyDigestEnabled: (enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setDailyDigestEnabled', { enabled }),

  updateSplitEnabled: (enabled: boolean) =>
    ipcRenderer.invoke('config:updateSplitEnabled', { enabled }),

  updateSplitActive: (active: boolean) =>
    ipcRenderer.invoke('config:updateSplitActive', { active }),

  updateSpotlight: (spotlight: { enabled: boolean; shortcut: string }) =>
    ipcRenderer.invoke('config:updateSpotlight', spotlight),

  updateLaunchMode: (mode: string) =>
    ipcRenderer.invoke('config:updateLaunchMode', { mode }),

  updateDefaultAgentType: (type: string) =>
    ipcRenderer.invoke('config:updateDefaultAgentType', { type }),

  updateAgentSort: (sort: AgentSortMode): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:updateAgentSort', { sort }),

  updateTasksRepo: (configKey: string): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:updateTasksRepo', { configKey }),

  // The Plans list's repository filter, as a `public.repositories` id. An empty string
  // clears it, which is the list's "all repositories" default.
  updatePlansRepo: (repoId: string): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:updatePlansRepo', { repoId }),

  updateTheme: (theme: ThemeId) =>
    ipcRenderer.invoke('config:updateTheme', { theme }),

  updateLanguage: (language: LanguageId): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:updateLanguage', { language }),

  // The config changed WITHOUT this window asking: a setting or a repository was
  // edited on the web app, or on this account's other machine, and reached us over
  // Realtime. The whole config is in the payload, so there is nothing to fetch.
  onChanged: (callback: (config: Config) => void) => {
    const listener = (_event: IpcRendererEvent, config: Config) => callback(config)
    ipcRenderer.on('config:changed', listener)
    return () => ipcRenderer.removeListener('config:changed', listener)
  },

  validatePath: (path: string) =>
    ipcRenderer.invoke('config:validatePath', { path }),

  // Configured repositories whose path is missing or is not a git repository.
  getInvalidRepos: (): Promise<InvalidRepo[]> => ipcRenderer.invoke('repos:getInvalid'),

  onInvalidRepos: (callback: (repos: InvalidRepo[]) => void) => {
    const listener = (_event: IpcRendererEvent, repos: InvalidRepo[]) => callback(repos)
    ipcRenderer.on('repos:invalid', listener)
    return () => ipcRenderer.removeListener('repos:invalid', listener)
  },

  hasGitHubRemote: (path: string) =>
    ipcRenderer.invoke('config:hasGitHubRemote', { path }),

  getGitHubAuthStatus: (): Promise<GitHubAuthStatus> =>
    ipcRenderer.invoke('config:getGitHubAuthStatus'),

  /** The flow this repository's skills follow (its own, or the default), for the Workflow tab. */
  getRepositoryWorkflow: (name: string): Promise<ResolvedWorkflow> =>
    ipcRenderer.invoke('config:getRepositoryWorkflow', { name }),

  /**
   * What the workflow editor edits: only the steps and link kinds added to the default,
   * with the revision of the row they came from (hand it back to saveRepositoryWorkflow).
   */
  getRepositoryWorkflowOverlay: (name: string): Promise<RepositoryWorkflowOverlay> =>
    ipcRenderer.invoke('config:getRepositoryWorkflowOverlay', { name }),

  /**
   * Who changed the repository's workflow or its /magic:start settings, and when, newest
   * first. READ ONLY: the database's audit trigger writes it, nothing here can.
   */
  getRepositoryWorkflowHistory: (name: string): Promise<WorkflowHistoryRead> =>
    ipcRenderer.invoke('config:getRepositoryWorkflowHistory', { name }),

  /**
   * Save the repository's workflow. An empty overlay puts it back on the default flow.
   * `expectedRevision` is the revision the draft was based on: `conflict` when someone
   * else saved since. `denied` is the backend refusing: only its owner or an org admin
   * may edit it.
   */
  saveRepositoryWorkflow: (name: string, overlay: WorkflowOverlay, expectedRevision: string | null): Promise<RepositoryWorkflowSaveResult> =>
    ipcRenderer.invoke('config:saveRepositoryWorkflow', { name, overlay, expectedRevision }),

  // A repository's workflow changed, saved from any window or from elsewhere (Realtime).
  // The payload names the repository only: read its workflow again.
  onWorkflowChanged: (callback: (change: WorkflowChange) => void) => {
    const listener = (_event: IpcRendererEvent, change: WorkflowChange) => callback(change)
    ipcRenderer.on('workflow:changed', listener)
    return () => ipcRenderer.removeListener('workflow:changed', listener)
  },

  setIntegration: (name: 'atlassian', enabled: boolean): Promise<{ config: Config }> =>
    ipcRenderer.invoke('config:setIntegration', { name, enabled }),

  getGitStatus: (path: string) =>
    ipcRenderer.invoke('config:getGitStatus', { path }),

  getGitDiffStats: (path: string) =>
    ipcRenderer.invoke('config:getGitDiffStats', { path }),

  getBranchCommits: (path: string, targetBranch?: string) =>
    ipcRenderer.invoke('config:getBranchCommits', { path, targetBranch }),

  getRemoteBranches: (path: string) =>
    ipcRenderer.invoke('config:getRemoteBranches', { path }),

  getGitHubRepoUrl: (path: string) =>
    ipcRenderer.invoke('config:getGitHubRepoUrl', { path }),

  getPRTemplate: (repoPath: string) =>
    ipcRenderer.invoke('config:getPRTemplate', { repoPath }),

  createPRTemplate: (repoPath: string, language: string) =>
    ipcRenderer.invoke('config:createPRTemplate', { repoPath, language }),

  updatePRTemplate: (repoPath: string, content: string) =>
    ipcRenderer.invoke('config:updatePRTemplate', { repoPath, content }),

  setAutoStart: (enabled: boolean) =>
    ipcRenderer.invoke('config:setAutoStart', { enabled }),

  getAutoStart: (): Promise<boolean> =>
    ipcRenderer.invoke('config:getAutoStart'),

  readFile: (repoPath: string, filePath: string, status?: string): Promise<FilePreviewResult> =>
    ipcRenderer.invoke('config:readFile', repoPath, filePath, status),

}

// Terminal API
const terminalApi = {
  create: (id: string, name: string, cwd: string) =>
    ipcRenderer.invoke('terminal:create', { id, name, cwd }),

  // `promptMode` decides what happens to `initialPrompt`: 'run' hands it to
  // `claude` as an argument, 'draft' types it into the input box and waits for the
  // person to press Return. See `InitialPromptMode` in types.ts.
  //
  // `metadata` is the identity the caller already knows — which ticket the agent is
  // on and what to call it — set at creation rather than patched in afterwards, so
  // the agent is never briefly a nameless "Claude 3" attached to nothing.
  launchClaude: (id: string, name: string, cwd: string, initialPrompt?: string, promptMode?: InitialPromptMode, metadata?: LaunchMetadata, launchMode?: LaunchMode) =>
    ipcRenderer.invoke('terminal:launchClaude', { id, name, cwd, initialPrompt, promptMode, metadata, launchMode }),

  // `Promise<boolean>` spelled out rather than left to `invoke`'s `any`: the answer is
  // load-bearing for a caller that destroys state once the write has landed, and an
  // implicit `any` would let a missing `await` pass tsc as a truthy Promise.
  write: (id: string, data: string): Promise<boolean> =>
    ipcRenderer.invoke('terminal:write', { id, data }),

  // A chat message, submitted: `data` (already formatted, see prompt-submit.ts), then the
  // Return that sends it, paced by the main process. The one sequence a paired iPhone's
  // prompt goes through too. Resolves with whether the text reached a pty.
  submit: (id: string, data: string): Promise<boolean> =>
    ipcRenderer.invoke('terminal:submit', { id, data }),

  // Whether the agent is shown in a pane: a shown agent's Claude Code is never put to sleep.
  setVisible: (id: string, visible: boolean): Promise<void> =>
    ipcRenderer.invoke('terminal:setVisible', { id, visible }),

  // Starts an agent put to sleep again. Resolves once it can be typed into: true if it slept.
  wake: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('terminal:wake', { id }),

  resize: (id: string, cols: number, rows: number) =>
    ipcRenderer.invoke('terminal:resize', { id, cols, rows }),

  kill: (id: string) =>
    ipcRenderer.invoke('terminal:kill', { id }),

  get: (id: string) =>
    ipcRenderer.invoke('terminal:get', { id }),

  getAll: () =>
    ipcRenderer.invoke('terminal:getAll'),

  getCwd: (id: string) =>
    ipcRenderer.invoke('terminal:getCwd', { id }),

  getSessions: () =>
    ipcRenderer.invoke('terminal:getSessions'),

  getAgents: () =>
    ipcRenderer.invoke('terminal:getAgents'),

  getBuffer: (id: string) =>
    ipcRenderer.invoke('terminal:getBuffer', { id }),

  updateMetadata: (id: string, metadata: Partial<TerminalMetadata>) =>
    ipcRenderer.invoke('terminal:updateMetadata', { id, metadata }),

  updateRepositories: (id: string, repositories: string[]) =>
    ipcRenderer.invoke('terminal:updateRepositories', { id, repositories }),

  updateSplitPane: (id: string, pane: 'left' | 'right') =>
    ipcRenderer.invoke('terminal:updateSplitPane', { id, pane }),

  updateInfoSidebar: (id: string, open: boolean) =>
    ipcRenderer.invoke('terminal:updateInfoSidebar', { id, open }),

  relaunchInCwd: (id: string): Promise<string | null> =>
    ipcRenderer.invoke('terminal:relaunchInCwd', { id }),

  listSessions: (id: string): Promise<ClaudeSessionEntry[]> =>
    ipcRenderer.invoke('terminal:listSessions', { id }),

  resumeSession: (id: string, transcriptPath: string): Promise<boolean> =>
    ipcRenderer.invoke('terminal:resumeSession', { id, transcriptPath }),

  newSession: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('terminal:newSession', { id }),

  needsTrust: (id: string): Promise<string | null> =>
    ipcRenderer.invoke('terminal:needsTrust', { id }),

  acceptTrust: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('terminal:acceptTrust', { id }),

  contextSessions: (id: string): Promise<number> =>
    ipcRenderer.invoke('terminal:contextSessions', { id }),

  writeContextDigest: (id: string): Promise<{ path: string; count: number } | null> =>
    ipcRenderer.invoke('terminal:writeContextDigest', { id }),

  updateDisplayMode: (id: string, mode: AgentDisplayMode) =>
    ipcRenderer.invoke('terminal:updateDisplayMode', { id, mode }),

  // A fenced block of the chat, as shiki HTML in `theme`, or null to draw it plain.
  highlightCode: (code: string, lang: string | undefined, theme: string): Promise<string | null> =>
    ipcRenderer.invoke('code:highlight', { code, lang, theme }),

  // The question the agent is blocked on, if any. Answered through `tray.answerQuestion`.
  getQuestion: (id: string): Promise<TrayQuestion | null> =>
    ipcRenderer.invoke('terminal:getQuestion', { id }),

  onQuestion: (callback: (data: { id: string; question: TrayQuestion | null }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; question: TrayQuestion | null }) => callback(data)
    ipcRenderer.on('terminal:question', listener)
    return () => ipcRenderer.removeListener('terminal:question', listener)
  },

  // The plan /magic:start wrote for the agent (`.magic/plan.json`), or null when it has none
  // or the file is unusable. Updates, one per tick of a step, arrive through `onPlan`.
  getPlan: (id: string): Promise<AgentPlan | null> =>
    ipcRenderer.invoke('terminal:getPlan', { id }),

  onPlan: (callback: (data: { id: string; plan: AgentPlan | null }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; plan: AgentPlan | null }) => callback(data)
    ipcRenderer.on('terminal:plan', listener)
    return () => ipcRenderer.removeListener('terminal:plan', listener)
  },

  // The same, as coloured tokens per line, for the chat's diff cards.
  highlightLines: (code: string, lang: string | undefined, theme: string): Promise<Array<Array<{ content: string; color?: string; fontStyle?: number }>> | null> =>
    ipcRenderer.invoke('code:highlightLines', { code, lang, theme }),

  // Attachments for a chat message, as paths (see main/chat/attachments.ts).
  pickChatFiles: (): Promise<string[]> => ipcRenderer.invoke('chat:pickFiles'),
  savePastedImage: (bytes: Uint8Array, mime: string): Promise<string | null> =>
    ipcRenderer.invoke('chat:savePastedImage', { bytes, mime }),

  // Escape from the chat: answers the prompt Claude Code took back, if it took one.
  interrupt: (id: string): Promise<string | null> =>
    ipcRenderer.invoke('terminal:interrupt', { id }),

  // A paired iPhone's Stop took a prompt back: the chat's composer gets it, as with Escape.
  onRestoredDraft: (callback: (data: { id: string; text: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; text: string }) => callback(data)
    ipcRenderer.on('terminal:restoredDraft', listener)
    return () => ipcRenderer.removeListener('terminal:restoredDraft', listener)
  },

  getChat: (id: string): Promise<NumberedChatSnapshot> =>
    ipcRenderer.invoke('terminal:getChat', { id }),

  // Handed to that agent's listeners only: each call across the bridge copies the push,
  // and every open agent listening to every agent's pushes multiplied that copy.
  onChat: (id: string, callback: (push: ChatPush) => void) => {
    let listeners = chatListeners.get(id)
    if (!listeners) chatListeners.set(id, (listeners = new Set()))
    listeners.add(callback)
    return () => {
      listeners.delete(callback)
      if (listeners.size === 0 && chatListeners.get(id) === listeners) chatListeners.delete(id)
    }
  },

  // Event listeners
  onData: (callback: (data: { id: string; data: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; data: string }) => callback(data)
    ipcRenderer.on('terminal:data', listener)
    return () => ipcRenderer.removeListener('terminal:data', listener)
  },

  onState: (callback: (data: { id: string; state: TerminalState; previousState: TerminalState }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; state: TerminalState; previousState: TerminalState }) => callback(data)
    ipcRenderer.on('terminal:state', listener)
    return () => ipcRenderer.removeListener('terminal:state', listener)
  },

  onAsleep: (callback: (data: { id: string; asleep: boolean }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; asleep: boolean }) => callback(data)
    ipcRenderer.on('terminal:asleep', listener)
    return () => ipcRenderer.removeListener('terminal:asleep', listener)
  },

  onExit: (callback: (data: { id: string; exitCode: number }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; exitCode: number }) => callback(data)
    ipcRenderer.on('terminal:exit', listener)
    return () => ipcRenderer.removeListener('terminal:exit', listener)
  },

  onCwdSync: (callback: (data: { id: string; action: 'relaunched' | 'suggested'; cwd: string; from: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; action: 'relaunched' | 'suggested'; cwd: string; from: string }) => callback(data)
    ipcRenderer.on('terminal:cwdSync', listener)
    return () => ipcRenderer.removeListener('terminal:cwdSync', listener)
  },

  onBranch: (callback: (data: { id: string; branchName: string | null }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; branchName: string | null }) => callback(data)
    ipcRenderer.on('terminal:branch', listener)
    return () => ipcRenderer.removeListener('terminal:branch', listener)
  },

  onMetadata: (callback: (data: { id: string; metadata: TerminalMetadata }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; metadata: TerminalMetadata }) => callback(data)
    ipcRenderer.on('terminal:metadata', listener)
    return () => ipcRenderer.removeListener('terminal:metadata', listener)
  },

  onCommandStart: (callback: (data: { id: string; command: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; command: string }) => callback(data)
    ipcRenderer.on('terminal:commandStart', listener)
    return () => ipcRenderer.removeListener('terminal:commandStart', listener)
  },

  onCommandEnd: (callback: (data: { id: string; exitCode: number }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; exitCode: number }) => callback(data)
    ipcRenderer.on('terminal:commandEnd', listener)
    return () => ipcRenderer.removeListener('terminal:commandEnd', listener)
  },

  onRepositories: (callback: (data: { id: string; repositories: string[] }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; repositories: string[] }) => callback(data)
    ipcRenderer.on('terminal:repositories', listener)
    return () => ipcRenderer.removeListener('terminal:repositories', listener)
  },

  /**
   * The agent's `/magic:plan` spec file changed on disk.
   *
   * Fired by the `/plan/spec` hook ping, unconditionally — whether or not the
   * session syncs to the cloud, and whether or not the app is even online. It exists
   * so a spec view can re-read the local file on a signal instead of holding an
   * `fs.watch` handle per agent. `specPath` is absent when the agent announced no
   * spec path, which is the one case there is nothing to re-read.
   */
  onPlanSpecChanged: (callback: (data: { id: string; specPath?: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; specPath?: string }) => callback(data)
    ipcRenderer.on('plan:specChanged', listener)
    return () => ipcRenderer.removeListener('plan:specChanged', listener)
  },
}

// Command History API
const historyApi = {
  get: (repoPath: string) =>
    ipcRenderer.invoke('history:get', { repoPath }),

  add: (repoPath: string, command: string) =>
    ipcRenderer.invoke('history:add', { repoPath, command }),

  getSuggestion: (repoPath: string, prefix: string) =>
    ipcRenderer.invoke('history:getSuggestion', { repoPath, prefix }),

  getLast: (repoPath: string) =>
    ipcRenderer.invoke('history:getLast', { repoPath }),
}

// Connectivity API (cloud is mandatory: the renderer blocks the whole app until
// the backend reports 'ok'). See main/ipc/connectivity-handlers.ts.
export type ConnectivityStatus = 'ok' | 'unauthorized' | 'unreachable' | 'disabled'

export type StoreWriteKind = 'config' | 'agents'

export interface InvalidRepo {
  name: string
  path: string
  reason: 'missing' | 'not-git' | 'no-local-path'
}

const connectivityApi = {
  check: (): Promise<ConnectivityStatus> => ipcRenderer.invoke('connectivity:check'),
  onStatusChanged: (callback: (status: ConnectivityStatus) => void) => {
    const listener = (_event: IpcRendererEvent, status: ConnectivityStatus) => callback(status)
    ipcRenderer.on('connectivity:statusChanged', listener)
    return () => ipcRenderer.removeListener('connectivity:statusChanged', listener)
  },
  // A write-through to the cloud failed; the local cache was re-synced from the
  // DB (the failed change may be lost). Carries which write failed.
  onWriteError: (callback: (data: { kind: StoreWriteKind }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { kind: StoreWriteKind }) => callback(data)
    ipcRenderer.on('store:writeError', listener)
    return () => ipcRenderer.removeListener('store:writeError', listener)
  },
}

// Window API
const windowApi = {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),

  // The macOS window buttons, hidden while the left sidebar is folded away.
  setButtonsVisible: (visible: boolean): Promise<void> => ipcRenderer.invoke('window:setButtonsVisible', visible),

  // Native fullscreen hides the macOS traffic lights; the left sidebar reads this to
  // drop the room it keeps for them.
  isFullScreen: (): Promise<boolean> => ipcRenderer.invoke('window:isFullScreen'),

  onFullScreenChanged: (callback: (isFullScreen: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, isFullScreen: boolean) => callback(isFullScreen)
    ipcRenderer.on('window:fullscreen-changed', listener)
    return () => ipcRenderer.removeListener('window:fullscreen-changed', listener)
  },
}

// Dialog API
const dialogApi = {
  openFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFolder'),
  openFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFile'),
}

/**
 * Repository API — the operations that act on the FILESYSTEM for a repository,
 * as opposed to `config.*`, which edits its settings.
 *
 * `clone` takes the config record key (which may read `api (Acme)`), the same
 * argument every `config.*Repository` call takes; the folder it creates is named
 * after the remote instead. It binds the resulting path to that repository, so
 * the renderer must reload the config after it resolves.
 */
const repoApi = {
  getCloneDestination: (): Promise<{ destination: string }> =>
    ipcRenderer.invoke('repo:getCloneDestination'),

  setCloneDestination: (destination: string): Promise<{ destination: string }> =>
    ipcRenderer.invoke('repo:setCloneDestination', { destination }),

  clone: (key: string, destination?: string): Promise<{ path: string; destination: string }> =>
    ipcRenderer.invoke('repo:clone', { key, destination }),

  setRemoteUrl: (key: string, remoteUrl: string): Promise<{ config: Config }> =>
    ipcRenderer.invoke('repo:setRemoteUrl', { key, remoteUrl }),
}

// Skills API
const skillsApi = {
  list: () => ipcRenderer.invoke('skills:list'),
  get: (name: string) => ipcRenderer.invoke('skills:get', { name }),
  create: (name: string, content: string, imagePath?: string) =>
    ipcRenderer.invoke('skills:create', { name, content, imagePath }),
  update: (name: string, content: string, imagePath?: string) =>
    ipcRenderer.invoke('skills:update', { name, content, imagePath }),
  delete: (name: string) => ipcRenderer.invoke('skills:delete', { name }),
  getImage: (name: string): Promise<string | null> => ipcRenderer.invoke('skills:getImage', { name }),
  download: (name: string) => ipcRenderer.invoke('skills:download', { name }),
  import: (): Promise<{ success: boolean; name?: string; canceled?: boolean }> =>
    ipcRenderer.invoke('skills:import'),
  listRepoSkills: () => ipcRenderer.invoke('skills:listRepoSkills'),
  getRepoSkill: (filePath: string) => ipcRenderer.invoke('skills:getRepoSkill', { filePath }),
  listingEntries: () => ipcRenderer.invoke('skills:listingEntries'),
  /**
   * How far the repo's copy of `<skill>` (`.claude/skills/<dir>` or `.claude/commands/<rel>.md`)
   * has reached its members: missing, uncommitted, unpushed (to `origin/<branch>`), shared,
   * or unknown when the repo has no folder on this machine.
   */
  repoSkillStatus: (repoName: string, skill: string): Promise<SkillShareResult> =>
    ipcRenderer.invoke('skills:repoSkillStatus', { repoName, skill }),
  /** Whether `~/.claude` has the skill (folder or command), i.e. whether copyToRepo has something to copy. */
  homeHasSkill: (skill: string): Promise<boolean> => ipcRenderer.invoke('skills:homeHasSkill', { skill }),
  /** Copy the personal skill or command into the repo's `.claude/`. Rejects with the reason. */
  copyToRepo: (repoName: string, skill: string): Promise<{ success: true; path: string }> =>
    ipcRenderer.invoke('skills:copyToRepo', { repoName, skill }),
}

// Scripts API
const scriptsApi = {
  getProjectScripts: (repoPath: string) =>
    ipcRenderer.invoke('scripts:getProjectScripts', { repoPath }),
  /**
   * `workspace` is the repo-relative package directory the script runs in — absent for
   * the repository root. An object rather than six positional arguments precisely
   * because that one is optional and sits in the middle of the meaningful ones.
   */
  run: (options: {
    repoPath: string
    workspace?: string
    scriptName: string
    packageManager: string
    agentId: string
    agentName: string
  }) => ipcRenderer.invoke('scripts:run', options),
  stop: (id: string) =>
    ipcRenderer.invoke('scripts:stop', { id }),

  /**
   * The URL a running script announced it serves on — sent once per script, by
   * `main/ipc/script-handlers.ts`, and only for the ones that print one at all.
   */
  onServerUrl: (callback: (data: { id: string; url: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string; url: string }) => callback(data)
    ipcRenderer.on('scripts:serverUrl', listener)
    return () => ipcRenderer.removeListener('scripts:serverUrl', listener)
  },
}

// Tray API (for popover window)
const trayApi = {
  getState: (): Promise<TrayState> => ipcRenderer.invoke('tray:getState'),
  /** Height in CSS pixels the panel measured for itself; main clamps it. */
  resize: (height: number) => ipcRenderer.invoke('tray:resize', { height }),
  showWindow: () => ipcRenderer.invoke('tray:showWindow'),
  /**
   * Answer an agent's pending question by injecting keystrokes into its PTY.
   *
   * `token` comes from the question the panel is displaying: main compares it to
   * what it holds and writes nothing at all if they differ, so a click on a card
   * that went stale between two polls is harmless rather than misdirected.
   */
  answerQuestion: (id: string, token: string, choice: TrayAnswerChoice): Promise<TrayAnswerResult> =>
    ipcRenderer.invoke('tray:answerQuestion', { id, token, choice }),
  focusAgent: (id: string) => ipcRenderer.invoke('tray:focusAgent', id),
  openSettings: () => ipcRenderer.invoke('tray:openSettings'),
  quit: () => ipcRenderer.invoke('tray:quit'),
  onFocusAgent: (callback: (data: { id: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: string }) => callback(data)
    ipcRenderer.on('tray:focusAgent', listener)
    return () => ipcRenderer.removeListener('tray:focusAgent', listener)
  },
  onOpenSettings: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('tray:openSettings', listener)
    return () => ipcRenderer.removeListener('tray:openSettings', listener)
  },
}

// Native menu API — one channel for every item the menu cannot act on alone.
const menuApi = {
  onCommand: (callback: (command: MenuCommand) => void) => {
    const listener = (_event: IpcRendererEvent, command: MenuCommand) => callback(command)
    ipcRenderer.on('menu:command', listener)
    return () => ipcRenderer.removeListener('menu:command', listener)
  },
}

// Quick Launch API
const quickLaunchApi = {
  dispatch: (ticketId: string, action: string) =>
    ipcRenderer.invoke('quicklaunch:dispatch', { ticketId, action }),
  close: () => ipcRenderer.invoke('quicklaunch:close'),
  resize: (height: number) => ipcRenderer.invoke('quicklaunch:resize', { height }),
  onDispatch: (callback: (data: { ticketId: string; action: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { ticketId: string; action: string }) => callback(data)
    ipcRenderer.on('quicklaunch:dispatch', listener)
    return () => ipcRenderer.removeListener('quicklaunch:dispatch', listener)
  },
}

// Shell API
const shellApi = {
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:openExternal', url),
  openInVSCode: (path: string): Promise<void> => ipcRenderer.invoke('shell:openInVSCode', path),
}

// Update status type
export type UpdateStatus =
  | { type: 'checking'; manual?: boolean }
  | { type: 'available'; version: string }
  | { type: 'not-available' }
  | { type: 'downloading'; progress: number }
  | { type: 'downloaded'; version: string; releaseNotes?: string }
  | { type: 'error'; message: string; phase?: 'check' | 'download' | 'install' }

// Updater API
const updaterApi = {
  check: () => ipcRenderer.invoke('updater:check'),
  /** Starts fetching an update that has been found. No-op in any other state. */
  download: (): Promise<void> => ipcRenderer.invoke('updater:download'),
  install: () => ipcRenderer.invoke('updater:install'),
  /**
   * The status as it stands right now. `onStatus` alone is not enough for anything
   * mounted after the startup check has already fired — it would never hear that
   * an update is waiting.
   */
  getStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke('updater:getStatus'),
  getVersion: (): Promise<string> => ipcRenderer.invoke('updater:getVersion'),
  getPendingWhatsNew: (): Promise<{ version: string; releaseNotes: string; releaseDate?: string } | null> =>
    ipcRenderer.invoke('updater:getPendingWhatsNew'),
  clearPendingWhatsNew: (): Promise<void> => ipcRenderer.invoke('updater:clearPendingWhatsNew'),
  getReleaseNotes: (version: string): Promise<{ releaseNotes: string; releaseDate?: string } | null> =>
    ipcRenderer.invoke('updater:getReleaseNotes', version),
  onStatus: (callback: (status: UpdateStatus) => void) => {
    const listener = (_event: IpcRendererEvent, status: UpdateStatus) => callback(status)
    ipcRenderer.on('updater:status', listener)
    return () => ipcRenderer.removeListener('updater:status', listener)
  },
}

// PR Review Watcher API
const prWatcherApi = {
  /** Resolves to the saved config, so a caller can push it straight into the store. */
  setEnabled: (enabled: boolean): Promise<Config> =>
    ipcRenderer.invoke('prWatcher:setEnabled', enabled),
  getStatus: (): Promise<{ enabled: boolean; pollIntervalMs: number; watchingCount: number; lastTickAt: number | null }> =>
    ipcRenderer.invoke('prWatcher:getStatus'),
  setInterval: (ms: number) =>
    ipcRenderer.invoke('prWatcher:setInterval', ms),
  /**
   * Re-reads one PR (or all of them when `prUrl` is omitted) right now. Works
   * even when the watcher is disabled, and is never refused for staleness — it
   * waits for any tick already in flight, then reads. `refreshed: false` only
   * means another tick claimed the pass, which wrote fresh data anyway.
   */
  refresh: (prUrl?: string): Promise<{ refreshed: boolean }> =>
    ipcRenderer.invoke('prWatcher:refresh', prUrl),
  /**
   * The comment threads of one PR, fetched on demand — nothing polls this and
   * nothing caches it. Resolves to a named error rather than rejecting when GitHub
   * refuses; it only rejects on a malformed URL.
   */
  comments: (prUrl: string): Promise<PRReviewThread[] | PRStatusError> =>
    ipcRenderer.invoke('prWatcher:comments', prUrl),
  /**
   * Replies on a review thread (`PRRT_…` id) on GitHub, from the app. Resolves to
   * `{ ok: true, commentId }` once GitHub confirmed it, or to a named error — invalid
   * input included — and never rejects; on an error nothing changed on GitHub.
   */
  replyThread: (threadId: string, body: string): Promise<PRThreadMutationResult> =>
    ipcRenderer.invoke('prWatcher:replyThread', threadId, body),
  /** Resolves a review thread on GitHub. Same contract as `replyThread`. */
  resolveThread: (threadId: string): Promise<PRThreadMutationResult> =>
    ipcRenderer.invoke('prWatcher:resolveThread', threadId),
  setAutoLaunchSkills: (enabled: boolean) =>
    ipcRenderer.invoke('prWatcher:setAutoLaunchSkills', enabled),
  sendCommand: (terminalId: string, command: string): Promise<{ launched: boolean; copied: boolean }> =>
    ipcRenderer.invoke('prWatcher:sendCommand', { terminalId, command }),
  onUpdated: (callback: (data: PRWatcherUpdate) => void) => {
    const listener = (_event: IpcRendererEvent, data: PRWatcherUpdate) => callback(data)
    ipcRenderer.on('prWatcher:updated', listener)
    return () => ipcRenderer.removeListener('prWatcher:updated', listener)
  },
}

interface PRWatcherUpdate {
  terminalId: string
  repoPath: string
  prUrl: string
  status: string
  commentCount: number
  reviewers: string[]
  merged: boolean
  closed: boolean
}

// Profile API
const profileApi = {
  get: (): Promise<UserProfile | null> => ipcRenderer.invoke('profile:get'),
  save: (data: UserProfile) => ipcRenderer.invoke('profile:save', data),

  // The HANDLE. Not part of the profile the two calls above move around either: it
  // is an account field, it is UNIQUE across every user, and `profile:save` must
  // never carry it — that write rebuilds every optional column, so a handle riding
  // along would be cleared by the next profile edit.

  /**
   * What the account card reads on mount: the handle, when the password last changed,
   * and when the account was created. One channel for the three, because the first two
   * are two columns of one row.
   */
  getAccountSettings: (): Promise<AccountSettings> => ipcRenderer.invoke('profile:getAccountSettings'),
  /**
   * Is this one free? For the hint under the field, on every keystroke.
   *
   * ADVISORY — it answers for the instant it ran and reserves nothing. A `false`
   * from `setUsername` is the only authoritative answer, because the unique index is
   * what decides. Main judges the SHAPE without a round trip, so a half-typed handle
   * costs nothing.
   */
  checkUsername: (raw: string): Promise<UsernameCheckResult> =>
    ipcRenderer.invoke('profile:checkUsername', raw),
  /**
   * Claim it. Refusals come back as reason CODES the caller maps to a message key —
   * `taken` among them, which is a result and not an error: the user answers it by
   * typing a different handle.
   */
  setUsername: (raw: string): Promise<UsernameSaveResult> =>
    ipcRenderer.invoke('profile:setUsername', raw),

  // The profile photo. It is NOT part of the profile the two calls above move
  // around: the bytes live in a private Supabase Storage bucket the main process
  // alone can reach, and `profile:save` must never carry the avatar or a profile
  // edit would erase it.

  /**
   * Open the OS picker and hand back the chosen file as a data URL, so the
   * renderer can crop it on a canvas.
   *
   * NO ARGUMENT, and that is the design: main opens the dialog and reads the
   * result in one operation, so the renderer never supplies a path and never
   * learns one. A `readAvatarSource(path)` used to sit here, and a channel that
   * reads whatever path it is handed is an arbitrary-file-read channel however
   * well-behaved its callers are.
   *
   * Refusals come back as a reason CODE — the size cap and the accepted
   * extensions are checked in main, where the ORIGINAL file's size is knowable,
   * and the caller maps the code to a message key. `'cancelled'` is in the same
   * union and is NOT a refusal: dismissing the dialog must show nothing.
   */
  pickAvatarSource: (): Promise<AvatarSourceResult> =>
    ipcRenderer.invoke('profile:pickAvatarSource'),
  /** The stored photo as a data URL, or null when there is none. */
  getAvatar: (): Promise<string | null> => ipcRenderer.invoke('profile:getAvatar'),
  /**
   * Upload a 256 px WebP data URL as the photo.
   *
   * On failure the result may carry `avatar`: the photo as the SERVER now has it.
   * A write is a blob then a pointer, so a failure of the second happens with the
   * first already done and whatever is on screen is no longer true. An ABSENT
   * `avatar` means main could not find out either — refetch rather than assume.
   *
   * `reason: 'offline'` is the OTHER kind of `ok: false`, and it carries neither an
   * `error` nor an `avatar` because neither exists: there was no session, so nothing
   * was attempted and the stored photo is untouched. Do not resync on it — the value
   * a signed-out read returns is `null`, and adopting it would blank a face that is
   * still on the server.
   */
  setAvatar: (dataUrl: string): Promise<AvatarWriteResult> =>
    ipcRenderer.invoke('profile:setAvatar', dataUrl),
  /** Delete the photo, blob and pointer. Same result contract as setAvatar. */
  removeAvatar: (): Promise<AvatarWriteResult> =>
    ipcRenderer.invoke('profile:removeAvatar'),
}

// Setup API — machine prerequisites, MCP servers and integrations. Replaces what the
// install script used to do; see main/setup/.
const setupApi = {
  getStatus: (): Promise<SetupStatus> => ipcRenderer.invoke('setup:getStatus'),
  provisionMcp: (id: McpServerId): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('setup:provisionMcp', { id }),
  removeMcp: (id: McpServerId): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('setup:removeMcp', { id }),
  getMcpServers: (): Promise<{ servers: McpServerState[]; report: McpHealthReport | null }> =>
    ipcRenderer.invoke('setup:getMcpServers'),
  checkMcpHealth: (): Promise<{ servers: McpServerState[]; report: McpHealthReport }> =>
    ipcRenderer.invoke('setup:checkMcpHealth'),
  checkGhCli: (): Promise<GhCliStatus> => ipcRenderer.invoke('setup:checkGhCli'),
  installPrerequisite: (id: PrerequisiteId): Promise<{ ok: boolean; output: string; error?: string }> =>
    ipcRenderer.invoke('setup:installPrerequisite', { id }),
  reinstallSkills: (): Promise<{ updated: string[]; errors: string[] }> =>
    ipcRenderer.invoke('setup:reinstallSkills'),
  setIntegrations: (atlassian: boolean): Promise<SetupStatus> =>
    ipcRenderer.invoke('setup:setIntegrations', { atlassian }),
  // The background setup check (#379): `claude mcp list` and `gh`, one run at a time.
  /** The last answer, instantly. */
  getHealth: (): Promise<SetupHealthSnapshot> => ipcRenderer.invoke('setup:getHealth'),
  /** A new run only when the last answer is older than 30 minutes: the panel opening. */
  ensureFreshHealth: (): Promise<SetupHealthSnapshot> => ipcRenderer.invoke('setup:ensureFreshHealth'),
  /** A forced run, or the one in flight: the panel's Check. */
  checkHealth: (): Promise<SetupHealthSnapshot> => ipcRenderer.invoke('setup:checkHealth'),
  // Every snapshot the main process pushes: a run starting, a run done, a repair made.
  onHealth: (callback: (snapshot: SetupHealthSnapshot) => void) => {
    const listener = (_event: IpcRendererEvent, snapshot: SetupHealthSnapshot) => callback(snapshot)
    ipcRenderer.on('setup:health', listener)
    return () => ipcRenderer.removeListener('setup:health', listener)
  },
  // Homebrew output, line by line, while an install runs.
  onInstallProgress: (callback: (data: { id: PrerequisiteId; chunk: string }) => void) => {
    const listener = (_event: IpcRendererEvent, data: { id: PrerequisiteId; chunk: string }) => callback(data)
    ipcRenderer.on('setup:installProgress', listener)
    return () => ipcRenderer.removeListener('setup:installProgress', listener)
  },
}

// Usage API (Claude account + estimated spend)
const usageApi = {
  getAccount: (): Promise<ClaudeAccount | null> => ipcRenderer.invoke('usage:getAccount'),
  getSpend: (): Promise<SpendSummary> => ipcRenderer.invoke('usage:getSpend'),
  getTelemetryHealth: (): Promise<TelemetryHealth> => ipcRenderer.invoke('usage:getTelemetryHealth'),
  // Team page: how long the SIGNED-IN USER has spent inside the skills, all time and this
  // week. No org argument, and no org variant — see the RPC for why that is a different
  // question rather than a missing parameter. `null` means the read failed.
  getSkillHours: (): Promise<SkillHours | null> => ipcRenderer.invoke('usage:getSkillHours'),
}

// Auth API (optional cloud auth via Supabase — never required for the app to run)
const authApi = {
  status: (): Promise<AuthStatus> => ipcRenderer.invoke('auth:status'),
  login: (email: string, password: string): Promise<AuthStatus> =>
    ipcRenderer.invoke('auth:login', { email, password }),
  signup: (email: string, password: string, opts?: { orgName?: string; invitationToken?: string }): Promise<AuthStatus> =>
    ipcRenderer.invoke('auth:signup', { email, password, orgName: opts?.orgName, invitationToken: opts?.invitationToken }),
  logout: (): Promise<AuthStatus> => ipcRenderer.invoke('auth:logout'),
  requestPasswordReset: (email: string): Promise<void> =>
    ipcRenderer.invoke('auth:requestPasswordReset', { email }),
  confirmPasswordReset: (email: string, code: string, newPassword: string): Promise<void> =>
    ipcRenderer.invoke('auth:confirmPasswordReset', { email, code, newPassword }),
  updatePassword: (newPassword: string): Promise<void> =>
    ipcRenderer.invoke('auth:updatePassword', { newPassword }),
  requestEmailChange: (newEmail: string): Promise<void> =>
    ipcRenderer.invoke('auth:requestEmailChange', { newEmail }),
  confirmEmailChange: (newEmail: string, code: string): Promise<AuthStatus> =>
    ipcRenderer.invoke('auth:confirmEmailChange', { newEmail, code }),
  deleteAccount: (): Promise<AuthStatus> => ipcRenderer.invoke('auth:deleteAccount'),
  listSessions: (): Promise<AccountSession[]> => ipcRenderer.invoke('auth:listSessions'),
  revokeSession: (sessionId: string): Promise<void> => ipcRenderer.invoke('auth:revokeSession', { sessionId }),
  revokeOtherSessions: (): Promise<void> => ipcRenderer.invoke('auth:revokeOtherSessions'),
  onStatusChanged: (callback: (status: AuthStatus) => void) => {
    const listener = (_event: IpcRendererEvent, status: AuthStatus) => callback(status)
    ipcRenderer.on('auth:statusChanged', listener)
    return () => ipcRenderer.removeListener('auth:statusChanged', listener)
  },
}

// Atlassian account API — the user's OWN Jira credential, connected by SSO.
//
// NOTHING secret crosses this bridge, by construction: the credential is encrypted
// by the OS keychain and never leaves the main process, so the renderer only ever
// sees a `JiraAuthStatus` (a display name, a site URL, two booleans).
//
// `connect()` resolves as soon as the browser is on its way and still reports "not
// connected" — the consent screen finishes minutes later, on the loopback callback,
// which is why `onStatusChanged` is not optional here the way it is elsewhere. Its
// reason code tells a cancelled attempt from a timed-out one.
const jiraApi = {
  authStatus: (): Promise<JiraAuthStatus> => ipcRenderer.invoke('jira:authStatus'),
  // Resolves to `{ started: false, failure }` on a flow that could not start — the
  // renderer translates the code. Nothing here ever hands a raw `Error.message` up.
  connect: (): Promise<JiraConnectResult> => ipcRenderer.invoke('jira:connect'),
  disconnect: (): Promise<JiraAuthStatus> => ipcRenderer.invoke('jira:disconnect'),
  onStatusChanged: (callback: (status: JiraAuthStatus, reason?: JiraDisconnectReason) => void) => {
    const listener = (_event: IpcRendererEvent, status: JiraAuthStatus, reason?: JiraDisconnectReason) =>
      callback(status, reason)
    ipcRenderer.on('jira:statusChanged', listener)
    return () => ipcRenderer.removeListener('jira:statusChanged', listener)
  },
}

// Tasks API — the open GitHub issues of every GitHub-tracked repository.
// One call, no subscription: the page reads on open and on an explicit reload.
const tasksApi = {
  listOpenIssues: (configKey: string | null): Promise<TasksSnapshot> =>
    ipcRenderer.invoke('tasks:listOpenIssues', { configKey }),
  // The other half of ONE issue, read when the detail panel opens on it. Keyed by
  // the repository's config key rather than by owner/repo or a URL: the main
  // process owns the parsing, and the renderer has no business naming a host.
  getIssueDetail: (configKey: string, number: number): Promise<TaskIssueDetail | PRStatusError> =>
    ipcRenderer.invoke('tasks:getIssueDetail', { configKey, number }),
  // The Jira twin, keyed by the issue KEY because that is a Jira ticket's identity.
  // A separate channel rather than a widened one: the two reads go to different
  // APIs, need different credentials, and fail into two different named unions.
  getJiraIssueDetail: (configKey: string, key: string): Promise<JiraTaskIssueDetail | JiraTaskStatusError> =>
    ipcRenderer.invoke('tasks:getJiraIssueDetail', { configKey, key }),
  // The sprint search, for the tickets the board's per-column budgets could not reach.
  // Called on a debounced keystroke and ONLY while some column reported itself short —
  // an untruncated board holds every ticket it has, so its search box is already exact.
  searchSprint: (configKey: string, query: string): Promise<{ issues: JiraTaskIssue[] } | JiraTaskStatusError> =>
    ipcRenderer.invoke('tasks:searchSprint', { configKey, query }),
  // Several tickets' CURRENT state, off their trackers, in one call per tracker — what
  // a plan's page decorates its ticket tree with. Keyed and answered by the string the
  // caller sent (`#412`, `PROJ-1234`), which is how `plan_tickets` spells a key.
  //
  // The one read here with NO error union, and that is the contract rather than an
  // omission: every failure — no credential, an unconfigured repository, a ticket
  // deleted since — renders as a row without a pill, so they are one absent entry. See
  // `PlanTicketStates`.
  ticketStatuses: (configKey: string, keys: string[]): Promise<PlanTicketStates> =>
    ipcRenderer.invoke('tasks:ticketStatuses', { configKey, keys }),
  // One ticket's title, tracker state and assignee, for the coder column's ticket card.
  // Null on any failure, like `ticketStatuses`' absent key.
  ticketHeader: (configKey: string, key: string): Promise<TicketHeader | null> =>
    ipcRenderer.invoke('tasks:ticketHeader', { configKey, key }),
}

// Plans API — every `/magic:plan` session the reader may see: their own, plus their
// teammates' on the repositories their organizations share.
//
// THE LIST has no subscription: it reads when the page opens, and again when the reader
// asks it to after a read that failed — the Retry button of the page's error state.
// ONE OPEN PLAN is live (`live` below, #306): `plan_sessions` and `plan_comments` are
// published since 20260929110000, and the main process joins that plan's channels for
// the page, which is what keeps the socket on that side of the bridge.
const plansApi = {
  list: (): Promise<PlanOverview> => ipcRenderer.invoke('plans:list'),
  // ONE plan, with the spec markdown the list leaves out and the tickets it created.
  // Read on opening a row, and from the cloud row rather than from any file: a
  // colleague's `.magic/spec-*.md` only exists on their machine, so the stored copy is
  // the only one this app can reach. `id` is the uuid the list handed over.
  detail: (id: string): Promise<PlanDetail> => ipcRenderer.invoke('plans:detail', id),
  // The reverse lookup: the plan a ticket came out of, or null — which is what most
  // tickets answer, since most were filed by hand. Takes the repositories as CLOUD
  // uuids rather than config keys, because that is what `plan_sessions.repo_id` is (and
  // several, since one ticket's card can stand for several), plus the ticket key in
  // every spelling the caller's rows might use (`#412` and `412` are the same ticket;
  // see skills/magic-plan §7.2 against the table's own comment).
  forTicket: (repoIds: string[], keys: string[]): Promise<PlanTicketOrigin | null> =>
    ipcRenderer.invoke('plans:forTicket', { repoIds, keys }),
  // The comments on one plan's spec, and the three ways of changing them. The FIRST
  // WRITES in this API, which is otherwise a reader of what the main process uploaded.
  //
  // Nothing here says who may do what: `plan_comments`' RLS policies decide, and the
  // handlers behind these channels check the SHAPE of their arguments and nothing more.
  // A write that the policies refuse comes back `false`, which is also what a dropped
  // connection answers — the two are one state to the caller, whose next move is the
  // same either way.
  //
  // EVERY WRITE IS FOLLOWED BY A REFETCH, on the renderer's side (`usePlanComments`).
  // A reply a colleague posts while the plan is open arrives through `live.onChanged`,
  // which is a nudge to run that same read again: the rows never travel over it.
  comments: {
    // `sessionId` is the uuid the detail read handed over. Answers an unfailed empty
    // set for a plan that does not exist or is not visible, exactly as `detail` answers
    // a null session: RLS spells both the same way.
    list: (sessionId: string): Promise<PlanCommentsRead> =>
      ipcRenderer.invoke('plans:comments:list', sessionId),
    // The author is NOT a parameter: the main process signs the row off the stored
    // session, because the insert policy tests `author_id = auth.uid()` and a value
    // chosen by the renderer could only ever be right by accident.
    create: (input: NewPlanComment): Promise<boolean> =>
      ipcRenderer.invoke('plans:comments:create', input),
    // The body alone. A comment cannot be moved to another passage or another thread —
    // there is no interface for either, and the patch that reaches PostgREST lists one
    // column.
    update: (id: string, body: string): Promise<boolean> =>
      ipcRenderer.invoke('plans:comments:update', { id, body }),
    // The replies under it survive: `parent_id` is `on delete set null`, so deleting
    // your own comment never takes a colleague's answer with it.
    remove: (id: string): Promise<boolean> =>
      ipcRenderer.invoke('plans:comments:delete', id),
  },
  // The external links pinned to a plan — Figma, Notion, a Claude artifact. Rows of their
  // own in `plan_links`, never part of the spec. The same contract as `comments`: the
  // policies decide who may do what, a refused write answers `false`, and every write is
  // followed by a refetch (`usePlanLinks`).
  links: {
    list: (sessionId: string): Promise<PlanLinksRead> =>
      ipcRenderer.invoke('plans:links:list', sessionId),
    // http(s) only; the handler and the table both refuse anything else.
    create: (input: NewPlanLink): Promise<boolean> =>
      ipcRenderer.invoke('plans:links:create', input),
    remove: (id: string): Promise<boolean> =>
      ipcRenderer.invoke('plans:links:delete', id),
  },
  // The plan's history: who changed its spec, when, by hand or through which Claude agent,
  // and every link pinned or removed. READ ONLY — revisions are recorded by the main process
  // after each save, link events by the database — so there is nothing here to write with.
  history: {
    list: (sessionId: string): Promise<PlanHistoryRead> =>
      ipcRenderer.invoke('plans:history:list', sessionId),
    // Two revision ids, never two texts: main reads both under the reader's own access and
    // answers the newer one highlighted, the older one's lines injected as removed rows.
    // `fromRevisionId` null diffs the plan's first revision against nothing.
    diff: (fromRevisionId: string | null, toRevisionId: string): Promise<PlanRevisionDiff> =>
      ipcRenderer.invoke('plans:history:diff', { fromRevisionId, toRevisionId }),
  },
  // Save a spec edited in the app — mine or a colleague's, when the plan is on a
  // repository our organization shares. The cloud row is written first, and this
  // machine's `.magic/spec-*.md` follows only when the plan is mine AND the file holds
  // nothing the cloud lacks; `fileWritten` says which.
  //
  // `expectedUpdatedAt` is the session's `updatedAt` EXACTLY as `detail` returned it —
  // the raw string, never through a `Date`. It is the conflict guard: a plan changed
  // since the editor opened answers `conflict` and nothing is overwritten. Nothing is
  // queued either: offline is `failed`, and the draft is the caller's to keep.
  updateSpec: (input: PlanSpecUpdate): Promise<PlanSpecUpdateResult> =>
    ipcRenderer.invoke('plans:updateSpec', input),
  // Where this plan's `.magic/spec-*.md` is on THIS machine, and the repository root it
  // lives in, so the page can open `/magic:plan-change` on it. Only the author's plan can
  // answer `ok`: a colleague's file is on their disk (`not_owner`), and one of mine made
  // on another laptop or since deleted is `no_file`.
  localSpec: (id: string): Promise<PlanLocalSpec> => ipcRenderer.invoke('plans:localSpec', id),
  // Set the plan's status by hand — the author or a member of its organization. The
  // database holds it against the agent's later uploads and records the change in the
  // history. `updatedAt` is the row's new one, for the spec editor's conflict guard.
  updateStatus: (input: { id: string; status: PlanStatus }): Promise<PlanStatusUpdateResult> =>
    ipcRenderer.invoke('plans:updateStatus', input),
  // Who besides the author may see and edit the plan: nobody (personal), the whole
  // organization, its admins, or the members invited to. Only the author or an org admin may
  // change it, and only the author may make it personal or share it again (the database
  // refuses anyone else); `updatedAt` is the row's new one, as for a status change.
  setEditPolicy: (input: { id: string; policy: PlanEditPolicy }): Promise<PlanEditPolicyUpdateResult> =>
    ipcRenderer.invoke('plans:setEditPolicy', input),
  // Invite a member of the plan's organization (or, on a personal repository, of one of the
  // author's organizations) to edit it, or take the invitation back (the
  // member may also remove their own). Followed by a detail refetch on the renderer's side.
  addCollaborator: (input: { sessionId: string; userId: string }): Promise<PlanCollaboratorWriteResult> =>
    ipcRenderer.invoke('plans:addCollaborator', input),
  removeCollaborator: (input: { sessionId: string; userId: string }): Promise<PlanCollaboratorWriteResult> =>
    ipcRenderer.invoke('plans:removeCollaborator', input),
  // THE OPEN PLAN, LIVE (#306). `open` when the page shows a plan and `close` when it
  // leaves it; one plan at a time, and opening another replaces it. The main process joins
  // the plan's channels and relays what they say:
  //  - `onPresence`: who else has this plan open, the reader excluded — `{ userId, email,
  //    joinedAt }` each, no photo (the page resolves faces from what it already holds);
  //  - `onChanged`: the spec or the comments moved, read them again. Never the rows;
  //  - `onStatus`: the channels' health, `null` when no plan is open.
  // Every event names its plan, so a late one about the plan just left can be ignored.
  live: {
    open: (sessionId: string): Promise<boolean> => ipcRenderer.invoke('plans:live:open', sessionId),
    close: (sessionId: string): Promise<void> => ipcRenderer.invoke('plans:live:close', sessionId),
    getStatus: (): Promise<RealtimeStatus | null> => ipcRenderer.invoke('plans:live:status'),
    onPresence: (callback: (presence: PlanPresence) => void) => {
      const listener = (_event: IpcRendererEvent, presence: PlanPresence) => callback(presence)
      ipcRenderer.on('plans:live:presence', listener)
      return () => ipcRenderer.removeListener('plans:live:presence', listener)
    },
    onChanged: (callback: (change: PlanLiveChange) => void) => {
      const listener = (_event: IpcRendererEvent, change: PlanLiveChange) => callback(change)
      ipcRenderer.on('plans:live:changed', listener)
      return () => ipcRenderer.removeListener('plans:live:changed', listener)
    },
    onStatus: (callback: (status: RealtimeStatus | null) => void) => {
      const listener = (_event: IpcRendererEvent, status: RealtimeStatus | null) => callback(status)
      ipcRenderer.on('plans:live:status', listener)
      return () => ipcRenderer.removeListener('plans:live:status', listener)
    },
  },
}

// Org API (organization membership + invitations + multi-org management)
const orgApi = {
  current: (): Promise<Org | null> => ipcRenderer.invoke('org:current'),
  // orgId omitted → the active org.
  members: (orgId?: string): Promise<Member[]> => ipcRenderer.invoke('org:members', { orgId }),
  // One org's roster AND whether the read happened: `ok: false` is a failed read, never
  // "nobody here". The plan access panel's invite menu reads it.
  membersRead: (orgId: string): Promise<{ members: Member[]; ok: boolean }> =>
    ipcRenderer.invoke('org:membersRead', { orgId }),
  // The members' photos, keyed by user id, as `data:image/webp;base64,…` strings —
  // the bucket is private and its only web-facing form is a signed URL that expires, so
  // bytes travel rather than URLs. `OrgPage` is the one surface that draws them.
  // A member with no photo has no key; the renderer draws the generic icon.
  memberAvatars: (orgId?: string): Promise<Record<string, string>> =>
    ipcRenderer.invoke('org:memberAvatars', { orgId }),
  list: (): Promise<Org[]> => ipcRenderer.invoke('org:list'),
  // Team dashboard: org-wide agents roster + live realtime propagation.
  listAgents: (): Promise<OrgAgent[]> => ipcRenderer.invoke('org:listAgents'),
  // Team dashboard: org-wide usage stats (read is open to any member).
  getUsageStats: (): Promise<UsageStats> => ipcRenderer.invoke('org:getUsageStats'),
  // Team dashboard: run count per skill for ONE org. orgId is required — the page
  // has a tab per org, and the active-org default every other call uses would
  // answer about a different one than the tab on screen.
  getSkillCounts: (orgId: string): Promise<SkillCounts> =>
    ipcRenderer.invoke('org:getSkillCounts', { orgId }),
  // Team dashboard, Personal tab: the caller's OWN runs outside any org. Takes no
  // org id because there is none to take — see the RPC for why that is a separate
  // question rather than a null argument.
  getPersonalSkillCounts: (): Promise<SkillCounts> =>
    ipcRenderer.invoke('org:getPersonalSkillCounts'),
  // Team dashboard: org-wide activity events driving the flow metrics. sinceMs is
  // clamped to 90 days in the main process; the renderer narrows further itself.
  getActivity: (sinceMs?: number): Promise<OrgActivity> => ipcRenderer.invoke('org:getActivity', { sinceMs }),
  // Team dashboard: pick up a colleague's task. Resolves their repo(s) to a LOCAL
  // configured path; rejects when nothing maps locally. Renderer then launches.
  pickUpTask: (ticketId: string, repositories: string[]): Promise<{ cwd: string; initialPrompt: string }> =>
    ipcRenderer.invoke('org:pickUpTask', { ticketId, repositories }),
  getRealtimeStatus: (): Promise<RealtimeStatus> => ipcRenderer.invoke('org:realtimeStatus'),
  onAgentsChanged: (callback: (change: OrgAgentChange) => void) => {
    const listener = (_event: IpcRendererEvent, change: OrgAgentChange) => callback(change)
    ipcRenderer.on('org:agentsChanged', listener)
    return () => ipcRenderer.removeListener('org:agentsChanged', listener)
  },
  onRealtimeStatus: (callback: (status: RealtimeStatus) => void) => {
    const listener = (_event: IpcRendererEvent, status: RealtimeStatus) => callback(status)
    ipcRenderer.on('org:realtimeStatusChanged', listener)
    return () => ipcRenderer.removeListener('org:realtimeStatusChanged', listener)
  },
  invitations: (orgId?: string): Promise<Invitation[]> => ipcRenderer.invoke('org:invitations', { orgId }),
  invite: (email: string, role?: MembershipRole, orgId?: string): Promise<Invitation> =>
    ipcRenderer.invoke('org:invite', { email, role, orgId }),
  /** Create an organization (caller becomes admin). Returns the new org id. */
  create: (name: string): Promise<string> => ipcRenderer.invoke('org:create', { name }),
  deleteInvitation: (id: string): Promise<void> =>
    ipcRenderer.invoke('org:deleteInvitation', { id }),
  accept: (token: string): Promise<{ orgId: string; config: Config }> =>
    ipcRenderer.invoke('org:accept', { token }),
  applySharedConfig: (): Promise<Config> => ipcRenderer.invoke('org:applyShared'),
  setSharedConfig: (shared: OrgSharedConfig, orgId?: string): Promise<void> =>
    ipcRenderer.invoke('org:setShared', { shared, orgId }),
  removeMember: (orgId: string, userId: string): Promise<void> =>
    ipcRenderer.invoke('org:removeMember', { orgId, userId }),
  leave: (orgId: string): Promise<void> => ipcRenderer.invoke('org:leave', { orgId }),
  updateRole: (orgId: string, userId: string, role: MembershipRole): Promise<void> =>
    ipcRenderer.invoke('org:updateRole', { orgId, userId, role }),
  archive: (orgId: string): Promise<void> => ipcRenderer.invoke('org:archive', { orgId }),
}

// Expose APIs to renderer
/**
 * Appearance. `initial` is read synchronously from the main process rather than
 * fetched, so the renderer can paint the right theme on its first frame instead of
 * flashing the default and correcting. Asked on every load, not frozen into the
 * window's launch arguments: a reload must paint the theme in force NOW, or it
 * diverges from the main process (see `currentAppearance` in main/appearance.ts).
 */
function currentAppearance(): { theme?: string; zoom?: number; language?: string } {
  try {
    return ipcRenderer.sendSync('appearance:current') ?? {}
  } catch {
    return {}
  }
}

const themeApi = {
  initial: (): string | null => currentAppearance().theme ?? null,

  onChanged: (callback: (theme: ThemeId) => void) => {
    const listener = (_event: IpcRendererEvent, theme: ThemeId) => callback(theme)
    ipcRenderer.on('theme:changed', listener)
    return () => ipcRenderer.removeListener('theme:changed', listener)
  },
}

/**
 * Interface language. Read like the theme, and for the same reason: a cold start
 * in French must not flash English while the config hydrates. Changes are asked
 * for through `config.updateLanguage` (the choice is a stored preference), so
 * there is no `set` here.
 */
const languageApi = {
  initial: (): string | null => currentAppearance().language ?? null,

  onChanged: (callback: (language: LanguageId) => void) => {
    const listener = (_event: IpcRendererEvent, language: LanguageId) => callback(language)
    ipcRenderer.on('language:changed', listener)
    return () => ipcRenderer.removeListener('language:changed', listener)
  },
}

/**
 * Interface scale. Applied by the main process on the window's webContents, so
 * the renderer only reads it and asks for changes — it never scales itself.
 */
const zoomApi = {
  initial: (): number | null => {
    const value = currentAppearance().zoom
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  },

  set: (zoom: number): Promise<number> => ipcRenderer.invoke('appearance:setZoom', { zoom }),

  onChanged: (callback: (zoom: number) => void) => {
    const listener = (_event: IpcRendererEvent, zoom: number) => callback(zoom)
    ipcRenderer.on('zoom:changed', listener)
    return () => ipcRenderer.removeListener('zoom:changed', listener)
  },
}

// Remote access (#352): the iPhone companion's end-to-end encrypted relay. Everything that
// touches a key, a token or the channel stays in the main process (main/remote/); the
// settings page only flips remote mode, drives a pairing and revokes devices. `onState`
// follows the relay's health and the device list, `onPairing` the pairing on screen (`null`
// once it is closed). Remote mode is Mac-local and off by default.
// What the relay sends back is checked before the page sees it (`remote-guards.ts`): a state
// that does not pass rejects the call, and a pushed event that does not pass is dropped.
async function remoteState(call: Promise<unknown>): Promise<RemoteState> {
  const state = parseRemoteState(await call)
  if (!state) throw new Error('remote: invalid state from the main process')
  return state
}

const remoteApi = {
  getState: (): Promise<RemoteState> => remoteState(ipcRenderer.invoke('remote:getState')),
  setEnabled: (enabled: boolean): Promise<RemoteState> => remoteState(ipcRenderer.invoke('remote:setEnabled', enabled)),
  // Null when remote mode is off, the relay is not live, or this Mac's identity cannot be
  // stored (no keychain).
  startPairing: async (): Promise<RemotePairing | null> => parseRemotePairing(await ipcRenderer.invoke('remote:startPairing')),
  /** With an `attemptId`, cancels that attempt only (a no-op once it is replaced). */
  cancelPairing: (attemptId?: string): Promise<void> => ipcRenderer.invoke('remote:cancelPairing', attemptId),
  approvePairing: (): Promise<void> => ipcRenderer.invoke('remote:approvePairing'),
  declinePairing: (): Promise<void> => ipcRenderer.invoke('remote:declinePairing'),
  revokeDevice: (phoneId: string): Promise<RemoteState> => remoteState(ipcRenderer.invoke('remote:revokeDevice', phoneId)),
  onState: (callback: (state: RemoteState) => void) => {
    const listener = (_event: IpcRendererEvent, value: unknown) => {
      const state = parseRemoteState(value)
      if (state) callback(state)
    }
    ipcRenderer.on('remote:state', listener)
    return () => ipcRenderer.removeListener('remote:state', listener)
  },
  // `null` is a real message here (the pairing closed); anything else must parse.
  onPairing: (callback: (pairing: RemotePairing | null) => void) => {
    const listener = (_event: IpcRendererEvent, value: unknown) => {
      if (value === null) return callback(null)
      const pairing = parseRemotePairing(value)
      if (pairing) callback(pairing)
    }
    ipcRenderer.on('remote:pairing', listener)
    return () => ipcRenderer.removeListener('remote:pairing', listener)
  },
}

contextBridge.exposeInMainWorld('electronAPI', {
  config: configApi,
  repo: repoApi,
  terminal: terminalApi,
  history: historyApi,
  window: windowApi,
  dialog: dialogApi,
  shell: shellApi,
  updater: updaterApi,
  skills: skillsApi,
  scripts: scriptsApi,
  tray: trayApi,
  menu: menuApi,
  quickLaunch: quickLaunchApi,
  prWatcher: prWatcherApi,
  profile: profileApi,
  usage: usageApi,
  setup: setupApi,
  auth: authApi,
  jira: jiraApi,
  org: orgApi,
  plans: plansApi,
  tasks: tasksApi,
  connectivity: connectivityApi,
  remote: remoteApi,
  theme: themeApi,
  zoom: zoomApi,
  language: languageApi,
})

// Type definitions for the renderer
declare global {
  interface Window {
    electronAPI: {
      config: typeof configApi
      repo: typeof repoApi
      terminal: typeof terminalApi
      history: typeof historyApi
      window: typeof windowApi
      dialog: typeof dialogApi
      shell: typeof shellApi
      updater: typeof updaterApi
      skills: typeof skillsApi
      scripts: typeof scriptsApi
      tray: typeof trayApi
      menu: typeof menuApi
      quickLaunch: typeof quickLaunchApi
      prWatcher: typeof prWatcherApi
      profile: typeof profileApi
      usage: typeof usageApi
      setup: typeof setupApi
      auth: typeof authApi
      jira: typeof jiraApi
      org: typeof orgApi
      plans: typeof plansApi
      tasks: typeof tasksApi
      connectivity: typeof connectivityApi
      remote: typeof remoteApi
      theme: typeof themeApi
      zoom: typeof zoomApi
      language: typeof languageApi
    }
  }

}
