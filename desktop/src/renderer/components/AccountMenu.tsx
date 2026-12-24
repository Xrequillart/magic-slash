import { useEffect, useState } from 'react'
import { Menu, type MenuGroup, type MenuItem } from '@ds/desktop'
import {
  Building2, CircleUserRound, Cog, Download, Info, LogOut, Plug, SquareTerminal,
} from '@ds/desktop/icons'
import { useAccountIdentity } from './SidebarAccount'
import { showToast } from './Toast'
import { useAccountUsage } from './useAccountUsage'
import { useAuth } from '../hooks/useAuth'
import { useStore } from '../store'
import { useT } from '../i18n'
import type { SettingsTab } from './SettingsModal'

/**
 * THE ACCOUNT, AS A DROPDOWN over the face at the foot of the left sidebar, or under the
 * label at the end of the title bar while that sidebar is folded away.
 *
 * It was a second `ControlCenter` — a frosted sheet of cards hanging from the same
 * corner as the quick settings sheet the bar had then. Two sheets from one bar was one
 * sheet too many: switches are CONTROLS, things you turn on and off without leaving what
 * you are doing, and an account is a set of DESTINATIONS. A destination does not want a
 * tile, it wants a row and a modal at the end of it, which is what every account menu in
 * every application has been for thirty years.
 *
 * THE FIRST TWO LINES ARE NOT ROWS. The face, the name and the address are the menu's
 * header: they say whose menu this is and nothing happens when they are pressed.
 *
 * THEN THE CLAUDE ACCOUNT'S GAUGES, which stood at the foot of the left sidebar.
 *
 * THEN THE DESTINATIONS, every one of them a page of the settings window — the row
 * picks which one it opens on. Settings is the odd one by name only: it opens the same
 * window on Application, the page ⌘, also opens it on, and sits
 * between Claude Code and About because that is where it belongs by subject. The rail
 * inside the window reaches the other pages from there.
 *
 * THEN THE TWO THAT ARE NOT DESTINATIONS AT ALL, under their own rule. The version line,
 * with a button that checks for updates: it ACTS IN PLACE, spins and the menu stays down,
 * because an answer that arrived after the menu had dismissed itself would be an answer to
 * a question the reader can no longer see they asked. The answer is written on the line
 * itself. Then signing out, drawn as the dangerous row it is.
 *
 * THE ID OF EVERY DESTINATION ROW IS ITS TAB, which is why the switch below is a cast
 * and not a table: `SettingsTab` is the union, the rows are built from it, and a row
 * that did not correspond to a tab could not be added without `tsc` noticing.
 */

/** The rows that open the modal. The id IS the tab — see the note above. */
const DESTINATIONS: { tab: SettingsTab; icon: MenuItem['icon']; labelKey: Parameters<ReturnType<typeof useT>>[0] }[] = [
  { tab: 'account', icon: CircleUserRound, labelKey: 'settings.tab.account' },
  { tab: 'organization', icon: Building2, labelKey: 'settings.tab.organization' },
  { tab: 'connections', icon: Plug, labelKey: 'settings.tab.connections' },
  { tab: 'claude-code', icon: SquareTerminal, labelKey: 'settings.tab.claudeCode' },
  { tab: 'about', icon: Info, labelKey: 'settings.tab.about' },
]

/** Where Settings sits in that run — after Claude Code, before About. */
const SETTINGS_AFTER: SettingsTab = 'claude-code'

const APP_SETTINGS = 'app-settings'
const CHECK_UPDATES = 'check-updates'
const SIGN_OUT = 'sign-out'

export function AccountMenu({ anchor }: { anchor: HTMLElement | null }) {
  const t = useT()
  const { status, logout } = useAuth()
  const { name, avatar } = useAccountIdentity()
  const open = useStore((s) => s.accountMenuOpen)
  const setOpen = useStore((s) => s.setAccountMenuOpen)
  const setSettingsTab = useStore((s) => s.setSettingsTab)
  const usageEnabled = useStore((s) => s.config?.usageCardEnabled !== false)
  const usage = useAccountUsage({ enabled: usageEnabled, visible: open })
  // The wait on the update check, and nothing else — a row that spins is the whole of
  // what this component has to remember between the press and the answer.
  const [checking, setChecking] = useState(false)
  // "Up to date", once a check has said so, until the menu goes away.
  const [upToDate, setUpToDate] = useState(false)
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    window.electronAPI.updater.getVersion().then(setVersion).catch(() => undefined)
  }, [])
  useEffect(() => {
    if (!open) setUpToDate(false)
  }, [open])
  // Cleared by hand on sign-out rather than by `useOrg().refresh()`, which is what this
  // used to call. That hook fetches the roster — and every org's members and invitations
  // — on MOUNT, and this menu is mounted for the whole session whether or not anybody
  // opens it. Signing out has exactly one thing to say about organizations anyway: there
  // are none now.
  const setOrgs = useStore((s) => s.setOrgs)
  const setActiveOrg = useStore((s) => s.setActiveOrg)

  const destinations: MenuItem[] = DESTINATIONS.flatMap(({ tab, icon, labelKey }) => {
    const row: MenuItem = { id: tab, icon, label: t(labelKey) }
    return tab === SETTINGS_AFTER
      ? [row, { id: APP_SETTINGS, icon: Cog, label: t('accountMenu.settings'), hint: '⌘,' }]
      : [row]
  })

  const groups: MenuGroup[] = [
    { items: destinations },
    {
      status: {
        title: version ? t('accountMenu.version', { version }) : 'Magic Slash',
        subtitle: checking ? t('accountMenu.checking') : upToDate ? t('accountMenu.upToDate') : undefined,
        action: {
          id: CHECK_UPDATES,
          icon: Download,
          label: t('accountMenu.check'),
          loading: checking,
          // The menu stays down: the answer lands on this line, and a menu that had
          // dismissed itself would have nowhere to put it.
          keepOpen: true,
        },
      },
      items: [{ id: SIGN_OUT, icon: LogOut, label: t('cloud.signOut'), tone: 'danger' }],
    },
  ]

  const handleSelect = async (item: MenuItem) => {
    if (item.id === CHECK_UPDATES) {
      /**
       * AN ACTION, AND THE ONLY ONE HERE THAT MAKES YOU WAIT.
       *
       * `check()` resolves when the server has answered, so the status read straight
       * after it is the answer rather than whatever the last check left behind. Three
       * ways it can go, and each gets its own ending:
       *
       *  * an update is there — `UpdateModal` is mounted at the app's root and has
       *    been listening on the status channel the whole time, so its splash has
       *    held the window since the check began. The menu closes behind it.
       *  * there is none — the splash leaves, and the version line says so. Silence was
       *    the first version and it reads as a button that did nothing.
       *  * it failed — the same, in red.
       */
      setChecking(true)
      setUpToDate(false)
      try {
        await window.electronAPI.updater.check()
        const status = await window.electronAPI.updater.getStatus()
        if (status.type === 'available' || status.type === 'downloading' || status.type === 'downloaded') {
          setOpen(false)
        } else if (status.type === 'error') {
          showToast(status.message || t('accountMenu.checkUpdatesFailed'), 'error')
        } else {
          setUpToDate(true)
        }
      } catch {
        showToast(t('accountMenu.checkUpdatesFailed'), 'error')
      } finally {
        setChecking(false)
      }
      return
    }
    if (item.id === APP_SETTINGS) {
      setSettingsTab('application')
      return
    }
    if (item.id === SIGN_OUT) {
      try {
        await logout()
        setOrgs([])
        setActiveOrg(null)
      } catch (error) {
        showToast(error instanceof Error ? error.message : t('accountMenu.signOutFailed'), 'error')
      }
      return
    }
    // Everything else is a destination, and its id is the tab it opens. The cast holds
    // because `DESTINATIONS` is built from the union itself.
    setSettingsTab(item.id as SettingsTab)
  }

  return (
    <Menu
      open={open}
      onClose={() => setOpen(false)}
      anchor={anchor}
      label={t('accountMenu.title')}
      header={{ title: name, subtitle: status.user?.email, avatar: { src: avatar, alt: '' } }}
      usage={usage}
      groups={groups}
      onSelect={(item) => void handleSelect(item)}
    />
  )
}

/**
 * The account's control, for whichever surface draws it: the round face at the foot of the
 * left sidebar, or the title bar's label while that sidebar is folded away (`active` says
 * which of the two is on duty).
 *
 * A HOOK AND NOT A COMPONENT: the design system draws the control, so what this hands over
 * is its arguments, with the element the menu hangs from.
 *
 * THREE STATES. Signed in, it opens the dropdown. Signed OUT with the cloud on, it is a way
 * in, and the caller renders the login screen. Cloud off entirely, there is no control.
 */
export function useAccountControl(active: boolean): {
  account: {
    label: string
    title: string
    onClick: () => void
    avatar?: { src: string | null; alt: string }
    anchorRef: (element: HTMLElement | null) => void
  } | undefined
  anchor: HTMLElement | null
  login: { open: boolean; onClose: () => void }
} {
  const t = useT()
  const { status } = useAuth()
  const { signedIn, name, avatar } = useAccountIdentity()
  const menuOpen = useStore((s) => s.accountMenuOpen)
  const setMenuOpen = useStore((s) => s.setAccountMenuOpen)
  const [loginOpen, setLoginOpen] = useState(false)
  // State and not a ref: the menu has to render again once there is something to hang from.
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)

  // THE DEBUG MENU'S WAY IN to the login screen (`UpdateOverlay`), which is otherwise only
  // reachable by signing out.
  useEffect(() => {
    if (!active) return
    const show = () => setLoginOpen(true)
    window.addEventListener('debug:login-screen', show)
    return () => window.removeEventListener('debug:login-screen', show)
  }, [active])

  const login = { open: loginOpen, onClose: () => setLoginOpen(false) }

  if (signedIn) {
    return {
      account: {
        label: name,
        title: t('titlebar.account'),
        // `alt: ''` — the name is on the plate beside the face.
        avatar: { src: avatar, alt: '' },
        anchorRef: setAnchor,
        onClick: () => setMenuOpen(!menuOpen),
      },
      anchor,
      login,
    }
  }

  if (status.enabled) {
    return {
      account: {
        label: t('sidebar.login'),
        title: t('sidebar.login'),
        anchorRef: setAnchor,
        onClick: () => setLoginOpen(true),
      },
      anchor,
      login,
    }
  }

  return { account: undefined, anchor, login }
}
