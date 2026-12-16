// components/ClientProvider.js

"use client";

import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { useRouter } from "next/navigation";
import { logoutUser, setUser } from "../redux/reducers/authReducer";
import axios from "axios";

const ClientProvider = ({ children }) => {
  const dispatch = useDispatch();
  const router = useRouter();

  useEffect(() => {
    const checkAuth = async ({ initial }) => {
      try {
        const response = await axios.get("/api/auth/me");
        if (initial && response.data.ok) {
          const { _id, email, name, language, role, canManage } = response.data.user;
          dispatch(setUser({ _id, email, name, language, role, canManage }));
        }
      } catch (error) {
        if (error?.response?.status === 401) {
          // Session absente, expirée ou invalide : l'API refuse désormais toutes les
          // données (401). On renvoie vers la connexion au lieu d'afficher des pages vides.
          // L'utilisateur est vidé d'abord, sinon l'écran de connexion renvoie aussitôt vers le bureau.
          dispatch(logoutUser());
          if (window.location.pathname !== "/") router.replace("/");
        } else {
          console.error("Failed to check auth:", error);
        }
      }
    };

    checkAuth({ initial: true });
    // Retour sur l'onglet : si le compte a été supprimé entre-temps, revenir à la connexion.
    const onVisible = () => document.visibilityState === "visible" && checkAuth({ initial: false });
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [dispatch, router]);

  return children;
};

export default ClientProvider;
