// app/layout.js

import ReduxProvider from './ReduxProvider';
import ClientProvider from '../components/ClientProvider';
import ToastProvider from '../components/ToastProvider';
import OSShell from '../components/adat/OSShell';
import './globals.css';
import '../components/adat/adat.css';
import '../components/adat/kit.css';

// Pile système — chargement instantané, zéro requête réseau au boot.
const interClassName = "font-sans antialiased";

export const metadata = {
  title: "Renov Habitat · CRM ADAT",
  description: "CRM Renov Habitat, propulsé par ADAT",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        {/* Écran ouvert dans une fenêtre du bureau ADAT : masquer sa barre de menus avant le premier affichage. */}
        <script dangerouslySetInnerHTML={{ __html: "if(self!==top)document.documentElement.classList.add('adat-embed')" }} />
      </head>
      <body className={interClassName}>
        <ReduxProvider>
          <ClientProvider>
            {children}
            <OSShell />
            <ToastProvider />
          </ClientProvider>
        </ReduxProvider>
      </body>
    </html>
  );
}
