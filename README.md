# Suivi de projet G2S

Planning (Gantt Détail / Thèmes / Macro), tableau de bord, vue semaine, comptes rendus et livrables.
Next.js 16 · Turso (libSQL) via Drizzle · Better Auth (2FA obligatoire, rôles admin) · e-mails Resend · déploiement Vercel.

L'ancienne version en un seul fichier est conservée dans `legacy/index.html` ; c'est aussi la source de l'import initial.

## Rôles

- **Membre** : modifie tout le contenu (actions, dates, statuts, comptes rendus, jours off).
- **Administrateur** : en plus, page `/admin` : ajouter / renommer / retirer des participants, inviter par e-mail,
  renvoyer un lien de mot de passe, nommer ou retirer un admin (il reste toujours au moins un admin),
  désactiver un compte, réinitialiser la 2FA d'un membre (téléphone perdu).
- Tous les comptes doivent activer la double authentification (application type Microsoft / Google Authenticator)
  à leur première connexion ; 10 codes de secours sont fournis.

## Développement local

```bash
npm install
cp .env.example .env.local        # puis renseigner BETTER_AUTH_SECRET (openssl rand -base64 32)
npm run db:push                   # crée les tables dans local.db
npm run db:seed                   # importe le planning depuis legacy/index.html
npm run admin:create -- --email vous@exemple.com --name James
npm run dev
```

Sans `RESEND_API_KEY`, les e-mails ne partent pas : le lien d'invitation est affiché dans la console.

## Déploiement (Vercel + Turso)

1. **Base Turso** : sur https://app.turso.tech, créer une base (région Paris/`fra` de préférence),
   puis récupérer son URL (`libsql://…`) et créer un jeton.
2. **Resend** : vérifier le domaine d'envoi (ex. `groupe-2s.com`) et créer une clé API.
3. **Initialiser la base distante** depuis votre poste, avec un `.env` temporaire contenant
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://<votre-domaine>`,
   `RESEND_API_KEY`, `EMAIL_FROM` :
   ```bash
   npm run db:push
   npm run db:seed
   npm run admin:create -- --email vous@groupe-2s.com --name James   # envoie votre invitation
   ```
4. **Vercel** : importer le dépôt GitHub, puis dans *Settings → Environment Variables* ajouter les mêmes
   variables (`BETTER_AUTH_URL` = l'URL de production exacte). Déployer.
5. Ouvrir l'invitation reçue, choisir le mot de passe, activer la 2FA, puis inviter les autres participants
   depuis **Administration**.

| Variable | Rôle |
|---|---|
| `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` | base de données |
| `BETTER_AUTH_SECRET` | chiffrement des sessions et des secrets 2FA (ne jamais le changer après coup : les 2FA seraient invalidées) |
| `BETTER_AUTH_URL` | URL publique, utilisée dans les liens des e-mails |
| `RESEND_API_KEY` / `EMAIL_FROM` | envoi des invitations et liens de mot de passe |

## Scripts

| Commande | Effet |
|---|---|
| `npm run db:push` | applique le schéma (`src/db/schema.ts`) à la base |
| `npm run db:seed [fichier.html] [--force]` | importe un planning (ignoré si des tâches existent, sauf `--force`) |
| `npm run admin:create -- --email … --name …` | crée ou promeut un admin, le relie au participant du même nom et envoie l'invitation |
| `npm run typecheck` / `npm run build` | vérifications |

## Organisation du code

- `src/db/` : schéma Drizzle (tables Better Auth + participants, étapes, tâches, jours off, comptes rendus).
- `src/lib/auth.ts` : configuration Better Auth ; `src/lib/session.ts` : garde-fous (connexion, 2FA, admin).
- `src/app/actions.ts` : modifications du planning (contrôle de version : si un collègue a modifié la même
  action entre-temps, l'enregistrement est refusé avec un message).
- `src/app/admin/` : gestion des comptes ; `src/app/{connexion,securite,reinitialiser,mot-de-passe-oublie}` : authentification.
- `src/components/roadmap/` : interface (Gantt, tableau de bord, semaine, comptes rendus, éditeurs).
