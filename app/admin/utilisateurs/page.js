"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { AppShell, Page, PageHeader, LoadingState, Notice, initials } from "@/components/ui";
import API from "@/services/api";
import { validatePassword } from "@/utils/validatePassword";

const PASSWORD_RULE = "8 caractères minimum, avec une majuscule, une minuscule et un chiffre";
const inputClass = "rh-input";

function formatDate(value) {
  if (!value) return "Jamais";
  const d = new Date(value);
  return isNaN(d) ? "—" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Une ligne = un utilisateur : nouveau mot de passe + rôle
function UserRow({ user, onUpdated }) {
  const [password, setPassword] = useState("");
  const [role, setRole] = useState(user.role);
  const [busy, setBusy] = useState(false);

  const save = async (payload, successMessage) => {
    setBusy(true);
    try {
      const { data } = await API.put(`/api/auth/${user._id}`, payload);
      if (!data.ok) throw new Error(data.code);
      toast.success(successMessage);
      onUpdated(data.data);
      return true;
    } catch (err) {
      toast.error(`Échec : ${err?.data?.code || err.message || "erreur"}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    if (!validatePassword(password)) return toast.error(`Mot de passe invalide : ${PASSWORD_RULE}`);
    if (await save({ password }, `Mot de passe de ${user.name || user.email} mis à jour`)) setPassword("");
  };

  const changeRole = async (e) => {
    const next = e.target.value;
    setRole(next);
    if (!(await save({ role: next }, `Rôle de ${user.name || user.email} : ${next}`))) setRole(user.role);
  };

  return (
    <tr className="border-b border-rh-line/70 last:border-0 hover:bg-rh-canvas/60 transition-colors">
      <td className="px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-8 h-8 shrink-0 rounded-full bg-rh-leaf-soft text-rh-forest grid place-items-center text-[12px] font-semibold">{initials(user.name, user.email)}</span>
          <div className="min-w-0">
            <p className="font-medium text-rh-ink truncate">{user.name || "Sans nom"}</p>
            <p className="text-[12px] text-rh-muted truncate">{user.email}</p>
          </div>
        </div>
      </td>
      <td className="px-4 py-3 w-48">
        <select value={role} onChange={changeRole} disabled={busy} aria-label={`Rôle de ${user.name || user.email}`} className={inputClass}>
          <option value="normal">Utilisateur</option>
          <option value="admin">Administrateur</option>
        </select>
      </td>
      <td className="px-4 py-3 text-rh-muted whitespace-nowrap rh-num">{formatDate(user.last_login_at)}</td>
      <td className="px-4 py-3">
        <form onSubmit={resetPassword} className="flex gap-2 min-w-[280px]">
          <input
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nouveau mot de passe"
            aria-label={`Nouveau mot de passe pour ${user.name || user.email}`}
            className={inputClass}
            autoComplete="off"
          />
          <button type="submit" disabled={busy || !password} className="rh-btn rh-btn-ghost">
            Définir
          </button>
        </form>
      </td>
    </tr>
  );
}

// Création d'un compte (réservée aux admins côté API)
function CreateUserForm({ onCreated }) {
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const onChange = (e) => setValues((v) => ({ ...v, [e.target.name]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!validatePassword(values.password)) return toast.error(`Mot de passe invalide : ${PASSWORD_RULE}`);
    setBusy(true);
    try {
      const { data } = await API.post("/api/auth/signup", { ...values, workspace_id: "renov" });
      if (!data.ok) throw new Error(data.code);
      toast.success(`Compte créé pour ${values.email}`);
      onCreated(data.user);
      setValues({ name: "", email: "", password: "" });
    } catch (err) {
      const code = err?.data?.code || err.message;
      toast.error(code === "USER_ALREADY_REGISTERED" ? "Cet email a déjà un compte" : `Échec : ${code}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rh-card p-5 mb-6">
      <h2 className="rh-h2 mb-4">Ajouter un utilisateur</h2>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_1.2fr_1fr_auto] gap-3">
      <input name="name" value={values.name} onChange={onChange} placeholder="Nom" aria-label="Nom" className={inputClass} required />
      <input name="email" type="email" value={values.email} onChange={onChange} placeholder="Email" aria-label="Email" className={inputClass} required />
      <input name="password" type="text" value={values.password} onChange={onChange} placeholder="Mot de passe" aria-label="Mot de passe" className={inputClass} autoComplete="off" required />
      <button type="submit" disabled={busy} className="rh-btn rh-btn-primary">
        Créer le compte
      </button>
      </div>
      <p className="text-[12px] text-rh-muted mt-2.5">Mot de passe : {PASSWORD_RULE}.</p>
    </form>
  );
}

export default function AdminUsersPage() {
  const me = useSelector((state) => state.Auth.user);
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (me?.role !== "admin") return;
    let cancelled = false;
    API.get("/api/users")
      .then(({ data }) => { if (!cancelled) setUsers(data.data || []); })
      .catch((err) => { if (!cancelled) setError(err?.data?.message || "Impossible de charger les utilisateurs"); });
    return () => { cancelled = true; };
  }, [me]);

  const upsert = (u) => setUsers((list) => {
    const exists = list.some((x) => x._id === u._id);
    return exists ? list.map((x) => (x._id === u._id ? { ...x, ...u } : x)) : [...list, u];
  });

  let body;
  if (!me) body = <LoadingState />;
  else if (me.role !== "admin") body = <Notice tone="danger" title="Accès réservé aux administrateurs">Demandez à un administrateur de modifier votre rôle si vous avez besoin de cette page.</Notice>;
  else if (error) body = <Notice tone="danger" title="La liste des utilisateurs n'a pas pu être chargée">{error}</Notice>;
  else if (!users) body = <LoadingState label="Chargement des utilisateurs…" />;
  else body = (
    <>
      <CreateUserForm onCreated={upsert} />
      <div className="rh-card overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-[12px] text-rh-muted border-b border-rh-line bg-rh-canvas/60">
            <tr>
              <th className="px-4 py-3 font-medium">Utilisateur</th>
              <th className="px-4 py-3 font-medium">Rôle</th>
              <th className="px-4 py-3 font-medium">Dernière connexion</th>
              <th className="px-4 py-3 font-medium">Nouveau mot de passe</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => <UserRow key={u._id} user={u} onUpdated={upsert} />)}
          </tbody>
        </table>
      </div>
    </>
  );

  return (
    <AppShell>
      <Page>
        <PageHeader
          title="Utilisateurs"
          subtitle={users ? `${users.length} compte${users.length > 1 ? "s" : ""} ayant accès au CRM` : "Comptes ayant accès au CRM"}
        />
        {body}
      </Page>
    </AppShell>
  );
}
