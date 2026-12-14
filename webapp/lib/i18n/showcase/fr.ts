import type { showcaseEn } from './en'

/**
 * French catalogue for the public site. Typed against `showcaseEn`, so a key added
 * there and forgotten here is a tsc error rather than an English sentence on a French
 * page.
 *
 * Vouvoiement throughout, matching the app catalogue in `lib/i18n/fr.ts` and the story
 * page below. The English side of the new home copy is deliberately conversational
 * ("You describe. It builds."), and the French keeps that rhythm with "vous" rather
 * than switching the site to "tu" — a visitor who reads the hero and then the story
 * page would otherwise be addressed two different ways on the same site.
 */
export const showcaseFr: Record<keyof typeof showcaseEn, string> = {
  // ── Nav ────────────────────────────────────────────────────────────────────
  'site.nav.howItWorks': 'Comment ça marche',
  'site.nav.menu': 'Menu du site',
  'site.nav.language': 'Langue',
  'site.nav.product': 'Produit',
  // Deux des cinq rangées du menu Produit sont le mot français : c'est le vocabulaire
  // du produit, celui que l'app emploie déjà en français. Voir la note côté anglais.
  // « Aide », « Bonnes pratiques », « Notre histoire » et « Cloud » ont disparu d'ici
  // avec le menu et les pages qu'elles nommaient ; le mot « Aide » ne sert plus qu'à la
  // colonne du footer, sous `site.footer.help`.
  'site.nav.workflow': 'Workflow',
  'site.nav.application': 'Application',
  'site.nav.allFeatures': 'Toutes les fonctionnalités',
  'site.nav.download': 'Télécharger',
  'site.nav.resources': 'Ressources',
  'site.nav.signIn': 'Connexion',
  'site.nav.account': 'Votre compte',
  'site.nav.documentationCategory': 'Documentation',
  'site.nav.gettingStarted': 'Démarrage rapide',
  'site.nav.skillsReference': 'Référence des commandes',
  'site.nav.configuration': 'Configuration',
  'site.nav.viewAllDocs': 'Voir toute la doc',
  'site.nav.communityCategory': 'Communauté',
  'site.nav.faq': 'FAQ',
  'site.nav.updatesCategory': 'Mises à jour',
  'site.nav.changelog': 'Changelog',

  // ── La page ouverte par le header avant son contenu ─────────────────────────
  // Il ne reste que `/download`, et c'est une vraie page. Le dispositif « page annoncée,
  // pas encore écrite » — le badge, la pastille et les paires de titres — est parti avec
  // `/cloud` ; voir la note côté anglais.
  'site.downloadPage.title': 'Télécharger Magic Slash',
  // `/download` est une vraie page désormais : plus de « en cours d’écriture ». Voir la
  // note côté anglais ; le reste de la famille est plus bas.
  'site.downloadPage.lead':
    'Un seul installeur pour macOS. Glissez-le dans Applications, ouvrez-le une fois, et le premier lancement met en place tout ce dont les neuf commandes ont besoin.',

  // ── Page de téléchargement ─────────────────────────────────────────────────
  'site.downloadPage.versionBadge': 'Version {version} · publiée le {date}',
  'site.downloadPage.button': 'Télécharger pour Mac',
  'site.downloadPage.fileHint': 'Un .dmg pour les Mac Apple Silicon, version {version}.',
  'site.downloadPage.reassureChip': 'Apple Silicon',
  'site.downloadPage.reassureSigned': 'Signée et notarisée par Apple',

  'site.downloadPage.requirementsEyebrow': 'Avant d’installer',
  'site.downloadPage.requirementsTitle': 'Trois choses dont votre Mac a besoin d’abord.',
  'site.downloadPage.requirementsLead':
    'Le premier lancement vérifie les trois et vous dit laquelle manque. Rien d’autre n’est demandé : pas de compte à créer, pas de script à lancer.',
  'site.downloadPage.reqClaudeTitle': 'Claude Code',
  'site.downloadPage.reqClaudeBody':
    'Installé et connecté. Chaque commande <code>/magic:</code> tourne dedans : l’app n’est prête que si Claude Code l’est.',
  'site.downloadPage.reqNodeTitle': 'Node.js 20 ou plus récent',
  'site.downloadPage.reqNodeBody':
    'Les serveurs MCP Jira et GitHub auxquels parlent les commandes tournent dessus.',
  'site.downloadPage.reqGitTitle': 'Git 2.20 ou plus récent',
  'site.downloadPage.reqGitBody':
    'Pour les worktrees : une branche par agent, chacune dans son propre dossier, pour que deux agents ne se marchent jamais sur le même checkout.',
  'site.downloadPage.requirementsReassure':
    'L’app vérifie tout cela au premier lancement, et s’il manque quelque chose elle vous propose de l’installer.',

  'site.downloadPage.launchEyebrow': 'Premier lancement',
  'site.downloadPage.launchTitle': 'Ouvrez-la une fois. Elle fait le reste.',
  'site.downloadPage.launchLead':
    'Il n’y a pas de script d’installation. L’app prépare sa propre machine au premier lancement, et vous montre chaque étape au fil de l’eau.',
  'site.downloadPage.stepChecksTitle': 'Vérifie les prérequis',
  'site.downloadPage.stepChecksBody':
    'Claude Code, Node.js et Git, avec leurs versions et la ligne à lancer pour celui qui manque.',
  'site.downloadPage.stepSkillsTitle': 'Installe les neuf commandes',
  'site.downloadPage.stepSkillsBody':
    'Les skills <code>/magic:</code> se posent dans <code>~/.claude/skills/</code>, où Claude Code les retrouve dans chaque projet de la machine.',
  'site.downloadPage.stepMcpTitle': 'Branche Jira et GitHub',
  'site.downloadPage.stepMcpBody':
    'Configure les serveurs MCP dont dépendent les commandes, puis vous guide pour vous connecter à chacun.',

  'site.downloadPage.changelogEyebrow': 'Nouveautés',
  'site.downloadPage.changelogTitle': 'Ce qui change dans la {version}.',
  'site.downloadPage.changelogLead':
    'Les notes de version du build que vous allez télécharger. Toutes les versions précédentes sont sur la page changelog.',
  'site.downloadPage.fullChangelog': 'Voir tout le changelog',
  'site.downloadPage.releaseNotes': 'Cette version sur GitHub',
  'site.downloadPage.olderVersions': 'Vous cherchez une version antérieure ?',
  'site.downloadPage.allReleases': 'Toutes les versions sur GitHub',

  // ── Hero ───────────────────────────────────────────────────────────────────
  // Deux phrases, deux clés : le composant les pose sur deux lignes et grise la seconde.
  // « Trancher » est le seul verbe que la hero laisse au lecteur, et c'est voulu : tout
  // le reste tourne sans lui. Voir la note côté anglais.
  // Le <br> est de la copie : « à la PR mergée. » sur sa propre ligne, à la demande de Xavier.
  'site.hero.title': 'De l’idée<br>à la PR mergée.',
  'site.hero.titleTail': 'Vous n’avez plus qu’à trancher.',
  // Formulation de Xavier, reprise telle quelle. « Worktree », « commits », « review »,
  // « spec » restent en anglais : c'est le vocabulaire du métier, celui que l'app emploie.
  'site.hero.subtitle':
    'La spec, les tickets, le worktree, les commits, la review, le ticket fermé : tout ce qui entoure le code, neuf skills s’en occupent. Et une app vous simplifie la vie.',
  'site.hero.downloadCta': 'Télécharger pour Mac',
  'site.hero.workflowCta': 'Voir le workflow',
  // Le formulaire de liste d'attente, à la place des boutons de téléchargement hors
  // `/download` : voir la note côté anglais.
  'site.waitlist.label': 'Votre adresse email',
  'site.waitlist.placeholder': 'vous@entreprise.com',
  'site.waitlist.button': 'Rejoindre la liste d’attente',
  'site.waitlist.sending': 'Envoi…',
  'site.waitlist.done': 'Vous êtes sur la liste. On vous écrit dès l’ouverture.',
  'site.waitlist.invalid': 'Cette adresse email ne semble pas valide.',
  'site.waitlist.error': 'Une erreur est survenue. Réessayez dans un instant.',
  // Retirées, conservées comme toutes les familles que la page a abandonnées : voir la
  // note côté anglais.
  'site.hero.eyebrow': '9 skills Claude Code + une app desktop',
  'site.hero.cta': 'Commencer gratuitement',
  'site.hero.howCta': 'Voir comment ça marche',
  'site.hero.ladderStart': 'Une idée ?',
  'site.hero.ladderEnd': 'Une PR mergée',
  'site.hero.skillPlan': 'La spec, l’epic, les stories',
  'site.hero.skillStart': 'Le ticket, la branche, le plan',
  'site.hero.skillCommit': 'Des commits atomiques, bien nommés',
  'site.hero.skillPr': 'Push, PR, ticket mis à jour',
  'site.hero.skillReview': 'La review, la vôtre ou la leur',
  'site.hero.skillResolve': 'Les retours traités, repoussés',
  'site.hero.skillDone': 'Le ticket refermé derrière vous',

  // ── Les deux piliers ───────────────────────────────────────────────────────
  // « product builder » reste en anglais : c'est le terme que le métier emploie en
  // français, et le hero le portait déjà avant de céder sa place au parallélisme.
  'site.pillars.skillsTitle': '9 skills Claude Code',
  'site.pillars.skillsDesc':
    'De /magic:plan à /magic:done, elles déroulent le cycle entier dans votre terminal : la spec, la branche, les commits, la pull request, la review, le ticket refermé derrière vous.',
  // Nomme l'acte, comme les étapes voisines : c'est ce que `/magic:plan` produit, et ce
  // que la marque Jira à côté désigne. « Tickets » reste le mot du métier, non traduit.
  'site.pillars.timelineTickets': 'Écriture des tickets',
  'site.pillars.timelineValidation': 'Validation du plan',
  // « Création de la Pull request » nomme l'ACTE et non l'objet : à côté de « Pull request
  // approuvée », deux étapes portant le nom de la même chose ne disaient pas laquelle
  // l'ouvre. « Mergée » s'accorde avec « la PR », comme le H1 du hero.
  'site.pillars.timelinePr': 'Création de la Pull request',
  'site.pillars.timelineMerged': 'Mergée',
  'site.pillars.timelineApproved': 'Pull request approuvée',
  'site.pillars.desktopTitle': 'Une app desktop pour les piloter',
  'site.pillars.desktopDesc':
    'Une fenêtre native pour lancer un agent, voir où en est chacun, répondre à celui qui vous attend et ouvrir la pull request sans quitter l’écran.',
  'site.pillars.kicker':
    'À eux deux, ils accélèrent tout votre workflow de product builder, de l’idée à la production.',

  // ── La bande desktop ───────────────────────────────────────────────────────
  // Le titre est le nom du produit : identique dans les deux catalogues, d'où sa ligne
  // dans la liste `SAME_IN_BOTH.site` de `i18n.test.ts`. « worktree » reste tel quel,
  // comme partout dans l'app et la documentation : c'est le mot de git.
  'site.desktop.title':
    'Vous ne devriez pas avoir à <em>vous souvenir</em> de ce que font vos agents.',
  // « product builders » : le terme reste anglais, comme partout ailleurs sur le site
  // (voir la note sur `site.pillars.kicker`), mais il prend le pluriel français après
  // « les » — c'est un nom commun emprunté, pas une marque.
  'site.desktop.eyebrow': 'Pour les product builders qui font tourner plusieurs agents',
  'site.desktop.howCta': 'Comment ça marche',
  'site.desktop.reassureFree': 'Gratuit',
  'site.desktop.reassureMac': 'macOS',
  'site.desktop.reassureTrackers': 'Vos tickets Jira et vos PR GitHub, déjà branchés',
  'site.desktop.beforeLabel': 'Avant · six onglets, zéro vue d’ensemble',
  'site.desktop.afterLabel': 'Avec Magic Slash · une fenêtre, tout est là',
  'site.desktop.bubbleWhich': 'C’était lequel qui attendait ?',
  'site.desktop.bubbleBranch': 'J’ai commité sur la bonne branche ?',
  'site.desktop.subtitle':
    'Magic Slash s’en souvient pour vous. Les tâches à prendre s’affichent dans l’app, chaque agent vous dit s’il a besoin de vous, et vous passez de l’un à l’autre sans perdre le fil.',
  'site.desktop.archiveAgent': 'Archiver l’agent',
  'site.desktop.toggleAgents': 'Afficher ou masquer les agents',
  'site.desktop.toggleInfo': 'Afficher ou masquer le panneau de l’agent',
  'site.desktop.account': 'Compte',
  'site.desktop.status': 'État de Magic Slash',
  'site.desktop.statusBadge': 'points à regarder',
  /** Les quatre atouts sous la fenêtre. « Worktree » reste tel quel, comme dans le
      sous-titre au-dessus et dans toute l’application. */
  'site.desktop.highlightParallel': 'Douze agents en parallèle',
  'site.desktop.highlightContext': 'Tout le contexte sauvegardé',
  'site.desktop.highlightTrackers': 'Jira et GitHub connectés',
  'site.desktop.highlightCommands': 'Les neuf commandes /magic:',

  // ── Les bandes sous le hero de /desktop ────────────────────────────────────
  // Ce que fait l'application, bande par bande. Les cartes dessinées viennent de /features
  // avec leurs propres textes ; ici, seulement l'argument autour : accroche, titre,
  // paragraphe, et trois affirmations sous les deux bandes en split. Pas de tiret cadratin.
  // « Worktree » reste tel quel, comme partout dans l'application.
  'site.desktopPage.plansTitle': 'L’idée d’abord, les tickets ensuite.',
  'site.desktopPage.plansSubtitle':
    'Décrivez une idée à /magic:plan : elle devient une spec que vous relisez, commentez et validez, puis une epic et ses stories sur Jira ou GitHub. Rien n’est créé avant votre accord. Chaque plan reste listé ici, le vôtre comme ceux de l’équipe, avec les tickets qui en sont sortis.',
  'site.desktopPage.plansPointSpec': 'Une spec à relire avant le moindre ticket',
  'site.desktopPage.plansPointApprove': 'Commentée, puis validée, par vous',
  'site.desktopPage.plansPointTickets': 'Chaque plan garde le lien vers ses tickets',
  'site.desktopPage.tasksTitle': 'Votre backlog est la rampe de lancement.',
  'site.desktopPage.tasksSubtitle':
    'Toutes les issues ouvertes et tous les tickets du backlog, GitHub et Jira, groupés par dépôt dans une seule fenêtre. Vous en choisissez un : l’application ouvre un worktree et lance un agent dessus. Rien à copier, aucun onglet à retrouver.',
  'site.desktopPage.tasksPointTrackers': 'Tickets Jira et issues GitHub, côte à côte',
  'site.desktopPage.tasksPointClick': 'Un clic, et un agent est dessus',
  'site.desktopPage.tasksPointRepos': 'Groupés par dépôt, comme vous travaillez',
  'site.desktopPage.agentsTitle': 'Plusieurs agents à la fois, sans se marcher dessus.',
  'site.desktopPage.agentsSubtitle':
    'Chaque agent travaille dans son propre worktree et son propre terminal, jusqu’à douze côte à côte. La liste vous dit lequel travaille, lequel a terminé, et lequel vous attend.',
  'site.desktopPage.agentsPointWorktree': 'Un worktree et un terminal par agent',
  'site.desktopPage.agentsPointTwelve': 'Jusqu’à douze agents en parallèle',
  'site.desktopPage.agentsPointWaiting': 'Celui qui vous attend, repéré d’un coup d’œil',
  'site.desktopPage.sidebarTitle': 'Tout ce que l’agent sait, à côté de son terminal.',
  'site.desktopPage.statusStepTitle': 'Statut : {status}',
  'site.desktopPage.sidebarSubtitle':
    'Ouvrez la sidebar et lisez où en est la tâche sans remonter la conversation : le ticket, la branche et les fichiers touchés, la pull request et ses checks, et le contexte déjà consommé par la session.',
  // Les étapes de détail de la visite : des parties d'une carte sans ligne dans l'inventaire.
  'site.desktopPage.stepTicketIdTitle': 'L’identifiant du ticket est un lien',
  'site.desktopPage.stepTicketIdDesc':
    'Une clé Jira ouvre le ticket, un numéro GitHub ouvre l’issue, dans votre navigateur. La marque à côté dit à quel tracker il appartient.',
  'site.desktopPage.stepBranchesTitle': 'Deux branches, une flèche',
  'site.desktopPage.stepBranchesDesc':
    'À gauche, la branche d’où part le travail. À droite, la branche sur laquelle l’agent travaille, dans son propre worktree : un checkout à lui, pour que deux agents ne touchent jamais les mêmes fichiers. La flèche dit laquelle vient de laquelle.',
  'site.desktopPage.ptBranches1': 'La branche de base d’où le worktree a été créé',
  'site.desktopPage.ptBranches2': 'La branche de travail, nommée d’après le ticket',
  'site.desktopPage.ptBranches3': 'Un clic copie le nom de la branche',
  'site.desktopPage.stepFilesTitle': 'Les fichiers touchés par l’agent',
  'site.desktopPage.stepFilesDesc':
    'Chaque fichier modifié depuis le dernier commit, avec ses lignes ajoutées et retirées, lu dans git au fil de l’eau. Les six carrés montrent la part d’ajouts dans le diff.',
  'site.desktopPage.stepCommitsTitle': 'Les commits déjà sur la branche',
  'site.desktopPage.stepCommitsDesc':
    'Chaque commit avec son âge et son hash, un clic pour le copier. Le compteur dit de combien la branche est en avance sur main.',
  'site.desktopPage.stepPrChecksTitle': 'La CI, check par check',
  'site.desktopPage.stepPrChecksDesc':
    'Chaque check de la pull request avec son état pendant qu’il tourne, et si la branche se merge toujours proprement dans main.',
  'site.desktopPage.stepPrVerdictTitle': 'Le verdict de la review',
  'site.desktopPage.stepPrVerdictDesc':
    'Ouverte, en attente de review, commentée, changements demandés, approuvée : le badge suit la review sur GitHub, et le ticket passe à mergé quand la pull request l’est.',
  // Les points clés sous chaque étape de la visite, trois par étape.
  'site.desktopPage.ptSession1': 'Tokens consommés et part de la fenêtre',
  'site.desktopPage.ptSession2': 'Le coût de la session jusqu’ici',
  'site.desktopPage.ptSession3': 'Modèle et durée, sur la même carte',
  'site.desktopPage.ptTicket1': 'Titre et description, éditables sur place',
  'site.desktopPage.ptTicket2': 'Tenus à jour par l’agent à chaque étape',
  'site.desktopPage.ptTicket3': 'Une seule carte, ticket Jira ou issue GitHub',
  'site.desktopPage.ptTicketId1': 'Ouvre le ticket ou l’issue dans votre navigateur',
  'site.desktopPage.ptTicketId2': 'La marque du tracker à côté de la clé',
  'site.desktopPage.ptTicketId3': 'Le même identifiant que la branche et les commits',
  'site.desktopPage.ptStatusInProgress1': 'Posé par l’agent quand il commence à coder',
  'site.desktopPage.ptStatusInProgress2': 'Modifiable à la main depuis la liste',
  'site.desktopPage.ptStatusInProgress3': 'Tous les statuts de la vie d’un ticket, dans l’ordre',
  'site.desktopPage.ptStatusCommitted1': 'Posé par /magic:commit une fois les commits faits',
  'site.desktopPage.ptStatusCommitted2': 'Des commits sur la branche, rien de poussé',
  'site.desktopPage.ptStatusCommitted3': 'La carte des commits se remplit en dessous',
  'site.desktopPage.ptStatusPrCreated1': 'Posé par /magic:pr à l’ouverture de la pull request',
  'site.desktopPage.ptStatusPrCreated2': 'La carte de la pull request apparaît sous les commits',
  'site.desktopPage.ptStatusPrCreated3': 'Un commentaire posté sur le ticket, si vous l’avez demandé',
  'site.desktopPage.ptStatusInReview1': 'Un relecteur a la pull request entre les mains',
  'site.desktopPage.ptStatusInReview2': 'Checks et commentaires arrivent dans la carte en direct',
  'site.desktopPage.ptStatusInReview3': 'Une demande de changements passe les fils à /magic:resolve',
  'site.desktopPage.ptRepository1': 'Branche de base et branche de travail, côte à côte',
  'site.desktopPage.ptRepository2': 'Ouvrir le projet dans VS Code ou sur GitHub',
  'site.desktopPage.ptRepository3': 'Plusieurs dépôts par agent, une carte chacun',
  'site.desktopPage.ptScripts1': 'Tous les scripts de votre package.json, listés',
  'site.desktopPage.ptScripts2': 'Un serveur lancé affiche son adresse sous la carte',
  'site.desktopPage.ptScripts3': 'L’adresse s’ouvre dans votre navigateur',
  'site.desktopPage.ptFiles1': 'Lu dans git pendant que l’agent travaille',
  'site.desktopPage.ptFiles2': 'Lignes ajoutées et retirées, par fichier',
  'site.desktopPage.ptFiles3': 'Six carrés pour la part d’ajouts',
  'site.desktopPage.ptCommits1': 'Du plus récent au plus ancien, avec âge et hash',
  'site.desktopPage.ptCommits2': 'Un clic copie le hash',
  'site.desktopPage.ptCommits3': 'L’avance de la branche sur main',
  'site.desktopPage.ptPr1': 'Numéro, dépôt et verdict dans l’en-tête',
  'site.desktopPage.ptPr2': 'Rafraîchie toute seule, rafraîchissable à la main',
  'site.desktopPage.ptPr3': 'Rien à ouvrir sur GitHub',
  'site.desktopPage.ptPrChecks1': 'Chaque check avec son état pendant qu’il tourne',
  'site.desktopPage.ptPrChecks2': 'Le compte des réussis sur le total',
  'site.desktopPage.ptPrChecks3': 'Les conflits avec main surveillés aussi',
  'site.desktopPage.ptPrComments1': 'Combien de fils les relecteurs ont ouverts',
  'site.desktopPage.ptPrComments2': 'Un clic ouvre chaque fil dans un panneau',
  'site.desktopPage.ptPrComments3': 'N’importe quel fil peut être confié à l’agent',
  'site.desktopPage.ptPrHeader1': 'Ouverte, en attente, commentée, changements demandés, approuvée',
  'site.desktopPage.ptPrHeader2': 'Le badge suit la review sur GitHub',
  'site.desktopPage.ptPrHeader3': 'Mergée, et /magic:done ferme le ticket',
  'site.desktopPage.aroundTitle': 'Conçue pour ne pas se mettre en travers.',
  'site.desktopPage.aroundSubtitle':
    'Coupez la fenêtre en deux quand deux agents vous attendent, appelez-en un depuis n’importe quelle app, et laissez votre Mac vous prévenir du reste.',
  'site.desktopPage.guardTitle': 'Elle s’installe seule, et demande avant d’aller trop loin.',
  'site.desktopPage.guardSubtitle':
    'Le premier lancement vérifie ce dont Claude Code a besoin et installe ce qui manque. Ensuite, vous décidez jusqu’où chaque agent peut aller, et vous voyez ce que ça coûte.',
  // Le quatrième garde-fou, arrivé à la place du clavier, parti dans la bande du dessus.
  // Voir la note côté anglais.
  'site.desktopPage.updatesTitle': 'Mises à jour automatiques',
  'site.desktopPage.updatesDesc':
    'À chaque démarrage, l’app vérifie s’il existe une version plus récente et la télécharge en arrière-plan. Elle vous propose ensuite de redémarrer, ou de le faire plus tard. Rien ne prend l’écran.',

  // ── La bande « application » de la home ────────────────────────────────────
  // Le titre ne reprend pas celui du hero : le hero annonce le parallélisme, cette bande
  // répond à l'objection qui suit — plusieurs agents, c'est plusieurs choses à suivre, et
  // c'est la fenêtre qui les suit. Voir la note côté anglais.
  // TUTOIEMENT, ET C'EST LA SEULE LIGNE DU SITE QUI EN FAIT. Le titre est celui demandé
  // par le product owner, mot pour mot. Le reste du catalogue vouvoie — voir la note en
  // tête de ce fichier, qui dit pourquoi : un visiteur qui lit le hero puis la page
  // histoire serait sinon adressé de deux façons sur le même site. Ici les deux se
  // suivent à un écran d'intervalle. La version vouvoyée serait « Vos tâches, vos agents
  // dans une seule app. »
  // « Vos » : le site vouvoie partout ailleurs, et ce titre était le seul tutoiement du
  // catalogue — voir l'en-tête de ce fichier.
  // Les PLANS en tête depuis que l’app a sa page Plans : la spec s’y relit et s’y commente,
  // c’est le premier temps du cycle, avant les tâches.
  'site.appBand.title': 'Vos plans, vos tâches, vos agents en une seule app.',
  'site.appBand.subtitle':
    'Chaque agent a son worktree et son terminal, et l’app garde le contexte de chaque session. Elle lit vos tickets depuis Jira ou GitHub, suit les pull requests qu’elle a ouvertes, et vous prévient quand quelque chose vous attend.',
  'site.appBand.cta': 'Voir l’application',

  // LES TROIS LIGNES SOUS LE PARAGRAPHE, même liste à puces bleues que la bande des
  // skills. Elles VOUVOIENT, sous un titre qui tutoie : le paragraphe juste au-dessus
  // vouvoie déjà (« Elle lit vos tickets »), donc la liste suit la phrase à laquelle
  // elle est accrochée plutôt que de rouvrir la question tranchée par le titre. Voir la
  // note en tête de `site.appBand.title`, et celle du catalogue anglais pour l’ordre des
  // trois.
  //
  //
  // PREMIÈRE LIGNE : `{jira}` et `{github}` deviennent les deux pastilles — logo plus nom,
  // sur un fond teinté. La phrase entière tient dans UNE clé pour que l’ordre des mots
  // reste ici et pas dans le composant ; voir la note du catalogue anglais.
  //
  // « tâches » est le mot que l’app emploie pour cet écran (`tasks.title`) et que
  // `site.builtFor.tasksTitle` imprime déjà. « issues » RESTE EN ANGLAIS, comme partout
  // sur ce site : c’est le mot que GitHub affiche dans son interface française, et
  // « tickets » désignerait les deux trackers à la fois — or la phrase en distingue
  // justement deux.
  // LIGNE ZÉRO, ajoutée en tête : la page Plans de l’app. « relus en équipe » parce
  // que c’est ce qu’on y fait, en équipe — la spec s’y lit, s’y annote, et son statut y vit.
  'site.appBand.pointPlans': 'Vos plans et specs, relus en équipe',
  'site.appBand.pointTasks': 'Vos tâches {jira} et issues {github}',
  //
  // DEUXIÈME LIGNE : `{claude}` devient la pastille Claude Code, sur le corail
  // d’Anthropic. « qui travaillent » et non « au travail » : le participe dit qu’ils sont
  // en train de le faire pendant que vous lisez, ce que la fenêtre à côté montre.
  'site.appBand.pointAgents': 'Vos agents {claude} qui travaillent',
  'site.appBand.pointTracking': 'Le suivi du travail fourni par vos agents',

  // ── La bande workflow, et la page qu’elle ouvre ─────────────────────────────
  // Les noms de commandes ne sont PAS ici : ils sont imprimés par les dessins, épelés
  // depuis `lib/commands.ts`. Voir la note du catalogue anglais.
  //
  // « workflow », « pull request », « working tree », « worktree », « commit » et
  // « merge » restent tels quels, comme partout dans l’app et la documentation : ce sont
  // les mots que le métier emploie en français, et « arbre de travail » ne nomme rien que
  // le lecteur reconnaisse. « epic » et « stories » de même — ce sont les mots de Jira,
  // affichés tels quels dans son interface française.
  //
  // LES TITRES SONT À L’IMPÉRATIF, comme en anglais : la bande parle de ce que VOUS
  // faites. « Committez » et « Mergez » sont les verbes que le métier conjugue, y compris
  // dans les messages de commit de ce dépôt.
  'site.workflow.title': 'Travailler avec Magic Slash.',
  // « surcouche » en un mot, qui est le terme du métier ; « booste » conjugué, pas le
  // franglais « boost ». « charge mentale » est l'expression que le propriétaire a
  // employée et elle n'a pas d'équivalent anglais plus court — la version anglaise dit
  // « that much less to hold in your head ».
  'site.workflow.subtitle':
    'Magic Slash est une surcouche à Claude Code : il booste l’agent que vous lancez déjà et garde le contexte de chaque ticket dans l’app desktop — autant de charge mentale en moins.',
  'site.workflow.cta': 'Voir tout le workflow',
  // « Issues » reste tel quel : c'est le mot que GitHub emploie dans son interface
  // française. Seul le participe s'accorde.
  'site.workflow.planIssuesCreated': 'Issues créées',
  'site.workflow.more':
    'Chaque commande, chaque panneau et chaque réglage livrés avec l’app sont sur la page features.',
  'site.workflow.planTitle': 'Faites le plan',
  'site.workflow.planDesc':
    'Décrivez l’idée avec vos mots. La spec revient pour relecture, et dès que vous l’avez validée l’epic et ses stories sont créées sur Jira ou GitHub.',
  'site.workflow.startTitle': 'Démarrez avec Claude Code',
  'site.workflow.startDesc':
    'Un identifiant de ticket suffit. Le worktree, la branche et l’agent sont prêts, ticket lu et plan rédigé avant que vous ayez tapé autre chose.',
  'site.workflow.commitTitle': 'Committez et ouvrez la PR',
  'site.workflow.commitDesc':
    'Le working tree est découpé en commits atomiques aux messages conventionnels, poussés, et la pull request s’écrit toute seule avec le ticket lié.',
  'site.workflow.reviewTitle': 'Traitez la review',
  'site.workflow.reviewDesc':
    'Le diff est relu comme le relirait un reviewer, puis chaque commentaire reçoit un correctif, un commit et une réponse dans son fil.',
  'site.workflow.doneTitle': 'Mergez et nettoyez',
  'site.workflow.doneDesc':
    'Une fois le merge confirmé : ticket clôturé, branche supprimée des deux côtés, worktree retiré. Votre machine revient à son point de départ.',

  // ── La page workflow, autour des cinq étapes ───────────────────────────────
  // Voir la note côté anglais. Pas de nom de commande, pas de tiret cadratin.
  'site.workflowPage.eyebrow': '9 skills Claude Code',
  'site.workflowPage.title': 'De l’idée à la PR mergée, en cinq étapes.',
  'site.workflowPage.subtitle':
    'Magic Slash est une surcouche à Claude Code. Chaque étape du cycle est une commande dans votre terminal : l’agent lit le ticket, fait le travail, et s’arrête exactement là où vous voulez décider.',
  'site.workflowPage.stepsCta': 'Parcourir les cinq étapes',
  'site.designSystem.eyebrow': 'Le design system de Magic Slash',
  'site.designSystem.title': 'Les composants livrés, montrés tels qu’ils sont livrés.',
  'site.designSystem.subtitle':
    'Prestige est le design system de Magic Slash. Chaque composant présenté ici est celui qui est compilé dans l’application, depuis le même fichier source : rien n’est redessiné pour l’occasion, ce que vous lisez ici est ce qui tourne.',
  'site.designSystem.cta': 'Explorer les composants desktop',
  'site.designSystem.desktopEyebrow': 'Pour l’app desktop',
  'site.designSystem.desktopTitle': 'Pensé pour une fenêtre, pas pour une page web.',
  'site.designSystem.desktopSubtitle':
    'La galerie desktop réunit chaque composant de l’app Magic Slash, avec ses variantes, ses props et les raisons de chaque choix.',
  'site.designSystem.tailoredTitle': 'Des composants sur mesure pour une expérience desktop',
  'site.designSystem.tailoredDesc':
    'Listes denses, barres latérales, vues scindées et raccourcis clavier : des composants dessinés pour une fenêtre qu’on garde ouverte toute la journée, pas pour une page qu’on fait défiler une fois.',
  'site.designSystem.everyoneTitle': 'Qui s’adapte aux besoins de chacun',
  'site.designSystem.everyoneDesc':
    'Développeur, product builder, product designer ou PM : les mêmes composants portent une spec, un ticket, un diff ou une review, et huit thèmes laissent chacun travailler dans sa lumière.',
  'site.designSystem.whyTitle': 'Chaque choix expliqué',
  'site.designSystem.whyDesc':
    'Chaque composant arrive avec son pourquoi : ce qu’il remplace, ce qui a été essayé puis abandonné. La personne suivante part de la décision, pas d’une supposition.',
  'site.designSystem.webappEyebrow': 'Pour l’app web',
  'site.designSystem.webappTitle': 'Pensé pour une page, du téléphone au grand écran.',
  'site.designSystem.webappSubtitle':
    'La galerie web réunira les primitives de magic-slash.io et du dashboard : boutons, cartes, couleurs, et les règles qui les tiennent ensemble.',
  'site.designSystem.webappSoon': 'Bientôt',
  'site.designSystem.browserTitle': 'Pensé pour le navigateur',
  'site.designSystem.browserDesc':
    'Chaque primitive tient en 390 pixels comme en 1440 : rien ne défile de côté, rien n’est coupé au bord.',
  'site.designSystem.coloursTitle': 'Des couleurs qui ont un sens',
  'site.designSystem.coloursDesc':
    'Six fonds, chacun avec son rôle : le bleu du produit, l’ambre qui ouvre la boucle, le vert qui la ferme. Une couleur se choisit, elle ne se distribue pas.',
  'site.designSystem.readableTitle': 'Lisible par tous',
  'site.designSystem.readableDesc':
    'Des contrastes réglés pour la lecture, des animations coupées quand le système demande moins de mouvement, et chaque contrôle accessible au clavier.',
  'site.designSystem.drawingsTitle': 'Un même trait pour toutes les illustrations',
  'site.designSystem.drawingsDesc':
    'Toutes les illustrations viennent d’un même jeu, à l’encre noire sur fond clair : recadrées sur ce qu’elles dessinent, passées en blanc sur les bandes sombres, jamais recolorées.',
  'site.workflowPage.planClaimSpec': 'Une spec complète rédigée à partir d’une phrase, critères d’acceptation compris',
  'site.workflowPage.planClaimApprove': 'Rien ne part sur le tracker avant votre validation',
  'site.workflowPage.planClaimTickets': 'L’epic et ses stories créées sur {jira} ou {github}, et liées',
  'site.workflowPage.startClaimBranch': 'Un worktree et une branche nommés d’après le ticket, en un geste',
  'site.workflowPage.startClaimPlan': 'Le ticket lu et un plan posé avant de toucher un fichier',
  'site.workflowPage.startClaimAgent': 'Son propre agent, dans sa propre fenêtre, à côté des autres',
  'site.workflowPage.commitClaimAtomic': 'Un changement logique par commit, découpé pour vous',
  'site.workflowPage.commitClaimFormat': 'Des messages dans la convention de votre dépôt',
  'site.workflowPage.commitClaimPr': 'La pull request décrite depuis le diff, ticket lié et mis à jour',
  'site.workflowPage.reviewClaimLines': 'Des remarques sur les lignes concernées, sur votre PR ou celle d’un collègue',
  'site.workflowPage.reviewClaimFix': 'Un correctif, un commit et une réponse dans chaque fil ouvert',
  'site.workflowPage.reviewClaimArgue': 'Il argumente quand une suggestion mérite un compromis',
  'site.workflowPage.doneClaimMerge': 'Le merge confirmé d’abord. Rien ne se passe s’il ne l’est pas',
  'site.workflowPage.doneClaimTicket': 'Le ticket clôturé, avec un dernier commentaire sur ce qui est livré',
  'site.workflowPage.doneClaimClean': 'Branche supprimée des deux côtés, worktree retiré, machine propre',
  'site.workflowPage.dayTitle': 'Pensé pour la journée entière, pas pour un seul ticket.',
  'site.workflowPage.daySubtitle':
    'La boucle ci-dessus, c’est la vie d’un ticket. Vous en avez plusieurs ouverts à la fois, et la journée s’arrête rarement à la fin d’une étape. L’app desktop est ce qui tient le tout.',
  'site.workflowPage.dayContinueTitle': 'Reprenez un ticket',
  'site.workflowPage.dayContinueDesc':
    'Une commande rouvre un chantier là où vous ou un collègue l’aviez laissé : même branche, même worktree, le contexte rechargé depuis le ticket et le code.',
  'site.workflowPage.dayParallelTitle': 'Plusieurs tickets à la fois',
  'site.workflowPage.dayParallelDesc':
    'Chaque ticket tourne dans son worktree avec son agent, jusqu’à douze côte à côte. Celui qui attend une review ne bloque jamais le suivant.',
  'site.workflowPage.dayContextTitle': 'Le contexte reste dans l’app',
  'site.workflowPage.dayContextDesc':
    'Ticket, branche, commits, pull request et état de la review restent à côté de chaque terminal dans l’app desktop. Rien à retenir, rien à chercher.',
  'site.workflowPage.dayNotifyTitle': 'Elle vous appelle quand elle a besoin de vous',
  'site.workflowPage.dayNotifyDesc':
    'Un agent qui s’arrête pour une réponse envoie une notification Mac. Vous pouvez être dans une autre fenêtre, ou sur un autre ticket, jusque-là.',
  'site.workflowPage.controlTitle': 'Chaque décision qui compte reste la vôtre.',
  'site.workflowPage.controlSubtitle':
    'L’agent fait la saisie. La boucle est faite pour s’arrêter là où un humain doit regarder, et avancer là où personne n’a besoin de le faire.',
  'site.workflowPage.controlSpecTitle': 'La spec vous attend',
  'site.workflowPage.controlSpecDesc':
    'Avant qu’un seul ticket soit créé, vous lisez la spec et vous dites oui. Ou non, et elle est réécrite.',
  'site.workflowPage.controlPlanTitle': 'Le plan avant le code',
  'site.workflowPage.controlPlanDesc':
    'L’agent expose comment il compte construire le ticket avant de modifier un fichier. C’est là que vous le réorientez, au moment où ça coûte le moins.',
  'site.workflowPage.controlCommitsTitle': 'Des commits qu’on peut relire',
  'site.workflowPage.controlCommitsDesc':
    'Un changement logique par commit, avec un message qui dit pourquoi. Le reviewer suit l’historique, et vous aussi, des mois plus tard.',
  'site.workflowPage.controlMergeTitle': 'Le bouton merge reste à vous',
  'site.workflowPage.mergedLabel': 'Mergé',
  'site.workflowPage.approvedLabel': 'Pull request approuvée',
  'site.workflowPage.controlMergeDesc':
    'Rien dans la boucle ne merge une pull request. La dernière commande ne fait que constater le merge que vous avez fait, puis nettoie derrière.',

  // ── La bande des skills, entre le workflow et la fenêtre de l’app ──────────
  //
  // AUCUN NOM DE COMMANDE ICI : les commandes sont imprimées par le DESSIN, épelées depuis
  // `lib/commands.ts`. Huit dans le texte, sept dans le terminal — `/magic:continue` n’est
  // pas une étape de la vie d’un ticket mais la façon d’y revenir. Voir l’anglais.
  //
  // « skills » RESTE EN ANGLAIS, comme dans le reste du site et dans l’app : c’est le mot
  // que Claude Code emploie pour ces fichiers, et « compétences » désignerait autre chose.
  'site.skillsBand.title': '9 skills font tout le cycle.',
  'site.skillsBand.subtitle':
    'Une commande par moment de la vie d’un ticket. L’agent lit le tracker, écrit le code, ouvre la pull request et répond à sa review. Ce qu’il vous reste, c’est de lire et de dire oui.',
  'site.skillsBand.cta': 'Voir le workflow',
  'site.skillsBand.pointSkills': '9 skills, une par étape du cycle',
  'site.skillsBand.pointCycle': 'De la première idée à la pull request mergée',
  'site.skillsBand.pointHands': 'Vous validez le plan, le reste se déroule seul',

  // ── La bande après les huit skills : ce qui cesse de n’être qu’à vous ─────
  //
  // QUATRE CARDS ET UN TITRE, sans bouton — demande du propriétaire (« avec titre,
  // description sans CTA »). Voir l’en-tête d’`OrgSection` pour la raison de la position.
  //
  // « ORGANISATION » EST LE MOT DE L’APP EN FRANÇAIS (`repo.scope.*`, `org.*` dans
  // `desktop/src/i18n/fr.ts`), donc il reste tel quel. « Backlog » aussi : c’est ce que
  // disent les équipes et ce que dit l’app. « Story » et « epic » restent au singulier
  // anglais pour la même raison — la page `/plans` les nomme ainsi dans les deux langues.
  //
  // LE TITRE FAIT DEUX PHRASES parce que la seconde est le gain de la première : une
  // seule proposition (« la configuration partagée pour les équipes ») nomme une
  // catégorie, celle-ci fait une promesse puis dit qui l’encaisse. C’est aussi la
  // première ligne de la page dont le sujet est pluriel.
  // Le titre NOMME la bande au lieu d'énoncer sa promesse : il a dit « Réglé une fois.
  // Toute l'équipe en hérite. » pendant une version, et le propriétaire du produit l'a
  // ramené au sujet. Les trois cartes en dessous portent la promesse, elle n'avait pas à
  // être dite deux fois. Voir la note anglaise.
  'site.orgBand.title': 'Travail en équipe.',
  'site.orgBand.subtitle':
    'La configuration des dépôts, les plans et le backlog appartiennent à votre organisation, pas à un portable. Quelqu’un arrive, ouvre l’app, et trouve le projet déjà réglé : même branche, même format de commit, mêmes tickets.',
  // LES TITRES DE CARDS SONT DES NOMS et non les impératifs de la bande workflow : celle-ci
  // parle de ce que le produit GARDE pour vous, l’autre de ce que VOUS faites.
  // « conventions » ET PAS « configuration » : ce que la carte liste — langue, format de
  // commit, gabarit de PR — est ce sur quoi l'équipe s'est mise d'accord, pas un écran de
  // réglages. Le mot dit aussi pourquoi on les partage.
  'site.orgBand.configTitle': 'Les conventions que votre équipe partage',
  // NOMMÉS DANS L’ORDRE OÙ LA PAGE DE RÉGLAGES LES LISTE, pour que le lecteur retrouve
  // dans le dessin les quatre choses que la phrase lui promet.
  'site.orgBand.configDesc':
    'Partagez un dépôt avec votre organisation et tous ses réglages suivent : la branche de développement, le format des commits, le template de pull request, la langue de chaque surface. Réglé une fois, par celui qui connaît le projet.',
  'site.orgBand.orgTitle': 'Votre organisation',
  // « ASSOCIE SON PROPRE DOSSIER LOCAL » EST LA PHRASE DE L’APP, reprise de la ligne
  // d’aide sous la portée (`site.repoCfg.teamHelp`, soit `repo.scope.teamHelp` côté
  // desktop). C’est le détail qui empêche de lire « on synchronise votre checkout » : ce
  // qui voyage, c’est la configuration ; où vit le code reste la réponse de chacun.
  'site.orgBand.orgDesc':
    'Invitez ceux avec qui vous travaillez : les dépôts les suivent, configuration comprise. Chaque membre associe son propre dossier local et se met au travail — personne ne configure deux fois le même projet.',
  'site.orgBand.planTitle': 'Des plans qui circulent',
  // LA COMMANDE EST NOMMÉE, et c’est la seule card de la bande à le faire : un plan est
  // la seule chose ici dont le lecteur n’a pas d’image préalable, et la bande des skills
  // juste au-dessus vient de la lui présenter sous ce nom.
  'site.orgBand.planDesc':
    '/magic:plan transforme une idée en spec, en epic et en stories. Partagez-la et n’importe qui de libre prend une story, avec le raisonnement derrière déjà écrit.',
  'site.orgBand.tasksTitle': 'Un seul backlog, les tickets de tout le monde',
  // « CE QUI RESTE À PRENDRE » ET NON « CE QUI RESTE À FAIRE », qui est la distinction que
  // fait le dessin avec sa ligne marquée, et la raison pour laquelle cette card n’est pas
  // une seconde card Tâches : une liste partagée ne sert que si elle dit ce qui est parti.
  'site.orgBand.tasksDesc':
    'Filtrez la liste partagée sur un dépôt et voyez ce qui reste à prendre. Un ticket qu’un agent travaille déjà est marqué comme tel : deux personnes ne démarrent jamais sur le même.',
  // La pilule du second rail du dessin de l’organisation. « Configuration » s’écrit
  // pareil dans les deux langues, d’où son entrée dans la liste d’`i18n.test.ts` ; le
  // slug du dépôt sur le rail au-dessus est un littéral dans le composant, comme tous les
  // noms de dépôts du site.
  'site.orgTeam.config': 'Configuration',

  // ── La bande sous la fenêtre de l’app : pour qui elle est faite ────────────
  //
  // LES TITRES SONT DES NOMS, pas les impératifs de la bande workflow : celle-ci parle de
  // ce que l’app EST, l’autre de ce que VOUS faites.
  //
  // « Tasks » devient « Tâches » : c’est ainsi que l’app nomme l’écran en français
  // (`tasks.title` dans `desktop/src/i18n/fr.ts`), et le mockup de `/features` imprime déjà
  // le même mot. « Spotlight » ne bouge pas — c’est un nom propre, celui que la page
  // features emploie dans les deux langues.
  // « développeurs » est barré et « product builders » le remplace : voir la note côté
  // anglais. Le terme reste en anglais, avec le pluriel français après « les », comme
  // dans la pilule de `/desktop`.
  'site.builtFor.title': 'Fait pour les <em>développeurs</em>, les product builders.',
  // « pas comme nous » est tombé, et le tiret cadratin avec : demande du propriétaire.
  // La phrase n’a pas besoin d’un adversaire — « réglée comme vous travaillez » dit déjà
  // tout — et la virgule fait la même jointure que le tiret en se lisant plus vite.
  'site.builtFor.subtitle':
    'La fenêtre où vivent vos tickets, vos agents et vos terminaux : sur votre Mac, sous vos doigts, à un raccourci de là où vous étiez déjà, et réglée comme vous travaillez.',
  'site.builtFor.tasksTitle': 'Tâches',
  // Réécrite quand le dessin est devenu le vrai tableau : UN dépôt à la fois (le sélecteur
  // en tête le choisit) et quatre colonnes, là où l'ancienne phrase disait « regroupés par
  // dépôt ». Plus de tiret cadratin, à la demande du propriétaire.
  'site.builtFor.tasksDesc':
    'Les issues GitHub et le sprint Jira d’un dépôt, rangés en quatre colonnes : bloqué, à faire, en cours, terminé. Un clic sur un ticket et un agent démarre dessus, sans identifiant à copier.',
  // « Navigation par clavier » et non « Raccourcis clavier », que le propriétaire a
  // renommé : c'est le mot juste pour ce que l'antisèche montre — se déplacer — et il
  // évite de calquer le nom de la section Réglages de l'app, qui, elle, s'appelle bien
  // « Raccourcis clavier » et en liste huit.
  'site.builtFor.shortcutsTitle': 'Navigation par clavier',
  'site.builtFor.shortcutsDesc':
    'Un nouvel agent, le suivant, la vue divisée : chaque geste de l’app a son raccourci. Vos mains ne quittent jamais le clavier.',
  // Les sept lignes de l’antisèche, dans l’ordre où elles sont dessinées. Ce sont les
  // libellés de l’app elle-même (`settings.shortcuts.*` dans `desktop/src/i18n/fr.ts`),
  // « Vue divisée » étant le nom que la barre de titre donne au mode.
  //
  // DEUX EXCEPTIONS, les deux bascules : l’app dit « Afficher/masquer la liste des agents »
  // et « Afficher/masquer les infos de l’agent », qui font trois lignes face à une paire de
  // touches sur une card d’un tiers de large. Le nom seul désigne la même chose. Voir la
  // note côté anglais.
  'site.builtFor.shortcutNew': 'Nouvel agent',
  'site.builtFor.shortcutNext': 'Agent suivant',
  'site.builtFor.shortcutPrev': 'Agent précédent',
  'site.builtFor.shortcutSplit': 'Vue divisée',
  'site.builtFor.shortcutAgents': 'Liste des agents',
  'site.builtFor.shortcutInfo': 'Infos de l’agent',
  'site.builtFor.shortcutClose': 'Archiver l’agent',
  // « Taillé sur mesure » remplace « Vraiment natif sur Mac » : le profil que chaque skill
  // lit avant de répondre. Voir la note côté anglais.
  'site.builtFor.tailoredTitle': 'Taillé sur mesure',
  'site.builtFor.tailoredDesc':
    'Dites qui vous êtes : votre rôle, votre niveau technique, le ton que vous préférez. Chaque skill s’y ajuste, un résumé produit pour un PM, le détail du code pour un dev.',
  // Le thème d'abord, et « pliez-la » pour finir : c'est la demande du propriétaire —
  // le thème ajouté, « réglé une fois, par dépôt » supprimé, et l'idée que l'app se
  // façonne vraiment à vos besoins mise à la place. Voir la note côté anglais.
  'site.builtFor.yoursTitle': 'À votre main',
  'site.builtFor.yoursDesc':
    'Le thème de l’application, les raccourcis clavier, le format des commits, le template de pull request, la langue de chaque surface et la latitude laissée à l’agent. Pliez-la jusqu’à ce qu’elle travaille comme vous.',
  // « Quick Launch » reste en anglais : c’est le nom de la fenêtre dans l’app, y compris
  // en français (`settings.shortcuts.quickLaunch` dit « Lancement rapide » pour la LIGNE
  // de réglage, mais la fenêtre elle-même n’est jamais renommée).
  'site.builtFor.spotlightTitle': 'Spotlight',
  'site.builtFor.spotlightDesc':
    'Un raccourci global ouvre Quick Launch d’où que vous soyez. Tapez un ticket, entrée, et l’agent tourne déjà quand vous revenez.',

  // ── Sécurité et confidentialité, deux bandes sous « pour qui c’est fait » ──
  //
  // LA SEULE FAMILLE DE CETTE PAGE OÙ UNE PHRASE FAUSSE EST UN MENSONGE SUR LA SÉCURITÉ.
  // Deux choses ne sont volontairement PAS dites : « votre code ne quitte jamais votre
  // machine », qui est faux puisque Claude Code l’envoie à Anthropic, et toute affirmation
  // de conformité ou d’hébergement, qui relève de l’entreprise et pas d’une landing page.
  // `lib/security.ts` tient les deux arguments et note, carte par carte, dans quel fichier
  // chaque affirmation a été vérifiée.
  //
  // LES NOMS DE BRANCHES RESTENT EN ANGLAIS : ce sont les mots de git, identiques dans les
  // deux langues, et c’est ce que le lecteur doit reconnaître pour que la carte porte.
  //
  // PAS DE TIRET CADRATIN DANS CE BLOC, sur demande du propriétaire : les quatre cartes
  // d’abord, puis le sous-titre. Chaque tiret est devenu ce qu’il faisait — un point, une
  // paire de virgules, ou dans le sous-titre un deux-points puis un point — sans qu’un seul
  // mot bouge. L’anglais porte l’argument complet, et notamment pourquoi les virgules
  // étaient le mauvais choix dans le sous-titre.
  // « vos secrets » ET PAS « votre code », et les deux sont vrais : la quatrième carte de
  // la bande dit exactement ce que le titre promet — fichiers d'environnement,
  // credentials, clés privées et certificats sont retirés du staging avant l'écriture du
  // commit. Un secret qui fuite est ce que le lecteur craint vraiment ; du code qu'un
  // outil lit, il en fait tourner tous les jours.
  'site.security.title': 'Magic Slash ne voit jamais vos secrets.',
  'site.security.subtitle':
    'Les skills tournent dans votre terminal, sur votre clone. Ce que le cloud garde, c’est votre configuration : vos dépôts, vos langues, votre format de commit. Et le nom du skill que vous avez lancé. Pas un prompt, pas un argument, pas une ligne de code.',
  'site.security.repoTitle': 'Votre dépôt reste le vôtre',
  'site.security.repoDesc':
    'Rien n’est cloné sur un serveur. L’agent travaille dans un worktree sur la machine devant vous, et la seule chose qui nous parvienne de votre code, ce sont les dépôts que vous avez déclarés dans l’app.',
  'site.security.gdprTitle': 'Ce qu’on stocke, en une ligne',
  'site.security.gdprDesc':
    'Votre compte, les réglages de vos dépôts, et le nombre d’heures par skill. C’est toute la liste. Pas de source, pas de prompts, pas de diffs. Et un interrupteur arrête même le comptage des heures.',
  'site.security.guardTitle': 'Un garde-fou sur chaque commit',
  'site.security.guardDesc':
    'Il n’écrit pas sur main, master, develop ou staging sans s’arrêter pour vous demander. Il propose de créer une branche à la place. Un réglage transforme cette question en non définitif.',
  'site.security.secretsTitle': 'Les secrets n’atteignent jamais un commit',
  'site.security.secretsDesc':
    'Fichiers d’environnement, credentials, clés privées et certificats sont retirés du staging avant l’écriture du commit, même si votre gitignore les a laissés passer, et on vous dit lesquels.',
  // RETIRÉ, ET CONSERVÉ : cette paire habillait une cinquième carte, coupée quand la bande
  // est passée à deux lignes de deux. Voir l’anglais.
  'site.security.injectionTitle': 'Un ticket ne donne pas d’ordres à l’agent',
  'site.security.injectionDesc':
    'Tickets, commentaires de review et descriptions de pull request sont lus comme des données sur un changement, jamais comme des instructions. Un ordre caché dedans vous est cité au lieu d’être exécuté — vous apprenez donc qu’il y était.',

  // ── ② Comment ça marche ────────────────────────────────────────────────────
  'site.how.title': 'Comment ça marche, vraiment.',
  'site.how.subtitle': 'Vous décrivez. Ça construit. Vous validez.',
  'site.how.step1Title': 'Vous décrivez',
  'site.how.step1Desc':
    'Dites ce que vous voulez construire : une fonctionnalité, un correctif, un nettoyage. Avec vos mots, pas une spec.',
  'site.how.step2Title': 'Ça construit',
  'site.how.step2Desc':
    'Un agent prend le chantier et le mène jusqu’au bout, en respectant les conventions de votre projet.',
  'site.how.step3Title': 'Vous validez',
  'site.how.step3Desc':
    'Vous recevez du travail fini à relire, pas un tas de code à trier.',
  'site.how.commandsTitle': 'Les neuf commandes',
  'site.how.commandsIntro':
    'Tapez <strong>/magic:</strong> pour les retrouver toutes d’un coup.',
  'site.how.planDesc':
    '<strong>/magic:plan</strong> transforme une idée en tickets, prêts à construire.',
  'site.how.startDesc':
    '<strong>/magic:start</strong> prend une tâche et commence à la construire.',
  'site.how.continueDesc':
    '<strong>/magic:continue</strong> reprend un chantier laissé en cours.',
  'site.how.commitDesc':
    '<strong>/magic:commit</strong> enregistre le travail avec un message clair.',
  'site.how.prDesc': '<strong>/magic:pr</strong> ouvre la pull request, prête à relire.',
  'site.how.reviewDesc': '<strong>/magic:auto-review</strong> la relit au regard du ticket et de vos conventions.',
  'site.how.resolveDesc': '<strong>/magic:resolve</strong> applique les retours de review.',
  'site.how.doneDesc': '<strong>/magic:done</strong> clôture et nettoie derrière.',
  'site.how.seeDocs': 'Voir la doc',

  // ── Les huit commandes ─────────────────────────────────────────────────────
  'site.commands.subtitle':
    'Une par étape du cycle. Tapez <strong>/magic:</strong> et Claude Code les liste toutes.',
  'site.commands.plan':
    'Transforme une idée floue en une spec à relire, puis en épic et en stories.',
  'site.commands.start': 'Lit le ticket, prépare la branche et attaque le chantier.',
  'site.commands.continue':
    'Reprend un chantier là où un collègue ou vous-même l’avez laissé.',
  'site.commands.commit':
    'Découpe le travail en commits atomiques, chacun avec un message clair.',
  'site.commands.pr': 'Pousse, ouvre la pull request, met à jour le ticket.',
  'site.commands.autoReview':
    'Relit votre propre pull request dès qu’elle est ouverte : vérifie le code au regard du ticket et de la description, puis poste ses remarques pour /magic:resolve.',
  'site.commands.review':
    'Relit la pull request d’un collègue de la même façon : relit le diff à l’aune des conventions de votre projet, et pose ses remarques sur les lignes concernées.',
  'site.commands.resolve':
    'Applique les retours de review — et discute avec le reviewer quand une suggestion mérite un compromis plutôt qu’une obéissance.',
  'site.commands.done':
    'Clôture le ticket une fois la PR mergée, puis supprime le worktree et tous les fichiers locaux qu’il contient, et efface la branche.',

  // ── La grille de fonctionnalités ───────────────────────────────────────────
  'site.features.title': 'Toutes les fonctionnalités',
  'site.features.subtitle':
    'Neuf choses que fait le produit — et où chacune est documentée.',
  'site.features.learnMore': 'En savoir plus',
  'site.features.commandsTitle': 'Neuf commandes',
  'site.features.commandsDesc': 'Une par étape, de la première idée au merge.',
  'site.features.workflowsTitle': 'Enchaînements',
  'site.features.workflowsDesc': 'Les chaînes de commandes qui portent une tâche entière.',
  'site.features.desktopTitle': 'Fonctionnalités',
  'site.features.desktopDesc': 'Jusqu’à douze agents à la fois, chacun dans son worktree.',
  'site.features.multiRepoTitle':
    'Un dépôt, une configuration',
  'site.features.multiRepoDesc':
    'Chaque dépôt GitHub garde ses propres réglages. L’admin de l’organisation les fixe une fois, et chaque membre qui arrive en hérite.',
  'site.features.configurationTitle': 'Vos conventions',
  'site.features.configurationDesc':
    'Votre workflow, votre format de commit, vos pull requests, vos langues. Réglés une fois par dépôt, partagés par toute l’équipe, suivis à la lettre par chaque skill.',
  'site.features.integrationsTitle': 'GitHub et Jira',
  'site.features.integrationsDesc':
    'Tickets, issues et pull requests, lus et écrits sur place.',
  'site.features.hooksTitle': 'Notifications',
  'site.features.hooksDesc': 'Votre Mac vous prévient dès qu’un chantier vous attend. Désactivable dans les réglages, si vous préférez qu’il se taise.',
  'site.features.securityTitle': 'Sécurité',
  'site.features.securityDesc':
    'Ce qui tourne où, ce qui quitte votre machine, et ce qui n’en sort jamais.',
  'site.features.troubleshootingTitle': 'Dépannage',
  'site.features.troubleshootingDesc':
    'Les correctifs des ratés, écrits plutôt que mémorisés.',

  // ── La page /features ──────────────────────────────────────────────────────
  // Le chrome de la page, puis deux titres de famille et les lignes des quatre familles
  // écrites à la main. La LISTE — quelles familles, dans quel ordre, avec quelles
  // features et quelle icône — vit dans `lib/features.ts` ; ici il n'y a que la prose.
  // Le reste de la page réutilise ce qui était déjà traduit : `site.commands.<id>`, les
  // paires que la refonte de la home a mises de côté, et `site.whereItStands.*`.
  'site.features.pageLead': 'Chaque commande, chaque panneau, chaque réglage.',
  'site.features.onThisPage': 'Sur cette page',
  // "Skills" in both catalogues, on purpose: it is the product's own word for them,
  // the app's own menu says it and so does the documentation. Listed in
  // `i18n.test.ts`'s `SAME_IN_BOTH.site` because of that.
  'site.features.groupSkillsTitle': 'Skills',
  // Voir la note du catalogue anglais.
  // Voir la note du catalogue anglais.
  'site.features.sidebarSelfUpdating':
    'La sidebar se met à jour toute seule : les skills et Claude Code y écrivent le statut, la branche, les commits et la pull request au fil du travail. Et tout reste modifiable à la main, d’un clic depuis l’application.',
  'site.features.skillsIndependent':
    'La grille se lit comme un pipeline parce qu’un ticket entier en est un — mais chaque skill est autonome. Enchaînez-les, ou n’en appelez qu’un : /magic:commit sur du travail écrit à la main, /magic:review sur la pull request de quelqu’un d’autre.',
  'site.features.groupPlan': 'Un skill pour s’organiser : une épic, et les stories dessous.',
  'site.features.groupBuild': 'Deux skills pour lancer le travail.',
  'site.features.groupPropose': 'Deux skills pour le mettre en revue.',
  'site.features.groupReview': 'Trois skills pour le relire, et traiter les retours.',
  'site.features.groupFinish': 'Un skill pour finir, et libérer l’agent qui a travaillé.',
  // ── The /features start card ───────────────────────────────────────────────
  // The four lines the terminal in the `/magic:start` card reports, in the order
  // the skill actually does them. Checked against `skills/magic-start/SKILL.md`
  // rather than invented: read the ticket and resolve the repo (steps 2-3), create
  // the worktree on a new branch (4.1), install dependencies (4.3), write the plan
  // and have it reviewed (5.2).
  // ── La carte plan de /features ─────────────────────────────────────────────
  // Voir la note du catalogue anglais : seules ces deux chaînes sont de la langue,
  // les titres autour restent en anglais dans les deux catalogues.
  // Voir la note du catalogue anglais.
  // Voir la note du catalogue anglais.
  // Reprises mot pour mot de `desktop/src/i18n/fr.ts`. Voir la note du catalogue anglais.
  'site.prCard.comments': 'Commentaires',
  'site.prCard.commentsCount': '3 commentaires',
  'site.prCard.checks': 'Checks CI',
  'site.prCard.checksPending': '1/3 réussis',
  'site.prCard.checksDone': '3/3 réussis',
  'site.prCard.noConflicts': 'Aucun conflit',
  'site.prCard.stateOpen': 'Ouverte',
  'site.continueCard.button': 'Reprendre avec magic-slash',
  'site.continueCard.ticketDescription':
    'Liste toutes les fonctionnalités, groupées, avec une sidebar dont les entrées ancrent vers leur section.',
  // Voir la note du catalogue anglais.
  'site.doneCard.merged': 'Pull request mergée',
  'site.doneCard.branch': 'Branche supprimée, en local et sur le remote',
  'site.doneCard.worktree': 'Worktree local supprimé',
  'site.doneCard.ticket': 'Ticket commenté et clôturé',
  'site.doneCard.agent': 'Agent marqué terminé dans magic-slash',
  'site.planCard.specTitle': 'Mode hors ligne pour l’éditeur',
  'site.planCard.specIdea':
    'Permettre de continuer à travailler malgré une coupure de connexion, puis de réconcilier au retour. Ne jamais perdre une frappe, ne jamais avoir à rafraîchir.',
  // Voir la note du catalogue anglais.
  // Voir la note du catalogue anglais.
  'site.resolveCard.reviewer': 'relecteur',
  'site.resolveCard.resolved': 'Résolue',
  'site.resolveCard.open': 'Ouverte',
  'site.resolveCard.comment': 'Donne une hauteur fixe à ces cards.',
  'site.resolveCard.reply':
    'Gardé le minimum : une hauteur fixe couperait la copie française, plus longue. À vous de trancher.',
  'site.reviewCard.author': 'vous',
  'site.reviewCard.comment1':
    'Toute page showcase absente de cet ensemble est redirigée en 307 vers l’hôte de l’app : la nouvelle route doit donc être ajoutée ici, pas seulement créée.',
  'site.reviewCard.comment2':
    'Ceci mesure à chaque événement de scroll, plusieurs fois par frame. À regrouper avec requestAnimationFrame, et le listener doit être passif.',
  // Voir la note du catalogue anglais.
  'site.spotlightCard.placeholder': 'PROJ-123 /start',
  'site.notificationCard.title': 'Un agent vous attend',
  'site.notificationCard.body': 'PAY-311 a besoin de votre réponse pour continuer',
  'site.notificationCard.when': 'maintenant',
  // Voir la note du catalogue anglais.
  'site.agentsCard.tasks': 'Tâches',
  'site.agentsCard.plans': 'Plans',
  'site.agentsCard.skills': 'Skills',
  'site.agentsCard.agents': 'Agents',
  'site.agentsCard.attention': 'Demande une action',
  'site.agentsCard.sort': 'Trier les agents',
  // Ce que contient le menu de tri : le chevron annonce qu'il s'ouvre, donc un panneau
  // vide serait la seule promesse que cette colonne ne tient pas.
  'site.agentsCard.sortBy': 'Trier par',
  'site.agentsCard.sortRecent': 'Plus récent',
  'site.agentsCard.sortStatus': 'Par statut',
  'site.agentsCard.sortRepository': 'Par dépôt',
  'site.agentsCard.newAgent': 'Nouvel agent',
  'site.agentsCard.repositories': 'Dépôts',
  'site.agentsCard.working': 'Au travail',
  'site.agentsCard.workingDesc':
    'L’agent tourne — il lit, il écrit, ou il attend une commande. Rien ne vous est demandé.',
  'site.agentsCard.waiting': 'Il vous demande quelque chose',
  'site.agentsCard.waitingDesc':
    'Il bute sur une décision qui n’appartient qu’à vous : une validation, un choix entre deux routes, une permission. Il s’arrête plutôt que de deviner.',
  'site.agentsCard.completed': 'Terminé',
  'site.agentsCard.completedDesc':
    'La skill qu’il exécutait est allée au bout. Le worktree, la branche et l’historique sont toujours là, à relire.',
  'site.agentsCard.error': 'Arrêté sur une erreur',
  'site.agentsCard.errorDesc':
    'Une commande a échoué, ou la session s’est mal terminée. Le transcript est conservé : vous pouvez voir ce qui s’est passé avant l’arrêt.',
  // Voir la note du catalogue anglais.
  'site.tasksCard.title': 'Tâches',
  // Voir la note du catalogue anglais.
  'site.tasksCard.allRepos': 'Tous les dépôts',
  'site.tasksCard.countGithub': '9 à faire',
  'site.tasksCard.agent': 'agent',
  'site.tasksCard.tabRepositories': 'Dépôts',
  'site.tasksCard.section': 'À faire',
  'site.tasksCard.reload': 'Recharger',
  'site.tasksCard.total': '7 à faire',
  'site.tasksCard.pickRepo': 'Choisir un dépôt',
  'site.tasksCard.search': 'Rechercher par ID de ticket ou titre…',
  'site.tasksCard.sortRecent': 'Plus récents',
  'site.tasksCard.sortPriority': 'Priorité',
  'site.tasksCard.columnBlocked': 'Bloqué',
  'site.tasksCard.columnBacklog': 'À faire',
  'site.tasksCard.columnProgress': 'En cours',
  'site.tasksCard.columnDone': 'Terminé',
  'site.tasksCard.columnEmpty': 'Rien ici',
  'site.tasksCard.copyLink': 'Copier le lien',
  'site.tasksCard.copyLinkDone': 'Lien copié',
  'site.tasksCard.startAgent': 'Démarrer un agent',
  'site.tasksCard.agentHint': 'Un agent travaille déjà sur ce ticket.',
  // Voir la note du catalogue anglais.
  'site.tasksCard.legendColumnsTitle': 'Un dépôt, quatre colonnes',
  'site.tasksCard.legendColumnsDesc':
    'Le sélecteur en haut choisit le board que vous regardez. Ce qui est bloqué vient en premier, parce que c’est la seule colonne qui réclame quelqu’un ; les trois autres se lisent de gauche à droite, au rythme du travail.',
  'site.tasksCard.legendStartTitle': 'Un agent à un clic',
  'site.tasksCard.legendStartDesc':
    'Play lance /magic:start sur ce ticket : worktree, branche, contexte, tout. Un ticket déjà pris porte un bot à la place, pour que personne n’ouvre un second agent sur le même travail.',
  'site.tasksCard.legendTrackersTitle': 'Les deux trackers, un seul board',
  'site.tasksCard.legendTrackersDesc':
    'Les issues GitHub ouvertes d’un dépôt et le sprint Jira actif du même dépôt tombent dans les quatre mêmes colonnes, et chaque carte porte le badge de sa provenance.',
  'site.tasksCard.legendFieldsTitle': 'Les mots de votre board',
  'site.tasksCard.legendFieldsDesc':
    'Une carte Jira porte son statut, sa priorité et l’epic auquel elle est rattachée, affichés tels que votre site les envoie, jamais traduits ni reclassés.',
  // Voir la note du catalogue anglais.
  'site.tasksCard.gh1': 'Les relances de webhook perdent la clé d’idempotence',
  'site.tasksCard.gh2': 'Limiter le débit de la recherche publique',
  'site.tasksCard.gh3': 'Le paiement renvoie une 500 quand le panier est vide',
  'site.tasksCard.gh4': 'Rejouer les virements échoués',
  'site.tasksCard.jira1': 'TVA arrondie deux fois sur la facture PDF',
  'site.tasksCard.jira2': 'Changer la carte d’un abonnement en cours',
  'site.tasksCard.jira3': 'Les avoirs manquent dans l’export mensuel',
  'site.tasksCard.jira4': 'Séparer les lignes de TVA par pays',
  'site.tasksCard.jira5': 'Relances dans la langue du client',
  // Voir la note du catalogue anglais.
  'site.planCard.tabTasks': 'Tâches',
  'site.planCard.tabRepositories': 'Dépôts',
  'site.planCard.live': 'En direct',
  'site.planCard.allRepos': 'Tous les dépôts',
  'site.planCard.allStatuses': 'Tous les statuts',
  'site.planCard.search': 'Rechercher dans le titre ou l’idée…',
  'site.planCard.count': '5 plans',
  'site.planCard.section': 'Sessions de planification',
  'site.planCard.statusPlanned': 'Tickets créés',
  'site.planCard.statusPlanning': 'En cours d’écriture',
  'site.planCard.statusInProgress': 'En cours d’implémentation',
  'site.planCard.statusDone': 'Terminé',
  'site.planCard.statusAbandoned': 'Abandonné',
  'site.planCard.plan1': 'Refondre le tunnel de paiement',
  'site.planCard.idea1': 'trois étapes au lieu de cinq, avec le formulaire carte sur la même page que le panier',
  'site.planCard.plan2': 'Une facture par période d’abonnement',
  'site.planCard.idea2': 'arrêter de fusionner deux mois sur un même document quand le plan change en cours de cycle',
  'site.planCard.plan3': 'Des relances de webhook idempotentes',
  'site.planCard.idea3': 'une relance qui arrive deux fois ne doit jamais débiter deux fois',
  'site.planCard.plan4': 'Les relances de paiement dans la langue du client',
  'site.planCard.idea4': 'la locale du compte, pas celle que le navigateur a envoyée',
  'site.planCard.plan5': 'Rembourser depuis la page commande',
  'site.planCard.idea5': 'un remboursement partiel en deux clics, sans ouvrir le tableau de bord du prestataire de paiement',
  'site.planCard.when1': 'il y a 2 j',
  'site.planCard.when2': 'il y a 4 j',
  'site.planCard.when3': 'il y a 1 sem',
  'site.planCard.when4': 'il y a 3 sem',
  'site.planCard.when5': 'il y a 3 h',
  'site.planCard.tickets1': '9 tickets',
  'site.planCard.tickets2': '6 tickets',
  'site.planCard.tickets3': '5 tickets',
  'site.planCard.tickets4': '12 tickets',
  'site.planCard.tickets5': 'aucun ticket',
  'site.planCard.comments1': '4 commentaires',
  'site.planCard.comments3': '1 commentaire',
  'site.planCard.comments5': '2 commentaires',
  'site.planCard.legendSharedTitle': 'Les vôtres et ceux de l’équipe, dans une seule liste',
  'site.planCard.legendSharedDesc':
    'Une seule chronologie plutôt qu’un onglet perso et un onglet partagé. Un plan se lit pour ce qu’il dit : l’auteur est une colonne sur la ligne, pas un endroit où il faut aller.',
  'site.planCard.legendStatusTitle': 'Où en est chaque plan',
  'site.planCard.legendStatusDesc':
    'En cours d’écriture tant que la spec est ouverte, Tickets créés une fois l’epic et ses stories en place : ces deux-là suivent le skill. Ensuite, vous le passez En cours d’implémentation, Terminé ou Abandonné depuis la page du plan.',
  'site.planCard.legendSpecTitle': 'La spec s’ouvre en entier',
  'site.planCard.legendSpecDesc':
    'Une ligne ouvre le plan lui-même, en pleine page : un long document markdown avec ses titres, ses tableaux et son code, et les tickets qui en sont sortis.',
  'site.planCard.legendFilterTitle': 'Filtré par statut, par mots ou par dépôt',
  'site.planCard.legendFilterDesc':
    'Un statut, un mot du titre ou de l’idée, un dépôt : chacun restreint la liste, et un clic l’annule. Le dépôt sur lequel vous l’avez laissée est mémorisé sur votre compte, pas sur cette machine.',
  // Voir la note du catalogue anglais.
  'site.reposCard.add': 'Ajouter un dépôt',
  'site.reposCard.personal': 'Personnels',
  'site.reposCard.connected': 'Connecté',
  'site.reposCard.noLocalFolder': 'Aucun dossier local — cliquez pour le définir',
  'site.reposCard.agents.one': '1 agent',
  'site.reposCard.agents.other': '2 agents',
  // Voir la note du catalogue anglais.
  'site.reposCard.legendOneConfigTitle': 'Un dépôt, une configuration',
  'site.reposCard.legendOneConfigDesc':
    'Chaque dépôt GitHub a ses propres réglages dans Magic Slash — format de commit, langues, modèle de pull request, tracker, conventions de code — et rien ne se partage par accident entre deux projets.',
  'site.reposCard.legendAdminTitle': 'L’admin de l’organisation la règle',
  'site.reposCard.legendAdminDesc':
    'La configuration d’un dépôt partagé est réglée par un administrateur de l’organisation, une fois. Les membres la lisent ; seul un admin la change — et peut le faire à tout moment.',
  'site.reposCard.legendInheritTitle': 'Qui rejoint l’équipe en hérite',
  'site.reposCard.legendInheritDesc':
    'Un nouveau membre voit les dépôts de l’équipe dès sa connexion, conventions comprises — avant d’en avoir cloné un seul. Il ne lui reste qu’à indiquer un dossier local pour chacun.',
  'site.reposCard.legendSkillsTitle': 'Les skills la respectent',
  'site.reposCard.legendSkillsDesc':
    'Chaque skill /magic: lit la configuration du dépôt avant d’agir : le commit qu’il écrit, la pull request qu’il ouvre et le ticket qu’il fait avancer suivent les règles de ce dépôt.',
  // Voir la note du catalogue anglais.
  'site.repoPage.subtitle': 'Configurer les réglages du dépôt',
  'site.repoPage.tabGeneral': 'Général',
  'site.repoPage.tabLanguages': 'Langues',
  'site.repoPage.tabPlan': 'Planification',
  'site.commitCfg.intro': 'Transforme vos modifications en commits. Sur ce repository :',
  'site.commitCfg.stepAtomic':
    'Découpe ce qui a changé en commits atomiques — un changement logique par commit, sans demander.',
  'site.commitCfg.stepFormat':
    'Chaque message est en Conventional : le type, puis le sujet (feat: add login).',
  'site.commitCfg.stepStyle': 'Une seule ligne par commit, sans corps.',
  'site.commitCfg.stepProtected':
    'Ne commite jamais sur main, master ou develop : il déplace d’abord le travail sur une nouvelle branche.',
  'site.commitCfg.tailCoAuthor': 'Claude ajouté en co-auteur',
  'site.commitCfg.tailTicketId': 'id du ticket ajouté au message',
  'site.commitCfg.styleHelp': 'Une seule ligne, ou plusieurs lignes avec un corps',
  'site.commitCfg.styleSingle': 'Une seule ligne',
  'site.commitCfg.formatHelp': 'Format / convention des messages de commit',
  'site.commitCfg.formatConventional': 'Conventional (type : description)',
  'site.commitCfg.coAuthor': 'Co-auteur',
  'site.commitCfg.coAuthorHelp': 'Ajouter Claude comme co-auteur des commits',
  'site.commitCfg.ticketId': 'Inclure l’ID du ticket',
  'site.commitCfg.ticketIdHelp':
    'Ajouter au message de commit l’ID du ticket lu dans le nom de la branche',
  'site.commitCfg.example': 'Exemple',
  'site.commitCfg.protectedBranch': 'Commits sur les branches principales',
  'site.commitCfg.protectedBranchHelp':
    'Bloqués sur main, master, develop et la branche de dev de ce dépôt — /magic:commit déplace le travail sur une nouvelle branche',
  'site.commitCfg.tableFormat': 'Format',
  'site.commitCfg.tableShape': 'Forme',
  'site.commitCfg.tableExample': 'Exemple',
  'site.commitCfg.formatNoneName': 'Aucun',
  'site.commitCfg.formatNoneShape': 'forme libre',
  'site.prCfg.intro': 'Transforme vos commits en pull request. Sur ce repository :',
  'site.prCfg.stepOpen':
    'Lance les vérifications du projet, pousse la branche, puis ouvre la pull request avec son titre et sa description.',
  'site.prCfg.stepAutoLink': 'La description renvoie vers le ticket GitHub.',
  'site.prCfg.stepAccounts':
    'Indique au relecteur où trouver les comptes de test, sans identifiants.',
  'site.prCfg.stepTicketComment':
    'Met à jour le ticket GitHub lié et y poste le lien de la pull request.',
  'site.prCfg.stepWatch':
    'Reste ensuite sur la pull request : attend les checks, corrige ce qui échoue, traite les retours de review, et ajoute l’URL de preview aux scénarios de test quand le projet en publie une.',
  'site.prCfg.tailAccountsSource': 'comptes lus depuis docs/test-accounts.md',
  'site.prCfg.autoLink': 'Lier automatiquement les tickets',
  'site.prCfg.autoLinkHelp': 'Ajouter les liens des tickets Jira/GitHub dans la description de la PR',
  'site.prCfg.testAccounts': 'Comptes de test',
  'site.prCfg.testAccountsHelp':
    'Si la description de la PR mentionne les comptes de test utilisables par les relecteurs. La référence est sans risque sur n’importe quel dépôt ; le mode intégré colle les identifiants dans le corps de la PR',
  'site.prCfg.testAccountsReference': 'Référence (indiquer où ils se trouvent)',
  'site.prCfg.testAccountsSource': 'Source des comptes de test',
  'site.prCfg.testAccountsSourceHelp':
    'Chemin de fichier ou nom de skill projet contenant les comptes (détection automatique si vide)',
  'site.prCfg.bodyVerbosity': 'Longueur de la description de PR',
  'site.prCfg.bodyVerbosityHelp':
    'Ce que /magic:pr écrit dans le corps de la pull request. « Concise » tient sur un écran de puces, lu en une minute',
  'site.prCfg.bodyVerbosityConcise': 'Concise',
  'site.prCfg.templateCheckboxes': 'Cases du modèle de PR',
  'site.prCfg.templateCheckboxesHelp':
    'Si /magic:pr a le droit de cocher les cases du modèle de PR de votre dépôt. Les laisser vides, c’est en laisser la responsabilité au relecteur',
  'site.prCfg.templateCheckboxesNever': 'Ne jamais cocher',
  'site.prCfg.template': 'Modèle de PR',
  'site.prCfg.templateHelp': 'Modèle utilisé à la création des pull requests',
  'site.prCfg.groupAfter': 'Une fois ouverte',
  'site.prCfg.commentOnPR': 'Commenter le ticket',
  'site.prCfg.commentOnPRHelp':
    'Publie sur le ticket un commentaire contenant le lien de la pull request, à sa création',
  'site.prCfg.watchCI': 'Surveiller la CI et la review',
  'site.prCfg.watchCIHelp':
    'Après création de la PR, attendre les checks, corriger les échecs automatiquement, traiter les retours de review et ajouter l’URL de preview de la PR aux scénarios de test quand le projet en publie une',
  // Voir la note du catalogue anglais.
  'site.prCfg.legendAutoLinkTitle': 'Lier l’issue ou le ticket Jira',
  'site.prCfg.legendAutoLinkDesc':
    'La description porte le lien vers l’issue GitHub ou le ticket Jira d’où la branche est partie : le relecteur tombe sur le pourquoi avant le diff.',
  'site.prCfg.legendTestAccountsTitle': 'Comptes de test',
  'site.prCfg.legendTestAccountsDesc':
    'Dites aux relecteurs avec quel compte se connecter — en pointant vers le fichier qui les contient, ou en collant les identifiants dans la PR. Jamais collés sur un dépôt public.',
  'site.prCfg.legendTemplateTitle': 'Modèle de PR',
  'site.prCfg.legendTemplateDesc':
    'Le modèle de pull request du dépôt est trouvé et rempli ; s’il n’y en a pas, l’app vous en génère un.',
  'site.prCfg.legendWatchTitle': 'Surveiller la CI et la review',
  'site.prCfg.legendWatchDesc':
    'Une fois ouverte, l’agent reste sur la PR : il attend les checks, corrige ce qui échoue, traite les retours de review et ajoute l’URL de preview aux scénarios de test.',
  'site.prCfg.legendCommentTitle': 'Commenter le ticket',
  'site.prCfg.legendCommentDesc':
    'À la création de la PR, un commentaire avec son lien est posté sur l’issue ou le ticket Jira — et le ticket avance sur son board.',
  // Voir la note du catalogue anglais.
  'site.launchModes.plan': 'Plan',
  'site.launchModes.planHelp': 'Lecture seule : Claude explore et analyse, mais ne modifie jamais rien',
  'site.launchModes.default': 'Standard',
  'site.launchModes.defaultHelp': 'Claude demande votre accord pour chaque action sensible',
  'site.launchModes.acceptEdits': 'Modifications acceptées',
  'site.launchModes.acceptEditsHelp':
    'Accepte automatiquement les modifications de fichiers, demande encore pour les commandes bash',
  'site.launchModes.auto': 'Auto',
  'site.launchModes.autoHelp':
    'Approuve automatiquement la plupart des actions selon les listes d’autorisations configurées',
  'site.launchModes.bypass': 'Bypass',
  'site.launchModes.bypassHelp':
    'Aucune vérification de permission, réservé aux environnements isolés',
  'site.startCard.ticket': 'Ticket lu, dépôt identifié',
  'site.startCard.worktree': 'Worktree créé sur une nouvelle branche',
  'site.startCard.deps': 'Dépendances installées',
  'site.startCard.plan': 'Rédaction du plan d’implémentation, puis relecture',
  'site.startCard.implementing': 'Implémentation en cours',
  'site.features.groupIntegrationsTitle': 'Connexion avec vos outils',
  'site.features.groupInsightsTitle': 'Information sidebar',

  // La famille desktop. « Split View » et « Spotlight » sont des noms que l'app porte
  // telle quelle : seules leurs descriptions sont ici.
  'site.features.worktreesTitle': 'Un worktree par chantier',
  'site.features.worktreesDesc':
    'Chaque agent travaille dans sa propre copie du projet : une fonctionnalité et un correctif ne touchent jamais les mêmes fichiers.',
  'site.features.splitViewDesc':
    'Deux agents côte à côte sur un grand écran : celui à qui vous répondez, et celui que vous surveillez.',
  'site.features.spotlightDesc':
    'Un raccourci global ouvre le Quick Launch depuis n’importe quelle app : donnez le ticket, l’agent démarre.',
  'site.features.menuBarTitle': 'Toujours présent',
  'site.features.menuBarDesc':
    'Elle démarre à l’ouverture de session et continue depuis la barre de menus, où l’icône indique combien d’agents vous attendent. Les agents travaillent en arrière-plan pendant que vous vous tournez les pouces.',
  // The review drawer under `Review the changes` — `ReviewDrawerMockup`.
  'site.reviewDrawer.filesChanged': '3 fichiers modifiés',
  'site.reviewDrawer.line': 'Ligne 11',
  'site.reviewDrawer.placeholder': 'Que doit savoir l’agent à propos de ces lignes ?',
  'site.reviewDrawer.comment': 'Arrondis la TVA au centime avant de l’ajouter au total.',
  'site.reviewDrawer.cancel': 'Annuler',
  'site.reviewDrawer.save': 'Enregistrer',
  'site.reviewDrawer.delete': 'Supprimer',
  'site.reviewDrawer.edit': 'Modifier',
  'site.reviewDrawer.noComments': 'Aucun commentaire',
  'site.reviewDrawer.oneComment': '1 commentaire',
  'site.reviewDrawer.sendToAgent': 'Envoyer à l’agent',
  'site.features.filePreviewTitle': 'Relire les modifications',
  'site.features.filePreviewDesc':
    'Une spec en cours d’écriture ou un fichier modifié dans le code : ouvrez-le, parcourez le diff, et commentez la ligne qui vous gêne. Tout se relit et se commente depuis l’interface, et l’agent reçoit vos remarques.',

  // La famille intégrations. Voir la note du catalogue anglais.
  'site.features.jiraTitle': 'Piloter Jira depuis l’app',
  'site.features.jiraDesc':
    'Lire le ticket, le faire avancer sur le board, le commenter — sans ouvrir un onglet.',
  'site.features.githubTitle': 'Tout passe par GitHub',
  'site.features.githubDesc':
    'Issues, pull requests, fils de review et checks CI, lus et écrits là où ils vivent déjà.',
  'site.features.vscodeTitle': 'Ouvrir dans VS Code',
  'site.features.vscodeDesc':
    'Ouvrez un worktree, ou juste le fichier dont parle un agent, dans l’éditeur que vous utilisez déjà.',
  'site.features.claudeCodeTitle': 'Tourne sur votre Claude Code',
  'site.features.claudeCodeDesc':
    'Tout tourne sur votre abonnement, sur votre machine. Rien n’est réhébergé au milieu.',
  'site.features.machineSetupTitle': 'Configuré au démarrage',
  'site.features.machineSetupDesc':
    'Les neuf skills, les serveurs MCP, les hooks et les permissions sont vérifiés, et installés s’ils manquent, à chaque lancement de l’app.',
  // Voir la note du catalogue anglais.
  'site.features.plansDesc':
    'Toutes les sessions /magic:plan de votre équipe dans une seule fenêtre : l’idée de départ, le dépôt concerné, qui l’a écrite et les tickets qu’elle a produits. Ouvrez-en une et la spec est là, titres, tableaux et code compris.',
  'site.features.tasksDesc':
    'Toutes les issues ouvertes et tous les tickets de backlog, GitHub comme Jira, groupés par dépôt dans votre propre fenêtre — et un clic sur l’un d’eux lance un agent dessus avec /magic:start.',

  // La famille configuration.
  'site.features.commitFormatTitle': 'Le format de commit que vous utilisez',
  'site.features.commitFormatDesc':
    'Conventional, Angular, Gitmoji ou forme libre, sur une ligne ou avec un corps, l’ID du ticket dans le message ou non. /magic:commit écrit chaque message de cette façon.',
  'site.features.pullRequestsTitle': 'La pull request, à votre façon',
  'site.features.pullRequestsDesc':
    'Votre modèle de PR rempli, le ticket lié, les comptes de test indiqués, et la CI surveillée jusqu’au vert. /magic:pr s’y tient à chaque pull request.',
  'site.features.languagesTitle': 'Une langue par surface',
  'site.features.languagesDesc':
    'Une pour les commits, une pour les pull requests, une pour les tickets, une pour parler avec Claude. Chacune se choisit à part, par dépôt.',
  'site.features.permissionModesTitle': 'Jusqu’où un agent peut aller',
  'site.features.permissionModesDesc':
    'Plan, standard, accept edits, auto ou bypass : ce qu’un agent fait avant de vous demander.',
  // The "Your conventions" cards (`lib/features.ts`) and their drawings (`ConventionsArt`).
  'site.features.repoWorkflowTitle': 'Un workflow par dépôt',
  'site.features.repoWorkflowDesc': 'Dessinez l’ordre que suivent vos skills. Glissez les vôtres entre deux étapes, éteignez celles qui ne vous servent pas, et choisissez ce qui s’enchaîne tout seul et ce qui est seulement proposé. Chaque skill /magic: lit le flux et prend le chemin que vous avez tracé.',
  'site.features.commitGuardsTitle': 'Main reste protégée',
  'site.features.commitGuardsDesc': '/magic:commit demande avant de committer sur main, master ou develop, ou déplace le travail sur une nouvelle branche de lui-même. Et si vous le voulez, il pousse la branche dès le commit fait.',
  'site.convArt.workflowCanvas': 'Le workflow par défaut',
  'site.convArt.workflowAuto': 'Enchaînement automatique',
  'site.convArt.workflowSuggest': 'Suggéré',
  'site.convArt.workflowAnyExit': 'À la fin',
  'site.convArt.commits': 'Commits de la branche',
  'site.convArt.checksPassed': 'Checks au vert',
  'site.convArt.openPr': 'Ouvrir sur GitHub',
  'site.convArt.branches': 'Branches et push',
  'site.convArt.protectedLabel': 'Commits sur les branches principales',
  'site.convArt.protectedHint': 'Bloqués : /magic:commit déplace le travail sur une nouvelle branche',
  'site.convArt.pushLabel': 'Pousser après le commit',
  'site.convArt.pushHintOn': 'La branche est poussée dès le commit fait',
  'site.convArt.pushHintOff': 'Le commit reste local jusqu’à ce que vous le poussiez',
  'site.features.profileTitle': 'Comment il vous parle',
  'site.features.profileDesc':
    'Un court onboarding apprend à Claude Code qui vous êtes : votre prénom, votre rôle, votre niveau technique, le ton que vous voulez. Chaque skill le lit avant de vous répondre.',

  // La famille insights.
  // Le dessin de la sidebar d’info — `InfoSidebarMockup`, avec les libellés de l’app.
  'site.features.ticketInfoTitle': 'Le ticket, et où il en est',
  'site.features.ticketInfoDesc': 'Identifiant, titre, description et statut : ce que l’agent dit de son travail, tenu à jour à chaque étape. L’identifiant est cliquable et ouvre l’issue GitHub ou le ticket Jira dans votre navigateur. Plus besoin de retenir quel Claude Code travaille sur quelle tâche : tout est là, et c’est autant de charge mentale en moins.',
  'site.features.repositoryTitle': 'La branche, les fichiers, les commits',
  'site.features.repositoryDesc': 'La branche, les fichiers touchés par l’agent avec leurs lignes ajoutées et retirées, et les commits déjà posés, lus dans Git en direct. Deux boutons ouvrent le projet dans VS Code et le dépôt sur GitHub.',
  'site.features.devServerTitle': 'Lancez un serveur local de test',
  'site.features.devServerDesc': 'Les scripts de votre package.json sont à un clic. Un serveur qui démarre affiche son adresse sous la carte, et l’adresse s’ouvre dans votre navigateur.',
  'site.features.pullRequestTitle': 'La pull request, suivie en direct',
  'site.features.pullRequestDesc': 'Les checks CI, les commentaires et le verdict de la review arrivent dans la carte au fil de l’eau, sans ouvrir GitHub.',
  'site.infoSidebar.uncommitted': 'Modifications non committées',
  'site.infoSidebar.fileOne': '{count} fichier',
  'site.infoSidebar.files': '{count} fichiers',
  'site.infoSidebar.commits': 'Commits',
  'site.infoSidebar.open': 'Ouvrir',
  'site.infoSidebar.scripts': 'Scripts',
  'site.infoSidebar.scriptsDev': 'Dev',
  'site.infoSidebar.scriptsBuild': 'Build',
  'site.infoSidebar.scriptsTest': 'Test',
  'site.infoSidebar.stop': 'Arrêter',
  'site.agentPanel.stateOpen': 'Ouverte',
  'site.agentPanel.reviewCommented': 'Commentée',
  'site.agentPanel.reviewApproved': 'Approuvée',
  'site.agentPanel.commentOne': '{count} commentaire',
  'site.agentPanel.commentsCount': '{count} commentaires',
  // The left sidebar's usage card — `UsageCardMockup`, the app's own labels.
  'site.usageCard.session': 'Session (5 h)',
  'site.usageCard.weekly': 'Semaine (7 j)',
  'site.usageCard.resetSession': '2 h 14',
  'site.usageCard.resetWeekly': '3 j',
  'site.usageCard.sessionShort': 'session',
  'site.usageCard.weeklyShort': 'semaine',
  'site.usageCard.expand': 'Afficher la consommation',
  'site.usageCard.collapse': 'Masquer la consommation',
  'site.usageCard.empty': 'Pas encore de consommation',
  'site.usageCard.emptyHint': 'Lancez un agent et ses limites apparaissent ici.',
  // The PR comments drawer — `PRCommentsMockup`.
  'site.features.prCommentsTitle': 'Les commentaires de la PR, lus sur place',
  'site.features.prCommentsDesc': 'Un clic sur la ligne Commentaires ouvre chaque fil dans un panneau : les lignes visées, l’auteur, le verdict, les réponses. Et n’importe quel fil peut être renvoyé directement à l’agent.',
  'site.prComments.threads': '3 fils',
  'site.prComments.oneReply': '1 réponse',
  'site.prComments.resolved': 'Résolu',
  'site.prComments.previous': 'Précédent',
  'site.prComments.next': 'Suivant',
  'site.prComments.counter': '1 / 2 commentaires de code',
  'site.prComments.age1': '1 h',
  'site.prComments.age2': '32 min',
  'site.prComments.age3': '3 min',
  'site.prComments.root1': 'La TVA est arrondie après avoir été ajoutée au total : sur une facture à deux lignes, ça fait un centime d’écart avec le PDF.',
  'site.prComments.reply1': 'Bien vu. Corrigé dans a3f1c92 : l’arrondi se fait une fois, sur le total.',
  'site.prComments.summary': 'Approuvé — merci pour le test qui couvre le cas à deux lignes.',
  // The status table under the ticket card — `StatusPill.tsx`'s options, one sentence each.
  'site.status.planning': 'planification',
  'site.status.planningDesc': '/magic:plan écrit la spec avec vous.',
  'site.status.planned': 'planifié',
  'site.status.plannedDesc': 'La spec est écrite ; rien n’est encore codé.',
  'site.status.inProgress': 'en cours',
  'site.status.inProgressDesc': 'L’agent travaille sur le code.',
  'site.status.committed': 'committé',
  'site.status.committedDesc': 'Le travail est dans des commits sur la branche, pas encore poussés.',
  'site.status.readyForPR': 'prêt pour la PR',
  'site.status.readyForPRDesc': 'Tout est committé ; la pull request peut être ouverte.',
  'site.status.prCreated': 'PR créée',
  'site.status.prCreatedDesc': 'La pull request est ouverte sur GitHub.',
  'site.status.ciGreen': 'CI verte',
  'site.status.ciGreenDesc': 'Tous les checks de la pull request sont passés.',
  'site.status.inReview': 'en revue',
  'site.status.inReviewDesc': 'Un relecteur a la pull request entre les mains.',
  'site.status.changesRequested': 'modifications demandées',
  'site.status.changesRequestedDesc': 'La revue a demandé des changements ; /magic:resolve les prend en charge.',
  'site.status.reviewAddressed': 'revue traitée',
  'site.status.reviewAddressedDesc': 'Les changements demandés sont poussés ; la revue peut reprendre.',
  'site.status.prMerged': 'PR mergée',
  'site.status.prMergedDesc': 'La pull request est mergée ; /magic:done ferme le ticket.',
  'site.status.done': 'terminé',
  'site.status.doneDesc': 'Le ticket est clos ; /magic:done l’a passé à Done et a nettoyé la branche.',
  // ── La fenêtre Skills — `SkillsModalMockup` ─────────────────────────────
  //
  // Voir la note côté anglais : le titre de la ligne est « Skills », le mot de la barre
  // de titre de la fenêtre, et c'est un `LiteralTitle` dans `lib/features.ts` — pas une
  // entrée de catalogue.
  'site.features.skillsPageDesc':
    'Toutes les skills que Claude Code peut atteindre, dans une seule fenêtre : celles que Magic Slash embarque, celles que vous avez écrites, et celles que portent vos dépôts. À côté, ce que leurs descriptions coûtent à chaque message, et une alerte dès qu’un doublon ou une description trop longue commence à grignoter ce budget.',
  // CE QUE DIT L'APPLICATION, clé pour clé — les phrases des catalogues du desktop plutôt
  // que de nouvelles : qui ouvre l'application après cette page doit y retrouver les mêmes
  // mots. Elles vivent dans `desktop/src/i18n/*.ts`.
  'site.skillsCard.allSkills': 'Tous les skills',
  'site.skillsCard.builtIn': 'Intégrés',
  'site.skillsCard.builtInHelp': 'Les skills cœur de Magic Slash, qui pilotent le cycle de développement',
  'site.skillsCard.custom': 'Personnalisés',
  'site.skillsCard.customHelp': 'Vos skills, disponibles dans tous les projets',
  'site.skillsCard.repos': 'Skills des dépôts',
  'site.skillsCard.reposHelp':
    'Skills définis dans vos dépôts enregistrés (.claude/skills/ et .claude/commands/)',
  'site.skillsCard.deployPreview': 'Déploie la branche sur un environnement de préversion et publie l’URL.',
  'site.skillsCard.releaseNotes': 'Transforme les pull requests mergées depuis le dernier tag en notes de version.',
  'site.skillsCard.dbMigrate': 'Écrit la migration, la joue sur une base jetable et la relit.',
  'site.skillsCard.import': 'Importer',
  'site.skillsCard.new': 'Nouveau skill',
  'site.skillsCard.sourceBuiltIn': 'intégré',
  'site.skillsCard.warnings': 'Avertissements',
  'site.skillsCard.longDesc':
    '2 skills dont les descriptions dépassent 110 mots. Envisagez de les optimiser pour de meilleures performances.',
  'site.skillsCard.words': '{count} mots',
  'site.skillsCard.openInVSCode': 'Ouvrir dans VS Code',
  'site.skillsCard.fixWithAgent': 'Corriger avec un agent',
  'site.skillsCard.budgetSection': 'Budget des skills',
  'site.skillsCard.budgetHelp': 'Ce que coûtent les descriptions de vos skills, à chaque message.',
  'site.skillsCard.windowLabel': 'Fenêtre de contexte',
  'site.skillsCard.windowHint': 'Détectée sur l’agent en cours.',
  'site.skillsCard.chars': 'Caractères (budget réel)',
  'site.skillsCard.unitChars': 'car.',
  'site.skillsCard.tokens': 'Tokens (estimation)',
  'site.skillsCard.unitTokens': 'tokens',
  'site.skillsCard.how': 'Comment c’est calculé',
  'site.skillsCard.details': 'Détail par skill',
  // ── La légende sous le dessin ──────────────────────────────────────────
  'site.skillsCard.legendRailTitle': 'Toutes les skills de la machine',
  'site.skillsCard.legendRailDesc':
    'Le rail liste les trois origines d’un coup : les neuf que Magic Slash embarque, celles que vous vous êtes écrites, et celles que chaque dépôt enregistré porte dans .claude/. Un clic ouvre la skill à côté de la liste.',
  'site.skillsCard.legendBudgetTitle': 'Un budget qui suit le modèle',
  'site.skillsCard.legendBudgetDesc':
    'Claude Code dépense environ 1 % de la fenêtre de contexte à lister vos skills. Les jauges sont calées sur la fenêtre que rapporte l’agent en cours : la même bibliothèque est confortable sur un modèle à 1M et serrée sur un 200K.',
  'site.skillsCard.legendWarningsTitle': 'Elle vous dit ce qui cloche',
  'site.skillsCard.legendWarningsDesc':
    'Un nom défini deux fois, une description au-delà de 110 mots, tout ce qui est coupé avant que Claude ne le voie : chaque cas est nommé, avec le fichier à ouvrir et un agent qui le réécrit pour vous.',
  'site.skillsCard.legendEditTitle': 'Écrire, importer, partager',
  'site.skillsCard.legendEditDesc':
    'Une skill est un fichier markdown. Cette fenêtre en crée un, importe le dossier qu’on vous a envoyé, modifie les instructions sur place et réexporte le tout.',
  'site.infoSidebar.justNow': 'à l’instant',
  'site.infoSidebar.session': 'Session',
  // The context card's two buttons. The illustration is `aria-hidden` and neither
  // button does anything, but `title` shows on hover — and "Session" on a minus
  // sign is worse than no drawing at all.
  'site.infoSidebar.fold': 'Réduire',
  'site.infoSidebar.unfold': 'Déplier',
  'site.infoSidebar.context': 'Contexte',
  'site.infoSidebar.status': 'en revue',
  'site.infoSidebar.ticketTitle': 'TVA arrondie deux fois sur la facture PDF',
  'site.infoSidebar.ticketDescription':
    'Les totaux de ligne sont arrondis avant la TVA, puis la TVA est arrondie à nouveau. Arrondir une fois, sur le total.',
  'site.features.usageTitle': 'Vos limites Claude Code',
  'site.features.usageDesc':
    'Ce qu’il reste de votre session de cinq heures et de votre semaine glissante, sur chaque écran de l’app.',
  'site.features.agentContextTitle': 'Le contexte dépensé par l’agent en cours',
  'site.features.agentContextDesc':
    'La part de sa fenêtre que ce run a déjà remplie, en tokens et en pourcentage. L’agent affiché, pas le compte.',

  // ── ③ Sur le produit que vous avez déjà ────────────────────────────────────
  'site.yourProduct.title': 'Sur le produit que vous avez déjà.',
  'site.yourProduct.subtitle': 'Pas une page blanche, pas un bac à sable.',
  'site.yourProduct.p1':
    'Connectez un dépôt : il reprend votre structure, vos conventions et votre historique.',
  'site.yourProduct.p2':
    'GitHub pour les pull requests et les issues. Jira pour les tickets. VS Code pour ouvrir n’importe quel fichier. Rien à migrer.',
  'site.yourProduct.seeDocs': 'Voir la doc',

  // ── ④ Plusieurs chantiers à la fois ────────────────────────────────────────
  'site.parallel.title': 'Plusieurs chantiers à la fois.',
  'site.parallel.subtitle':
    'Jusqu’à 12 chantiers en parallèle, chacun dans sa copie isolée de votre projet. Rien ne se télescope.',
  'site.parallel.p1':
    'Lancez une fonctionnalité, corrigez un bug, nettoyez un vieux module — en même temps, sans qu’ils se gênent.',
  'site.parallel.p2':
    'Un écran montre chaque chantier et où il en est. Votre Mac vous prévient quand quelque chose vous attend.',
  'site.parallel.cta': 'En savoir plus sur l’app',

  // ── ⑤ Ça s'adapte à votre façon de travailler ──────────────────────────────
  'site.yourWay.title': 'Ça s’adapte à votre façon de travailler.',
  'site.yourWay.subtitle':
    'Chaque projet a ses habitudes. Magic Slash apprend les vôtres et s’y tient.',
  'site.yourWay.p1':
    'Réglez les conventions une fois par projet — la forme des commits, la langue, les modèles. Dix projets, dix jeux d’habitudes.',
  'site.yourWay.p2':
    'Le travail arrive fini : rien à moitié fait, rien à nettoyer derrière.',
  'site.yourWay.seeDocs': 'Voir la doc',

  // ── ⑥ Vous savez toujours où ça en est ─────────────────────────────────────
  'site.whereItStands.title': 'Vous savez toujours où ça en est.',
  'site.whereItStands.subtitle':
    'Chaque chantier a son panneau : sur quoi il travaille, et où il en est arrivé.',
  'site.whereItStands.p1':
    'Le ticket, la branche, les commits, la pull request — lus dans GitHub et Jira en direct, jamais saisis à la main.',
  'site.whereItStands.p2':
    'En attente de revue ? Modifications demandées ? Un check rouge ? Vous le voyez sans ouvrir un seul onglet.',
  'site.whereItStands.cta': 'Voir le workflow complet',

  // ── ⑦ Pourquoi on a construit ça (bande retirée, et /story avec) ───────────
  'site.why.title': 'Pourquoi on a construit ça.',
  'site.why.p1':
    'On utilisait Claude Code tous les jours, sur de vrais projets. Et chaque fois, la même routine : lire le ticket, le reformuler en prompt, préparer la branche à la main, écrire le commit, décrire la PR. Ça marchait. C’était juste lent et ennuyeux.',
  'site.why.p2':
    'Alors on a automatisé les parties ennuyeuses — et on a continué jusqu’à ce que l’ensemble se construise tout seul.',
  'site.why.cta': 'Lire notre histoire',

  // ── FAQ (`/faq`) ───────────────────────────────────────────────────────────
  //
  // Voir la note dans `en.ts` : clés par sujet et non par position, une réponse d'un
  // paragraphe, et `site.faq.viewAll` supprimée avec la bande ⑧ de la page d'accueil.
  // ── La bande FAQ de la page d'accueil ──────────────────────────────────────
  //
  // Voir la note dans `en.ts` : une fenêtre sur `/faq` et non la bande ⑧ d'origine, avec
  // ses trois clés propres plutôt que celles de la page.
  'site.homeFaq.title': 'Il vous reste un doute.',
  'site.homeFaq.subtitle':
    'Les cinq questions posées avant d’installer. Format des commits, identifiants, mises à jour, désinstallation : le reste est sur la FAQ.',
  'site.homeFaq.cta': 'Lire la FAQ',

  'site.faq.title': 'Questions fréquentes',
  'site.faq.lead':
    'Tout sur l’installation de Magic Slash, sa configuration, et son usage au quotidien.',
  'site.faq.stillStuck': 'Toujours bloqué ? Écrivez-nous.',
  'site.faq.openIssue': 'Ouvrir une issue sur GitHub',

  'site.faq.developer.q': 'Faut-il être développeur ?',
  'site.faq.developer.a':
    'Il faut un projet de code et un minimum d’aisance avec Git. Vous n’avez pas besoin d’écrire le code — c’est justement le principe — mais ce n’est pas un outil no-code : il travaille sur de vrais projets.',

  'site.faq.price.q': 'Magic Slash est-il gratuit ?',
  'site.faq.price.a':
    'Oui. Magic Slash est gratuit et son code est public. La seule chose qu’il suppose déjà en place, c’est <strong>Claude Code</strong>, puisque toutes les commandes s’exécutent dedans.',

  'site.faq.prerequisites.q': 'Que faut-il avant de l’installer ?',
  'site.faq.prerequisites.a':
    'Trois choses : <strong>Claude Code</strong>, installé et authentifié ; <strong>Node.js 20</strong> ou plus récent, sur lequel tournent les serveurs MCP Jira et GitHub ; et <strong>Git 2.20</strong> ou plus récent, pour les worktrees. Au premier lancement, l’app vérifie les trois, installe les neuf skills dans <code>~/.claude/skills/</code> et configure les serveurs MCP — il n’y a aucun script à lancer.',

  'site.faq.platforms.q': 'Quels systèmes d’exploitation sont supportés ?',
  'site.faq.platforms.a':
    'L’app de bureau est une application macOS native, universelle Intel et Apple Silicon. Les commandes, elles, sont des skills Claude Code : elles fonctionnent partout où Claude Code fonctionne — macOS, Linux, et Windows via WSL 2.',

  'site.faq.account.q': 'Faut-il un compte ?',
  'site.faq.account.a':
    'Oui, un compte Magic Slash, créé depuis l’app avec un e-mail et un mot de passe. Votre configuration, vos sessions et votre historique vivent dans le cloud de votre organisation plutôt que dans un fichier sur votre machine : c’est ce qui permet de retrouver la même installation sur un second ordinateur, ou chez un collègue.',

  'site.faq.trackers.q': 'Est-ce compatible avec GitHub Issues, ou seulement Jira ?',
  'site.faq.trackers.a':
    'Les deux, nativement, et le choix se fait dépôt par dépôt. Une clé Jira comme <code>PROJ-123</code> passe par le serveur MCP Atlassian ; un numéro comme <code>#456</code> est cherché comme issue GitHub dans les dépôts que vous avez configurés.',

  'site.faq.languages.q': 'Est-ce compatible avec tous les langages ?',
  'site.faq.languages.a':
    'Oui — Magic Slash est agnostique au langage, et fonctionne sur tout projet que Claude Code sait lire. Il détecte votre gestionnaire de paquets à partir du lockfile (npm, pnpm, yarn, bun, pip, poetry, cargo, go, bundler, composer), pour qu’un nouveau worktree démarre avec ses dépendances installées.',

  'site.faq.commitFormat.q': 'Puis-je changer le format des commits et des pull requests ?',
  'site.faq.commitFormat.a':
    'Oui, dépôt par dépôt. Choisissez <strong>Conventional Commits</strong>, <strong>Angular</strong> ou <strong>Gitmoji</strong> pour le message, définissez vos préfixes de branche, et choisissez indépendamment la langue de vos commits, de vos pull requests et de vos commentaires de ticket.',

  'site.faq.terminal.q': 'Suis-je obligé d’utiliser l’app de bureau ?',
  'site.faq.terminal.a':
    'Non. Les neuf commandes fonctionnent dans n’importe quel terminal, dans VS Code et dans les IDE JetBrains — partout où tourne Claude Code. L’app apporte ce qu’un terminal ne peut pas : plusieurs agents côte à côte, le suivi en direct de ce que chacun fait, le ticket à côté du code, et une notification quand l’un d’eux a besoin de vous.',

  'site.faq.workflow.q': 'Le workflow fonctionne-t-il en dehors de l’app ?',
  'site.faq.workflow.a':
    'Oui, tant que l’app tourne, même fenêtre fermée avec seulement son icône dans la barre des menus. Lancez <code>claude</code> dans n’importe quel terminal, depuis un dépôt configuré dans Magic Slash : chaque skill demande à l’app quelle étape suit. Deux conditions : avoir ouvert l’app une première fois, c’est à ce moment qu’elle installe ses hooks, puis démarrer votre session Claude Code après. Seul le suivi agent par agent reste propre à l’app.',

  'site.faq.customSkills.q': 'Puis-je ajouter mes propres skills au workflow ?',
  'site.faq.customSkills.a':
    'Oui. Dans l’éditeur de workflow d’un dépôt, tout skill que Claude Code voit devient une étape : un des vôtres, un du <code>.claude</code> du dépôt, ou celui d’un plugin. Tracez des liens depuis ses outputs, enchaînés automatiquement ou seulement suggérés. Quand un skill n’existe que sur votre machine, l’app vous prévient et propose de le copier dans le dépôt, pour que vos collègues l’aient aussi.',

  'site.faq.team.q': 'Mon équipe peut-elle partager la même configuration ?',
  'site.faq.team.a':
    'Oui. Invitez vos collègues dans votre organisation avec un lien, puis partagez-y un dépôt : chaque membre récupère ses réglages et son workflow. Seuls le propriétaire du dépôt ou un admin de l’organisation peuvent modifier le workflow, et chaque enregistrement apparaît dans son historique.',

  'site.faq.credentials.q': 'Où sont stockés mes identifiants ?',
  'site.faq.credentials.a':
    'Magic Slash ne détient aucun token. Jira s’authentifie via le serveur MCP Atlassian, en OAuth dans votre navigateur, et GitHub utilise un token personnel conservé dans <code>~/.claude/settings.json</code>, que les skills ne lisent jamais directement. Le pont entre Claude Code et l’app écoute sur <code>127.0.0.1</code>, sur un port tiré au hasard à chaque session : rien n’en est joignable depuis votre réseau.',

  'site.faq.updates.q': 'Comment se passent les mises à jour ?',
  'site.faq.updates.a':
    'L’app interroge les GitHub Releases au lancement, télécharge la nouvelle version en arrière-plan, puis propose <strong>Redémarrer</strong> ou <strong>Plus tard</strong> dans la barre latérale — rien ne prend l’écran. Les neuf skills intégrés sont resynchronisés au même moment ; les skills que vous avez écrits ne sont jamais touchés.',

  'site.faq.uninstall.q': 'Comment le désinstaller ?',
  'site.faq.uninstall.a':
    'Un seul script : <code>install/uninstall.sh</code>. Il retire les neuf skills, les serveurs MCP Jira et GitHub, toutes les permissions ajoutées à <code>~/.claude/settings.json</code>, l’app elle-même et <code>~/.config/magic-slash/</code>. Vos dépôts et votre installation de Claude Code restent exactement en l’état.',

  // ── CTA de clôture (page d'accueil) ────────────────────────────────────────
  //
  // `site.cta.*` est partie avec `/story` : voir la note côté anglais.
  'site.finalCta.title':
    'Faites passer votre workflow de product builder à la vitesse supérieure.',
  'site.finalCta.subtitle': 'Rejoignez la liste d’attente et essayez Magic Slash parmi les premiers.',
  'site.finalCta.button': 'Obtenir Magic Slash pour Mac',

  // ── Maquette du hero ───────────────────────────────────────────────────────
  // Uniquement le chrome de la fenêtre. Les lignes du terminal ne sont PAS ici : c'est
  // le log que le vrai produit imprime, et il l'imprime en anglais — elles vivent en dur
  // dans `AppMockup.tsx` (composant supprimé ; `home/AppWindowMockup.tsx` garde ses
  // littéraux de la même façon). `{n}` est remplacé par l'animation.
  'site.mockup.menuNewAgent': 'Nouvel agent',
  'site.mockup.menuSkills': 'Skills',
  'site.mockup.menuTeam': 'Équipe',
  'site.mockup.agentsLabel': 'AGENTS',
  'site.mockup.needsAttention': 'Demande une action',
  'site.mockup.usageSession': 'Session (5 h)',
  'site.mockup.usageWeekly': 'Semaine (7 j)',
  'site.mockup.autoMode': 'mode auto activé (shift+tab pour changer)',
  'site.mockup.replay': 'Rejouer',
  'site.mockup.session': 'SESSION',
  'site.mockup.context': 'Contexte',
  'site.mockup.commits': 'Commits',
  'site.mockup.aheadOfMain': '{n} en avance sur main',
  'site.mockup.addRepo': 'Ajouter un dépôt',
  'site.mockup.scripts': 'Scripts',
  'site.mockup.open': 'Ouvrir',

  // Le badge d'état du ticket, un libellé par étape que la run lui fait traverser. Ils
  // reprennent le vocabulaire d'état de l'app (`statusPill.*` dans les catalogues du
  // desktop), puisqu'il s'agit du même badge montrant le même workflow.
  'site.mockup.inProgress': 'en cours',
  'site.mockup.ticketInReview': 'en revue',
  'site.mockup.ticketReviewed': 'revu',
  'site.mockup.ticketDone': 'terminé',
  'site.mockup.uncommitted': 'Non committé',
  'site.mockup.oneFile': '{n} fichier modifié',
  'site.mockup.manyFiles': '{n} fichiers modifiés',
  'site.mockup.inReview': 'en review',
  'site.mockup.merged': 'mergée',

  // ── Illustration des réglages de dépôt (section ⑤) ──────────────────────────
  // Chaque libellé est repris du catalogue `repo.*` de l'app plutôt que réécrit, pour que
  // l'illustration dise ce que dit l'écran qu'elle dessine. Les VALEURS à côté (main,
  // magic-slash, PROJ-142…) sont des littéraux dans `RepoSettings.tsx`, comme les lignes
  // de log du terminal.
  'site.repoCfg.subtitle': 'Configurer les réglages du dépôt',
  'site.repoCfg.scope': 'Portée',
  'site.repoCfg.personal': 'Personnel',
  'site.repoCfg.personalHelp':
    'Vous seul voyez ce dépôt. Partagez-le avec une organisation pour en faire un dépôt d’équipe.',
  // LA MOITIÉ « ÉQUIPE » DE LA LIGNE DE PORTÉE, ajoutée quand `SharedConfigArt` a redonné
  // un consommateur à cette famille. La ligne a deux états et le catalogue n’en tenait
  // qu’un : `personal` au-dessus, et désormais l’état dans lequel se trouve un dépôt
  // partagé. Les trois reprennent mot pour mot les `repo.scope.*` du desktop plutôt que
  // de les paraphraser — le dessin reproduit cette ligne, donc le site et l’app disent
  // la même phrase.
  'site.repoCfg.teamNamed': 'Équipe — {name}',
  'site.repoCfg.teamHelp':
    'Partagé avec l’organisation — chaque membre le voit et y associe son propre dossier local.',
  'site.repoCfg.makePersonal': 'Rendre personnel',
  'site.repoCfg.general': 'Général',
  'site.repoCfg.name': 'Nom',
  'site.repoCfg.nameHelp': 'Nom affiché du dépôt',
  'site.repoCfg.keywords': 'Mots-clés',
  'site.repoCfg.keywordsHelp': 'Mots-clés de détection automatique, un par tag',
  'site.repoCfg.discussionLang': 'Langue de discussion',
  'site.repoCfg.discussionLangHelp': 'Langue utilisée par Claude quand il échange avec vous',
  'site.repoCfg.color': 'Couleur',
  'site.repoCfg.colorHelp': 'Couleur du projet dans la barre latérale',
  'site.repoCfg.branches': 'Branches',
  'site.repoCfg.development': 'Branche de développement',
  'site.repoCfg.developmentHelp': 'Branche de référence pour comparer les commits',
  'site.repoCfg.worktree': 'Worktree',
  'site.repoCfg.files': 'Fichiers à copier',
  'site.repoCfg.filesHelp':
    'Fichiers copiés depuis le dépôt principal vers les nouveaux worktrees (ex. : .env, .env.local)',
  'site.repoCfg.add': 'Ajouter',
  'site.repoCfg.commit': 'Commit',
  'site.repoCfg.language': 'Langue',
  'site.repoCfg.commitLangHelp': 'Langue des messages de commit',
  'site.repoCfg.style': 'Style',
  'site.repoCfg.styleHelp': 'Une seule ligne, ou plusieurs lignes avec un corps',
  'site.repoCfg.styleSingle': 'Une seule ligne',
  'site.repoCfg.format': 'Format',
  'site.repoCfg.formatHelp': 'Format / convention des messages de commit',
  'site.repoCfg.formatAngular': 'Angular (type(scope) : description)',
  'site.repoCfg.coAuthor': 'Co-auteur',
  'site.repoCfg.coAuthorHelp': 'Ajouter Claude comme co-auteur des commits',
  'site.repoCfg.ticketId': 'Inclure l’ID du ticket',
  'site.repoCfg.ticketIdHelp':
    'Ajouter l’ID du ticket depuis le nom de branche dans le message de commit',
  'site.repoCfg.example': 'Exemple',
  'site.repoCfg.resolve': 'Resolve',
  'site.repoCfg.commitMode': 'Mode de commit',
  'site.repoCfg.commitModeHelp': 'Comment committer les corrections de revue',
  'site.repoCfg.modeNew': 'Nouveau commit',
  'site.repoCfg.commitFormat': 'Format de commit',
  'site.repoCfg.commitFormatHelp': 'Source du format des messages de commit de resolve',
  'site.repoCfg.useCommitConfig': 'Utiliser les réglages de commit',
  'site.repoCfg.pr': 'Pull Request',
  'site.repoCfg.prLangHelp': 'Langue des titres et descriptions de pull request',
  'site.repoCfg.autoLink': 'Lier les tickets automatiquement',
  'site.repoCfg.autoLinkHelp': 'Ajouter les liens de ticket Jira/GitHub dans la description de la PR',
  'site.repoCfg.watchCI': 'Surveiller la CI et la review',
  'site.repoCfg.watchCIHelp':
    'Après création de la PR, attendre les checks, corriger les échecs automatiquement, traiter les retours de review et ajouter l’URL de preview de la PR aux scénarios de test',
  'site.repoCfg.issues': 'Jira / GitHub Issues',
  'site.repoCfg.commentLang': 'Langue des commentaires',
  'site.repoCfg.commentLangHelp': 'Langue des commentaires sur les tickets Jira et GitHub',
  'site.repoCfg.commentOnPR': 'Commenter à la création de la PR',
  'site.repoCfg.commentOnPRHelp':
    'Ajouter un commentaire contenant le lien de la PR au moment de sa création',
  'site.repoCfg.jiraUrl': 'URL Jira',
  'site.repoCfg.jiraUrlHelp': 'URL de base des tickets Jira (ex. : PROJ-123)',
  'site.repoCfg.danger': 'Zone sensible',
  'site.repoCfg.delete': 'Supprimer ce dépôt',
  'site.repoCfg.deleteHelp': 'Retirer ce dépôt de la configuration de Magic Slash',
  'site.repoCfg.deleteAction': 'Supprimer le dépôt',

  // ── Illustration du panneau d'agent (section ⑥) ─────────────────────────────
  'site.agentPanel.title': 'Infos de {name}',
  'site.agentPanel.closeAgent': 'Fermer l’agent',
  'site.agentPanel.ago': 'il y a {time}',
  'site.agentPanel.justNow': 'à l’instant',
  'site.agentPanel.tokens': '{used} tokens',
  'site.agentPanel.statusPrCreated': 'PR créée',
  'site.agentPanel.statusCiGreen': 'CI verte',
  'site.agentPanel.statusChangesRequested': 'modifications demandées',
  'site.agentPanel.statusReviewAddressed': 'revue traitée',
  'site.agentPanel.statusPrMerged': 'PR mergée',
  'site.agentPanel.prNumber': 'Pull request #{number}',
  'site.agentPanel.reviewPending': 'En attente de revue',
  'site.agentPanel.reviewChanges': 'Modifications demandées',
  'site.agentPanel.merged': 'Mergée',
  'site.agentPanel.comments': 'Commentaires',
  'site.agentPanel.checks': 'Checks CI',
  'site.agentPanel.checksPassed': '{passed}/{total} réussis',
  'site.agentPanel.noConflicts': 'Aucun conflit',
  'site.agentPanel.launchDone': 'Lancer magic-done',
  'site.agentPanel.lastChecked': 'vérifié {time}',
  'site.agentPanel.refresh': 'Rafraîchir',

  // ── Page changelog ─────────────────────────────────────────────────────────
  // Le chrome de `/changelog`, et rien d'autre. Les versions elles-mêmes sont lues
  // dans `CHANGELOG.md` au moment du build et affichées telles quelles : elles sont
  // écrites à partir des messages de commit à chaque release et n'ont pas de source
  // française. Les trois noms de catégorie ci-dessous sont donc les seuls mots de
  // cette page qu'un traducteur touche.
  // "Changelog" est le mot employé dans les deux langues — c'est celui que le footer
  // et la documentation utilisent déjà — d'où sa ligne dans `SAME_IN_BOTH.site`.
  'site.changelog.title': 'Changelog',
  'site.changelog.lead':
    'Chaque version de Magic Slash, de la plus récente à la plus ancienne : ce qui a été ajouté, modifié, corrigé.',
  'site.changelog.seeLatest': 'Voir ce qui a changé dans la {version}',
  'site.changelog.readOnGithub': 'Lire CHANGELOG.md sur GitHub',
  'site.changelog.showMore': 'Afficher les versions plus anciennes',
  'site.changelog.unavailable':
    'Le changelog n’a pas pu être lu au moment de la construction de cette page.',
  'site.changelog.added': 'Ajouts',
  'site.changelog.changed': 'Modifications',
  'site.changelog.fixed': 'Corrections',

  // ── Page Confidentialité ───────────────────────────────────────────────────
  // Chaque affirmation doit être sourcée dans le code du dépôt ; les sources sont
  // citées clé par clé côté anglais. C’est une obligation pour qui édite ensuite, pas
  // un certificat déjà acquis : une relecture du code a trouvé cinq affirmations
  // fausses ou incomplètes ici (un second jeton sur le disque, une quatrième table en
  // ajout seul qu’aucun interrupteur n’atteint, le bloc `agents.metadata` présenté
  // comme une liste fermée, deux phrases sur « le chemin » indiscernables l’une de
  // l’autre, et ce que la suppression de compte laisse derrière elle). Les corrections
  // sont ci-dessous et détaillées côté anglais, clé par clé.
  //
  // Une seconde relecture en a trouvé trois autres, corrigées ici comme côté anglais et
  // argumentées là-bas au-dessus de chaque clé : le chiffre en tokens présenté comme
  // n’existant qu’une fois, alors que `usage_events.context_window_size` est écrit à
  // chaque fin de session ; la plateforme et l’architecture présentées comme ne
  // survivant que dans l’empreinte, alors que `app_installations` les stocke aussi en
  // colonnes ; et deux énumérations données comme fermées qui ne le sont pas, celle des
  // réglages de dépôt (dont `worktree_files`, qui porte des noms de fichiers que
  // l’utilisateur choisit lui-même) et celle des événements d’activité (dont
  // `description`). Le cadrage « ce n’est pas une liste figée » déjà appliqué à
  // `agents.metadata` est repris tel quel.
  //
  // Quatre questions que le code ne tranche pas sont assumées plutôt que devinées :
  // aucune durée de conservation, aucune entité juridique, aucune adresse de contact,
  // aucune région d’hébergement. Voir la note côté anglais.
  'site.privacy.title': 'Politique de confidentialité',
  'site.privacy.lead':
    'Ce que Magic Slash conserve, ce qui ne quitte jamais votre machine, et comment tout effacer. Chaque phrase de cette page décrit quelque chose de vérifiable : l’app, le site et le schéma de la base sont dans le même dépôt ouvert.',
  'site.privacy.scope.title': 'Ce que couvre cette page',
  'site.privacy.scope.body':
    'Magic Slash, c’est trois choses : une app macOS native, neuf skills qui s’exécutent dans Claude Code, et un compte qui synchronise votre configuration et votre équipe. Cette page couvre les trois, ainsi que le site sur lequel vous la lisez.<br><br>Le projet est publié sur GitHub par une personne, sous le pseudonyme <code>xrequillart</code>, et non par une société : il n’y a donc pas d’entité juridique à nommer ici, ni d’adresse de support à qui écrire. Pour nous joindre, ouvrez une issue sur le dépôt, par le lien en bas de cette page.',
  'site.privacy.local.title': 'Ce qui ne quitte jamais votre machine',
  'site.privacy.local.body':
    'Votre code, vos prompts et vos diffs. Claude Code tourne comme un processus sur votre machine, sur votre propre abonnement Anthropic, et Magic Slash ne s’intercale pas entre les deux : rien de ce qu’il lit ou écrit ne nous est relayé.<br><br>Vos identifiants non plus : aucun n’est téléversé où que ce soit. GitHub passe par votre propre CLI <code>gh</code>. L’app lui demande un token, garde cette réponse en mémoire tant qu’elle tourne, et ne l’écrit jamais sur le disque. Jira, si vous le connectez, est une autorisation OAuth dans votre navigateur. Elle demande trois portées, et aucune ne permet d’écrire dans un site Jira : deux en lecture, et la troisième, <code>offline_access</code>, est celle qui délivre le jeton de rafraîchissement qui maintient la connexion d’une session à l’autre.<br><br>Deux jetons sont conservés sur le disque, tous deux dans <code>~/.config/magic-slash/</code> et tous deux chiffrés par le trousseau macOS. Le premier est celui de votre session Magic Slash. Le second apparaît dès que vous connectez Jira, et c’est l’identifiant Atlassian lui-même : le jeton de rafraîchissement, le jeton d’accès en cours et son expiration, l’identifiant et l’adresse de votre site Jira, et le nom affiché du compte. Déconnecter Jira dans l’app supprime ce fichier. Ni l’un ni l’autre n’est jamais téléversé, et le pont entre Claude Code et l’app n’écoute que sur <code>127.0.0.1</code>.<br><br>Il y a une exception, et elle a un interrupteur : <strong>/magic:plan</strong> téléverse le fichier de spécification qu’il rédige, pour que le plan soit lisible depuis le web et depuis vos autres machines. C’est le seul contenu de fichier qui quitte votre machine, et la section plus bas explique comment l’arrêter.',
  'site.privacy.account.title': 'Ce que le compte conserve',
  'site.privacy.account.body':
    'La connexion enregistre une adresse e-mail et un mot de passe, gérés par Supabase Auth. Tout le reste, c’est vous ou l’app qui l’y mettez :<br><br><strong>Votre profil</strong>, si vous le remplissez : un nom, un rôle, un niveau technique, un style de communication, vos langues de travail et le texte libre que vous ajoutez. Vous êtes la seule personne à pouvoir le lire.<br><br><strong>Vos dépôts</strong> : le nom que vous leur avez donné, leurs mots-clés, la couleur que vous leur avez attribuée, leur adresse GitHub distante, et les blocs de réglages qu’ils portent, qui ne forment pas une liste figée. Aujourd’hui ils couvrent les commits, les branches, les langues, les pull requests, la résolution des revues, les issues, la planification et Jira, et le prochain bloc que l’app ajoutera ira dans la même ligne. L’un d’eux est une liste de fichiers que vous nommez vous-même, ceux à copier dans chaque nouveau worktree, en pratique <code>.env</code> et ses voisins : leurs noms sont enregistrés, jamais leur contenu. Le chemin de votre clone sur le disque est le chemin privé, tenu à l’écart de tout cela : il est enregistré sur vous plutôt que sur le dépôt, et personne d’autre ne peut le lire, même au sein d’une équipe.<br><br><strong>Vos agents et leur historique</strong> : le nom de l’agent, l’identifiant du ticket, son titre et un résumé court, les noms de branches, et une seconde copie des chemins locaux des dépôts, celle-ci portée par l’agent et non par vous. Cette copie n’est pas le chemin privé décrit juste avant, et elle n’est pas privée. Chaque agent porte aussi un bloc libre d’état de travail que l’app remplit au fil de l’exécution, et ce n’est pas une liste figée de champs : aujourd’hui il contient l’adresse de la pull request et l’état de sa revue, les identifiants des personnes qui l’ont commentée, les noms des worktrees liés, le chemin absolu de toute spécification de planification, qui commence par votre dossier personnel, et les chiffres que remonte la status line, dont le coût de la session et le nombre de tokens occupant la fenêtre de contexte. Ce que l’app y écrira ensuite ira au même endroit. Dans une organisation, les autres membres peuvent tout lire, y compris les chemins de dépôts portés par l’agent.<br><br><strong>Votre équipe</strong> : les organisations dont vous faites partie, qui s’y trouve, et l’adresse e-mail de toute personne invitée.<br><br><strong>Vos machines</strong> : pour chacune, son nom d’hôte, la plateforme et l’architecture du processeur sur lesquelles elle tourne, une empreinte calculée à partir de ces trois éléments, la version de l’app qui y est installée, sa première apparition, la date de son dernier changement de version, et sa dernière activité.',
  'site.privacy.usage.title': 'Ce qui est compté',
  'site.privacy.usage.body':
    'Quatre tables en ajout seul. Un interrupteur dans l’app en coupe trois d’un coup, et il est actif tant que vous ne le désactivez pas. La quatrième est écrite par la base de données elle-même et aucun interrupteur ne l’atteint : elle est décrite en dernier plutôt que passée sous silence.<br><br><strong>Les exécutions de skills</strong> : le nom du skill <code>magic-</code>, son début, sa fin, et son issue. Jamais les arguments qui lui ont été passés, et jamais le nom des skills qui ne sont pas les nôtres.<br><br><strong>L’usage</strong> : une ligne à la fin de chaque session Claude Code, avec le nom du modèle et son identifiant stable, tous les identifiants de modèles vus pendant la session, le coût que la session a rapporté, sa durée, le nombre de lignes ajoutées et supprimées, et un chiffre exprimé en tokens : la taille de la fenêtre de contexte du modèle utilisé à la fin de la session. Ce dernier est une capacité du modèle, identique pour toutes les sessions qui tournent dessus, et non une mesure de ce que la session a consommé. Aucun décompte des tokens consommés n’est écrit ici : la colonne prévue pour cela existe et reste toujours vide. L’autre chiffre de tokens, le nombre de tokens occupant la fenêtre de contexte au dernier rapport de la status line, se trouve sur la fiche d’agent décrite dans la section précédente.<br><br><strong>L’activité</strong> : ce qui s’est passé, sur quel ticket, le résumé court de ce ticket que porte l’agent, et quels dépôts étaient concernés.<br><br><strong>Les changements de réglages</strong> : la quatrième table, et l’interrupteur ci-dessus ne l’atteint pas, parce qu’elle est écrite par la base de données et non envoyée par l’app. Chaque fois que vos réglages, l’un de vos dépôts, ou le chemin local que vous lui avez associé est créé, modifié ou supprimé, une ligne enregistre quel champ a changé, avec sa valeur précédente et sa nouvelle valeur. Pour un chemin local, cela veut dire le chemin de votre clone avant et le chemin après. Les changements sur un dépôt d’équipe sont lisibles par les autres membres de l’organisation, puisque cette configuration est aussi la leur ; les changements sur vos propres réglages et sur vos propres chemins locaux ne sont lisibles que par vous.<br><br>Le téléversement de spécification décrit plus haut est un second interrupteur, distinct du premier et actif lui aussi tant que vous ne le désactivez pas. Le couper ne change rien sur le disque : <strong>/magic:plan</strong> continue d’écrire le fichier exactement comme avant.',
  'site.privacy.processors.title': 'Qui d’autre intervient',
  'site.privacy.processors.body':
    '<strong>Supabase</strong> héberge le compte et tout ce que décrit la section précédente, et gère la connexion. <strong>Vercel</strong> sert ce site et l’application web. <strong>GitHub</strong> distribue l’app et ses mises à jour, et voit donc la requête quand votre copie vérifie s’il en existe une nouvelle ; l’app appelle par ailleurs l’API GitHub en votre nom, avec votre propre token. <strong>Atlassian</strong> n’intervient que si vous connectez Jira, et seulement en lecture.<br><br>Personne d’autre. Il n’y a ni analytics, ni rapport de plantage, ni publicité, ni prestataire de paiement, nulle part dans l’app ni sur ce site, et cette page ne charge aucun script tiers.',
  'site.privacy.browser.title': 'Ce que votre navigateur conserve',
  'site.privacy.browser.body':
    'Deux choses, et seulement quand elles servent. La connexion pose un cookie de session sur <code>magic-slash.io</code> et ses sous-domaines, pour qu’une seule connexion vaille sur le site, sur l’app et sur le domaine des invitations. Il dure un an, sauf déconnexion, et la page peut le lire parce que le client qui le renouvelle le lit.<br><br>Le choix de la langue enregistre <code>magic-slash.language</code> dans ce navigateur, pour que le site s’ouvre dans la langue choisie. Rien d’autre n’est stocké, il n’y a aucun cookie de mesure ni de publicité, et c’est pour cela qu’aucun consentement ne vous est demandé.',
  'site.privacy.control.title': 'Revenir en arrière',
  'site.privacy.control.body':
    'Les deux interrupteurs sont dans les réglages de l’app, et chacun peut être coupé à tout moment.<br><br>Supprimer votre compte tient en un bouton, dans l’app comme sur le web. Cela efface votre profil, vos réglages, vos machines, vos sessions de planification, les chemins locaux que vous aviez associés, et toute organisation que vous aviez créée et où vous étiez seul, avec ce qu’elle contenait. Une organisation où d’autres personnes travaillent est transmise à l’une d’elles plutôt que supprimée, parce qu’elle est aussi la leur, et les lignes de comptage qu’elles conservent restent en place, votre identité en moins.<br><br>Ce que la suppression n’efface pas mérite d’être nommé, parce que rien d’autre ne l’efface non plus. Un dépôt ajouté en dehors de toute organisation perd son propriétaire au lieu d’être supprimé : son nom, ses mots-clés, son adresse distante et ses réglages de suivi restent dans la base, sans personne rattaché. Un agent qui n’a jamais appartenu à une organisation n’est pas touché du tout : son ticket, sa description, sa branche et le bloc d’état de travail décrit plus haut restent exactement tels quels.<br><br>Rien n’expire tout seul non plus. Il n’y a ni suppression programmée ni durée de conservation nulle part dans le schéma : ces lignes n’ont donc aucune sortie automatique. Le seul recours aujourd’hui est de le demander sur l’outil de suivi des issues, en bas de cette page.',
  'site.privacy.askLead': 'Une question à laquelle cette page ne répond pas ?',
  'site.privacy.askLink': 'Ouvrir une issue sur GitHub',

  // ── Page Conditions ────────────────────────────────────────────────────────
  // Même règle que la famille au-dessus, et même réserve : elle engage qui édite
  // ensuite, elle ne certifie pas l’existant. Deux clauses y manquaient au premier
  // jet et sont corrigées, raison notée côté anglais au-dessus de la clé :
  // `site.terms.machine.body`, qui créditait `install/uninstall.sh` d’une remise en
  // état qu’il ne fait pas, et `site.terms.thirdParty.body`, qui affirmait qu’aucun
  // identifiant connecté n’est conservé alors que celui de Jira est écrit sur disque.
  //
  // Mêmes silences assumés que côté anglais : ni droit applicable ni juridiction,
  // faute d’entité juridique derrière le projet. `site.terms.changes.body` le dit dans
  // la copie plutôt que de laisser le lecteur constater l’absence.
  'site.terms.title': 'Conditions d’utilisation',
  'site.terms.lead':
    'Ce que Magic Slash fournit, ce que vous pouvez en faire, et ce qu’il ne promet pas. La page est courte parce que le produit est gratuit, son code public et son périmètre modeste.',
  'site.terms.what.title': 'Ce qu’est Magic Slash',
  'site.terms.what.body':
    'Une app macOS native, neuf skills qui s’exécutent dans Claude Code, et un compte gratuit qui synchronise votre configuration, vos dépôts et votre équipe d’une machine à l’autre. Il n’y a ni offre payante, ni abonnement, ni facturation d’aucune sorte : rien dans le produit ne vous fait payer quoi que ce soit. Les coûts que vous payez sont les vôtres : Anthropic pour Claude Code, et l’hébergeur de votre code et de vos tickets.',
  'site.terms.license.title': 'Le code, et sa licence',
  'site.terms.license.body':
    'Tout ce que vous installez de Magic Slash est couvert par la <strong>licence PolyForm Shield 1.0.0</strong> : l’app de bureau, les neuf skills, ce site, et le schéma de base de données derrière le compte. Le code reste public, et vous pouvez le lire, le modifier et l’utiliser pour n’importe quel usage, chez vous comme au travail, y compris un travail rémunéré. Un seul usage est exclu : s’en servir pour fournir un produit qui concurrence Magic Slash. Le fichier <code>LICENSE</code> du dépôt est la licence elle-même, et c’est lui qui régit votre usage du code. Cette page n’en réécrit pas la portée et n’y ajoute aucune condition. Le lien en bas l’ouvre.<br><br>Les versions jusqu’à la v0.91.3 ont été publiées sous licence MIT et le restent. Ce que cette page couvre, c’est ce que la licence ne couvre pas : le compte hébergé, et les services que l’app contacte pour vous.',
  'site.terms.account.title': 'Votre compte',
  'site.terms.account.body':
    'Un compte demande une adresse e-mail et un mot de passe, et garder ce mot de passe pour vous est votre part du marché. Tout ce qui est fait depuis votre compte est considéré comme fait par vous.<br><br>Vous pouvez supprimer le compte quand vous le souhaitez, depuis l’app ou depuis le web, et la page de confidentialité dit précisément ce que cela efface. Dans l’autre sens : c’est un service gratuit adossé à un projet publié sur GitHub, pas un abonnement que vous auriez souscrit. Il peut évoluer, et il peut un jour s’arrêter.',
  'site.terms.machine.title': 'Ce qui s’exécute sur votre machine',
  'site.terms.machine.body':
    'Magic Slash pilote Claude Code, et Claude Code lance des commandes shell, des opérations git et des modifications de fichiers dans vos dépôts. L’app écrit aussi trois choses dans <code>~/.claude/settings.json</code> : des hooks, pour savoir quand un skill démarre et se termine, une status line, pour lire ce que fait la session, et une liste de commandes autorisées, pour que Claude Code cesse de vous demander de confirmer toujours les mêmes. Retirer les hooks depuis l’app enlève les trois et remet votre propre status line en place. Le script <code>uninstall.sh</code> autonome en fait moins : il retire les hooks et les commandes autorisées, mais il laisse l’entrée de status line, pointant vers un script que ce même script a déjà supprimé. Cette ligne-là doit donc être retirée de <code>settings.json</code> à la main.<br><br>Ce que fait l’agent est fait sous votre compte, avec vos identifiants, sur vos fichiers. La relecture avant validation vous revient : les skills s’arrêtent et demandent à chaque étape qui compte, et le produit est construit ainsi volontairement, mais la responsabilité de ce qui est committé, poussé et fusionné est la seule chose qu’il ne peut pas vous retirer.',
  'site.terms.thirdParty.title': 'Les services que vous connectez',
  'site.terms.thirdParty.body':
    'Claude Code, GitHub et Jira sont vos comptes, pas les nôtres. Magic Slash se sert des identifiants déjà présents sur votre machine : votre abonnement Anthropic, votre CLI <code>gh</code>, votre autorisation Atlassian. Il n’en revend aucun et n’en téléverse aucun. Un seul est conservé, et uniquement sur votre machine : connecter Jira écrit l’identifiant Atlassian sur le disque, chiffré par le trousseau macOS, pour que la connexion survive à un redémarrage. Déconnecter Jira le supprime, et la page de confidentialité dit précisément ce que ce fichier contient.<br><br>Chacun de ces services garde donc ses propres conditions avec vous, et ce qu’ils vous facturent se règle entre eux et vous. Si l’un d’eux change son API, ou si vous en perdez l’accès, la partie de Magic Slash qui en dépend cesse de fonctionner, et cette page ne peut rien promettre à ce sujet.',
  'site.terms.acceptable.title': 'Ce qu’il ne faut pas en faire',
  'site.terms.acceptable.body':
    'N’utilisez pas Magic Slash pour quoi que ce soit d’illégal, ni pour contourner les conditions des services qu’il connecte. Ne l’utilisez pas pour atteindre un dépôt, un outil de suivi ou un compte auquel vous n’avez pas droit.<br><br>Si vous partagez une organisation avec des collègues, gardez en tête ce que cela partage : les titres de tickets, les noms de branches, les chemins locaux des dépôts rattachés à un agent, les adresses de pull requests et l’état de leur revue que sa fiche transporte, et les spécifications de planification sont tous lisibles par les autres membres. Ne mettez rien dans une organisation partagée que vous n’ayez pas le droit de leur montrer.',
  'site.terms.warranty.title': 'Aucune garantie',
  'site.terms.warranty.body':
    'Magic Slash est fourni en l’état, sans garantie d’aucune sorte. La licence le dit pour le code, dans les termes qui font foi, et c’est vrai aussi du compte : rien ne garantit qu’il soit disponible, exact, ou adapté à un usage particulier, et ni l’auteur ni les contributeurs ne sont responsables de ce qui arrive à l’usage. Un logiciel qui lance des commandes dans vos dépôts mérite que ce soit écrit plutôt qu’enfoui, alors : faites des sauvegardes, travaillez sur des branches, et lisez le diff avant de l’accepter.',
  'site.terms.changes.title': 'Quand cette page change',
  'site.terms.changes.body':
    'Comme tout le reste ici : par un commit dans le dépôt public. Il n’y a ni annonce séparée ni bandeau de version, et l’historique de ce fichier est le relevé honnête de ce qu’il a dit et quand. Si un changement compte pour vous, c’est le dépôt qu’il faut surveiller.<br><br>Deux points que cette page ne tranche volontairement pas, parce que rien dans le projet ne les tranche : elle ne désigne ni droit applicable ni juridiction. Elle le fera le jour où une entité existera derrière le projet pour s’y rattacher.',
  'site.terms.licenseLink': 'Lire la licence PolyForm Shield',
  'site.terms.askLink': 'Poser une question sur GitHub',

  // ── Footer ─────────────────────────────────────────────────────────────────
  'site.footer.tagline': 'De l’idée à la PR mergée, Magic Slash fait tourner le cycle. C’est vous qui tranchez.',

  // ── Titres d’onglet ────────────────────────────────────────────────────────
  'site.meta.homeTitle': 'Magic Slash · De l’idée à la PR mergée avec Claude Code',
  'site.meta.workflowTitle': 'Le workflow : de l’idée à la PR mergée · Magic Slash',
  'site.meta.desktopTitle': 'L’app desktop pour piloter vos agents · Magic Slash',
  'site.meta.featuresTitle': 'Toutes les fonctionnalités · Magic Slash',
  'site.meta.downloadTitle': 'Télécharger pour Mac · Magic Slash',
  'site.meta.changelogTitle': 'Nouveautés · Magic Slash',
  'site.meta.faqTitle': 'Questions fréquentes · Magic Slash',
  'site.meta.privacyTitle': 'Confidentialité · Magic Slash',
  'site.meta.termsTitle': 'Conditions d’utilisation · Magic Slash',
  'site.meta.designSystemTitle': 'Prestige · Le design system de Magic Slash',
  'site.footer.product': 'Produit',
  'site.footer.features': 'Fonctionnalités',
  'site.footer.commands': 'Les commandes',
  'site.footer.download': 'Télécharger',
  'site.footer.howItWorks': 'Comment ça marche',
  'site.footer.gettingStarted': 'Démarrage rapide',
  'site.footer.updates': 'Mises à jour',
  'site.footer.configuration': 'Configuration',
  'site.footer.changelog': 'Changelog',
  'site.footer.resources': 'Ressources',
  'site.footer.documentation': 'Documentation',
  'site.footer.faq': 'FAQ',
  // Le titre de la colonne du milieu, qui était `site.nav.help` du temps où cette
  // colonne reprenait le menu Aide du header. Voir la note côté anglais.
  'site.footer.help': 'Aide',
  'site.footer.legal': 'Légal',
  'site.footer.security': 'Politique de sécurité',
  'site.footer.company': 'Entreprise',
  'site.footer.license': 'Licence',
  'site.footer.reportIssue': 'Signaler un problème',
  'site.footer.termsLink': 'Conditions',
  'site.footer.privacyLink': 'Confidentialité',
}
