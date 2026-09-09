"use client";
import React, { useState } from "react";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import API from "@/services/api";
import Navbar from "@/components/Navbar";

const inputClass =
  "bg-app-card-secondary border-transparent rounded w-full text-sm font-bold text-black placeholder:text-details-secondary px-4 h-11";
const labelClass = "text-xxs font-bold text-details-secondary block";

// Le formulaire est monté avec `key={user._id}` : il s'initialise depuis l'utilisateur
// courant sans effet de synchronisation, et se réinitialise si l'utilisateur change.
function AccountForm({ user }) {
  const [values, setValues] = useState({
    name: user.name || "",
    email: user.email || "",
    language: user.language || "",
    password: "",
    confirmPassword: "",
  });
  const [saving, setSaving] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!values.password || !values.confirmPassword) {
      toast.error("Les champs de mot de passe ne peuvent pas être vides");
      return;
    }
    if (values.password !== values.confirmPassword) {
      toast.error("Les mots de passe ne correspondent pas");
      return;
    }

    setSaving(true);
    try {
      const { name, language, password } = values;
      const response = await API.put(`/api/auth/${user._id}`, { name, language, password });
      if (response.data.ok) {
        toast.success("Votre compte a bien été mis à jour");
        setValues((prev) => ({ ...prev, password: "", confirmPassword: "" }));
      } else {
        toast.error("Échec de la mise à jour du compte");
      }
    } catch (error) {
      toast.error("Erreur lors de la mise à jour du compte");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="relative">
      <h2 className="text-2xl font-bold text-white mb-4">Mon compte</h2>
      <form className="grid grid-cols-2 gap-x-2.5 gap-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1">
          <label className={labelClass} htmlFor="name">Nom</label>
          <input
            id="name"
            type="text"
            name="name"
            value={values.name}
            onChange={handleChange}
            className={inputClass}
            placeholder="Entrez votre nom"
          />
        </div>

        <div className="space-y-1">
          <label className={labelClass} htmlFor="email">Email</label>
          <input id="email" type="email" name="email" value={values.email} readOnly className={inputClass} />
        </div>

        <div className="space-y-1">
          <label className={labelClass} htmlFor="password">Mot de passe</label>
          <input
            id="password"
            type="password"
            name="password"
            value={values.password}
            onChange={handleChange}
            className={inputClass}
            placeholder="Entrez votre mot de passe"
            autoComplete="new-password"
            required
          />
        </div>

        <div className="space-y-1">
          <label className={labelClass} htmlFor="confirmPassword">Confirmez votre mot de passe</label>
          <input
            id="confirmPassword"
            type="password"
            name="confirmPassword"
            value={values.confirmPassword}
            onChange={handleChange}
            className={inputClass}
            placeholder="Confirmez votre mot de passe"
            autoComplete="new-password"
            required
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-1/3 col-span-2 text-white font-bold rounded bg-[#4119B5] py-3 px-4 disabled:opacity-60"
        >
          {saving ? "Mise à jour…" : "Mettre à jour votre compte"}
        </button>
      </form>
    </section>
  );
}

const AccountPage = () => {
  const user = useSelector((state) => state.Auth.user);

  if (!user) return <div>Loading...</div>;

  return (
    <div>
      <Navbar />
      <div className="p-6 max-w-5xl w-full mx-auto rounded-lg">
        <AccountForm key={user._id} user={user} />
      </div>
    </div>
  );
};

export default AccountPage;
