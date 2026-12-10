// app/layout.js

import ReduxProvider from './ReduxProvider';
import ClientProvider from '../components/ClientProvider';
import ToastProvider from '../components/ToastProvider';
import OSShell from '../components/adat/OSShell';
import './globals.css';
import '../components/adat/adat.css';

// Pile système — chargement instantané, zéro requête réseau au boot.
const interClassName = "font-sans antialiased";

export const metadata = {
  title: "Renov Habitat · CRM ADAT",
  description: "CRM Renov Habitat, propulsé par ADAT",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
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
