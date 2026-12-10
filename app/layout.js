// app/layout.js

import { GeistSans } from "geist/font/sans";
import "@fontsource/instrument-serif/400.css";
import ReduxProvider from './ReduxProvider';
import ClientProvider from '../components/ClientProvider';
import ToastProvider from '../components/ToastProvider';
import './globals.css';

// Polices auto-hébergées (aucune requête externe) exposées en variables CSS :
// elles ne s'appliquent qu'aux écrans refondus (classe font-ui), le tableau
// All sales et le planning gardent leur typographie d'origine.
const bodyClassName = "font-sans antialiased";

export const metadata = {
  title: "Renov Habitat",
  description: "CRM interne Renove Habitat",
};

export const viewport = {
  themeColor: "#004225",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={GeistSans.variable}>
      <body className={bodyClassName}>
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
