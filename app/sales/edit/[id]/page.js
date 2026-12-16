"use client";

// ----------------------------------------------------------
// EditSaleImproved.jsx – formulaire de mise à jour de vente
// JS pur (aucune annotation TS)
// - le <form> ne soumet jamais (submit natif bloqué)
// - Montant TTC n’éjecte plus le focus (Field mémoïsé hors composant)
// - TVA normalisée (nombre), virgules acceptées
// - boutons "Valider" (en-tête et bas de page) = seule soumission via handleSubmit(onSubmit)
// ----------------------------------------------------------

import React, { useEffect, useState, memo } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import { goBack } from "@/components/adat/events";
import Navbar from "@/components/Navbar";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { useForm, Controller, useWatch } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import { toast } from "react-toastify";
import { Page, Card, Button, FormSkeleton, ErrorNote } from "@/components/adat/ui";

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
// Pas le Field du kit : son <label> englobe le contrôle, et un clic dans le calendrier
// serait renvoyé au champ, ce qui rouvrirait le calendrier.
const fieldId = (name) => name.replace(/\s+/g, "_");

const Field = memo(function Field({ label, name, all, children, errorText }) {
  return (
    <div className={all ? "adat-f all" : "adat-f"}>
      <label className="l" htmlFor={fieldId(name)}>{label}</label>
      {children}
      {errorText && <span className="h" role="alert" style={{ color: "var(--ax-bad)" }}>{errorText}</span>}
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
  const [nom, prenom, bc, dateVente] = useWatch({ control, name: ["NOM DU CLIENT", "prenom", "NUMERO BC", "DATE DE VENTE"] });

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
      toast.success("Vente mise à jour !");
      setTimeout(() => goBack(router), 1200);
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
  if (loading || error) {
    return (
      <>
        <Navbar />
        <Page title="Modifier la vente" back>
          {error ? <ErrorNote>Erreur : {error}</ErrorNote> : <FormSkeleton />}
        </Page>
      </>
    );
  }

  const client = [nom, prenom].filter(Boolean).join(" ");
  const soldOn = dateVente ? new Date(dateVente) : null;
  const sub = [
    client && "Modifier la vente",
    bc && `BC ${bc}`,
    soldOn && !isNaN(soldOn.getTime()) && soldOn.toLocaleDateString("fr-FR"),
  ].filter(Boolean).join(" · ");

  return (
    <>
      <Navbar />
      <Page
        title={client || "Modifier la vente"}
        sub={sub}
        back
        actions={
          <>
            <Button icon="file" onClick={() => router.push(`/file/details/${id}`)}>Fichier</Button>
            <Button icon="copy" onClick={() => copyCSV(getValues())}>Copier CSV</Button>
            <Button icon="download" onClick={() => downloadCSV(getValues())}>Télécharger CSV</Button>
            <Button variant="pri" icon="check" onClick={handleSubmit(onSubmit)}>Valider</Button>
          </>
        }
      >
        {/* On neutralise totalement le submit natif : seuls les boutons « Valider » envoient le formulaire */}
        <form
          onSubmit={(e) => e.preventDefault()}
          onKeyDownCapture={(e) => {
            // Sécurité globale : bloque Enter au niveau du form
            if (e.key === "Enter") e.preventDefault();
          }}
          noValidate
          className="adat-stack"
        >
          {/* zIndex décroissant : la liste d'adresses et les calendriers passent au-dessus de la carte suivante */}
          <Card title="Client" over style={{ zIndex: 23 }}>
            <div className="adat-form">
              <Field label="Civilité" name="CIVILITE" errorText={errors["CIVILITE"]?.message}>
                <Controller control={control} name="CIVILITE" render={({ field }) => <input {...field} id={fieldId("CIVILITE")} className="adat-inp" />} />
              </Field>
              <Field label="Nom" name="NOM DU CLIENT" errorText={errors["NOM DU CLIENT"]?.message}>
                <Controller control={control} name="NOM DU CLIENT" render={({ field }) => <input {...field} id={fieldId("NOM DU CLIENT")} className="adat-inp" />} />
              </Field>
              <Field label="Prénom" name="prenom" errorText={errors["prenom"]?.message}>
                <Controller control={control} name="prenom" render={({ field }) => <input {...field} id={fieldId("prenom")} className="adat-inp" />} />
              </Field>
              <Field label="Téléphone" name="TELEPHONE" errorText={errors["TELEPHONE"]?.message}>
                <Controller control={control} name="TELEPHONE" render={({ field }) => <input {...field} id={fieldId("TELEPHONE")} className="adat-inp" />} />
              </Field>
              <Field label="Adresse" name="ADRESSE DU CLIENT" all errorText={errors["ADRESSE DU CLIENT"]?.message}>
                <Controller
                  control={control}
                  name="ADRESSE DU CLIENT"
                  render={({ field }) => (
                    <AddressAutocomplete
                      value={field.value}
                      onChange={field.onChange}
                      onSelect={({ address, city, postcode }) => {
                        field.onChange(address);
                        if (city) setValue("VILLE", city, { shouldValidate: true, shouldDirty: true });
                        if (postcode) setValue("CP", postcode, { shouldValidate: true, shouldDirty: true });
                      }}
                      inputProps={{ id: fieldId("ADRESSE DU CLIENT") }}
                    />
                  )}
                />
              </Field>
              <Field label="Code postal" name="CP" errorText={errors["CP"]?.message}>
                <Controller control={control} name="CP" render={({ field }) => <input {...field} id={fieldId("CP")} className="adat-inp" />} />
              </Field>
              <Field label="Ville" name="VILLE" errorText={errors["VILLE"]?.message}>
                <Controller control={control} name="VILLE" render={({ field }) => <input {...field} id={fieldId("VILLE")} className="adat-inp" />} />
              </Field>
              <Field label="Code, interphone, étage" name="CODE INTERP etage" errorText={errors["CODE INTERP etage"]?.message}>
                <Controller control={control} name="CODE INTERP etage" render={({ field }) => <input {...field} id={fieldId("CODE INTERP etage")} className="adat-inp" />} />
              </Field>
            </div>
          </Card>

          <Card title="Vente" over style={{ zIndex: 22 }}>
            <div className="adat-form">
              <Field label="Date de vente" name="DATE DE VENTE" errorText={errors["DATE DE VENTE"]?.message}>
                <Controller
                  control={control}
                  name="DATE DE VENTE"
                  render={({ field }) => (
                    <DatePicker
                      id={fieldId("DATE DE VENTE")}
                      selected={field.value}
                      onChange={field.onChange}
                      className="adat-inp"
                      wrapperClassName="w-full"
                      dateFormat="dd/MM/yyyy"
                    />
                  )}
                />
              </Field>
              <Field label="N° BC" name="NUMERO BC" errorText={errors["NUMERO BC"]?.message}>
                <Controller control={control} name="NUMERO BC" render={({ field }) => <input {...field} id={fieldId("NUMERO BC")} className="adat-inp" />} />
              </Field>
              <Field label="Vendeur" name="VENDEUR" errorText={errors["VENDEUR"]?.message}>
                <Controller control={control} name="VENDEUR" render={({ field }) => <input {...field} id={fieldId("VENDEUR")} className="adat-inp" />} />
              </Field>
              <Field label="État" name="ETAT" errorText={errors["ETAT"]?.message}>
                <Controller
                  control={control}
                  name="ETAT"
                  render={({ field }) => (
                    <select {...field} id={fieldId("ETAT")} className="adat-inp">
                      <option value="">Sélectionner…</option>
                      <option value="En attente">En attente</option>
                      <option value="Confirmé">Confirmé</option>
                      <option value="Annulé">Annulé</option>
                    </select>
                  )}
                />
              </Field>
              <Field label="Désignation" name="DESIGNATION" all errorText={errors["DESIGNATION"]?.message}>
                <Controller control={control} name="DESIGNATION" render={({ field }) => <input {...field} id={fieldId("DESIGNATION")} className="adat-inp" />} />
              </Field>
            </div>
          </Card>

          <Card title="Montants">
            <div className="adat-form">
              <Field label="Taux TVA (%)" name="TAUX TVA" errorText={errors["TAUX TVA"]?.message}>
                <Controller
                  control={control}
                  name="TAUX TVA"
                  render={({ field }) => (
                    <select
                      {...field}
                      id={fieldId("TAUX TVA")}
                      value={field.value ?? 10}
                      onChange={(e) => field.onChange(parseNumber(e.target.value))}
                      className="adat-inp"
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
                    <input
                      id={fieldId("MONTANT TTC")}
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
                      className="adat-inp num"
                    />
                  )}
                />
              </Field>
              <Field label="Montant HT (calculé)" name="MONTANT HT" errorText={errors["MONTANT HT"]?.message}>
                <Controller control={control} name="MONTANT HT" render={({ field }) => <input {...field} id={fieldId("MONTANT HT")} readOnly className="adat-inp num" />} />
              </Field>
              <Field label="Montant annulé" name="MONTANT ANNULE" errorText={errors["MONTANT ANNULE"]?.message}>
                <Controller
                  control={control}
                  name="MONTANT ANNULE"
                  render={({ field }) => (
                    <input
                      id={fieldId("MONTANT ANNULE")}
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
                      className="adat-inp num"
                    />
                  )}
                />
              </Field>
            </div>
          </Card>

          <Card title="Chantier" over style={{ zIndex: 21 }}>
            <div className="adat-form">
              <Field label="Prévision chantier" name="PREVISION CHANTIER" errorText={errors["PREVISION CHANTIER"]?.message}>
                <Controller
                  control={control}
                  name="PREVISION CHANTIER"
                  render={({ field }) => (
                    <DatePicker
                      id={fieldId("PREVISION CHANTIER")}
                      selected={field.value}
                      onChange={field.onChange}
                      className="adat-inp"
                      wrapperClassName="w-full"
                      dateFormat="dd/MM/yyyy"
                      placeholderText="Choisir une date"
                    />
                  )}
                />
              </Field>
              <Field label="Observation" name="OBSERVATION" all errorText={errors["OBSERVATION"]?.message}>
                <Controller control={control} name="OBSERVATION" render={({ field }) => <input {...field} id={fieldId("OBSERVATION")} className="adat-inp" />} />
              </Field>
            </div>
          </Card>

          <div className="flex justify-end">
            <Button icon="check" onClick={handleSubmit(onSubmit)}>Valider</Button>
          </div>
        </form>
      </Page>
    </>
  );
};

export default EditSaleImproved;
