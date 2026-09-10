"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Navbar from "@/components/Navbar";
import API from "@/services/api";
import { validatePassword } from "@/utils/validatePassword";

const PASSWORD_RULE = "8 caractères minimum, avec une majuscule, une minuscule et un chiffre";
const inputClass = "bg-white border border-gray-300 rounded px-3 h-10 text-sm text-black w-full";

function formatDate(value) {
  if (!value) return "jamais";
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
    <tr className="border-b border-gray-200 hover:bg-gray-50">
      <td className="px-3 py-2 font-semibold">{user.name || "—"}</td>
      <td className="px-3 py-2 text-gray-700">{user.email}</td>
      <td className="px-3 py-2">
        <select value={role} onChange={changeRole} disabled={busy} className={inputClass}>
          <option value="normal">normal</option>
          <option value="admin">admin</option>
        </select>
      </td>
      <td className="px-3 py-2 text-gray-500 whitespace-nowrap">{formatDate(user.last_login_at)}</td>
      <td className="px-3 py-2">
        <form onSubmit={resetPassword} className="flex gap-2">
          <input
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nouveau mot de passe"
            className={inputClass}
            autoComplete="off"
          />
          <button type="submit" disabled={busy || !password} className="px-3 h-10 rounded bg-[#4119B5] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-50">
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
    <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-4 gap-2 bg-white rounded-lg p-4 shadow mb-6">
      <input name="name" value={values.name} onChange={onChange} placeholder="Nom" className={inputClass} required />
      <input name="email" type="email" value={values.email} onChange={onChange} placeholder="Email" className={inputClass} required />
      <input name="password" type="text" value={values.password} onChange={onChange} placeholder="Mot de passe" className={inputClass} autoComplete="off" required />
      <button type="submit" disabled={busy} className="h-10 rounded bg-green-600 text-white font-semibold disabled:opacity-50">
        Créer le compte
      </button>
      <p className="md:col-span-4 text-xs text-gray-500">Mot de passe : {PASSWORD_RULE}.</p>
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
  if (!me) body = <p className="text-white">Chargement…</p>;
  else if (me.role !== "admin") body = <p className="text-red-300 font-semibold">Accès réservé aux administrateurs.</p>;
  else if (error) body = <p className="text-red-300">{error}</p>;
  else if (!users) body = <p className="text-white">Chargement des utilisateurs…</p>;
  else body = (
    <>
      <CreateUserForm onCreated={upsert} />
      <div className="overflow-x-auto bg-white rounded-lg shadow">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
            <tr>
              <th className="px-3 py-2">Nom</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Rôle</th>
              <th className="px-3 py-2">Dernière connexion</th>
              <th className="px-3 py-2">Réinitialiser le mot de passe</th>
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
    <div>
      <Navbar />
      <div className="p-6 max-w-6xl w-full mx-auto">
        <h2 className="text-2xl font-bold text-white mb-4">Utilisateurs</h2>
        {body}
      </div>
    </div>
  );
}
