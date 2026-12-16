"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import { MyDocument } from "@/components/SaleDetails";
import { toast } from "react-toastify";
import { Page, Card, Button, Field, Chip, Loading, FormSkeleton } from "@/components/adat/ui";
import { Icon } from "@/components/adat/icons";

// PDF components (client-side only)
const PDFViewer = dynamic(
  () => import("@react-pdf/renderer").then(m => m.PDFViewer),
  { ssr: false, loading: () => <PDFSkeleton /> }
);
const PDFDownloadLink = dynamic(
  () => import("@react-pdf/renderer").then(m => m.PDFDownloadLink),
  { ssr: false }
);

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
const toISO = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? "" : dt.toISOString().split("T")[0];
};

// ─────────────────────────────────────────────────────────────
// PDF Skeleton
// ─────────────────────────────────────────────────────────────
const PDFSkeleton = () => (
  <div className="grid h-full"><Loading>Génération du PDF…</Loading></div>
);

// ─────────────────────────────────────────────────────────────
// Champ de formulaire
// ─────────────────────────────────────────────────────────────
const TextField = ({ label, type = "text", value, onChange, placeholder, all }) => (
  <Field label={label} all={all}>
    <input type={type} value={value || ""} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="adat-inp" />
  </Field>
);

const SelectField = ({ label, value, onChange, options }) => (
  <Field label={label}>
    <select value={value || ""} onChange={e => onChange(e.target.value)} className="adat-inp">
      <option value="">—</option>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  </Field>
);

// ─────────────────────────────────────────────────────────────
// Section draggable
// ─────────────────────────────────────────────────────────────
const Section = ({ id, title, children, dragHandlers }) => {
  const { onDragStart, onDragOver, onDrop, onDragEnd, isDraggingOver } = dragHandlers(id);

  return (
    <Card
      title={title}
      action={
        <span className="adat-mute" title="Glisser pour réorganiser" style={{ width: 15, cursor: "grab" }}><Icon name="widgets" /></span>
      }
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      style={isDraggingOver ? { outline: "2px solid var(--ax-accent-strong)" } : undefined}
    >
      <div className="adat-form">{children}</div>
    </Card>
  );
};

// ─────────────────────────────────────────────────────────────
// Dropzone image
// ─────────────────────────────────────────────────────────────
const ImageDropzone = ({ label, value, onChange }) => {
  const [draggingFile, setDraggingFile] = useState(false);
  const inputRef = useRef(null);

  const readFile = (file) => {
    if (!file?.type.startsWith("image/")) return toast.error("Fichier image requis");
    const reader = new FileReader();
    reader.onload = (e) => onChange(e.target.result);
    reader.readAsDataURL(file);
  };

  return (
    <div className="adat-f all">
      <span className="l">{label}</span>
      <div
        onDragOver={e => { e.preventDefault(); setDraggingFile(true); }}
        onDragLeave={() => setDraggingFile(false)}
        onDrop={e => { e.preventDefault(); setDraggingFile(false); readFile(e.dataTransfer.files[0]); }}
        onClick={() => inputRef.current?.click()}
        className="adat-mute grid place-items-center"
        style={{
          height: 96, padding: 4, borderRadius: 10, cursor: "pointer",
          border: `1px dashed ${draggingFile ? "var(--ax-accent-strong)" : "var(--ax-ink3)"}`,
          background: draggingFile ? "var(--ax-soft)" : "var(--ax-field)",
        }}
      >
        {value
          ? <img src={value} alt="Aperçu" className="w-full object-contain" style={{ height: 86 }} />
          : "Glisser une image ici"}
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={e => readFile(e.target.files[0])} />
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// Page principale
// ─────────────────────────────────────────────────────────────
export default function PDFEditorPage() {
  const { id } = useParams();

  const [form, setForm]           = useState(null);
  const [pdfData, setPdfData]     = useState(null); // version debounced pour le PDF
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);
  const [sections, setSections]   = useState(["client","vente","travaux","planification"]);
  const debounceRef = useRef(null);
  const dragSrc     = useRef(null);
  const [dragOver, setDragOver]   = useState(null);

  // Fetch
  useEffect(() => {
    fetch(`/api/ventes/${id}`)
      .then(r => r.json())
      .then(d => {
        const s = d.data || {};
        const normalized = {
          ...s,
          "DATE DE VENTE":     toISO(s["DATE DE VENTE"]),
          "PREVISION CHANTIER": toISO(s["PREVISION CHANTIER"]),
          "DATE PIT":           toISO(s["DATE PIT"]),
          "DATE TRAVAUX":       toISO(s["DATE TRAVAUX"]),
        };
        setForm(normalized);
        setPdfData(normalized);
      })
      .finally(() => setLoading(false));
  }, [id]);

  // Mise à jour champ
  const setField = useCallback((key, val) => {
    setForm(f => {
      const next = { ...f, [key]: val };
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => setPdfData({ ...next }), 600);
      return next;
    });
  }, []);

  // Sauvegarde
  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/ventes/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error(await res.text());
      const { data } = await res.json();
      setForm(data);
      setPdfData(data);
      toast.success("Sauvegardé !");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Drag & drop sections
  const dragHandlers = (sectionId) => ({
    isDraggingOver: dragOver === sectionId,
    onDragStart: () => { dragSrc.current = sectionId; },
    onDragOver: (e) => { e.preventDefault(); setDragOver(sectionId); },
    onDrop: (e) => {
      e.preventDefault();
      if (!dragSrc.current || dragSrc.current === sectionId) return;
      setSections(prev => {
        const arr = [...prev];
        const from = arr.indexOf(dragSrc.current);
        const to   = arr.indexOf(sectionId);
        arr.splice(from, 1);
        arr.splice(to, 0, dragSrc.current);
        return arr;
      });
      setDragOver(null);
    },
    onDragEnd: () => { dragSrc.current = null; setDragOver(null); },
  });

  if (loading || !form) return (
    <>
      <Navbar />
      <Page title="Fiche client" back width="full"><FormSkeleton /></Page>
    </>
  );

  const SECTION_CONFIG = {
    client: {
      title: "Informations client",
      fields: (
        <>
          <SelectField label="Civilité" value={form["CIVILITE"]} onChange={v => setField("CIVILITE", v)} options={["M.","Mme","M. et Mme"]} />
          <TextField label="Nom *"    value={form["NOM DU CLIENT"]}   onChange={v => setField("NOM DU CLIENT", v)} />
          <TextField label="Prénom"   value={form["prenom"]}          onChange={v => setField("prenom", v)} />
          <TextField label="Téléphone" value={form["TELEPHONE"]}      onChange={v => setField("TELEPHONE", v)} />
          <TextField all label="Adresse" value={form["ADRESSE DU CLIENT"]} onChange={v => setField("ADRESSE DU CLIENT", v)} />
          <TextField label="Code postal" value={form["CP"]}   onChange={v => setField("CP", v)} />
          <TextField label="Ville"       value={form["VILLE"]} onChange={v => setField("VILLE", v)} />
          <TextField all label="Bâtiment / Code / Étage" value={form["CODE INTERP etage"]} onChange={v => setField("CODE INTERP etage", v)} />
        </>
      ),
    },
    vente: {
      title: "Informations vente",
      fields: (
        <>
          <TextField label="Date de vente" type="date" value={form["DATE DE VENTE"]} onChange={v => setField("DATE DE VENTE", v)} />
          <TextField label="N° BC"         value={form["NUMERO BC"]}                 onChange={v => setField("NUMERO BC", v)} />
          <TextField all label="Vendeur" value={form["VENDEUR"]} onChange={v => setField("VENDEUR", v)} />
          <TextField label="Montant TTC (€)" type="number" value={form["MONTANT TTC"]} onChange={v => setField("MONTANT TTC", v)} />
          <SelectField label="Taux TVA" value={form["TAUX TVA"]} onChange={v => setField("TAUX TVA", v)} options={["0%","5.5%","10%","20%"]} />
        </>
      ),
    },
    travaux: {
      title: "Nature des travaux",
      fields: (
        <>
          <TextField all label="Désignation" value={form["DESIGNATION"]} onChange={v => setField("DESIGNATION", v)} />
          <TextField label="Quantité"    value={form["qte"]}        onChange={v => setField("qte", v)} />
          <TextField label="Surface"     value={form["SURFACE"]}    onChange={v => setField("SURFACE", v)} />
          <TextField all label="Emplacement" value={form["EMPLACEMENT"]} onChange={v => setField("EMPLACEMENT", v)} />
          <ImageDropzone label="Image / Photo (glisser-déposer)"
            value={form["_imageUrl"]}
            onChange={v => setField("_imageUrl", v)} />
        </>
      ),
    },
    planification: {
      title: "Planification",
      fields: (
        <>
          <TextField label="Prévision chantier" type="date" value={form["PREVISION CHANTIER"]} onChange={v => setField("PREVISION CHANTIER", v)} />
          <TextField label="Date RDV PIT"       type="date" value={form["DATE PIT"]}            onChange={v => setField("DATE PIT", v)} />
          <TextField label="Date travaux"       type="date" value={form["DATE TRAVAUX"]}         onChange={v => setField("DATE TRAVAUX", v)} />
        </>
      ),
    },
  };

  const client = [form["CIVILITE"], form["NOM DU CLIENT"] || "Client", form["prenom"]].filter(Boolean).join(" ");
  const address = [form["ADRESSE DU CLIENT"], form["CP"], form["VILLE"]].filter(Boolean).join(", ");
  const saveLabel = saving ? "Sauvegarde…" : "Sauvegarder";

  return (
    <>
      <Navbar />
      <Page
        title={client}
        sub={[form["NUMERO BC"] && `BC ${form["NUMERO BC"]}`, address].filter(Boolean).join(" · ")}
        back
        width="full"
        actions={
          <>
            {pdfData && (
              <PDFDownloadLink
                document={<MyDocument sale={pdfData} />}
                fileName={`fiche-${form["NOM DU CLIENT"]?.replace(/\s/g,"-")}-${form["NUMERO BC"]}.pdf`}
              >
                {({ loading: dl }) => <Button icon="download" disabled={dl}>Télécharger</Button>}
              </PDFDownloadLink>
            )}
            <Button variant="pri" icon="check" onClick={handleSave} disabled={saving}>{saveLabel}</Button>
          </>
        }
      >
        {/* Deux colonnes, une seule sous 900 px environ (fenêtres du bureau, mobile) */}
        <div className="adat-grid two" style={{ alignItems: "start", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))" }}>
          <div className="adat-stack">
            <p className="adat-mute">Glissez les sections pour les réorganiser.</p>
            {sections.map(id => {
              const cfg = SECTION_CONFIG[id];
              if (!cfg) return null;
              return (
                <Section key={id} id={id} title={cfg.title} dragHandlers={dragHandlers}>
                  {cfg.fields}
                </Section>
              );
            })}
            <div className="flex justify-end">
              <Button icon="check" onClick={handleSave} disabled={saving}>{saveLabel}</Button>
            </div>
          </div>

          {/* Collé en haut : l'aperçu reste visible pendant la saisie */}
          <Card
            flush
            title="Aperçu PDF"
            sub="Mise à jour automatique"
            action={<Chip tone="ok">En direct</Chip>}
            style={{
              position: "sticky", top: "calc(var(--ax-top) + 16px)", display: "flex", flexDirection: "column",
              height: "calc(100vh - var(--ax-top) - 130px)", minHeight: 420,
            }}
          >
            <div className="flex-1 min-h-0">
              {pdfData && (
                <PDFViewer style={{ display: "block", inlineSize: "100%", blockSize: "100%", border: "none" }}>
                  <MyDocument sale={pdfData} />
                </PDFViewer>
              )}
            </div>
          </Card>
        </div>
      </Page>
    </>
  );
}
