import { describe, it, expect } from 'vitest'
import { progressTone } from '@ds/desktop/progressTones'
import { reviewCommentsOutByDefault, reviewResultOutByDefault, toVerifyOutByDefault,
  formatTimestamp,
  formatRelativeDate,
  detectTicketProvider,
  buildTicketLink,
  getSpecPanelMode,
  splitSpecPath,
  hasScrolledFromTop,
  SPEC_SCROLL_TOLERANCE_PX,
  STATUSES_BY_TYPE,
  resolveAgentType,
  isToVerifyDone,
  isToVerifyOpen,
  isCommitsOpen,
  commitsOutByDefault,
  reportToVerify,
  toggleToVerify,
  toVerifyIds,
} from './utils'
import { t as translate, type MessageKey } from '../../../i18n'

// Both formatters take a translator; bind English so the expectations below stay
// the compact abbreviations the sidebar has always shown. The French catalogue is
// exercised by i18n.test.ts, which checks every key resolves in both languages.
const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(key, 'en', vars)

describe('formatTimestamp', () => {
  const now = 1700000000000

  it('returns "now" for less than 60 seconds', () => {
    expect(formatTimestamp(now - 30_000, now, t)).toBe('now')
    expect(formatTimestamp(now - 59_999, now, t)).toBe('now')
  })

  it('returns minutes for less than 1 hour', () => {
    expect(formatTimestamp(now - 60_000, now, t)).toBe('1min')
    expect(formatTimestamp(now - 30 * 60_000, now, t)).toBe('30min')
  })

  it('returns hours for less than 1 day', () => {
    expect(formatTimestamp(now - 3_600_000, now, t)).toBe('1h')
    expect(formatTimestamp(now - 12 * 3_600_000, now, t)).toBe('12h')
  })

  it('returns days for less than 1 week', () => {
    expect(formatTimestamp(now - 86_400_000, now, t)).toBe('1d')
    expect(formatTimestamp(now - 6 * 86_400_000, now, t)).toBe('6d')
  })

  it('returns weeks for less than 5 weeks', () => {
    expect(formatTimestamp(now - 7 * 86_400_000, now, t)).toBe('1w')
    expect(formatTimestamp(now - 28 * 86_400_000, now, t)).toBe('4w')
  })

  it('returns months for less than 12 months', () => {
    expect(formatTimestamp(now - 60 * 86_400_000, now, t)).toBe('2mo')
  })

  it('returns years for 365+ days', () => {
    expect(formatTimestamp(now - 400 * 86_400_000, now, t)).toBe('1y')
  })

  it('follows the language it is given', () => {
    const fr = (key: MessageKey, vars?: Record<string, string | number>) => translate(key, 'fr', vars)
    expect(formatTimestamp(now - 30_000, now, fr)).toBe('à l’instant')
    expect(formatTimestamp(now - 2 * 86_400_000, now, fr)).toBe('2 j')
  })
})

describe('formatRelativeDate', () => {
  it('formats simple relative dates', () => {
    expect(formatRelativeDate('2 hours ago', t)).toBe('2h')
    expect(formatRelativeDate('5 minutes ago', t)).toBe('5min')
    expect(formatRelativeDate('1 day ago', t)).toBe('1d')
    expect(formatRelativeDate('3 weeks ago', t)).toBe('3w')
    expect(formatRelativeDate('1 month ago', t)).toBe('1mo')
    expect(formatRelativeDate('2 years ago', t)).toBe('2y')
  })

  it('formats compound relative dates', () => {
    expect(formatRelativeDate('1 month, 5 days ago', t)).toBe('1mo5d')
    expect(formatRelativeDate('2 months, 1 week ago', t)).toBe('2mo1w')
  })

  it('returns input unchanged if no match', () => {
    expect(formatRelativeDate('just now', t)).toBe('just now')
    expect(formatRelativeDate('', t)).toBe('')
  })
})

describe('the context gauge thresholds', () => {
  // `contextColors` is gone: `ProgressBar` owns the fill and `progressTone` owns the
  // steps. What must not move is WHERE they fall — 40 and 70, far earlier than the
  // plan limits' 65 and 85, because filling a context window triggers a compaction.
  //
  // The warning step is ORANGE and the app's plan gauges used to say yellow; both say
  // orange now, which is the rule `Banner` states — yellow is a PENDING state here.
  const CONTEXT = { warning: 40, danger: 70 }

  it('stays green below 40%', () => {
    expect(progressTone(0, CONTEXT)).toBe('success')
    expect(progressTone(39.9, CONTEXT)).toBe('success')
  })

  it('warns from 40%', () => {
    expect(progressTone(40, CONTEXT)).toBe('warning')
    expect(progressTone(69.9, CONTEXT)).toBe('warning')
  })

  it('is danger from 70%', () => {
    expect(progressTone(70, CONTEXT)).toBe('danger')
    expect(progressTone(100, CONTEXT)).toBe('danger')
  })
})

describe('detectTicketProvider', () => {
  // The regression: /magic:start writes the bare number, because it reuses the same
  // value for the worktree directory and the branch name. Issues 196 and 197 showed
  // no mark and no link until this accepted it.
  it('reads a GitHub issue with or without the #', () => {
    expect(detectTicketProvider('196')).toBe('github')
    expect(detectTicketProvider('#196')).toBe('github')
    expect(detectTicketProvider('1')).toBe('github')
  })

  it('reads a Jira key', () => {
    expect(detectTicketProvider('PROJ-123')).toBe('jira')
    expect(detectTicketProvider('A-1')).toBe('jira')
  })

  it('reads a project key carrying a digit or an underscore', () => {
    // Jira accepts a letter followed by letters, digits or underscores, so these are
    // ordinary project keys. The letters-only rule this replaces read as the common
    // case and dropped them: no mark, no link, and nothing on screen to say why.
    expect(detectTicketProvider('SUP2-14')).toBe('jira')
    expect(detectTicketProvider('AB_CD-7')).toBe('jira')
    expect(detectTicketProvider('X1-900')).toBe('jira')
  })

  it('reads a lower-case Jira key too', () => {
    // This REVERSES an earlier decision here, deliberately. The old rule returned
    // null for `proj-123`, reasoning that the skill uppercases before writing so the
    // shape only arrives hand-typed. But `normalizeTicketId` folds `per-5030` onto
    // `PER-5030` precisely because lower-case ids DO turn up in `agents.ticket_id` —
    // the Tasks card marks them, and a sidebar that refuses the same id is the
    // divergence this shared pattern exists to end. Jira browses keys
    // case-insensitively, so the link built from it resolves.
    expect(detectTicketProvider('proj-123')).toBe('jira')
    expect(detectTicketProvider('sup2-14')).toBe('jira')
  })

  it('places an ID carrying a # or surrounding whitespace, exactly as the card does', () => {
    // Sharing the pattern was not enough: `normalizeTicketId` trims and drops a
    // leading `#` BEFORE testing the shape, so testing the raw value here still
    // disagreed with it — ` #PROJ-123 ` folded to a Jira key on the Tasks card and
    // to null in the sidebar, the same ticket losing its mark on one screen only.
    expect(detectTicketProvider('#PROJ-123')).toBe('jira')
    expect(detectTicketProvider(' PROJ-123 ')).toBe('jira')
    expect(detectTicketProvider(' #sup2-14 ')).toBe('jira')
    expect(detectTicketProvider(' 196 ')).toBe('github')
  })

  it('returns null for anything it cannot place', () => {
    expect(detectTicketProvider(undefined)).toBeNull()
    expect(detectTicketProvider('')).toBeNull()
    expect(detectTicketProvider('   ')).toBeNull()
    expect(detectTicketProvider('some free text')).toBeNull()
    expect(detectTicketProvider('#12a')).toBeNull()
    expect(detectTicketProvider('12-34-56')).toBeNull()
    // The project part must still BEGIN with a letter, so widening the shape does
    // not start claiming arbitrary hyphenated values for Jira.
    expect(detectTicketProvider('2fa-1')).toBeNull()
  })
})

describe('buildTicketLink', () => {
  const urls = {
    jiraUrl: 'https://acme.atlassian.net/browse/',
    githubIssuesUrl: 'https://github.com/owner/repo/issues',
  }

  it('links a GitHub issue whichever form the ID takes', () => {
    expect(buildTicketLink('196', urls)).toBe('https://github.com/owner/repo/issues/196')
    expect(buildTicketLink('#196', urls)).toBe('https://github.com/owner/repo/issues/196')
  })

  it('links a Jira ticket', () => {
    expect(buildTicketLink('PROJ-123', urls)).toBe('https://acme.atlassian.net/browse/PROJ-123')
  })

  it('builds a clean path from an ID carrying a # or whitespace', () => {
    // The segment is the NORMALISED id. Appending the raw one would put a space and
    // a `#` in the URL — and everything after a `#` is a fragment, so the link would
    // open the tracker's home page rather than the ticket.
    expect(buildTicketLink(' #PROJ-123 ', urls)).toBe('https://acme.atlassian.net/browse/PROJ-123')
    expect(buildTicketLink(' #196 ', urls)).toBe('https://github.com/owner/repo/issues/196')
    expect(buildTicketLink('proj-123', urls)).toBe('https://acme.atlassian.net/browse/PROJ-123')
  })

  it('does not double the separator on a base URL that ends with one', () => {
    expect(buildTicketLink('196', { githubIssuesUrl: 'https://github.com/owner/repo/issues/' }))
      .toBe('https://github.com/owner/repo/issues/196')
  })

  it('returns null when the tracker has no base URL', () => {
    expect(buildTicketLink('196', { jiraUrl: urls.jiraUrl })).toBeNull()
    expect(buildTicketLink('PROJ-123', { githubIssuesUrl: urls.githubIssuesUrl })).toBeNull()
  })

  it('returns null for an unrecognised ID', () => {
    expect(buildTicketLink('some free text', urls)).toBeNull()
    expect(buildTicketLink(undefined, urls)).toBeNull()
  })
})

describe('resolveAgentType', () => {
  it('reads an absent or unknown kind as coder', () => {
    // Every agent predating the type has none, and reading those as planners would
    // put a spec panel in front of people writing code.
    expect(resolveAgentType(undefined)).toBe('coder')
    expect(resolveAgentType('')).toBe('coder')
    expect(resolveAgentType('some future kind')).toBe('coder')
  })

  it('passes the known kinds through', () => {
    expect(resolveAgentType('coder')).toBe('coder')
    expect(resolveAgentType('planner')).toBe('planner')
    expect(resolveAgentType('reviewer')).toBe('reviewer')
    expect(resolveAgentType('global')).toBe('global')
  })
})

describe('getSpecPanelMode', () => {
  it('replaces the ticket header for a planner, whatever its status', () => {
    expect(getSpecPanelMode('planner')).toBe('replace')
  })

  it('hides for a coder, and for an agent with no kind yet', () => {
    expect(getSpecPanelMode('coder')).toBe('hidden')
    expect(getSpecPanelMode('reviewer')).toBe('hidden')
    expect(getSpecPanelMode(undefined)).toBe('hidden')
    // A kind a newer build could persist: an implementation agent's sidebar must be
    // what it has always been, never a spec panel by accident.
    expect(getSpecPanelMode('some future kind')).toBe('hidden')
  })
})

describe('STATUSES_BY_TYPE', () => {
  it('offers every status to exactly one kind, plus the shared empty one', () => {
    const planner = STATUSES_BY_TYPE.planner
    const coder = STATUSES_BY_TYPE.coder
    // '' is where every agent starts, so both lists carry it and nothing else overlaps.
    const shared = planner.filter(s => (coder as readonly string[]).includes(s))
    expect(shared).toEqual([''])
  })

  it('offers a reviewer its two statuses and nothing else', () => {
    expect(STATUSES_BY_TYPE.reviewer).toEqual(['reviewing', 'reviewed'])
  })

  it('covers the whole status union between the lists', () => {
    // Guards the contract the type cannot: adding a status to TerminalMetadata without
    // assigning it to a workflow would leave it unreachable from every picker.
    const ALL_STATUSES = [
      '', 'planning', 'planned', 'in progress', 'committed', 'ready for PR',
      'PR created', 'CI green', 'in review', 'changes requested',
      'Review addressed', 'PR merged', 'done', 'reviewing', 'reviewed',
    ]
    const covered = new Set(Object.values(STATUSES_BY_TYPE).flat())
    expect([...covered].sort()).toEqual([...ALL_STATUSES].sort())
  })
})

describe('splitSpecPath', () => {
  it('splits an absolute path into the directory and the file name', () => {
    expect(splitSpecPath('/Users/me/repo/.magic/specs/plan.md')).toEqual({
      repoPath: '/Users/me/repo/.magic/specs',
      filePath: 'plan.md',
    })
  })

  it('keeps the root as a directory of its own', () => {
    expect(splitSpecPath('/plan.md')).toEqual({ repoPath: '/', filePath: 'plan.md' })
  })

  it('ignores surrounding whitespace', () => {
    expect(splitSpecPath('  /tmp/spec.md  ')).toEqual({ repoPath: '/tmp', filePath: 'spec.md' })
  })

  it('refuses anything that is not an absolute file path', () => {
    expect(splitSpecPath(undefined)).toBeNull()
    expect(splitSpecPath('')).toBeNull()
    expect(splitSpecPath('   ')).toBeNull()
    // Relative: there is no single root to resolve it against — an agent can hold
    // several repositories — so guessing one would read an unrelated file.
    expect(splitSpecPath('.magic/specs/plan.md')).toBeNull()
    expect(splitSpecPath('plan.md')).toBeNull()
    // A directory names no spec.
    expect(splitSpecPath('/Users/me/repo/')).toBeNull()
  })
})

describe('hasScrolledFromTop', () => {
  it('stays quiet at the top, where the panel opens', () => {
    expect(hasScrolledFromTop({ scrollTop: 0 })).toBe(false)
  })

  it('stays quiet within the tolerance', () => {
    // A touchpad twitch or macOS overscroll, not a reader who moved down the spec.
    expect(hasScrolledFromTop({ scrollTop: 12 })).toBe(false)
    expect(hasScrolledFromTop({ scrollTop: SPEC_SCROLL_TOLERANCE_PX })).toBe(false)
  })

  it('offers the way back once the reader scrolls past the tolerance', () => {
    expect(hasScrolledFromTop({ scrollTop: SPEC_SCROLL_TOLERANCE_PX + 1 })).toBe(true)
    expect(hasScrolledFromTop({ scrollTop: 900 })).toBe(true)
  })
})

describe('isToVerifyOpen', () => {
  it('is out while something is left to test, and folded once all is ticked', () => {
    expect(isToVerifyOpen(undefined, false)).toBe(true)
    expect(isToVerifyOpen(undefined, true)).toBe(false)
  })

  it('follows the reader in the state they chose it in', () => {
    expect(isToVerifyOpen({ open: false, done: false }, false)).toBe(false)
    expect(isToVerifyOpen({ open: true, done: true }, true)).toBe(true)
  })

  it('drops that choice when the list is finished or reopened', () => {
    expect(isToVerifyOpen({ open: true, done: false }, true)).toBe(false)
    expect(isToVerifyOpen({ open: false, done: true }, false)).toBe(true)
  })

  it('never calls an empty list done', () => {
    expect(isToVerifyDone([])).toBe(false)
  })
})

describe('reviewResultOutByDefault', () => {
  it('is out while the review is a draft, folded once it is posted or kept back', () => {
    expect(isCommitsOpen(undefined, reviewResultOutByDefault('draft'))).toBe(true)
    expect(isCommitsOpen(undefined, reviewResultOutByDefault('posted'))).toBe(false)
    expect(isCommitsOpen(undefined, reviewResultOutByDefault('not-posted'))).toBe(false)
  })

  it('folds on posting even when the draft was unfolded by hand, and lets the reader open it again', () => {
    // Opened by hand on the draft: posting changes the default, so the press no longer holds.
    expect(isCommitsOpen({ open: true, byDefault: true }, reviewResultOutByDefault('posted'))).toBe(false)
    // Opened by hand once posted: it stays out.
    expect(isCommitsOpen({ open: true, byDefault: false }, reviewResultOutByDefault('posted'))).toBe(true)
    // Folded by hand on the draft: it stays folded.
    expect(isCommitsOpen({ open: false, byDefault: true }, reviewResultOutByDefault('draft'))).toBe(false)
  })
})

describe('isCommitsOpen', () => {
  it('is out until the pull request is open, and while more commits are being written', () => {
    expect(isCommitsOpen(undefined, commitsOutByDefault(false, false, 2))).toBe(true)
    expect(isCommitsOpen(undefined, commitsOutByDefault(true, false, 2))).toBe(false)
    expect(isCommitsOpen(undefined, commitsOutByDefault(true, true, 2))).toBe(true)
  })

  it('is folded while there is no commit yet, and comes out with the first one', () => {
    expect(isCommitsOpen(undefined, commitsOutByDefault(false, false, 0))).toBe(false)
    expect(isCommitsOpen(undefined, commitsOutByDefault(false, true, 0))).toBe(false)
    // Opened by hand at zero: the press holds until the first commit changes the default.
    expect(isCommitsOpen({ open: true, byDefault: false }, commitsOutByDefault(false, false, 0))).toBe(true)
    expect(isCommitsOpen({ open: true, byDefault: false }, commitsOutByDefault(false, true, 1))).toBe(true)
  })

  it('follows the reader, until the pull request opens', () => {
    expect(isCommitsOpen({ open: false, byDefault: true }, true)).toBe(false)
    expect(isCommitsOpen({ open: true, byDefault: false }, false)).toBe(true)
    expect(isCommitsOpen({ open: true, byDefault: true }, false)).toBe(false)
  })
})

describe('toggleToVerify', () => {
  const items = [
    { text: 'Renders in Daylight', kind: 'Visual rendering', checked: false },
    { text: 'Ticks survive a restart', kind: 'Cloud sync', checked: true },
  ]

  it('ticks and unticks the point at the index', () => {
    expect(toggleToVerify(items, 0, true)[0].checked).toBe(true)
    expect(toggleToVerify(items, 1, false)[1].checked).toBe(false)
  })

  it('leaves the other points as they were', () => {
    const next = toggleToVerify(items, 0, true)
    expect(next[1]).toBe(items[1])
    expect(next).toHaveLength(2)
  })

  it('is a no-op for an index out of range', () => {
    expect(toggleToVerify(items, -1, true)).toBe(items)
    expect(toggleToVerify(items, 2, true)).toBe(items)
  })

  it('never mutates the list it is given', () => {
    const snapshot = structuredClone(items)
    const next = toggleToVerify(items, 0, true)
    expect(next).not.toBe(items)
    expect(items).toEqual(snapshot)
  })
})

describe('reportToVerify', () => {
  const items = [{ text: 'a', kind: '', checked: true }, { text: 'b', kind: '', checked: false }]

  it('takes the tick back and hands the problem to the agent', () => {
    const next = reportToVerify(items, 0, '  blurry ')
    expect(next[0]).toEqual({ text: 'a', kind: '', checked: false, problem: { text: 'blurry', state: 'fixing' } })
    expect(next[1]).toBe(items[1])
    expect(reportToVerify(items, -1, 'x')).toBe(items)
  })

  it('is settled by the next answer', () => {
    expect(toggleToVerify(reportToVerify(items, 0, 'blurry'), 0, true)[0]).not.toHaveProperty('problem')
  })
})

describe('toVerifyIds', () => {
  it('tells apart twins and worktrees, and survives a row added before', () => {
    const list = [{ text: 'a', source: '/w' }, { text: 'a', source: '/w' }, { text: 'a', source: '/x' }].map((i) => ({ ...i, kind: '', checked: false }))
    const ids = toVerifyIds(list)
    expect(new Set(ids).size).toBe(3)
    expect(toVerifyIds([{ text: 'new', kind: '', checked: false }, ...list]).slice(1)).toEqual(ids)
  })
})

describe('reviewCommentsOutByDefault', () => {
  it('is out while comments are being read or some are left to handle, folded otherwise', () => {
    expect(reviewCommentsOutByDefault(0, false)).toBe(true)
    expect(reviewCommentsOutByDefault(2, true)).toBe(true)
    expect(reviewCommentsOutByDefault(0, true)).toBe(false)
  })
})

describe('toVerifyOutByDefault', () => {
  it('is out only on Code done, while something is left to tick', () => {
    expect(toVerifyOutByDefault('commit', false, false)).toBe(true)
    expect(toVerifyOutByDefault('commit', false, true)).toBe(false)
    expect(toVerifyOutByDefault('commit', true, false)).toBe(false)
    expect(toVerifyOutByDefault('pr', false, false)).toBe(false)
    expect(toVerifyOutByDefault('review', false, false)).toBe(false)
  })
})
