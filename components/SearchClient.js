"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Page, PageHeader, Panel, Kpi, EtatChip } from "@/components/ui";
import { heure, euros, etatKey, dayKey } from "@/lib/planning";

const digits = (v) => String(v ?? "").replace(/\D/g, "");
const fmtTel = (v) => digits(v).replace(/(\d{2})(?=\d)/g, "$1 ");
const fmtDate = (v) => {
  const d = new Date(v);
  return isNaN(d) ? "—" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};
// anciens enregistrements : le montant TTC a parfois une espace en fin de nom de champ
const ttc = (s) => Number(s?.["MONTANT TTC"] ?? s?.["MONTANT TTC "]) || 0;

/** Page client : toutes ses ventes, chargées depuis le serveur (?nom=…&tel=…) */
export default function SearchClient() {
  const params = useSearchParams();
  const nom = params.get("nom") || "";
  const tel = params.get("tel") || "";
  const reqKey = `${nom}|${tel}`;
  const [state, setState] = useState({ key: null, sales: [], error: null });

  useEffect(() => {
    if (!nom && !tel) return;
    let cancelled = false;
    const p = new URLSearchParams();
    if (nom) p.set("nom", nom);
    if (tel) p.set("tel", tel);
    fetch(`/api/ventes/client?${p}`, { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Session expirée, reconnectez-vous." : "Chargement impossible.");
        return r.json();
      })
      .then((d) => !cancelled && setState({ key: reqKey, sales: d.data || [], error: null }))
      .catch((e) => !cancelled && setState({ key: reqKey, sales: [], error: e.message }));
    return () => { cancelled = true; };
  }, [nom, tel, reqKey]);

  const loading = (nom || tel) && state.key !== reqKey;
  const sales = state.sales;
  const last = sales[0]; // l'API trie du plus récent au plus ancien

  const stats = useMemo(() => {
    let signed = 0, dv = 0;
    for (const s of sales) if (etatKey(s["ETAT"]) === "DV") { dv++; signed += ttc(s); }
    return { signed, dv };
  }, [sales]);

  if (!nom && !tel) {
    return (
      <Page>
        <PageHeader eyebrow="Client" title="Client introuvable" sub="Ouvrez un client depuis la recherche." />
        <Link href="/explorer" className="btn">‹ Chercher un client</Link>
      </Page>
    );
  }

  // coordonnées : la valeur la plus récente renseignée, toutes ventes confondues
  const pick = (k) => sales.find((s) => String(s?.[k] ?? "").trim())?.[k] || "";
  const prenom = pick("prenom");
  const adresse = [pick("ADRESSE DU CLIENT"), [pick("CP"), pick("VILLE")].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const telAff = pick("TELEPHONE") || tel;

  return (
    <Page>
      <PageHeader
        eyebrow={<Link href="/explorer" className="hover:text-ink transition-colors">‹ Clients</Link>}
        title={<>{last?.["NOM DU CLIENT"] || nom}{prenom ? <> <em>{prenom}</em></> : null}</>}
        sub={loading ? "Chargement…" : [fmtTel(telAff), adresse].filter(Boolean).join(" · ")}
      >
        {digits(telAff) && (
          <a href={`tel:${digits(telAff)}`} className="btn btn-primary">Appeler</a>
        )}
        {adresse && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(adresse)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
          >
            Itinéraire
          </a>
        )}
      </PageHeader>

      {state.error && <p className="mb-4 text-bad">{state.error}</p>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6">
        <Kpi label="Ventes" value={sales.length} hint={sales.length > 1 ? "rendez-vous et ventes" : "rendez-vous"} loading={loading} />
        <Kpi label="Signé" value={euros(stats.signed)} hint={`${stats.dv} vente${stats.dv > 1 ? "s" : ""} DV · TTC`} loading={loading} />
        <Kpi label="Dernier RDV" value={last ? new Date(last["DATE DE VENTE"]).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }) : "—"} hint={last ? new Date(last["DATE DE VENTE"]).getUTCFullYear() : ""} loading={loading} />
        <Kpi label="Vendeur" value={last?.["VENDEUR"] || "—"} hint="dernier rendez-vous" loading={loading} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-4 [&>*]:min-w-0">
        <Panel title="Historique" sub={loading ? "" : `${sales.length} élément${sales.length > 1 ? "s" : ""}, du plus récent au plus ancien`}>
          {loading ? (
            <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="h-16 rounded-lg bg-soft animate-pulse" />)}</div>
          ) : sales.length === 0 ? (
            <p className="text-ink-3 py-6 text-center">Aucune vente trouvée pour ce client.</p>
          ) : (
            <ol className="relative border-l border-line-2 ml-2">
              {sales.map((s) => (
                <li key={s._id} className="pl-5 pb-4 last:pb-0 relative">
                  <span className="absolute -left-[5px] top-2 w-[9px] h-[9px] rounded-full bg-paper border border-ink-3" />
                  <Link href={`/file/details/${s._id}`} className="block rounded-lg px-3 py-2.5 -mx-1 hover:bg-soft transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-[18px]">
                        {fmtDate(s["DATE DE VENTE"])} <span className="text-ink-3 text-[14px]">· {heure(s["DATE DE VENTE"])}</span>
                      </span>
                      <EtatChip etat={s["ETAT"]} />
                    </div>
                    <div className="mt-1 text-[13.5px] text-ink-2">
                      {[s["DESIGNATION"], s["VENDEUR"] && `vendeur ${s["VENDEUR"]}`].filter(Boolean).join(" · ") || "—"}
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-ink-3 flex flex-wrap gap-x-3">
                      {s["NUMERO BC"] && <span>BC {s["NUMERO BC"]}</span>}
                      {ttc(s) > 0 && <span>{euros(ttc(s))} TTC</span>}
                    </div>
                  </Link>
                  <Link href={`/dates/${dayKey(s)}`} className="ml-2 text-[12px] text-ink-3 hover:text-ink underline underline-offset-4 decoration-line">
                    Voir le planning de ce jour
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Coordonnées">
          {[
            ["Civilité", pick("CIVILITE")],
            ["Nom", last?.["NOM DU CLIENT"] || nom],
            ["Prénom", prenom],
            ["Téléphone", fmtTel(telAff)],
            ["Adresse", pick("ADRESSE DU CLIENT")],
            ["Code postal", pick("CP")],
            ["Ville", pick("VILLE")],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2 border-t border-line-2 first:border-t-0 text-[13.5px]">
              <span className="text-ink-3">{k}</span>
              <b className="font-medium text-right">{loading ? "…" : v || "—"}</b>
            </div>
          ))}
          {last && (
            <Link href={`/file/details/${last._id}`} className="btn w-full mt-4">Modifier sur la dernière fiche</Link>
          )}
        </Panel>
      </div>
    </Page>
  );
}
