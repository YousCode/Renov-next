"use client";

// ----------------------------------------------------------
// EditSaleImproved.jsx – formulaire de mise à jour de vente
// JS pur (aucune annotation TS)
// - le <form> ne soumet jamais (submit natif bloqué)
// - Montant TTC n’éjecte plus le focus (Field mémoïsé hors composant)
// - TVA normalisée (nombre), virgules acceptées
// - bouton "Valider" = seule soumission via handleSubmit(onSubmit)
// ----------------------------------------------------------

import React, { useEffect, useState, memo } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { AppShell, Page, LoadingState, Notice } from "@/components/ui";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { useForm, Controller, useWatch } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { toast } from "react-toastify";
import { faFile, faCopy, faDownload, faArrowLeft, faCheck } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

//------------------------------------------------------------
// Constantes & helpers (JS only)
//------------------------------------------------------------
const TVA_MIN = 0;
const TVA_MAX = 20;

const parseNumber = (v) =>
  Number(String(v ?? "").replace("%", "").replace(",", ".").trim());
const isFiniteNum = (n) => Number.isFinite(n);

const DEFAULT_VALUES = {
  "DATE DE VENTE": new Date(),
  "NUMERO BC": "",
  CIVILITE: "",
  "NOM DU CLIENT": "",
  prenom: "",
  "ADRESSE DU CLIENT": "",
  "CODE INTERP etage": "",
  VILLE: "",
  CP: "",
  TELEPHONE: "",
  VENDEUR: "",
  DESIGNATION: "",
  "TAUX TVA": 10,
  "MONTANT TTC": "",
  "MONTANT HT": "",
  "MONTANT ANNULE": "",
  ETAT: "",
  "PREVISION CHANTIER": null,
  OBSERVATION: "",
};

const schema = yup.object({
  "NOM DU CLIENT": yup.string().required("Nom du client requis"),
  prenom: yup.string().required("Prénom requis"),
  "ADRESSE DU CLIENT": yup.string().required("Adresse requise"),
  "TAUX TVA": yup
    .mixed()
    .transform((_, orig) => parseNumber(orig))
    .test("range", `Entre ${TVA_MIN}% et ${TVA_MAX}%`, (v) => isFiniteNum(v) && v >= TVA_MIN && v <= TVA_MAX)
    .required("Taux requis"),
  "MONTANT TTC": yup
    .mixed()
    .transform((_, orig) => parseNumber(orig))
    .test("pos", "Doit être positif", (v) => isFiniteNum(v) && v >= 0)
    .required("Montant TTC requis"),
});

//------------------------------------------------------------
// Field (défini hors composant + memo pour garder le focus)
//------------------------------------------------------------
const Field = memo(function Field({ label, name, children, errorText }) {
  return (
    <div>
      <label className="rh-label" htmlFor={name.replace(/\s+/g, "_")}>
        {label}
      </label>
      {children}
      {errorText && <p className="text-rh-danger text-[12px] mt-1.5">{errorText}</p>}
    </div>
  );
});

//------------------------------------------------------------
// Main component
//------------------------------------------------------------
const EditSaleImproved = () => {
  const router = useRouter();
  const { id } = useParams();
  const searchParams = useSearchParams();
  const queryDate = searchParams.get("date");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // React-Hook-Form
  const {
    control,
    handleSubmit,
    setValue,
    reset,
    getValues,
    formState: { errors },
  } = useForm({
    defaultValues: DEFAULT_VALUES,
    resolver: yupResolver(schema),
    mode: "onChange",
  });

  // Watch nécessaires
  const ttc = useWatch({ control, name: "MONTANT TTC" });
  const taux = useWatch({ control, name: "TAUX TVA" });

  //--------------------------------------------------------
  // Charge la vente existante
  //--------------------------------------------------------
  useEffect(() => {
    const fetchSale = async () => {
      try {
        const res = await fetch(`/api/ventes/${id}`);
        if (!res.ok) throw new Error(res.statusText);
        const data = await res.json();
        const sale = data.data || {};

        const dv = sale["DATE DE VENTE"] || queryDate || new Date().toISOString();
        const pc = sale["PREVISION CHANTIER"] || null;

        const rawTaux = parseNumber(sale["TAUX TVA"]);
        const tauxNum = isFiniteNum(rawTaux) ? Math.max(TVA_MIN, Math.min(TVA_MAX, rawTaux)) : 10;

        reset({
          ...DEFAULT_VALUES,
          ...sale,
          "DATE DE VENTE": dv ? new Date(dv) : new Date(),
          "PREVISION CHANTIER": pc ? new Date(pc) : null,
          "TAUX TVA": tauxNum,
        });
      } catch (err) {
        setError(err.message || "Erreur lors du chargement");
      } finally {
        setLoading(false);
      }
    };
    fetchSale();
  }, [id, queryDate, reset]);

  //--------------------------------------------------------
  // Calcul dynamique du HT sur changement TVA / TTC
  //--------------------------------------------------------
  useEffect(() => {
    const ttcNum = parseNumber(ttc);
    const tauxNum = isFiniteNum(parseNumber(taux)) ? parseNumber(taux) : 10;
    if (isFiniteNum(ttcNum)) {
      const ht = ttcNum / (1 + tauxNum / 100);
      setValue("MONTANT HT", ht.toFixed(2), { shouldValidate: false, shouldDirty: true });
    }
  }, [ttc, taux, setValue]);

  //--------------------------------------------------------
  // Soumission (uniquement via le bouton "Valider")
  //--------------------------------------------------------
  const onSubmit = async (values) => {
    try {
      const payload = {
        ...values,
        "TAUX TVA": isFiniteNum(values["TAUX TVA"]) ? Number(values["TAUX TVA"]) : 10,
        "MONTANT TTC": isFiniteNum(parseNumber(values["MONTANT TTC"])) ? String(parseNumber(values["MONTANT TTC"])) : "0",
        "MONTANT HT": isFiniteNum(parseNumber(values["MONTANT HT"])) ? String(parseNumber(values["MONTANT HT"])) : "0",
        "DATE DE VENTE":
          values["DATE DE VENTE"] instanceof Date ? values["DATE DE VENTE"].toISOString() : values["DATE DE VENTE"],
        "PREVISION CHANTIER": values["PREVISION CHANTIER"]
          ? values["PREVISION CHANTIER"] instanceof Date
            ? values["PREVISION CHANTIER"].toISOString()
            : values["PREVISION CHANTIER"]
          : "",
      };

      const res = await fetch(`/api/ventes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text());
      toast.success("Vente enregistrée");
      setTimeout(() => router.back(), 1200);
    } catch (err) {
      toast.error(err.message || "Erreur lors de l’enregistrement");
    }
  };

  //--------------------------------------------------------
  // CSV helpers
  //--------------------------------------------------------
  const copyCSV = (data) => {
    const csvLine = Object.values(data).join(";");
    navigator.clipboard.writeText(csvLine).then(() => toast.success("CSV copié !"));
  };

  const downloadCSV = (data) => {
    const csv = [Object.keys(data).join(";"), Object.values(data).join(";")].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vente_${id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  //--------------------------------------------------------
  if (loading) return <AppShell><LoadingState label="Chargement de la vente…" /></AppShell>;
  if (error)
    return (
      <AppShell>
        <Page size="narrow">
          <Notice
            tone="danger"
            title="Cette vente n'a pas pu être chargée"
            action={<button onClick={() => router.back()} className="rh-btn rh-btn-ghost h-9">Retour</button>}
          >
            {error}
          </Notice>
        </Page>
      </AppShell>
    );

  const clientLabel = [getValues("NOM DU CLIENT"), getValues("prenom")].filter(Boolean).join(" ");

  return (
    <AppShell>
      <Page size="default" className="max-w-5xl pb-28">
        <button onClick={() => router.back()} className="rh-btn rh-btn-quiet h-8 px-2 -ml-2 mb-4 text-[13px]">
          <FontAwesomeIcon icon={faArrowLeft} className="w-3 h-3" />
          Retour
        </button>
        <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mb-8">
          <div className="min-w-0">
            <h1 className="rh-title">Modifier la vente</h1>
            {clientLabel && <p className="rh-sub mt-2 truncate">{clientLabel}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => router.push(`/file/details/${id}`)} className="rh-btn rh-btn-ghost">
              <FontAwesomeIcon icon={faFile} className="w-3.5 h-3.5 text-rh-muted" /> Fiche de pose
            </button>
            <button type="button" onClick={() => copyCSV(getValues())} className="rh-btn rh-btn-ghost">
              <FontAwesomeIcon icon={faCopy} className="w-3.5 h-3.5 text-rh-muted" /> Copier CSV
            </button>
            <button type="button" onClick={() => downloadCSV(getValues())} className="rh-btn rh-btn-ghost">
              <FontAwesomeIcon icon={faDownload} className="w-3.5 h-3.5 text-rh-muted" /> Télécharger CSV
            </button>
          </div>
        </header>

        {/* ⚠️ On neutralise TOTALEMENT le submit natif du formulaire */}
        <form
          onSubmit={(e) => e.preventDefault()} // ← le form ne soumet JAMAIS
          onKeyDownCapture={(e) => {
            // Sécurité globale : bloque Enter au niveau du form
            if (e.key === "Enter") e.preventDefault();
          }}
          noValidate
          className="rh-card divide-y divide-rh-line/70 text-sm"
        >
          <section className="grid gap-x-8 gap-y-5 p-6 sm:p-8 lg:grid-cols-[220px_1fr]">
            <div>
              <h2 className="rh-h2">Vente</h2>
              <p className="text-[13px] text-rh-muted mt-1">Bon de commande, vendeur et état du dossier.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
            <Field label="Date de vente" name="DATE DE VENTE" errorText={errors["DATE DE VENTE"]?.message}>
              <Controller
                control={control}
                name="DATE DE VENTE"
                render={({ field }) => (
                  <DatePicker
                    id="DATE_DE_VENTE"
                    selected={field.value}
                    onChange={field.onChange}
                    className="rh-input rh-num"
                    dateFormat="dd/MM/yyyy"
                  />
                )}
              />
            </Field>
            <Field label="Numéro de bon de commande" name="NUMERO BC" errorText={errors["NUMERO BC"]?.message}>
              <Controller control={control} name="NUMERO BC" render={({ field }) => <input {...field} id="NUMERO_BC" className="rh-input" />} />
            </Field>
            <Field label="Vendeur" name="VENDEUR" errorText={errors["VENDEUR"]?.message}>
              <Controller control={control} name="VENDEUR" render={({ field }) => <input {...field} id="VENDEUR" className="rh-input" />} />
            </Field>
            <Field label="État" name="ETAT" errorText={errors["ETAT"]?.message}>
              <Controller
                control={control}
                name="ETAT"
                render={({ field }) => (
                  <select {...field} id="ETAT" className="rh-input">
                    <option value="">Sélectionner…</option>
                    <option value="En attente">En attente</option>
                    <option value="Confirmé">Confirmé</option>
                    <option value="Annulé">Annulé</option>
                  </select>
                )}
              />
            </Field>
            <Field label="Prévision chantier" name="PREVISION CHANTIER" errorText={errors["PREVISION CHANTIER"]?.message}>
              <Controller
                control={control}
                name="PREVISION CHANTIER"
                render={({ field }) => (
                  <DatePicker
                    id="PREVISION_CHANTIER"
                    selected={field.value}
                    onChange={field.onChange}
                    className="rh-input rh-num"
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Choisir une date"
                  />
                )}
              />
            </Field>
            </div>
          </section>
          <section className="grid gap-x-8 gap-y-5 p-6 sm:p-8 lg:grid-cols-[220px_1fr]">
            <div>
              <h2 className="rh-h2">Client</h2>
              <p className="text-[13px] text-rh-muted mt-1">Coordonnées et adresse d&apos;intervention.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
            <Field label="Civilité" name="CIVILITE" errorText={errors["CIVILITE"]?.message}>
              <Controller control={control} name="CIVILITE" render={({ field }) => <input {...field} id="CIVILITE" className="rh-input" />} />
            </Field>
            <Field label="Téléphone" name="TELEPHONE" errorText={errors["TELEPHONE"]?.message}>
              <Controller control={control} name="TELEPHONE" render={({ field }) => <input {...field} id="TELEPHONE" inputMode="tel" className="rh-input" />} />
            </Field>
            <Field label="Nom" name="NOM DU CLIENT" errorText={errors["NOM DU CLIENT"]?.message}>
              <Controller control={control} name="NOM DU CLIENT" render={({ field }) => <input {...field} id="NOM_DU_CLIENT" className="rh-input" />} />
            </Field>
            <Field label="Prénom" name="prenom" errorText={errors["prenom"]?.message}>
              <Controller control={control} name="prenom" render={({ field }) => <input {...field} id="prenom" className="rh-input" />} />
            </Field>
            <div className="sm:col-span-2"><Field label="Adresse" name="ADRESSE DU CLIENT" errorText={errors["ADRESSE DU CLIENT"]?.message}>
              <Controller
                control={control}
                name="ADRESSE DU CLIENT"
                render={({ field }) => (
                  <AddressAutocomplete
                    value={field.value}
                    onChange={field.onChange}
                    className="rh-input"
                    inputProps={{ id: "ADRESSE_DU_CLIENT" }}
                    onSelect={({ address, city, postcode }) => {
                      field.onChange(address);
                      if (city) setValue("VILLE", city, { shouldValidate: true, shouldDirty: true });
                      if (postcode) setValue("CP", postcode, { shouldValidate: true, shouldDirty: true });
                    }}
                  />
                )}
              />
            </Field></div>
            <div className="sm:col-span-2"><Field label="Bâtiment, code, étage" name="CODE INTERP etage" errorText={errors["CODE INTERP etage"]?.message}>
              <Controller control={control} name="CODE INTERP etage" render={({ field }) => <input {...field} id="CODE_INTERP_etage" className="rh-input" />} />
            </Field></div>
            <Field label="Ville" name="VILLE" errorText={errors["VILLE"]?.message}>
              <Controller control={control} name="VILLE" render={({ field }) => <input {...field} id="VILLE" className="rh-input" />} />
            </Field>
            <Field label="Code postal" name="CP" errorText={errors["CP"]?.message}>
              <Controller control={control} name="CP" render={({ field }) => <input {...field} id="CP" inputMode="numeric" className="rh-input" />} />
            </Field>
            </div>
          </section>
          <section className="grid gap-x-8 gap-y-5 p-6 sm:p-8 lg:grid-cols-[220px_1fr]">
            <div>
              <h2 className="rh-h2">Travaux et montants</h2>
              <p className="text-[13px] text-rh-muted mt-1">Le montant HT se calcule à partir du TTC et du taux de TVA.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
            <div className="sm:col-span-2"><Field label="Désignation" name="DESIGNATION" errorText={errors["DESIGNATION"]?.message}>
              <Controller control={control} name="DESIGNATION" render={({ field }) => <input {...field} id="DESIGNATION" className="rh-input" />} />
            </Field></div>
            <Field label="Taux de TVA" name="TAUX TVA" errorText={errors["TAUX TVA"]?.message}>
              <Controller
                control={control}
                name="TAUX TVA"
                render={({ field }) => (
                  <select
                    {...field}
                    id="TAUX_TVA"
                    value={field.value ?? 10}
                    onChange={(e) => field.onChange(parseNumber(e.target.value))}
                    className="rh-input rh-num"
                  >
                    {[0, 5.5, 10, 20].map((v) => (
                      <option key={v} value={v}>
                        {v}%
                      </option>
                    ))}
                  </select>
                )}
              />
            </Field>
            <Field label="Montant TTC" name="MONTANT TTC" errorText={errors["MONTANT TTC"]?.message}>
              <Controller
                control={control}
                name="MONTANT TTC"
                render={({ field }) => (
                  <div className="relative">
                    <input
                      id="MONTANT_TTC"
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      autoComplete="off"
                      {...field}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      onChange={(e) => {
                        const val = e.target.value.replace(",", ".");
                        field.onChange(val);
                      }}
                      className="rh-input rh-num pr-8"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-rh-muted pointer-events-none">€</span>
                  </div>
                )}
              />
            </Field>
            <Field label="Montant HT (calculé)" name="MONTANT HT" errorText={errors["MONTANT HT"]?.message}>
              <Controller control={control} name="MONTANT HT" render={({ field }) => (
                <div className="relative">
                  <input {...field} id="MONTANT_HT" readOnly className="rh-input rh-num pr-8" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-rh-muted pointer-events-none">€</span>
                </div>
              )} />
            </Field>
            <Field label="Montant annulé" name="MONTANT ANNULE" errorText={errors["MONTANT ANNULE"]?.message}>
              <Controller
                control={control}
                name="MONTANT ANNULE"
                render={({ field }) => (
                  <div className="relative">
                    <input
                      id="MONTANT_ANNULE"
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      autoComplete="off"
                      {...field}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                        }
                      }}
                      onChange={(e) => field.onChange(e.target.value.replace(",", "."))}
                      className="rh-input rh-num pr-8"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-rh-muted pointer-events-none">€</span>
                  </div>
                )}
              />
            </Field>
            <div className="sm:col-span-2"><Field label="Observation" name="OBSERVATION" errorText={errors["OBSERVATION"]?.message}>
              <Controller control={control} name="OBSERVATION" render={({ field }) => <input {...field} id="OBSERVATION" className="rh-input" />} />
            </Field></div>
            </div>
          </section>
        </form>
      </Page>

      {/* Barre d'enregistrement */}
      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-rh-line bg-white/90 backdrop-blur">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <p className="text-[13px] text-rh-muted hidden sm:block">
            {Object.keys(errors).length > 0
              ? <span className="text-rh-danger">Corrigez les champs signalés avant d&apos;enregistrer.</span>
              : "Les modifications sont enregistrées sur la vente."}
          </p>
          <div className="flex gap-2 ml-auto">
            <button type="button" onClick={() => router.back()} className="rh-btn rh-btn-ghost">Annuler</button>
            {/* ✅ Unique manière d'envoyer le formulaire */}
            <button type="button" onClick={handleSubmit(onSubmit)} className="rh-btn rh-btn-primary px-5">
              <FontAwesomeIcon icon={faCheck} className="w-3.5 h-3.5" /> Enregistrer
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
};

export default EditSaleImproved;
