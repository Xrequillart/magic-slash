import { AGENT_TYPES, DEFAULT_AGENT_TYPES, type DefaultAgentType, type Config, type RepositoryConfig, type SpotlightConfig, type SpotlightShortcut, type LaunchMode, type AgentType } from '../../types'

export const VALID_SPOTLIGHT_SHORTCUTS: readonly SpotlightShortcut[] = [
  'Control+Space',
  'Control+Shift+Space',
  'Alt+Space',
  'Alt+Shift+Space',
  'Control+M',
  'Control+Shift+M',
  'Alt+M',
  'Alt+Shift+M',
] as const

export function isValidSpotlightShortcut(value: unknown): value is SpotlightShortcut {
  return typeof value === 'string' && (VALID_SPOTLIGHT_SHORTCUTS as readonly string[]).includes(value)
}

export function isValidSpotlightConfig(obj: unknown): obj is SpotlightConfig {
  if (typeof obj !== 'object' || obj === null) return false
  const record = obj as Record<string, unknown>
  return typeof record.enabled === 'boolean' && isValidSpotlightShortcut(record.shortcut)
}

export const DEFAULT_SPOTLIGHT: SpotlightConfig = { enabled: true, shortcut: 'Control+Space' }

/**
 * The settings withDefaults() fills in on every config it installs. Its own function
 * because the user_settings baseline (main/store/user-settings-sync.ts) has to agree
 * with the config on them: a default the app filled in is not a change the user made,
 * and must not be written over a column the phone may just have set.
 */
export function applySettingsDefaults(config: Config): void {
  if (config.splitEnabled === undefined) config.splitEnabled = false
  if (config.splitActive === undefined) config.splitActive = false
  if (!config.integrations) config.integrations = { github: true, atlassian: true }
  if (!isValidSpotlightConfig(config.spotlight)) {
    config.spotlight = { ...DEFAULT_SPOTLIGHT, ...(typeof config.spotlight === 'object' && config.spotlight !== null ? config.spotlight : {}) }
    if (!isValidSpotlightConfig(config.spotlight)) {
      config.spotlight = { ...DEFAULT_SPOTLIGHT }
    }
  }
}

const VALID_LAUNCH_MODES: readonly LaunchMode[] = [
  'plan',
  'default',
  'acceptEdits',
  'auto',
  'bypassPermissions',
] as const

export function isValidLaunchMode(value: unknown): value is LaunchMode {
  return typeof value === 'string' && (VALID_LAUNCH_MODES as readonly string[]).includes(value)
}

/**
 * `coder` is the default everywhere a type is missing: every agent was one before
 * planning existed, so an absent type on an old row must not turn into a planner.
 */
export const DEFAULT_AGENT_TYPE: DefaultAgentType = 'coder'

export function isValidAgentType(value: unknown): value is AgentType {
  return typeof value === 'string' && (AGENT_TYPES as readonly string[]).includes(value)
}

/**
 * The type a `/metadata?type=` write leaves the agent with, or `null` to leave it as it is.
 * A GLOBAL SESSION STAYS GLOBAL through the skills that run inside it: /magic:commit and
 * /magic:pr re-announce `coder` on every run, and a commit made in a global session is no
 * reason to give it a step and a ticket. Only a write that names a ticket (/magic:start,
 * /magic:continue) turns it back into a coder: the session has taken up that ticket.
 */
export function announcedAgentType(current: string | undefined, announced: AgentType, namesATicket: boolean): AgentType | null {
  if (current === 'global' && announced === 'coder' && !namesATicket) return null
  return announced
}

/** What the settings may store as the default: every type but `reviewer` (see DEFAULT_AGENT_TYPES). */
export function isValidDefaultAgentType(value: unknown): value is DefaultAgentType {
  return typeof value === 'string' && (DEFAULT_AGENT_TYPES as readonly string[]).includes(value)
}

export const DEFAULT_REPOSITORY_FIELDS: Omit<RepositoryConfig, 'path' | 'keywords'> = {
  color: '#3B82F6',
  languages: {
    commit: 'en',
    pullRequest: 'en',
    jiraComment: 'en',
    discussion: 'en'
  },
  commit: {
    style: 'single-line',
    format: 'angular',
    coAuthor: true,
    includeTicketId: true,
    // Permitted by default: an update must not silently take away the ability to
    // commit on develop. The guard still speaks up — it asks first (see types.ts).
    allowOnProtectedBranch: true,
    // Off by default: pushing is outward-facing, the user turns it on.
    pushAfterCommit: false
  },
  resolve: {
    commitMode: 'new',
    format: 'angular',
    style: 'single-line',
    useCommitConfig: true,
    replyToComments: true,
    replyLanguage: 'en',
    replyVerbosity: 'minimal'
  },
  review: {
    confidenceScore: true,
    mode: 'ask'
  },
  start: {
    exploration: 'auto',
    plan: true,
    planReview: true,
    planApproval: true,
    execution: 'auto',
    simplify: true,
    criticIterations: 3,
    criticMinScore: 8
  },
  pullRequest: {
    autoLinkTickets: true,
    watchCI: true,
    testAccounts: 'off',
    testAccountsSource: ''
  },
  issues: {
    commentOnPR: true
  },
  // The repo's Jira coordinates, in one place — see types.ts and
  // supabase/migrations/20260820090000_repositories_jira.sql.
  //
  // `issues.jiraUrl` and `plan.jiraProject`, the keys these two replaced, are
  // deliberately NOT defaulted any more. They are read-only fallbacks now, and a
  // default is precisely what would materialise them onto every repo at first
  // launch — persistRepoIdentity writes each block wholesale, so defaulting a key
  // IS writing it, and the app has promised to stop touching those two.
  //
  // '' here is safe where 'en' would not have been: both resolvers chain with `||`,
  // so an empty default falls through to the legacy key instead of shadowing it.
  // A truthy default would win the chain and silently discard the old value —
  // that is the trap `languages.ticket` avoids by staying absent entirely.
  //
  // `githubIssuesUrl` goes for a third reason: it is an override meaning "the
  // issues are NOT in this repo", and defaulting it to '' made it look like a
  // field waiting to be filled. resolveGitHubIssuesUrl() derives it from
  // `remoteUrl` when it is absent, which is the answer for everyone who never
  // needed the override.
  jira: {
    siteUrl: '',
    projectKey: ''
  },
  // NOTE: `languages.ticket` and `languages.spec` are deliberately NOT defaulted
  // here. They head one fallback chain (`spec` -> `ticket` -> `jiraComment` ->
  // 'en'), and deepMergeDefaults would materialise 'en' on every existing repo —
  // pinning them to English and making the chain unreachable. Resolve them at read
  // time instead, with resolveSpecLanguage() / resolveTicketLanguage() from
  // `desktop/src/languages.ts`.
  plan: {
    tracker: 'ask',
    issueTypes: {
      epic: 'Epic',
      story: 'Story'
    },
    useRepoTemplates: true,
    splitting: 'balanced',
    acceptanceCriteria: 'checklist',
    // deepMergeDefaults copies one level, so this array — and `issueTypes` above —
    // is the exact instance handed to every repo missing the key. Writers must
    // REPLACE, never mutate in place; same contract as worktreeFiles below.
    defaultLabels: [],
    assignToMe: false,
    duplicateCheck: true
  },
  branches: {
    development: ''
  },
  worktreeFiles: []
}
