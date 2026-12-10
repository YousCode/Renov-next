// Ouverture de la palette ⌘K depuis n'importe quel composant (barre de menus, bureau, raccourci clavier).
export const PALETTE_EVENT = "adat:palette";
export const openPalette = () => window.dispatchEvent(new Event(PALETTE_EVENT));
