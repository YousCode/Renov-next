// components/ClientProvider.js

"use client";

import { useEffect } from "react";
import { useDispatch } from "react-redux";
import { useRouter } from "next/navigation";
import { setUser } from "../redux/reducers/authReducer";
import axios from "axios";

const ClientProvider = ({ children }) => {
  const dispatch = useDispatch();
  const router = useRouter();

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get("/api/auth/me");
        if (response.data.ok) {
          // setUser ne garde que les champs utiles (dont rôle, code admin, dernière connexion)
          dispatch(setUser(response.data.user));
        }
      } catch (error) {
        if (error?.response?.status === 401) {
          // Session absente, expirée ou invalide : l'API refuse désormais toutes les
          // données (401). On renvoie vers la connexion au lieu d'afficher des pages vides.
          if (window.location.pathname !== "/") router.replace("/");
        } else {
          console.error("Failed to check auth:", error);
        }
      }
    };

    checkAuth();
  }, [dispatch, router]);

  return children;
};

export default ClientProvider;
