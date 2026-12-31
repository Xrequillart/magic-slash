/**
 * The account settings the back-office reports: their shape, what the app does with the
 * ones nobody chose, and the groups they are read in. No I/O and no words: the labels are
 * the catalogue's `backoffice.setting.*` and `backoffice.group.*`.
 *
 * Every column is nullable and NULL is a third state, distinct from false: the user never
 * chose, and the app applies its own default. Nothing here turns a null into a value,
 * because "never chose" is exactly what a support question needs to see.
 */
export interface AdminUserSettings {
  theme: string | null
  syncClaudeTheme: boolean | null
  codeSyntax: string | null
  codeFontSize: number | null
  language: string | null
  usageCardEnabled: boolean | null
  usageCardMinimized: boolean | null
  agentContextEnabled: boolean | null
  agentContextMinimized: boolean | null
  usageLogsEnabled: boolean | null
  planSyncEnabled: boolean | null
  notificationsEnabled: boolean | null
  notificationAgentWaiting: boolean | null
  notificationAgentCompleted: boolean | null
  notificationPrReview: boolean | null
  notificationPrChangesRequested: boolean | null
  dailyDigestEnabled: boolean | null
  splitActive: boolean | null
  spotlightEnabled: boolean | null
  prReviewsEnabled: boolean | null
  prReviewsPollIntervalMs: number | null
  prReviewsAutoLaunchSkills: boolean | null
  launchMode: string | null
  defaultAgentType: string | null
  defaultModel: string | null
  confirmAgentArchive: boolean | null
  splitNewAgentPane: string | null
  defaultDisplayMode: string | null
  quickLaunchRepo: string | null
  quickLaunchBackground: boolean | null
  quickLaunchLaunchMode: string | null
  sidebarCompact: boolean | null
  splitEnabled: boolean | null
  spotlightShortcut: string | null
  autoStartAtLogin: boolean | null
  atlassianIntegrationEnabled: boolean | null
  agentSort: string | null
  infoSidebarOnCreate: boolean | null
  chatStickyPrompt: boolean | null
  chatSendKey: string | null
  chatToolDetail: string | null
  chatDiffs: string | null
  chatTimestamps: string | null
}

export type AdminSettingField = keyof AdminUserSettings

/**
 * What the app falls back to for an unset column, so the record can say "default (on)"
 * rather than only "never chosen". Kept in step with where each value is resolved:
 * `renderer/pages/Config`, `renderer/store` and the `DEFAULT_*` constants of `types.ts`.
 *
 * `splitEnabled` is dead (nothing writes it any more) and reported anyway: it holds what
 * the user last left it at.
 */
export const SETTING_DEFAULTS: Record<AdminSettingField, string | number | boolean> = {
  theme: 'dark',
  syncClaudeTheme: true,
  codeSyntax: 'auto',
  codeFontSize: 12,
  language: 'en',
  usageCardEnabled: true,
  usageCardMinimized: false,
  agentContextEnabled: true,
  agentContextMinimized: false,
  usageLogsEnabled: true,
  planSyncEnabled: true,
  notificationsEnabled: true,
  notificationAgentWaiting: true,
  notificationAgentCompleted: true,
  notificationPrReview: true,
  notificationPrChangesRequested: true,
  dailyDigestEnabled: false,
  splitActive: false,
  spotlightEnabled: true,
  prReviewsEnabled: true,
  prReviewsPollIntervalMs: 60_000,
  prReviewsAutoLaunchSkills: false,
  launchMode: 'default',
  defaultAgentType: 'coder',
  defaultModel: 'Claude Code default',
  confirmAgentArchive: true,
  splitNewAgentPane: 'focused',
  defaultDisplayMode: 'terminal',
  quickLaunchRepo: 'first',
  quickLaunchBackground: false,
  quickLaunchLaunchMode: 'Same as launch mode',
  sidebarCompact: false,
  splitEnabled: false,
  spotlightShortcut: 'Control+Space',
  autoStartAtLogin: false,
  atlassianIntegrationEnabled: false,
  agentSort: 'recent',
  infoSidebarOnCreate: true,
  chatStickyPrompt: false,
  chatSendKey: 'enter',
  chatToolDetail: 'all',
  chatDiffs: 'collapsed',
  chatTimestamps: 'never',
}

export interface SettingGroup {
  /** The feature, whose name is `backoffice.group.<id>`. */
  id: string
  fields: AdminSettingField[]
}

/**
 * Grouped by FEATURE, in reading order. Also the allowlist: a column absent from here is
 * one the record does not show, which `settingsCatalog.test.ts` refuses.
 */
export const SETTING_GROUPS = [
  { id: 'appearance', fields: ['theme', 'language', 'syncClaudeTheme', 'codeSyntax', 'codeFontSize'] },
  { id: 'launchMode', fields: ['launchMode'] },
  { id: 'agentList', fields: ['agentSort'] },
  {
    id: 'newAgents',
    fields: [
      'defaultAgentType',
      'defaultModel',
      'confirmAgentArchive',
      'infoSidebarOnCreate',
      'defaultDisplayMode',
      'chatStickyPrompt',
      'chatSendKey',
      'chatToolDetail',
      'chatDiffs',
      'chatTimestamps',
    ],
  },
  { id: 'usageCard', fields: ['usageCardEnabled', 'usageCardMinimized'] },
  { id: 'agentContext', fields: ['agentContextEnabled', 'agentContextMinimized'] },
  {
    id: 'notifications',
    fields: [
      'notificationsEnabled',
      'notificationAgentWaiting',
      'notificationAgentCompleted',
      'notificationPrReview',
      'notificationPrChangesRequested',
    ],
  },
  { id: 'split', fields: ['splitActive', 'splitNewAgentPane', 'splitEnabled'] },
  {
    id: 'spotlight',
    fields: [
      'spotlightEnabled',
      'spotlightShortcut',
      'quickLaunchRepo',
      'quickLaunchBackground',
      'quickLaunchLaunchMode',
    ],
  },
  { id: 'sidebar', fields: ['sidebarCompact'] },
  { id: 'background', fields: ['autoStartAtLogin'] },
  { id: 'activity', fields: ['usageLogsEnabled'] },
  { id: 'planSync', fields: ['planSyncEnabled'] },
  { id: 'digest', fields: ['dailyDigestEnabled'] },
  { id: 'prWatcher', fields: ['prReviewsEnabled', 'prReviewsPollIntervalMs', 'prReviewsAutoLaunchSkills'] },
  { id: 'integrations', fields: ['atlassianIntegrationEnabled'] },
] as const satisfies readonly SettingGroup[]

export type SettingGroupId = (typeof SETTING_GROUPS)[number]['id']
