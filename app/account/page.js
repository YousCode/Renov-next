"use client";

import { useState } from "react";
import Link from "next/link";
import { useDispatch, useSelector } from "react-redux";
import { setUser } from "@/redux/reducers/authReducer";
import { toast } from "react-toastify";
import API from "@/services/api";
import Navbar from "@/components/Navbar";
import { Page, PageHeader, Panel } from "@/components/ui";
import { validatePassword } from "@/utils/validatePassword";

const ROLE_LABELS = { admin: "Administrateur", normal: "Commercial", lecture: "Lecture seule" };
const ROLE_HELP = {
  admin: "Accès complet : planning, ventes, comptes, corbeille et journal.",
  normal: "Consulte et modifie le planning et les ventes.",
  lecture: "Consulte le planning et les ventes sans rien modifier.",
};
const ERRORS = {
  CURRENT_PASSWORD_INVALID: "Mot de passe actuel incorrect.",
  PASSWORD_NOT_VALIDATED: "Le nouveau mot de passe ne respecte pas les règles.",
  ACCOUNT_LOCKED: "Trop d'essais : réessayez dans quelques minutes.",
};
const errCode = (e) => e?.data?.code || e?.response?.data?.code || e?.message;

function F({ label, children, hint }) {
  return (
    <label className="block">
      <span className="block text-[11px] uppercase tracking-[0.14em] text-ink-3 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[12px] text-ink-3 mt-1">{hint}</span>}
    </label>
  );
}

function Rule({ ok, children }) {
  return (
    <li className="flex items-center gap-2" style={{ color: ok ? "var(--ok)" : "var(--fg-3)" }}>
      <span aria-hidden="true">{ok ? "✓" : "○"}</span>{children}
    </li>
  );
}

function ProfileForm({ user }) {
  const dispatch = useDispatch();
  const [name, setName] = useState(user.name || "");
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.put(`/api/auth/${user._id}`, { name: name.trim() });
      if (!data.ok) throw new Error(data.code);
      dispatch(setUser({ ...user, name: data.data?.name ?? name.trim() }));
      toast.success("Nom mis à jour");
    } catch (err) {
      toast.error(`Échec : ${errCode(err)}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title="Profil">
      <form onSubmit={save} className="space-y-3.5">
        <F label="Nom affiché"><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></F>
        <F label="Email" hint="Pour changer d'email, demandez à un administrateur."><input className="field bg-soft" value={user.email} readOnly /></F>
        <F label="Rôle" hint={ROLE_HELP[user.role]}><input className="field bg-soft" value={ROLE_LABELS[user.role] || user.role} readOnly /></F>
        <button type="submit" className="btn" disabled={busy || !name.trim() || name.trim() === (user.name || "")}>
          {busy ? "Enregistrement…" : "Enregistrer le nom"}
        </button>
      </form>
    </Panel>
  );
}

function PasswordForm({ user }) {
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));

  const rules = [
    [v.next.length >= 8, "8 caractères minimum"],
    [/[A-Z]/.test(v.next), "une majuscule"],
    [/[a-z]/.test(v.next), "une minuscule"],
    [/[0-9]/.test(v.next), "un chiffre"],
  ];
  const valid = validatePassword(v.next) && v.next === v.confirm && v.current && v.next !== v.current;

  const submit = async (e) => {
    e.preventDefault();
    if (v.next !== v.confirm) return toast.error("Les deux nouveaux mots de passe ne correspondent pas.");
    if (!validatePassword(v.next)) return toast.error(ERRORS.PASSWORD_NOT_VALIDATED);
    setBusy(true);
    try {
      const { data } = await API.put(`/api/auth/${user._id}`, { password: v.next, current_password: v.current });
      if (!data.ok) throw new Error(data.code);
      toast.success("Mot de passe changé. Vos autres appareils sont déconnectés.");
      setV({ current: "", next: "", confirm: "" });
    } catch (err) {
      const c = errCode(err);
      toast.error(ERRORS[c] || `Échec : ${c}`);
    } finally {
      setBusy(false);
    }
  };

  const type = show ? "text" : "password";
  return (
    <Panel title="Mot de passe" action={
      <button type="button" onClick={() => setShow((s) => !s)} className="text-[12px] uppercase tracking-[0.14em] text-ink-3 hover:text-ink">{show ? "Masquer" : "Afficher"}</button>
    }>
      <form onSubmit={submit} className="space-y-3.5">
        <F label="Mot de passe actuel"><input className="field" type={type} value={v.current} onChange={set("current")} autoComplete="current-password" /></F>
        <F label="Nouveau mot de passe"><input className="field" type={type} value={v.next} onChange={set("next")} autoComplete="new-password" /></F>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[12.5px]">
          {rules.map(([ok, l]) => <Rule key={l} ok={ok}>{l}</Rule>)}
        </ul>
        <F label="Confirmer le nouveau mot de passe">
          <input className="field" type={type} value={v.confirm} onChange={set("confirm")} autoComplete="new-password" />
        </F>
        {v.confirm && v.next !== v.confirm && <p className="text-[12.5px] text-bad">Les deux mots de passe ne correspondent pas.</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || !valid}>
          {busy ? "Modification…" : "Changer le mot de passe"}
        </button>
      </form>
    </Panel>
  );
}

function SecurityPanel({ user }) {
  const [busy, setBusy] = useState(false);
  const logoutOthers = async () => {
    if (!window.confirm("Déconnecter tous vos autres appareils (téléphone, autre ordinateur) ?")) return;
    setBusy(true);
    try {
      const { data } = await API.put(`/api/auth/${user._id}`, { logout_all: true });
      if (!data.ok) throw new Error(data.code);
      toast.success("Vos autres appareils sont déconnectés.");
    } catch (err) {
      toast.error(`Échec : ${errCode(err)}`);
    } finally {
      setBusy(false);
    }
  };
  const last = user.last_login_at ? new Date(user.last_login_at) : null;
  return (
    <Panel title="Sécurité">
      <div className="space-y-3 text-[13.5px]">
        <div className="flex justify-between gap-4">
          <span className="text-ink-3">Dernière connexion</span>
          <b className="font-medium">{last && !isNaN(last) ? last.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "—"}</b>
        </div>
        {user.role === "admin" && (
          <div className="flex justify-between gap-4">
            <span className="text-ink-3">Code administrateur</span>
            <b className="font-medium" style={{ color: user.mfa_enabled ? "var(--ok)" : "var(--warn)" }}>{user.mfa_enabled ? "Créé" : "À créer"}</b>
          </div>
        )}
        {user.role === "admin" && (
          <p className="text-[12.5px] text-ink-3">Code oublié : un autre administrateur peut le réinitialiser dans Administration.</p>
        )}
        <div className="pt-3 border-t border-line-2">
          <button type="button" onClick={logoutOthers} disabled={busy} className="btn w-full">Déconnecter mes autres appareils</button>
          <p className="text-[12px] text-ink-3 mt-2">Utile si vous avez perdu un téléphone ou utilisé un ordinateur partagé. Cet appareil reste connecté.</p>
        </div>
      </div>
    </Panel>
  );
}

export default function AccountPage() {
  const user = useSelector((s) => s.Auth?.user ?? null);
  return (
    <>
      <Navbar />
      <Page>
        <PageHeader eyebrow="Compte" title={user ? <>Bonjour, <em>{(user.name || user.email).split(" ")[0]}</em>.</> : "Mon compte"} sub={user?.email}>
          {user?.role === "admin" && <Link href="/admin/utilisateurs" className="btn">Administration</Link>}
        </PageHeader>
        {!user ? (
          <div className="grid lg:grid-cols-3 gap-4">{[0, 1, 2].map((i) => <div key={i} className="h-64 rounded-2xl bg-soft animate-pulse" />)}</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start [&>*]:min-w-0">
            <ProfileForm key={`p-${user._id}`} user={user} />
            <PasswordForm key={`w-${user._id}`} user={user} />
            <SecurityPanel user={user} />
          </div>
        )}
      </Page>
    </>
  );
}
