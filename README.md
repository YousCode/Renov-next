# Renov Habitat · CRM propulsé par ADAT

Le front du CRM est habillé avec l'OS ADAT (CRM sur mesure en marque blanche) : barre de menus, bureau avec applis et widgets, dock, recherche ⌘K, écran de connexion façon écran verrouillé.

- `components/adat/preset.js` : préréglage Renov (marque, vert de la charte, fond d'écran, liste des applis).
- `components/adat/adat.css` : styles ADAT, tous préfixés `adat-` ; ils ne touchent ni `body` ni les tableaux existants.
- `components/adat/MenuBar.js` : barre de menus, rendue par `components/Navbar.js` sur chaque écran.
- `components/adat/Desktop.js` : bureau (`/dashboard`) : planning du jour, calendrier qui ouvre le planning d'une date, ventes du mois.
- `components/adat/Palette.js` : ⌘K / Ctrl+K : applis, « planning demain » ou « 12/03 », recherche de clients.
- `components/adat/Dock.js` : visible sur le bureau ; dans les applis, il se range et revient au survol du bas de l'écran.

Le back (`pages/api`, `models`, `lib`) n'est pas modifié : l'habillage lit uniquement les routes existantes (`/api/ventes`, `/api/ventes/search`, `/api/auth/*`).
Le tableau « Tous les clients » (`components/AllSales.js`) et le planning jaune (`app/dates/[date]/page.js`) sont inchangés.

This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/basic-features/font-optimization) to automatically optimize and load Inter, a custom Google Font.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js/) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/deployment) for more details.
