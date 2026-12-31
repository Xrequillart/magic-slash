# magic-slash webapp (`app.magic-slash.io`)

Next.js (App Router) web app hosted on Vercel. It serves the public site,
sign-in and the organization **invitation funnel**. Everything done once signed in lives
in the desktop app.

## Stack

- Next.js 16 (App Router) + React 19
- Tailwind CSS 3 — magic-slash dark theme (mirrors `desktop/tailwind.config.cjs`)
- `@supabase/supabase-js` — same Supabase project as the desktop app

## Local development

```bash
cd webapp
cp .env.local.example .env.local   # fill NEXT_PUBLIC_SUPABASE_ANON_KEY
                                   # (and the ATLASSIAN_* pair to work on /api/atlassian/*,
                                   #  the APNS_* four to work on /api/push)
npm install
npm run dev                        # http://localhost:3000
```

## Environment variables

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (same as desktop) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable/anon key — RLS-protected, browser-safe |
| `ATLASSIAN_CLIENT_ID` | Atlassian OAuth 2.0 (3LO) app id, from the [developer console](https://developer.atlassian.com/console). Public value, but kept server-side alongside the secret |
| `ATLASSIAN_CLIENT_SECRET` | Its client secret. **Server-only — never `NEXT_PUBLIC_*`**, which would inline it into the browser bundle |
| `APNS_KEY_P8` | APNs auth key (`.p8`) from Apple Developer → Keys. **Server-only.** The PEM as is, with its newlines escaped as `\n`, or its bare base64 body |
| `APNS_KEY_ID` | That key's 10-character Key ID |
| `APNS_TEAM_ID` | The Apple Developer Team ID |
| `APNS_TOPIC` | The iOS app's bundle id, `io.magic-slash.ios` |

`/api/atlassian/token` hard-requires the two Atlassian variables: without both it
answers `500 { "error": "server_not_configured" }` and the desktop app can never
complete a connection. They live here rather than in the desktop app because an
Electron binary on a laptop cannot hold a secret — see `lib/atlassianState.ts`.

`/api/push` hard-requires the four `APNS_*` variables the same way (`500
server_not_configured`). It relays the iPhone companion's notifications: the Mac
posts a box sealed end to end, the route checks the caller's `push_devices` row
under RLS with the caller's own JWT (no service role) and forwards the box to
APNs. The contract is at the top of `app/api/push/route.ts`, the pure part in
`lib/apns.ts`.

## Routes

- `/` — the public site; on `app.magic-slash.io`, the login form
- `/login` — sign in; sends on to `/download`
- The signed-in pages (`/dashboard`, `/admin`, `/application`…) are gone: their job is
  done in the desktop app, back-office included. Their URLs redirect to `/download`
- `/invite/[token]` — public invitation funnel: preview org → sign up (or sign in)
  → accept the invitation (then a link to download the desktop app)
- `/api/atlassian/callback` — the redirect URI registered with Atlassian. Validates
  the desktop's `state` (`<nonce>.<port>`) and bounces the browser to that machine's
  loopback server. Never exchanges anything; reflects no request parameter
- `/api/atlassian/token` — the token exchange (`authorization_code` and
  `refresh_token`), the one place the Atlassian client secret is used. Returns the
  tokens to the desktop and stores nothing — no Supabase, no log line

## Supabase surface used

- `rpc('get_invitation_preview', { invitation_token })` — anon-readable preview
  (org name, invited email, role, effective status)
- `auth.signUp({ email, password })` / `auth.signInWithPassword(...)`
- `rpc('accept_invitation', { invitation_token })` — requires an authenticated
  session; the JWT email must match the invited email

## Deploy (Vercel)

- **Root Directory:** `webapp`
- Framework preset: Next.js
- Set the env vars above (Production + Preview). The two Supabase ones are
  required; the two `ATLASSIAN_*` ones are required only for the desktop app's
  Atlassian account connection, and `/api/atlassian/token` answers
  `500 server_not_configured` until both are set
- The four `APNS_*` ones are required only for the iPhone companion's push
  notifications; `/api/push` answers `500 server_not_configured` until all four are set
- Domain: `app.magic-slash.io`
