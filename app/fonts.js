import { Bodoni_Moda, Jost } from 'next/font/google';

// Polices des autres CRM, téléchargées au build et servies par le site lui-même
// (aucun appel à Google côté visiteur). Déclarées ici, côté serveur : Turbopack
// refuse next/font/google dans un composant client.
export const display = Bodoni_Moda({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--f-display' });
export const ui = Jost({ subsets: ['latin'], weight: ['300', '400', '500'], variable: '--f-ui' });
