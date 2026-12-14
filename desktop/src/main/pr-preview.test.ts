import { describe, it, expect } from 'vitest'
import { isUsablePreviewUrl, pickPreview } from './pr-preview'

const preview = (state: string, environmentUrl?: string, environment = 'Preview') => ({
  environment,
  latestStatus: { state, ...(environmentUrl ? { environmentUrl } : {}) },
})

describe('pickPreview', () => {
  it('links a successful deployment', () => {
    expect(pickPreview([preview('SUCCESS', 'https://web-abc.vercel.app')])).toEqual({
      state: 'ready',
      url: 'https://web-abc.vercel.app',
    })
  })

  it('reads a build still going as deploying', () => {
    for (const state of ['IN_PROGRESS', 'QUEUED', 'PENDING', 'WAITING']) {
      expect(pickPreview([preview(state)])).toEqual({ state: 'deploying' })
    }
  })

  it('reads a broken build as failed', () => {
    expect(pickPreview([preview('FAILURE')])).toEqual({ state: 'failed' })
    expect(pickPreview([preview('ERROR')])).toEqual({ state: 'failed' })
  })

  it('has nothing to say without deployments', () => {
    expect(pickPreview([])).toBeUndefined()
    expect(pickPreview(null)).toBeUndefined()
    expect(pickPreview(undefined)).toBeUndefined()
  })

  it('skips a superseded deployment', () => {
    expect(pickPreview([preview('INACTIVE', 'https://old.vercel.app')])).toBeUndefined()
  })

  it('never links a dashboard, even from a successful deployment', () => {
    // Phase 4 of preview-url.md: a provider can put its own console in environmentUrl.
    expect(pickPreview([preview('SUCCESS', 'https://vercel.com/acme/web/AbC123')])).toBeUndefined()
    expect(pickPreview([preview('SUCCESS', 'https://app.netlify.com/sites/web/deploys/1')])).toBeUndefined()
  })

  it('does not take production for a preview', () => {
    expect(pickPreview([preview('SUCCESS', 'https://web.example.com', 'Production')])).toBeUndefined()
    expect(pickPreview([preview('SUCCESS', 'https://web.example.com', 'production')])).toBeUndefined()
  })

  it('prefers a ready preview over one still building', () => {
    // Monorepo: one app is up, another builds. The link is worth giving now.
    expect(
      pickPreview([preview('SUCCESS', 'https://docs-x.vercel.app', 'Preview – docs'), preview('IN_PROGRESS', undefined, 'Preview – web')]),
    ).toEqual({ state: 'ready', url: 'https://docs-x.vercel.app' })
  })

  it('links the newest of two ready previews', () => {
    // `deployments(last:5)` comes back oldest first.
    expect(
      pickPreview([preview('SUCCESS', 'https://old.vercel.app'), preview('SUCCESS', 'https://new.vercel.app')]),
    ).toEqual({ state: 'ready', url: 'https://new.vercel.app' })
  })

  it('prefers deploying over failed, a retry being the newer news', () => {
    expect(pickPreview([preview('FAILURE'), preview('IN_PROGRESS')])).toEqual({ state: 'deploying' })
  })

  it('falls back to the deployment state when no status was posted yet', () => {
    expect(pickPreview([{ environment: 'Preview', state: 'PENDING', latestStatus: null }])).toEqual({ state: 'deploying' })
  })
})

describe('isUsablePreviewUrl', () => {
  it('keeps the deployment link and rejects the build log', () => {
    expect(isUsablePreviewUrl('https://web-git-feat-acme.vercel.app')).toBe(true)
    expect(isUsablePreviewUrl('https://vercel.link/github-learn-more')).toBe(false)
    expect(isUsablePreviewUrl('https://github.com/acme/web/actions/runs/123')).toBe(false)
    expect(isUsablePreviewUrl('https://eu-west-1.console.aws.amazon.com/amplify/home')).toBe(false)
  })

  it('rejects anything that is not https', () => {
    expect(isUsablePreviewUrl('http://web.vercel.app')).toBe(false)
    expect(isUsablePreviewUrl('javascript:alert(1)')).toBe(false)
    expect(isUsablePreviewUrl('')).toBe(false)
  })
})
