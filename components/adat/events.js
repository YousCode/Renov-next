// Ouverture de la palette ⌘K depuis n'importe quel composant (barre de menus, bureau, raccourci clavier).
export const PALETTE_EVENT = "adat:palette";
export const openPalette = () => window.dispatchEvent(new Event(PALETTE_EVENT));

// Choix du fond d'écran, depuis le bureau, la barre de menus ou la palette.
export const WALL_EVENT = "adat:fond";
export const openWallpaper = () => window.dispatchEvent(new Event(WALL_EVENT));

// Un écran ouvert dans une fenêtre du bureau tourne dans un cadre : il parle au bureau par messages.
export const isEmbedded = () => typeof window !== "undefined" && window.self !== window.top;
export const tellDesk = (type, data = {}) => window.parent.postMessage({ adat: type, ...data }, window.location.origin);

// Profondeur de navigation dans la fenêtre : « Retour » depuis le premier écran ferme la fenêtre
// (sans cela, le navigateur ferait reculer tout le bureau).
let depth = 0;
let backing = false;
export const notePath = () => { if (backing) { backing = false; depth = Math.max(1, depth - 1); } else depth += 1; };
export const goBack = (router) => {
  if (!isEmbedded()) return router.back();
  if (depth <= 1) return tellDesk("close");
  backing = true;
  router.back();
};
