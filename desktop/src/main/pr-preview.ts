import type { PRPreview } from '../types'

/**
 * Picks the preview deployment the PR card links to, out of the head commit's
 * deployments.
 *
 * Its own module, importing nothing but a type, so the rules can be tested without
 * a token, a `fetch` or the `child_process` that `./github` reaches.
 *
 * The rules are `/magic:pr`'s (skills/magic-pr/references/preview-url.md), trimmed to
 * what one polled GraphQL read can see:
 *  - the URL is only ever a deployment's own `environmentUrl`. A commit status's
 *    `targetUrl` is never a candidate — it is the provider's build log (Phase 2), and
 *    the query does not hand one to this function at all;
 *  - production deployments are not previews (Phase 1 filters
 *    `production_environment == false`; GraphQL exposes no such flag on a
 *    deployment, so the environment's NAME stands in for it);
 *  - every URL goes through the console / build-log / dashboard denylist (Phase 4),
 *    because a misbehaving provider can put its own dashboard in `environmentUrl`.
 *
 * The state is what the card says while there is no link yet: a build still running
 * reads "deploying", a build that broke reads "failed". A ready preview wins over
 * both — on a monorepo each app is its own deployment, and one app's preview being
 * up is a link worth giving even while another app still builds.
 */

/** The shape of one `deployments` node, as `PR_STATUS_QUERY` asks for it. */
export interface DeploymentNode {
  environment?: string | null
  /** The deployment's own rolled-up state, used when it has no status yet. */
  state?: string | null
  latestStatus?: { state?: string | null; environmentUrl?: string | null } | null
}

/** Phase 4's denylist, verbatim: a match is never the preview, whatever produced it. */
const CONSOLE_URL =
  /vercel\.com\/[^/]+\/[^/]+(\/.*)?$|vercel\.link|console\.aws\.amazon\.com|app\.netlify\.com|dash\.cloudflare\.com|github\.com\/[^/]+\/[^/]+\/actions\/runs\//i

/** `Production`, `production`, `Production – web`: Vercel and Netlify both name it so. */
const PRODUCTION_ENVIRONMENT = /^prod(uction)?\b/i

const DEPLOYING_STATES = new Set(['WAITING', 'QUEUED', 'IN_PROGRESS', 'PENDING'])
const FAILED_STATES = new Set(['FAILURE', 'ERROR'])

/** Whether `url` is an https link that is not a provider's console. */
export function isUsablePreviewUrl(url: string | null | undefined): url is string {
  if (!url || !/^https:\/\//i.test(url)) return false
  return !CONSOLE_URL.test(url)
}

/**
 * `nodes` in the order GraphQL returns them for `deployments(last:5)`, i.e. oldest
 * first; they are walked newest first so that, between two ready previews, the most
 * recent one — the least likely to have been torn down — is the one linked.
 * `INACTIVE` is a deployment superseded by a newer one: it is skipped outright.
 */
export function pickPreview(nodes: readonly (DeploymentNode | null | undefined)[] | null | undefined): PRPreview | undefined {
  let deploying = false
  let failed = false
  for (const node of [...(nodes ?? [])].reverse()) {
    if (!node) continue
    if (PRODUCTION_ENVIRONMENT.test((node.environment || '').trim())) continue
    // A deployment with no status yet has only its own state to go on.
    const state = (node.latestStatus?.state || node.state || '').toUpperCase()
    if (state === 'SUCCESS') {
      const url = node.latestStatus?.environmentUrl
      if (isUsablePreviewUrl(url)) return { state: 'ready', url }
      // A success with no usable URL published nothing to link to: not a preview.
      continue
    }
    if (DEPLOYING_STATES.has(state)) deploying = true
    else if (FAILED_STATES.has(state)) failed = true
  }
  if (deploying) return { state: 'deploying' }
  if (failed) return { state: 'failed' }
  return undefined
}
