import * as fs from 'fs'
import * as path from 'path'
import type {
  PrReviewRequirement,
  PrReviewSheet,
  PrReviewTicket,
  PrReviewVerdict,
  TerminalMetadata,
} from '../../types'
import { STABLE_CONFIG_DIR } from '../config/paths'
import { parsePRUrl } from '../github'

/**
 * The sheet /magic:review keeps of each PR it reads: the ticket, what was asked, and later how
 * the code answers (#348).
 *
 * The skill writes `~/.config/magic-slash/reviews/{owner}__{repo}__{number}.json` and pings
 * `GET /review/sheet`; the app reads the file here. Same discipline as `to-verify-file.ts`, plus
 * one rule: the path is DERIVED from the PR's URL and never received, so a ping cannot name a file.
 *
 * `STABLE_CONFIG_DIR` and not `CONFIG_DIR`: the skill knows one folder, whatever build is running.
 */

export const REVIEWS_DIR = 'reviews'
export const REVIEW_SHEET_VERSION = 1
export const MAX_REVIEW_BYTES = 64 * 1024
export const MAX_REVIEW_REQUIREMENTS = 30
/** A requirement, its detail, or the ticket's title. */
export const MAX_REVIEW_TEXT = 300
export const MAX_REVIEW_DESCRIPTION = 600
/** The ticket's status, and its id. */
export const MAX_REVIEW_STATUS = 60
const MAX_REVIEW_URL = 2000

const VERDICTS: readonly PrReviewVerdict[] = ['implemented', 'partly', 'missing', 'unknown']

/** A trimmed, truncated string, or undefined when there is nothing to keep. */
function text(value: unknown, max: number): string | undefined {
  return typeof value === 'string' ? value.trim().slice(0, max).trim() || undefined : undefined
}

/** An http(s) address, or undefined: it ends in `shell.openExternal`, which opens any scheme. */
function webUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > MAX_REVIEW_URL) return undefined
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined
  } catch {
    return undefined
  }
}

/** The ticket, or undefined without an id and a title: there is then nothing to name it by. */
function readTicket(raw: unknown): PrReviewTicket | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const fields = raw as Record<string, unknown>
  const id = text(fields.id, MAX_REVIEW_STATUS)
  const title = text(fields.title, MAX_REVIEW_TEXT)
  if (!id || !title) return undefined
  const description = text(fields.description, MAX_REVIEW_DESCRIPTION)
  const status = text(fields.status, MAX_REVIEW_STATUS)
  const url = webUrl(fields.url)
  return { id, title, ...(description ? { description } : {}), ...(status ? { status } : {}), ...(url ? { url } : {}) }
}

/** A row, or null without a text. A detail only means something beside its verdict. */
function readRequirement(raw: unknown): PrReviewRequirement | null {
  if (!raw || typeof raw !== 'object') return null
  const fields = raw as Record<string, unknown>
  const label = text(fields.text, MAX_REVIEW_TEXT)
  if (!label) return null
  const verdict = VERDICTS.find((known) => known === fields.verdict)
  const detail = verdict && text(fields.detail, MAX_REVIEW_TEXT)
  return { text: label, ...(verdict ? { verdict } : {}), ...(detail ? { detail } : {}) }
}

export type ReviewFileContent = Omit<PrReviewSheet, 'receivedAt'>

/** The file's name for this PR, or null when the URL is not a GitHub pull request's. */
export function reviewFileName(prUrl: string): string | null {
  const pr = parsePRUrl(prUrl)
  if (!pr || !/^[\w.-]+$/.test(pr.owner) || !/^[\w.-]+$/.test(pr.repo)) return null
  return `${pr.owner}__${pr.repo}__${pr.number}.json`
}

/**
 * The sheet of this PR, or null when there is no usable one: missing, unreadable, oversize, not
 * JSON, another version, no `source` or no `requirements` list, or a path that resolves anywhere
 * but that file. An empty `requirements` is a real answer (nothing checkable was asked). Keys this
 * version does not know are ignored. Never throws.
 */
export function readReviewFile(prUrl: string, configDir: string = STABLE_CONFIG_DIR): ReviewFileContent | null {
  try {
    const name = reviewFileName(prUrl)
    if (!name) return null
    const real = fs.realpathSync(path.join(configDir, REVIEWS_DIR, name))
    if (real !== path.join(fs.realpathSync(configDir), REVIEWS_DIR, name)) return null
    const stat = fs.statSync(real)
    if (!stat.isFile() || stat.size > MAX_REVIEW_BYTES) return null
    const parsed = JSON.parse(fs.readFileSync(real, 'utf-8')) as Record<string, unknown> | null
    if (!parsed || typeof parsed !== 'object' || parsed.version !== REVIEW_SHEET_VERSION) return null
    const { source, requirements } = parsed
    if ((source !== 'ticket' && source !== 'pr') || !Array.isArray(requirements)) return null
    const ticket = readTicket(parsed.ticket)
    return {
      source,
      ...(ticket ? { ticket } : {}),
      requirements: requirements
        .map(readRequirement)
        .filter((row): row is PrReviewRequirement => row !== null)
        .slice(0, MAX_REVIEW_REQUIREMENTS),
    }
  } catch {
    return null
  }
}

/**
 * What a `/review/sheet` ping changes on the agent, or null for nothing: the agent does not hold
 * this PR under `prRepo`, or its file is not usable.
 *
 * The WHOLE entry is written back with the sheet in it: `mergeMetadata` replaces a repository's
 * entry rather than merging into it.
 */
export function reviewSheetUpdate(
  metadata: TerminalMetadata | undefined,
  prRepo: string,
  prUrl: string,
  now: number,
  configDir?: string,
): Pick<TerminalMetadata, 'repositoryMetadata'> | null {
  const stored = metadata?.repositoryMetadata?.[prRepo]
  if (stored?.prUrl !== prUrl) return null
  const sheet = readReviewFile(prUrl, configDir)
  if (!sheet) return null
  return { repositoryMetadata: { [prRepo]: { ...stored, review: { ...sheet, receivedAt: now } } } }
}
