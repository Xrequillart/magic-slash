import type { Agent, AgentDisplayMode, TerminalMetadata } from '../../types'
import { filterValidRepositories, readConfig } from './config'
import { expandPath } from './validation'
import { resolveRepoIds } from '../../repoMatch'
import { getStore, reportWriteError } from '../store/Store'
import { pendingArchiveIds } from '../store/pending-archives'

/**
 * The configured repositories these paths belong to, as `repositories` table
 * ids. Resolved here, once, because every write of an agent's paths funnels
 * through this module — and the backend derives the agent's organization from
 * these ids, so a path left unresolved is an agent its team cannot see.
 */
function repoIdsFor(repositories: string[]): string[] {
  return resolveRepoIds(repositories, readConfig().repositories ?? {}, expandPath)
}

export function createDefaultMetadata(): TerminalMetadata {
  return {
    title: '',
    branchName: '',
    ticketId: '',
    description: '',
    status: '',
    fullStackTaskId: '',
    relatedWorktrees: [],
    repositoryMetadata: {}
  }
}

/**
 * Merges new metadata into existing metadata, deep-merging repositoryMetadata.
 */
export function mergeMetadata(existing: TerminalMetadata | undefined, incoming: Partial<TerminalMetadata>): TerminalMetadata {
  const existingRepoMetadata = existing?.repositoryMetadata || {}
  const newRepoMetadata = incoming.repositoryMetadata || {}
  const mergedRepoMetadata = { ...existingRepoMetadata, ...newRepoMetadata }

  const merged: TerminalMetadata = {
    ...existing,
    ...incoming,
    repositoryMetadata: Object.keys(mergedRepoMetadata).length > 0 ? mergedRepoMetadata : undefined
  }

  // Clean undefined values
  for (const key of Object.keys(merged) as Array<keyof TerminalMetadata>) {
    if (merged[key] === undefined) {
      delete merged[key]
    }
  }

  return merged
}

/**
 * What a partial write still has to say to the renderer once the merged metadata was sent to it
 * (`onMetadataChange`): everything but `repositoryMetadata`. The renderer merges one level deep,
 * so a partial map there replaces the whole one, and one PR's write erases the others.
 */
export function rendererMetadataPatch({ repositoryMetadata: _partial, ...rest }: Partial<TerminalMetadata>): Partial<TerminalMetadata> {
  return rest
}

/**
 * Deduplicate + normalize a raw agent list (fill default metadata, repositories
 * and splitPane, drop entries without a valid id). Applied when hydrating from
 * the store.
 */
function normalizeAgents(raw: unknown): Agent[] {
  if (!Array.isArray(raw)) return []
  const agentsMap = new Map<string, Agent>()
  for (const agent of raw as Agent[]) {
    if (!agent.id || typeof agent.id !== 'string') continue
    if (!agent.repositories) agent.repositories = []
    agent.metadata = { ...createDefaultMetadata(), ...agent.metadata }
    if (!agent.splitPane) agent.splitPane = 'left'
    agentsMap.set(agent.id, agent)
  }
  return Array.from(agentsMap.values())
}

// ---------------------------------------------------------------------------
// In-memory agents cache. Agents live in the Supabase `agents` table (see
// store/CloudStore.ts) — there is no local agents.json. readAgents() serves the
// cache synchronously; writeAgents() updates it and writes through to the store.
// Closing an agent goes through archiveAgent(), never through an absence in
// writeAgents(): the store's upsert is deliberately non-destructive.
// ---------------------------------------------------------------------------

let agentsCache: Agent[] = []

/**
 * Load agents from the store into the cache. Call after auth is established.
 *
 * Agents whose archive is still pending are dropped on the way in. The store's read
 * filters on `archived_at is null`, so an agent the user closed while the stamp
 * could not be written comes back in this list — and it comes back all the way:
 * restoreAgents() spawns it a PTY, and the next writeAgents() re-upserts it. One
 * filter here covers every one of those, because they all read this cache.
 *
 * Read AFTER the load, so a close made while the roster was in flight is honoured
 * too. The ids leave the spool as soon as their write is settled (see
 * pending-archives), which is why this cannot hide an agent indefinitely.
 */
export async function hydrateAgents(): Promise<Agent[]> {
  try {
    const loaded = normalizeAgents(await getStore().loadAgents())
    const pending = new Set(pendingArchiveIds())
    agentsCache = loaded.filter((agent) => !pending.has(agent.id))
  } catch (error) {
    console.error('Error hydrating agents:', error)
    agentsCache = []
  }
  return agentsCache
}

/** Drop the cached agents (on sign-out). */
export function resetAgentsCache(): void {
  agentsCache = []
}

/**
 * Returns the in-memory agents cache (deduplicated + normalized on hydration).
 */
export function readAgents(): Agent[] {
  return agentsCache
}

/**
 * Replace the agents cache and write through to the store.
 */
export function writeAgents(agents: Agent[]): void {
  agentsCache = agents
  void getStore()
    .saveAgents(agents)
    .catch((error) => {
      console.error('Error persisting agents:', error)
      reportWriteError('agents', error)
    })
}

export function saveAgent(id: string, name: string, repositories: string[], metadata?: TerminalMetadata, tsCreate?: number): void {
  const agents = readAgents()
  const validRepositories = filterValidRepositories(repositories)
  const existingAgent = agents.find(a => a.id === id)
  const filtered = agents.filter(a => a.id !== id)

  const agent: Agent = {
    id,
    name,
    repositories: validRepositories,
    repositoryIds: repoIdsFor(validRepositories),
    tsCreate: tsCreate ?? existingAgent?.tsCreate ?? Date.now(),
    metadata: {
      ...createDefaultMetadata(),
      ...metadata
    },
    ...(existingAgent?.splitPane ? { splitPane: existingAgent.splitPane } : {}),
    // Carried over for the same reason as the pane above: this is the agent's own
    // layout state, and saveAgent is called on every rename and repository change.
    ...(existingAgent?.infoSidebarOpen !== undefined
      ? { infoSidebarOpen: existingAgent.infoSidebarOpen }
      : {}),
    ...(existingAgent?.displayMode ? { displayMode: existingAgent.displayMode } : {}),
  }
  filtered.push(agent)

  writeAgents(filtered)
}

export function updateAgentMetadata(id: string, metadata: Partial<TerminalMetadata>): void {
  const agents = readAgents()

  const agent = agents.find(a => a.id === id)
  if (agent) {
    agent.metadata = mergeMetadata(agent.metadata, metadata)
    writeAgents(agents)
  }
}

export function updateAgentRepositories(id: string, repositories: string[]): void {
  const agents = readAgents()

  const agent = agents.find(a => a.id === id)
  if (agent) {
    agent.repositories = filterValidRepositories(repositories)
    agent.repositoryIds = repoIdsFor(agent.repositories)
    writeAgents(agents)
  }
}

/**
 * Close an agent: drop it from the cache and archive its row (soft delete).
 *
 * Not a writeAgents() call — that would upsert every remaining agent for
 * nothing, and the store no longer infers a removal from an absence. The row
 * survives on purpose: its activity, usage and skill-invocation events keep
 * pointing at it, so the History page can still name it.
 */
export function archiveAgent(id: string): void {
  const agents = readAgents()
  if (!agents.some(a => a.id === id)) return

  agentsCache = agents.filter(a => a.id !== id)
  void getStore()
    .archiveAgent(id)
    .catch((error) => {
      console.error('Error archiving agent:', error)
      reportWriteError('agents', error)
    })
}

export function updateAgentSplitPane(id: string, pane: 'left' | 'right'): void {
  const agents = readAgents()
  const agent = agents.find(a => a.id === id)
  if (agent) {
    agent.splitPane = pane
    writeAgents(agents)
  }
}

/**
 * Remember whether the info panel is open for this agent.
 *
 * Always writes a boolean, never clears back to undefined: once the user has opened
 * or closed the panel on an agent, that is a decision, and it has to keep winning
 * over the app-wide default the renderer falls back to.
 */
export function updateAgentInfoSidebar(id: string, open: boolean): void {
  const agents = readAgents()
  const agent = agents.find(a => a.id === id)
  if (agent) {
    agent.infoSidebarOpen = open
    writeAgents(agents)
  }
}

/** Terminal or chat for this agent. Same reasoning as `updateAgentInfoSidebar`. */
export function updateAgentDisplayMode(id: string, mode: AgentDisplayMode): void {
  const agents = readAgents()
  const agent = agents.find(a => a.id === id)
  if (agent) {
    agent.displayMode = mode
    writeAgents(agents)
  }
}
