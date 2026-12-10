"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Navbar from "@/components/Navbar";
import { MyDocument } from "@/components/SaleDetails";
import { Page, PageHeader, EtatChip } from "@/components/ui";
import { euros, dayKey } from "@/lib/planning";

const PDFViewer = dynamic(() => import("@react-pdf/renderer").then((m) => m.PDFViewer), {
  ssr: false,
  loading: () => <div className="h-full grid place-items-center text-ink-3 text-sm">Génération du PDF…</div>,
});
const PDFDownloadLink = dynamic(() => import("@react-pdf/renderer").then((m) => m.PDFDownloadLink), { ssr: false });

// ─── Helpers ────────────────────────────────────────────────
const DATE_KEYS = ["DATE DE VENTE", "PREVISION CHANTIER", "DATE PIT", "DATE TRAVAUX"];
const ETATS = ["EN ATTENTE", "DV", "DNV", "ND"];
const TVAS = ["0", "5.5", "10", "20"];

const toDay = (v) => {
  const d = v ? new Date(v) : null;
  return d && !isNaN(d) ? d.toISOString().slice(0, 10) : "";
};
// heures du planning stockées en « heure murale » UTC
const toTime = (v) => {
  const d = v ? new Date(v) : null;
  return d && !isNaN(d) ? d.toISOString().slice(11, 16) : "";
};
const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(String(v ?? "").replace(/[%€\s ]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

const htFrom = (ttc, tva) => {
  const a = num(ttc), b = num(tva);
  return a !== null && b !== null ? Math.round((a / (1 + b / 100)) * 100) / 100 : null;
};

/** Vente reçue de l'API → valeurs du formulaire */
const toForm = (s = {}) => ({
  ...s,
  "MONTANT HT": s["MONTANT HT"] ?? htFrom(s["MONTANT TTC"], s["TAUX TVA"]) ?? "",
  ...Object.fromEntries(DATE_KEYS.map((k) => [k, toDay(s[k])])),
  _heure: toTime(s["DATE DE VENTE"]),
  "TAUX TVA": s["TAUX TVA"] ?? "",
  payments: (s.payments || []).map((p, i) => ({ ...p, _k: p._id || `p${i}`, date: toDay(p.date) })),
});

/** Formulaire → corps envoyé à l'API */
const toBody = (f) => {
  const { _heure, _id, createdAt, updatedAt, deletedAt, deletedBy, __v, ...rest } = f;
  void _id; void createdAt; void updatedAt; void deletedAt; void deletedBy; void __v;
  return {
    ...rest,
    "DATE DE VENTE": f["DATE DE VENTE"] ? `${f["DATE DE VENTE"]}T${_heure || "00:00"}:00.000Z` : "",
    payments: (f.payments || []).map(({ montant, date, comment }) => ({ montant, date, comment })),
  };
};

// ─── Champs ─────────────────────────────────────────────────
function F({ label, wide, children }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="block text-[11px] uppercase tracking-[0.14em] text-ink-3 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
const Input = ({ value, onChange, ...p }) => (
  <input {...p} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="field" />
);
const Select = ({ value, onChange, options, render = (o) => o }) => (
  <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="field cursor-pointer">
    <option value="">—</option>
    {[...new Set([...options, value].filter((v) => v !== "" && v != null).map(String))].map((o) => (
      <option key={o} value={o}>{render(o)}</option>
    ))}
  </select>
);

function Block({ title, children }) {
  return (
    <section className="panel p-5">
      <h2 className="font-display text-[20px] mb-4">{title}</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5">{children}</div>
    </section>
  );
}

// ─── Paiements ──────────────────────────────────────────────
function Payments({ payments, total, onChange, readOnly }) {
  const [draft, setDraft] = useState({ montant: "", date: "", comment: "" });
  const paid = payments.reduce((s, p) => s + (Number(p.montant) || 0), 0);
  const pct = total > 0 ? Math.min(100, (paid / total) * 100) : 0;

  const add = () => {
    const montant = num(draft.montant);
    if (montant === null || montant <= 0 || !draft.date) return toast.error("Montant et date requis");
    onChange([...payments, { ...draft, montant, _k: `n${payments.length}-${draft.date}-${montant}` }]);
    setDraft({ montant: "", date: "", comment: "" });
  };

  return (
    <section className="panel p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="font-display text-[20px]">Paiements</h2>
        <span className="text-[12.5px] text-ink-3">{euros(paid)} / {euros(total)}</span>
      </div>
      <div className="h-1.5 rounded-full bg-soft overflow-hidden mb-4">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--ok)" }} />
      </div>
      {payments.length === 0 ? (
        <p className="text-[13px] text-ink-3 mb-3">Aucun paiement enregistré.</p>
      ) : (
        <ul className="mb-3 divide-y divide-line-2">
          {payments.map((p) => (
            <li key={p._k} className="flex items-center gap-3 py-2 text-[13.5px]">
              <span className="w-24 text-ink-3">{p.date ? new Date(p.date).toLocaleDateString("fr-FR", { timeZone: "UTC" }) : "—"}</span>
              <b className="font-medium">{euros(Number(p.montant) || 0)}</b>
              <span className="flex-1 truncate text-ink-3">{p.comment}</span>
              {!readOnly && (
                <button type="button" onClick={() => onChange(payments.filter((x) => x !== p))} className="text-ink-3 hover:text-bad px-1" aria-label="Retirer ce paiement">×</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="grid grid-cols-[1fr_1fr] sm:grid-cols-[110px_150px_1fr_auto] gap-2">
          <input className="field" inputMode="decimal" placeholder="Montant €" value={draft.montant} onChange={(e) => setDraft({ ...draft, montant: e.target.value })} />
          <input className="field" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} aria-label="Date du paiement" />
          <input className="field col-span-2 sm:col-span-1" placeholder="Commentaire (acompte, solde…)" value={draft.comment} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} />
          <button type="button" onClick={add} className="btn col-span-2 sm:col-span-1">Ajouter</button>
        </div>
      )}
    </section>
  );
}

// ─── Page ───────────────────────────────────────────────────
export default function SalePage() {
  const { id } = useParams();
  const router = useRouter();
  const user = useSelector((s) => s.Auth?.user ?? null);
  const readOnly = user?.role === "lecture";

  const [form, setForm] = useState(null);
  const [pdfData, setPdfData] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showPdf, setShowPdf] = useState(false);
  const debounceRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/ventes/${id}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 404 ? "Cette vente n'existe pas ou a été supprimée." : "Chargement impossible.");
        return r.json();
      })
      .then((d) => {
        if (cancelled) return;
        const f = toForm(d.data);
        setForm(f);
        setPdfData(f);
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => { cancelled = true; clearTimeout(debounceRef.current); };
  }, [id]);

  // Prévenir avant de quitter avec des modifications non enregistrées
  useEffect(() => {
    if (!dirty) return;
    const h = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const set = useCallback((key, val) => {
    setDirty(true);
    setForm((f) => {
      const next = { ...f, [key]: val };
      // HT recalculé depuis TTC et TVA
      if (key === "MONTANT TTC" || key === "TAUX TVA") {
        const ht = htFrom(next["MONTANT TTC"], next["TAUX TVA"]);
        if (ht !== null) next["MONTANT HT"] = ht;
      }
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => setPdfData(next), 600);
      return next;
    });
  }, []);

  const save = async () => {
    if (!form["NOM DU CLIENT"]?.trim()) return toast.error("Le nom du client est requis");
    setSaving(true);
    try {
      const res = await fetch(`/api/ventes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toBody(form)),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.errors?.join(", ") || d.message || "Enregistrement impossible");
      const f = toForm(d.data);
      setForm(f);
      setPdfData(f);
      setDirty(false);
      toast.success("Fiche enregistrée");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const trash = async () => {
    if (!window.confirm("Mettre cette vente à la corbeille ? Un administrateur pourra la restaurer.")) return;
    const res = await fetch(`/api/ventes/${id}`, { method: "DELETE" });
    if (!res.ok) return toast.error("Suppression impossible");
    setDirty(false);
    toast.success("Vente placée dans la corbeille");
    router.push("/explorer");
  };

  const ttc = num(form?.["MONTANT TTC"]) || 0;
  const commission = useMemo(() => {
    const b = num(form?.["Barème COM"]);
    const ht = num(form?.["MONTANT HT"]) || 0;
    return b !== null ? Math.round(b * ht) / 100 : num(form?.["Montant commissions en €"]);
  }, [form]);

  if (error) {
    return (
      <>
        <Navbar />
        <Page>
          <PageHeader eyebrow="Vente" title="Fiche introuvable" sub={error} />
          <Link href="/explorer" className="btn">‹ Clients</Link>
        </Page>
      </>
    );
  }

  if (!form) {
    return (
      <>
        <Navbar />
        <Page>
          <div className="h-10 w-72 rounded-lg bg-soft animate-pulse mb-6" />
          <div className="grid lg:grid-cols-2 gap-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-56 rounded-2xl bg-soft animate-pulse" />)}</div>
        </Page>
      </>
    );
  }

  const nomComplet = [form["NOM DU CLIENT"], form["prenom"]].filter(Boolean).join(" ") || "Client";
  const clientHref = `/search-client?${new URLSearchParams({ nom: form["NOM DU CLIENT"] || "", ...(form["TELEPHONE"] ? { tel: String(form["TELEPHONE"]).replace(/\D/g, "") } : {}) })}`;
  const day = dayKey({ "DATE DE VENTE": form["DATE DE VENTE"] });
  const fileName = `fiche-${(form["NOM DU CLIENT"] || "client").replace(/\s+/g, "-")}-${form["NUMERO BC"] || ""}.pdf`;

  return (
    <>
      <Navbar />
      <Page>
        <PageHeader
          eyebrow={<Link href={clientHref} className="hover:text-ink transition-colors">‹ {nomComplet}</Link>}
          title={<>Fiche <em>vente</em>{form["NUMERO BC"] ? <span className="text-ink-3 text-[0.6em] align-middle ml-2">BC {form["NUMERO BC"]}</span> : null}</>}
          sub={
            <span className="inline-flex flex-wrap items-center gap-2">
              <EtatChip etat={form["ETAT"]} />
              {[form["DATE DE VENTE"] && new Date(form["DATE DE VENTE"]).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), form._heure, form["VENDEUR"]].filter(Boolean).join(" · ")}
            </span>
          }
        >
          {day && <Link href={`/dates/${day}`} className="btn">Planning du jour</Link>}
          <button type="button" className="btn" onClick={() => setShowPdf((v) => !v)}>{showPdf ? "Masquer le PDF" : "Aperçu PDF"}</button>
          <PDFDownloadLink document={<MyDocument sale={pdfData || form} />} fileName={fileName} className="btn">
            {({ loading }) => (loading ? "PDF…" : "Télécharger le PDF")}
          </PDFDownloadLink>
        </PageHeader>

        <div className={`grid gap-4 [&>*]:min-w-0 ${showPdf ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]" : ""}`}>
          <fieldset disabled={readOnly} className={`grid grid-cols-1 ${showPdf ? "2xl:grid-cols-2" : "lg:grid-cols-2"} gap-4 items-start min-w-0`}>
            <div className="space-y-4 min-w-0">
              <Block title="Client">
                <F label="Civilité"><Select value={form["CIVILITE"]} onChange={(v) => set("CIVILITE", v)} options={["M.", "Mme", "M. et Mme"]} /></F>
                <F label="Téléphone"><Input type="tel" value={form["TELEPHONE"]} onChange={(v) => set("TELEPHONE", v)} /></F>
                <F label="Nom *"><Input value={form["NOM DU CLIENT"]} onChange={(v) => set("NOM DU CLIENT", v)} /></F>
                <F label="Prénom"><Input value={form["prenom"]} onChange={(v) => set("prenom", v)} /></F>
                <F label="Adresse" wide><Input value={form["ADRESSE DU CLIENT"]} onChange={(v) => set("ADRESSE DU CLIENT", v)} /></F>
                <F label="Code postal"><Input inputMode="numeric" value={form["CP"]} onChange={(v) => set("CP", v)} /></F>
                <F label="Ville"><Input value={form["VILLE"]} onChange={(v) => set("VILLE", v)} /></F>
                <F label="Bâtiment / code / étage" wide><Input value={form["CODE INTERP etage"]} onChange={(v) => set("CODE INTERP etage", v)} /></F>
              </Block>

              <Block title="Travaux">
                <F label="Désignation" wide><Input value={form["DESIGNATION"]} onChange={(v) => set("DESIGNATION", v)} /></F>
                <F label="Quantité"><Input value={form["qte"]} onChange={(v) => set("qte", v)} /></F>
                <F label="Surface"><Input value={form["SURFACE"]} onChange={(v) => set("SURFACE", v)} /></F>
                <F label="Emplacement" wide><Input value={form["EMPLACEMENT"]} onChange={(v) => set("EMPLACEMENT", v)} /></F>
                <F label="Observation" wide>
                  <textarea value={form["OBSERVATION"] ?? ""} onChange={(e) => set("OBSERVATION", e.target.value)} rows={3} className="field !h-auto py-2.5" />
                </F>
              </Block>
            </div>

            <div className="space-y-4 min-w-0">
              <Block title="Vente">
                <F label="Date du rendez-vous"><Input type="date" value={form["DATE DE VENTE"]} onChange={(v) => set("DATE DE VENTE", v)} /></F>
                <F label="Heure"><Input type="time" value={form._heure} onChange={(v) => set("_heure", v)} /></F>
                <F label="État"><Select value={form["ETAT"]} onChange={(v) => set("ETAT", v)} options={ETATS} render={(o) => (o === "EN ATTENTE" ? "En attente" : o)} /></F>
                <F label="N° BC"><Input inputMode="numeric" value={form["NUMERO BC"]} onChange={(v) => set("NUMERO BC", v)} /></F>
                <F label="Vendeur" wide><Input value={form["VENDEUR"]} onChange={(v) => set("VENDEUR", v)} /></F>
                <F label="Montant TTC (€)"><Input inputMode="decimal" value={form["MONTANT TTC"]} onChange={(v) => set("MONTANT TTC", v)} /></F>
                <F label="TVA"><Select value={form["TAUX TVA"]} onChange={(v) => set("TAUX TVA", v)} options={TVAS} render={(o) => `${String(o).replace(".", ",")} %`} /></F>
                <F label="Montant HT (calculé)"><input readOnly value={form["MONTANT HT"] ?? ""} className="field bg-soft" /></F>
                <F label="Montant annulé (€)"><Input inputMode="decimal" value={form["MONTANT ANNULE"]} onChange={(v) => set("MONTANT ANNULE", v)} /></F>
                <F label="Barème commission (%)"><Input inputMode="decimal" value={form["Barème COM"]} onChange={(v) => set("Barème COM", v)} /></F>
                <F label="Commission"><input readOnly value={commission != null ? euros(commission) : "—"} className="field bg-soft" /></F>
              </Block>

              <Block title="Planification">
                <F label="Prévision chantier"><Input type="date" value={form["PREVISION CHANTIER"]} onChange={(v) => set("PREVISION CHANTIER", v)} /></F>
                <F label="RDV PIT"><Input type="date" value={form["DATE PIT"]} onChange={(v) => set("DATE PIT", v)} /></F>
                <F label="Date des travaux"><Input type="date" value={form["DATE TRAVAUX"]} onChange={(v) => set("DATE TRAVAUX", v)} /></F>
              </Block>

              <Payments payments={form.payments} total={ttc} readOnly={readOnly} onChange={(p) => set("payments", p)} />
            </div>
          </fieldset>

          {showPdf && (
            <aside className="panel p-3 h-[75vh] xl:sticky xl:top-6">
              <PDFViewer style={{ width: "100%", height: "100%", border: "none", borderRadius: 12 }} showToolbar>
                <MyDocument sale={pdfData || form} />
              </PDFViewer>
            </aside>
          )}
        </div>

        {/* Barre d'enregistrement */}
        {!readOnly && (
          <div className="sticky bottom-[76px] md:bottom-4 z-20 mt-6 flex items-center gap-3 rounded-2xl border border-line bg-paper px-4 py-3 shadow-sm">
            <span className="flex-1 text-[13px] text-ink-3">{dirty ? "Modifications non enregistrées" : "Tout est enregistré"}</span>
            <button type="button" onClick={trash} className="text-[13px] text-ink-3 hover:text-bad underline underline-offset-4 decoration-line">Mettre à la corbeille</button>
            <button type="button" onClick={save} disabled={saving || !dirty} className="btn btn-primary disabled:opacity-50">
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        )}
      </Page>
    </>
  );
}
