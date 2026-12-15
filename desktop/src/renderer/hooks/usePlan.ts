import type { AgentPlan } from '../../types'
import { useAgentPush } from './usePendingQuestion'

const getPlan = (id: string) => window.electronAPI.terminal.getPlan(id)
const onPlan = (onPush: (id: string, value: AgentPlan | null) => void) =>
  window.electronAPI.terminal.onPlan(({ id, plan }) => onPush(id, plan))

/**
 * The plan /magic:start wrote for an agent (`.magic/plan.json`, #395), kept current by
 * `terminal:plan`: seeded with `terminal:getPlan`, then replaced by every push for this agent
 * (one per step the agent ticks). Null while the agent has none. An empty id reads nothing.
 */
export function usePlan(terminalId: string): AgentPlan | null {
  return useAgentPush(terminalId, getPlan, onPlan)
}
