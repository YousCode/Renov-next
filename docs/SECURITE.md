# Sécurité de Renov-next

## Ce que fait l'application

| Protection | Où |
|---|---|
| Sessions de 30 jours, revérifiées en base à chaque requête (compte désactivé, rôle ou mot de passe changé → déconnexion immédiate) | `lib/auth.js` |
| Code administrateur (4 à 6 chiffres, choisi à la première connexion) demandé après le mot de passe ; haché bcrypt, codes trop simples refusés | `lib/mfa.js`, `pages/api/auth/mfa.js` |
| Blocage progressif : 5 erreurs, puis 30 s d'attente qui double à chaque erreur (max 1 h), aussi pour les codes admin | `lib/auth.js` |
| Changer son propre mot de passe exige le mot de passe actuel (erreurs comptées dans le blocage) ; « Déconnecter mes autres appareils » dans Mon compte | `pages/api/auth/[id].js` |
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

## Premier administrateur

```bash
MONGODB_URI="..." node scripts/createAdmin.mjs admin@exemple.fr "MotDePasse1" "Prénom Nom"
```

À la première connexion, après le mot de passe, l'admin choisit un code de 4 à 6 chiffres (haché, jamais stocké en clair ;
les codes trop simples comme 0000 ou 1234 sont refusés). Ce code est ensuite demandé à chaque connexion.
Code oublié : un autre admin clique « Réinitialiser le code admin » dans Administration.

## Restaurer une sauvegarde

1. GitHub › Actions › « Sauvegarde de nuit » › choisir une exécution › télécharger le fichier.
2. Déchiffrer et restaurer :

```bash
gpg --decrypt renov-AAAA-MM-JJ.archive.gz.gpg > renov.archive.gz
mongorestore --uri="mongodb+srv://..." --archive=renov.archive.gz --gzip --drop
```

`--drop` remplace les collections existantes : restaurer d'abord dans une base de test pour vérifier.
