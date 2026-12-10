"use client";
import React, { useState } from "react";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import API from "@/services/api";
import { AppShell, Page, PageHeader, LoadingState, initials } from "@/components/ui";

const inputClass = "rh-input h-11";
const labelClass = "rh-label";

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
    <section className="rh-card overflow-hidden">
      <div className="flex items-center gap-4 px-6 py-5 border-b border-rh-line/70 bg-rh-leaf-soft/40">
        <span className="w-12 h-12 rounded-full bg-rh-forest text-white grid place-items-center font-semibold">
          {initials(user.name, user.email)}
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-semibold truncate">{user.name || "Sans nom"}</p>
          <p className="text-[13px] text-rh-muted truncate">
            {user.email}{user.role === "admin" ? " (administrateur)" : ""}
          </p>
        </div>
      </div>
      <form className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5 p-6" onSubmit={handleSubmit}>
        <div>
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

        <div>
          <label className={labelClass} htmlFor="email">Email</label>
          <input id="email" type="email" name="email" value={values.email} readOnly className={inputClass} />
          <p className="text-[12px] text-rh-muted mt-1.5">L&apos;email ne peut pas être modifié ici.</p>
        </div>

        <div>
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

        <div>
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

        <div className="sm:col-span-2 flex items-center justify-between gap-4 pt-5 mt-1 border-t border-rh-line/70">
          <p className="text-[12px] text-rh-muted">Saisissez un mot de passe pour enregistrer vos modifications.</p>
          <button type="submit" disabled={saving} className="rh-btn rh-btn-primary h-11 px-5 shrink-0">
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </section>
  );
}

const AccountPage = () => {
  const user = useSelector((state) => state.Auth.user);

  return (
    <AppShell>
      <Page size="narrow">
        <PageHeader title="Mon compte" subtitle="Votre nom et votre mot de passe de connexion." />
        {user ? <AccountForm key={user._id} user={user} /> : <LoadingState />}
      </Page>
    </AppShell>
  );
};

export default AccountPage;
