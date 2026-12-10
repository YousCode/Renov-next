"use client";

import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import Navbar from "@/components/Navbar";
import API from "@/services/api";
import { validatePassword } from "@/utils/validatePassword";

const PASSWORD_RULE = "8 caractères minimum, avec une majuscule, une minuscule et un chiffre";
const inputClass = "bg-white border border-gray-300 rounded px-3 h-10 text-sm text-black w-full";
const ROLE_LABELS = { admin: "Administrateur", normal: "Commercial", lecture: "Lecture seule" };

const fmtDate = (value, withTime = false) => {
  if (!value) return "jamais";
  const d = new Date(value);
  if (isNaN(d)) return "—";
  return d.toLocaleString("fr-FR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
};

const errMsg = (err) => err?.data?.code || err?.data?.message || err?.message || "erreur";

const confirm = (title, text, confirmButtonText = "Confirmer", danger = false) =>
  Swal.fire({
    title, text, icon: "warning", showCancelButton: true, confirmButtonText,
    cancelButtonText: "Annuler", confirmButtonColor: danger ? "#d33" : "#2da58d",
  }).then((r) => r.isConfirmed);

// ─── Utilisateurs ──────────────────────────────────────────────────────
function UserRow({ user, me, onUpdated }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const isMe = me._id === user._id;
  const disabled = user.status === "REFUSED";

  const save = async (payload, successMessage) => {
    setBusy(true);
    try {
      const { data } = await API.put(`/api/auth/${user._id}`, payload);
      if (!data.ok) throw new Error(data.code);
      toast.success(successMessage);
      onUpdated(data.data);
      return true;
    } catch (err) {
      toast.error(`Échec : ${errMsg(err)}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const who = user.name || user.email;

  const resetPassword = async (e) => {
    e.preventDefault();
    if (!validatePassword(password)) return toast.error(`Mot de passe invalide : ${PASSWORD_RULE}`);
    if (await save({ password }, `Mot de passe de ${who} mis à jour (ses sessions sont fermées)`)) setPassword("");
  };

  const changeRole = async (e) => {
    const next = e.target.value;
    if (!(await confirm(`Passer ${who} en « ${ROLE_LABELS[next]} » ?`, "Ses sessions ouvertes seront fermées."))) return;
    await save({ role: next }, `Rôle de ${who} : ${ROLE_LABELS[next]}`);
  };

  const toggleStatus = async () => {
    const next = disabled ? "ACCEPTED" : "REFUSED";
    const ok = await confirm(
      disabled ? `Réactiver le compte de ${who} ?` : `Désactiver le compte de ${who} ?`,
      disabled ? "Il pourra de nouveau se connecter." : "Il sera déconnecté immédiatement et ne pourra plus se connecter.",
      disabled ? "Réactiver" : "Désactiver",
      !disabled,
    );
    if (ok) await save({ status: next }, disabled ? `${who} réactivé` : `${who} désactivé`);
  };

  const resetMfa = async () => {
    if (await confirm(`Réinitialiser le code admin de ${who} ?`, "À sa prochaine connexion, il choisira un nouveau code de 4 à 6 chiffres.", "Réinitialiser", true)) {
      await save({ mfa_reset: true }, `Code admin de ${who} réinitialisé`);
    }
  };

  const logoutAll = async () => {
    if (await confirm(`Déconnecter ${who} de tous ses appareils ?`)) {
      await save({ logout_all: true }, `${who} déconnecté partout`);
    }
  };

  return (
    <tr className={`border-b border-gray-200 hover:bg-gray-50 align-top ${disabled ? "opacity-60" : ""}`}>
      <td className="px-3 py-2">
        <div className="font-semibold">{user.name || "—"}{isMe && <span className="ml-1 text-xs text-gray-500">(vous)</span>}</div>
        <div className="text-gray-600 text-xs">{user.email}</div>
        {disabled && <span className="inline-block mt-1 text-[11px] font-semibold text-red-700 bg-red-100 rounded px-1.5">désactivé</span>}
      </td>
      <td className="px-3 py-2">
        <select value={user.role} onChange={changeRole} disabled={busy || isMe} className={inputClass}>
          {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </td>
      <td className="px-3 py-2 text-xs">
        {user.role === "admin"
          ? (user.mfa_enabled
              ? <span className="text-green-700 font-semibold">Code admin créé</span>
              : <span className="text-amber-700 font-semibold">Code à créer</span>)
          : <span className="text-gray-500">—</span>}
      </td>
      <td className="px-3 py-2 text-gray-500 whitespace-nowrap text-xs">{fmtDate(user.last_login_at, true)}</td>
      <td className="px-3 py-2">
        <form onSubmit={resetPassword} className="flex gap-2">
          <input type="text" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="Nouveau mot de passe" className={inputClass} autoComplete="off" />
          <button type="submit" disabled={busy || !password}
            className="px-3 h-10 rounded bg-[#4119B5] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-50">
            Définir
          </button>
        </form>
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-col gap-1 text-xs">
          <button onClick={logoutAll} disabled={busy} className="text-left text-blue-700 hover:underline">Déconnecter partout</button>
          {user.role === "admin" && user.mfa_enabled && (
            <button onClick={resetMfa} disabled={busy} className="text-left text-amber-700 hover:underline">Réinitialiser le code admin</button>
          )}
          {!isMe && (
            <button onClick={toggleStatus} disabled={busy} className={`text-left hover:underline ${disabled ? "text-green-700" : "text-red-700"}`}>
              {disabled ? "Réactiver le compte" : "Désactiver le compte"}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

function CreateUserForm({ onCreated }) {
  const [values, setValues] = useState({ name: "", email: "", password: "", role: "normal" });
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
      setValues({ name: "", email: "", password: "", role: "normal" });
    } catch (err) {
      const code = errMsg(err);
      toast.error(code === "USER_ALREADY_REGISTERED" ? "Cet email a déjà un compte" : `Échec : ${code}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-5 gap-2 bg-white rounded-lg p-4 shadow mb-6">
      <input name="name" value={values.name} onChange={onChange} placeholder="Nom" className={inputClass} required />
      <input name="email" type="email" value={values.email} onChange={onChange} placeholder="Email" className={inputClass} required />
      <input name="password" type="text" value={values.password} onChange={onChange} placeholder="Mot de passe" className={inputClass} autoComplete="off" required />
      <select name="role" value={values.role} onChange={onChange} className={inputClass}>
        {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button type="submit" disabled={busy} className="h-10 rounded bg-green-600 text-white font-semibold disabled:opacity-50">
        Créer le compte
      </button>
      <p className="md:col-span-5 text-xs text-gray-500">
        Mot de passe : {PASSWORD_RULE}. Les administrateurs choisiront en plus un code de 4 à 6 chiffres à leur première connexion.
      </p>
    </form>
  );
}

function UsersTab({ me }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/users")
      .then(({ data }) => { if (!cancelled) setUsers(data.data || []); })
      .catch((err) => { if (!cancelled) setError(errMsg(err)); });
    return () => { cancelled = true; };
  }, []);

  const upsert = (u) => setUsers((list) => {
    const exists = list.some((x) => x._id === u._id);
    return exists ? list.map((x) => (x._id === u._id ? { ...x, ...u } : x)) : [...list, u];
  });

  if (error) return <p className="text-red-600">Impossible de charger les utilisateurs : {error}</p>;
  if (!users) return <p className="text-gray-600">Chargement des utilisateurs…</p>;

  return (
    <>
      <CreateUserForm onCreated={upsert} />
      <div className="overflow-x-auto bg-white rounded-lg shadow">
        <table className="w-full text-sm text-left text-gray-900">
          <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
            <tr>
              <th className="px-3 py-2">Utilisateur</th>
              <th className="px-3 py-2">Rôle</th>
              <th className="px-3 py-2">Sécurité</th>
              <th className="px-3 py-2">Dernière connexion</th>
              <th className="px-3 py-2">Réinitialiser le mot de passe</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => <UserRow key={u._id} user={u} me={me} onUpdated={upsert} />)}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Commercial : consulte et modifie le planning et les ventes. Lecture seule : consulte sans rien pouvoir modifier.
      </p>
    </>
  );
}

// ─── Corbeille ─────────────────────────────────────────────────────────
function TrashTab() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/ventes/corbeille")
      .then(({ data }) => { if (!cancelled) setItems(data.data || []); })
      .catch((err) => { if (!cancelled) setError(errMsg(err)); });
    return () => { cancelled = true; };
  }, [version]);

  const act = async (v, action) => {
    const label = v["NOM DU CLIENT"] || "cette vente";
    if (action === "purge" && !(await confirm(`Supprimer définitivement ${label} ?`, "Cette action est irréversible.", "Supprimer", true))) return;
    try {
      await API.post("/api/ventes/corbeille", { id: v._id, action });
      toast.success(action === "restore" ? `${label} restaurée` : `${label} supprimée définitivement`);
      setVersion((n) => n + 1);
    } catch (err) {
      toast.error(`Échec : ${errMsg(err)}`);
    }
  };

  if (error) return <p className="text-red-600">{error}</p>;
  if (!items) return <p className="text-gray-600">Chargement…</p>;
  if (!items.length) return <p className="text-gray-600 bg-white rounded-lg shadow p-4">La corbeille est vide.</p>;

  return (
    <div className="overflow-x-auto bg-white rounded-lg shadow">
      <table className="w-full text-sm text-left text-gray-900">
        <thead className="bg-gray-100 text-gray-600 uppercase text-xs">
          <tr>
            <th className="px-3 py-2">Client</th>
            <th className="px-3 py-2">BC</th>
            <th className="px-3 py-2">Date de vente</th>
            <th className="px-3 py-2">Supprimée le</th>
            <th className="px-3 py-2">Par</th>
            <th className="px-3 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {items.map((v) => (
            <tr key={v._id} className="border-b border-gray-200">
              <td className="px-3 py-2 font-semibold">{v["NOM DU CLIENT"]}</td>
              <td className="px-3 py-2">{v["NUMERO BC"]}</td>
              <td className="px-3 py-2">{fmtDate(v["DATE DE VENTE"])}</td>
              <td className="px-3 py-2">{fmtDate(v.deletedAt, true)}</td>
              <td className="px-3 py-2">{v.deletedBy?.name || v.deletedBy?.email || "—"}</td>
              <td className="px-3 py-2 whitespace-nowrap text-right">
                <button onClick={() => act(v, "restore")} className="px-3 py-1 rounded bg-green-600 text-white text-xs font-semibold mr-2">Restaurer</button>
                <button onClick={() => act(v, "purge")} className="px-3 py-1 rounded bg-red-600 text-white text-xs font-semibold">Supprimer définitivement</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Journal ───────────────────────────────────────────────────────────
const ACTIONS = { create: "Création", update: "Modification", delete: "Mise à la corbeille", restore: "Restauration", purge: "Suppression définitive" };
const showVal = (v) => {
  if (v === null || v === undefined || v === "") return "∅";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDate(v, true);
  return String(v);
};

function JournalTab() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => API.get("/api/journal?limit=200"), []);

  useEffect(() => {
    let cancelled = false;
    load()
      .then(({ data }) => { if (!cancelled) setItems(data.data || []); })
      .catch((err) => { if (!cancelled) setError(errMsg(err)); });
    return () => { cancelled = true; };
  }, [load]);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!items) return <p className="text-gray-600">Chargement…</p>;
  if (!items.length) return <p className="text-gray-600 bg-white rounded-lg shadow p-4">Aucune action enregistrée pour l&apos;instant.</p>;

  return (
    <ul className="bg-white rounded-lg shadow divide-y divide-gray-100 text-sm text-gray-900">
      {items.map((e) => (
        <li key={e._id} className="px-4 py-3">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-gray-500 text-xs whitespace-nowrap">{fmtDate(e.at, true)}</span>
            <span className="font-semibold">{e.userName || "?"}</span>
            <span>{ACTIONS[e.action] || e.action}</span>
            <span className="text-gray-500">{e.type === "utilisateur" ? "du compte" : "de la vente"}</span>
            <span className="font-medium">{e.label}</span>
          </div>
          {e.changes?.length > 0 && (
            <ul className="mt-1 ml-4 text-xs text-gray-600 space-y-0.5">
              {e.changes.slice(0, 12).map((c, i) => (
                <li key={i}><span className="font-semibold">{c.field}</span> : {showVal(c.before)} → {showVal(c.after)}</li>
              ))}
              {e.changes.length > 12 && <li>… et {e.changes.length - 12} autre(s)</li>}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────
const TABS = { users: "Utilisateurs", trash: "Corbeille", journal: "Journal des actions" };

export default function AdminUsersPage() {
  const me = useSelector((state) => state.Auth.user);
  const [tab, setTab] = useState("users");

  let body;
  if (!me) body = <p className="text-gray-600">Chargement…</p>;
  else if (me.role !== "admin") body = <p className="text-red-600 font-semibold">Accès réservé aux administrateurs.</p>;
  else body = (
    <>
      <div className="flex gap-2 mb-4">
        {Object.entries(TABS).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === k ? "bg-[#2da58d] text-white" : "bg-white text-gray-700 shadow"}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === "users" && <UsersTab me={me} />}
      {tab === "trash" && <TrashTab />}
      {tab === "journal" && <JournalTab />}
    </>
  );

  return (
    <div className="min-h-screen bg-gray-100">
      <Navbar />
      <div className="p-6 max-w-6xl w-full mx-auto">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">Administration</h2>
        {body}
      </div>
    </div>
  );
}
