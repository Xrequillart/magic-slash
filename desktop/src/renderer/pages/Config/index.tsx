import { useState, useEffect, useMemo, useRef } from 'react'
import { Building2, FolderGit2, FolderPlus, GitBranch, Github, Jira, Lock } from '@ds/desktop/icons'
import { FilterBar, RepositoryList, SectionHeader, type RepoPageHeaderFact, type RepositoryListRow } from '@ds/desktop'
import { RepoPage } from './RepoPage'
import { SweepPane } from '../../components/SweepPane'
import { useStore } from '../../store'
import { useConfig } from '../../hooks/useConfig'
import type { RepositoryConfig } from '../../../types'
import { showToast } from '../../components/Toast'
import { getProjectColorMap } from '../../utils/projectColors'
import { useT } from '../../i18n'
import { resolveJiraProject, resolveTracker } from '../../../tracker'


/**
 * THE MODAL IS ONE PAGE NOW, and the page is the repositories.
 *
 * It had eleven tabs, then seven, then six, and this is the end of that road rather
 * than another step along it. Everything that was a PREFERENCE went to the quick
 * settings sheet under the title bar and the panel it opens — the setup, the
 * notifications, the appearance, the language, the chords. Everything that was an
 * IDENTITY went to the account sheet beside it and ITS panel — who you are, which
 * organization, which connections, which Claude Code, which version.
 *
 * A repository is neither. It is a folder on this disk with a remote behind it and a
 * detail page of its own, and a list of them does not fit in a card hanging off a menu
 * the way a roster or a version number does. So it kept the window, and the window lost
 * the rail: a vertical menu of one entry is a menu that has nothing to say. The left
 * sidebar names it directly.
 *
 * WHAT WENT WITH THE RAIL, and is not coming back as a component somewhere else: the
 * repositories and organizations that unfolded under their tabs, and the account footer
 * with its sign-out. The first two answered "which of these am I looking at", which the
 * page itself answers now that it is the only page; the footer is the account sheet's
 * first card.
 */

/**
 * Whether a switch is the hop between the repository list and one repository's
 * detail. Opening a repository is opening a page, not travelling down the rail,
 * so it sweeps sideways: in from the right on the way in, back out to the right
 * on the way out. Reaching another settings tab straight from a detail is still
 * a rail move and keeps its vertical sweep.
 */
function isRepoDetailSwitch(fromKey: string, toKey: string): boolean {
  return (
    (fromKey === 'repositories' && toKey.startsWith('repo:')) ||
    (toKey === 'repositories' && fromKey.startsWith('repo:'))
  )
}

/**
 * How deep a page sits, which is the whole of what `SweepPane` needs: it compares two
 * ranks and takes the SIGN, so the numbers only have to be in the right order.
 *
 * Declared at module scope because `SweepPane` reads it during render — a fresh closure
 * on every render would be a new prop each time, which is what `pages/Tasks/index.tsx`
 * and `pages/Plans/index.tsx` both note where they declare theirs.
 */
function pageDepth(pageKey: string): number {
  return pageKey.startsWith('repo:') ? 1 : 0
}

/** Hash route within Settings. `repo` is a sub-page of the Repositories tab. */
interface SettingsRoute {
  page: string
  params: { name?: string }
}

function WelcomePage({ route }: { route: SettingsRoute }) {
  const { config, terminals } = useStore()
  const { addRepository } = useConfig()
  const orgs = useStore((s) => s.orgs)
  const t = useT()

  // Two pages and not seven: the list, and one repository's detail under `#/repo/<name>`.
  const isRepoRoute = route.page === 'repo'

  /**
   * What the content pane is currently showing. Used as its React key, so moving
   * between the list and a repository — or between two repositories — remounts the pane
   * and plays the sweep. Without the key React would reuse the same element and the new
   * page would simply appear.
   */
  const contentKey = isRepoRoute ? `repo:${route.params.name ?? ''}` : 'repositories'

  // A page opens at its top. The pane is the scroll container and it survives
  // the switch, so without this the next page inherits the previous page's
  // offset — a short one can open already scrolled past its own heading.
  const contentScrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    contentScrollRef.current?.scrollTo({ top: 0 })
  }, [contentKey])

  // The branch each local clone has checked out, read once per list of repositories.
  const [branches, setBranches] = useState<Record<string, string>>({})
  const [query, setQuery] = useState('')
  // '' for every scope, 'personal', or an organization's id.
  const [scope, setScope] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const repos = Object.entries(config?.repositories || {})
  const projectNames = repos.map(([name]) => name)

  // One section per organization, plus a personal one. Every org the user
  // belongs to is listed at once — there is no active org to narrow to. A team
  // repo the user has not bound to a local folder yet (needsLocalPath) stays
  // visible: that is how you discover a colleague's repo and point it at your
  // own clone.
  const personalRepos = useMemo(() => repos.filter(([, r]) => !r.orgId), [repos])
  /**
   * The team sections: the organizations `useOrgList` hydrated, in its order, and then
   * any org a REPOSITORY names that the list does not hold.
   *
   * That tail is the whole point. This used to render `orgs.map(...)` and nothing else,
   * so a repository whose org was missing from the list had no section to sit in and
   * simply was not drawn — the page showed the personal repos and swallowed every team
   * one. And `orgs` is missing far more often than it looks: it lands asynchronously
   * from the cloud, it stays empty when that read fails or the user is offline, and it
   * never holds an org the user has since left while a local repo still points at it.
   * Grouping by what the repositories themselves say, with `orgs` supplying only names
   * and order, means a repo can lose its heading but never its row.
   */
  const orgSections = useMemo(() => {
    const byOrg = new Map<string, typeof repos>()
    for (const org of orgs) byOrg.set(org.id, [])
    for (const entry of repos) {
      const orgId = entry[1].orgId
      if (!orgId) continue
      byOrg.set(orgId, [...(byOrg.get(orgId) ?? []), entry])
    }
    const names = new Map(orgs.map((org) => [org.id, org.name]))
    return [...byOrg].map(([id, orgRepos]) => ({
      id,
      name: names.get(id) ?? t('settings.repos.otherOrg'),
      repos: orgRepos,
    }))
  }, [repos, orgs, t])

  const colorMap = useMemo(
    () => getProjectColorMap(projectNames, config?.repositories),
    [projectNames, config?.repositories]
  )

  // Count active agents per repo
  const agentCountByRepo = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const terminal of terminals) {
      for (const repoPath of terminal.repositories || []) {
        for (const [name, repo] of repos) {
          // Guard the empty path: ''.startsWith() matches everything, which would
          // credit every agent to every repo with no local folder bound.
          if (repo.path && repoPath.startsWith(repo.path)) {
            counts[name] = (counts[name] || 0) + 1
          }
        }
      }
    }
    return counts
  }, [terminals, repos])

  // Who each repository belongs to, worded: the scope column and the scope picker say the same.
  const scopeOf = (repo: RepositoryConfig): string =>
    repo.orgId ? orgSections.find((section) => section.id === repo.orgId)?.name ?? t('settings.repos.otherOrg') : t('settings.repos.scope.personal')

  /**
   * Where its tickets live, as the column's logos. `ask` with both sides configured shows
   * both: the list shows what is there, which one wins is the detail page's question.
   */
  const trackersOf = (repo: RepositoryConfig): NonNullable<RepositoryListRow['trackers']> => {
    const jiraKey = resolveJiraProject(repo)
    const github = { tracker: 'github' as const, label: 'GitHub' }
    const jira = { tracker: 'jira' as const, label: jiraKey || 'Jira' }
    const tracker = resolveTracker(repo)
    if (tracker === 'github') return [github]
    if (tracker === 'jira') return [jira]
    const hasJira = Boolean(jiraKey || repo.jira?.siteUrl || repo.issues?.jiraUrl)
    const hasGitHub = /github\.com/i.test(repo.remoteUrl || repo.issues?.githubIssuesUrl || '')
    return [...(hasGitHub ? [github] : []), ...(hasJira ? [jira] : [])]
  }

  /** The same facts as the list's row, for the top of the repository's own page. */
  const repoFacts = (name: string, repo: RepositoryConfig): RepoPageHeaderFact[] => [
    { id: 'scope', label: scopeOf(repo), icon: repo.orgId ? Building2 : Lock },
    ...(branches[name] ? [{ id: 'branch', label: branches[name], icon: GitBranch }] : []),
    ...trackersOf(repo).map(({ tracker, label }) => ({ id: tracker, label, icon: tracker === 'jira' ? Jira : Github })),
  ]
  const openRepo = isRepoRoute ? config?.repositories?.[route.params.name ?? ''] : undefined

  // One line of the table, as `RepositoryList`'s row.
  const repoRow = ([name, repo]: [string, RepositoryConfig]): RepositoryListRow => {
    const count = agentCountByRepo[name] || 0
    return {
      id: name,
      name,
      ...(colorMap[name] ? { color: colorMap[name] } : {}),
      ...(repo.needsLocalPath ? { missingPath: t('settings.repos.noLocalFolder') } : { path: repo.path }),
      scope: scopeOf(repo),
      ...(branches[name] ? { branch: branches[name] } : {}),
      trackers: trackersOf(repo),
      // Worded here, where the catalogue is: the plural rule is the app's.
      sessions: {
        count,
        label: count === 0
          ? t('settings.repos.agents.none')
          : t(count > 1 ? 'settings.repos.agents.other' : 'settings.repos.agents.one', { count }),
      },
    }
  }

  // The personal repositories first, then each organization's, in the order it is listed.
  const ordered = [...personalRepos, ...orgSections.flatMap((section) => section.repos)]
  const needle = query.trim().toLowerCase()
  const visible = ordered.filter(([name, repo]) => {
    if (scope === 'personal' && repo.orgId) return false
    if (scope && scope !== 'personal' && repo.orgId !== scope) return false
    return !needle || name.toLowerCase().includes(needle) || (repo.path || '').toLowerCase().includes(needle)
  })
  const scopeOptions = [
    { value: 'personal', label: t('settings.repos.scope.personal'), icon: Lock },
    ...orgSections.map((section) => ({ value: section.id, label: section.name, icon: Building2 })),
  ]

  // The branch of every bound clone. Read in one pass, and again when the list changes.
  useEffect(() => {
    let cancelled = false
    const list = Object.entries(config?.repositories || {}).filter(([, repo]) => repo.path && !repo.needsLocalPath)
    void Promise.all(list.map(async ([name, repo]) => {
      try {
        const status = await window.electronAPI.config.getGitStatus(repo.path)
        return [name, status?.branch || ''] as const
      } catch {
        return [name, ''] as const
      }
    })).then((entries) => {
      if (!cancelled) setBranches(Object.fromEntries(entries.filter(([, branch]) => branch)))
    })
    return () => { cancelled = true }
  }, [config?.repositories])

  const handleOpenProject = async () => {
    if (isAdding) return

    const folderPath = await window.electronAPI.dialog.openFolder()
    if (!folderPath) return

    const folderName = folderPath.split('/').pop() || ''
    const repoName = folderName.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase()

    if (!repoName) {
      showToast(t('toast.invalidFolderName'), 'error')
      return
    }

    if (config?.repositories?.[repoName]) {
      showToast(t('toast.repoExists', { name: repoName }), 'error')
      return
    }

    setIsAdding(true)
    try {
      const result = await addRepository(repoName, folderPath, [])

      if (result.warning) {
        showToast(t('toast.repoAddedWarning', { name: repoName, warning: result.warning }), 'warning')
      } else {
        showToast(t('toast.repoAdded', { name: repoName }))
      }

      window.location.hash = `#/repo/${encodeURIComponent(repoName)}`
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('toast.repoAddFailed'), 'error')
    } finally {
      setIsAdding(false)
    }
  }

  return (
    <div className="h-full">
      {/* THE WHOLE WINDOW, where it used to be the half beside the rail.

          NO PADDING ON THE PANE — it is on the SWEEP LAYERS below, which is
          `pages/Plans/index.tsx`'s arrangement and it is load-bearing for the sideways
          sweep. A scrolling box clips at its padding box, so a page inset 24px from the
          pane's edge has nowhere to travel: sliding it 24px left puts its first column
          of pixels exactly on the clip edge, and the row you are leaving loses its left
          side for the length of the animation. Padding on the LAYER instead means the
          24px that leaves the box is the layer's own empty inset, and the content
          arrives and departs whole. */}
      {/* A SIZE CONTAINER while a repository is open: `RailPage` reads this pane's height. */}
      <div ref={contentScrollRef} className={`h-full overflow-y-auto ${isRepoRoute ? '[container-type:size]' : ''}`}>
        <SweepPane
          pageKey={contentKey}
          // `depth` AND NOT A CONSTANT, which is what this was — and the constant was
          // the bug. `SweepPane` reads the SIGN of the gap between two ranks to decide
          // which way a switch travels; with every page ranked 0 the gap is always 0,
          // never negative, so no switch here was ever a switch BACK. Opening a
          // repository and leaving it both played `sweep-*-left`, and the return
          // repeated the arrival instead of undoing it.
          //
          // The rail is gone, so there is no longer a menu order to read this off —
          // but there is still a DEPTH, and depth is all the sign needs: the list is
          // the surface and a repository is one page under it. Going down sweeps left,
          // coming back up sweeps right, which is what the comment at the top of this
          // file already promised.
          order={pageDepth}
          horizontal={isRepoDetailSwitch}
          scrollRef={contentScrollRef}
          // No cap and no inset here: the two pages want different ones. A repository's
          // rail runs to the pane's edge; the list brings its own, below.
          className="w-full"
        >

      {/* One repository, under `#/repo/<name>` — the window's only sub-page. */}
      {isRepoRoute && (
        <RepoPage
          repoName={route.params.name || ''}
          paneRef={contentScrollRef}
          facts={openRepo ? repoFacts(route.params.name || '', openRepo) : []}
        />
      )}

      {/* The repository list — the whole of this window, the detail above excepted. The
          drawing is `RepositoryList`'s; what each row says is worked out here. */}
      {!isRepoRoute && (
        // The Plans page's column: heading, bar and list in one `gap-3`, so the two lists
        // of the window stand at the same distances.
        // CAPPED AND CENTRED: a row would otherwise run the full width of a maximised
        // window, its name at one end and its sessions at the other. The inset is on this
        // box, inside the layer that travels, for the reason above.
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 p-6">
          <SectionHeader
            icon={FolderGit2}
            title={t('settings.repos.title')}
            {...(config ? { count: repos.length } : {})}
            actions={[{
              id: 'add',
              label: isAdding ? t('settings.repos.adding') : t('settings.repos.add'),
              icon: FolderPlus,
              busy: isAdding,
              onClick: handleOpenProject,
            }]}
            spacing="none"
          />

          {repos.length > 0 && (
            <FilterBar
              size="lg"
              paneRef={contentScrollRef}
              search={{
                value: query,
                onChange: setQuery,
                placeholder: t('settings.repos.filter.search'),
                clearLabel: t('settings.repos.filter.clearSearch'),
              }}
              // Offered only when there is a choice: with no organization, every repository
              // is personal and the picker could only narrow the list to itself.
              // BEFORE the search box, where the Plans page puts its status picker.
              before={orgSections.length > 0 ? [{
                kind: 'select',
                id: 'scope',
                value: scope,
                options: scopeOptions,
                onChange: setScope,
                placeholder: t('settings.repos.filter.allScopes'),
                clearLabel: t('settings.repos.filter.allScopes'),
                width: 200,
                active: Boolean(scope),
              }] : []}
              className="-mx-6 px-6"
            />
          )}

          <RepositoryList
            columns={{
              repository: t('settings.repos.column.repository'),
              scope: t('settings.repos.column.scope'),
              branch: t('settings.repos.column.branch'),
              tracker: t('settings.repos.column.tracker'),
              sessions: t('settings.repos.column.sessions'),
            }}
            rows={visible.map(repoRow)}
            onSelect={(name) => { window.location.hash = `#/repo/${encodeURIComponent(name)}` }}
            // The configuration not in yet: the header over lines that pulse, rather than
            // the "add your first repository" box it would otherwise read as.
            loading={!config}
            {...(repos.length === 0 ? {
              empty: { title: t('settings.repos.emptyTitle'), hint: t('settings.repos.emptyHint'), onAdd: handleOpenProject, busy: isAdding },
            } : {})}
            noMatch={t('settings.repos.noMatch')}
          />
        </div>
      )}

        </SweepPane>
      </div>
    </div>
  )
}

export function ConfigPage() {
  const [route, setRoute] = useState<{ page: string; params: { name?: string } }>({
    page: 'home',
    params: {}
  })

  useEffect(() => {
    const parseRoute = (): { page: string; params: { name?: string } } => {
      const hash = window.location.hash || '#/'

      if (hash === '#/' || hash === '#') {
        return { page: 'home', params: {} }
      }

      const repoMatch = hash.match(/^#\/repo\/(.+)$/)
      if (repoMatch) {
        return { page: 'repo', params: { name: decodeURIComponent(repoMatch[1]) } }
      }

      return { page: 'home', params: {} }
    }

    const handleHashChange = () => {
      setRoute(parseRoute())
    }

    handleHashChange()
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  return (
    <div className="h-full">
      <WelcomePage route={route} />
    </div>
  )
}
