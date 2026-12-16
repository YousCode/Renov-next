"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Navbar from "@/components/Navbar";
import { Button, Card, Chip, Dialog, Empty, ErrorNote, Field, TableSkeleton, Page, SearchInput, Segmented } from "@/components/adat/ui";
import API from "@/services/api";
import { TITULAIRES, canManageAccounts } from "@/utils/titulaires";
import { validatePassword } from "@/utils/validatePassword";

const PASSWORD_RULE = "8 caractères minimum, avec une majuscule, une minuscule et un chiffre";
const ROLES = [["normal", "Utilisateur"], ["admin", "Administrateur"]];
const ROLE_LABEL = Object.fromEntries(ROLES);

const ERRORS = {
  SELF_DELETE: "Vous ne pouvez pas supprimer votre propre compte.",
  LAST_ADMIN: "Impossible : c'est le dernier administrateur.",
  USER_NOT_FOUND: "Ce compte n'existe plus. Rechargez la page.",
  FORBIDDEN: `Action réservée à ${TITULAIRES}.`,
  SELF_ROLE: "Vous ne pouvez pas changer votre propre rôle.",
  NAME_RESERVED: "Ce nom sert à reconnaître le titulaire du CRM : il ne peut pas être changé depuis ce compte.",
  SERVER_ERROR: "Le serveur a rencontré une erreur. Réessayez.",
  DB_UNAVAILABLE: "La base de données est indisponible. Réessayez dans un instant.",
  USER_ALREADY_REGISTERED: "Cet email a déjà un compte.",
  PASSWORD_NOT_VALIDATED: `Mot de passe invalide : ${PASSWORD_RULE}.`,
};

// services/api.js rejette avec la réponse axios elle-même : le code d'erreur est dans err.data.code
const errorText = (err) => {
  const code = err?.data?.code;
  if (ERRORS[code]) return ERRORS[code];
  if (err?.status === 401) return "Votre session a expiré. Reconnectez-vous.";
  if (err?.status === 403) return ERRORS.FORBIDDEN;
  if (err?.isAxiosError) return "Connexion au serveur impossible. Réessayez.";
  return `Échec : ${code || err?.message || err?.statusText || "erreur inconnue"}`;
};

const send = async (request) => {
  const response = await request;
  if (!response.data.ok) throw response;
  return response.data;
};

const isAdmin = (user) => user.role === "admin";
const nameOf = (user) => user.name || user.email;
const plural = (n, word) => `${n} ${word}${n > 1 ? "s" : ""}`;
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const initials = (s) => String(s || "?").trim().split(/[\s.@]+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

// Sans caractères ambigus (0/O, 1/l/I) : le mot de passe est souvent recopié ou dicté.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LIMIT = 256 - (256 % ALPHABET.length); // au-delà, l'octet est rejeté : tirage uniforme

function generatePassword(length = 14) {
  let out;
  do {
    out = "";
    while (out.length < length) {
      const [byte] = crypto.getRandomValues(new Uint8Array(1));
      if (byte < LIMIT) out += ALPHABET[byte % ALPHABET.length];
    }
  } while (!validatePassword(out));
  return out;
}

function formatDate(value) {
  if (!value) return "Jamais";
  const d = new Date(value);
  return isNaN(d) ? "—" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// Mot de passe en clair, pour que l'administrateur puisse le copier et le transmettre
function PasswordField({ label, value, onChange, ...input }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Mot de passe copié");
    } catch {
      toast.error("Copie impossible : sélectionnez le mot de passe à la main");
    }
  };

  return (
    <div className="adat-f all">
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <Field label={label}>
            <input
              type="text"
              className="adat-inp"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              {...input}
            />
          </Field>
        </div>
        <Button icon="key" onClick={() => onChange(generatePassword())}>Générer</Button>
        <Button icon="copy" label="Copier le mot de passe" disabled={!value} onClick={copy} />
      </div>
      <span className="h">{PASSWORD_RULE}. Il ne sera plus affiché ensuite : copiez-le avant de valider.</span>
    </div>
  );
}

function CreateDialog({ onClose, onCreated }) {
  const [values, setValues] = useState({ name: "", email: "", password: "", role: "normal" });
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    const { role, ...account } = values;
    if (!validatePassword(account.password)) return toast.error(ERRORS.PASSWORD_NOT_VALIDATED);
    setBusy(true);

    let user;
    try {
      ({ user } = await send(API.post("/api/auth/signup", { ...account, workspace_id: "renov" })));
    } catch (err) {
      toast.error(errorText(err));
      setBusy(false);
      return;
    }

    // L'API de création ignore le rôle : il est attribué par un second appel
    if (role === "admin") {
      try {
        ({ data: user } = await send(API.put(`/api/auth/${user._id}`, { role })));
        toast.success(`Compte administrateur créé pour ${user.email}`);
      } catch (err) {
        toast.warning(
          `Le compte de ${user.email} est bien créé, mais en simple utilisateur : le rôle administrateur n'a pas pu être attribué. Changez-le dans la liste. (${errorText(err)})`,
          { autoClose: false }
        );
      }
    } else {
      toast.success(`Compte créé pour ${user.email}`);
    }
    onCreated(user);
    onClose();
  };

  return (
    <Dialog
      title="Nouvel utilisateur"
      sub="Il pourra se connecter avec cet email et ce mot de passe."
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Annuler</Button>
          <Button type="submit" form="user-create" variant="pri" disabled={busy}>{busy ? "Création…" : "Créer le compte"}</Button>
        </>
      }
    >
      <form id="user-create" className="adat-form" onSubmit={submit}>
        <Field label="Nom">
          <input className="adat-inp" value={values.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" autoFocus required />
        </Field>
        <Field label="Email">
          <input type="email" className="adat-inp" value={values.email} onChange={(e) => set("email", e.target.value)} autoComplete="off" required />
        </Field>
        <PasswordField label="Mot de passe" value={values.password} onChange={(v) => set("password", v)} required />
        <div className="adat-f all">
          <span className="l">Rôle</span>
          <div>
            <Segmented label="Rôle" value={values.role} onChange={(v) => set("role", v)} options={ROLES} />
          </div>
          <span className="h">Seuls {TITULAIRES} peuvent gérer les comptes.</span>
        </div>
      </form>
    </Dialog>
  );
}

function EditDialog({ user, onClose, onUpdated }) {
  const [name, setName] = useState(user.name || "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (user.name && !name.trim()) return toast.error("Le nom ne peut pas être vide.");
    if (password && !validatePassword(password)) return toast.error(ERRORS.PASSWORD_NOT_VALIDATED);
    setBusy(true);
    try {
      const { data } = await send(API.put(`/api/auth/${user._id}`, { name: name.trim(), password }));
      toast.success(password ? `Compte et mot de passe de ${nameOf(data)} mis à jour` : `Compte de ${nameOf(data)} mis à jour`);
      onUpdated(data);
      onClose();
    } catch (err) {
      toast.error(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Modifier le compte"
      sub={user.email}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Annuler</Button>
          <Button type="submit" form="user-edit" variant="pri" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</Button>
        </>
      }
    >
      <form id="user-edit" className="adat-form" onSubmit={submit}>
        <Field label="Nom" all>
          <input className="adat-inp" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus />
        </Field>
        <PasswordField
          label="Nouveau mot de passe (facultatif)"
          value={password}
          onChange={setPassword}
          placeholder="Laisser vide pour ne pas le changer"
        />
      </form>
    </Dialog>
  );
}

function DeleteDialog({ user, onClose, onDeleted }) {
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await send(API.delete(`/api/auth/${user._id}`));
      toast.success(`Compte de ${nameOf(user)} supprimé`);
      onDeleted(user._id);
      onClose();
    } catch (err) {
      toast.error(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Supprimer ce compte ?"
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Annuler</Button>
          <Button variant="dng" icon="trash" onClick={remove} disabled={busy}>{busy ? "Suppression…" : "Supprimer"}</Button>
        </>
      }
    >
      <p>
        Le compte {user.name ? <>de <strong>{user.name}</strong> ({user.email})</> : <strong>{user.email}</strong>} sera
        supprimé définitivement : cette action est irréversible et la personne ne pourra plus se connecter. Ses ventes
        sont conservées.
      </p>
    </Dialog>
  );
}

function UserRow({ user, isMe, isLastAdmin, onUpdated, onEdit, onDelete }) {
  const [pendingRole, setPendingRole] = useState(null);
  const role = isAdmin(user) ? "admin" : "normal";

  const changeRole = async (e) => {
    const next = e.target.value;
    setPendingRole(next);
    try {
      const { data } = await send(API.put(`/api/auth/${user._id}`, { role: next }));
      toast.success(`Rôle de ${nameOf(user)} : ${ROLE_LABEL[next]}`);
      onUpdated(data);
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setPendingRole(null);
    }
  };

  let roleLock, deleteLock;
  if (isMe) {
    if (role === "admin") roleLock = "Vous ne pouvez pas retirer votre propre rôle d'administrateur";
    deleteLock = "Vous ne pouvez pas supprimer votre propre compte";
  } else if (isLastAdmin) {
    roleLock = "Dernier administrateur : son rôle ne peut pas être retiré";
    deleteLock = "Dernier administrateur : suppression impossible";
  }

  return (
    <tr>
      <td>
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="adat-av" style={{ width: 28, height: 28, fontSize: 11 }} aria-hidden="true">{initials(nameOf(user))}</span>
          <strong>{user.name || "—"}</strong>
          {isMe && <Chip>Vous</Chip>}
        </div>
      </td>
      <td>{user.email}</td>
      <td>
        <select
          value={pendingRole ?? role}
          onChange={changeRole}
          disabled={pendingRole !== null || Boolean(roleLock)}
          title={roleLock}
          aria-label={`Rôle de ${nameOf(user)}${roleLock ? `. ${roleLock}` : ""}`}
          className="adat-inp sm"
          style={{ minWidth: 140 }}
        >
          {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </td>
      <td className="whitespace-nowrap">{formatDate(user.last_login_at)}</td>
      <td>
        <div className="flex justify-end gap-1">
          <Button size="sm" icon="edit" label={`Modifier ${nameOf(user)}`} onClick={onEdit} />
          <Button size="sm" variant="dng" icon="trash" label={deleteLock || `Supprimer ${nameOf(user)}`} disabled={Boolean(deleteLock)} onClick={onDelete} />
        </div>
      </td>
    </tr>
  );
}

export default function AdminUsersPage() {
  const me = useSelector((state) => state.Auth.user);
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState(null); // { type: "create" | "edit" | "delete", user }

  useEffect(() => {
    if (!canManageAccounts(me)) return;
    let cancelled = false;
    API.get("/api/users")
      .then(({ data }) => { if (!cancelled) setUsers(data.data || []); })
      .catch((err) => { if (!cancelled) setError(ERRORS[err?.data?.code] || "Impossible de charger les utilisateurs."); });
    return () => { cancelled = true; };
  }, [me]);

  const upsert = (u) => setUsers((list) => {
    const exists = list.some((x) => x._id === u._id);
    return exists ? list.map((x) => (x._id === u._id ? { ...x, ...u } : x)) : [...list, u];
  });
  const remove = (id) => setUsers((list) => list.filter((x) => x._id !== id));
  const closeDialog = () => setDialog(null);

  const ready = canManageAccounts(me) && !error && users;
  const adminCount = ready ? users.filter(isAdmin).length : 0;

  let body;
  if (!me) body = <TableSkeleton rows={4} cols={5} />;
  else if (!canManageAccounts(me)) body = <ErrorNote>La gestion des comptes est réservée à {TITULAIRES}.</ErrorNote>;
  else if (error) body = <ErrorNote>{error}</ErrorNote>;
  else if (!users) body = <TableSkeleton rows={4} cols={5} />;
  else {
    const q = norm(query);
    const shown = users
      .filter((u) => norm(u.name).includes(q) || norm(u.email).includes(q))
      .sort((a, b) => isAdmin(b) - isAdmin(a) || nameOf(a).localeCompare(nameOf(b), "fr"));

    body = (
      <Card
        flush
        title="Comptes"
        action={
          <SearchInput
            style={{ flex: "0 1 280px" }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom ou email"
            aria-label="Rechercher un utilisateur par nom ou email"
          />
        }
      >
        {shown.length ? (
          <div className="adat-tblwrap">
            <table className="adat-tbl">
              <thead>
                <tr>
                  <th>Nom</th>
                  <th>Email</th>
                  <th>Rôle</th>
                  <th>Dernière connexion</th>
                  <th className="num">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((u) => (
                  <UserRow
                    key={u._id}
                    user={u}
                    isMe={u._id === me._id}
                    isLastAdmin={isAdmin(u) && adminCount === 1}
                    onUpdated={upsert}
                    onEdit={() => setDialog({ type: "edit", user: u })}
                    onDelete={() => setDialog({ type: "delete", user: u })}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Aucun utilisateur trouvé">{query && "Aucun nom ni email ne correspond à la recherche."}</Empty>
        )}
      </Card>
    );
  }

  return (
    <>
      <Navbar />
      <Page
        title="Utilisateurs"
        sub={ready ? `${plural(users.length, "compte")} · ${plural(adminCount, "administrateur")}` : undefined}
        actions={ready && <Button variant="pri" icon="plus" onClick={() => setDialog({ type: "create" })}>Nouvel utilisateur</Button>}
      >
        {body}
      </Page>
      {dialog?.type === "create" && <CreateDialog onClose={closeDialog} onCreated={upsert} />}
      {dialog?.type === "edit" && <EditDialog user={dialog.user} onClose={closeDialog} onUpdated={upsert} />}
      {dialog?.type === "delete" && <DeleteDialog user={dialog.user} onClose={closeDialog} onDeleted={remove} />}
    </>
  );
}
