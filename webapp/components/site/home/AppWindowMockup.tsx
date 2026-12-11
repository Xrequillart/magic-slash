'use client'

import {
  ArrowRight,
  ChevronDown,
  Clock,
  Copy,
  Cpu,
  DollarSign,
  FolderGit2,
  Gauge,
  GitBranch,
  Play,
  RefreshCw,
  X,
} from 'lucide-react'
// The sidebar's own marks come from the design system's lucide rather than the site's:
// they are handed to a component on the far side of the alias, which types them against
// the copy `design-system/package.json` owns. See that folder's README, rule 1.
// Two of them are aliased: the site's own `Clock` and `FolderGit2` are already in scope
// above from the site's lucide, and these are the same glyphs from the OTHER copy — the
// one the sidebar is typed against. `RepositoryMark` is handed to two of the column's
// controls at once, the repositories row of the menu and the sort order named after the
// same thing, which is the app's own doing: one page, one mark, wherever it is named.
import {
  Activity,
  ArrowDownUp,
  Clock as SortClock,
  FolderGit2 as RepositoryMark,
  ListTodo,
  NotebookPen,
  Plus,
  Sparkles,
} from '@ds/desktop/icons'
import { AppTitleBar, Sidebar, type SidebarAgentRow } from '@ds/desktop'
import { useT } from '@/lib/i18n/useLanguage'
import { InfoSidebarPanel } from '../features/InfoSidebarMockup'
import { AppGround } from '../AppGround'

/** Nothing happens when any of the sidebar's controls is pressed. The column cannot
 *  tell the difference, which is what it means for it to be dumb. */
const noop = () => undefined

/**
 * THE WHOLE DESKTOP WINDOW, redrawn — titlebar, agent list, terminal, info panel — for
 * the band directly under the hero.
 *
 * WHY A WHOLE WINDOW WHEN `/features` DELIBERATELY DRAWS ZOOMS. The drawings on
 * `/features` each argue one row of a list, and the note at the top of
 * `features/AgentsSidebarMockup.tsx` is right that a half-drawn terminal beside a
 * faithful sidebar invites a comparison it would lose. This band argues something else:
 * that several agents run side by side in ONE window, which is a claim about the whole
 * layout and cannot be made by a crop of any part of it. So every region is drawn, and
 * every region is drawn properly — the discipline is the same, the subject is bigger.
 *
 * DRAWN AT THE APP'S OWN PIXELS AND THEN SCALED, which is `AgentsSidebarMockup`'s
 * technique and the reason this is a reproduction rather than an illustration: the
 * sidebar is 230px because the app's is, the panel is 500px because the app's is, the
 * titlebar is `h-10` and the terminal ground is `p-2`. Not one of those may be nudged to
 * make the page fit — the callers apply a uniform `scale` instead, so the proportions
 * survive exactly and only the viewing distance changes.
 *
 * THERE ARE TWO CALLERS NOW, at two viewing distances, and neither one is in this file's
 * business: `desktop/DesktopContent.tsx` shows the window at up to 0.85 on the page about
 * the app, and `home/AppSection.tsx` at up to 0.425 beside a paragraph on the homepage.
 * Each owns its own table of scale rungs, derived from the column it has to fit — which is
 * exactly why the drawing states the app's pixels and nothing else.
 *
 * ── TYPE: THE APP'S OWN FAMILY, AT THE APP'S OWN WEIGHTS ──────────────────────────
 *
 * `font-display` ON THE WHOLE WINDOW, and that is a FIX rather than a preference. This
 * drawing wore `font-sans`, which in the APP's config is Cera Pro
 * (`desktop/tailwind.config.cjs:80`, and `index.css:99` sets the same family on `body`) —
 * but on this site `font-sans` is AVENIR and `font-display` is the handle on Cera Pro
 * (`tailwind.config.ts` `fontFamily`). Copying the app's class therefore changed the
 * family, and because `app/globals.css` serves Avenir at 400 and 900 ONLY, it changed
 * every weight with it: CSS weight matching sent each `font-medium` (500) DOWN to Avenir
 * Book 400 and each `font-semibold` (600) UP to Avenir Black 900. The window read thin,
 * with a few labels shouting — which is what the product owner saw.
 *
 * THE FAMILY IS THE WHOLE FIX, because neither the app nor this site ships a Cera Pro
 * REGULAR: both declare 300 / 500 / 700 / 900 upright plus two italics, off the same six
 * `.otf` files (`desktop/src/renderer/index.css:6-47`, `app/globals.css:34-78`). So an
 * unweighted 400 resolves to the MEDIUM face in the app and here alike, by the same rule
 * on the same faces, and a `font-semibold` 600 — which neither declares — resolves to
 * Bold 700 in both. Nothing below had to be bolded to compensate for the family, and
 * nothing below should be.
 *
 * WEIGHT BY WEIGHT, read off the source rather than judged by eye. `font-medium`: the
 * four top actions and the agent rows (Sidebar.tsx:267, :82), the attention banner
 * (Sidebar.tsx:46), the repository name and the two branch labels
 * (RepositoryCard.tsx:74, :122, :135), the Uncommitted and Commits headings
 * (RepositoryCard.tsx:160, :227), the model pill, the context percent and the cost
 * (UsageCard.tsx:110, :135, :160), the status pill (StatusPill.tsx:99).
 * `font-semibold`: the ticket id (TicketHeader.tsx:43), the ticket title
 * (AgentIdentityFields.tsx:65), the two usage percentages (SidebarUsageCard.tsx:46) and
 * the three dashed controls of the repository card (RepositoryCard.tsx:82, :91,
 * ScriptsDropdown.tsx:161).
 *
 * EVERYTHING ELSE SETS NO WEIGHT IN THE APP, so it sets none here: the titlebar's agent
 * title and its Archive pill (`AppTitleBar.tsx`), the AGENTS label
 * (Sidebar.tsx:326), the usage card's own labels and
 * reset countdowns (SidebarUsageCard.tsx:40-44), the file and commit rows
 * (RepositoryCard.tsx:207, :237), the ticket description (AgentIdentityFields.tsx:114),
 * the session heading and the duration (UsageCard.tsx:99, :167) and the add-repository
 * box (AgentInfoSidebar.tsx:539). Those are 400 — the Medium face, by the matching above
 * — and they are the app being even, not oversights waiting to be bolded.
 *
 * ── WHAT IS REPRODUCED, BAND BY BAND ──────────────────────────────────────────────
 *
 *   1. THE TITLEBAR — and this one is not a reproduction any more either. It IS the
 *      app's `AppTitleBar`, imported from `@ds/desktop`, handed the state the rest of
 *      this window shows: both panels out, one agent, its title in the middle, the
 *      Archive pill that closes it, the status button, and the account at the far right.
 *      The 64px gutter, the toggles and every padding come from the component.
 *
 *      IT HAD ALREADY DRIFTED, which is the argument for the swap in one line. The two
 *      sidebar toggles were custom vectors copied out of `TitleBar.tsx` path for path —
 *      a panel with three rules down one edge — and the app now draws lucide's
 *      `PanelLeftOpen`/`PanelLeftClose` pair instead. A copy cannot follow a change it
 *      is not told about.
 *
 *      THE THREE LIGHTS ARE DRAWN HERE AND ARE NOT IN THE APP, which is the one place
 *      this window has to add something rather than copy it: macOS draws them, so the
 *      app's markup only leaves the 64px hole. A web page has no native chrome to fill
 *      it, and an empty notch top-left reads as a rendering fault. So the lights are
 *      drawn INSIDE that gutter at their real geometry — 12px discs on a 20px pitch from
 *      x=16 — and the component's own spacer keeps every other element where it is.
 *
 *   2. THE LEFT SIDEBAR — and this one is not a reproduction any more. It IS the app's
 *      `Sidebar`, imported from `@ds/desktop`, handed a fixture: the menu, five agents,
 *      two rate limits and a build number. Every padding, every tint, the 230px width
 *      and the rule that an idle agent draws no glyph come from the component rather
 *      than from a copy of it that has to be kept in step.
 *
 *      IT WAS NINETY LINES OF COPY, and they had drifted: a `Team` row the app replaced
 *      with `Plans`, and a version four releases behind. `features/AgentsSidebarMockup`
 *      made the same swap for the same reason. What the two still own is the
 *      PHOTOGRAPHY — the crop, the scale, the plate — and nothing about the app.
 *
 *      `AppGround` with `paint={false}` is what lets a component from the desktop half
 *      resolve its `--c-*` tokens inside a window this file already painted.
 *
 *      THE FOOTER IS HERE, unlike the `/features` zoom which cuts it: the real
 *      `UsageClaudeCodeCard` with the account's two limits.
 *
 *   3. THE TERMINAL — `TerminalView.tsx`. `w-full h-full bg-surface-sunken p-2`
 *      (TerminalView.tsx:394), 8px of uniform padding and xterm transparent on top of it,
 *      at `'Hack', monospace` 14px with `lineHeight: 1.0` (TerminalView.tsx:154-156).
 *      Hack is bundled with the app and not with this site, so the stack here is the
 *      generic monospace one the app itself falls back to.
 *
 *      NO TAB BAR AND NO HEADER ABOVE IT. There is nothing between the titlebar and the
 *      terminal in this app — everything contextual lives in the right panel — and a
 *      drawn tab strip would be the single most misleading thing this window could show.
 *
 *      AND IT HOLDS AN EMPTY CLAUDE CODE, at the product owner's request. It held a
 *      46-line `/magic:start PAY-318` transcript before, and a transcript is a claim
 *      about what one agent DID; this band's claim is about the window, and a session
 *      waiting for its first prompt makes it without asking the reader to read a log.
 *      `WELCOME` below is what the three banner lines are grounded on.
 *
 *      EVERYTHING INSIDE IT IS STILL CLAUDE CODE'S OWN OUTPUT, which is the distinction
 *      the whole band rests on. The banner, the boxed composer and the `⏵⏵ accept edits
 *      on` mode line are printed by Claude Code into the pty — the app draws NONE of
 *      them, and it never draws an input of its own. So they are drawn as terminal text
 *      in the monospace stack and in the colours the dark theme hands xterm
 *      (`desktop/src/themes.ts`), never as app chrome. See `ANSI` below.
 *
 *   4. THE RIGHT PANEL — `AgentInfoSidebar.tsx` at its `DEFAULT_WIDTH` of 500, a `p-4
 *      space-y-4` column in Cera Pro (AgentInfoSidebar.tsx:445), holding
 *      `agent-info-sidebar/UsageCard.tsx`, `TicketHeader.tsx`, `RepositoryCard.tsx` and
 *      the dashed add-repository box (AgentInfoSidebar.tsx:537-540), in that order.
 *
 *      THE REPOSITORY CARD'S ACTION ROW IS ALL FOUR OF ITS CONTROLS, Scripts included —
 *      `ScriptsDropdown`, then VSCode, then GitHub, then the remove X
 *      (RepositoryCard.tsx:77-105). Scripts reads FIRST because that is where the app
 *      puts it, and it is the only one of the four that is a dropdown: see 4c for its
 *      closed state.
 *
 *      AND IT HAS NO HEADER, which is worth stating because every earlier version of this
 *      panel did. There is no title, no agent name and no close X at the top of it: the
 *      close action moved to the titlebar precisely because it belongs to the agent and
 *      not to a panel that may be collapsed (see the note in TitleBar.tsx).
 *
 * ── WHAT IS DELIBERATELY NOT DRAWN ────────────────────────────────────────────────
 *
 * NO DIVIDERS AND NO BORDERS between the four regions. The app's window is transparent
 * with native vibrancy and every region paints the same `surface-sunken`
 * (`rgba(0,0,0,0.3)`), so nothing separates them but the change of content. A hairline
 * between the sidebar and the terminal is the first thing a person drawing this from
 * memory adds, and the app has never had one.
 *
 * NO SPLIT-VIEW TOGGLE in the titlebar: it is conditional in the app and is not showing
 * for a single coding agent on a window this wide, so `AppTitleBar` is handed no switch
 * at all. (There was a coder/planner switch beside it once; the product removed it.)
 * NO "NOTIFICATIONS OFF" NOTICE before the account either: the bar carries that
 * plate only while they ARE off, and this window is drawn with the app working normally.
 *
 * THE STATUS BUTTON IS DRAWN, AND WITH ITS BADGE, at the product owner's request: one
 * thing to fix, in orange on its corner. It used to be left out, the bar handed no
 * `settings` at all, because a plain button said nothing a visitor needed. With the badge
 * it says something the product does: the app checks the machine in the background and
 * shows a problem on the bar before anyone opens the panel (#379). The count is the app's
 * own `statusPanelModel` rule, drawn at 1 because a disconnected Atlassian is the case it
 * was built for.
 * NO PANE CHIP on the agents header — it stays mounted at `opacity-0` outside split
 * mode, so it is invisible in the state drawn here.
 *
 * NO PR CARD on the repository card: the agent has opened no pull request yet, which is
 * what `in progress` means, and `PRWatchCard.tsx` renders nothing without one. NO
 * RUNNING-SCRIPTS STRIP under the action row either (`RunningScripts.tsx`, mounted at
 * RepositoryCard.tsx:110) — nothing is running. The SCRIPTS TRIGGER itself IS drawn: the
 * product owner asked for it, and it belongs in the drawing on its own merits, because it
 * is a permanent control of the card rather than a state the card can be caught without.
 *
 * IDLE DRAWS NOTHING. `AgentStateBadge.tsx` returns `null` for it, so the fifth agent in
 * the list below has an empty glyph slot — that is the app being quiet, not a gap.
 *
 * ── COLOUR ────────────────────────────────────────────────────────────────────────
 *
 * The app runs its theme off CSS variables and every theme it ships is dark; this site
 * has one light palette. The translation is the one the `/features` reproductions use,
 * through the tokens declared for them in `tailwind.config.ts`: `appbg` for the window
 * ground, the white-alpha ramp for `surface` / `surface-subtle` / `surface-strong`,
 * `bg-black/30` for `surface-sunken`, `appink` / `appink-icon` / `appink-muted` for the
 * three inks, `appline` for `border`, and the declared status tones for the rest.
 *
 * ONE THING IS MORE FAITHFUL HERE THAN ON `/features`: the `waiting` state keeps its own
 * `orange`. `AgentsSidebarMockup` substitutes `yellow` because orange was not a declared
 * token when it was written; it is one now (declared for the context gauge), so there is
 * no substitution left to make and this drawing does not make one.
 *
 * `aria-hidden`, and the whole window: it is a drawing, and a button that cannot be
 * pressed should be announced to nobody. Every string in it is either the app's own
 * chrome — which the catalogues already hold — or product log output, which stays an
 * English literal for the reason the retired `AppMockup.tsx` gave: it is what the real
 * product prints, and the real product prints English.
 */

/**
 * THE WINDOW'S OWN GEOMETRY. 800 tall is the app's default height; 1280 wide is a real
 * window rather than the 1200 default, and it is the one number here chosen for the page.
 *
 * The two side columns are FIXED at any width — 230 and 500, neither resizable — so the
 * window's width is spent entirely on the terminal between them. At the 1200 default that
 * leaves 470px, which is narrower than anyone actually works in and would have wrapped
 * Claude Code's own output in a way the real thing does not. 1280 leaves 550, and the
 * only thing that differs from the default is the middle column's share.
 */
const WINDOW = { width: 1280, height: 800 } as const

/**
 * THE AGENT ON SCREEN, and the same invented project every other drawing on this site
 * uses: PAY-318, the invoice VAT ticket the Tasks list shows and the Agents sidebar runs.
 * The titlebar prints `metadata.title`, which is this string, so the two agree by
 * construction rather than by anyone remembering to keep them in step.
 */
const AGENT_TITLE = 'PAY-318 · invoice VAT'

/**
 * WHOSE WINDOW THIS IS, and it is named in two places at once now: the title bar's
 * account, at the far right, and the usage card at the foot of the sidebar, whose two
 * rate limits belong to that same person. A constant rather than the string twice —
 * two literals is one rename away from a window signed by two different people.
 */
const ACCOUNT_NAME = 'Camille'

/**
 * The list, newest first — `useOrderedTerminals`' default, so a row stays where the user
 * last saw it. Five agents in four different states, one of them idle, which is what the
 * band is actually claiming: several of these run at once, each in its own worktree.
 *
 * The names are what the app shows — an agent's title, or the ticket it was started on —
 * so they are literals on the same invented project as the rest of the site.
 */
const AGENTS: SidebarAgentRow[] = [
  { id: '1', name: AGENT_TITLE, state: 'working', active: true },
  { id: '2', name: '#409 · rate limits', state: 'working' },
  { id: '3', name: 'PAY-311 · card change', state: 'waiting' },
  { id: '4', name: '#404 · empty basket', state: 'completed' },
  { id: '5', name: 'PAY-296 · dunning emails', state: 'idle' },
]

/**
 * The two account rate limits the left sidebar's usage card shows. The thresholds are
 * `LimitGauge.tsx`'s own — green below 65%, orange from 65, red from 85 — and they are
 * passed to the card rather than baked into it, because a percentage means different
 * things on different gauges. The session gauge is on the far side of the first one
 * here, so the card is caught having changed colour.
 */
const SESSION_PCT = 72
const WEEKLY_PCT = 38

/**
 * THE SIXTEEN COLOURS, or the nine of them this session uses.
 *
 * `themes.ts`'s dark `terminal` block is what xterm is handed, and every value in it is
 * already a token of this site's palette — which is not a coincidence: both come from the
 * same Tailwind-derived scale. So the mapping is exact rather than approximate, and it is
 * written out here so a future edit reaches for a NAME instead of guessing:
 *
 *   foreground  #ffffff  →  text-white
 *   brightBlack #a1a1aa  →  text-appink        (a tool's result, a dimmed label)
 *   green       #22c55e  →  text-green
 *   yellow      #eab308  →  text-yellow
 *   red         #ef4444  →  text-red
 *   blue        #6366f1  →  text-accent
 *   brightBlue  #818cf8  →  text-accent-hover
 *   magenta     #a855f7  →  text-purple        (Claude Code's own spinner glyph)
 *   brightCyan  #22d3ee  →  text-cyan
 *
 * `cyan` (#06b6d4) is the one slot with no token of this site, and nothing below reaches
 * for it: an approximation inside a palette this exact would be worse than not using the
 * colour at all.
 *
 * AND ONE COLOUR HERE IS NOT ONE OF THE SIXTEEN, which is worth saying out loud rather
 * than leaving as the exception nobody documented: Claude Code prints its welcome mark in
 * its own brand orange as a truecolour escape, which bypasses the palette xterm was
 * handed entirely. So `logo` is the declared `orange` (#f97316, declared for the app's
 * context gauge) — the nearest token this site has, named rather than pasted, and the
 * only line in the terminal whose colour did not come out of `themes.ts`.
 *
 * The object holds the four slots this empty session actually uses. The table above is
 * the whole mapping, so the next line added here reaches for a NAME instead of guessing.
 */
const ANSI = {
  fg: 'text-white',
  dim: 'text-appink',
  blue: 'text-accent',
  logo: 'text-orange',
} as const

/**
 * THE FRESH SESSION'S BANNER — Claude Code's own three lines: the block mark on the left,
 * and the build, the model and the working directory beside it.
 *
 * GROUNDED RATHER THAN INVENTED, as far as this repository can ground it. Nothing in the
 * tree captures the welcome output — not `skills/`, not the evals, not a fixture under
 * `desktop/` — so the SHAPE here is the canonical banner, and every VALUE in it is read
 * off something that is:
 *
 *   • `v2.1.223` is the build this repository last measured a live TUI against —
 *     `desktop/src/main/questions/answer-keys.ts:51`, which captured a multiSelect
 *     question off it on 2026-08-06. A version invented here would be the one number on
 *     the page nobody could check.
 *   • `Fable 5.1` is the model the panel's own pill shows two columns to the right, so
 *     the terminal and the panel agree by construction rather than by anyone remembering
 *     to keep them in step — the same call `AGENT_TITLE` makes for the titlebar.
 *   • THE DIRECTORY IS THE WORKTREE, not the repository. `magic-start` and
 *     `magic-continue` both create `../${REPO_NAME}-$TICKET_ID`
 *     (`skills/magic-start/SKILL.md:404`), which beside a card titled `magic-pay` is
 *     `magic-pay-PAY-318` — the exact shape `ScriptsDropdown.tsx`'s own header note calls
 *     out. An agent's terminal opens in its worktree, so that is what the banner prints.
 *
 * AN EMPTY SESSION ON A BRANCH THAT ALREADY HAS COMMITS IS COHERENT, and worth saying
 * before it reads as a contradiction with the panel: the repository card reads GIT, which
 * has the branch and its three commits whatever the terminal holds. A window reopened on
 * an existing worktree — `/magic:continue`'s whole job — looks exactly like this.
 *
 * EVERY LINE UNDER ~60 CHARACTERS, which is the same constraint the retired transcript
 * carried: the terminal is 550px less 8px of padding, and at 14px monospace that is ~63
 * columns. The longest line here is the directory, at 47.
 *
 * THE MARK'S THREE ROWS ARE PADDED TO 11 COLUMNS each, so the text beside them lands on
 * one axis. Padding inside the coloured span rather than a second element: the mark and
 * the line it heads are one printed line in the pty, and `whitespace-pre` on the terminal
 * is what keeps the spaces.
 */
const WELCOME = {
  logo: [' ▐▛███▜▌   ', '▝▜█████▛▘  ', '  ▘▘ ▝▝    '],
  version: 'Claude Code v2.1.223',
  model: 'Fable 5.1 · Claude Max',
  cwd: '/Users/camille/dev/magic-pay-PAY-318',
} as const

/**
 * The hint the empty composer carries, which Claude Code prints greyed where the first
 * character will go.
 *
 * A TASK IN PLAIN LANGUAGE, AND NOT A SLASH COMMAND, which is the correction worth
 * recording. This read `Try "/magic:continue PAY-318"` first, chosen to match the state
 * the rest of the window is in — and it was wrong twice over. Claude Code's own hints
 * are natural-language tasks, so a slash command there is this drawing inventing a
 * placeholder the product does not print; and a showcase shot whose one editable field
 * tells the reader to type a command they have never seen sells the command instead of
 * the work. A sentence a person would actually say needs no glossary.
 *
 * IT IS THE TICKET IN THE PANEL, said out loud: `site.infoSidebar.ticketTitle` is "VAT
 * rounded twice on the PDF invoice", and this is what you would ask for about it. The two
 * halves of the window therefore describe one job rather than two, which is the whole
 * reason the panel and the terminal sit side by side in the real app.
 *
 * A LITERAL, not a catalogue key — it is product output, and the product prints English.
 * 45 characters, inside the ~60 the terminal's 550px affords at 14px monospace.
 */
const COMPOSER_HINT = 'Try "round the VAT once, on the invoice total"'

/**
 * The three macOS window buttons, at their real geometry inside the app's own 64px gutter:
 * 12px discs on a 20px pitch, the first at x=16, vertically centred in the 40px bar.
 *
 * ABSOLUTE, so they cost the titlebar's flex row nothing: the `w-16` spacer beside them is
 * the app's, and the toggle after it has to land exactly where the app puts it. Their three
 * colours are declared in `tailwind.config.ts` under `macos`, beside the notification
 * banner's — somebody else's UI, so a value read off a screenshot gets a name rather than
 * being pasted at a call site where nobody could later tell whether it was chosen.
 */
function TrafficLights() {
  return (
    <span className="absolute left-4 top-3 flex gap-2">
      <span className="h-3 w-3 rounded-full bg-macos-close" />
      <span className="h-3 w-3 rounded-full bg-macos-minimize" />
      <span className="h-3 w-3 rounded-full bg-macos-zoom" />
    </span>
  )
}

/**
 * THE REPOSITORY CARD'S THREE DASHED CONTROLS — Scripts, VSCode and GitHub — which wear
 * one recipe in the app and get one here: `flex items-center gap-1 px-1.5 py-0.5
 * text-[10px] font-semibold` in icon ink inside a dashed filet at 40%
 * (RepositoryCard.tsx:82 and :91, ScriptsDropdown.tsx:161, character for character).
 *
 * Shared rather than repeated three times, because in the app it IS the same string in
 * three places: a fourth control added there would wear it too.
 */
export function AppWindowMockup() {
  const { t } = useT()
  // One agent is waiting on an answer, so the banner reads 1. Counted rather than
  // written, so the number and the list can never disagree — `AttentionBanner` counts
  // `waiting` and `error`, and the rows it counts stay where they are.
  const needsAttention = AGENTS.filter((a) => a.state === 'waiting' || a.state === 'error').length

  return (
    // `bg-appbg` is #0a0a0b, `themes.ts`'s dark window ground. In the app it is the
    // vibrancy behind a transparent window; here it is what that vibrancy resolves to over
    // a dark desktop, and every region paints its own `bg-black/30` on top of it exactly as
    // the app's four do — which is why there is no visible boundary between any of them.
    //
    // `rounded-xl` ON ALL FOUR CORNERS, which it was not: this window used to be cropped
    // by its band and only ever showed a top edge, so the two bottom corners were left
    // square on the argument that nobody would see them. The product owner asked to see
    // the whole app, so they are seen — see the note at the top of `DesktopHero.tsx`.
    // 12px is the radius macOS gives a window, and the app asks for no other: it is
    // `titleBarStyle: 'hidden'` over `transparent` with `vibrancy` (main/index.ts:200-203)
    // and leaves `roundedCorners` at its default, so the platform's own curve is the one
    // to read as. At this band's largest scale (0.85) it lands at ~10px on the page.
    // `overflow-hidden` is what makes the radius cut the four regions' own grounds.
    //
    // `ring-1 ring-inset ring-white/10` is the hairline edge over the aura — a ring
    // rather than a border, so the 1px costs the layout nothing and every measurement
    // inside stays the app's (the same call `components/Flag.tsx` makes), and being inset
    // it follows the radius all the way round. `shadow-lift` is the top rung of the
    // declared elevation scale; the aura behind the window on `/desktop` is
    // `DesktopHero`'s, built out of blurred blobs for the reason that file gives. The
    // homepage's smaller copy has none — see the note in `AppSection.tsx`.
    //
    // `font-display` and NOT `font-sans` — see the TYPE section at the top of this file.
    // On this site `font-sans` is Avenir; the app is Cera Pro, and this class is the
    // site's handle on it.
    <div
      aria-hidden
      className="flex flex-col overflow-hidden rounded-xl bg-appbg font-display shadow-lift ring-1 ring-inset ring-white/10"
      style={{ width: WINDOW.width, height: WINDOW.height }}
    >
      {/* ── 1. THE TITLEBAR ──────────────────────────────────────────────────────── */}
      {/* THE APP'S OWN `AppTitleBar`, like the sidebar below it. This band was a redrawing
          too — the `w-16` gutter, two `p-[5px]` pills and the sidebar glyphs copied out of
          `TitleBar.tsx` path for path — and it drifted the moment those glyphs became
          lucide's `PanelLeft*` pair. The component draws all of it now, on the same
          `bg-surface-sunken` the column under it resolves.

          `relative` ON THE GROUND AND NOT ON THE BAR: the three lights are absolutely
          positioned and belong to this drawing rather than to the app, so they need a
          positioned ancestor that is on THIS side of the alias. */}
      <AppGround paint={false} className="relative shrink-0">
        <TrafficLights />
        <AppTitleBar
          // Both panels are out, which is what the rest of the window shows.
          left={{ open: true, title: t('site.desktop.toggleAgents'), onToggle: noop }}
          titles={[{ id: 'active', label: AGENT_TITLE }]}
          action={{
            label: t('site.desktop.archiveAgent'),
            title: t('site.desktop.archiveAgent'),
            onClick: noop,
          }}
          right={{ open: true, title: t('site.desktop.toggleInfo'), onToggle: noop }}
          // THE STATUS BUTTON, with its badge: the note under WHAT IS DELIBERATELY NOT
          // DRAWN at the top of this file says why it is. The Activity mark, as
          // `TitleBar.tsx` hands it.
          settings={{
            open: false,
            title: t('site.desktop.status'),
            icon: Activity,
            onToggle: noop,
            badge: { count: 1, label: t('site.desktop.statusBadge') },
          }}
          // THE ACCOUNT, last in the bar, where the platform keeps its own — and where
          // the app moved it the day the sidebar's fourth row stopped being a face. Same
          // person as the usage card below, `src: null` so the bare glyph is drawn: what
          // the app shows anyone who never uploads a photo.
          account={{
            label: ACCOUNT_NAME,
            title: t('site.desktop.account'),
            avatar: { src: null, alt: '' },
            onClick: noop,
          }}
          // NO SWITCH, AND NO NOTICE — see WHAT IS NOT DRAWN at the top of this file.
        />
      </AppGround>

      <div className="flex min-h-0 flex-1">
        {/* ── 2. THE LEFT SIDEBAR ────────────────────────────────────────────────── */}
        {/* THE APP'S OWN `Sidebar`, imported from `@ds/desktop`. It used to be ninety
            lines of redrawing here — the menu, the AGENTS header, the attention banner,
            five rows and the usage card, each padding copied out of
            `Sidebar.tsx` with a comment saying which line it came from. It had drifted
            exactly the way `features/AgentsSidebarMockup.tsx` had: a `Team` row the app
            replaced with `Plans`, and a build number four releases behind.

            `AppGround` with `paint={false}` is the whole trick. It writes the dark
            theme's `--c-*` variables onto this element WITHOUT painting a window colour
            under them, because the window above already painted one: `bg-appbg` is that
            colour, and the column's own `bg-surface-sunken` is translucent and belongs
            on top of it. So the variables land, the real component resolves its tokens,
            and the ground stays the one this drawing already had. */}
        <AppGround paint={false} className="flex shrink-0">
          <Sidebar
            menuAriaLabel={t('site.agentsCard.agents')}
            menu={[
              { id: 'plans', icon: NotebookPen, label: t('site.agentsCard.plans'), shortcut: '⌘T', onClick: noop },
              { id: 'tasks', icon: ListTodo, label: t('site.agentsCard.tasks'), shortcut: '⌘J', onClick: noop },
              { id: 'skills', icon: Sparkles, label: t('site.agentsCard.skills'), shortcut: '⌘;', onClick: noop },
              // THE REPOSITORIES, and this row was the ACCOUNT until the app moved the
              // person up into the title bar — where this drawing now shows them, at the
              // far right of the bar above. What opens behind this row is a list of
              // repositories (`useRepositoriesMenuEntry`), so it wears that page's mark
              // and that page's word rather than a face, and it carries ⌘P: ⌘, belongs
              // to the settings window.
              { id: 'repositories', icon: RepositoryMark, label: t('site.agentsCard.repositories'), shortcut: '⌘P', onClick: noop },
            ]}
            lists={[
              {
                id: 'agents',
                label: t('site.agentsCard.agents'),
                // The one that CHANGES the list reads before the one that ADDS to it.
                actions: [
                  {
                    id: 'sort',
                    icon: ArrowDownUp,
                    title: t('site.agentsCard.sort'),
                    panelWidth: 190,
                    // A REAL MENU, opened by a real chevron: this is the app's own
                    // `SelectIcon`, so the drawing cannot promise a list it does not
                    // have. The check says which order the list below is in.
                    groups: [{
                      label: t('site.agentsCard.sortBy'),
                      items: [
                        { id: 'recent', label: t('site.agentsCard.sortRecent'), icon: SortClock, selected: true },
                        { id: 'status', label: t('site.agentsCard.sortStatus'), icon: Activity },
                        { id: 'repository', label: t('site.agentsCard.sortRepository'), icon: RepositoryMark },
                      ],
                    }],
                    onSelect: noop,
                  },
                  { id: 'new', icon: Plus, title: t('site.agentsCard.newAgent'), onClick: noop },
                ],
                // Counted rather than written, so the number and the list can never
                // disagree — and the column draws nothing at zero, so a calm list stays
                // calm. One agent is waiting here.
                attention: { label: t('site.agentsCard.attention'), count: needsAttention },
                agents: AGENTS,
              },
            ]}
            /* DATA, not a card. The column draws `UsageClaudeCodeCard` itself — this
               used to come through a `footer` slot, which was the drawing deciding
               where the app's own card goes. That slot is gone and so is the copy of
               that decision. */
            usage={{
              className: 'mx-2 mb-2',
              account: ACCOUNT_NAME,
              limits: [
                {
                  id: 'session',
                  label: t('site.usageCard.session'),
                  shortLabel: t('site.usageCard.sessionShort'),
                  percent: SESSION_PCT,
                  reset: t('site.usageCard.resetSession'),
                },
                {
                  id: 'weekly',
                  label: t('site.usageCard.weekly'),
                  shortLabel: t('site.usageCard.weeklyShort'),
                  percent: WEEKLY_PCT,
                  reset: t('site.usageCard.resetWeekly'),
                },
              ],
              // `LimitGauge`'s own: green below 65, orange from 65, red from 85. The
              // session gauge sits on the far side of the first one, so the card is
              // caught having changed colour.
              thresholds: { warning: 65, danger: 85 },
              onToggle: noop,
              expandLabel: t('site.usageCard.expand'),
              collapseLabel: t('site.usageCard.collapse'),
              emptyLabel: t('site.usageCard.empty'),
              emptyHint: t('site.usageCard.emptyHint'),
            }}
          />
        </AppGround>

        {/* ── 3. THE TERMINAL ────────────────────────────────────────────────────── */}
        {/* `p-2` and nothing else — 8px of uniform padding, xterm transparent on the
            sunken ground. `font-mono` is the generic stack the app itself falls back to
            when Hack is not there; `text-[14px] leading-none` is `fontSize: 14` with
            `lineHeight: 1.0`, and both numbers are the app's rather than the page's.
            `overflow-hidden` because a terminal clips: a line longer than the grid is cut
            by the right edge in the real thing too, never wrapped into the column. */}
        <div className="min-w-0 flex-1 bg-black/30 p-2">
          {/* THE COLUMN STARTS AT THE TOP AND STOPS, which is what an empty session looks
              like: Claude Code prints its banner and its box on the first rows and leaves
              the rest of the grid alone. Nothing is pushed to the bottom — there is no
              scrollback yet to push it there. */}
          <div className="flex h-full flex-col overflow-hidden whitespace-pre font-mono text-[14px] leading-none">
            {/* THE BANNER. The mark in Claude Code's own orange — the one colour here
                that is not a slot of the theme's palette, see `ANSI` — then the build in
                full white and the model and directory in the dimmed ink beside it. */}
            <div>
              <span className={ANSI.logo}>{WELCOME.logo[0]}</span>
              <span className={ANSI.fg}>{WELCOME.version}</span>
            </div>
            <div>
              <span className={ANSI.logo}>{WELCOME.logo[1]}</span>
              <span className={ANSI.dim}>{WELCOME.model}</span>
            </div>
            <div>
              <span className={ANSI.logo}>{WELCOME.logo[2]}</span>
              <span className={ANSI.dim}>{WELCOME.cwd}</span>
            </div>

            {/* A non-breaking space, not an empty element: a blank line in a terminal
                still occupies a row, and an empty `div` at `leading-none` occupies none. */}
            <div>&nbsp;</div>

            {/* CLAUDE CODE'S COMPOSER, and it is TERMINAL TEXT. The app draws no input of
                its own — this box is printed into the pty with the same box-drawing
                characters a real session prints, and the mode line under it is Claude
                Code's too.

                THE FRAME IS A THREE-PART FLEX ROW rather than a counted run of `─`,
                which is the one concession to the medium: the character count that fills
                550px depends on which monospace face the visitor's machine resolves, and
                a run one character too long would be clipped mid-border while one too
                short would leave the corner floating. A corner, a filling rule and a
                corner land on the edges at any metric. */}
            <div className={`flex ${ANSI.dim}`}>
              <span>╭</span>
              <span className="min-w-0 flex-1 overflow-hidden">
                ──────────────────────────────────────────────────────────────────────────
              </span>
              <span>╮</span>
            </div>
            <div className={`flex ${ANSI.dim}`}>
              <span>│ </span>
              <span className="flex min-w-0 flex-1 items-center overflow-hidden">
                <span className={ANSI.dim}>&gt;&nbsp;</span>
                {/* The block caret, blinking on the app's own 1.1s step, and the greyed
                    hint sitting where the first character will land. */}
                <span className="inline-block h-3.5 w-2 animate-caret-blink bg-white/70 motion-reduce:animate-none" />
                <span className={`${ANSI.dim} pl-1`}>{COMPOSER_HINT}</span>
              </span>
              <span>│</span>
            </div>
            <div className={`flex ${ANSI.dim}`}>
              <span>╰</span>
              <span className="min-w-0 flex-1 overflow-hidden">
                ──────────────────────────────────────────────────────────────────────────
              </span>
              <span>╯</span>
            </div>
            {/* THE MODE LINE STAYS, empty session or not: the app launches `claude` with
                `--permission-mode` whenever the configured launch mode is not the default
                (`pty/terminal-manager.ts:507`), so Claude Code prints the mode from its
                very first frame. */}
            <div className="flex">
              <span className={`${ANSI.blue} pl-2`}>⏵⏵ accept edits on</span>
              <span className={`${ANSI.dim} ml-auto`}>shift+tab to cycle</span>
            </div>
          </div>
        </div>

        {/* ── 4. THE RIGHT PANEL ─────────────────────────────────────────────────── */}
        {/* THE INFO SIDEBAR, drawn once for the site in `features/InfoSidebarMockup.tsx`
            and stood here at the app's own 500px, with no props: the panel as the app
            shows it for an agent mid-implementation — `in progress`, no pull request yet.
            It used to be written out in this file, sections 4a to 4d; `/desktop` needed
            the same panel alone and driven by the reader's scroll, so it moved and this
            window kept a reference. Every value it draws is still read from the sources
            the note at the top of this file lists. */}
        <InfoSidebarPanel />
      </div>
    </div>
  )
}
