import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { RepositoryConfig } from '../../types'
import { SKILLS } from '../../workflow/skills'
import { expandPath } from '../config/validation'
import type { RepositoryFolder, SkillFile } from './health-report'

/**
 * What the health report (#415) needs from the disk, read here so that health-report.ts
 * stays pure. These answers still hold a file's text: they go to `buildHealthReport`, which
 * picks what may leave, and nowhere else.
 *
 * Never throws, and tells "absent" from "could not look": macOS refuses to open a folder
 * under Documents or Desktop to an app that was not granted it, and a folder we are not
 * allowed to see is not a folder that is gone.
 */

function isAbsent(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException)?.code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

/** Each skill we ship, by its SKILL.md: the file that makes a skill a skill (see status.ts). */
export function readSkillFiles(): SkillFile[] {
  const skillsDir = path.join(os.homedir(), '.claude', 'skills')
  return SKILLS.map((name) => {
    try {
      return { name, installed: true, content: fs.readFileSync(path.join(skillsDir, name, 'SKILL.md'), 'utf8') }
    } catch (error) {
      return { name, installed: isAbsent(error) ? false : null, content: null }
    }
  })
}

/** Is there a folder there. A repository or not: the report asks about the folder alone. */
function folderExists(folder: string): boolean | null {
  try {
    return fs.statSync(expandPath(folder)).isDirectory()
  } catch (error) {
    return isAbsent(error) ? false : null
  }
}

/** Each configured repository: has the person bound a path to it, and is that folder on this Mac. */
export function readRepositoryFolders(repositories: Record<string, RepositoryConfig> | undefined): RepositoryFolder[] {
  return Object.values(repositories ?? {}).map((repo) => {
    // Same reading as validateAllRepoPaths: a team repository nobody bound here yet has none.
    const hasPath = !repo.needsLocalPath && !!repo.path
    return { id: repo.id, hasPath, folderExists: hasPath ? folderExists(repo.path) : null }
  })
}
