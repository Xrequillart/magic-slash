# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.156.0] - 2026-12-31

### Added

- **Desktop**: add a back-office for platform admins, opened from the account menu

### Changed

- Retire the web dashboard and back-office
- **Deps**: upgrade the site to Next.js 16 and React 19
- **Deps**: patch the vulnerable dependencies of the root and the desktop app
- **Deps**: bump globals from 17.15.0 to 17.15.1

## [0.155.2] - 2026-12-30

### Added

- **Desktop**: keep the session description at two lines and unfold the rest

## [0.155.1] - 2026-12-30

### Added

- **Desktop**: show a loader in the review comments card while they are read

### Changed

- **Deps**: bump typescript-eslint

### Fixed

- **Desktop**: keep the loader at its full size in a tight button
- **Review**: keep the step moving forward while the review is being posted

## [0.155.0] - 2026-12-29

### Added

- **Desktop**: list Claude's choices and weak points to read before the PR
- **Start**: write the choices and weak points to read before the PR

## [0.154.1] - 2026-12-29

### Changed

- **Desktop**: enlarge the branch name in a global session's repository card

## [0.154.0] - 2026-12-29

### Added

- **Desktop**: answer each point to test, and send what fails to Claude
- **Start**: write how to check each point left to the user

## [0.153.1] - 2026-12-26

### Changed

- **Desktop**: fold the session menu's colours into rows that show the one picked

### Fixed

- **Desktop**: keep open menus open while the chat scrolls or its view switches

## [0.153.0] - 2026-12-25

### Added

- **Desktop**: show a prompt's pictures in its chat bubble
- **Desktop**: preview the files attached in the chat's composer
- **Desktop**: set a session's own chat colour from its menu

### Fixed

- **Desktop**: give a lone command the chat column's full width

## [0.152.4] - 2026-12-25

### Added

- **Desktop**: set a session's model, permission mode and colour from its menu

### Fixed

- **Desktop**: keep the global session's repository card while git has not answered

## [0.152.3] - 2026-12-24

### Added

- **Desktop**: show the version and an update check in the left sidebar's foot

### Changed

- **Desktop**: remove the status page, its sidebar button and what only it read
- **Deps**: bump typescript-eslint

### Fixed

- **Desktop**: put new session under the session list in the chat header's menu

## [0.152.2] - 2026-12-23

### Added

- **Desktop**: show the model and permission mode in the chat header, its actions in one menu
- **Desktop**: lay the repository page out as sections beside a rail

### Changed

- **Desktop**: give the plan, ticket and repository pages the same round back button
- **Desktop**: draw the workflow editor's controls as the app's current pills and selects

## [0.152.1] - 2026-12-22

### Fixed

- **Desktop**: put the ticket page's way back at the top left of the page
- **Desktop**: stand the sprint chip as tall as the filters beside it

## [0.152.0] - 2026-12-22

### Added

- **Desktop**: lay the ticket page out as a document beside a rail of its facts
- **Desktop**: add the rail page, ticket document and person line to the design system
- **Desktop**: make a plan's spec read-only, reworked through claude alone
- **Desktop**: let only the author's claude write a plan's text in the database

### Changed

- **Plan**: say why an old spec may hold a colleague's edits

### Fixed

- **Desktop**: show a blocked jira status in red wherever a ticket is drawn

## [0.151.4] - 2026-12-21

### Added

- **Desktop**: list a global session's unpushed commits above origin's last one
- **Desktop**: let a prompt just sent rise into the chat
- **Desktop**: offer a sign-in button in the chat when claude code's login expired

### Changed

- **Desktop**: remove the design system components nothing renders any more
- **Desktop**: size the plan's pinned status select like the share button beside it

## [0.151.3] - 2026-12-20

### Fixed

- **Desktop**: keep the chat pinned to the bottom when the typing bubble shows

## [0.151.2] - 2026-12-20

### Added

- **Desktop**: draw the chat's questions and their answers in orange

### Changed

- **Desktop**: change only the colour of a hovered sidebar session, no background

## [0.151.1] - 2026-12-20

### Added

- **Desktop**: let a new session open as any type, global, code, review or plan

### Changed

- Move to node 22, the version electron 45 requires

### Fixed

- **Desktop**: hold the chat's loader until the sent prompt is in the thread

## [0.151.0] - 2026-12-20

### Added

- **Desktop**: slide the sidebar's selection plate to the session that becomes active

## [0.150.0] - 2026-12-20

### Added

- **Desktop**: mark every step of a pull request on its sidebar row, one glyph each in four colours

### Changed

- **Desktop**: move to electron 45, built on the macos 26 sdk for tahoe's window corners

## [0.149.2] - 2026-12-20

### Added

- **Desktop**: trim the global session's repository card to its standing and draw its last commit as the timeline's row

### Fixed

- **Desktop**: show only the to-do tickets under the tasks' open tab

## [0.149.1] - 2026-12-19

### Changed

- **Desktop**: hide the composer's border until it takes the focus

## [0.149.0] - 2026-12-19

### Added

- **Desktop**: list tasks as a table with status tabs, and load the three lists behind placeholder rows
- **Desktop**: list the repositories as a table with scope, branch, tracker and sessions
- **Desktop**: rebuild the planner column on the coder's bands and the no-session state
- **Plan**: announce each of the seven planning steps and the proposed tickets to the desktop

### Changed

- **Desktop**: open plans, tasks and repositories without the arrival sweep
- **Desktop**: set the plans table at the repositories table's sizes
- **Desktop**: wear Claude's starburst on the chat's reply avatars
- **Desktop**: lift the left sidebar onto the theme's floor, one step above the chat

## [0.148.0] - 2026-12-19

### Added

- **Desktop**: open the file review as a floating sheet listing its files beside the cards
- **Desktop**: show an answered question as a Claude bubble with each question over its answer

### Changed

- **Desktop**: round the review's file cards and draw their counts with the DS diff stat
- **Desktop**: open a run of tool calls as one panel headed by its pill

### Fixed

- **Desktop**: hide the macOS window buttons while the file drawer is open

## [0.147.0] - 2026-12-19

### Changed

- **Desktop**: ask chat questions in a Claude bubble with the answers as prompt-coloured replies

## [0.146.1] - 2026-12-19

### Changed

- **Desktop**: title file-changing commands as modified files and chain their diff cards under a full-width pill
- **Desktop**: sink the chat code blocks into the bubble with a named language and a worded copy

## [0.146.0] - 2026-12-19

### Added

- **Desktop**: paint the composer focus, send button and typed commands in the prompt colour

### Changed

- **Desktop**: shape the chat bubbles as a messaging thread, tightening the corners between grouped replies
- **Desktop**: round the chat command, subagent and queue cards more and enlarge their text
- **Desktop**: keep the branch card and its copy button green with or without a base branch
- **Desktop**: draw the pull request card's error and watcher-off notices as rounded tiles

## [0.145.2] - 2026-12-18

### Changed

- **Desktop**: drop the merged line at the bottom of the pull request card

## [0.145.1] - 2026-12-18

### Added

- **Desktop**: mark approved and merged pull requests on the sessions of the left sidebar
- **Done**: clean up the review worktree from the merged step of a review session
- **Review**: check the pull request out in a worktree attached to the review session

## [0.145.0] - 2026-12-18

### Added

- **Desktop**: mark each session of the left sidebar with its kind: code, review, plan or global

## [0.144.4] - 2026-12-18

### Added

- **Desktop**: show the pull request comments in review sessions once the review is posted

## [0.144.3] - 2026-12-18

### Added

- **Desktop**: restyle the what's new dialog like the other dialogs, with a round continue button

### Fixed

- **Desktop**: put the pull request card back under the changes in code sessions, open by default

## [0.144.2] - 2026-12-18

### Fixed

- **Desktop**: draw the pull request card once, so cards of other sessions no longer pile up

## [0.144.1] - 2026-12-18

### Added

- **Desktop**: fold claude's review card once the review is out
- **Desktop**: offer to review again only once the author pushed or replied
- **Review**: name the reviewer session after its pull request and ticket, and let it be edited

### Changed

- **Desktop**: remove the requirements card from the reviewer column

## [0.144.0] - 2026-12-18

### Added

- **Desktop**: follow a review session through approval and merge before closing it
- **Review**: link the reviewed ticket to the desktop app as soon as the pull request is found
- **Desktop**: draw the step card's buttons alike and side by side when there are two
- **Desktop**: move the pull request card under the step, folded and without comments

## [0.143.1] - 2026-12-18

### Added

- **Desktop**: remove the global session switch from the column header
- **Desktop**: enlarge the status picker of the plan page

### Fixed

- **Desktop**: make the pull request card's refresh and open buttons clickable again

## [0.143.0] - 2026-12-18

### Added

- **Desktop**: show the repository as a card with pull and push in global sessions
- **Desktop**: drop the commits card from global sessions
- **Desktop**: turn the plan page into one document with an outline
- **Desktop**: show the plans list as a table with larger filters
- **Landing**: stop presenting the skills page on the site and in the film
- **Desktop**: remove the skills page
- **Desktop**: fold the pull request card of the right column
- **Desktop**: align the page overlay header on its corner and drop full screen
- **Desktop**: enlarge the edit dialogs with round buttons and larger fields

### Changed

- **Desktop**: drop the design system components only the skills page used

### Fixed

- **Desktop**: show the global session switch in the column header

## [0.142.0] - 2026-12-17

### Added

- **Desktop**: preview themes and prompt colours on the appearance page
- **Desktop**: restyle the settings window after the session column
- **Desktop**: enlarge the confirmation dialog and round its buttons
- **Desktop**: draw the dropdowns at the account menu's size, without a border
- **Desktop**: redesign the account menu with larger type and a profile card
- **Desktop**: ask to treat a reviewer's unanswered comments, not only requested changes

### Changed

- **Ios**: restore the system text sizes and the chat line spacing

## [0.141.2] - 2026-12-17

### Added

- **Ios**: space the lines of chat messages further apart
- **Ios**: raise the text sizes a point over the system's

## [0.141.1] - 2026-12-17

### Added

- **Ios**: put the session title on a liquid glass card in the bar
- **Desktop**: turn a new session global from where do we begin, not the sidebar

### Changed

- **Ios**: skip the simulator build on main and on release commits

## [0.141.0] - 2026-12-17

### Added

- **Ios**: redraw the chat as the desktop draws it, with a composer that stays put
- **Ios**: add haptic feedback for the chat's moments

## [0.140.8] - 2026-12-17

### Added

- **Ios**: read the global session type
- **Desktop**: add global sessions with no ticket and no step
- **Desktop**: accept the global session type in the database
- **Desktop**: draw a command that changed files as a pill

### Fixed

- **Desktop**: bring back the finished-turn tick in the left sidebar

## [0.140.7] - 2026-12-17

### Added

- **Desktop**: draw the diff card like the chat bubbles
- **Desktop**: draw notices and cards in the conversation's style

## [0.140.6] - 2026-12-17

### Added

- **Desktop**: give a lone tool call the same pill as a run
- **Desktop**: list a pull request's general comments newest first

### Fixed

- **Desktop**: reread the test list at the end of each agent turn

## [0.140.5] - 2026-12-17

### Added

- **Desktop**: draw the chat as a conversation with folded edited files

### Fixed

- **Desktop**: mark an action run by its last action

## [0.140.4] - 2026-12-17

### Added

- **Desktop**: mark a session only when it waits on the person
- **Desktop**: fold the commits card while there is no commit yet

## [0.140.3] - 2026-12-17

### Added

- **Desktop**: hide the commits card once the pull request is merged
- **Desktop**: offer to review a pull request again when its author pushes
- **Desktop**: give the review card's posted badge a tone
- **Review**: send the reviewed head commit with the review result
- **Desktop**: fold the test list by step and the changed files on demand
- **Desktop**: one card order at every step and an empty commits card

### Changed

- **Desktop**: draw the card heading icons one size up

### Fixed

- **Pr**: address review feedback for #406
- **Desktop**: keep an agent waiting while its question is unanswered

## [0.140.2] - 2026-12-17

### Added

- **Desktop**: fold the review comments when none is left to handle

## [0.140.1] - 2026-12-17

### Added

- **Desktop**: show each changed file's type icon
- **Desktop**: draw the commits card as a timeline

## [0.140.0] - 2026-12-17

### Added

- **Pr**: assign the pull request to its author, behind a setting on by default
- **Review**: send the draft and the posted review to the app
- **Desktop**: show the result of claude's review in the reviewer column
- **Desktop**: add the card of claude's review to the design system
- **Desktop**: read the result of claude's review from the review sheet
- **Desktop**: lock prompt buttons while claude works or asks a question
- **Start**: show the full plan in the column before it is approved
- **Desktop**: keep a step button loading until its command is over
- **Desktop**: show the ticket and what it asks in the reviewer column
- **Desktop**: read the sheet a review keeps of each pull request
- **Review**: send the ticket and what it asks to the app
- **Desktop**: add the requirements card and read-only text to the design system
- **Desktop**: keep the commits card at every step and let it fold

### Fixed

- **Pr**: address review feedback for 349
- **Pr**: drop the check mark from the session title
- **Pr**: name each verdict aloud and keep review sheets from clashing
- **Ci**: load the review sheet test without electron
- **Desktop**: keep reviewer sessions off the ticket they review
- **Desktop**: keep every pull request on screen when one of them is updated

## [0.139.1] - 2026-12-16

### Added

- **Ios**: show the reviewer sessions and their statuses
- **Review**: open a reviewer session on a colleague's pull request
- **Desktop**: open a column dedicated to the pull request a session reviews
- **Desktop**: add the reviewer session type and its reviewing and reviewed statuses

### Changed

- **Desktop**: align the ticket summary card with the right sidebar
- **Desktop**: share the column frame and the question answering of the coder column

### Fixed

- **Done**: close the GitHub issue when its PR lands on develop
- **Desktop**: keep what a review writes on a pull request while the watcher reads it

## [0.139.0] - 2026-12-16

### Changed

- **Desktop**: align the setup and plan cards with the right sidebar

## [0.138.0] - 2026-12-16

### Added

- **Desktop**: enlarge the left sidebar rows and mark each session with its step

### Changed

- **Desktop**: remove the sidebar menu customisation from the settings

## [0.137.0] - 2026-12-16

### Added

- **Desktop**: remove the title bar and hide the macOS buttons with the sidebar
- **Desktop**: move the health button beside the settings in the left sidebar
- **Desktop**: draw the running commands as a card of the info sidebar

### Changed

- **Desktop**: drop the rule before the toolbar's detach button

### Fixed

- **Desktop**: close the one-pixel gap above the pinned repository toolbar

## [0.136.0] - 2026-12-16

### Added

- **Desktop**: give the discussion a header with its state, history and view button
- **Desktop**: move the account to the left sidebar's foot beside a settings button

### Changed

- **Desktop**: set the session title at 18px in the info sidebar

### Fixed

- **Desktop**: let the info sidebar's toolbar always reach the top when pinned
- **Desktop**: show the running commands under the repository's toolbar again

## [0.135.0] - 2026-12-16

### Added

- **Desktop**: move the account and its usage gauges to the left sidebar's top
- **Desktop**: hold the ticket's place with a button to link one

### Changed

- **Desktop**: set the info sidebar's header in one text size under its title
- **Desktop**: drop the hint under the current step's button
- **Desktop**: set the pull request's line counts in the header's own face

## [0.134.0] - 2026-12-16

### Added

- **Desktop**: pin the repository toolbar under the agent's title
- **Desktop**: archive the session from the info sidebar's header

### Changed

- **Desktop**: lift the info sidebar's ground a step from the chat
- **Desktop**: round the header's ticket card like the rest of the column
- **Desktop**: shrink the dots of the chat's typing bubble

## [0.133.8] - 2026-12-16

### Added

- **Desktop**: say how to begin when an agent has no repository
- **Desktop**: switch repository from the info sidebar's toolbar
- **Desktop**: let the sidebar write a command in an agent's prompt
- **Desktop**: show a typing bubble while claude code works in the chat
- **Desktop**: fold the test list once every point is ticked

### Changed

- **Desktop**: shrink the paths and line counts of the changed files card

### Fixed

- **Desktop**: ask to resolve while a requested change has no answer

## [0.133.7] - 2026-12-16

### Added

- **Desktop**: draw an empty state when no review comment is left
- **Desktop**: always show review comments under the pull request card
- **Desktop**: fold the test list under its heading

### Changed

- **Desktop**: move a review comment's file link to the right of its header
- **Desktop**: join the two branches in one plate split by a triangle

### Fixed

- **Desktop**: reopen changes requested on a new review round

## [0.133.6] - 2026-12-16

### Added

- **Desktop**: redraw the files, commits, test and review cards as readable lists

### Changed

- **Desktop**: show the test list before the pull request card
- **Desktop**: pin the header toolbar and drop the slash before the branch
- **Desktop**: animate the ci checks fold and tighten its indent
- **Deps**: bump eslint from 10.16.0 to 10.17.0 in the linters group

## [0.133.5] - 2026-12-16

### Added

- **Desktop**: show the pull request card as one line per question

### Changed

- **Desktop**: round the header branch chip and repo tile like the buttons
- **Skills**: move main from the release skill once the app is downloadable
- **Ci**: leave moving main to the release skill, the ruleset refuses the bot

## [0.133.4] - 2026-12-16

### Changed

- **Deps**: open dependabot pull requests against develop
- **Skills**: run the release skill from develop
- **Ci**: release from develop and move main once the app is downloadable
- **Ci**: run the macos tests on pull requests and releases only
- **Ci**: rerun a release that failed for want of a macos machine

### Fixed

- **Ci**: upload the app even when its release is over two hours old

## [0.133.3] - 2026-12-15

### Changed

- **Desktop**: set review comment replies on a ground of their own

### Fixed

- **Desktop**: stop a to-test tick from scrolling the whole sidebar out of view

## [0.133.2] - 2026-12-15

### Added

- **Desktop**: hold the branch chip's place with a pulsing placeholder while it loads
- **Desktop**: redraw the step card as a vertical rail that animates each step change

### Changed

- **Desktop**: size the header toolbar buttons and repo tile to the branch card

## [0.133.1] - 2026-12-15

### Added

- **Desktop**: let an agent be archived at any step of its workflow
- **Desktop**: rework the coder column header, drop its footer, list comments and changes at every step
- **Desktop**: turn the html in review comments into readable markdown

### Changed

- **Desktop**: make the sidebar's next-action button a pill that no longer grows on hover

## [0.133.0] - 2026-12-15

### Added

- **Desktop**: let the colour of the user's prompts be chosen in settings
- **Desktop**: round one-line prompts and composer, prompt unpinned by default
- **Desktop**: bring review comments forward at the review stage
- **Resolve**: address a single review thread from its id
- **Desktop**: add the review comment card and section to the design system
- **Desktop**: reply to and resolve review threads through the github api
- **Desktop**: round animated checks and a copyable command block on the to-test card
- **Start**: let each item to test carry the command that runs the check
- **Desktop**: stack the reviewers down the right side of the pr card
- **Skills**: send the start and commit phases and tick the plan file as it runs
- **Desktop**: drive the coder column by the phase, with the plan to approve and its to-do
- **Desktop**: draw the setup checklist and the plan cards in the design system
- **Desktop**: accept the session phase and read the plan file on the local server
- **Desktop**: redraw the coder column around the session's current step
- **Desktop**: read a ticket's title, tracker status and assignee in one call

### Changed

- **Desktop**: soften the plate behind the ticket and repository cards

### Fixed

- **Pr**: address review feedback for 396
- **Pr**: address review feedback for 395
- **Desktop**: show one row per job on the pr card, whatever event triggered it
- **Pr**: address review feedback for 394

## [0.132.0] - 2026-12-15

### Added

- **Desktop**: show the claude code mascot thinking in a pixel bubble while the chat works
- **Desktop**: show check durations, reviewers, diff size, conflicts and preview on the pr card
- **Desktop**: add the pr card pieces to the design system
- **Desktop**: fetch the pr card data and move the session status on pr events
- **Done**: move the session to done once the ticket is closed
- **Webapp**: show the done status on the team page, the design system and the site
- **Ios**: show the done status as a soft green pill
- **Desktop**: add a done status that closes a coder agent and counts as a ticket done
- **Pr**: carry the unverified items into the testing section as empty boxes
- **Start**: record what the agent could not verify and announce it to the app
- **Desktop**: show the to-test-by-you checklist card in the right column
- **Desktop**: store the to-verify list announced by /magic:start in the agent metadata

### Changed

- **Desktop**: add top padding above the left sidebar menu
- **Desktop**: give the chat the same 20px padding on every edge
- **Desktop**: soften the edge lines of the sidebars and the title bar

### Fixed

- **Pr**: address review feedback for 393
- **Pr**: address review feedback for 392
- **Pr**: address review feedback for 391

## [0.131.2] - 2026-12-14

### Added

- **Desktop**: split the space beside the left sidebar evenly between the chat and the info sidebar

## [0.131.1] - 2026-12-14

### Changed

- **Deps**: Bump the linters group across 1 directory with 4 updates
- **Deps**: Bump globals from 17.14.0 to 17.15.0

## [0.131.0] - 2026-12-14

### Added

- **Desktop**: draw a line on the shell's inner edges and under the title bar

## [0.130.2] - 2026-12-11

### Changed

- **Deps**: Bump vitest from 5.1.0 to 5.1.2

### Fixed

- **Pr**: Link the ticket once when the project template already has a slot for it

## [0.130.1] - 2026-12-11

### Added

- **Landing**: Show the brand logos and the folded skills in the status panel showcase
- **Desktop**: Show each skill's version against the app's in the status panel
- **Desktop**: Lay the status panel on two columns with brand logos and folded items

## [0.130.0] - 2026-12-11

### Added

- **Start**: Assign the ticket to the user when starting it

## [0.129.0] - 2026-12-11

### Added

- **Desktop**: Show whether the claude cli is up to date in the status panel
- **Desktop**: Show the claude quota in the status panel
- **Desktop**: Word the status badge as things needing attention
- **Desktop**: Show a downloaded update in the status panel
- **Skills**: Ask for auto mode in /magic:start and skip confirmations in the cycle skills
- **Desktop**: Keep the auto mode chosen in /magic:start on the agent
- **Landing**: Show the status button badge in the showcase and the home mockup
- **Desktop**: Check the setup in the background and badge the status button
- **Desktop**: Add a badge to the title bar status button
- **Landing**: Show the status panel and its rows in the design system showcase
- **Desktop**: Open a magic slash status panel with repairs from the title bar
- **Desktop**: Add the status panel and its rows to the design system
- **Desktop**: Remove the quick settings sheet

### Changed

- **Desktop**: Share the latest plan usage pick across surfaces
- **Landing**: Drop the quick settings button from mockups and showcase

### Fixed

- **Desktop**: Install a downloaded update only once
- **Pr**: Address review feedback

## [0.128.4] - 2026-12-10

### Fixed

- **Desktop**: Move the Atlassian MCP server to the v2 endpoint

## [0.128.3] - 2026-12-09

### Fixed

- **Desktop**: Show the enforced context window instead of the nominal one

## [0.128.2] - 2026-12-03

### Changed

- **Desktop**: Stop the asleep agent's zz drift after a few loops
- **Desktop**: Pause rendering of terminals hidden under the chat or another pane

## [0.128.1] - 2026-12-02

### Changed

- **Desktop**: Skip style and layout of hidden kept chats

## [0.128.0] - 2026-11-17

### Added

- **Landing**: Show /magic:auto-review in the cycle and the skill lists
- **Desktop**: Run /magic:auto-review after /magic:pr in the default workflow
- **Auto-review**: Add /magic:auto-review and give /magic:review the same structure

### Changed

- **Readme**: Document /magic:auto-review and the colleague review
- **Deps**: Bump typescript-eslint
- **Deps**: Bump the linters group across 1 directory with 4 updates
- **Deps**: Bump vitest from 5.0.3 to 5.1.0
- **Deps**: Bump globals from 17.13.0 to 17.14.0
- **Deps**: Bump actions/cache from 4 to 6

### Fixed

- **Auto-review**: Read commit statuses and ignore open nits in the outcome
- **Auto-review**: Read the reviewed repo's checks and count open blockers
- **Auto-review**: Address review feedback

## [0.127.0] - 2026-11-10

### Added

- **Desktop**: Show a sleeping zz beside an agent whose claude code is asleep

## [0.126.4] - 2026-11-10

### Changed

- **Ci**: Build the desktop release on macos-15, macos-14 is retired

## [0.126.3] - 2026-11-10

### Added

- **Desktop**: Let the agents' sleep delay be chosen in settings
- **Desktop**: Add a copy button to the chat's code blocks

### Changed

- **Desktop**: Put idle agents' Claude Code to sleep and resume it when opened

### Fixed

- **Ios**: Keep the session screen at the screen's width when a row is wider

## [0.126.2] - 2026-11-04

### Changed

- **Desktop**: Push only what changed in a chat, and only to its agent

## [0.126.1] - 2026-11-03

### Added

- **Desktop**: Ask for the folder trust in the chat when claude code waits on it

## [0.126.0] - 2026-10-28

### Added

- **Desktop**: Let the maximum of simultaneous sessions be chosen in settings

## [0.125.5] - 2026-10-28

### Added

- **Desktop**: Show the last activity of each paired device in remote devices

### Changed

- **Desktop**: Share the relative time of the security page
- **Desktop**: Deepen the tint of the prompt bubbles in the chat

## [0.125.4] - 2026-10-27

### Added

- **Ios**: Group the sidebar toggle with the account and keep the header when the sidebar is closed

### Fixed

- **Desktop**: Stop the chat fade from dimming the last line of the thread

## [0.125.3] - 2026-10-26

### Added

- **Desktop**: Show the emoji suggestions while a shortcode is typed in the chat
- **Desktop**: Label and mark each session by device type in security and access
- **Ios**: Name the app and the device model in the user agent it signs in with
- **Ios**: Show the sessions as a sidebar beside the chat on the ipad

## [0.125.2] - 2026-10-26

### Fixed

- **Desktop**: Skip the phone notifications while the user is at the mac with the app in front

## [0.125.1] - 2026-10-15

### Added

- **Ios**: Dictate the prompt from a microphone in the field, with a setting to turn it off

### Fixed

- **Ios**: Give the jira tool mark an opaque ground in the chat
- **Desktop**: Give the jira tool mark an opaque ground in the chat
- **Ios**: Stop showing notifications while the app is open
- **Ios**: Keep the prompt composer full size while its field holds a prompt
- **Ios**: Keep the prompt composer full size while dictating
- **Ios**: Keep what was dictated before a pause instead of starting the prompt over
- **Ios**: Centre a single line in the prompt field again beside the microphone
- **Ios**: Keep the long prompt field on the caret instead of jumping to the top
- **Ios**: Discard the push cleanup's result on sign-out instead of leaving it unused

## [0.125.0] - 2026-10-14

### Added

- **Ios**: Put the keyboard away on a tap outside the sign-in fields
- **Ios**: Mark tool calls with their product's coloured disc in the chat
- **Ios**: Show an agent waiting or finished as a push, even with the app closed
- **Desktop**: Put each tool call's mark on its product's colour
- **Desktop**: Push waiting and finished agents to the paired phones
- **Desktop**: Relay encrypted push notifications to apns from the webapp
- **Desktop**: Store each paired phone's apns token per mac, owner-only
- **Desktop**: Add the encrypted push box to the relay protocol

### Changed

- **Ios**: Move the app to the io.magic-slash.ios bundle id
- **Desktop**: Wait for the relay to go live before reading its first snapshot
- **Desktop**: Show mark tile and the coloured tool marks on the design system page
- **Desktop**: Draw the service tiles through one mark tile component

### Fixed

- **Ios**: Settle a command confirmed late and ask a silent mac for its state again
- **Desktop**: Rejoin a dropped relay in seconds and hold command results until it is back
- **Pr**: Address review feedback for #355

## [0.124.2] - 2026-10-14

### Added

- **Desktop**: Put a single tool call's mark on the same white disc

## [0.124.1] - 2026-10-14

### Added

- **Desktop**: Overlap a tool run's marks on white discs, as ds components

### Changed

- **Desktop**: Show tool marks and their stack on the design system page

## [0.124.0] - 2026-10-14

### Added

- **Desktop**: Mark agent and question tool calls with their own icons
- **Desktop**: Chain the marks of a tool run's last five calls
- **Ios**: Show sessions as a large title that folds into the bar
- **Ios**: Tap haptic on leaving the composer

### Changed

- **Ios**: Drop the rules between sessions in the list
- **Ios**: Size the paired mac note's icon like the mac's own
- **Ios**: Give the app magic slash's version and bump it at each release

### Fixed

- **Ios**: Give glass controls an edge and cards a solid ground on light themes
- **Ios**: Type the prompt in a uikit text view so the caret follows the text
- **Ios**: Keep the composer full size when there is no conversation to read up
- **Ios**: Keep the prompt visible once its slash is deleted
- **Ios**: Hang the slash menu above the composer instead of over it
- **Ios**: Float the slash menu over the composer so the field stops jumping
- **Ios**: Centre the composer's placeholder on its capitals

## [0.123.3] - 2026-10-14

### Added

- **Ios**: Show claude is working under the thread with the desktop's wave
- **Ios**: Tap haptics on focusing the composer and on going back to the list
- **Ios**: Widen the composer while it has the focus
- **Ios**: Put the keyboard away on a tap in the thread
- **Ios**: Fade the thread into the page under the composer
- **Ios**: Suggest the mac's slash commands in the composer and paint them blue
- **Desktop**: Send a paired iphone the slash commands it can suggest
- **Ios**: Redraw the agent info cards for the phone in liquid glass
- **Ios**: Fit the composer to the screen's corners and scale it down while scrolled up
- **Ios**: Keep the connection log on disk across launches
- **Ios**: Show each session's creation date in the list
- **Ios**: Close every sheet with a cross and restyle the paired mac row
- **Ios**: Draw the agent info sheet with the desktop's cards
- **Ios**: Shrink the composer while reading up the thread and tint it with the theme
- **Ios**: Show the forget-a-mac note as a list card like the others
- **Ios**: Translate the app into French
- **Ios**: Add an iPhone-only theme setting and a language row to the account sheet

### Changed

- **Ios**: Give the title card more room and a smaller title

### Fixed

- **Ios**: Open a fresh realtime socket on return to the foreground so the relay rejoins at once

## [0.123.2] - 2026-10-13

### Added

- **Ios**: Modernise the sign-in form and show the site's logo
- **Ios**: Hide the separators above the first session and under the last
- **Ios**: Drop the settings footers and keep the forget warning in a note card
- **Ios**: Drop the session header's state line and enlarge its title

## [0.123.1] - 2026-10-13

### Added

- **Desktop**: Answer a phone's state-request with a snapshot at once
- **Desktop**: Log the size of each conversation sent to a phone
- **Ios**: Show the supabase sdk's realtime messages in the connection log

### Fixed

- **Ios**: Stop tracking presence, whose server timeout closed the relay channel, and ask for state instead
- **Ios**: Draw the transcript in a plain stack so following its end never lands on an empty screen
- **Ios**: Refresh the session before joining the relay and after the server drops it
- **Ios**: Rejoin the relay outside the task the rejoin cancels, and supervise the channel
- **Ios**: Speak realtime protocol 1.0.0 like the desktop so the relay channel holds

## [0.123.0] - 2026-10-13

### Added

- **Ios**: Replace the desktop settings with the phone's own, a reconnect button and a connection log
- **Desktop**: Log the relay's events to a file

## [0.122.0] - 2026-10-13

### Added

- **Ios**: Turn the account menu into a settings screen with a user card

### Changed

- **Ios**: Give the chat text more line height
- **Ios**: Draw the header's pairing icons in white

### Fixed

- **Ios**: Rejoin the relay when its channel drops while the app is open
- **Desktop**: Rejoin the relay when a live channel drops and stays down
- **Ios**: Open a session at the end of its conversation
- **Ios**: Send the pairing request over rest and show why it failed
- **Desktop**: Log why a pairing request is dropped

## [0.121.0] - 2026-10-13

### Added

- **Ios**: Give every button a haptic tap
- **Ios**: Edit the desktop's non-sensitive settings from the phone
- **Ios**: Generate the editable and sensitive settings from the desktop's list
- **Desktop**: Sync only the settings columns that changed, both ways
- **Ios**: Spring the send button in only once the prompt has text, and center the placeholder
- **Ios**: Draw the conversation like the desktop chat, with its markdown, tool settings and empty state
- **Ios**: Add the desktop's animated claude code robot

### Fixed

- **Desktop**: End a background agent whose notification names only its task id
- **Ios**: Follow the conversation's end only while the reader is already there
- **Desktop**: Resume a session where it started when its agent moved to a worktree

## [0.120.0] - 2026-10-13

### Added

- **Ios**: Show each session's live agent state in place of its chat mark
- **Ios**: Show the session's conversation with a liquid glass composer
- **Desktop**: Send an agent's conversation to the paired phones that read it
- **Ios**: Send a prompt to an agent and stop it from the iphone
- **Desktop**: Take prompt and stop commands from the paired iphone
- **Ios**: Open the account from the user's avatar in a bottom sheet
- **Ios**: Show the desktop's pulsing live dot beside the mac in the header
- **Ios**: Move pairing to a header button and fix the sessions layout and header
- **Ios**: Slide the sessions list over the account drawer and show the user's avatar
- **Ios**: Use cera pro, the desktop's typeface, across the app
- **Ios**: Simplify the sessions list and add an account and pairing drawer
- **Ios**: Answer an agent's question from the iphone with face id
- **Desktop**: Publish pending questions on the relay and answer signed phone commands
- **Desktop**: Give every refused question answer a reason
- **Ios**: Check relay command signatures against the node vectors
- **Desktop**: Verify ecdsa p-256 command signatures in the relay crypto

### Changed

- **Ios**: Center each session's icon vertically, like its ticket label
- **Ios**: Set the question card in cera pro

### Fixed

- **Pr**: Address review feedback for #354
- **Ios**: Draw the session icon so its outline renders, in the title's colour
- **Desktop**: Offer a terminal multi-select only the options a digit can reach
- **Ios**: Scope the answer guard and late results to the question token

## [0.119.0] - 2026-10-13

### Added

- **Ios**: Show each session's ticket as a github or jira label
- **Ios**: Rename the list to sessions and open a pairing status page
- **Ios**: Order agents like the desktop sidebar and follow its sort mode
- **Ios**: Add the desktop's rabbit splash screen and take-off animation
- **Ios**: Pair with a mac and show the agents' live state
- **Desktop**: Add the remote access settings page with qr pairing
- **Desktop**: Publish the agents' live state to paired iphones
- **Desktop**: Add the encrypted relay protocol and its owner-only channel
- **Ios**: Add a read-only iphone app listing your agents and their details
- **Ios**: Generate swift theme tokens from the desktop themes

### Changed

- **Ios**: Write secrets.xcconfig from xcode cloud environment variables
- **Ios**: Apply xcode 26 recommended project settings
- **Ios**: Use the desktop rabbit as the app icon
- **Deps**: Sync lockfile versions with 0.118.5
- **Ios**: Document the ios app in claude.md
- **Ios**: Add the ios commit scope
- **Ios**: Build the ios app on macos

### Fixed

- **Start**: Bound the simplify agent and stop it after ten minutes
- **Ios**: Pin swift-issue-reporting so xcode cloud resolves packages
- **Pr**: Address review feedback for 352
- **Ios**: Let only the latest realtime subscribe win
- **Ios**: Swap stores synchronously on account change
- **Ios**: Address review feedback on realtime races and the live spec

## [0.118.5] - 2026-10-12

### Added

- **Pr**: Add an option to open the pull request as a draft

### Fixed

- **Webapp**: Add Open Graph and Twitter Card metadata
- **Webapp**: Drop inherited og:url, use the shipping app icon
- **Webapp**: Give every marketing page its own social card
- **Webapp**: Sweep nested showcase routes and label the twitter card image

## [0.118.4] - 2026-10-12

### Fixed

- **Desktop**: Paste long texts whole from the chat and fold them in the composer

## [0.118.3] - 2026-10-12

### Fixed

- **Desktop**: Keep only the newest run of each ci check on the pr card

## [0.118.2] - 2026-10-08

### Fixed

- **Desktop**: Show a compaction as a notice in the chat, not its summary as a prompt

## [0.118.1] - 2026-10-08

### Added

- **Desktop**: Switch claude code's emoji completion from the chat settings

### Fixed

- **Desktop**: Complete a trailing emoji shortcode in the chat instead of losing the message
- **Desktop**: Read the emoji completion of a session from the terminal handlers

## [0.118.0] - 2026-10-07

### Changed

- **Webapp**: Remove the signed-in pages the desktop app replaced

## [0.117.0] - 2026-10-07

### Added

- **Desktop**: Draw the jira, notion, slack and github logos on their mcp tool lines in the chat

## [0.116.0] - 2026-10-07

### Added

- **Desktop**: Show a question's header and its options' previews in the chat card
- **Desktop**: Fade the chat thread out at its top edge and under the composer
- **Video**: Add the product film rendered with remotion from the design system

## [0.115.0] - 2026-10-06

### Added

- **Desktop**: Draw a plan's risks as a warning card inside it
- **Desktop**: Draw the plan a skill frames in its message as a card in the chat
- **Desktop**: Show the agents running in the background beside the chat prompt

### Changed

- **Desktop**: Re-render only the turn being written and mount the last turns of a long chat

## [0.114.0] - 2026-10-06

### Added

- **Desktop**: Offer a new session the context of earlier ones and load chats without waiting
- **Desktop**: Suggest and highlight slash commands anywhere in a chat prompt
- **Desktop**: Add chat view settings for the send key, tool calls, diffs and timestamps
- **Desktop**: Add shortcuts for a new session, the chat/terminal switch and settings
- **Desktop**: Offer settings and account as opt-in sidebar pages

### Changed

- **Desktop**: Align the chat working loader with the tool line marks

### Fixed

- **Desktop**: Kill a terminal's whole process group so no claude is left orphaned
- **Desktop**: Hide prompts claude code writes itself from the chat view

## [0.113.3] - 2026-10-05

### Added

- **Desktop**: Show a loader in the chat while a resumed session loads

### Fixed

- **Desktop**: Keep the session history in creation order when resuming one

## [0.113.2] - 2026-10-05

### Added

- **Desktop**: Start a new claude code session from the title bar history

## [0.113.1] - 2026-10-05

### Fixed

- **Desktop**: Show an empty state for agents with no claude code session history

## [0.113.0] - 2026-10-05

### Added

- **Desktop**: Resume claude code sessions on launch and from a title bar history
- **Desktop**: Restart claude code from the context card

### Changed

- **Desktop**: Restore the applied chat compact composer migrations

## [0.112.0] - 2026-10-05

### Added

- **Desktop**: Animate the claude code robot on the empty chat
- **Desktop**: Cap chat diff cards at 30 lines and grow them into a dialog
- **Pr**: Leave out the template sections the change does not touch
- **Desktop**: Show the interface zoom level in the title bar

### Changed

- **Deps**: Bump globals from 17.12.0 to 17.13.0
- **Deps**: Bump vitest from 5.0.2 to 5.0.3
- **Deps**: Bump typescript-eslint

### Fixed

- **Desktop**: Paint the spec card on the same plate as the other sidebar cards

## [0.111.10] - 2026-10-05

### Added

- **Desktop**: Draw markdown tables as a rounded card in the chat

## [0.111.9] - 2026-10-05

### Added

- **Desktop**: Color inline code blue in the chat
- **Desktop**: Draw claude's insight asides as a card in the chat
- **Desktop**: Show in the chat what a shell command changed on disk

## [0.111.8] - 2026-10-05

### Added

- **Desktop**: Shrink the pinned chat prompt to its first two lines
- **Desktop**: Let the chat thread span the full width like the terminal

## [0.111.7] - 2026-10-05

### Added

- **Desktop**: Add a setting to turn the pinned chat prompt off, on by default
- **Desktop**: Keep the prompt of the turn being read pinned at the top of the chat

### Fixed

- **Desktop**: Ignore the hooks of a claude an agent runs itself
- **Desktop**: Hand back a prompt escape cancels before claude answers in the chat

## [0.111.6] - 2026-10-04

### Added

- **Desktop**: Show the queued prompts behind a button beside send in the chat

### Fixed

- **Desktop**: Read the appearance on every window load so a reload keeps the chosen theme

## [0.111.5] - 2026-10-03

### Added

- **Desktop**: Switch the agent's model from the context card

### Changed

- **Desktop**: Tighten the select field padding to match its neighbouring chips

## [0.111.4] - 2026-10-03

### Fixed

- **Desktop**: Leave cmd+arrow to agent switching instead of chat history

## [0.111.3] - 2026-10-03

### Added

- **Desktop**: Answer every question claude asks from the chat through its hook

## [0.111.2] - 2026-10-03

### Added

- **Desktop**: Open the chat thread on a claude code header with its start time
- **Desktop**: Show the session's claude code version in an empty chat
- **Desktop**: Set chat code in the code font size from settings
- **Desktop**: Show the claude code mark in an empty chat

### Changed

- **Desktop**: Soften the raised plate on the midnight theme

### Fixed

- **Desktop**: Mirror the plate lift in the webapp theme copy
- **Desktop**: Settle an agent's turn when escape interrupts it
- **Desktop**: Keep each agent's chat draft across session switches
- **Desktop**: Report an agent as waiting only when it is blocked on the user
- **Desktop**: Refit the chat composer height when its width or font settles

## [0.111.1] - 2026-10-03

### Added

- **Desktop**: Interrupt the agent with escape in the chat view

## [0.111.0] - 2026-10-02

### Added

- **Desktop**: Paint the window in the theme ground instead of vibrancy
- **Desktop**: Add a chat view over claude code sessions

### Changed

- **Desktop**: Align the title bar and sidebar paddings and drop the version line
- **Desktop**: Raise the sidebar cards onto the theme plate

## [0.110.2] - 2026-10-02

### Added

- **Desktop**: Widen the settings rail and dim the page while its search is in use
- **Desktop**: Find the connections, workflow and integrations rows in the settings search

### Changed

- **Desktop**: Fail when a settings row is missing from the search catalogue

## [0.110.1] - 2026-10-02

### Added

- **Desktop**: Add a cli section to settings connections that checks gh

### Fixed

- **Desktop**: Show an mcp server as connected when a claude.ai connector answers for it
- **Desktop**: Sign the github mcp server in with the gh token instead of oauth

## [0.110.0] - 2026-10-02

### Added

- **Desktop**: List the jira, github and slack mcp servers under settings connections

### Changed

- **Landing**: Refresh the skill icons on the site
- **Skills**: Refresh the skill icons and add one for magic-action
- **Skills**: Bump the hidden magic-action skill in the release checklist

### Fixed

- **Desktop**: Draw the settings row logo tile at the account card size

## [0.109.0] - 2026-10-02

### Added

- **Desktop**: Install the slack mcp server and check mcp health from settings
- **Desktop**: Add slack actions to the workflow, run through the hidden magic-action skill
- **Skills**: Add the hidden magic-action skill and the actions step of the workflow protocol

## [0.108.0] - 2026-10-02

### Added

- **Desktop**: Add workflow settings to confirm, cap and skip automatic chaining
- **Desktop**: Copy and paste frames, sticky notes and end notes in the workflow editor

### Changed

- **Desktop**: Drop the shadow under the ink button
- **Desktop**: Drop the shadow under the primary button
- **Landing**: Add account, custom skills and team questions to the faq
- **Landing**: Answer whether the workflow runs outside the app in the faq

## [0.107.1] - 2026-10-01

### Added

- **Desktop**: List a workflow link's from and to as rows in its inspector

## [0.107.0] - 2026-10-01

### Added

- **Desktop**: Show the update flow on the launch splash instead of a dialog
- **Desktop**: Have a custom workflow step ask /workflow/next like a magic one
- **Skills**: Let the app decide what follows a cycle skill

### Changed

- **Skills**: Hold each cycle skill's outcome table to its node's outcomes
- **Desktop**: Stop reading v1 workflow overlays

## [0.106.0] - 2026-10-01

### Added

- **Desktop**: Move the workflow editor's back button beside the repository picker
- **Desktop**: Retune the themes around the new blue, with graphite in place of espresso
- **Desktop**: Move the organization dialogs and the invitation wizard into the design system
- **Desktop**: Make #007afc the desktop's accent blue in every theme
- **Desktop**: Open the app on a splash where the rabbit hops off once it is ready
- **Desktop**: Add save and cross icons to the workflow editor's save and discard buttons

### Changed

- **Desktop**: Note that the toggle button's on state is the app's blue accent

## [0.105.9] - 2026-10-01

### Added

- **Desktop**: Show a release's banner image in what's new, from its lasting github address
- **Landing**: Show a release's banner image at the head of its changelog entry
- **Desktop**: Add a toolbox to the workflow editor, with frames that carry their cards and sticky notes
- **Desktop**: Let the workflow editor remove built-in steps and default links, and add them back from the dock
- **Desktop**: Make each workflow outcome its own link, with its own kind

### Changed

- **Docs**: Add the introducing workflows banner to 0.105.0

### Fixed

- **Desktop**: Keep a custom step's workflow links on their row when it gains an outcome

## [0.105.8] - 2026-10-01

### Added

- **Desktop**: Trace a workflow outcome's links from its row, and drop the labels on the lines

## [0.105.7] - 2026-10-01

### Added

- **Desktop**: Say why an outcome cannot be added, with its naming rules under the form
- **Desktop**: Draw workflow links with square corners, their label always at the middle
- **Desktop**: Let a workflow step link to itself, refusing only an endless auto rerun

## [0.105.6] - 2026-10-01

### Added

- **Desktop**: Take a workflow link on several outcomes and end a flow on a note
- **Desktop**: Hand a custom skill its workflow context when it is typed by hand

## [0.105.5] - 2026-10-01

### Added

- **Desktop**: Let custom workflow steps declare outcomes, read from their skill frontmatter
- **Desktop**: Gather the workflow history, duplicate and reset under a more actions menu

## [0.105.4] - 2026-09-30

### Added

- **Desktop**: Show who changed a repository's workflow and start settings, and when
- **Desktop**: Word the workflow history button, close its panel on an outside press and keep it above the minimap
- **Desktop**: Show when the workflow last changed beside its history button

### Changed

- **Desktop**: Mock the workflow history read in the config handlers suite

### Fixed

- **Desktop**: Stop reopening the workflow editor when coming back to the workflow tab

## [0.105.3] - 2026-09-30

### Added

- **Desktop**: Move the workflow edit button under the tab description and drop the settings canvas minimap
- **Desktop**: Describe what magic:start will do from the repository's start settings

## [0.105.2] - 2026-09-30

### Added

- **Desktop**: Switch repository from the workflow editor and name its way back to settings

## [0.105.1] - 2026-09-30

### Fixed

- **Desktop**: Scroll the workflow inspector back to the top on a new selection

## [0.105.0] - 2026-09-30

![Introducing workflows](https://github.com/user-attachments/assets/d3095f25-6f67-4806-b43b-114c27e60141)

### Added

- **Desktop**: Draw the agent archive confirmation with a design system dialog
- **Webapp**: Rework the conventions family of the features page as a card grid
- **Desktop**: Let the workflow canvas leave its minimap out
- **Desktop**: Show the github and jira marks in the tracker picker
- **Desktop**: Draw the selected link in the inspector and lay its choices out as settings rows
- **Webapp**: Add the push-after-commit toggle to repository settings
- **Commit**: Push right after committing when the repository asks for it
- **Desktop**: Add a push-after-commit setting to the commit step
- **Desktop**: Turn workflow steps off, colour custom steps and size cards to their words
- **Desktop**: Add a colour swatches control and the workflow step palette to the design system
- **Desktop**: Expose a skill's own description in the skills listing
- **Desktop**: Inject the workflow context when the model invokes a custom skill
- **Desktop**: Move skill and language settings onto the workflow steps
- **Start**: Let a repository set the plan, simplify and critic phases
- **Desktop**: Store per-repository settings for /magic:start
- **Desktop**: Edit the repository workflow as a graph, full screen
- **Skills**: Let the skills hand over to a repository's custom steps
- **Desktop**: Edit a repository's workflow from its settings
- **Desktop**: Show the workflow editor components in the design-system showcase
- **Desktop**: Make the workflow canvas editable, with an inspector, a picker and a problems list
- **Desktop**: Save repository workflows safely, sync them live and share their skills
- **Desktop**: Let the owner or an org admin write a repository's workflow
- **Desktop**: Compose a repository's workflow from custom steps added to the default line
- **Desktop**: Show a repository's workflow on a canvas in its settings
- **Desktop**: Show the workflow canvas components in the design-system showcase
- **Desktop**: Add the workflow canvas, node, edge and minimap to the design system
- **Skills**: Read the workflow at step 0 and compute every cycle skill's next step from it
- **Desktop**: Serve the workflow of the calling skill's repository on the local api
- **Desktop**: Read each repository's workflow from supabase and cache it in the main process
- **Desktop**: Add the workflow model and a default flow derived from the skills list

### Changed

- **Desktop**: Add the confirm dialog to the design system showcase
- **Skills**: Let a custom skill own its hand-off when the app injects its context
- **Skills**: Let custom steps link to any step in the workflow protocol
- **Ci**: Allow the skills scope in commitlint
- **Desktop**: Show the six-step default flow in the canvas specimens and comments
- **Review**: Take review out of the default workflow cycle
- **Deps**: Add @xyflow/react to the design system and resolve it in the webapp

### Fixed

- **Webapp**: Escape the quotes in the colour swatches showcase
- **Pr**: Address review feedback for 333
- **Desktop**: Close menus on a press outside them over a canvas
- **Pr**: Address review feedback for 330
- **Pr**: Address review feedback for 329
- **Pr**: Address review feedback for 328

## [0.104.0] - 2026-09-29

### Added

- **Desktop**: Call agents sessions throughout the interface
- **Desktop**: Search every setting from the settings sidebar
- **Desktop**: Find settings by the values their selects offer
- **Desktop**: Publish plans on realtime and make their presence channels private
- **Desktop**: Add the avatar stack to the design system and its showcase
- **Desktop**: See who is on a plan and follow its edits and comments live
- **Desktop**: Show the reader and everyone's handle in the plan presence stack
- **Desktop**: Name each face of an avatar stack in an instant hover pill

### Fixed

- **Desktop**: Make the idle and completed session states feminine in French
- **Pr**: Number the test steps after their checkbox so GitHub shows the order
- **Desktop**: Drop the native clear cross from search fields
- **Desktop**: Let a refused plan presence channel leave the changes channel running

## [0.103.0] - 2026-09-29

### Added

- **Desktop**: Let the application page switch the sidebar to icons only
- **Desktop**: Add an icons-only compact mode to the design system sidebar
- **Desktop**: Store the compact sidebar preference in user settings
- **Desktop**: Let the application page reorder and hide the sidebar pages
- **Desktop**: Add the SidebarPagesEditor to the design system and its showcase
- **Desktop**: Store the sidebar page order and hidden pages in user settings
- **Desktop**: Count plugins, when_to_use and hidden skills in the skills budget gauge

### Changed

- **Desktop**: Draw the compact sidebar buttons as 40px squares
- **Plan**: Move detailed procedures out of skill.md into references
- **Resolve**: Move detailed procedures out of skill.md into references
- **Pr**: Move detailed procedures out of skill.md into references
- **Start**: Move detailed procedures out of skill.md into references

### Fixed

- **Desktop**: Keep an empty pane droppable in the compact sidebar

## [0.102.1] - 2026-09-28

### Changed

- **Desktop**: Run the quiet websocket test against a stand-in so ci needs no desktop install

## [0.102.0] - 2026-09-28

### Added

- **Desktop**: Add a security & access page listing the account's devices and browsers

### Changed

- **Desktop**: Add the MenuBarPanel and LivePill entries to the design system showcase
- **Desktop**: Draw the menu bar panel with the design system's MenuBarPanel
- **Desktop**: Give the security page's sections their icon and title headers
- **Desktop**: Extract the live pill into the design system as LivePill

### Fixed

- **Desktop**: Stop a realtime channel closed mid-handshake from crashing the main process
- **Desktop**: Sign out of this session only, not every device on the account

## [0.101.0] - 2026-09-28

### Added

- **Desktop**: Add a quick settings page to turn the sheet off and arrange its switches
- **Desktop**: Reduce the quick settings sheet to five switches with no heading
- **Desktop**: Group the notifications page under its own caption in the settings rail
- **Desktop**: Add a quick launch settings page with its repository, launch mode and background start
- **Desktop**: Add a split view settings page with the pane new agents open in
- **Desktop**: Give the profile its own settings page with a description of what it changes
- **Desktop**: Move the usage card switch to the claude code settings page
- **Desktop**: Add an agents settings page with a default model and an archive confirmation
- **Desktop**: List keyboard shortcuts as setting rows with a description and their keys
- **Desktop**: Add a code & reviews settings page with syntax theme families and a code font size

### Changed

- **Desktop**: Mock the model list in the config handlers suite

## [0.100.0] - 2026-09-28

### Added

- **Plan**: Link the planner to its plan instead of a ticket
- **Desktop**: Link planners to their plan from the first write, with a badge, a picker and a plan page banner
- **Desktop**: Merge the account and settings modals into one window with a sidebar
- **Desktop**: Add a settings rail to the page modal, full height with no title band
- **Desktop**: Move the switch knob edge by edge and stretch it on hover
- **Pr**: Write how-to-test steps as checkable boxes for the reviewer

### Changed

- **Desktop**: Drop the right border of the skills rail
- **Desktop**: Share the tab strip's edge-by-edge pill motion

## [0.99.0] - 2026-09-28

### Added

- **Review**: Present a scored draft and ask before posting, per repo settings
- **Desktop**: Add a review tab and a review language to repository settings
- **Desktop**: Draw the app icon on the macOS grid with a white background
- **Landing**: Replace the download buttons with a waitlist form backed by Supabase
- **Landing**: Move the theme playground into the desktop gallery as a themes page
- **Landing**: Add search, theme grid and used-by to the desktop design system
- **Landing**: Give the design system a home page and move its galleries under it
- **Landing**: Add a halves layout to tone cards
- **Landing**: Serve the design system on design.magic-slash.io

### Changed

- **Landing**: Rename the marketing route group and vocabulary to showcase

## [0.98.6] - 2026-09-25

### Added

- **Landing**: Give every page a descriptive tab title in the reader's language
- **Landing**: Add a plans band to the desktop page
- **Landing**: Drive the dev server scene by scroll, framed on its menu
- **Landing**: Open the desktop hero on the overload illustration
- **Landing**: Illustrate the spec and commits control cards
- **Landing**: Illustrate the plan step on the workflow page
- **Landing**: Reword the footer tagline
- **Landing**: Trim the opener of the download reassurance line
- **Landing**: Open the download page on the jetpack illustration
- **Landing**: Close the home page on a white jetpack over plain black
- **Landing**: Illustrate the repository and storage security cards
- **Landing**: Redraw the plan sharing card with black line avatars
- **Landing**: Draw the team band with the app's own components
- **Landing**: Illustrate the desktop pillar card
- **Landing**: Replace the mac card with a made-to-measure one
- **Landing**: Draw the tasks card with the app's own board
- **Landing**: Name the plans in the app band and show its window whole
- **Landing**: Illustrate the workflow cards
- **Landing**: Replace the animated hero orbit with an illustration
- **Landing**: Illustrate the commit guard card
- **Landing**: Draw the repository settings with the app's own components
- **Landing**: Draw the skills window with the app's own components
- **Desktop**: Filter plans by status, search and repository

### Changed

- **Landing**: Draw the shortcuts and plan sharing cards in amber
- **Landing**: Play the desktop before/after entrance off one trigger, faster
- **Landing**: Drop the workflow hero aura
- **Landing**: Draw the reference nav glyphs in ink
- **Landing**: Draw the skills timeline in black
- **Landing**: Paint every page on white
- **Desktop**: Move the repository list and page header into the design system
- **Desktop**: Move the skills page blocks into the design system

### Fixed

- **Desktop**: Notify on every new pr review or comment, including those missed while closed
- **Landing**: Round the focus ring on the branches card
- **Desktop**: Keep the active tab in view when the tab strip scrolls

## [0.98.5] - 2026-09-25

### Added

- **Desktop**: Show only the checklist header once onboarding is complete
- **Desktop**: Show a loader while the plans list loads
- **Desktop**: Show a spinner while the tasks board switches repository
- **Plan**: Invite people onto a plan on a personal repository

### Fixed

- **Desktop**: Stop granting the git -C permission rules claude code warns about
- **Desktop**: Keep the board columns rounded after switching repository

## [0.98.4] - 2026-09-24

### Added

- **Plan**: Move the rework and share buttons into the sticky bar

## [0.98.3] - 2026-09-24

### Added

- **Plan**: Share a plan from a button in its header
- **Desktop**: Add a share button to the design system
- **Desktop**: Pick who may edit a plan and tell readers when they cannot
- **Desktop**: Read and write a plan's edit policy and its collaborators
- **Plan**: Let a plan's author choose who may see and edit it, with invitations

### Changed

- **Desktop**: Read only the selected repository on the tasks page

### Fixed

- **Pr**: Address review feedback for 305
- **Plan**: Report a refused status change in the webapp instead of the raw error

## [0.98.2] - 2026-09-23

### Added

- **Plan**: Open a line's discussion in a bubble under the pointer instead of a side rail

### Changed

- **Plan**: Draw the spec header card's text with the design system's text component
- **Plan**: Fill the spec's inner cards instead of outlining them

## [0.98.1] - 2026-09-23

### Added

- **Plan**: Show each revision's diff inline in the plan history, folded past 30 lines
- **Plan**: Draw a spec's header, framing decisions and sizing as cards
- **Plan**: Give /magic:plan-change its own image

### Fixed

- **Desktop**: Recognise a comment on a whole line made of several blocks

## [0.98.0] - 2026-09-23

### Added

- **Desktop**: Move a plan's tabs under its heading and add an Idea tab
- **Plan**: Add an in-progress status for a plan being implemented
- **Plan**: Let anyone on a plan set its status by hand, and record each change in its history
- **Desktop**: Show a plan's history in its own tab, one revision selected at a time
- **Desktop**: Show a plan's edit history, by hand or with claude, on its page
- **Desktop**: Add a timeline row to the design system
- **Desktop**: Record plan spec revisions and link events in the database
- **Desktop**: Rework a plan from its page with /magic:plan-change
- **Plan**: Add /magic:plan-change and declare it in every skill list
- **Desktop**: Pin external links to a plan, with the tool detected from the address
- **Desktop**: Edit a plan's spec in place, with formatting, shortcuts and undo
- **Desktop**: Count the comments on a plan in the list
- **Desktop**: Comment a plan line by line in the margin
- **Desktop**: Edit a plan in place, as a member of the organization
- **Desktop**: Let organization members write a plan's content columns
- **Desktop**: Comment on a plan, anchored in the text, with its author
- **Landing**: Draw the tasks window with the app's own components

### Changed

- **Desktop**: Share the diff annotation between the file preview and other callers
- **Readme**: Count nine skills and document /magic:plan-change
- **Desktop**: Draw a pinned claude artifact with claude's own mark
- **Desktop**: Give a plan's idea its own section heading and a caption
- **Desktop**: Draw the tasks page from one design system component

### Fixed

- **Plan**: Record every spec save as its own revision, diffed from the prior text
- **Pr**: Address review feedback for 304
- **Pr**: Address review feedback for 303
- **Desktop**: Focus a plan comment box without scrolling the page
- **Desktop**: Order the member-edit migration after the plan comments check
- **Desktop**: Let a plan comment be written and read back
- **Pr**: Address review feedback for 302

## [0.97.1] - 2026-09-22

### Added

- **Desktop**: Grow the expanded overlay into the title bar
- **Desktop**: Stagger the tab pill's two edges
- **Desktop**: Remember the info panel per agent
- **Pr**: Keep the PR description short and bulleted, per repo

### Changed

- **Desktop**: Drop canChangeAgentType with its last caller
- **Desktop**: Let CopyButton own the setup wizard's copy state
- **Readme**: Show the current wordmark
- **Deps**: Bump vitest from 5.0.0 to 5.0.1
- Delete the assets and folders nothing references any more

## [0.97.0] - 2026-09-21

### Added

- **Resolve**: Put the fix description on its own line, in plain words

### Changed

- **Desktop**: Move the tasks page into the design system
- **Desktop**: Move the repository settings into the design system
- **Plan**: Move the two pinned bars onto StickyBar

## [0.96.9] - 2026-09-20

### Changed

- **Desktop**: Move the skills warnings into a NoticeCard
- **Desktop**: Move the skills budget section into the design system
- **Desktop**: Move the skills list and rail into the design system
- **Desktop**: Move the read-only skill document into the design system
- **Desktop**: Move the skill editor form into the design system

## [0.96.8] - 2026-09-20

### Changed

- **Desktop**: Log why an avatar could not be read

### Fixed

- **Desktop**: Stop serving a replaced avatar from cache for an hour
- **Desktop**: Stop reporting success for an avatar never written
- **Desktop**: Keep a saved avatar from reverting to the cached copy

## [0.96.7] - 2026-09-20

### Added

- **Desktop**: Redraw the what's new dialog, themed and sized to content
- **Desktop**: Offer thirty drawn avatars, and default to one of them
- **Landing**: Draw the plans window with the app's own components

### Changed

- **Landing**: Repaint the site from indigo to blue
- **Landing**: Reopen the features page, the FAQ and the changelog on a white split band
- **Landing**: Draw the eight skill cards instead of mocking them up
- **Landing**: Flatten the colour cards and drop the dark grounds
- **Landing**: Move the primary and the blue surfaces onto the ramp
- **Landing**: Show the site's palette on the design-system page
- **Landing**: Name the disabled button fill by its new colour
- **Landing**: Point four arrows at the download button
- **Landing**: Strip the invitation panel back to one drawing
- **Landing**: Name the logo in one place

### Fixed

- **PR**: Leave a template's checkboxes unticked, configurable per repo, and pair them by section before label rather than by total
- **Landing**: Put the Tasks plate back on its family's ground

## [0.96.6] - 2026-09-18

### Added

- **Desktop**: A settings card that owns the rules between its rows — so a hairline can no longer trail the last setting, or outlive a row that is no longer there
- **Desktop**: A health card and a repair list: whether something is working, and the one button, command or page that fixes each fault under it
- **Desktop**: A disclosure card for what a feature records and what it never touches — two columns rather than a paragraph nobody reads
- **Desktop**: A theme preview grid, every theme as a little window, beside the swatches the quick-settings sheet already had
- **Desktop**: Settings rows take a stepper, and a help line can end in the keys the setting also answers to
- **Desktop**: The account and settings overlays are now as wide as their content and no wider, and their pages sweep in the direction of the tab you pressed

### Changed

- **Desktop**: The notifications page is the design system's, and the optimistic write under every switch is a hook the cards can be built from
- **Desktop**: The application page too — six hand-drawn plates, nine rows of label-over-help and a hand-rolled red strip gone, the machine setup card included
- **Desktop**: The appearance page as well, where the interface scale is one stepper instead of three bordered buttons and a number
- **Desktop**: A dialog's header lays its title, its tabs and its buttons on three tracks, so a title too long for the band is ellipsed rather than run under the pills
- **Desktop**: One alert shape for every card that carries one, where three near-identical ones were about to exist

### Fixed

- **Desktop**: A page sliding in no longer arrives with a side of each card sliced off — the padding travels with the page instead of clipping it

## [0.96.5] - 2026-09-17

### Added

- **Desktop**: One picker for the whole app — a `Select` in the design system, replacing four hand-built dropdowns and eighteen native ones whose popup macOS drew in its own colours
- **Desktop**: The account card can front a service, so the Atlassian connection is the same card as the cloud account — with a band for a credential the service has started refusing
- **Desktop**: A keycap component, with the modifier glyphs set a rung above the letters so `⌘` no longer reads smaller than the `N` beside it
- **Desktop**: An organization card: the roster, the invitations and the two ways out, in one component
- **Desktop**: The settings blocks joined it — a setting row, a list of facts, a plan gauge, a table of figures and a language card

### Changed

- **Desktop**: The Connections tab's Atlassian card is the account card now, and its revoked state is a band inside it rather than a hand-built strip
- **Desktop**: The About card opens on the product's own mark, and its changelog link goes through the app like every other outside link
- **Desktop**: Every keyboard shortcut is drawn by one component, on the shortcuts tab and in the zoom help line
- **Desktop**: The organization page is wiring only, and the count beside its heading is drawn quiet like the repository lists'
- **Desktop**: The Claude Code page is five design-system blocks — the account, the two pickers, the plan gauges and the spend table
- **Desktop**: The language page is one card, and the app has a single list of languages where it carried three copies of it

## [0.96.4] - 2026-09-17

### Added

- **Desktop**: The account card is a table — one row per setting, with a username you can pick (unique, checked as you type) and the date the password last changed
- **Desktop**: The account checklist moved into the design system on the pull request card's shape — one line per step, and the next one unfolds itself to say where to fix it
- **Desktop**: The profile card joined it — the same table, with each field edited behind a modal instead of six controls stacked in a card
- **Desktop**: An email change is confirmed by a link instead of a code, and the app notices it without a restart
- **Landing**: A page that greets you when an email change is confirmed, logo and all

### Changed

- **Desktop**: A password field spaces its bullets, so they read as marks rather than as a grey bar
- **Desktop**: One SectionHeader in the design system, where the same heading was drawn eighteen different places
- **Desktop**: The section headers above the account and checklist cards are gone — both cards name themselves
- **Desktop**: The plans list is capped at the repository page's width
- **Desktop**: Dialogs have room — a wider gutter, larger fields, and every button drawn by the design system
- **Ci**: The Supabase auth config is driven from the environment, so a config push can no longer send this machine's localhost to production

### Fixed

- **Desktop**: A failed read at startup can no longer become an unhandled rejection, and the auth handler tests cover the email-change watch

## [0.96.3] - 2026-09-16

### Added

- **Desktop**: Item and PlanItem in the design system — one row shape for the plans and repositories lists, flush, with a radius only at the two ends of the stack
- **Desktop**: A WhatsNewDialog in the design system, typeset like the public changelog
- **Desktop**: The release notes dialog is redrawn and says which day the version shipped
- **Desktop**: An Input in the design system — one line or several, four rungs, two grounds
- **Desktop**: The sign-in screen takes the whole window, on the release mesh behind a glass card, and the debug menu can open it at any time
- **Desktop**: An AccountCard in the design system, one card for both signed-in states
- **Desktop**: The "+N more commits" line is a control — pressing it sweeps the hidden commits open

### Changed

- **Desktop**: The plans and repositories lists are drawn with Item
- **Desktop**: Every text field is drawn with Input, and INPUT leaves theme/controls.ts
- **Desktop**: The account card is drawn with the design system and loses its border
- **Desktop**: The account avatar wrapper is gone — three of its four surfaces no longer existed
- **Desktop**: The button has more air on both axes and rises under the pointer

### Fixed

- **Desktop**: A field takes the width its form gives it — the design system input was silently overriding every caller asking for a narrow one
- **Landing**: The drawn title bar shows the account, and the sidebar's fourth row is the repositories

## [0.96.2] - 2026-09-16

### Added

- **Desktop**: The repositories list is redrawn — no border, the name and its GitHub status as labels, the path underneath, and the remote and agent count gathered at the right edge
- **Desktop**: A Button component in the design system, seven sizes and nine tones, replacing the seven hand-kept button constants the app had grown

### Changed

- **Desktop**: The repositories page drops its heading and keeps its one action, now a design-system button
- **Desktop**: A banner takes its actions as data rather than as rendered buttons, so every banner draws the same control at the same size in its own colour — and ranks a pair by itself
- **Desktop**: The script card's stop control is that same button

### Fixed

- **Desktop**: Leaving a repository's settings sweeps back the way it arrived instead of repeating the arrival, and no longer clips the page against the pane's edge on the way
- **Desktop**: Checking for updates from the account menu no longer reports a red failure when it finds one

## [0.96.1] - 2026-09-16

### Added

- **Desktop**: ⌘;, ⌘J, ⌘T and ⌘P close the page they opened, the way ⌘, already closed the quick settings sheet. Pressing another page's chord still switches to it rather than dismissing

### Fixed

- **Desktop**: Team repositories are back in the settings list. The organizations they group under were only ever fetched by the pages that manage them, so the list showed the personal repositories and swallowed every shared one
- **Desktop**: Leaving a dialog by any route other than its close button or Escape no longer strands it on a sub-page, so the next open lands on the page's home

## [0.96.0] - 2026-09-16

### Added

- **Desktop**: The account is in the title bar, as a dropdown carrying your name and address, the five pages behind them — account, organization, connections, Claude Code, about — plus checking for updates and signing out
- **Desktop**: The settings window is the repository list and nothing else. Everything that was a preference opens from the quick settings sheet, everything that was an identity opens from the account menu, and both open as a dialog in the middle of the window
- **Desktop**: A keyboard shortcuts page listing every chord the app answers to, Tasks and Plans included — they were missing from it for as long as it existed
- **Desktop**: ⌘, opens and closes the quick settings sheet, where it used to open the settings window; ⌘P opens the repositories

### Changed

- **Desktop**: Every dialog wears the same header — a mark, a name, the pages in the middle when there are several, and the two buttons that expand or close it — drawn by the design system rather than written twice
- **Desktop**: Dialogs have no border, no rule under the header, and the same corners; a click on the dimmed app around a page overlay closes it, unless the press started inside and you were selecting text
- **Desktop**: The quick settings sheet drops "start at login" and the PR watcher — settings you decide once when you set the machine up — and its sections now arrive one after another from the top rather than all at once
- **Desktop**: The card reporting whether usage recording reaches the server sits beside the switch it is about, instead of under the version number where nothing else mentioned recording

### Fixed

- **Desktop**: The split view has one switch instead of two. The settings card armed a feature flag and the quick settings tile turned the split on, and both had to be set before the window would divide — so a lit switch could do nothing
- **Desktop**: A toast is no longer drawn behind the dialog or the sheet that produced it

## [0.95.2] - 2026-09-15

### Added

- **Desktop**: The debug menu can simulate a broken machine setup, so the setup screens can be seen without breaking the machine
- **Desktop**: The quick settings sheet opens the full app settings, instead of making you leave the sheet to get there

### Changed

- **Desktop**: The tab strip is drawn by the design system rather than by hand in the renderer

## [0.95.1] - 2026-09-15

### Added

- **Desktop**: The quick settings sheet says how far the chosen theme reaches, on the line directly under the swatches: one tile matches Claude Code to it in the terminals, and a picker beside it sets which appearance the file preview highlights code in

### Changed

- **Desktop**: The "Left" and "Right" chips over the sidebar's two lists are drawn with the design system's label instead of by hand

### Fixed

- **Desktop**: A quick settings tile with no caption shows its name on the sheet's opaque plate. The old pill was a see-through shape over the frosted window and could barely be read
- **Desktop**: Turning notifications off now darkens every kind on the sheet rather than leaving lit circles under a red bell. Nothing is written while it is off, so every kind comes back as it was left

## [0.95.0] - 2026-09-15

### Added

- **Desktop**: A quick settings sheet pulls down from the title bar, the way macOS opens its Control Center. One sheet holds the machine's setup verdict, the eight themes as swatches you pick by looking, the interface scale, every notification switch, the feature toggles and the language as flags — and the app frosts over behind it while it is down
- **Desktop**: The title bar says so while notifications are off, and pressing that notice opens the sheet where the switch is
- **Desktop**: Every design system component stands on one seven-rung size ladder. A size can be changed at a call site in one word instead of being a reason to edit the component
- **Desktop**: The pull request card finished its move to the shared `design-system/` folder, along with its review threads and its check list
- **Desktop**: The banner has a pinned band layout, and the avatar falls back to initials when there is no picture

### Changed

- **Desktop**: The normal/split switch is gone from the title bar. The split view is a tile on the quick settings sheet now, and it turns the split on rather than merely allowing it
- **Desktop**: The tally, the check list and the ticket labels are drawn with the design system's own text and label components
- **Desktop**: The confirmation dialog is built on the design system's modal, and the action chip left over from the button migration is gone

### Fixed

- **Landing**: The window drawn on the home page and in the design system showcase was missing the quick settings toggle the app carries. Both drawings render the real component, so they now show it too

## [0.94.10] - 2026-09-15

### Added

- **Desktop**: The update flow is a dialog that holds the screen, from the release found at launch to the relaunch: the version found, then the download running, then a five second countdown before the app restarts into it. The button that used to sit at the foot of the left sidebar is gone, and with it the last slot in that column
- **Desktop**: The uncommitted changes card says when there is nothing in flight instead of disappearing. It only says so when the branch is not ahead either, so the sentence and the commit card under it can never disagree

### Changed

- **Desktop**: The repository card's own empty state is gone. It could never appear: the app passed it only when a branch existed, and a branch that exists was one of the three things that had to be absent for it to draw

## [0.94.9] - 2026-09-14

### Changed

- **Desktop**: Both agent sidebars are drawn by the shared `design-system/` folder. A column takes data and callbacks rather than ready-made elements, and a card draws its own blocks instead of receiving them in slots
- **Desktop**: A planning agent has a column of its own. It holds what the agent is spending and the spec being written, and nothing else: no ticket card, no repository cards, no add-repository box, because a planner has no branch, no diff and no pull request for them to show
- **Desktop**: The repository picker is a shared component now, on a new `Modal` foundation. Every row wears the repository's own colour, so the picker matches the card a click adds to the sidebar

### Fixed

- **Desktop**: The Claude usage card no longer fetches the account and keeps a 30 second timer running when it has been switched off

## [0.94.8] - 2026-09-14

### Fixed

- **Landing**: An unescaped apostrophe in the design system's `SelectIcon` page failed the production build. The site deploys again

## [0.94.7] - 2026-09-14

### Added

- **Desktop**: A select can mark the row that is in force — a check and the accent — and size its own panel, so a menu opened from the 230px column no longer overhangs it. Its rows may carry their own marks when they are kinds rather than one repeated action
- **Desktop**: A label can wear a colour from the palette
- **Desktop**: The script card moved into the shared `design-system/` folder
- **Desktop**: The agent info sidebar moved into the shared `design-system/` folder
- **Desktop**: The repository card moved into the shared `design-system/` folder
- **Desktop**: The scripts trigger takes a class of its own
- **Desktop**: `SelectIcon` takes a controlled open, so a drawing can play the menu on a timer
- **Desktop**: The pull request card moved into the shared `design-system/` folder
- **Desktop**: `ButtonIcon` has a busy state
- **Desktop**: The uncommitted changes card moved into the shared `design-system/` folder
- **Desktop**: `CommitLine` and `CommitCard` moved into the shared `design-system/` folder
- **Desktop**: The switch has a liquid glass variant

### Changed

- **Desktop**: The agent sort opens from a select rather than a bare button: a chevron says it opens a list before it is pressed, and the option descriptions are gone — the labels say what they do
- **Desktop**: A review thread states itself with a label instead of an outline
- **Landing**: The sort menu, the running script, the info sidebar and the sidebar illustrations are drawn with the real components instead of copies, so the drawings cannot fall behind what they draw
- **Deps**: The linters group moved up two versions

### Fixed

- **Landing**: The scripts step of the storyboard is framed on its trigger

## [0.94.6] - 2026-09-13

### Added

- **Desktop**: The settings switch moved into the shared `design-system/` folder. Its knob is a pill rather than a circle, and it comes in the three sizes `Label`, `Status` and `ButtonIcon` already use — `sm` (40×24), `md` (48×28) and `lg` (56×32). The knob stretches while pressed and settles at the far end

### Changed

- **Landing**: The switch in the "It works your way" card is the real component instead of a track and knob built by hand, so the drawing cannot fall behind the control it draws

## [0.94.5] - 2026-09-13

### Fixed

- **Landing**: An unescaped apostrophe in the design system page failed the production build. The site deploys again

## [0.94.4] - 2026-09-13

### Added

- **Desktop**: The window's title bar moved into the shared `design-system/` folder. Its panel toggles are `ButtonIcon`s carrying lucide's `PanelLeft`/`PanelRight` pair, so the mark says what the click does, and the archive control is a `Label`

### Changed

- **Desktop**: The coder/planner switch is gone from the title bar. An agent's kind is still set in the settings
- **Landing**: The drawn window's title bar is the real component instead of two SVGs copied out of the app

### Fixed

- **Landing**: The focus ring on the ticket card follows the card's corners instead of coming out square

## [0.94.3] - 2026-09-13

### Added

- **Desktop**: Eleven more components moved into the shared `design-system/` folder — the whole left sidebar, the agent row, the sidebar menu, the status pill and its picker, the branch card, the repository card header, the scripts menu, the Claude usage card, the agent identity card, the editable title and the loader
- **Landing**: The design system page is served in production

### Changed

- **Landing**: The sidebar, the ticket cards and the limits gauge are the real components instead of hand-drawn reproductions, so they cannot fall behind the app again
- **Desktop**: `ButtonIcon` takes a size, and the app's action chips use it; `Label` gains a middle rung on its scale

### Fixed

- **Desktop**: The status wrapper fits its own pill

## [0.94.2] - 2026-09-13

### Added

- **Desktop**: Nine primitives now live in a shared `design-system/` folder that both the app and the site compile — `Icon`, `Text`, `Avatar`, `Label`, `Banner`, `Card`, `ButtonIcon`, `ProgressBar` and the agent context card — so a component drawn once is the same drawing everywhere
- **Landing**: A design system page at `/design-system`, with every extracted component, its variants, its props, and the eight desktop themes to try them on. The web one moved to `/design-system-web`

### Changed

- **Desktop**: Every badge in the app is one `Label` — the ticket id, a plan's number, a repository, the Claude Code chip, the account, the cost and the duration — where each used to respell the same shape by hand
- **Desktop**: Every progress bar is one `ProgressBar`, and a gauge's warning step is orange rather than yellow: yellow is what this app gives a pending state
- **Desktop**: `lucide-react` belongs to the design system, so neither app carries a version of its own. GitHub's mark, which the library dropped, is drawn by the app
- **Landing**: The agent context card on `/features` and on `/desktop` is the real component instead of a hand-drawn reproduction, so it cannot fall behind the app again

### Fixed

- **Landing**: The Vercel build no longer fails to resolve the shared components' dependencies

## [0.94.1] - 2026-09-12

### Changed

- **Desktop**: The banner saying an agent is already on a ticket now stands apart from the body below it, with no outline and a larger mark

## [0.94.0] - 2026-09-12

### Added

- **Desktop**: Every plan now carries a short sequential number, `#7`, unique within the organization it is visible in — the badge sits left of the title in the plans list, on a plan's page and in its pinned bar, exactly where a ticket wears its key
- **Desktop**: A repository card's name is now a badge in that repository's own colour, and clicking it opens the repository's settings
- **Desktop**: The pull request card draws its checks as a ring — the share of passed, failed, running and skipped, beside the count
- **Desktop**: The agent context card is headed by a Claude Code label, with the model, the cost and the session's duration beside it

### Changed

- **Desktop**: The repository card is rebuilt on one chip: the script, editor, GitHub and remove controls are 24px squares on the ground the ticket badge uses, and the branch, changes, commits and pull request blocks have given up their outlines
- **Desktop**: A branch's commits are drawn on a vertical timeline, one tick per commit
- **Desktop**: The left sidebar speaks the same vocabulary — the sort and new-agent controls, the Claude usage card and its account chip
- **Desktop**: The plans list wears chips for the repository, the author and the ticket count, its status is a round plate beside the creation date, and the list has lost its frame
- **Desktop**: A ticket's detail page starts higher, with no rule between its head and its body
- **Desktop**: An agent's description holds its size and hides its pencil at rest

### Fixed

- **Desktop**: The plans list is ordered by when each plan was started, which is also the date it shows — it was ordered by the last edit while showing the creation date, so the dates ran out of order down the column

## [0.93.0] - 2026-09-12

### Added

- **Desktop**: An agent with no ticket now offers to pick one — the empty badge opens Tasks in picking mode, where clicking a card attaches that ticket instead of opening it
- **Desktop**: A ticket's page can take an agent off the ticket, leaving the agent itself running
- **Desktop**: The agent's description saves with Enter, Shift+Enter starts a new line, and its Save button is gone

### Changed

- **Desktop**: The ticket id in the right sidebar wears the same badge as a Tasks card, on its tracker's own ground
- **Desktop**: Every card in the right sidebar carries the same padding
- **Desktop**: The agent's title and description show their ground on hover only, and carry no border in either state

### Fixed

- **Desktop**: The gap above the pull request card matches the gaps between the blocks above it

## [0.92.1] - 2026-09-12

### Changed

- **Desktop**: The names of the files being modified, and every part of an inline comment card, are drawn in the app's own face instead of the code's monospace
- **Desktop**: The repository card in the right sidebar has as much padding above its header as under its last row

### Fixed

- **Desktop**: The board's pinned column headings no longer show the cards sliding past through their rounded corners
- **Desktop**: The plan link on a ticket's page no longer blinks

## [0.92.0] - 2026-09-11

### Added

- **Desktop**: Plans, Tasks, Skills and Settings are one overlay with four tabs, so moving between them no longer closes a modal and opens another
- **Desktop**: The Settings tab is named after the signed-in account, with their photo, rather than after a gear
- **Desktop**: A plan's tickets carry their tracker's badge and their state read live off GitHub or Jira, and open in the app instead of in the browser
- **Desktop**: A ticket's page names the plan it was filed from, and opens it
- **Desktop**: A plan's pinned bar carries the plan's title and status once the heading has scrolled behind it
- **Desktop**: The page overlay can be taken full screen, with the button in its header or ⌘⇧F
- **Desktop**: A plan opens on a page of its own, with its spec and the epic and stories it created
- **Desktop**: A spec too large to sync says so, rather than leaving an empty panel
- **Desktop**: A repository's colour can be picked straight from its closed row, without opening the modal
- **Desktop**: A repository's colour is picked from a grid of thirty-six
- **Desktop**: The Team page becomes a Plans page, listing every planning session you can see
- **Desktop**: A new file's lines count as additions in a review's diff stat

### Changed

- Relicensed under PolyForm Shield 1.0.0, replacing MIT
- **Desktop**: Settings and Skills fill the width they are given instead of stopping at a reading measure
- **Desktop**: Going full screen animates, and stops under the app's own title bar so the window stays draggable

### Fixed

- **Desktop**: A full-screen overlay's header no longer falls inside the window's drag region, where its close and full-screen buttons stopped responding
- **Desktop**: A malformed plan id is refused, and a spec past the sync ceiling is no longer re-uploaded on every change
- **Desktop**: The plans list tells a failed read from an empty one, and a repository filter changed twice in a row cannot settle on the older answer
- **Desktop**: Every changed file row in a review carries a path it can open

## [0.91.3] - 2026-09-11

### Added

- **Desktop**: The board's filter bar stays pinned to the top of the page while the board scrolls, and the column headings pin underneath it
- **Desktop**: A filter for whether a ticket has an agent on it, offered only on a board somebody is actually working
- **Desktop**: A ticket page keeps its epic, its priority and the agent banner in the side column once the title has scrolled behind the pinned bar

## [0.91.2] - 2026-09-11

### Added

- **Desktop**: The board names the active sprint on a chip beside the repository picker
- **Desktop**: Each board column is read with a page budget of its own, so a long backlog can no longer empty the blocked and in-progress columns
- **Desktop**: The blocked column has a budget of its own too, built from the statuses the project itself calls blocked
- **Desktop**: A column whose read stopped at its budget shows `100+` rather than a count that reads as a total
- **Desktop**: The search box reaches the whole sprint when a column is short, instead of only filtering the tickets already loaded

### Changed

- **Desktop**: A sprint column and a repository's open GitHub issues are read a hundred at a time rather than fifty

## [0.91.1] - 2026-09-11

### Added

- **Desktop**: A board card shows the ticket's priority beside its id, and wears a green mark and border when an agent is already on it
- **Desktop**: A ticket page carries a green banner when an agent is already working on it, with a button that opens that agent
- **Desktop**: The start button is withheld on a ticket that is finished or already has an agent

## [0.91.0] - 2026-09-11

### Added

- **Desktop**: The tasks modal is a board of four columns (blocked, backlog, in progress, done), every ticket on a card carrying its tracker's mark, a copy link and a start button
- **Desktop**: A ticket someone else already has an agent on is shown rather than hidden, and marked as taken
- **Desktop**: The done column has work to show: the current sprint's finished tickets, and the issues closed in the last fortnight
- **Desktop**: The board shows one repository at a time, picked at the top, and the choice is remembered on the account

### Changed

- **Desktop**: The language picker spaces out its entries
- **Landing**: Band subtitles are set at the size of their key points

## [0.90.0] - 2026-09-11

### Added

- **Desktop**: Every organization member's avatar is shown in the members list, with the generic icon for anyone who has not set one
- **Desktop**: A photo is framed with zoom and pan before it is saved, instead of being centre-cropped automatically
- **Desktop**: The account photo appears in the sidebar and in the settings footer
- **Desktop**: A profile photo can be set and removed from the account tab
- **Desktop**: The private avatars bucket and the `profiles.avatar_url` pointer
- **Desktop**: The avatar object is deleted along with the account
- **Desktop**: The tasks modal opens from the sidebar ticket id

### Changed

- **Desktop**: An organization member's avatar is readable by their co-members, and by nobody else: the read policy widens to the one blessed object per user, while writes and deletes stay private
- **Desktop**: The duplicate display name helper in the config layer is dropped

### Fixed

- **Desktop**: The avatar crop preview is drawn instead of staying blank: the canvas is measured once it is actually mounted
- **Desktop**: Escape closes the crop dialog without taking the settings sheet behind it

## [0.89.0] - 2026-09-10

### Added

- **Landing**: The site is rebuilt around the whole cycle: new homepage hero, header menus and footer, plus the workflow, features, application, download, changelog and FAQ pages
- **Landing**: New homepage bands on security and privacy, on what a team shares, on the skills beside a Claude Code run, and on who the app is built for
- **Landing**: Privacy and terms pages
- **Landing**: The design system gains card tones, a split feature arrangement, a collapse row and a seeded diffuse wash
- **Desktop**: Long diff hunks fold to their last 30 lines
- **Desktop**: The discuss agent opens on its ticket with a short prompt
- **Desktop**: The repository groups are labelled in the agents sidebar
- **Desktop**: The planner spec card carries the repo mark
- **Plan**: The agent flips to planned once the tickets exist
- **Resolve**: Each repo chooses how much a review reply says

### Changed

- **Landing**: The cloud, story and best-practices pages are dropped from the site
- **Landing**: The section entrances play on scroll, and every cursor is drawn with the workflow page's pointer
- **Landing**: The features drawings, the info panel and the desktop page's facts are shared rather than duplicated
- **Deps**: Vitest 5.0.0, globals 17.12.0 and the typescript-eslint linters group

### Fixed

- **Landing**: Mobile pages no longer scroll horizontally
- **Landing**: The hero art stops animating and hides below lg
- **Skills**: `/start`, `/continue`, `/pr`, `/review`, `/resolve` and `/done` call the GitHub MCP tools that actually exist
- **Start**: The bare GitHub issue number is always recorded as the ticket id
- **Desktop**: The configured casing of a repository group label is kept
- **Desktop**: The changelog link points at its own page

## [0.88.0] - 2026-09-03

### Added

- **Landing**: The landing page is rebuilt from scratch
- **Webapp**: A development-only design system page
- **Webapp**: Elevation tokens and a four-rung button ladder
- **Desktop**: The scripts of every package in a monorepo are offered, not just the root ones
- **Docs**: Every skill wears a flat picto icon, `/magic:plan` included — it had none before

### Changed

- **Landing**: The components no band renders are dropped
- **Desktop**: The pull request checklist rows sit edge to edge at one height

### Fixed

- **Desktop**: The connectivity gate is split so its test resolves without react
- **Desktop**: A lost connection is announced in a toast rather than a wall
- **Desktop**: A checkout its own worktree replaces is hidden

## [0.87.0] - 2026-09-02

### Added

- **Desktop**: Pull request comment bodies render their HTML — `<details>` blocks, inline tables, images, `<sub>` footers — sanitised with GitHub's own allow-list, so bot reviews no longer show up as empty cards
- **Desktop**: The pull request conversation panel reads as one chronological list, with a Previous / Next navigator (and Alt+↑/↓) that jumps between comments left on lines of code
- **Desktop**: Resolved review threads wear a green badge in the pull request card and in the conversation panel, so what is done is told apart from what is still open at a glance
- **Desktop**: A review thread can be sent to the agent from the pull request card, as pasted context ready to be read before it is submitted
- **Desktop**: Pull request comment threads open in a sliding panel, with markdown bodies and the diff hunk each thread was written against
- **Desktop**: Pull request review comments are grouped into threads in the pull request card
- **Desktop**: A running server started from the script card can be opened in the browser
- **Desktop**: The Atlassian card moves into a Connections tab

### Changed

- **Desktop**: The bracketed paste wrapper is extracted into a helper
- **Deps**: Bump the linters group with 2 updates
- Improve README

### Fixed

- **Desktop**: Pull request threads are listed by creation date rather than by last reply, so a thread no longer jumps to the bottom when it is answered
- **Desktop**: The script terminal fits its dialog
- **Desktop**: Sending a thread to an agent that closed before the click is reported instead of silently dropped
- **Desktop**: Thread context is pasted as data and capped to the newest threads
- Tracker and review content is treated as data, never as instruction
- **Desktop**: Bash permissions written to the global Claude settings are scoped
- **Desktop**: The Claude prompt is quoted for the shell that launches it
- **Desktop**: The pending close timer is cancelled when the comments panel reopens

## [0.86.6] - 2026-08-28

### Added

- **Desktop**: Two repositories pointed at the same tracker target — one Jira project, or one GitHub repository — share a single block on the Tasks page, whose header names both, instead of drawing the same backlog twice. Starting an agent on such a ticket picks no repository: `/magic:start` resolves the scope itself
- **Desktop**: The onboarding checklist links to Atlassian

## [0.86.5] - 2026-08-28

### Added

- **Desktop**: A GitHub issue's comments are shown on its page, the way a Jira ticket's already were — the panel used to count them and send you to github.com to read them
- **Desktop**: A Jira ticket names the epic it belongs to, between its status and its priority, in the epic's own colour from Jira
- **Desktop**: The backlog sorts by priority and filters by Jira epic, from two new pickers in the filter bar

## [0.86.4] - 2026-08-28

### Added

- **Desktop**: A Jira ticket carries its priority, on its row in the list and on its page — Jira's own arrow, coloured by how urgent it is, and the site's own word for it

### Fixed

- **Desktop**: A tracker's logo tile is centred on the title it heads, on a ticket page and on the Atlassian card in Settings
- **Desktop**: The logo in a ticket page's pinned bar sits on its tile, like every other icon in the app

## [0.86.3] - 2026-08-28

### Added

- **Desktop**: A Jira tasks card names the sprint its tickets are in, next to the repository name
- **Desktop**: Each tracker's logo sits on a framed tile — blue for Jira, grey for GitHub — centred on the whole ticket row, and on the Atlassian card in Settings
- **Desktop**: A Jira ticket's key sits in grey beside the title, where a GitHub issue's number already did

### Fixed

- **Desktop**: A table in a Jira description renders as a table instead of a pile of loose cells; panels and checklists keep their shape too

## [0.86.2] - 2026-08-28

### Added

- **Desktop**: A repository tracked on both GitHub and Jira lists both backlogs in Tasks, one card per tracker
- **Desktop**: The GitHub and Jira logos mark every ticket — in the list, on the ticket page, and in the pinned bar
- **Desktop**: A Jira row carries its labels and its reporter, as a GitHub row already did
- **Desktop**: A Jira ticket's comments are read on its page, with their author and date
- **Desktop**: The Tasks backlog is filtered by repository and searched by ticket id or title

## [0.86.1] - 2026-08-28

### Changed

- **Desktop**: The Team link sits between Tasks and Skills in the sidebar

### Fixed

- **Desktop**: The `read:jira-user` scope is requested, so connecting an Atlassian account no longer fails on the step that verifies it

## [0.86.0] - 2026-08-28

### Added

- **Desktop**: An Atlassian account is connected to Magic Slash by SSO
- **Desktop**: The active sprint's To Do is listed in the Tasks tab for every Jira-tracked repository
- **Desktop**: A Jira ticket's detail is opened and an agent is started on it
- **Desktop**: The resolved PR comments are collapsed to a single line

### Changed

- **Desktop**: The Atlassian client id is passed to the release build

### Fixed

- **Desktop**: The done sprint tickets are filtered server-side and the sprint is probed
- **Desktop**: The ticket id is normalized before its tracker is detected
- **Desktop**: One Jira key pattern is shared between the card and the sidebar
- **Desktop**: The Atlassian connect button is reset on an abandoned consent
- **Desktop**: The parent branch is hidden when it is the current one
- **PR**: The generation is bumped when a connect starts over

## [0.85.0] - 2026-08-27

### Added

- **Desktop**: The spec comments are kept when the spec is expanded
- **Desktop**: The spec comments are handed to its agent from the header
- **Desktop**: A PR comment's link can be copied from the sidebar
- **Desktop**: Comment on the live spec in the agent sidebar

### Changed

- **Desktop**: The icon button is given an opaque glyph
- **Desktop**: Every icon is given an opaque colour
- **Desktop**: The spec comment card is rounded and its quote echo dropped

### Fixed

- **Desktop**: The comments are kept when the send does not reach a pty
- **Desktop**: The spec composer is relocated by quote after a rewrite

## [0.84.1] - 2026-08-27

### Added

- **Desktop**: The traffic-light gutter closes up in fullscreen

### Changed

- **Desktop**: The parent branch is shown at the same type scale as the worktree branch

## [0.84.0] - 2026-08-27

### Added

- **Desktop**: A repository now wears the colour picked in its settings everywhere it appears — on the agent sidebar's cards, in the settings list, in the settings rail and on its own settings page

### Changed

- **Desktop**: Repositories use the same icon as the webapp, tinted, in place of the bare colour dot

## [0.83.0] - 2026-08-26

### Added

- **Desktop**: A running script opens in a modal instead of taking over the main pane
- **Desktop**: The discuss prompt is drafted for you rather than sent straight away
- **Desktop**: Starting an agent on an issue another agent already holds is now blocked
- **Desktop**: The repository card lists the scripts currently running

### Fixed

- **Desktop**: A terminal that exits cleanly drops its buffer instead of retaining it
- **Desktop**: A terminal's output stays readable after its process exits
- **Desktop**: Both agent actions lead with the reason they are unavailable
- **Desktop**: The agent sidebar stays visible on a script terminal

## [0.82.2] - 2026-08-26

### Added

- **Desktop**: Selecting lines in a review opens the comment box straight away, inline under those lines and the full width of the view, and every comment on a file stays open as you read it
- **Desktop**: An issue can be handed to an agent to discuss rather than to build — explain it, refine it or rewrite it, without starting the work

## [0.82.1] - 2026-08-26

### Added

- **Desktop**: An issue's GitHub link can be copied from the tasks list and from the issue's own page

## [0.82.0] - 2026-08-26

### Added

- **Desktop**: Updates download themselves at launch, and the sidebar offers Restart or Later when one is ready
- **Desktop**: The sidebar agent list can be sorted by recency, status or repository
- **Desktop**: A task opens on a page of its own, with the whole issue and a button that starts an agent on it
- **Desktop**: A new agent can be opened in a given repository with a first prompt already typed

### Changed

- **Docs**: The documented desktop update flow matches what the app now does

### Fixed

- **Desktop**: The issue-detail IPC payload is validated before it reaches the renderer

## [0.81.0] - 2026-08-25

### Added

- **Desktop**: A tasks page listing the open GitHub issues of every tracked repository

### Changed

- **Desktop**: The sidebar agent rows no longer show a project color dot
- **Docs**: The release skill forbids `sed -i` for version bumps

### Fixed

- **Desktop**: Task reload responses are sequenced so a stale reload can't overwrite a fresher one

## [0.80.1] - 2026-08-25

### Added

- **Desktop**: The planner spec panel opens at the top of the spec, with a back-to-top control once you scroll away

### Changed

- **Desktop**: The planner spec card no longer shows a description field
- **Plan**: `/magic:plan` no longer writes an agent description in the metadata

## [0.80.0] - 2026-08-25

### Added

- **Desktop**: Pull request comments are listed in the PR card
- **Desktop**: Local review comments are cleared once sent to the agent

## [0.79.0] - 2026-08-25

### Added

- **Desktop**: The file drawer became a review surface for the whole repository — every changed file stacked as a collapsible card in one scroll, GitHub "Files changed" style, opened by clicking any file in the sidebar and scrolled to it
- **Desktop**: A file card shows only its changed regions with a few lines of context, and a header button expands it to the whole file when that is not enough
- **Desktop**: Markdown files get their diff back — raw by default, with a toggle in the card header for the rendered view
- **Desktop**: Comment on a diff, from a floating card anchored to a text selection or to the lines you picked
- **Desktop**: Comment on the rendered markdown too, anchored to the passage you quoted rather than to a line number
- **Desktop**: Hand the whole review to the agent — the floating bar groups every comment by file, sends the compiled text into the active terminal, and copies it for anywhere else
- **Desktop**: The native menu bar carries navigation and quit entries
- **Desktop**: Anyone without a statusline gets a default one
- **Desktop**: The account status card shows a loading placeholder instead of an empty frame

### Changed

- **Desktop**: The review cards are raised off a darker drawer
- **Desktop**: The repository cards are outlined and their branch rows aligned

### Fixed

- **Desktop**: A file's comments are invalidated when its content changes underneath them, and a comment's fingerprint no longer folds in the diff's own line numbers
- **Desktop**: The change navigator stays visible when every file card is folded away, and hides on a one-block review with nothing folded
- **Desktop**: Scrolls inside an anchored panel are ignored instead of moving the view behind it

## [0.78.0] - 2026-08-24

### Added

- **Desktop**: The file preview highlights code in the appearance of the theme in use, so a light theme no longer opens the drawer on a black slab of code. Settings → Appearance can pin it light or dark instead, for anyone who reads code in the opposite appearance to their interface
- **Desktop**: The change bar says what moved in the file — added and removed line counts on the left, and the walk through the changes at the bar's true centre, whatever sits beside it, with its arrows now labelled Previous and Next
- **PR**: Test-step routes link to the pull request's preview deployment

### Changed

- **Desktop**: The sidebar footer drops the docs, changelog and GitHub links
- **Deps**: Vitest 4.1.10 → 4.1.11

## [0.77.1] - 2026-08-24

### Added

- **Desktop**: The file preview scrolls to the first changed line
- **Desktop**: The file preview walks through every change — a floating card counts them, its arrows step from one to the next (Alt+↑ / Alt+↓), and the count follows a hand scroll
- **Desktop**: The file preview shows where its changes sit — a ruler down the right edge marks every changed block, green for additions, red for removals, yellow where a line was edited, with a translucent indicator for the visible window; clicking a mark jumps to that block, clicking the bare ruler jumps roughly there

### Fixed

- **Desktop**: The xterm guard no longer swallows cmd+w

## [0.77.0] - 2026-08-22

### Changed

- **Desktop**: The spec card is headed by the repository being planned against, at the weight the repository cards give it, in place of a `SPEC` label that only ever named the card the panel already is

### Fixed

- **Desktop**: Switching agents no longer lags. The info sidebar's width snaps instead of animating across 300ms of moving layout for the terminal to chase, the terminal is fitted on the frame the switch commits rather than two frames and a 200ms debounce later, and a background agent keeps tracking layout while hidden — the fit that resolved that staleness landed a SIGWINCH, and a full Claude Code repaint, exactly on the frame you switched to it
- **Desktop**: A spec path an agent announces is validated and bound to that agent, and a previewed file is read through the descriptor it was validated on, so nothing outside the repository can be read through the panel
- **Desktop**: Ctrl+W is no longer swallowed by the desktop app

## [0.76.2] - 2026-08-22

### Added

- **Desktop**: An agent has a TYPE — `coder` or `planner` — declared rather than inferred from its status. The sidebar layout, the statuses the picker offers and which status closes the agent all follow the type, so a planner is laid out correctly from its very first render instead of only once a status arrives. The skills announce it (`/metadata?type=`), a new agent takes the type chosen in Settings (`coder` unless changed), and the title bar offers a coder/planner switch for as long as the agent has reported no status. **Requires migrations `20260822090000_agents_type.sql` and `20260822090100_user_settings_default_agent_type.sql`; the second recreates `admin_get_user`, whose `returns table` both clients name column by column, so a database that has not run it breaks the back-office user detail**
- **Desktop**: While an agent is planning, the info sidebar shows the `/magic:plan` spec live in place of the ticket header — the local file, re-read on the `plan:specChanged` ping, so it fills in as Claude Code writes it with cloud sync off and with no network. The terminal stays fully usable beside it (no modal, no backdrop), an expand control opens the same file in the file preview, and at `planned` the spec sits under the ticket that was created from it, both readable at once
- **Plan**: A repository can choose the language its spec is written in, separately from its tickets — `languages.spec` heads the chain `spec` -> `ticket` -> `jiraComment` -> `en`, so a repository that never sets it resolves exactly as it did before the key existed. When the two differ, `/magic:plan` translates the spec's own words into the ticket language rather than recomposing a body from the conversation
- **Desktop**: A plan's status is a select on its page in the webapp, listing both states with the current one visible, rather than a button labelled by the flip it would perform
- **Desktop**: A plan session can be marked done — or reopened — from its own page in the webapp by its author, so a session whose final spec ping never landed no longer sits at "being written" with SQL as the only repair

## [0.76.1] - 2026-08-21

### Changed

- **Desktop**: Plan sessions moved up in the application settings, right under the background-app section

## [0.76.0] - 2026-08-21

### Added

- **Plan**: `/magic:plan` sessions are stored in the cloud and readable on a new `/plans` page in the webapp — the spec, the tickets it created and who ran it, shared with the whole organization on a team repository and with nobody else on a personal one. **Requires migrations `20260821090000_plan_sessions.sql` and `20260821090100_user_settings_plan_sync.sql`: the second recreates `admin_get_user`, whose `returns table` both clients name column by column, so a database that has not run it breaks the back-office user detail**
- **Desktop**: The main process uploads the spec as it fills, coalescing a burst of writes into one upsert, and spools it to the outbox when offline — the skill only pings `/plan/spec` and `/plan/tickets` and never talks to Supabase itself
- **Desktop**: A per-user setting turns spec sync off entirely, from Settings → Application or from the webapp; with it off the local file is still written and everything reading it keeps working

### Changed

- **Docs**: Cloud plan sessions documented

### Fixed

- **Desktop**: Spec reads are confined to the session's own repository, and a queued spec upload is scoped to the user who owns it

## [0.75.3] - 2026-08-21

### Added

- **Desktop**: Machine setup reworked around a loader and one verdict

### Fixed

- **Desktop**: The agent info sidebar is hidden when there is no agent

## [0.75.2] - 2026-08-21

### Added

- **Desktop**: Repository settings tabs rebuilt around what each skill does
- **Desktop**: Tab panels slide in from the side their tab sits on

## [0.75.1] - 2026-08-20

### Added

- **Desktop**: Real SVG flags in every language picker, drawn at one ratio so they line up — the pickers are no longer native selects, which cannot hold anything but text
- **Desktop**: The GitHub remote is editable from the Tracker tab and, for the first time, from the webapp

### Changed

- **Desktop**: Repository settings regrouped into eight subject tabs — General, Tracker, Languages, Git, then one tab per skill in workflow order — each cut into sub-sections, with the danger zone folded into General
- **Desktop**: Language settings gathered in one tab and grouped by who reads them, and the ticket-comment and review-reply settings renamed apart
- **Plan**: The repository's Jira coordinates moved out of `issues.jiraUrl` and `plan.jiraProject` into their own `jira` block. **Requires migration `20260820090000_repositories_jira.sql`: both clients name the column in their select, so a database that has not run it returns no repositories at all**
- **Plan**: Skill description trimmed to 110 words

### Fixed

- **Desktop**: The same internal padding on every settings card, and no hairline left hanging under the last row of one

## [0.75.0] - 2026-08-20

### Added

- **Plan**: New `/magic:plan` skill, the eighth in the cycle — turn an idea into a reviewed spec, then an epic and its stories in Jira or GitHub with a real parent/child hierarchy, required-field discovery and assignee resolution
- **Desktop**: Planning agent statuses and the spec path metadata field
- **Desktop**: Per-repository settings for `/magic:plan`
- **Desktop**: Per-repository ticket language setting

### Changed

- **Plan**: Trigger evals with start-boundary cases, and the eight duplicated skill lists pinned to `skills/`
- **Desktop**: Extract the chip list out of the worktree files row

## [0.74.3] - 2026-08-19

### Added

- **Desktop**: Start the update download from a sidebar button

### Fixed

- **Desktop**: Show the github mark and link for a bare issue id

## [0.74.2] - 2026-08-19

### Added

- **Desktop**: Open the repository on github from the info sidebar

### Fixed

- **Desktop**: Portal the scripts dropdown out of the clipped sidebar

## [0.74.1] - 2026-08-19

### Added

- **Desktop**: Write notifications as explicit translated sentences
- **Landing**: Add the agent info panel section

## [0.74.0] - 2026-08-19

### Added

- **PR**: Point the test scenarios at the ci preview url
- **Desktop**: Show the tracker mark next to the ticket id

### Fixed

- **Desktop**: Derive the github issues url from the repo remote

## [0.73.0] - 2026-08-18

### Added

- **Desktop**: Archive the pre-cloud config.json at launch
- **Desktop**: Give each pr notification its own switch

### Changed

- **Desktop**: Drop the full-stack task card from the agent sidebar
- **Deps**: Bump globals from 17.9.0 to 17.11.0
- **Deps**: Bump the linters group with 4 updates
- Replace the local config file section with the desktop api

### Fixed

- **Desktop**: Only unpublish the port file the running server owns
- **Desktop**: Let the PR refresh button bypass the poll throttle
- **Install**: Read the cli version from the app bundle
- Read the config from the desktop api instead of the retired local file

## [0.72.2] - 2026-08-17

### Changed

- **Desktop**: Cache the spend estimate per transcript file

### Fixed

- **Desktop**: Show a loading state in the spend card

## [0.72.1] - 2026-08-16

### Changed

- **Desktop**: Remove the cost & usage block from the team page

## [0.72.0] - 2026-08-16

### Added

- **Desktop**: Clone org repos during invitation onboarding
- **Desktop**: List org repositories during invitation onboarding

### Fixed

- **Desktop**: Pin the remote owner per org and let admins correct it
- **Desktop**: Validate the captured remote and the clone payloads
- **Desktop**: Surface add-repository warnings in the invitation wizard

## [0.71.5] - 2026-08-15

### Added

- **Desktop**: Surface per-model usage on the team dashboard
- **Desktop**: Persist model id and context window size on usage_events
- **Desktop**: Auto-detect the context window on the skills gauge

### Fixed

- **Desktop**: Scale the skill listing budget to the context window

## [0.71.4] - 2026-08-15

### Added

- **Desktop**: Rework the organization settings and its rail entry
- **Desktop**: Rebuild the empty agents state

### Changed

- **Desktop**: Put every control on the same small size
- **Webapp**: Raise the file descriptor limit for the dev server
- **Readme**: Document the cloud architecture
- **Desktop**: Drop the obsolete config validation toast

### Fixed

- **Desktop**: Play the confetti after a real update

## [0.71.3] - 2026-08-14

### Added

- **Desktop**: Rebuild the pr sidebar card as a checklist
- **Desktop**: Persist named pr checks and stamp manual refreshes

## [0.71.2] - 2026-08-14

### Added

- **Desktop**: Surface the pr watcher setting on the pr card

### Changed

- **Desktop**: Move the pr watcher settings above activity recording

## [0.71.1] - 2026-08-14

### Changed

- **Desktop**: Merge the pr link into a cell-based pr card

### Fixed

- **Desktop**: Find gh when the app is launched from the dock

## [0.71.0] - 2026-08-14

### Added

- **Desktop**: Show the time spent running skills on the team page
- **Webapp**: Replace the hours card with an opt-in when tracking is off
- **Webapp**: Report which agent the last skill run belonged to
- **Webapp**: Show the time spent running skills on the dashboard
- **Desktop**: Add a dedicated pr watch card to the repository card
- **Desktop**: Rebuild the pr watcher on a single graphql query
- **Webapp**: Add the spotlight toggle and regroup the features tab
- **Webapp**: Split the application page into tabs
- **Webapp**: Make the notification and sidebar settings editable

### Changed

- **Desktop**: Give the team page tabs the webapp's sliding pill rail
- **Webapp**: Share the application tab strip with the dashboard
- **Webapp**: Show the repository icon instead of a color dot on the dashboard

### Fixed

- **Desktop**: Key an agent even when its writer omits the app id
- **Desktop**: Report and retry a failed agent archive
- **Desktop**: Retry a transient review page before abandoning the walk
- **Desktop**: Paginate reviews so a verdict cannot fall out of the window
- **Desktop**: Fan pr reads out to every card sharing a url
- **Desktop**: Heartbeat a spool drain so a live claim is never adopted
- **Desktop**: Give each spool drain its own working files
- **Desktop**: Claim the skill spool with an atomic rename
- **Desktop**: Isolate the dev build's config, port and instance lock
- **Desktop**: Key agents on their app id to stop duplicate rows

## [0.70.0] - 2026-08-13

### Added

- **Desktop**: Add a notifications tab and regroup the appearance settings
- **Desktop**: Edit the user profile inline in settings
- **Desktop**: Show an account status checklist in settings

### Changed

- **Desktop**: Align the claude email with the other account rows

## [0.69.0] - 2026-08-13

### Added

- **Desktop**: List repositories as a settings sidebar submenu
- **Desktop**: Show how many agents are asking in the menu bar

### Changed

- **Deps**: Bump globals from 17.8.0 to 17.9.0
- **Deps**: Bump typescript-eslint in the linters group

### Fixed

- **Desktop**: Relaunch an agent in the repository attached to it

## [0.68.6] - 2026-08-07

### Fixed

- **Desktop**: Open the tray and quick launch without activating the app
- **Desktop**: Keep the tray update button square

## [0.68.5] - 2026-08-07

### Added

- **Desktop**: Turn the tray icon orange on a pending question
- **Desktop**: Show the CI green status in the app

### Fixed

- **Desktop**: Align the tray update button with the account button

## [0.68.4] - 2026-08-06

### Added

- **Desktop**: Answer multiSelect questions from the menu bar panel

### Fixed

- **Desktop**: Keep a tray question until it is actually answered

## [0.68.3] - 2026-08-06

### Fixed

- **Desktop**: Strip every escape sequence from the permission preview

## [0.68.2] - 2026-08-06

### Fixed

- **Desktop**: Send tray answer keystrokes one at a time

## [0.68.1] - 2026-08-06

### Fixed

- **Desktop**: Keep a notification from replacing a pending question

## [0.68.0] - 2026-08-06

### Added

- **Desktop**: Answer agent questions from the menu bar panel

### Changed

- **Desktop**: Share strip-ansi between main and renderer
- **Desktop**: Feed the hook stdin from a file so a short-circuit cannot EPIPE

### Fixed

- **Desktop**: Guard the answer ipc payload before unpacking it
- **Desktop**: Validate the answer choice crossing ipc
- **Install**: Remove magic-slash hooks on uninstall

## [0.67.0] - 2026-08-06

### Added

- **Desktop**: List agents newest first and stop moving them around
- **Desktop**: Flag waiting agents with an orange question bubble
- **Landing**: Match the mockup's waiting glyph to the app badge

## [0.66.0] - 2026-08-06

### Added

- **Desktop**: Add repo setup modal on launch for unset paths

### Fixed

- **Desktop**: Preserve row state when a write or its re-check fails

## [0.65.1] - 2026-08-05

### Added

- Replace the logo with the new s/ash lockup

### Changed

- **Desktop**: Match the tray panel to the sidebar's list and buttons
- **Desktop**: Remove the unused legacy logo asset

### Fixed

- **Desktop**: Keep the menu bar panel from activating the app

## [0.65.0] - 2026-08-05

### Added

- **Desktop**: Replace the native tray menu with the app's own panel
- **Webapp**: Add the local path step to the onboarding checklist
- **Webapp**: Download the app directly instead of via GitHub

### Changed

- **Desktop**: Extract the agent state badge and the display name helper
- **Webapp**: Match the mockup loader to the app's waving bars
- **Desktop**: Replace the sidebar spinner with three waving bars
- **Webapp**: Warn on the theme note and unstick the language note
- **Webapp**: Say the theme dresses the app, not the site

### Fixed

- **Webapp**: Stop the onboarding test from loading Supabase

## [0.64.3] - 2026-08-05

### Changed

- **Desktop**: Sign-in only — the login screen no longer offers account creation

## [0.64.2] - 2026-08-05

### Changed

- **Desktop**: Fold machine setup into the renamed application tab

## [0.64.1] - 2026-08-04

### Added

- **Desktop**: Install Claude Code from the setup panel

### Fixed

- **Desktop**: Read the interactive shell before calling a tool missing

## [0.64.0] - 2026-08-04

### Added

- **Webapp**: Give every page one host and retire the admin subdomain
- **Webapp**: Use the invite subdomain and read pasted links
- **Desktop**: Send invitations to the invite subdomain
- **Webapp**: Map each host to its own front door
- **Commit**: Branch off before committing on a main branch
- **Webapp**: Add the main-branch commit toggle to repository settings
- **Desktop**: Add the main-branch commit toggle to repository settings
- **Desktop**: Add a setting to guard commits on main branches
- **Desktop**: Add the setup wizard and machine setup panel
- **Desktop**: Set up the machine on launch instead of an install script
- **Webapp**: Add the settings illustration and give both panels depth
- **Webapp**: Add the tilted agent list to the parallel jobs section
- **Webapp**: Slow the hero mockup and follow the app's own states
- **Webapp**: Animate the hero mockup through the six skills
- **Webapp**: Reposition the landing page around the product outcome
- **Desktop**: Use the rabbit mark for the menu bar tray icon
- **Desktop**: Replace the app icon with the new blue rabbit
- **Webapp**: Replace the logo and favicon with the new rabbit lockup
- **Start**: Gate on ticket dependencies before starting
- **Webapp**: Port the documentation with a build-time changelog
- **Webapp**: Port the landing, skills, desktop and story pages
- **Webapp**: Add the public site and documentation catalogues
- **Webapp**: Move the login form to /login and rewrite by host

### Changed

- **Readme**: Refresh the logo and drop the app screenshot
- Remove the static github pages site
- Adapt the release and audit skills to the removed site
- Keep the shelved v2 vision outside the deleted site
- **Webapp**: Unlink the reference from the header and footer
- Document the main-branch commit setting
- Point the audit and release skills at the setup module
- Describe the app's own setup instead of the install script
- **Landing**: Offer the download instead of the install command
- **Webapp**: Offer the download instead of the install command
- **Install**: Remove the install script
- Drop the install script jobs and test on both platforms
- **Webapp**: Drop the indigo scrim from the tilted panels' edge
- **Webapp**: Catch a broken comment in marketing.css

### Fixed

- **Webapp**: Keep the session across hosts and land invitees on the app
- **Desktop**: Point the app's links at magic-slash.io
- Point users to settings instead of the removed installer
- **Desktop**: Complete the permissions and scope them to integrations
- **Start**: Offer the merge commit as base and forbid the unsafe fallback
- **Start**: Re-check merged blocker against the resolved dev branch
- **Start**: Validate blocker pr identity, merge target and base ref

## [0.63.1] - 2026-07-31

### Fixed

- State skill run duration and skill exclusions in the recording breakdown

## [0.63.0] - 2026-07-31

### Added

- **Start**: Read jira custom fields when a ticket has no usable spec

### Changed

- **Desktop**: Drop the abandoned count from skill stats

### Fixed

- **Desktop**: Serialize agent cloud writes to stop false save errors

## [0.62.0] - 2026-07-31

### Added

- **Webapp**: Translate every user page into French, switchable from the login page
- **Pr**: Surface the project's test accounts, configurable per repo

### Fixed

- **Desktop**: Count skills launched from their slash command
- **Pr**: Reject a symlinked test-account source
- **Pr**: Redact credentials from the reference-mode account line
- **Pr**: Reject test-account sources outside the worktree

## [0.61.0] - 2026-07-31

### Added

- **Desktop**: Render read-only skills as a readable document rather than a locked form
- **Desktop**: Record skill runs end to end and stop dropping telemetry
- **Desktop**: Audit settings changes with a database trigger
- Close the skill run from each skill's final step

## [0.60.0] - 2026-07-31

### Added

- **Desktop**: Show per-skill run counts on the Team page, for an organization and for your own work
- **Webapp**: Show the same per-skill run counts on the dashboard
- **Webapp**: Count each magic skill's runs on the admin org record
- **Webapp**: Rework the admin org record header with a copyable id and member/repo counts
- **Start**: Detect and follow a ticket's UI/UX design references

### Changed

- **Supabase**: Assert that a skill run follows its agent's derived organization
- **Install**: Allowlist the Jira remote issue links call

### Fixed

- **Start**: Report the task branch once the worktree exists, so the agent's branch name is recorded
- **Continue**: Report the resumed branch from inside the worktree, for the same reason
- **Start**: Clear a stale design brief when a ticket has no mockup, and sync the desktop permissions
- **Desktop**: Stop attributing skill runs with no agent to the user's first organization
- **Desktop**: Centre the modals on the window rather than on the content pane
- **Webapp**: Compare app versions to the shipped release rather than to the fleet

## [0.59.3] - 2026-07-30

### Added

- **Supabase**: Add org names, repo count and path binding flag to the admin RPCs
- **Webapp**: Rework the admin users list and the user record page

### Changed

- **Webapp**: Swap the admin sidebar for a full-width top nav

### Fixed

- **Desktop**: Make the agent status colours legible on the light themes
- **Webapp**: Keep the settings tables out of the Supabase module graph, so their test runs in CI

## [0.59.2] - 2026-07-29

### Fixed

- **Desktop**: Decouple the branch metadata helper from node-pty, so its test runs in CI

## [0.59.1] - 2026-07-29

### Added

- **Desktop**: Always show the context gauge in the agent sidebar
- **Supabase**: Add admin org management RPCs with a platform-admin gate
- **Webapp**: Rebuild the admin back-office as a CRUD console

### Changed

- **Desktop**: Read agent fields from their columns rather than the jsonb

### Fixed

- **Desktop**: Persist the git branch detected for an agent

## [0.59.0] - 2026-07-28

### Added

- **Desktop**: Record activity by default and show what is collected

## [0.58.0] - 2026-07-28

### Added

- **Webapp**: Add a read-only platform admin back-office, with a tabbed nav across its sections
- **Supabase**: Add a platform admin role and the read-only RPCs the back-office reads from, including `admin_list_orgs` for the organization list
- **Desktop**: Open a repository from the settings list with a sideways sweep — the detail arrives from the right and leaves back to the right, so opening a page reads differently from stepping along the rail
- **Landing**: Add a favicon and an Apple touch icon to the docs site
- Add a favicon and an Apple touch icon to the webapp

### Fixed

- **Webapp**: Drop stale user-detail responses when the route changes, so a slow request can no longer paint the previous user over the one now on screen
- **Webapp**: Let the back-office tabs scroll, and refresh the webapp readme
- **CI**: Keep the fleet rollup tests free of the Supabase import chain

## [0.57.3] - 2026-07-28

### Added

- **Desktop**: Give the settings and skills pages a directional transition — picking an entry further down the rail sweeps the pages up, going back up sweeps them down, and the page being left clears the frame before the next one arrives

## [0.57.2] - 2026-07-28

### Fixed

- **Desktop**: Persist the refresh token Supabase rotates on every refresh, so a cloud session survives an app restart instead of forcing a new sign-in after about an hour of uptime
- **Desktop**: Keep the cloud session through a network failure — only a refresh token Supabase definitively rejects signs the user out, so waking from sleep or switching wifi no longer logs you out

## [0.57.1] - 2026-07-27

### Changed

- **Desktop**: Gate activity and skill logs behind the usage opt-in

### Removed

- **Desktop**: Remove the activity History page and its enable-history switch

### Fixed

- **Desktop**: Derive an event's organization from its agent, fixing the foreign key error that blocked activity, usage and skill logging

## [0.57.0] - 2026-07-27

### Added

- **Desktop**: Color the context gauge orange at 40% and red at 70%
- **Desktop**: Add a permanent skill rail to the skills modal

## [0.56.0] - 2026-07-27

### Added

- **Desktop**: Derive an agent's organization from its repositories
- Show team repositories on the webapp dashboard
- **Desktop**: Archive agents on close instead of deleting them
- **Desktop**: Replace team flow metrics with per-repo agent counts

### Fixed

- **Desktop**: Identify a repository by path for worktree files

## [0.55.1] - 2026-07-27

### Added

- **Desktop**: Sync settings and repositories in real time
- **Desktop**: Match Claude Code's theme to the app theme

### Changed

- **Desktop**: Promote the theme registry to the shared level
- **Deps**: Bump globals from 17.7.0 to 17.8.0
- **Deps**: Bump the linters group with 4 updates

### Fixed

- **Desktop**: Protect the config cache from failed and racing loads
- **Desktop**: Extract the user settings mapper out of CloudStore

## [0.55.0] - 2026-07-27

### Added

- **Desktop**: Add a watchCI pull request setting
- **Pr**: Watch CI and review feedback after creating the PR
- Add a webapp application page for app status and settings
- **Desktop**: Replace team volume stats with flow metrics

### Changed

- **Desktop**: Use Cera Pro for session usage and Claude email
- **Readme**: Document the watchCI pull request setting

### Fixed

- **Desktop**: Relaunch agents in their attached repository
- **Desktop**: Scope numeric ticket ids by repo in the flow key
- **Desktop**: Keep the merge-detection test off the node-pty graph
- **Desktop**: Record merge and changes-requested activity events
- Keep the dropdown open while scrolling its own option list

## [0.54.1] - 2026-07-27

### Added

- **Desktop**: Translate the whole interface — the sidebar, every settings page, the agent info panel, the dashboards and all dialogs now follow the app language

## [0.54.0] - 2026-07-27

### Added

- **Desktop**: Add an application language setting (en/fr)

### Changed

- **Desktop**: Align repo detail cards with the standard card surface

### Fixed

- **Desktop**: Keep the local language when the cloud has none
- **Desktop**: Hold the main-process language outside appearance.ts

## [0.53.0] - 2026-07-26

### Added

- **Desktop**: Make the interface themeable with eight light and dark themes
- **Desktop**: Add an interface scale setting
- **Desktop**: Animate page changes in the settings
- **Desktop**: Animate modals when they close
- Restrict team repository settings to org admins and the repo creator
- **Webapp**: Build out the dashboard, account, organization and repository pages

### Changed

- **Desktop**: Lay out the organization members as a table
- **Desktop**: Align the repository page padding with the other settings tabs

### Fixed

- **Desktop**: Keep the role picker the same width for both roles

## [0.52.6] - 2026-07-25

### Added

- **Desktop**: Stop recording activity events when history is off
- **Desktop**: Gate skill invocation logging on the history toggle

### Fixed

- **Desktop**: Apply the history toggle without an app restart

## [0.52.5] - 2026-07-25

### Added

- **Desktop**: Enable the sidebar usage card by default
- **Desktop**: Log every skill invocation to supabase
- Redesign the webapp dashboard with a top nav and install state
- **Desktop**: Move skills, history and team into modals

## [0.52.4] - 2026-07-25

### Added

- **Desktop**: Group claude code settings into a single tab

### Fixed

- **Desktop**: Stop listing accepted invitations in organization settings
- **Desktop**: Show the login wall as soon as the session is dropped

## [0.52.3] - 2026-07-25

### Fixed

- **Desktop**: Scope agents and activity history to their owner

## [0.52.2] - 2026-07-25

### Added

- **Desktop**: Store user settings and app version in user-scoped tables

## [0.52.1] - 2026-07-25

### Added

- **Desktop**: Land on agents page with the top agent selected

### Changed

- **Desktop**: Remove every backdrop-filter to fix scroll stutter
- **Desktop**: Render usage percentages in cera pro

### Fixed

- **Desktop**: Keep ws optional native deps out of the main bundle
- **Desktop**: Give realtime a ws transport so the team feed connects

## [0.52.0] - 2026-07-25

### Added

- **Supabase**: Add multi-tenant schema and rls foundations
- **Auth**: Add account lifecycle (reset, settings, deletion, session)
- **Desktop**: Add optional cloud auth and organization management
- **Desktop**: Make supabase the single source of truth for config/agents/history
- **Org**: Add member management and multi-org switching
- **Desktop**: Add sidebar account button with login entry point
- **Desktop**: Add sidebar account icon and team shortcut
- **Desktop**: Rework settings with account tab and org cards
- **Desktop**: Support per-organization rosters and org creation
- **Desktop**: Settings modal and team/personal repositories
- **Desktop**: Add team/personal repositories schema with RLS and realtime
- **Desktop**: Add realtime team agents dashboard
- **Desktop**: Team dashboard, re-engagement notifs and daily digest
- **Desktop**: Add opt-in usage logs and org stats dashboard
- **Desktop**: Add profiles table with own-only RLS
- **Desktop**: Sync user profile with the cloud, mirrored to profile.md
- **Desktop**: Add get_invitation_preview rpc for the web invite funnel
- **Desktop**: Add delete invitation action in org settings
- **Desktop**: Share web invite link instead of the raw token
- **Desktop**: Serve config and agent metadata over the status server
- Read live config and metadata from the desktop app in skills
- **Desktop**: Show usage gauges in minimized sidebar card
- **Desktop**: Add minimize toggle to context usage card
- **Desktop**: Streamline repository controls in agent info sidebar
- **Webapp**: Add invitation funnel and download web app
- **Webapp**: Light theme and split-screen invitation funnel
- **Webapp**: Connected dashboard with account, organization and profile

### Changed

- **Desktop**: Refine minimized agent usage card layout
- **Desktop**: Drop active agents list from team dashboard
- **Desktop**: Load supabase credentials from .env files
- **Desktop**: Inject supabase credentials into the release build
- **Desktop**: Mock heavy sibling modules in org test for root run
- **Webapp**: Pin vercel framework to nextjs

### Fixed

- **Desktop**: Surface capped flag on org usage stats
- **Desktop**: Resolve review feedback on settings tab deep-link

## [0.51.0] - 2026-07-23

### Added

- **Desktop**: Surface Claude account usage in sidebar and settings

### Changed

- **Desktop**: Remove scheduled events feature

## [0.50.1] - 2026-07-22

### Added

- **Desktop**: Show plan rate limits (5h/7d) in usage sidebar

## [0.50.0] - 2026-07-22

### Added

- **Desktop**: Show live context usage and cost in agent sidebar

### Changed

- **Deps**: Bump actions/setup-node from 4 to 7
- **Deps**: Bump vitest from 4.1.9 to 4.1.10
- **Deps**: Bump globals from 17.6.0 to 17.7.0
- **Deps**: Bump actions/checkout from 4 to 7
- **Deps**: Bump the linters group with 4 updates

### Fixed

- **Pr**: Address review feedback

## [0.49.1] - 2026-07-20

### Fixed

- **Desktop**: Decouple terminal grouping logic from react for CI tests

## [0.49.0] - 2026-07-20

### Added

- **Resolve**: Pin config settings and add ask commit mode

### Fixed

- **Desktop**: Recognize 'Review addressed' status and guard unknown ones
- **Resolve**: Echo pinned config vars and harden repo-key path match

## [0.48.0] - 2026-07-10

### Added

- **Pr**: Require concrete manual test scenarios in the how-to-test section

### Changed

- **Deps**: Bump vitest from 4.1.6 to 4.1.9

## [0.47.4] - 2026-05-19

### Added

- **Resolve**: Allow commit mode override (new/amend) at the preview step without modifying config

## [0.47.3] - 2026-05-19

### Added

- **Desktop**: Improve history page with day pagination and compact event rows

## [0.47.2] - 2026-05-18

### Added

- **Desktop**: Add history feature flag in settings

## [0.47.1] - 2026-05-18

### Added

- **Release**: Add landing page version update step to magic-release skill

### Fixed

- **Landing**: Remove github api calls and hardcode version badges

## [0.47.0] - 2026-05-18

### Added

- **Desktop**: Add tabbed settings navigation and conditional scheduler button

### Changed

- **Landing**: Remove dribbble button from footers

## [0.46.0] - 2026-05-18

### Added

- **Desktop**: Add file preview panel with syntax highlighting and diff view
- **Desktop**: Remove 52-week limit from activity heatmap

### Changed

- **Desktop**: Fix claude.md formatting and title
- **Desktop**: Restore claude.md title
- **Test**: Fix vitest 4 mock typing and add shiki mock
- **Deps**: Bump vitest from 4.1.5 to 4.1.6

### Fixed

- **Desktop**: Exclude scripts from tray menu and agent state
- **Desktop**: Fix diff line rendering using display block on shiki spans

## [0.45.3] - 2026-05-05

### Changed

- **Desktop**: Reduce sidebar horizontal padding for tighter layout
- **Deps**: Bump globals from 17.5.0 to 17.6.0
- **Deps**: Bump the linters group with 4 updates

## [0.45.2] - 2026-05-04

### Fixed

- **Desktop**: Fix terminal not fitting full window width on initial launch (double RAF for layout computation)

## [0.45.1] - 2026-05-04

### Added

- **Start**: Make codebase exploration conditional based on ticket clarity

### Changed

- **Desktop**: Invert time picker icon color to white
- **Desktop**: Invert date/time picker icons in schedule form

## [0.45.0] - 2026-04-30

### Added

- **Desktop**: Add PR review watcher with magic-resolve/magic-done actions
- **Desktop**: Log waiting, completed and agent lifecycle in history

## [0.44.3] - 2026-04-29

### Fixed

- **Desktop**: Fix heatmap tooltip clipped on right-side cells

## [0.44.2] - 2026-04-29

### Changed

- **Desktop**: Simplify history analytics to heatmap only

## [0.44.1] - 2026-04-29

### Fixed

- **Desktop**: Clean existing release assets before publish to prevent 422 errors

## [0.44.0] - 2026-04-29

### Added

- **Desktop**: Add analytics dashboard to history page

### Changed

- **Desktop**: Apply glass effect to all form inputs and selects
- **Deps**: Bump vitest from 4.1.4 to 4.1.5
- **Deps**: Bump the linters group with 2 updates

### Fixed

- **Desktop**: Prevent scheduled agents from freezing when MacBook is locked

## [0.43.6] - 2026-04-24

### Changed

- **Landing**: Rework desktop page with new sections, mockups and reordered layout

## [0.43.5] - 2026-04-24

### Changed

- **Landing**: Add v2 platform vision document

### Fixed

- **Desktop**: Restore agents with empty repositories on app restart

## [0.43.4] - 2026-04-23

### Added

- **Desktop**: Add user profile onboarding wizard

### Changed

- **Landing**: Rework homepage with hero meta, responsive layout and mobile-blocker removal
- **Landing**: Rework skills page with terminal mockups, sticky nav and overview removal

## [0.43.3] - 2026-04-23

### Changed

- **Chore**: Re-release to fix CI publish failure on v0.43.2 (GitHub assets already existed)

## [0.43.2] - 2026-04-23

### Changed

- **Desktop**: Redesign schedule form with custom project select, inline date-time and frequency toggle

## [0.43.1] - 2026-04-22

### Added

- **Desktop**: Add today button to schedule agent date picker
- **Desktop**: Add default time setting for scheduled agents
- **Desktop**: Show scheduled agent banner in right sidebar

### Changed

- **Desktop**: Increase repo name font-size to match ticket title
- **Desktop**: Remove schedule button from agent list in sidebar

## [0.43.0] - 2026-04-22

### Added

- **Desktop**: Add scheduled agents — program agents to run at a specific time
- **Desktop**: Add keyboard shortcut and align scheduled page styling

### Changed

- **Desktop**: Remove hover effect from single-entry history cards

## [0.42.11] - 2026-04-22

### Fixed

- **Desktop**: Show window only after first paint to avoid white flash on startup

## [0.42.10] - 2026-04-22

### Changed

- **Desktop**: Align right sidebar text sizes with left sidebar for visual consistency

## [0.42.9] - 2026-04-22

### Added

- **Desktop**: Add blur effect and click-outside-to-close on history card expand

## [0.42.8] - 2026-04-22

### Added

- **Desktop**: Group consecutive history events by ticket with expand/collapse animation

## [0.42.7] - 2026-04-22

### Changed

- **Desktop**: Merge backlog and in-progress into single active group in sidebar

## [0.42.6] - 2026-04-21

### Changed

- **Chore**: Re-release to fix CI publish failure on v0.42.5 (GitHub assets already existed)

## [0.42.5] - 2026-04-21

### Changed

- **Desktop**: Remove animation on close agent button in sidebar
- **Desktop**: Reduce text and icon sizes in sidebar
- **Desktop**: Remove collapsible sections from sidebar

## [0.42.4] - 2026-04-20

### Fixed

- **Desktop**: Use agent baseBranch metadata for commit list in sidebar

## [0.42.3] - 2026-04-20

### Fixed

- **Desktop**: Avoid redundant setLoginItemSettings call on startup

## [0.42.2] - 2026-04-19

### Changed

- **Plan**: Trim skill description to under 110 words

## [0.42.1] - 2026-04-18

### Changed

- **Desktop**: Align history page header with settings and skills pages

## [0.42.0] - 2026-04-18

### Added

- **Desktop**: Add launch mode setting for Claude Code permission mode

## [0.41.0] - 2026-04-18

### Added

- **Desktop**: Add history page with daily agent activity timeline

## [0.40.0] - 2026-04-18

### Added

- **Desktop**: Add spotlight settings section with shortcut picker

## [0.39.8] - 2026-04-18

### Fixed

- **Desktop**: Move hooks before early return in TerminalsPage to fix React error #300 when creating the first agent

## [0.39.7] - 2026-04-17

### Changed

- **Desktop**: Extract agents from config.json into dedicated agents.json

## [0.39.6] - 2026-04-17

### Added

- **Docs**: Add magic:audit skill for pre-release documentation validation
- **Docs**: Add Quick Launch and Menu Bar sections to desktop page

### Changed

- **Docs**: Add menu bar integration card to documentation page

## [0.39.5] - 2026-04-17

### Changed

- **Chore**: Remove obsolete audit skill

### Fixed

- **Desktop**: Reset Spotlight input on each open

## [0.39.4] - 2026-04-17

### Added

- **Plan**: Add magic-plan skill for idea/bug analysis

### Changed

- **Release**: Rename skill to magic-release for naming consistency

## [0.39.3] - 2026-04-17

### Added

- **Desktop**: Non-blocking update restart with "Restart now" / "Later" buttons

## [0.39.2] - 2026-04-17

### Added

- **Desktop**: Spotlight launches agent immediately with prompt as CLI arg (no more 2s delay)
- **Desktop**: Spotlight-created agents now named "Claude N" (consistent with Cmd+N)

## [0.39.1] - 2026-04-17

### Changed

- **Desktop**: Remove periodic update check (every 5 min), keep startup and manual only

## [0.39.0] - 2026-04-16

### Added

- **Desktop**: Add check-for-updates button in tray menu with periodic polling (every 5 min)
- **Start**: Delegate confidence evaluation to independent critic agent

## [0.38.1] - 2026-04-16

### Fixed

- **Desktop**: Sync tray menu with app by tracking individual agent state and title changes

## [0.38.0] - 2026-04-16

### Added

- **Start**: Add confidence assessment, auto-fix loop, and how-to-test to final summary

### Fixed

- **Desktop**: Use full-width emojis for consistent tray menu alignment

## [0.37.2] - 2026-04-16

### Fixed

- **Desktop**: Change quick launch shortcut to Ctrl+Space and show on all workspaces

## [0.37.1] - 2026-04-16

### Added

- **Desktop**: Add version header, changelog/docs/GitHub links to tray menu
- **Desktop**: Replace colored circle emojis with expressive emojis in tray agent states

## [0.37.0] - 2026-04-15

### Added

- **Desktop**: Add tray icon menu bar mode with quick launch hotkey

### Changed

- **Desktop**: Undo IPC batching and xterm skip from 0198e59

### Fixed

- **Desktop**: Remove unused imports in tray-manager

## [0.36.4] - 2026-04-15

### Changed

- **Desktop**: Reduce split view lag with IPC batching and xterm skip

## [0.36.3] - 2026-04-15

### Added

- **Install**: Add Read permissions for skill reference files and magic-slash config to auto-allow during installation

## [0.36.2] - 2026-04-15

### Added

- **Release**: Add auto-changelog generation from git log, interactive git workflow (commit/tag/push via AskUserQuestion), and resilient Sidebar.tsx version pattern with fallback cascade

## [0.36.1] - 2026-04-14

### Added

- **Evals**: Add 8 new eval test cases — negative cases, French commit triggers, and malformed input entries

### Changed

- **Skills**: Standardize `allowed-tools` frontmatter declarations across all 7 skills (add `AskUserQuestion` to 4 skills, remove over-declared tools from 2 skills)
- **Skills**: Unify bilingual messages pattern — create `references/messages.md` for magic-review, magic-done; normalize magic-commit messages format; merge magic-start per-language files into single bilingual file
- **Skills**: Extract shared `references/node-setup.md` for magic-pr and magic-resolve
- **Review**: Add Atlassian integration check (Step 12.0) before Jira comment to prevent MCP failures when Atlassian is disabled
- **PR**: Add retry-once error handling for PR creation failures

## [0.36.0] - 2026-04-14

### Added

- **Start**: Add plan review sub-agent step and use `AskUserQuestion` for approval
- **Install**: Add preflight checks, rollback mechanism, and dry-run mode
- **Install**: Handle Ctrl+C to cleanly exit installer
- **Install**: Make Atlassian integration optional

### Changed

- **Install**: Redesign ASCII logo as single-line layout
- **Dependencies**: Bump vitest from 4.1.2 to 4.1.4, globals from 17.4.0 to 17.5.0, typescript-eslint linters group, softprops/action-gh-release from 2 to 3

### Fixed

- **Install**: Remove unused `blue` variable flagged by shellcheck

## [0.32.5] - 2026-04-05

### Added

- **Desktop**: Sync `config.json` version with app version on startup via `migrateConfig()`

### Fixed

- **Desktop**: Config validation toast now re-appears on every config load instead of only on first page load — dismissing it no longer hides it forever

## [0.32.4] - 2026-04-04

### Added

- **Install**: Add JSON Schema (`install/config-schema.json`) for `config.json` validation
- **Desktop**: Validate `config.json` against JSON Schema on startup with AJV — critical errors block loading, non-critical errors are warned
- **Desktop**: Auto-repair invalid config values (languages, commit format/style, resolve settings) with `repairConfig()`
- **Desktop**: Create automatic backup (`config.json.bak`) before migration and repair
- **Desktop**: Notify renderer of validation errors on startup via `config:validationErrors` IPC event
- **Desktop**: Add schema validation unit tests (`schema-validator.test.ts`)

### Changed

- **Desktop**: Extract default repository fields into `defaults.ts` (shared by config, migrate, and repair)
- **Docs**: Enrich documentation with new sections and FAQ entries

## [0.32.3] - 2026-04-03

### Changed

- **README**: Update logo to match website topnav branding

## [0.32.2] - 2026-04-03

### Changed

- **Desktop**: Update app icon to ninja rabbit logo

## [0.32.1] - 2026-04-03

### Changed

- **Desktop**: Update app icon to new branding (black background, purple-indigo gradient slash)
- **Docs**: Remove obsolete `app-icon.png` from landing page assets

## [0.32.0] - 2026-04-03

### Added

-

### Changed

- **Landing**: Redesign landing page with new branding and sections

### Fixed

-

## [0.31.0] - 2026-03-31

### Added

- **Docs**: Add styled changelog section to documentation page

### Changed

- **Desktop**: Change terminal selection color to yellow

### Fixed

- **Desktop**: Ensure activeTerminalId targets left-pane terminal on split restore

## [0.30.3] - 2026-03-31

### Changed

- **Release**: Improve `/release` skill — use `AskUserQuestion` for all user interactions, remove hardcoded version from skill title, replace fragile line number references with pattern-based search, use `Read` tool instead of `cat | jq`

### Fixed

- **Done**: Prevent worktree verification loop and improve robustness in `/done` skill

## [0.30.2] - 2026-03-31

### Fixed

- **Desktop**: Cmd+N now creates a new agent in the currently focused split pane instead of always defaulting to the left pane

## [0.30.1] - 2026-03-30

### Fixed

- **Desktop**: Prevent terminal flash and Claude Code banner loss when switching agents by using `visibility:hidden` instead of `display:none`

### Changed

- **Desktop**: Terminal containers now use absolute positioning with visibility toggle instead of display toggle, ensuring xterm.js always has correct dimensions

## [0.30.0] - 2026-03-30

### Added

- **Desktop**: New "Warnings" section on the Skills page that detects and displays duplicate skill names across sources (built-in, custom, repo)
- **Desktop**: Long description alert moved to the Warnings section with "Open in VS Code" and "Fix with agent" action buttons
- **Desktop**: "Fix with agent" button launches a new Claude agent with a pre-filled prompt to optimize skill descriptions exceeding 110 words
- **Desktop**: "Open in VS Code" button opens all problematic skill files directly in the editor

## [0.29.4] - 2026-03-29

### Fixed

- **Desktop**: Remove terminal row cap (26 rows) that prevented xterm.js from using full window height
- **Desktop**: Eliminate flash/flicker when switching between agents by using `refresh()` instead of heavy buffer restore (`reset()` + IPC `getBuffer()` + `write()`)
- **Desktop**: Fix inconsistent initial PTY rows between `createTerminal` (26) and `createPtyProcess` (30)

### Changed

- **Desktop**: Replace custom `fitTerminal()` with `fitAddon.fit()` to remove fragile internal xterm.js API usage (`_core._renderService.clear()`)
- **Desktop**: Increase resize debounce from 100ms to 200ms to reduce SIGWINCH churn during continuous window drag

## [0.29.3] - 2026-03-29

### Fixed

- **Desktop**: Cap terminal rows to 26 to reduce excessive empty space in fresh Claude Code sessions
- **Desktop**: Prevent unnecessary SIGWINCH signals when switching agents (guard resize IPC with dimension check)
- **Desktop**: Always re-render terminal from display buffer when agent becomes visible to fix missing status bar info
- **Desktop**: Improve text contrast on transparent background with `minimumContrastRatio: 4.5`

## [0.29.2] - 2026-03-29

### Fixed

- **Desktop**: Fix terminal text formatting (broken line wrapping) when switching between agents after window/container resize
- **Desktop**: Prepend ANSI reset on display buffer truncation to prevent color bleeding on buffer restore

## [0.29.1] - 2026-03-27

### Changed

- **Desktop**: Restyle title bar split view toggle — pill shape, text-only labels (Normal / Split view), slide-in/out animations
- **Desktop**: Restyle sidebar toggle buttons with rounded background matching the split view switch

## [0.29.0] - 2026-03-26

### Added

- **Desktop**: Add split-screen dual view for side-by-side agents
- **Desktop**: Persist split view mode in config.json

## [0.28.4] - 2026-03-26

### Added

- **PR**: Add body formatting verification step (6.2.1) before PR creation — checks for literal `\n`, unfilled placeholders, missing section headers, and empty sections with automatic reconstruction and retry

## [0.28.3] - 2026-03-25

### Changed

- **Landing**: Revamp documentation page — add Hooks & Automation, Security & Permissions, Updates & Auto-Update sections, expand FAQ, fix skill images, remove standalone CLI references

### Fixed

- **Docs**: Fix inconsistencies — Node.js 18+ → 20+ in CLAUDE.md, "3 skills" → "7 skills" in package.json and documentation, remove non-existent logo.png from README, correct lint description

## [0.28.2] - 2026-03-25

### Changed

- **Desktop**: Match terminal font size with sidebar agent list text size (15 → 14px)

## [0.28.1] - 2026-03-25

### Changed

- **Desktop**: Increase terminal font size from 13 to 15 for better readability

## [0.28.0] - 2026-03-25

### Changed

- **Desktop**: Group sidebar agents by workflow status (Backlog, In Progress, In Review, Done) instead of by repository

## [0.27.2] - 2026-03-25

### Changed

- **README**: Add desktop app screenshot
- **Install**: Remove standalone mode and web-ui

### Fixed

- **Desktop**: Add GitHub auth to API calls for release notes and skills updater
- **Desktop**: Reduce terminal line-height to match native Apple Terminal

## [0.27.1] - 2026-03-25

### Added

- **Skills**: Add `/audit` skill — scan documentation files for inconsistencies against sources of truth and fix them interactively

### Changed

- **Release**: Add project prefix to `/release` skill description for clarity
- **Desktop**: Harden terminal robustness — simplify IPC terminal handlers, improve PTY manager error handling, and streamline TerminalView component

## [0.27.0] - 2026-03-24

### Added

- **Desktop**: Add long description warning to skills budget gauge
- **Desktop**: Unify section titles with icons and add shimmer animation to budget bars

### Changed

- **Skill /pr**: Add `AskUserQuestion` to 7 interaction points for better UX and less context usage
- **Skill /pr**: Deduplicate ticket ID extraction (single extraction, reused across steps)
- **Skill /pr**: Default to `git diff --stat` instead of full diff to reduce context consumption
- **Skill /pr**: Merge duplicate config reads into a single step
- **Skill /pr**: Shorten skill description from ~170 to ~95 words
- **Skill /pr**: Replace MUST/CRITICAL language with why-explanations
- **Desktop**: Remove unused snippets feature

### Fixed

- **Skill /pr**: Fix PR description rendering on GitHub — literal `\n` characters replaced with actual line breaks for proper Markdown formatting

## [0.26.0] - 2026-03-23

### Added

- **Desktop**: Add token budget gauge to skills page

### Changed

- **Desktop**: Remove unused workspace terminal feature

## [0.25.1] - 2026-03-23

### Changed

- **Permissions**: Pre-authorize MCP tools (GitHub + Atlassian) and common Bash commands (git, npm, yarn, pnpm, bun, jq, gh) to reduce permission prompts when using magic:* skills

## [0.25.0] - 2026-03-23

### Changed

- **Skill /start**: Reduce context window consumption via sub-agents and reference splitting
- **Skills**: Rename skill names from `magic-*` to `magic:*` for Claude Code native skill invocation
- **Dependencies**: Bump the linters group with 2 updates

### Fixed

- **Desktop**: Use directory name for skill filesystem operations

## [0.24.0] - 2026-03-20

### Added

- **Skill /start**: Add automatic `/simplify` pass after implementation (step 5.4.5) to review changed code for reuse, quality and efficiency

### Changed

- **Skills evals**: Remove trigger evals workspace files (cleanup)

### Fixed

- **Install & Desktop**: Fix invalid permission pattern for localhost curl — use `Bash(*http://127.0.0.1:*)` to comply with Claude Code's `:*` must-be-at-end rule

## [0.23.0] - 2026-03-19

### Added

- **Skills**: Add `skill-creator` skill for creating, improving and benchmarking skills
- **Skills /resolve**: Add multi-repo support and re-request review after pushing fixes
- **Skills evals**: Add eval set (30 queries) and results for magic-skills triggering accuracy
- **Install**: Sync entire skill folders (references, images) instead of only `SKILL.md`

### Changed

- **Skill /start**: Extract bilingual messages, node setup, plan templates, glossary and API into references
- **Skill /continue**: Rewrite SKILL.md with progressive disclosure and why explanations; extract bilingual messages, node setup, glossary and API into references
- **Skill /commit**: Extract bilingual messages, node setup and glossary into references
- **Skill /pr**: Improve skill with structured error handling, PR preview and messages reference
- **Skill /done**: Improve skill with why context, edge cases, robust PR search and dynamic summary
- **Skill /resolve**: Add messages reference file

## [0.22.0] - 2026-03-18

### Changed

- **Desktop**: Replace development branch text input with a select dropdown listing remote branches via `git ls-remote --heads origin` (async, non-blocking)

## [0.21.1] - 2026-03-18

### Fixed

- **Desktop**: Fix terminal scroll issues — smart auto-scroll on incoming data, alternate screen buffer detection, screen clear reset, scroll-to-bottom button, and thin scrollbar

## [0.21.0] - 2026-03-17

### Added

- **Skill /start**: Auto-detect worktree files when config is empty
- **Install (Web UI)**: Add worktree files settings to web-ui configuration
- **Desktop**: Add worktree files settings to desktop configuration

### Fixed

- **Skill /start**: Handle empty response for branch confirmation prompt

## [0.20.2] - 2026-03-17

### Added

- **Skill /done**: Add worktree and branch cleanup after merge
- **Skill /start**: Sync local dev branch before worktree creation

### Fixed

- **Desktop**: Fix terminal scroll — users can now scroll freely while Claude is outputting text, leveraging xterm.js native auto-follow behavior

## [0.20.1] - 2026-03-17

### Fixed

- **Desktop**: Fix linter issue at build

## [0.20.0] - 2026-03-17

### Added

- **Desktop Skills page**: New "Repository Skills" section that scans registered repositories for skills in `.claude/skills/` and `.claude/commands/`, grouped by repo with colored dot and read-only detail view
- **Desktop Skills page**: Subtitle descriptions for Built-in, Custom, and Repository Skills sections

### Changed

- **Desktop**: Widen content max-width from 42rem to 62rem on Skills and Settings pages
- **Desktop Skills page**: SkillCard now uses a generic `badge` prop instead of hardcoded `isBuiltIn` check

## [0.19.0] - 2026-03-17

### Added

- **Config migration**: Auto-migrate `config.json` at startup (desktop + web-ui) to ensure all repositories have a uniform format with all fields present (color, languages, commit, resolve, pullRequest, issues, branches)
- **Config migration**: Auto-migrate agents to ensure `repositories` array and complete `metadata` structure exist
- **Resolve settings**: Add per-repository resolve settings (commitMode, format, style, useCommitConfig, replyToComments, replyLanguage)

### Changed

- **Config**: `addRepository()` now creates repositories with all default fields instead of only path/keywords/languages

## [0.18.3] - 2026-03-16

### Changed

- **README**: Update for all 7 skills — add `/magic-pr`, `/magic-review`, `/magic-resolve` sections, fix `/magic-done` description, add natural language triggers, update installation modes, config schema (`installationMode`, `branches.development`), and project structure

## [0.18.2] - 2026-03-16

### Changed

- **Desktop**: Display active agent title (from metadata) in the center of the title bar
- **Desktop**: Change sidebar toggle icons active color from blue to white

## [0.18.1] - 2026-03-16

### Changed

- **Skills**: Update skill icons for `/magic-pr`, `/magic-review`, and `/magic-resolve`

## [0.18.0] - 2026-03-16

### Added

- **Skills**: Add `/magic-pr` skill — push commits, create pull request and update Jira ticket
- **Skills**: Add `/magic-review` skill — perform code review on a PR (self-review or external)
- **Skills**: Add `/magic-resolve` skill — address review comments, amend commits and force-push
- **Desktop**: Add review workflow statuses (Reviewing, Changes requested, Approved) to agent status dropdown
- **Docs**: Add `/magic-pr`, `/magic-review`, `/magic-resolve` to landing page, terminal animations and documentation reference

### Changed

- **Skills**: `/magic-done` is now a post-merge finalization skill (verify merge, transition Jira to Done, clean up) — PR creation moved to `/magic-pr`
- **Skills**: `/magic-start` next steps now reference `/magic-pr` instead of `/magic-done`
- **Landing**: Section title updated from "4 skills" to "7 skills" with full workflow presentation
- **Landing**: Desktop mockup animation extended with 3 new phases (review, resolve, done)
- **Landing**: Skills manager mockup shows all 7 built-in skills
- **Install**: Install and uninstall scripts updated to handle 7 skills
- **Desktop**: Simplify close modal

## [0.17.5] - 2026-03-16

### Added

-

### Changed

-

### Fixed

-

## [0.17.4] - 2026-03-16

### Added

- **Desktop**: "No status" default option in the agent status dropdown — new agents now show a neutral "no status" badge that can be changed manually from the sidebar

### Changed

- **Desktop**: Include default metadata when creating a new agent so the status dropdown is visible immediately
- **Desktop**: Status options now use a `label` field decoupled from the stored `value`, with a renamed `getStatusOption` helper

## [0.17.3] - 2026-03-16

### Changed

- **Desktop**: Harmonize sidebar card backgrounds with Settings/Skills pages (`bg-white/[0.06]`, borderless cards, `rounded-xl`)
- **Desktop**: Style PR button with accent color matching the "What's New" button in Settings

## [0.17.2] - 2026-03-15

### Changed

- **Desktop**: Wrap "No uncommitted changes" placeholder in a card container matching the existing sidebar card style

### Fixed

- **Desktop**: Prevent terminal from scrolling up during TUI redraws
- **Skills**: Sync version number in `/magic-continue` and prevent future desync in release skill

## [0.17.1] - 2026-03-15

### Fixed

- **CI**: Pin macOS runner to `macos-14` to fix notarization build failure caused by `macos-latest` upgrading to macOS 15 (Sequoia) with incompatible `xcrun notarytool` output
- **CI**: Add `APPLE_TEAM_ID` guard in notarize script to prevent crashes when the variable is missing

## [0.17.0] - 2026-03-15

### Added

- **Skills**: Configurable base branch per repository — `/magic-start`, `/magic-done`, and `/magic-continue` now read `branches.development` from config and always ask the user to confirm the base branch (showing the configured default if available)
- **Desktop**: Display base branch alongside current branch in the agent sidebar — two side-by-side boxes with an arrow separator (e.g., `develop → feature/PROJ-123`)
- **Desktop**: `baseBranch` field in agent metadata, sent by skills via `/metadata` endpoint and displayed in the sidebar
- **Web UI**: "Branches" settings section in repository detail page with a "Development Branch" text input

### Changed

- **Skills**: `origin/main` is no longer hardcoded — all git commands (`git worktree add`, `git log`, `git diff`) now use `origin/$DEV_BRANCH`
- **Skills**: `/magic-done` Step 5.0 now prioritizes `$DEV_BRANCH` for PR base branch, with fallback to dynamic detection

## [0.16.2] - 2026-03-14

### Added

- **Desktop**: "What's New" button in Settings page (About section) — fetches release notes from GitHub API and opens the modal on demand
- **Desktop**: Hero image banner at the top of the What's New modal with close button overlaid

### Changed

- **Desktop**: What's New modal now filters release notes HTML to only show the "What's Changed" section (removes Installation, Full Changelog, etc.)
- **Desktop**: Removed "Release Notes" label from the modal for a cleaner design

## [0.16.1] - 2026-03-14

### Fixed

- **Desktop**: What's New modal not showing after auto-update — persist release notes from main process (`fs.writeFileSync`) instead of renderer `localStorage` which was destroyed before Chromium flushed LevelDB to disk

## [0.16.0] - 2026-03-14

### Added

- **Desktop**: Clickable status dropdown in the TicketHeader sidebar — click the status badge to open a dropdown and manually change the agent status (in progress, committed, ready for PR, PR created)

## [0.15.1] - 2026-03-14

### Fixed

- **CI**: Bump Node.js to 22 for desktop build jobs — `@electron/rebuild@4.0.3` requires Node >= 22.12.0, causing CI failures on typecheck and release workflows

## [0.15.0] - 2026-03-14

### Added

- **Desktop**: "What's New" modal displayed after an auto-update, showing the release notes from the GitHub Release. The modal appears once on restart after the update, and is dismissed permanently until the next update.
- **Desktop**: "What's New modal" option in the dev debug menu to preview the modal without triggering an update
- **Desktop**: `maxWidth` prop on the `Modal` component for flexible sizing

## [0.14.5] - 2026-03-14

### Fixed

- **Desktop**: Add Vite client type definitions (`vite-env.d.ts`) to fix `import.meta.env` TypeScript error in `UpdateOverlay`

## [0.14.4] - 2026-03-14

### Added

- **Desktop**: Add dev-only debug menu (Bug icon) with "Auto update steps" simulation and "Flood terminal" option for testing scroll behavior

### Changed

- **Desktop**: Restyle `UpdateOverlay` with glassmorphism (backdrop-blur, semi-transparent card, shadow), fixed card size, tada animation and confetti on download completion
- **Desktop**: Replace purple accent color with blue `#393BFF` for all update overlay states (spinner, download icon, check, progress bar, text)

### Fixed

- **Desktop**: Lock terminal scroll to bottom while a command is running — user can only scroll freely once the command finishes

## [0.14.3] - 2026-03-14

### Changed

- **Release**: Add post-release grep verification step in `/release` skill to automatically detect files not updated during a release

### Fixed

- **Release**: Align `magic-continue` (was v0.14.1) and `release` skill (was v0.11.2) versions that were missed during 0.14.2 release

## [0.14.2] - 2026-03-14

### Fixed

- **Desktop**: Prevent scroll from jumping back up during conversation in `TerminalPane` — auto-scroll now only fires when the user is near the bottom, matching the existing `TerminalView` behavior

## [0.14.1] - 2026-03-14

### Fixed

- **Desktop**: Update `BUILT_IN_SKILLS` and `SKILLS` constants to use `magic-*` prefix — skills were no longer recognized as built-in after the rename in v0.14.0, making them editable in the app

## [0.14.0] - 2026-03-14

### Changed

- **Skills**: Rename all commands from `/start`, `/continue`, `/commit`, `/done` to `/magic-start`, `/magic-continue`, `/magic-commit`, `/magic-done` for discoverability (type `/magic-` to find all commands)
- **Install**: Migration script removes old unprefixed skills before installing new `/magic-*` ones
- **Docs**: Updated documentation, landing page and README to reflect the `/magic-*` prefix

## [0.13.0] - 2026-03-13

### Added

- **Skill**: New `/continue` skill — resume work on an existing Jira ticket or GitHub issue (worktree detection, branch fallback, PR status)
- **Install**: `/continue` skill added to install and uninstall scripts
- **Desktop**: `/continue` added to built-in skills list and skills updater
- **Docs**: `/continue` skill card, usage example, i18n (EN/FR), and multi-repo section in landing page and documentation

### Changed

-

### Fixed

-

## [0.12.14] - 2026-03-13

### Added

- **Desktop**: Auto-detect Node.js version for script execution — injects nvm/fnm activation prefix when `.nvmrc` or `.node-version` is present

### Fixed

- **Desktop**: Remove job control noise (`[1] PID` / `[1] + done`) in script terminals by using a plain shell instead of login shell
- **Desktop**: Fix NVM version sort in `getShellPath()` — use semver comparison instead of alphabetical sort
- **Desktop**: Add Volta shims path (`~/.volta/bin`) to shell PATH resolution

## [0.12.13] - 2026-03-13

### Fixed

- **Desktop notifications**: Remove duplicate icon in macOS notifications — the `icon` parameter was adding a second image (right side) alongside the app bundle icon (left side), causing the old cached icon and the new icon to both appear

## [0.12.12] - 2026-03-13

### Fixed

- **Install**: Replace automatic DMG install (crash) with manual drag-and-drop flow — opens the DMG in Finder and asks the user to drag the app to Applications

## [0.12.11] - 2026-03-13

### Fixed

- **Install**: Strip quarantine attribute from downloaded DMG before mounting to fix silent `hdiutil attach` failure on macOS

## [0.12.10] - 2026-03-13

### Fixed

- **Install**: Auto-install app to `/Applications` without manual drag-and-drop from DMG

## [0.12.9] - 2026-03-13

### Fixed

- **Install**: Fix DMG filename mismatch — use hyphen (`Magic-Slash`) instead of space to match electron-builder output (`curl: (56) 404`)

## [0.12.8] - 2026-03-13

### Fixed

- **Install**: URL-encode space in DMG filename to fix desktop app download (`curl: (3) URL rejected: Malformed input`)

## [0.12.7] - 2026-03-13

### Fixed

- **Auto-update**: Remove safety net relaunch to prevent infinite update loop on unsigned-to-signed upgrade

## [0.12.6] - 2026-03-13

### Fixed

- **Auto-update**: Add macOS code signing and notarization to fix Squirrel.Mac update installation

## [0.12.5] - 2026-03-13

### Fixed

- **Auto-update**: Fix restart failure on macOS by force-closing windows before `quitAndInstall` and adding safety net relaunch

## [0.12.4] - 2026-03-13

### Changed

- **Languages configuration**: Remove global languages, move all language settings to repo-level only
  - Each repository now has its own `languages` object (`commit`, `pullRequest`, `jiraComment`, `discussion`)
  - New repositories are created with default languages (`en` for all)
  - Remove global "Default Languages" settings page from Web UI
  - Remove `PUT /api/languages` endpoint from Web UI server
  - Remove "Default (English/Francais)" option from repo language selects
  - Update `/start`, `/commit`, `/done` skills to read languages from repo config only

## [0.12.3] - 2026-03-13

### Added

- **Landing page**: Mobile/tablet blocker overlay displayed below 776px with pink background

### Fixed

- **Desktop notifications**: Use app icon instead of default Electron icon on macOS

## [0.12.2] - 2026-03-12

### Fixed

- **Desktop auto-update**: Clean up PTY terminals and status server before calling `quitAndInstall()` to prevent restart errors

## [0.12.1] - 2026-03-12

### Fixed

- **Desktop auto-update**: Add desktop build job to CI release workflow so `electron-updater` can find release assets (`.dmg`, `.zip`, `latest-mac.yml`)

## [0.12.0] - 2026-03-12

### Added

- **Desktop application**: Native Electron app for Magic Slash with integrated Claude Code terminals
  - Multiple concurrent Claude Code agents (up to 12) with state tracking (idle, working, waiting, completed, error)
  - Integrated xterm.js terminal emulation with terminal persistence across app restarts
  - Agent naming, metadata editing (title, description, ticket info), and resizable info sidebar
  - Multi-repository support with visual color coding per project
  - Built-in and custom skills management with creation, import/export, and sharing
  - Package manager auto-detection (npm, yarn, pnpm, bun) with one-click script execution
  - Automatic background app updates with progress tracking and auto-restart
  - Automatic skills synchronization between Claude Code and desktop app
  - Claude Code hooks integration for real-time terminal state and metadata tracking
  - Keyboard shortcuts for agent management (Cmd+N, Cmd+W, Cmd+B)
  - Multi-page UI (Terminals, Settings, Skills) with dark theme

## [0.11.2] - 2025-01-29

### Added

- **languages.discussion support**: `/commit` and `/done` now respect the `languages.discussion` setting
  - Configures the language Claude uses for interactions during commit and PR workflows
  - Supports both global and per-repository configuration

## [0.11.1] - 2025-01-29

### Changed

- **Commit settings enforcement**: `/commit` now strictly respects `coAuthor` and `includeTicketId` configuration
  - Co-author line only added when `coAuthor: true` is set
  - Ticket ID only included in commit message when `includeTicketId: true` is set

## [0.11.0] - 2025-01-29

### Added

- **Auto-permissions for /start**: Automatically adds required Bash permissions when starting a task
  - Permissions for creating worktrees, switching branches, and other git operations
  - Jira ticket status is now automatically updated to "In Progress" when starting a task
- **Local /release skill**: New internal skill for preparing Magic Slash releases
  - Updates version in all project files (package.json, README, docs, install script)
  - Manages CHANGELOG.md with proper formatting
  - Provides step-by-step release workflow guidance
- **Commit message preview in Web UI**: Shows a preview of the commit message format
  - Displays example commit message based on current settings (format, style, co-author, ticket ID)
  - Updates dynamically when settings change

## [0.10.0] - 2025-01-29

### Added

- **Web UI for configuration**: `magic-slash` now launches a local web interface instead of CLI menu
  - Modern dark theme with animated background orbs
  - Add, edit, and delete repositories with live path validation
  - Per-repository settings for commit, PR, and issues behavior
  - PR template detection and inline editing
  - Global language defaults configuration
- **Per-repository commit settings**:
  - `style`: Single-line or multi-line with body
  - `format`: Conventional, Angular, Gitmoji, or none
  - `coAuthor`: Add Claude as co-author in commits
  - `includeTicketId`: Add ticket ID from branch name in commit message
- **Per-repository PR settings**:
  - `autoLinkTickets`: Auto-link Jira/GitHub tickets in PR description (default: true)
- **Per-repository issues settings**:
  - `commentOnPR`: Add comment with PR link on Jira when creating PR (default: true)
- **PR template management**: View, edit, and generate PR templates directly from web UI

### Changed

- **`magic-slash` command**: Now launches web UI by default (use `--cli` for legacy terminal menu)
- **Skills updated**: `/commit` and `/done` now respect all per-repository settings
- **Default behaviors**: Auto-link tickets and comment on PR are now enabled by default

## [0.9.0] - 2025-01-28

### Added

- **Natural language invocation**: Invoke commands using natural language instead of slash commands
  - Say "démarre PROJ-123" or "work on PROJ-123" instead of `/start PROJ-123`
  - Say "je suis prêt à committer" or "ready to commit" instead of `/commit`
  - Say "on peut créer la PR" or "create the PR" instead of `/done`
  - Supports both French and English trigger phrases
- **Skills architecture**: Commands are now "skills" installed in `~/.claude/skills/`
  - Each skill contains full instructions + trigger phrases for natural invocation
  - Replaces the old `~/.claude/commands/` structure
- **Multi-repo commit support**: `/commit` now detects and commits across multiple worktrees
  - Automatically finds all worktrees for the same ticket ID
  - Shows summary of changes in each worktree before committing
- **Auto-fix for pre-commit hooks**: `/commit` automatically fixes linting/formatting errors
  - Detects ESLint, Prettier, Black, and other common pre-commit hooks
  - Automatically corrects issues and retries commit (up to 3 attempts)
- **Landing page improvements**:
  - Differentiated terminal animations showing both Jira and GitHub workflows
  - Mix of slash commands and natural language invocations in demo
  - New "Skills / Natural invocation" documentation section
  - New "Troubleshooting" documentation section with common issues and fixes
  - Language-aware examples (FR/EN) throughout documentation

### Changed

- **Simplified installation**: `install.sh` reduced from ~940 to ~490 lines
  - Skills are now the single source of truth (no separate commands)
  - Cleaner installation process with better feedback
- **Updated uninstall**: Now removes skills from `~/.claude/skills/` and cleans up legacy commands

### Performance

- **Optimized intro animation**: Improved performance on low-end devices

## [0.8.0] - 2025-01-28

### Added

- **Commit split evaluation in `/commit`**: New step that evaluates if staged changes should be split
  into multiple atomic commits
  - Detects when changes span multiple distinct features
  - Identifies mixed commit types (e.g., `feat` + `fix` + `chore`)
  - Recognizes independent scopes/modules that should be committed separately
  - Proposes split with description of each commit, asks for user confirmation
  - If accepted: unstages all, then stages and commits each logical group separately
- **Stats section on landing page**: New "Gagnez du temps" / "Save time" section showcasing productivity gains
  - Timeline comparing before/after times for each command (/start: 5min→30s, /commit: 2min→10s, /done: 5min→20s)
  - Detailed comparison table showing manual workflow steps vs Magic Slash automation
  - Bilingual support (FR/EN) consistent with rest of the site
- **Install box in CTA section**: Added curl install command directly in the "Ready to automate?" call-to-action

## [0.7.1] - 2025-01-27

### Changed

- **Landing page scroll animation**: Tripled scroll distance for intro animation (logo → tagline → terminal)
  - Animation now requires 9x viewport height instead of 3x for smoother experience
  - Prevents animation from feeling rushed when scrolling quickly

## [0.7.0] - 2025-01-27

### Added

- **PR template support in `/done`**: Now automatically detects and uses the project's PR template
  - Searches for templates in `.github/PULL_REQUEST_TEMPLATE.md`, `.github/pull_request_template.md`, or `docs/pull_request_template.md`
  - Fills all template sections when a project template is found
  - Falls back to default template if no project template exists

### Fixed

- **Landing page terminal animation**: Animation now properly resets when scrolling back up
  - Added timeout tracking system to cancel pending animations on reset
  - Prevents visual glitches with pre-checked steps when replaying animation
- **Terminal appearance timing**: Increased spacing between secondary terminal appearances (3% → 4% scroll intervals)

## [0.6.1] - 2025-01-26

### Fixed

- Fix markdown linting errors (table formatting, blank lines around lists)
- Fix YAML linting errors (line length in CI workflow and issue template)
- Fix shellcheck warnings (separate declare and assign for local variables)

## [0.6.0] - 2025-01-26

### Added

- **Multi-repository support**: Configure 1 to N repositories instead of hardcoded backend/frontend
  - Each repository now has a `path` and optional `keywords` array for smart detection
  - Keywords default to the repository name if not specified
- **Language settings**: Configure language preferences for each feature via `magic-slash` CLI
  - `Commit language`: Language for commit messages (English/Français)
  - `Pull Request language`: Language for PR title and description (English/Français)
  - `Jira comment language`: Language for Jira comments when PR is created (English/Français)
  - `Discussion language`: Language for Claude Code interactions (English/Français)
- **Language submenu in CLI**: New "Language settings" option in the main menu
  - Interactive language selection with arrow keys
  - Settings persisted in `~/.config/magic-slash/config.json`
- **Smart repository selection in `/start`**: Keyword-based scoring system
  - Labels/Components matching keywords: +10 points
  - Keywords found in title: +5 points
  - Keywords found in description: +2 points
  - Single high-score repo is auto-selected, multiple matches prompt user choice
- **CLI repository management**: New `magic-slash` CLI features
  - Dynamic menu showing all configured repositories
  - Add new repository with name, path, and keywords
  - Remove existing repositories
  - Edit repository path and keywords
- **Backward compatibility**: Automatically reads legacy v1 config format

### Changed

- **Installation flow**: Now asks "How many repositories?" (1-10) instead of hardcoded backend/frontend prompts
- **Configuration schema**: New format with structured repository objects

  ```json
  {
    "repositories": {
      "api": {"path": "/path/to/api", "keywords": ["backend", "api"]},
      "web": {"path": "/path/to/web", "keywords": ["frontend", "ui"]}
    }
  }
  ```

- **`/start` command**: Iterates over N configured repos instead of just backend/frontend
- **Scope detection**: Uses keyword scoring instead of simple BACK/FRONT/BOTH logic

## [0.5.0] - 2025-01-26

### Added

- **Version badge in header**: Dynamic version display in the floating navigation
  - Fetches version from `package.json` via GitHub raw content
  - Links to CHANGELOG.md for release notes

### Changed

- **Landing page code structure**: Extracted inline CSS and JavaScript into separate files
  - `styles.css`: All styling rules (~2300 lines)
  - `script.js`: All JavaScript logic (~1400 lines)
  - Reduces `index.html` from ~3300 to ~1900 lines for better maintainability
- **Install command styling**: Increased font-size from 13px to 17px for better readability

## [0.4.0] - 2025-01-25

### Added

- **Version tracking**: Installation version is now saved in `~/.config/magic-slash/config.json`
- **Smart update detection**: `install.sh` now detects previously installed versions
  - Shows "already up to date" message when same version is installed
  - Shows update prompt when a newer version is available
  - Arrow key navigation menu for update/cancel choices (consistent with CLI UX)

### Changed

- **Installer UX**: Replaced y/N prompts with arrow key selection menus for version choices
- **Config file structure**: Added `version` field to track installed version
- **ASCII logo**: New logo matching the brand identity (magic + /slash) with purple colored slash
  - Updated in `install.sh`, `uninstall.sh`, and `magic-slash` CLI

## [0.3.0] - 2025-01-25

### Added

- **Landing page multi-terminal animation**: Display 7 terminals during scroll to showcase parallel task execution
  - Central terminal with original animation
  - 6 side terminals (left, right, top-left, top-right, bottom-left, bottom-right) appearing sequentially
  - Each terminal displays a different Jira ticket ID (PROJ-42, PROJ-18, PROJ-95, PROJ-7, PROJ-156, PROJ-63, PROJ-204)
  - Terminals slide in from their respective directions with smooth animations

### Changed

- **Landing page scroll behavior**: Terminals now stay in position after zoom animation ends
  and scroll naturally with the page
- **Terminal appearance timing**: Increased spacing between terminal appearances for better visual effect
- **Install box styling**: Updated border-radius to 50px to match floating header, circular copy button

### Fixed

- **Terminal animation targeting**: Fixed animation selectors to target only the central terminal,
  preventing conflicts with cloned terminals

## [0.2.1] - 2025-01-25

### Fixed

- **Landing page**: Fix terminal animation not starting automatically due to race condition
  - `terminalAnimationComplete` variable was declared after the scroll event listener was attached
  - Moved variable declaration before `handleZoomScroll` to prevent "temporal dead zone" errors

## [0.2.0] - 2026-01-25

### Added

- **GitHub Issues support in `/start`**: Now supports starting tasks from GitHub issues
  - Detects ticket type automatically based on format (Jira: `PROJ-123`, GitHub: `123` or `#123`)
  - Searches for issues across all configured repositories
  - Prompts user to choose when same issue number exists in multiple repos
  - Adapts branch naming for GitHub issues (e.g., `feature/repo-name-123`)

## [0.1.0] - 2026-01-24

### Added

- **CLI `magic-slash`**: Interactive command-line tool for configuration management
  - TUI interface with keyboard navigation (arrow keys, Enter, q to quit)
  - Configure backend and frontend repository paths
  - Path validation with git repository detection
  - Persistent configuration stored in `~/.config/magic-slash/config.json`

## [0.0.1] - 2026-01-24

### Added

- **Slash commands for Claude Code**:
  - `/start <TICKET-ID>`: Start a task from a Jira ticket
    - Fetches ticket details via Atlassian MCP
    - Analyzes scope (backend/frontend/both) from labels and keywords
    - Creates git worktrees for isolated development
  - `/commit`: Create atomic commits with conventional messages
    - Analyzes staged changes
    - Generates conventional commit messages (`type(scope): description`)
    - Supports feat, fix, docs, style, refactor, test, chore types
  - `/done`: Finalize a task
    - Pushes commits to remote
    - Creates Pull Request via GitHub MCP
    - Updates Jira ticket status to "To be reviewed"
    - Adds PR link as comment on Jira ticket
- **Installation scripts**:
  - `install.sh`: One-line installation via curl
  - `uninstall.sh`: Clean removal of all components
- **Documentation website**: Landing page at magic-slash.io
- **CI/CD pipelines**:
  - `ci.yml`: Linting and validation workflow
  - `release.yml`: Automated GitHub releases on version tags
- **Community files**:
  - Issue templates (bug report, feature request)
  - Pull request template with checklist
  - Contributing guidelines
  - Code of conduct
  - Security policy

[0.156.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.156.0
[0.155.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.155.2
[0.155.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.155.1
[0.155.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.155.0
[0.154.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.154.1
[0.154.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.154.0
[0.153.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.153.1
[0.153.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.153.0
[0.152.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.152.4
[0.152.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.152.3
[0.152.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.152.2
[0.152.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.152.1
[0.152.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.152.0
[0.151.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.151.4
[0.151.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.151.3
[0.151.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.151.2
[0.151.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.151.1
[0.151.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.151.0
[0.150.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.150.0
[0.149.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.149.2
[0.149.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.149.1
[0.149.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.149.0
[0.148.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.148.0
[0.147.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.147.0
[0.146.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.146.1
[0.146.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.146.0
[0.145.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.145.2
[0.145.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.145.1
[0.145.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.145.0
[0.144.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.144.4
[0.144.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.144.3
[0.144.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.144.2
[0.144.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.144.1
[0.144.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.144.0
[0.143.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.143.1
[0.143.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.143.0
[0.142.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.142.0
[0.141.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.141.2
[0.141.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.141.1
[0.141.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.141.0
[0.140.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.8
[0.140.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.7
[0.140.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.6
[0.140.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.5
[0.140.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.4
[0.140.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.3
[0.140.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.2
[0.140.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.1
[0.140.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.140.0
[0.139.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.139.1
[0.139.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.139.0
[0.138.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.138.0
[0.137.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.137.0
[0.136.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.136.0
[0.135.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.135.0
[0.134.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.134.0
[0.133.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.8
[0.133.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.7
[0.133.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.6
[0.133.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.5
[0.133.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.4
[0.133.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.3
[0.133.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.2
[0.133.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.1
[0.133.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.133.0
[0.132.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.132.0
[0.131.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.131.2
[0.131.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.131.1
[0.131.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.131.0
[0.130.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.130.2
[0.130.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.130.1
[0.130.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.130.0
[0.129.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.129.0
[0.128.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.128.4
[0.128.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.128.3
[0.128.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.128.2
[0.128.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.128.1
[0.128.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.128.0
[0.127.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.127.0
[0.126.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.126.4
[0.126.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.126.3
[0.126.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.126.2
[0.126.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.126.1
[0.126.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.126.0
[0.125.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.125.5
[0.125.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.125.4
[0.125.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.125.3
[0.125.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.125.2
[0.125.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.125.1
[0.125.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.125.0
[0.124.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.124.2
[0.124.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.124.1
[0.124.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.124.0
[0.123.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.123.3
[0.123.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.123.2
[0.123.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.123.1
[0.123.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.123.0
[0.122.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.122.0
[0.121.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.121.0
[0.120.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.120.0
[0.119.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.119.0
[0.118.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.118.5
[0.118.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.118.4
[0.118.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.118.3
[0.118.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.118.2
[0.118.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.118.1
[0.118.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.118.0
[0.117.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.117.0
[0.116.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.116.0
[0.115.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.115.0
[0.114.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.114.0
[0.113.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.113.3
[0.113.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.113.2
[0.113.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.113.1
[0.113.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.113.0
[0.112.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.112.0
[0.111.10]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.10
[0.111.9]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.9
[0.111.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.8
[0.111.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.7
[0.111.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.6
[0.111.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.5
[0.111.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.4
[0.111.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.3
[0.111.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.2
[0.111.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.1
[0.111.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.111.0
[0.110.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.110.2
[0.110.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.110.1
[0.110.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.110.0
[0.109.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.109.0
[0.108.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.108.0
[0.107.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.107.1
[0.107.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.107.0
[0.106.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.106.0
[0.105.9]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.9
[0.105.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.8
[0.105.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.7
[0.105.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.6
[0.105.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.5
[0.105.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.4
[0.105.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.3
[0.105.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.2
[0.105.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.1
[0.105.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.105.0
[0.104.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.104.0
[0.103.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.103.0
[0.102.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.102.1
[0.102.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.102.0
[0.101.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.101.0
[0.100.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.100.0
[0.99.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.99.0
[0.98.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.98.6
[0.98.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.98.5
[0.98.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.98.4
[0.98.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.98.3
[0.98.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.98.2
[0.98.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.98.1
[0.98.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.98.0
[0.97.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.97.1
[0.97.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.97.0
[0.96.9]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.9
[0.96.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.8
[0.96.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.7
[0.96.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.6
[0.96.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.5
[0.96.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.4
[0.96.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.3
[0.96.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.2
[0.96.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.1
[0.96.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.96.0
[0.95.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.95.2
[0.95.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.95.1
[0.95.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.95.0
[0.94.10]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.10
[0.94.9]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.9
[0.94.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.8
[0.94.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.7
[0.94.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.6
[0.94.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.5
[0.94.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.4
[0.94.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.3
[0.94.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.2
[0.94.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.1
[0.94.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.94.0
[0.93.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.93.0
[0.92.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.92.1
[0.92.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.92.0
[0.91.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.91.3
[0.91.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.91.2
[0.91.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.91.1
[0.91.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.91.0
[0.90.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.90.0
[0.89.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.89.0
[0.88.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.88.0
[0.87.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.87.0
[0.86.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.86.6
[0.86.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.86.5
[0.86.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.86.4
[0.86.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.86.3
[0.86.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.86.2
[0.86.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.86.1
[0.86.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.86.0
[0.85.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.85.0
[0.84.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.84.1
[0.84.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.84.0
[0.83.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.83.0
[0.82.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.82.2
[0.82.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.82.1
[0.82.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.82.0
[0.81.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.81.0
[0.80.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.80.1
[0.80.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.80.0
[0.79.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.79.0
[0.78.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.78.0
[0.77.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.77.1
[0.77.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.77.0
[0.76.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.76.2
[0.76.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.76.1
[0.76.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.76.0
[0.75.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.75.3
[0.75.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.75.2
[0.75.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.75.1
[0.75.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.75.0
[0.74.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.74.3
[0.74.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.74.2
[0.74.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.74.1
[0.74.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.74.0
[0.73.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.73.0
[0.72.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.72.2
[0.72.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.72.1
[0.72.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.72.0
[0.71.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.71.5
[0.71.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.71.4
[0.71.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.71.3
[0.71.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.71.2
[0.71.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.71.1
[0.71.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.71.0
[0.70.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.70.0
[0.69.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.69.0
[0.68.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.68.6
[0.68.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.68.5
[0.68.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.68.4
[0.68.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.68.3
[0.68.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.68.2
[0.68.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.68.1
[0.68.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.68.0
[0.67.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.67.0
[0.66.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.66.0
[0.65.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.65.1
[0.65.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.65.0
[0.64.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.64.3
[0.64.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.64.2
[0.64.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.64.1
[0.64.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.64.0
[0.63.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.63.1
[0.63.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.63.0
[0.62.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.62.0
[0.61.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.61.0
[0.60.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.60.0
[0.59.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.59.3
[0.59.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.59.2
[0.59.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.59.1
[0.59.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.59.0
[0.58.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.58.0
[0.57.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.57.3
[0.57.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.57.2
[0.57.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.57.1
[0.57.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.57.0
[0.56.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.56.0
[0.55.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.55.1
[0.55.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.55.0
[0.54.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.54.1
[0.54.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.54.0
[0.53.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.53.0
[0.52.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.52.6
[0.52.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.52.5
[0.52.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.52.4
[0.52.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.52.3
[0.52.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.52.2
[0.52.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.52.1
[0.52.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.52.0
[0.51.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.51.0
[0.50.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.50.1
[0.50.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.50.0
[0.49.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.49.1
[0.49.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.49.0
[0.48.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.48.0
[0.47.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.47.4
[0.47.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.47.3
[0.47.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.47.2
[0.47.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.47.1
[0.47.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.47.0
[0.46.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.46.0
[0.45.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.45.3
[0.45.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.45.2
[0.45.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.45.1
[0.45.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.45.0
[0.44.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.44.3
[0.44.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.44.2
[0.44.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.44.1
[0.44.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.44.0
[0.43.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.43.6
[0.43.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.43.5
[0.43.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.43.4
[0.43.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.43.3
[0.43.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.43.2
[0.43.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.43.1
[0.43.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.43.0
[0.42.11]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.11
[0.42.10]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.10
[0.42.9]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.9
[0.42.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.8
[0.42.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.7
[0.42.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.6
[0.42.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.5
[0.42.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.4
[0.42.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.3
[0.42.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.2
[0.42.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.1
[0.42.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.42.0
[0.41.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.41.0
[0.40.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.40.0
[0.39.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.8
[0.39.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.7
[0.39.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.6
[0.39.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.5
[0.39.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.4
[0.39.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.3
[0.39.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.2
[0.39.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.1
[0.39.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.39.0
[0.38.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.38.1
[0.38.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.38.0
[0.37.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.37.2
[0.37.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.37.1
[0.37.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.37.0
[0.36.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.36.4
[0.36.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.36.3
[0.36.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.36.2
[0.36.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.36.1
[0.36.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.36.0
[0.32.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.32.5
[0.32.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.32.4
[0.32.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.32.3
[0.32.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.32.2
[0.32.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.32.1
[0.32.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.32.0
[0.31.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.31.0
[0.30.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.30.3
[0.30.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.30.2
[0.30.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.30.1
[0.30.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.30.0
[0.29.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.29.4
[0.29.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.29.3
[0.29.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.29.2
[0.29.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.29.1
[0.29.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.29.0
[0.28.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.28.4
[0.28.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.28.3
[0.28.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.28.2
[0.28.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.28.1
[0.28.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.28.0
[0.27.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.27.2
[0.27.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.27.1
[0.27.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.27.0
[0.26.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.26.0
[0.25.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.25.1
[0.25.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.25.0
[0.24.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.24.0
[0.23.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.23.0
[0.22.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.22.0
[0.21.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.21.1
[0.21.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.21.0
[0.20.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.20.2
[0.20.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.20.1
[0.20.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.20.0
[0.19.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.19.0
[0.18.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.18.3
[0.18.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.18.2
[0.18.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.18.1
[0.18.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.18.0
[0.17.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.17.5
[0.17.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.17.4
[0.17.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.17.3
[0.17.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.17.2
[0.17.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.17.1
[0.17.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.17.0
[0.16.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.16.2
[0.16.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.16.1
[0.16.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.16.0
[0.15.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.15.1
[0.15.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.15.0
[0.14.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.14.5
[0.14.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.14.4
[0.14.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.14.3
[0.14.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.14.2
[0.14.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.14.1
[0.14.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.14.0
[0.13.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.13.0
[0.12.14]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.14
[0.12.13]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.13
[0.12.12]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.12
[0.12.11]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.11
[0.12.10]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.10
[0.12.9]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.9
[0.12.8]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.8
[0.12.7]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.7
[0.12.6]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.6
[0.12.5]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.5
[0.12.4]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.4
[0.12.3]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.3
[0.12.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.2
[0.12.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.1
[0.12.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.12.0
[0.11.2]: https://github.com/xrequillart/magic-slash/releases/tag/v0.11.2
[0.11.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.11.1
[0.11.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.11.0
[0.10.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.10.0
[0.9.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.9.0
[0.8.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.8.0
[0.7.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.7.1
[0.7.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.7.0
[0.6.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.6.1
[0.6.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.6.0
[0.5.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.5.0
[0.4.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.4.0
[0.3.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.3.0
[0.2.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.2.1
[0.2.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.2.0
[0.1.0]: https://github.com/xrequillart/magic-slash/releases/tag/v0.1.0
[0.0.1]: https://github.com/xrequillart/magic-slash/releases/tag/v0.0.1
