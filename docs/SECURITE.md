# Sécurité de Renov-next

## Ce que fait l'application

| Protection | Où |
|---|---|
| Sessions de 30 jours, revérifiées en base à chaque requête (compte désactivé, rôle ou mot de passe changé → déconnexion immédiate) | `lib/auth.js` |
| Double authentification (code à 6 chiffres) obligatoire pour les administrateurs ; secret chiffré AES-256-GCM | `lib/mfa.js`, `pages/api/auth/mfa.js` |
| Blocage progressif : 5 erreurs, puis 30 s d'attente qui double à chaque erreur (max 1 h), aussi pour les codes 2FA | `lib/auth.js` |
| Rôles : Administrateur, Commercial, Lecture seule (lecture seule = aucune écriture côté API) | `models/user.js`, `requireAuth` |
| Liste blanche des champs d'une vente, montants et dates convertis côté serveur | `lib/venteFields.js` |
| Corbeille : une suppression est récupérable ; suppression définitive réservée aux admins | `pages/api/ventes/corbeille.js` |
| Journal des actions (qui, quoi, quand, valeurs avant/après), conservé 2 ans | `lib/journal.js`, Administration › Journal |
| CSP stricte à nonce : seuls les scripts de l'application s'exécutent | `proxy.js` |
| En-têtes : HSTS, anti-iframe, nosniff, Referrer-Policy, Permissions-Policy | `next.config.mjs` |
| Sauvegarde chiffrée chaque nuit, gardée 30 jours | `.github/workflows/sauvegarde.yml` |

## Variables d'environnement (Vercel)

- `MONGODB_URI` : base de données.
- `JWT_SECRET` : **obligatoire**, 64 caractères aléatoires minimum. Le changer déconnecte tout le monde.
  Générer : `openssl rand -base64 48`
- `MFA_ENCRYPTION_KEY` (recommandé) : clé de chiffrement des secrets 2FA. Sans elle, elle est dérivée de `JWT_SECRET`
  (changer `JWT_SECRET` obligerait alors chaque admin à reconfigurer sa 2FA).

## Premier administrateur

```bash
MONGODB_URI="..." node scripts/createAdmin.mjs admin@exemple.fr "MotDePasse1" "Prénom Nom"
```

À la première connexion, un QR code s'affiche : le scanner avec Google Authenticator, Authy ou 1Password.
Si un admin perd son téléphone : un autre admin clique « Réinitialiser la 2FA » dans Administration.

## Restaurer une sauvegarde

1. GitHub › Actions › « Sauvegarde de nuit » › choisir une exécution › télécharger le fichier.
2. Déchiffrer et restaurer :

```bash
gpg --decrypt renov-AAAA-MM-JJ.archive.gz.gpg > renov.archive.gz
mongorestore --uri="mongodb+srv://..." --archive=renov.archive.gz --gzip --drop
```

`--drop` remplace les collections existantes : restaurer d'abord dans une base de test pour vérifier.
