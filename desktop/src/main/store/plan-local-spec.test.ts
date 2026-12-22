import { describe, it, expect, beforeEach, afterAll, vi } from 'vitest'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import type { Agent, PlanSession } from '../../types'

/**
 * Finding a plan's spec file on this machine, to launch `/magic:plan-change` on it.
 *
 * The cloud module is mocked (it would reach `@supabase/supabase-js`, which the root
 * `node_modules` this suite runs on does not hold); the FILE is real.
 */
const config = vi.hoisted(() => ({ repositories: {} as Record<string, unknown> }))
vi.mock('../config/config', () => ({
  readConfig: () => config,
  CONFIG_DIR: `${process.env.TMPDIR ?? '/tmp'}/magic-slash-plan-edit-test-config`,
}))
const agents = vi.hoisted(() => ({ list: [] as Agent[] }))
vi.mock('../config/agents', () => ({ readAgents: () => agents.list }))
const who = vi.hoisted(() => ({ uid: 'owner-uid' as string | undefined }))
vi.mock('../cloud/session-store', () => ({ loadSession: () => (who.uid ? { user: { id: who.uid } } : null) }))
vi.mock('./outbox', () => ({ enqueue: vi.fn() }))

const cloud = vi.hoisted(() => ({
  read: vi.fn(),
}))
vi.mock('../cloud/plans', () => ({
  readPlanSession: (...args: unknown[]) => cloud.read(...args),
}))

import { resolveLocalSpecPath } from './plan-local-spec'
import { specKeyFor } from './plan-sync'

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'magic-slash-plan-edit-')))
const SPEC = path.join(TMP, '.magic', 'spec-edit-20260922-101500.md')
const ID = '11111111-1111-4111-8111-111111111111'
const REPO_ID = '22222222-2222-4222-8222-222222222222'
/** Microseconds, as PostgREST serialises them: the value must survive untouched. */
const UPDATED_AT = '2026-09-22T10:00:00.123456+00:00'
const LOADED = '# Spec\n\n## Idea\n\nBefore.\n'

function session(overrides: Partial<PlanSession> = {}): PlanSession {
  return {
    id: ID,
    ownerId: 'owner-uid',
    slug: 'edit-20260922-101500',
    specKey: specKeyFor(SPEC),
    spec: LOADED,
    specOversize: false,
    status: 'planning',
    repoId: REPO_ID,
    specSyncedAt: '2026-09-22T09:00:00.000000+00:00',
    updatedAt: UPDATED_AT,
    editPolicy: 'org',
    viewerCanEdit: true,
    viewerCanManage: true,
    ...overrides,
  }
}

beforeEach(() => {
  fs.rmSync(path.join(TMP, '.magic'), { recursive: true, force: true })
  fs.mkdirSync(path.dirname(SPEC), { recursive: true })
  fs.writeFileSync(SPEC, LOADED)
  agents.list = [{ id: 'agent-1', metadata: { specPath: SPEC } } as unknown as Agent]
  config.repositories = { repo: { id: REPO_ID, path: TMP, keywords: [] } }
  who.uid = 'owner-uid'
  cloud.read.mockReset().mockResolvedValue({ session: session(), failed: false })
})

afterAll(() => {
  fs.rmSync(TMP, { recursive: true, force: true })
})

describe('resolveLocalSpecPath: where /magic:plan-change can be launched on this plan', () => {
  it('finds the file through the agent that planned it, with its repository root', async () => {
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: true, path: SPEC, repoPath: TMP })
  })

  it('finds it in the plan repository once the planner is archived', async () => {
    agents.list = []
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: true, path: SPEC, repoPath: TMP })
  })

  it('refuses a namesake whose path does not hash to the plan key', async () => {
    agents.list = []
    // Same slug, another folder: the file exists, but it is not the one that was uploaded.
    const other = path.join(TMP, 'other')
    fs.mkdirSync(path.join(other, '.magic'), { recursive: true })
    fs.writeFileSync(path.join(other, '.magic', 'spec-edit-20260922-101500.md'), LOADED)
    config.repositories = { repo: { id: REPO_ID, path: other, keywords: [] } }
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: false, reason: 'no_file' })
  })

  it('answers no_file when the file is gone from disk', async () => {
    fs.rmSync(SPEC)
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: false, reason: 'no_file' })
  })

  it('answers no_file when the repository is no longer bound to a folder here', async () => {
    config.repositories = { repo: { id: REPO_ID, path: '', needsLocalPath: true, keywords: [] } }
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: false, reason: 'no_file' })
  })

  it('answers not_owner on a colleague plan, without looking for a file', async () => {
    who.uid = 'colleague-uid'
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: false, reason: 'not_owner' })
  })

  it('answers failed when the row could not be read, and no_file when it is not visible', async () => {
    cloud.read.mockResolvedValueOnce({ session: null, failed: true })
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: false, reason: 'failed' })
    cloud.read.mockResolvedValueOnce({ session: null, failed: false })
    expect(await resolveLocalSpecPath(ID)).toEqual({ ok: false, reason: 'no_file' })
  })
})
