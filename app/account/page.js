"use client";
import React, { useState } from "react";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import API from "@/services/api";
import Navbar from "@/components/Navbar";
import { Button, Card, Field, FormSkeleton, Page } from "@/components/adat/ui";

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
      toast.error(error?.data?.code === "NAME_RESERVED" ? "Ce nom sert à reconnaître le titulaire du CRM : il ne peut pas être changé ici" : "Erreur lors de la mise à jour du compte");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <form className="adat-form" onSubmit={handleSubmit}>
        <Field label="Nom">
          <input
            type="text"
            name="name"
            value={values.name}
            onChange={handleChange}
            className="adat-inp"
            placeholder="Entrez votre nom"
            autoComplete="name"
          />
        </Field>

        <Field label="Email" hint="L'email ne peut pas être modifié.">
          <input type="email" name="email" value={values.email} readOnly className="adat-inp" />
        </Field>

        <Field label="Mot de passe" hint="8 caractères minimum, avec une majuscule, une minuscule et un chiffre.">
          <input
            type="password"
            name="password"
            value={values.password}
            onChange={handleChange}
            className="adat-inp"
            placeholder="Entrez votre mot de passe"
            autoComplete="new-password"
            required
          />
        </Field>

        <Field label="Confirmez votre mot de passe">
          <input
            type="password"
            name="confirmPassword"
            value={values.confirmPassword}
            onChange={handleChange}
            className="adat-inp"
            placeholder="Confirmez votre mot de passe"
            autoComplete="new-password"
            required
          />
        </Field>

        <div className="all flex justify-end">
          <Button type="submit" variant="pri" disabled={saving}>
            {saving ? "Mise à jour…" : "Mettre à jour votre compte"}
          </Button>
        </div>
      </form>
    </Card>
  );
}

const AccountPage = () => {
  const user = useSelector((state) => state.Auth.user);

  return (
    <>
      <Navbar />
      <Page width="narrow" title="Mon compte">
        {user ? <AccountForm key={user._id} user={user} /> : <FormSkeleton cards={1} fields={4} />}
      </Page>
    </>
  );
};

export default AccountPage;
