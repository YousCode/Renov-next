// app/layout.js

import ReduxProvider from './ReduxProvider';
import ClientProvider from '../components/ClientProvider';
import ToastProvider from '../components/ToastProvider';
import { connection } from 'next/server';
import { display, ui } from './fonts';
import './globals.css';

// Pile système — chargement instantané, zéro requête réseau au boot.
const interClassName = "font-sans antialiased";

export const metadata = {
  title: "Renov Habitat",
  description: "CRM interne Renov Habitat",
  robots: { index: false, follow: false },
};

// Rendu à chaque requête : nécessaire pour que Next.js pose le nonce CSP
// (généré par proxy.js) sur ses scripts. Sans ça, les pages statiques seraient bloquées.
export default async function RootLayout({ children }) {
  await connection();
  return (
    <html lang="fr" className={`${display.variable} ${ui.variable}`}>
      <body className={interClassName}>
        <ReduxProvider>
          <ClientProvider>
            {children}
            <ToastProvider />
          </ClientProvider>
        </ReduxProvider>
      </body>
    </html>
  );
}
