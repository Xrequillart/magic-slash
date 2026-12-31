import type { en } from './en'

/**
 * French catalogue. Typed against `en`, so a key added there and forgotten here is a
 * tsc error rather than a hole on screen.
 *
 * Wording is taken from `desktop/src/i18n/fr.ts` wherever the two surfaces say the
 * same thing — the settings, organization and profile copy the webapp mirrors from
 * the desktop app is translated once, not twice.
 *
 * Vouvoiement throughout, which is what the desktop's settings and account copy uses.
 */
export const fr: Record<keyof typeof en, string> = {
  // ── Commun ─────────────────────────────────────────────────────────────────
  'common.loading': 'Chargement…',

  // ── Sélecteur de langue ────────────────────────────────────────────────────
  'language.label': 'Langue de l’interface',
  'language.hint': 'S’applique à ce site, dans ce navigateur.',
  'nav.signOut': 'Se déconnecter',

  // ── Connexion ──────────────────────────────────────────────────────────────
  'login.title': 'Content de vous revoir',
  'login.subtitle': 'Connectez-vous à votre compte Magic Slash.',
  'login.email': 'E-mail',
  'login.emailPlaceholder': 'vous@entreprise.com',
  'login.password': 'Mot de passe',
  'login.submit': 'Se connecter',
  'login.submitting': 'Connexion…',
  'login.failed': 'E-mail ou mot de passe incorrect.',
  'login.invited':
    'Invité dans une équipe ? Ouvrez votre lien d’invitation pour créer votre compte.',

  // ── Invitation ─────────────────────────────────────────────────────────────
  'invite.loading': 'Chargement de votre invitation…',
  'invite.notFound.title': 'Invitation introuvable',
  'invite.notFound.body':
    'Ce lien d’invitation n’est pas valide. Demandez à un admin de vous en envoyer un nouveau.',
  'invite.unavailable.title': 'Invitation indisponible',
  'invite.unavailable.accepted':
    'Cette invitation a déjà été acceptée. Téléchargez simplement l’application et connectez-vous.',
  'invite.unavailable.revoked':
    'Cette invitation a été révoquée. Demandez à un admin de vous en envoyer une nouvelle.',
  'invite.unavailable.expired':
    'Cette invitation a expiré. Demandez à un admin de vous en envoyer une nouvelle.',
  'invite.unavailable.fallback': 'Cette invitation ne peut plus être utilisée.',
  'invite.downloadApp': 'Télécharger l’application',
  'invite.joinLead': 'Rejoignez',
  'invite.subtitle': 'Créez votre compte Magic Slash pour accepter cette invitation.',
  'invite.email': 'E-mail',
  'invite.password': 'Mot de passe',
  'invite.passwordPlaceholder': 'Au moins 8 caractères',
  'invite.submit': 'Accepter et rejoindre {org}',
  'invite.submitting': 'En cours…',
  'invite.error.exists':
    'Un compte existe déjà pour cet e-mail. Vérifiez votre mot de passe et réessayez.',
  'invite.error.confirmEmail':
    'Consultez votre boîte mail pour confirmer votre e-mail, puis rouvrez ce lien pour terminer.',
  'invite.error.generic': 'Une erreur est survenue. Merci de réessayer.',

  // ── The email-confirmation landing ───────────────────────────────────────
  // Read by components/EmailConfirmed.tsx, which draws over whatever the root of the
  // app host rendered. The visitor got here by opening a link in a mailbox and may
  // not be signed in on the web at all, so the copy says what happened and sends them
  // back to the app rather than offering anything to do here.
  'emailConfirmed.title': 'Adresse e-mail confirmée',
  'emailConfirmed.body':
    'Votre compte Magic Slash se connecte désormais avec cette adresse. Rien d’autre n’a changé.',
  'emailConfirmed.hint': 'Vous pouvez fermer cet onglet et revenir à l’application.',
}
