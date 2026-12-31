/**
 * The webapp's message catalogue, and the reference every other language is typed
 * against — `fr.ts` is a `Record<keyof typeof en, string>`, so a missing key is a
 * tsc error rather than a hole on screen.
 *
 * Wording is the desktop app's wherever the two surfaces say the same thing
 * (`desktop/src/i18n/en.ts`).
 *
 * Interpolation is minimal — `{name}` placeholders, no plurals, no dates. Anything
 * that varies grammatically gets one entry per form (`.one` / `.many`), because a
 * suffix rule that works in English does not survive translation.
 */

export const en = {
  // ── Common ─────────────────────────────────────────────────────────────────
  'common.loading': 'Loading…',

  // ── Language switcher ──────────────────────────────────────────────────────
  'language.label': 'Interface language',
  'language.hint': 'Applies to this website, in this browser.',

  // ── Header, once signed in ─────────────────────────────────────────────────
  'nav.signOut': 'Sign out',

  // ── Login ──────────────────────────────────────────────────────────────────
  'login.title': 'Welcome back',
  'login.subtitle': 'Sign in to your Magic Slash account.',
  'login.email': 'Email',
  'login.emailPlaceholder': 'you@company.com',
  'login.password': 'Password',
  'login.submit': 'Sign in',
  'login.submitting': 'Signing in…',
  'login.failed': 'Incorrect email or password.',
  'login.invited': 'Invited to a team? Open your invitation link to create your account.',

  // ── Invitation ─────────────────────────────────────────────────────────────
  'invite.loading': 'Loading your invitation…',
  'invite.notFound.title': 'Invitation not found',
  'invite.notFound.body': 'This invitation link is invalid. Ask an admin to send you a new one.',
  'invite.unavailable.title': 'Invitation unavailable',
  'invite.unavailable.accepted':
    'This invitation has already been accepted. Just download the app and sign in.',
  'invite.unavailable.revoked':
    'This invitation has been revoked. Ask an admin to send you a new one.',
  'invite.unavailable.expired': 'This invitation has expired. Ask an admin to send you a new one.',
  'invite.unavailable.fallback': 'This invitation can no longer be used.',
  'invite.downloadApp': 'Download the app',
  'invite.joinLead': 'Join',
  'invite.subtitle': 'Create your Magic Slash account to accept this invitation.',
  'invite.email': 'Email',
  'invite.password': 'Password',
  'invite.passwordPlaceholder': 'At least 8 characters',
  'invite.submit': 'Accept & join {org}',
  'invite.submitting': 'Joining…',
  'invite.error.exists':
    'An account already exists for this email. Check your password and try again.',
  'invite.error.confirmEmail':
    'Check your inbox to confirm your email, then reopen this link to finish.',
  'invite.error.generic': 'Something went wrong. Please try again.',

  // ── The email-confirmation landing ───────────────────────────────────────
  // Read by components/EmailConfirmed.tsx, which draws over whatever the root of the
  // app host rendered. The visitor got here by opening a link in a mailbox and may
  // not be signed in on the web at all, so the copy says what happened and sends them
  // back to the app rather than offering anything to do here.
  'emailConfirmed.title': 'Email address confirmed',
  'emailConfirmed.body':
    'Your Magic Slash account now signs in with this address. Nothing else has changed.',
  'emailConfirmed.hint': 'You can close this tab and go back to the app.',
} as const
