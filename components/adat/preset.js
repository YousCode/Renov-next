// Préréglage ADAT « Renov Habitat » : charte, applis du bureau et du dock.
// Même rôle que les fichiers public/demos/presets/*.js du socle ADAT : une instance = un préréglage.
// Les applis pointent vers les écrans existants du CRM Renov (aucune route ni API nouvelle).

export const PRESET = {
  brand: "Renov Habitat",
  os: "ADAT",
  logo: "/logo.png",
  wallpaper: "/explore-bg.jpg",
  // Vert de la charte Renov (ancienne barre de navigation) et sa déclinaison lisible en texte.
  accent: "#7db86e",
  accentStrong: "#3f7a33",
};

// c : couleur de l'icône façon App Store. admin : visible pour les titulaires seulement (utils/titulaires.js).
// match : préfixes d'URL qui appartiennent à l'appli (pour le point « ouverte » du dock et le nom dans la barre).
export const APPS = [
  { id: "desktop", t: "Bureau", icon: "home", c: "#636366", path: "/dashboard", match: ["/dashboard"], dockOnly: true },
  { id: "planning", t: "Planning", icon: "planning", c: "#e0a800", path: "today", match: ["/dates/"] },
  { id: "clients", t: "Chercher clients", icon: "search", c: "#0a84ff", path: "/explorer", match: ["/explorer", "/search-client"] },
  { id: "ventes", t: "Toutes les ventes", icon: "sales", c: "#30a14e", path: "/all-sales", match: ["/all-sales", "/sales/", "/file/"] },
  { id: "stats", t: "Statistiques", icon: "dash", c: "#bf5af2", path: "/statistics", match: ["/statistics"] },
  { id: "carte", t: "Carte", icon: "map", c: "#0f8a9d", path: "/map", match: ["/map"] },
  { id: "compte", t: "Mon compte", icon: "contacts", c: "#8e8e93", path: "/account", match: ["/account"] },
  { id: "equipe", t: "Utilisateurs", icon: "team", c: "#5e5ce6", path: "/admin/utilisateurs", match: ["/admin"], admin: true },
];

// Date du jour au format AAAA-MM-JJ (même calcul que l'ancien tableau de bord pour le lien Planning).
export const todayISO = () => new Date().toISOString().split("T")[0];

export const appPath = (app) => (app.path === "today" ? `/dates/${todayISO()}` : app.path);

export const appForPath = (pathname = "") =>
  APPS.find((a) => a.match.some((m) => (m.endsWith("/") ? pathname.startsWith(m) : pathname === m || pathname.startsWith(m + "/"))));

export const visibleApps = (isAdmin) => APPS.filter((a) => !a.admin || isAdmin);
