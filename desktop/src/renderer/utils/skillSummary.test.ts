import { describe, it, expect } from 'vitest'
import { en } from '../../i18n/en'
import { fr } from '../../i18n/fr'
import {
  commitSummary,
  planSummary,
  prSummary,
  resolveSummary,
  reviewSummary,
  shortGitHubTarget,
  startSummary,
  type PlanSummaryInput,
  type StartSummaryInput,
  type SkillSummary,
} from './skillSummary'

/**
 * The summaries the four skill tabs open with.
 *
 * Two kinds of assertion here, and the second matters more than the first: that a
 * given setting produces the line it should, and that EVERY line any setting can
 * produce is a real message with the right placeholders. The second is what catches
 * the failure this module is most exposed to — a branch added here, its copy added to
 * `en` only, and a French user reading a raw key.
 */

const PLAN: PlanSummaryInput = {
  tracker: 'jira',
  jiraProject: 'PROJ',
  githubTarget: 'https://github.com/acme/api/issues',
  epicType: '',
  storyType: '',
  duplicateCheck: true,
  splitting: 'balanced',
  acceptanceCriteria: 'checklist',
  assignToMe: false,
  labels: [],
  useRepoTemplates: false,
}

const keys = (summary: SkillSummary) => [...summary.steps, ...summary.tail].map((s) => s.key)

describe('shortGitHubTarget', () => {
  it('reduces an issues URL to its repository', () => {
    expect(shortGitHubTarget('https://github.com/acme/api/issues')).toBe('acme/api')
    expect(shortGitHubTarget('https://github.com/acme/api')).toBe('acme/api')
    expect(shortGitHubTarget('https://github.com/acme/api/issues/')).toBe('acme/api')
  })

  it('leaves anything that is not a GitHub address alone', () => {
    // `issues.githubIssuesUrl` is free text, and a summary must not mangle it.
    expect(shortGitHubTarget('acme/api')).toBe('acme/api')
    expect(shortGitHubTarget('')).toBe('')
  })
})

describe('planSummary', () => {
  it('names the Jira project, and the issue types it will use', () => {
    const summary = planSummary(PLAN)
    const create = summary.steps[4]
    expect(create.key).toBe('repo.plan.step.createJira')
    // Empty fields mean the documented default, which is what the skill assumes —
    // never a summary reading "the epic ()".
    expect(create.vars).toEqual({ epic: 'Epic', story: 'Story', project: 'PROJ' })
  })

  it('says the project is asked for when the repo has none', () => {
    const summary = planSummary({ ...PLAN, jiraProject: '', epicType: 'Feature' })
    expect(summary.steps[4].key).toBe('repo.plan.step.createJiraNoProject')
    expect(summary.steps[4].vars).toEqual({ epic: 'Feature', story: 'Story' })
  })

  it('files GitHub issues when that is the tracker', () => {
    const summary = planSummary({ ...PLAN, tracker: 'github' })
    expect(summary.steps[4]).toEqual({
      key: 'repo.plan.step.createGithub',
      vars: { target: 'acme/api' },
    })
  })

  it('says so when GitHub is the tracker and no address is set', () => {
    const summary = planSummary({ ...PLAN, tracker: 'github', githubTarget: '' })
    expect(summary.steps[4].key).toBe('repo.plan.step.createGithubNoTarget')
  })

  it('promises a question when the tracker is asked for on each plan', () => {
    expect(planSummary({ ...PLAN, tracker: 'ask' }).steps[4].key).toBe('repo.plan.step.createAsk')
  })

  it('follows the duplicate check, the splitting and the criteria', () => {
    const summary = planSummary({
      ...PLAN,
      duplicateCheck: false,
      splitting: 'eager',
      acceptanceCriteria: 'gherkin',
    })
    expect(summary.steps.slice(0, 3).map((s) => s.key)).toEqual([
      'repo.plan.step.duplicateOff',
      'repo.plan.step.splitEager',
      'repo.plan.step.acGherkin',
    ])
  })

  it('falls back to the documented default for a value no build offers', () => {
    // These blocks are jsonb the webapp writes wholesale: an unknown value arrives,
    // and a summary is not the place to throw.
    const summary = planSummary({ ...PLAN, splitting: 'wild', acceptanceCriteria: 'wild' })
    expect(summary.steps[1].key).toBe('repo.plan.step.splitBalanced')
    expect(summary.steps[2].key).toBe('repo.plan.step.acChecklist')
  })

  it('trails only the flags that are on', () => {
    expect(planSummary(PLAN).tail).toEqual([])
    const summary = planSummary({
      ...PLAN,
      assignToMe: true,
      labels: ['bug', 'ui'],
      useRepoTemplates: true,
    })
    expect(summary.tail).toEqual([
      { key: 'repo.plan.tail.assign' },
      { key: 'repo.plan.tail.labels', vars: { labels: 'bug, ui' } },
      { key: 'repo.plan.tail.templates' },
    ])
  })
})

describe('commitSummary', () => {
  const COMMIT = {
    format: 'angular',
    style: 'single-line',
    allowOnProtectedBranch: true,
    developmentBranch: 'staging',
    coAuthor: true,
    includeTicketId: false,
  }

  it('lists the repo development branch among the protected ones', () => {
    const summary = commitSummary(COMMIT)
    expect(summary.steps[3]).toEqual({
      key: 'repo.commit.step.protectedAsk',
      vars: { branches: 'main, master, develop, staging' },
    })
  })

  it('does not list develop twice when that is also the development branch', () => {
    const summary = commitSummary({ ...COMMIT, developmentBranch: 'develop' })
    expect(summary.steps[3].vars).toEqual({ branches: 'main, master, develop' })
  })

  it('says it moves the work when protected branches are blocked', () => {
    const summary = commitSummary({ ...COMMIT, allowOnProtectedBranch: false })
    expect(summary.steps[3].key).toBe('repo.commit.step.protectedBlock')
  })

  it('follows the format and the style', () => {
    const summary = commitSummary({ ...COMMIT, format: 'gitmoji', style: 'multi-line' })
    expect(summary.steps.slice(1, 3).map((s) => s.key)).toEqual([
      'repo.commit.step.formatGitmoji',
      'repo.commit.step.styleMulti',
    ])
  })

  it('trails the co-author and the ticket id', () => {
    expect(commitSummary(COMMIT).tail).toEqual([{ key: 'repo.commit.tail.coAuthor' }])
    const both = commitSummary({ ...COMMIT, includeTicketId: true })
    expect(both.tail.map((f) => f.key)).toEqual([
      'repo.commit.tail.coAuthor',
      'repo.commit.tail.ticketId',
    ])
  })
})

describe('prSummary', () => {
  const PR = {
    trackerMode: 'jira',
    autoLinkTickets: true,
    testAccounts: 'off',
    testAccountsSource: '',
    commentOnPR: true,
    watchCI: true,
    templateCheckboxes: 'never',
    bodyVerbosity: 'concise',
    hideIrrelevantSections: true,
    draft: false,
    assignAuthor: true,
  }

  it('names the tracker the ticket lives in', () => {
    expect(prSummary(PR).steps[1].vars).toEqual({ tracker: 'Jira' })
    expect(prSummary({ ...PR, trackerMode: 'github' }).steps[3].vars).toEqual({ tracker: 'GitHub' })
  })

  it('follows the ticket comment and the CI watch', () => {
    const summary = prSummary({ ...PR, autoLinkTickets: false, commentOnPR: false, watchCI: false })
    expect(summary.steps.map((s) => s.key)).toEqual([
      'repo.pr.step.open',
      'repo.pr.step.autoLinkOff',
      'repo.pr.step.accountsOff',
      'repo.pr.step.ticketQuiet',
      'repo.pr.step.watchOff',
    ])
  })

  it('mentions the test-account source only when accounts are mentioned at all', () => {
    const off = prSummary({ ...PR, testAccountsSource: 'docs/accounts.md' })
    expect(off.tail).toEqual([])
    const inline = prSummary({
      ...PR,
      testAccounts: 'inline',
      testAccountsSource: 'docs/accounts.md',
    })
    expect(inline.steps[2].key).toBe('repo.pr.step.accountsInline')
    expect(inline.tail).toEqual([
      { key: 'repo.pr.tail.accountsSource', vars: { source: 'docs/accounts.md' } },
    ])
  })

  it('mentions the template checkboxes only when the setting departs from never', () => {
    expect(prSummary(PR).tail).toEqual([])
    expect(prSummary({ ...PR, templateCheckboxes: 'type' }).tail).toEqual([
      { key: 'repo.pr.tail.checkboxesType' },
    ])
    expect(prSummary({ ...PR, templateCheckboxes: 'all' }).tail).toEqual([
      { key: 'repo.pr.tail.checkboxesAll' },
    ])
    // An org-shared block is copied without re-validation and a stored row can be
    // edited outside the app, so a value that is not a mode does reach here. It reads
    // as 'never', which is no line at all — never a line naming the unknown value.
    expect(prSummary({ ...PR, templateCheckboxes: 'everything' }).tail).toEqual([])
    expect(prSummary({ ...PR, templateCheckboxes: '' }).tail).toEqual([])
  })

  it('mentions the body length only when the setting departs from concise', () => {
    expect(prSummary(PR).tail).toEqual([])
    expect(prSummary({ ...PR, bodyVerbosity: 'normal' }).tail).toEqual([
      { key: 'repo.pr.tail.bodyNormal' },
    ])
    expect(prSummary({ ...PR, bodyVerbosity: 'detailed' }).tail).toEqual([
      { key: 'repo.pr.tail.bodyDetailed' },
    ])
    // Same reasoning as the checkbox modes above: an unknown value reaches here and
    // reads as the default, which is no line rather than a line naming it.
    expect(prSummary({ ...PR, bodyVerbosity: 'verbose' }).tail).toEqual([])
    expect(prSummary({ ...PR, bodyVerbosity: '' }).tail).toEqual([])
  })

  it('mentions the draft only when the PR opens as one', () => {
    expect(prSummary(PR).tail).toEqual([])
    expect(prSummary({ ...PR, draft: true }).tail).toEqual([{ key: 'repo.pr.tail.draft' }])
  })

  it('mentions the template sections only when every one of them is kept', () => {
    expect(prSummary(PR).tail).toEqual([])
    expect(prSummary({ ...PR, hideIrrelevantSections: false }).tail).toEqual([
      { key: 'repo.pr.tail.keepAllSections' },
    ])
  })
})

describe('resolveSummary', () => {
  const RESOLVE = {
    commitMode: 'new',
    useCommitConfig: true,
    formatLabel: 'Angular',
    styleLabel: 'Single line',
    replyToComments: true,
    replyVerbosity: 'minimal',
  }

  it('describes the commit mode and where the message format comes from', () => {
    expect(resolveSummary(RESOLVE).steps.map((s) => s.key)).toEqual([
      'repo.resolve.step.read',
      'repo.resolve.step.commitNew',
      'repo.resolve.step.formatInherit',
      'repo.resolve.step.replyMinimal',
    ])
  })

  it('spells out a custom format with the labels it was given', () => {
    const summary = resolveSummary({ ...RESOLVE, useCommitConfig: false })
    expect(summary.steps[2]).toEqual({
      key: 'repo.resolve.step.formatCustom',
      vars: { format: 'Angular', style: 'Single line' },
    })
  })

  it('drops the format step for an amend, which rewrites a message it did not write', () => {
    const summary = resolveSummary({ ...RESOLVE, commitMode: 'amend', useCommitConfig: false })
    expect(summary.steps.map((s) => s.key)).toEqual([
      'repo.resolve.step.read',
      'repo.resolve.step.commitAmend',
      'repo.resolve.step.replyMinimal',
    ])
  })

  it('names the detail level of the replies it will post', () => {
    for (const [replyVerbosity, key] of [
      ['minimal', 'repo.resolve.step.replyMinimal'],
      ['normal', 'repo.resolve.step.replyNormal'],
      ['detailed', 'repo.resolve.step.replyDetailed'],
    ]) {
      expect(resolveSummary({ ...RESOLVE, replyVerbosity }).steps.at(-1)?.key).toBe(key)
    }
  })

  // A level the config should never hold reads as the terse default rather than
  // dropping the line: an unknown value must not be able to make the summary
  // promise more than the skill will write.
  it('falls back to the brief line for an unknown level', () => {
    const summary = resolveSummary({ ...RESOLVE, replyVerbosity: 'chatty' })
    expect(summary.steps.at(-1)?.key).toBe('repo.resolve.step.replyMinimal')
  })

  it('says nothing about detail when it will not reply at all', () => {
    const summary = resolveSummary({ ...RESOLVE, replyVerbosity: 'detailed', replyToComments: false })
    expect(summary.steps.at(-1)?.key).toBe('repo.resolve.step.replyOff')
  })

  it('says when it will not reply in the review threads', () => {
    const summary = resolveSummary({ ...RESOLVE, replyToComments: false })
    expect(summary.steps.at(-1)?.key).toBe('repo.resolve.step.replyOff')
  })
})

describe('reviewSummary', () => {
  it('reads the score and the posting mode off the two settings', () => {
    expect(reviewSummary({ confidenceScore: true, mode: 'ask' }).steps.map((s) => s.key)).toEqual([
      'repo.review.step.read',
      'repo.review.step.scoreOn',
      'repo.review.step.modeAsk',
    ])
    expect(reviewSummary({ confidenceScore: false, mode: 'post' }).steps.map((s) => s.key)).toEqual([
      'repo.review.step.read',
      'repo.review.step.scoreOff',
      'repo.review.step.modePost',
    ])
  })

  it('reads an unknown mode as ask, the one that posts nothing without you', () => {
    expect(reviewSummary({ confidenceScore: true, mode: 'wild' }).steps[2].key).toBe('repo.review.step.modeAsk')
  })
})

const START: StartSummaryInput = {
  exploration: 'auto',
  plan: true,
  planReview: true,
  planApproval: true,
  execution: 'auto',
  simplify: true,
  criticIterations: 3,
  criticMinScore: 8,
}

describe('startSummary', () => {
  it('walks the default run, from exploration to the critic', () => {
    const summary = startSummary(START)
    expect(keys(summary)).toEqual([
      'repo.start.step.exploreAuto',
      'repo.start.step.planReviewed',
      'repo.start.step.approvalOn',
      'repo.start.step.executionAuto',
      'repo.start.step.simplify',
      'repo.start.step.criticLoop',
    ])
    expect(summary.steps.at(-1)?.vars).toEqual({ iterations: '3', score: '8' })
  })

  it('says one line in place of the plan, its review, its approval and the dispatcher', () => {
    expect(keys(startSummary({ ...START, plan: false, execution: 'multi' }))).toEqual([
      'repo.start.step.exploreAuto',
      'repo.start.step.noPlan',
      'repo.start.step.simplify',
      'repo.start.step.criticLoop',
    ])
  })

  it('drops the simplify line when the pass is off', () => {
    expect(keys(startSummary({ ...START, simplify: false }))).not.toContain('repo.start.step.simplify')
  })

  it('tells a critic that only scores from one that sends the work back', () => {
    expect(startSummary({ ...START, criticIterations: 0 }).steps.at(-1)).toEqual({ key: 'repo.start.step.criticScoreOnly' })
    expect(startSummary({ ...START, criticIterations: 1, criticMinScore: 7 }).steps.at(-1)).toEqual({
      key: 'repo.start.step.criticOnce',
      vars: { score: '7' },
    })
  })

  it('reads unknown modes as auto', () => {
    const summary = startSummary({ ...START, exploration: 'wild', execution: 'wild' })
    expect(keys(summary)).toContain('repo.start.step.exploreAuto')
    expect(keys(summary)).toContain('repo.start.step.executionAuto')
  })
})

describe('every line a setting can produce', () => {
  /** Every summary reachable by flipping one setting at a time, and then all of them. */
  const ALL: SkillSummary[] = [
    ...[true, false].flatMap((confidenceScore) =>
      ['ask', 'post'].map((mode) => reviewSummary({ confidenceScore, mode })),
    ),
    ...['jira', 'github', 'ask', 'wild'].flatMap((tracker) =>
      [true, false].map((duplicateCheck) =>
        planSummary({ ...PLAN, tracker, duplicateCheck, jiraProject: '', githubTarget: '' }),
      ),
    ),
    ...['conservative', 'balanced', 'eager'].map((splitting) => planSummary({ ...PLAN, splitting })),
    ...['checklist', 'gherkin', 'none'].map((acceptanceCriteria) =>
      planSummary({ ...PLAN, acceptanceCriteria }),
    ),
    planSummary({ ...PLAN, assignToMe: true, labels: ['a'], useRepoTemplates: true }),
    ...['conventional', 'angular', 'gitmoji', 'none'].flatMap((format) =>
      ['single-line', 'multi-line'].flatMap((style) =>
        [true, false].map((allowOnProtectedBranch) =>
          commitSummary({
            format,
            style,
            allowOnProtectedBranch,
            developmentBranch: 'staging',
            coAuthor: true,
            includeTicketId: true,
          }),
        ),
      ),
    ),
    ...['off', 'reference', 'inline'].flatMap((testAccounts) =>
      ['jira', 'github'].flatMap((trackerMode) =>
        ['never', 'type', 'all'].flatMap((templateCheckboxes) =>
          ['concise', 'normal', 'detailed'].flatMap((bodyVerbosity) =>
            [true, false].map((watchCI) =>
              prSummary({
                trackerMode,
                autoLinkTickets: watchCI,
                testAccounts,
                testAccountsSource: 'docs/accounts.md',
                commentOnPR: watchCI,
                watchCI,
                templateCheckboxes,
                bodyVerbosity,
                hideIrrelevantSections: watchCI,
                draft: !watchCI,
                assignAuthor: watchCI,
              }),
            ),
          ),
        ),
      ),
    ),
    ...['auto', 'always', 'never'].flatMap((exploration) =>
      ['auto', 'solo', 'multi'].flatMap((execution) =>
        [true, false].flatMap((flag) =>
          [0, 1, 3].map((criticIterations) =>
            startSummary({
              exploration,
              plan: flag,
              planReview: flag,
              planApproval: !flag,
              execution,
              simplify: flag,
              criticIterations,
              criticMinScore: 8,
            }),
          ),
        ),
      ),
    ),
    startSummary({ ...START, planReview: false, planApproval: false }),
    ...['new', 'amend', 'ask'].flatMap((commitMode) =>
      [true, false].flatMap((useCommitConfig) =>
        [true, false].flatMap((replyToComments) =>
          ['minimal', 'normal', 'detailed'].map((replyVerbosity) =>
            resolveSummary({
              commitMode,
              useCommitConfig,
              formatLabel: 'Angular',
              styleLabel: 'Single line',
              replyToComments,
              replyVerbosity,
            }),
          ),
        ),
      ),
    ),
  ]

  it('is a message in both languages', () => {
    for (const key of new Set(ALL.flatMap(keys))) {
      expect(en[key as keyof typeof en], `en.${key}`).toBeTruthy()
      expect(fr[key as keyof typeof fr], `fr.${key}`).toBeTruthy()
    }
  })

  it('is given exactly the placeholders its message asks for', () => {
    // A missing value renders a literal `{project}` in the middle of a sentence, and a
    // spare one is a value the copy stopped using — both silent without this.
    const placeholders = (message: string) =>
      (message.match(/\{(\w+)\}/g) ?? []).map((m) => m.slice(1, -1)).sort()

    for (const summary of ALL) {
      for (const step of [...summary.steps, ...summary.tail]) {
        const message = en[step.key as keyof typeof en]
        expect(placeholders(message), `${step.key} vars`).toEqual(
          Object.keys(step.vars ?? {}).sort(),
        )
      }
    }
  })
})
