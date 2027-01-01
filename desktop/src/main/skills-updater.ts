import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'
import { githubHeaders } from './github'
import { SKILLS } from '../workflow/skills'
import type { SkillsUpdateErrorCode } from '../types'

const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/xrequillart/magic-slash/main/skills'
const GITHUB_TREE_URL = 'https://api.github.com/repos/xrequillart/magic-slash/git/trees/main?recursive=1'

const BINARY_EXTENSIONS = /\.(png|jpg|jpeg|gif|svg|ico|webp)$/i

interface TreeEntry {
  path: string
  type: 'blob' | 'tree'
  sha: string
}

interface TreeResponse {
  tree: TreeEntry[]
}

/**
 * What the last FINISHED run left behind, for the health report (setup/health-report.ts).
 *
 * Closed codes only: an error's own message may quote a path of this machine, so the message
 * stays in the log and in the returned `errors`, and is never kept here.
 */
export interface SkillsUpdateState {
  /** The file list could not be read, so no skill was even looked at. */
  treeError: SkillsUpdateErrorCode | null
  /** The skills that did not update fully. A skill absent from it went well (or was not reached: see treeError). */
  skillErrors: Record<string, SkillsUpdateErrorCode>
}

let lastUpdate: SkillsUpdateState | null = null

/** The last finished `updateSkills()` run, or null while none has finished since launch. */
export function lastSkillsUpdate(): SkillsUpdateState | null {
  return lastUpdate
}

/** GitHub answered, and not with the content. A class so that it is told from a network failure. */
class HttpStatusError extends Error {}

/**
 * Read from the error's type, never from its text. `fetch` rejects with a TypeError that
 * carries a `cause` (no network, DNS, a dropped connection), and an aborted one with an
 * AbortError or a TimeoutError. A failing `fs` call is the one that names its `syscall`.
 */
export function updateErrorCode(error: unknown): SkillsUpdateErrorCode {
  if (error instanceof HttpStatusError) return 'http'
  if (!(error instanceof Error)) return 'unknown'
  if (error.name === 'AbortError' || error.name === 'TimeoutError') return 'network'
  // The cause is what sets it apart from the TypeError of a bug of ours.
  if (error.name === 'TypeError' && error.cause !== undefined) return 'network'
  if (typeof (error as NodeJS.ErrnoException).syscall === 'string') return 'disk'
  return 'unknown'
}

async function fetchSkillsTree(): Promise<Map<string, TreeEntry[]>> {
  const response = await fetch(GITHUB_TREE_URL, {
    headers: githubHeaders({ Accept: 'application/vnd.github.v3+json' })
  })
  if (!response.ok) {
    throw new HttpStatusError(`GitHub Trees API returned ${response.status}`)
  }
  const data: TreeResponse = await response.json()

  const skillFiles = new Map<string, TreeEntry[]>()
  for (const skill of SKILLS) {
    skillFiles.set(skill, [])
  }

  for (const entry of data.tree) {
    if (entry.type !== 'blob') continue
    for (const skill of SKILLS) {
      const prefix = `skills/${skill}/`
      if (entry.path.startsWith(prefix)) {
        skillFiles.get(skill)!.push(entry)
        break
      }
    }
  }

  return skillFiles
}

function listLocalFiles(dir: string, base = ''): string[] {
  const files: string[] = []
  if (!fs.existsSync(dir)) return files
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relative = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      files.push(...listLocalFiles(path.join(dir, entry.name), relative))
    } else {
      files.push(relative)
    }
  }
  return files
}

function removeEmptyDirs(dir: string): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      removeEmptyDirs(path.join(dir, entry.name))
    }
  }
  if (fs.readdirSync(dir).length === 0) {
    fs.rmdirSync(dir)
  }
}

export async function updateSkills(): Promise<{ updated: string[]; errors: string[] }> {
  const skillsDir = path.join(os.homedir(), '.claude', 'skills')
  const updated: string[] = []
  const errors: string[] = []
  const skillErrors: Record<string, SkillsUpdateErrorCode> = {}

  console.log('[Skills Updater] Checking for skill updates...')

  let skillFiles: Map<string, TreeEntry[]>
  try {
    skillFiles = await fetchSkillsTree()
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[Skills Updater] Failed to fetch repo tree:', message)
    lastUpdate = { treeError: updateErrorCode(err), skillErrors: {} }
    return { updated, errors: [`tree: ${message}`] }
  }

  for (const skill of SKILLS) {
    try {
      const remoteEntries = skillFiles.get(skill) || []
      const skillDir = path.join(skillsDir, skill)
      let skillUpdated = false

      const remoteRelPaths = new Set<string>()

      for (const entry of remoteEntries) {
        const relativePath = entry.path.replace(`skills/${skill}/`, '')
        remoteRelPaths.add(relativePath)
        const localPath = path.join(skillDir, relativePath)
        const isBinary = BINARY_EXTENSIONS.test(relativePath)

        const url = `${GITHUB_RAW_BASE}/${skill}/${relativePath}`
        const response = await fetch(url)
        if (!response.ok) {
          // Skipped, as before: the local file stays and nothing is returned as an error.
          // Only the remembered state says so, since the skill may now be half updated.
          skillErrors[skill] = 'http'
          continue
        }

        if (isBinary) {
          // Binary files: compare buffer
          const remoteBuffer = Buffer.from(await response.arrayBuffer())

          let needsUpdate = true
          if (fs.existsSync(localPath)) {
            const localBuffer = fs.readFileSync(localPath)
            needsUpdate = !remoteBuffer.equals(localBuffer)
          }

          if (needsUpdate) {
            fs.mkdirSync(path.dirname(localPath), { recursive: true })
            fs.writeFileSync(localPath, remoteBuffer)
            skillUpdated = true
            console.log(`[Skills Updater] Updated: ${skill}/${relativePath}`)
          }
        } else {
          // Text files: compare content
          const remoteContent = await response.text()

          let localContent = ''
          if (fs.existsSync(localPath)) {
            localContent = fs.readFileSync(localPath, 'utf8')
          }

          if (remoteContent !== localContent) {
            fs.mkdirSync(path.dirname(localPath), { recursive: true })
            fs.writeFileSync(localPath, remoteContent)
            skillUpdated = true
            console.log(`[Skills Updater] Updated: ${skill}/${relativePath}`)
          }
        }
      }

      // Remove local files that no longer exist remotely
      const localFiles = listLocalFiles(skillDir)
      for (const localFile of localFiles) {
        if (!remoteRelPaths.has(localFile)) {
          fs.unlinkSync(path.join(skillDir, localFile))
          skillUpdated = true
          console.log(`[Skills Updater] Removed obsolete: ${skill}/${localFile}`)
        }
      }

      // Clean up empty directories
      removeEmptyDirs(skillDir)

      if (skillUpdated) {
        updated.push(skill)
      } else {
        console.log(`[Skills Updater] Skill up-to-date: ${skill}`)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      console.error(`[Skills Updater] Error updating ${skill}:`, message)
      errors.push(`${skill}: ${message}`)
      skillErrors[skill] = updateErrorCode(err)
    }
  }

  if (updated.length > 0) {
    console.log(`[Skills Updater] Updated ${updated.length} skill(s): ${updated.join(', ')}`)
  } else {
    console.log('[Skills Updater] All skills are up-to-date')
  }

  if (errors.length > 0) {
    console.warn(`[Skills Updater] ${errors.length} error(s) occurred`)
  }

  lastUpdate = { treeError: null, skillErrors }
  return { updated, errors }
}
