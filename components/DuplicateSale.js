"use client";

// Dupliquer une vente : même client, même adresse, même prestation ; date, n° BC et montants à ajuster avant de créer.
import { useState } from "react";
import { toast } from "react-toastify";
import { Button, Dialog, ErrorNote, Field } from "./adat/ui";

// Propres à la vente d'origine : jamais repris dans la copie
const NOT_COPIED = [
  "_id", "__v", "createdAt", "updatedAt", "payments", "MONTANT ANNULE", "MONTANT COMMISSIONS", "Montant commissions en €",
  "PREVISION CHANTIER", "DATE PIT", "DATE TRAVAUX",
];

const toNumber = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[\s%]/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const dayOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const isCancelled = (etat) => String(etat || "").toLowerCase().startsWith("annul");

export default function DuplicateSale({ sale, onClose, onCreated }) {
  const vat = toNumber(sale["TAUX TVA"]);
  const [values, setValues] = useState({
    date: dayOf(new Date()),
    bc: String(sale["NUMERO BC"] ?? ""),
    seller: sale.VENDEUR || "",
    work: sale.DESIGNATION || "",
    ttc: sale["MONTANT TTC"] ?? "",
    ht: sale["MONTANT HT"] ?? "",
  });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => {
    const v = e.target.value;
    setError(null);
    setValues((o) => {
      const next = { ...o, [key]: v };
      // Le HT suit le TTC quand le taux de TVA est connu ; il reste modifiable
      if (key === "ttc" && vat !== null && toNumber(v) !== null) next.ht = (toNumber(v) / (1 + vat / 100)).toFixed(2);
      return next;
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    const bc = values.bc.replace(/\s/g, "");
    const ttc = toNumber(values.ttc);
    const ht = toNumber(values.ht);
    if (!/^\d{1,6}$/.test(bc)) return setError("Le n° BC doit contenir 1 à 6 chiffres.");
    if (ttc === null || ht === null) return setError("Indiquez les montants TTC et HT.");
    // « Toutes les ventes » masque les ventes identiques : la copie serait invisible et compterait deux fois dans les totaux
    const original = new Date(sale["DATE DE VENTE"]);
    if (!isNaN(original) && dayOf(original) === values.date && ttc === toNumber(sale["MONTANT TTC"]) && same(values.seller, sale.VENDEUR)) {
      return setError("Cette vente existe déjà à l'identique. Changez la date, le vendeur ou le montant.");
    }

    const copy = Object.fromEntries(Object.entries(sale).filter(([k]) => !NOT_COPIED.includes(k)));
    if (vat === null) delete copy["TAUX TVA"]; else copy["TAUX TVA"] = vat;
    // Commission au même taux que l'original (les statistiques lisent ce champ)
    const oldHt = toNumber(sale["MONTANT HT"]);
    const oldCommission = toNumber(sale["Montant commissions en €"]);
    if (oldHt && oldCommission !== null) copy["Montant commissions en €"] = Math.round((oldCommission / oldHt) * ht * 100) / 100;
    if (isCancelled(copy.ETAT)) copy.ETAT = "EN ATTENTE";
    Object.assign(copy, {
      "DATE DE VENTE": `${values.date}T00:00:00.000Z`,
      "NUMERO BC": bc.padStart(6, "0"),
      VENDEUR: values.seller.trim(),
      DESIGNATION: values.work.trim(),
      "MONTANT TTC": ttc,
      "MONTANT HT": ht,
    });

    setBusy(true);
    try {
      const res = await fetch("/api/ventes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(copy) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "La vente n'a pas pu être créée.");
      toast.success(`Vente de ${sale["NOM DU CLIENT"]} dupliquée`);
      onCreated();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog
      size="lg"
      title="Dupliquer la vente"
      sub={[[sale["NOM DU CLIENT"], sale.prenom].filter(Boolean).join(" "), sale.VILLE].filter(Boolean).join(" · ")}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>Annuler</Button>
          <Button type="submit" form="sale-duplicate" variant="pri" icon="duplicate" disabled={busy}>{busy ? "Création…" : "Dupliquer"}</Button>
        </>
      }
    >
      <form id="sale-duplicate" className="adat-form" onSubmit={submit}>
        <Field label="Date de vente">
          <input type="date" className="adat-inp" value={values.date} onChange={set("date")} required />
        </Field>
        <Field label="N° BC">
          <input className="adat-inp" inputMode="numeric" value={values.bc} onChange={set("bc")} required />
        </Field>
        <Field label="Vendeur">
          <input className="adat-inp" value={values.seller} onChange={set("seller")} />
        </Field>
        <Field label="Désignation">
          <input className="adat-inp" value={values.work} onChange={set("work")} />
        </Field>
        <Field label="Montant TTC">
          <input className="adat-inp num" inputMode="decimal" value={values.ttc} onChange={set("ttc")} />
        </Field>
        <Field label={vat === null ? "Montant HT" : `Montant HT (TVA ${String(vat).replace(".", ",")} %)`}>
          <input className="adat-inp num" inputMode="decimal" value={values.ht} onChange={set("ht")} />
        </Field>
        <p className="adat-mute" style={{ gridColumn: "1 / -1", margin: 0 }}>
          Les coordonnées du client sont reprises, pas les paiements ni les dates de chantier. La vente apparaîtra aussi dans le planning du jour choisi.
        </p>
        {error && <div style={{ gridColumn: "1 / -1" }}><ErrorNote>{error}</ErrorNote></div>}
      </form>
    </Dialog>
  );
}
