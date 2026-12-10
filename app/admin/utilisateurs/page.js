"use client";

import { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import Navbar from "@/components/Navbar";
import { Page, PageHeader } from "@/components/ui";
import API from "@/services/api";
import { validatePassword } from "@/utils/validatePassword";

const PASSWORD_RULE = "8 caractères minimum, avec une majuscule, une minuscule et un chiffre";
const inputClass = "field";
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
    cancelButtonText: "Annuler", confirmButtonColor: danger ? "#b3261e" : "#3f7a3a",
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

  const [open, setOpen] = useState(false);
  const initials = (user.name || user.email).trim().charAt(0).toUpperCase();

  return (
    <li className={`px-4 py-3.5 ${disabled ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span className="w-10 h-11 shrink-0 rounded-t-[20px] rounded-b-md border border-line grid place-items-center font-display text-lg text-accent">{initials}</span>
        <div className="min-w-0 flex-1 basis-48">
          <div className="font-medium truncate">
            {user.name || "—"}{isMe && <span className="ml-1.5 text-[12px] text-ink-3">(vous)</span>}
            {disabled && <span className="ml-2 chip" style={{ color: "var(--bad)" }}>désactivé</span>}
          </div>
          <div className="text-[12.5px] text-ink-3 truncate">
            {user.email} · dernière connexion {fmtDate(user.last_login_at, true)}
          </div>
        </div>
        {user.role === "admin" && (
          <span className="text-[12px]" style={{ color: user.mfa_enabled ? "var(--ok)" : "var(--warn)" }}>
            {user.mfa_enabled ? "Code admin créé" : "Code à créer"}
          </span>
        )}
        <select value={user.role} onChange={changeRole} disabled={busy || isMe} className="field !w-auto !min-h-[38px] !py-1.5 cursor-pointer" aria-label={`Rôle de ${who}`}>
          {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button type="button" onClick={() => setOpen((o) => !o)} className="btn !h-[38px]" aria-expanded={open}>
          {open ? "Fermer" : "Gérer"}
        </button>
      </div>

      {open && (
        <div className="mt-3 ml-0 sm:ml-14 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] items-start rounded-xl bg-soft p-3">
          <form onSubmit={resetPassword} className="flex gap-2 min-w-0">
            <input type="text" value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder="Nouveau mot de passe" className="field !min-h-[38px] !py-1.5 min-w-0" autoComplete="off" aria-label={`Nouveau mot de passe pour ${who}`} />
            <button type="submit" disabled={busy || !password} className="btn btn-primary !h-[38px] whitespace-nowrap disabled:opacity-50">Définir</button>
          </form>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] sm:justify-end sm:pt-2">
            <button type="button" onClick={logoutAll} disabled={busy} className="text-ink-2 hover:text-ink underline underline-offset-4 decoration-line">Déconnecter partout</button>
            {user.role === "admin" && user.mfa_enabled && (
              <button type="button" onClick={resetMfa} disabled={busy} className="underline underline-offset-4 decoration-line" style={{ color: "var(--warn)" }}>Réinitialiser le code admin</button>
            )}
            {!isMe && (
              <button type="button" onClick={toggleStatus} disabled={busy} className="underline underline-offset-4 decoration-line" style={{ color: disabled ? "var(--ok)" : "var(--bad)" }}>
                {disabled ? "Réactiver le compte" : "Désactiver le compte"}
              </button>
            )}
          </div>
        </div>
      )}
    </li>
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
    <form onSubmit={submit} className="panel p-5 mb-4 grid grid-cols-1 md:grid-cols-[1fr_1.2fr_1fr_auto_auto] gap-2.5">
      <h2 className="md:col-span-5 font-display text-[20px] mb-1">Nouveau compte</h2>
      <input name="name" value={values.name} onChange={onChange} placeholder="Nom" className={inputClass} required />
      <input name="email" type="email" value={values.email} onChange={onChange} placeholder="Email" className={inputClass} required />
      <input name="password" type="text" value={values.password} onChange={onChange} placeholder="Mot de passe" className={inputClass} autoComplete="off" required />
      <select name="role" value={values.role} onChange={onChange} className={inputClass}>
        {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button type="submit" disabled={busy} className="btn btn-primary disabled:opacity-50">
        Créer le compte
      </button>
      <p className="md:col-span-5 text-[12.5px] text-ink-3">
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

  if (error) return <p className="text-bad">Impossible de charger les utilisateurs : {error}</p>;
  if (!users) return <Loading />;

  return (
    <>
      <CreateUserForm onCreated={upsert} />
      <section className="panel overflow-hidden">
        <div className="flex items-baseline justify-between px-4 pt-4 pb-2">
          <h2 className="font-display text-[20px]">Comptes</h2>
          <span className="text-[12px] text-ink-3">{users.length} compte{users.length > 1 ? "s" : ""}</span>
        </div>
        <ul className="divide-y divide-line-2 border-t border-line-2">
          {users.map((u) => <UserRow key={u._id} user={u} me={me} onUpdated={upsert} />)}
        </ul>
      </section>
      <p className="mt-3 text-[12.5px] text-ink-3">
        Administrateur : tout, plus les comptes, la corbeille et le journal. Commercial : consulte et modifie le planning et les ventes. Lecture seule : consulte sans rien pouvoir modifier.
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

  if (error) return <p className="text-bad">{error}</p>;
  if (!items) return <Loading />;
  if (!items.length) return <Empty>La corbeille est vide.</Empty>;

  return (
    <section className="panel overflow-hidden">
      <p className="px-4 pt-4 pb-3 text-[13px] text-ink-3">Les ventes supprimées restent ici jusqu&apos;à leur suppression définitive.</p>
      <ul className="divide-y divide-line-2 border-t border-line-2">
        {items.map((v) => (
          <li key={v._id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <div className="font-medium truncate">{[v["NOM DU CLIENT"], v["prenom"]].filter(Boolean).join(" ")} <span className="text-ink-3 text-[12.5px]">· BC {v["NUMERO BC"]}</span></div>
              <div className="text-[12.5px] text-ink-3">
                RDV du {fmtDate(v["DATE DE VENTE"])} · supprimée le {fmtDate(v.deletedAt, true)} par {v.deletedBy?.name || v.deletedBy?.email || "—"}
              </div>
            </div>
            <button type="button" onClick={() => act(v, "restore")} className="btn btn-primary !h-[38px]">Restaurer</button>
            <button type="button" onClick={() => act(v, "purge")} className="text-[13px] underline underline-offset-4 decoration-line" style={{ color: "var(--bad)" }}>Supprimer définitivement</button>
          </li>
        ))}
      </ul>
    </section>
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

  if (error) return <p className="text-bad">{error}</p>;
  if (!items) return <Loading />;
  if (!items.length) return <Empty>Aucune action enregistrée pour l&apos;instant.</Empty>;

  return (
    <ul className="panel divide-y divide-line-2 text-[13.5px] overflow-hidden">
      {items.map((e) => (
        <li key={e._id} className="px-4 py-3">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-ink-3 text-[12px] whitespace-nowrap tabular-nums">{fmtDate(e.at, true)}</span>
            <span className="font-medium">{e.userName || "?"}</span>
            <span>{ACTIONS[e.action] || e.action}</span>
            <span className="text-ink-3">{e.type === "utilisateur" ? "du compte" : e.type === "connexion" ? "" : "de la vente"}</span>
            {e.type === "vente" && e.target && e.action !== "purge"
              ? <a href={`/file/details/${e.target}`} className="font-medium underline underline-offset-4 decoration-line hover:decoration-ink">{e.label}</a>
              : <span className="font-medium">{e.label}</span>}
          </div>
          {e.changes?.length > 0 && (
            <ul className="mt-1.5 ml-4 text-[12.5px] text-ink-2 space-y-0.5 border-l border-line-2 pl-3">
              {e.changes.slice(0, 12).map((c, i) => (
                <li key={i}><span className="text-ink-3">{c.field}</span> : {showVal(c.before)} → {showVal(c.after)}</li>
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
const TABS = { users: "Comptes", trash: "Corbeille", journal: "Journal" };

function Loading() {
  return <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-2xl bg-soft animate-pulse" />)}</div>;
}
function Empty({ children }) {
  return <p className="panel px-5 py-10 text-center text-ink-3">{children}</p>;
}

export default function AdminUsersPage() {
  const me = useSelector((state) => state.Auth.user);
  const [tab, setTab] = useState("users");

  let body;
  if (!me) body = <Loading />;
  else if (me.role !== "admin") body = <Empty>Accès réservé aux administrateurs.</Empty>;
  else body = (
    <>
      {tab === "users" && <UsersTab me={me} />}
      {tab === "trash" && <TrashTab />}
      {tab === "journal" && <JournalTab />}
    </>
  );

  return (
    <>
      <Navbar />
      <Page className="max-w-[1100px]">
        <PageHeader eyebrow="Administration" title={<>Équipe &amp; <em>sécurité</em>.</>} sub="Comptes, corbeille et journal de toutes les modifications.">
          {me?.role === "admin" && (
            <div className="flex rounded-xl border border-line overflow-hidden" role="tablist">
              {Object.entries(TABS).map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`px-4 h-10 text-[13.5px] ${tab === k ? "bg-ink text-paper" : "hover:bg-soft"}`}>
                  {l}
                </button>
              ))}
            </div>
          )}
        </PageHeader>
        {body}
      </Page>
    </>
  );
}
