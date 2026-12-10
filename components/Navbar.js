"use client";

import { Fragment, useState } from "react";
import { Menu, Transition } from "@headlessui/react";
import Link from "next/link";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faBars, faXmark } from "@fortawesome/free-solid-svg-icons";

import { logoutUser } from "../redux/reducers/authReducer";

export const Navbar = () => {
  const dispatch = useDispatch();
  const isAdmin = useSelector((state) => state.Auth.user?.role === "admin");
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navMenu = [
    { name: "Accueil", path: "/dashboard" },
    { name: "Planning", path: "/planning" },
    { name: "Chercher Clients", path: "/explorer" },
    { name: "Statistiques", path: "/statistics" },
    { name: "Carte", path: "/map", isNew: true },
  ];

  async function logout() {
    try {
      await axios.post("/api/auth/logout");
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      // vider l'utilisateur en mémoire, sinon la page de connexion renvoie au tableau de bord
      dispatch(logoutUser());
      router.replace("/");
    }
  }

  return (
    <nav className="bg-gradient-to-r from-[#7db86e] to-[#7db86e] font-garamond">
      <div className="container flex items-center justify-between py-4 px-6 lg:px-12">
        {/* Bouton menu mobile */}
        <div className="lg:hidden flex items-center">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="text-white focus:outline-none"
          >
            {mobileMenuOpen ? (
              <FontAwesomeIcon icon={faXmark} className="h-6 w-6" />
            ) : (
              <FontAwesomeIcon icon={faBars} className="h-6 w-6" />
            )}
          </button>
        </div>

        {/* Liens de navigation */}
        <div className="hidden lg:flex items-center space-x-4">
          {navMenu.map((item, index) => (
            <Link key={index} href={item.path}>
              <span className="text-lg text-white hover:text-yellow-100 cursor-pointer relative inline-flex items-center border-b-2 border-transparent hover:border-yellow-200/70 transition-colors pb-0.5">
                {item.name}
                {item.isNew && (
                  <span className="ml-1 px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-yellow-300 text-emerald-900 align-super leading-none">
                    NEW
                  </span>
                )}
              </span>
            </Link>
          ))}
        </div>

        {/* Logo */}
        <div className="flex items-center justify-center">
          <img src="/logo.png" alt="Logo" className="h-12" />
        </div>

        {/* Menu utilisateur */}
        <div className="hidden lg:flex items-center space-x-4">
          <Menu as="div" className="relative inline-block text-left z-50">
            <div>
              <Menu.Button className="w-9 h-9 rounded-full flex items-center justify-center">
                <img src="/avatar.png" className="w-9 h-9 rounded-full" alt="Avatar" />
              </Menu.Button>
            </div>
            <Transition
              as={Fragment}
              enter="transition ease-out duration-100"
              enterFrom="transform opacity-0 scale-95"
              enterTo="transform opacity-100 scale-100"
              leave="transition ease-in duration-75"
              leaveFrom="transform opacity-100 scale-100"
              leaveTo="transform opacity-0 scale-95"
            >
              <Menu.Items className="absolute right-0 mt-2 w-32 origin-top-right divide-y divide-gray-100 rounded-md shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none bg-green-500">
                <div className="px-1 py-1">
                  <Menu.Item>
                    {({ active }) => (
                      <Link
                        href="/account"
                        className={`${
                          active ? "bg-green-700" : ""
                        } group flex w-full items-center rounded-md px-2 py-1 text-white transition-colors text-sm font-semibold`}
                      >
                        Mon compte
                      </Link>
                    )}
                  </Menu.Item>
                  {isAdmin && (
                    <Menu.Item>
                      {({ active }) => (
                        <Link
                          href="/admin/utilisateurs"
                          className={`${
                            active ? "bg-green-700" : ""
                          } group flex w-full items-center rounded-md px-2 py-1 text-white transition-colors text-sm font-semibold`}
                        >
                          Utilisateurs
                        </Link>
                      )}
                    </Menu.Item>
                  )}
                  <Menu.Item>
                    {({ active }) => (
                      <button
                        onClick={logout}
                        className={`${
                          active ? "bg-green-700" : ""
                        } group flex w-full items-center rounded-md px-2 py-1 text-white transition-colors text-sm font-semibold`}
                      >
                        Se déconnecter
                      </button>
                    )}
                  </Menu.Item>
                </div>
              </Menu.Items>
            </Transition>
          </Menu>
        </div>
      </div>

      {/* Menu mobile */}
      <Transition
        show={mobileMenuOpen}
        enter="transition ease-out duration-200"
        enterFrom="transform opacity-0 scale-95"
        enterTo="transform opacity-100 scale-100"
        leave="transition ease-in duration-75"
        leaveFrom="transform opacity-100 scale-100"
        leaveTo="transform opacity-0 scale-95"
      >
        <div className="lg:hidden">
          <div className="flex flex-col items-center space-y-4 bg-green-500 py-4">
            {navMenu.map((item, index) => (
              <Link key={index} href={item.path}>
                <span className="text-lg text-white hover:text-gray-200 cursor-pointer inline-flex items-center">
                  {item.name}
                  {item.isNew && (
                    <span className="ml-1 px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-yellow-300 text-emerald-900 leading-none">
                      NEW
                    </span>
                  )}
                </span>
              </Link>
            ))}
            <div className="w-2/3 border-t border-white/30 pt-4 flex flex-col items-center space-y-3">
              <Link href="/account" className="text-white hover:text-gray-200">Mon compte</Link>
              {isAdmin && <Link href="/admin/utilisateurs" className="text-white hover:text-gray-200">Utilisateurs</Link>}
              <button onClick={logout} className="text-white hover:text-gray-200">Se déconnecter</button>
            </div>
          </div>
        </div>
      </Transition>
    </nav>
  );
};

export default Navbar;