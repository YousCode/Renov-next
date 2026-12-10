"use client";

// Barre de navigation du CRM : désormais la barre de menus ADAT (components/adat/MenuBar.js).
// Les écrans qui importent Navbar (planning, toutes les ventes, statistiques, carte…) restent inchangés :
// seule la barre du haut change, leurs tableaux gardent exactement leur design.
import MenuBar from "./adat/MenuBar";

export const Navbar = () => <MenuBar />;

export default Navbar;
