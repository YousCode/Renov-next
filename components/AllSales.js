"use client";

// --------------------------------------------
// Toutes les ventes (tableau « Tous les clients ») – habillage : kit ADAT (components/adat/ui.js)
// --------------------------------------------

import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  Page, Card, Button, Segmented, Field, SearchInput, Kpi, KpiSkeleton, TableSkeleton, Empty, ErrorNote, Dialog,
} from "./adat/ui";
import DuplicateSale from "./DuplicateSale";
import { keepCopiedSale } from "./adat/clip";
import { copyRich, tableHtml, tableText, xlsxBlob, download } from "./adat/excel";

// -----------------------------------------------
// Constantes & Helpers
// -----------------------------------------------
const ITEMS_PER_PAGE = 500;

const months = [
  "Janvier","Février","Mars","Avril","Mai","Juin",
  "Juillet","Août","Septembre","Octobre","Novembre","Décembre",
];

const normalizeString = (str) => {
  if (str === null || str === undefined || str === "") return "";
  return String(str).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
};

const formatDate = (dateStr) => {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  return isNaN(date.getTime()) ? "" : date.toLocaleDateString("fr-FR");
};

const formatNumber = (value) => {
  const number = parseFloat(value);
  if (isNaN(number)) return value || "";
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number);
};

const euros = (n) => new Intl.NumberFormat("fr-FR",{ style:"currency",currency:"EUR",maximumFractionDigits:0 }).format(n);

function calculateCommission(sale) {
  const caHT = parseFloat(sale["MONTANT HT"]) || 0;
  const percent = { T1: 0.2, T2: 0.17, T3: 0.15, T4: 0.12, T5: 0.1, T6: 0.06 }[sale["BAREME COM"]] ?? 0.1;
  return (caHT * percent).toFixed(2);
}

const parseTVA = (raw) => {
  const s = String(raw ?? "").replace("%","").replace(",",".").trim();
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  // borne douce : 0–20
  return Math.max(0, Math.min(20, n));
};

// -------------------------------------------------
// Nettoyage / déduplication
// -------------------------------------------------
function processSalesData(salesData) {
  const unique = [], seen = new Set();
  salesData.forEach((sale) => {
    const id = `${normalizeString(sale["NOM DU CLIENT"])}|${formatDate(sale["DATE DE VENTE"])}|${sale["MONTANT TTC"]}|${sale["VENDEUR"]}`;
    if (seen.has(id)) return; seen.add(id);

    let ht = parseFloat(sale["MONTANT HT"]);
    let ttc = parseFloat(sale["MONTANT TTC"]);
    let taux = parseTVA(sale["TAUX TVA"]);

    if (taux !== null) {
      if (isNaN(ttc) && !isNaN(ht)) ttc = ht * (1 + taux / 100);
      if (isNaN(ht) && !isNaN(ttc)) ht = ttc / (1 + taux / 100);
    }

    sale["MONTANT HT"] = (ht ?? 0).toFixed(2);
    sale["MONTANT TTC"] = (ttc ?? 0).toFixed(2);
    sale["TAUX TVA"]      = taux !== null ? `${taux}%` : "";
    sale["BAREME COM"]    = sale["BAREME COM"] || "T5";
    sale["MONTANT COMMISSIONS"] = calculateCommission(sale);

    unique.push(sale);
  });
  return unique;
}

// ------------------------------------------------------------------
// Colonnes : une seule définition pour l'écran, la copie et le fichier Excel
// ------------------------------------------------------------------
// Couleurs de l'échelle de commission (T5 reste neutre)
const BAREME_COLORS = { T1:"#C6EFD0",T2:"#CFE0FC",T3:"#E6D5FB",T4:"#F7EBB5",T6:"#F9CFCF" };

const col = (key,label,width,type="text",more={}) => ({ key,label,width,type,value:s=>s[key],...more });

const COLUMNS_ALL = [
  col("DATE DE VENTE","Date",100,"date"),
  col("NOM DU CLIENT","Client",150),
  col("prenom","Prénom",95),
  col("NUMERO BC","N° BC",85),
  col("ADRESSE DU CLIENT","Adresse",205),
  col("CODE INTERP etage","Code / étage",110),
  col("VILLE","Ville",125),
  col("CP","CP",68),
  col("TELEPHONE","Téléphone",108),
  col("VENDEUR","Vendeur",125),
  col("DESIGNATION","Désignation",210),
  col("TAUX TVA","TVA",65),
  col("MONTANT TTC","Montant TTC",125,"eur"),
  col("MONTANT HT","Montant HT",125,"eur"),
  col("PREVISION CHANTIER","Prévision",105,"date"),
  col("OBSERVATION","Observation",260),
];
const COLUMNS_MONTH = [
  ...["DATE DE VENTE","NOM DU CLIENT","VENDEUR","NUMERO BC","DESIGNATION","MONTANT TTC","TAUX TVA","MONTANT HT"]
    .map(k=>COLUMNS_ALL.find(c=>c.key===k)),
  col("BAREME COM","Barème",85,"text",{ fill:s=>BAREME_COLORS[s["BAREME COM"]] }),
  col("MONTANT COMMISSIONS","Commission",125,"eur"),
];

const isCancelled = (sale) => normalizeString(sale.ETAT).startsWith("annule");
const toneOf = (sale) =>
  isCancelled(sale) ? "bad" : !sale["ADRESSE DU CLIENT"] || !sale.VILLE ? "warn" : undefined;

const display = (c,sale) => {
  const v = c.value(sale);
  return c.type==="date" ? formatDate(v) : c.type==="eur" ? formatNumber(parseFloat(v)||0) : v;
};

const paidPercent = (sale) => {
  const ttc = parseFloat(sale["MONTANT TTC"])||0;
  const paid = (sale.payments||[]).reduce((s,p)=>s+(parseFloat(p.montant)||0),0);
  return ttc>0 ? Math.min(100,paid/ttc*100) : 0;
};

// ------------------------------------------------------------------
// Tableau des ventes : tri au clic sur un titre, paiements au double-clic sur une ligne
// ------------------------------------------------------------------
const ACTIONS = 196; // largeur de la colonne des boutons

const SalesTable = ({ sales,columns,sort,onSort,onDoubleClick,onEdit,onDetails,onCopy,onDuplicate,onHide }) => {
  // Cmd/Ctrl + C sur plusieurs lignes sélectionnées : mêmes colonnes et même style que le bouton Copier
  const onCopyRows = (e)=>{
    const sel = window.getSelection();
    if(!sel || sel.isCollapsed) return;
    const picked = [...e.currentTarget.querySelectorAll("tbody tr")].flatMap((tr,i)=>sel.containsNode(tr,true)?[sales[i]]:[]);
    if(picked.length<2) return;
    const head = sel.containsNode(e.currentTarget.querySelector("thead"),true);
    e.preventDefault();
    e.clipboardData.setData("text/html",tableHtml(columns,picked,toneOf,head));
    e.clipboardData.setData("text/plain",tableText(columns,picked,head));
  };

  return (
    <div className="adat-tblwrap tall">
      <table className="adat-tbl sales" style={{ minWidth:columns.reduce((w,c)=>w+c.width,ACTIONS), "--c1":`${columns[0].width}px` }} onCopy={onCopyRows}>
        <colgroup>
          {columns.map(c=><col key={c.key} style={{ width:c.width }}/>)}
          <col style={{ width:ACTIONS }}/>
        </colgroup>
        <thead>
          <tr>
            {columns.map(c=>(
              <th key={c.key} className={c.type==="eur"?"num":undefined} aria-sort={sort.key===c.key ? (sort.dir==="asc"?"ascending":"descending") : undefined}>
                <button type="button" onClick={()=>onSort(c.key)} title={`Trier par ${c.label.toLowerCase()}`}>
                  {c.label}<i aria-hidden="true">{sort.key===c.key ? (sort.dir==="asc"?"↑":"↓") : ""}</i>
                </button>
              </th>
            ))}
            <th className="act"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {sales.map(sale=>{
            const paid = paidPercent(sale);
            return (
              <tr key={sale._id} className={toneOf(sale)} onDoubleClick={()=>onDoubleClick(sale)}>
                {columns.map(c=>{
                  const v = display(c,sale);
                  const fill = c.fill?.(sale);
                  return (
                    <td key={c.key} className={c.type==="eur"?"num":undefined} title={c.type==="text" && v ? String(v) : undefined}>
                      {c.key==="BAREME COM"
                        ? <span className="adat-chip" style={fill && { background:fill, color:"#1d1d1f" }}>{v}</span>
                        : v}
                      {c.key==="MONTANT TTC" && paid>0 && (
                        <span className="adat-prog" style={{ height:3, marginTop:3 }} title={`Payé : ${Math.round(paid)} %`}><i style={{ width:`${paid}%` }}/></span>
                      )}
                    </td>
                  );
                })}
                <td className="act">
                  <div>
                    <Button size="sm" icon="edit" label="Modifier" onClick={()=>onEdit(sale)}/>
                    <Button size="sm" icon="file" label="Détails" onClick={()=>onDetails(sale)}/>
                    <Button size="sm" icon="copy" label="Copier la ligne" onClick={()=>onCopy(sale)}/>
                    <Button size="sm" icon="duplicate" label="Dupliquer la vente" onClick={()=>onDuplicate(sale)}/>
                    <Button size="sm" icon="hide" label="Cacher" onClick={()=>onHide(sale)}/>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!sales.length && <Empty title="Aucune vente à afficher" />}
    </div>
  );
};

// ------------------------------------------------------------------
// Choix des colonnes : l'écran, la copie et le fichier Excel suivent
// ------------------------------------------------------------------
const ColumnsDialog = ({ columns,hidden,onChange,onClose }) => {
  const shown = columns.filter(c=>!hidden.includes(c.key)).length;
  return (
    <Dialog
      title="Colonnes affichées" sub="La copie et le fichier Excel reprennent les mêmes colonnes."
      onClose={onClose}
      footer={<>
        <Button onClick={()=>onChange([])}>Tout afficher</Button>
        <Button variant="pri" onClick={onClose}>Terminé</Button>
      </>}
    >
      <div className="adat-checks">
        {columns.map(c=>{
          const on = !hidden.includes(c.key);
          return (
            <label key={c.key}>
              <input type="checkbox" checked={on} disabled={on && shown===1}
                     onChange={()=>onChange(on ? [...hidden,c.key] : hidden.filter(k=>k!==c.key))}/>
              {c.label}
            </label>
          );
        })}
      </div>
    </Dialog>
  );
};

// ------------------------------------------------------------------
// Boîte de dialogue Paiements
// ------------------------------------------------------------------
const PaymentModal = ({ sale,payments,setPayments,onClose,onSave }) => {
  const [newPayment,setNewPayment] = useState({ amount:"",date:"",comment:"" });
  const [ocrLoading,setOcrLoading] = useState(false);

  const totalPaid = useMemo(()=>payments.reduce((s,p)=>s+(parseFloat(p.montant)||0),0),[payments]);
  const totalAmount = parseFloat(sale["MONTANT TTC"])||parseFloat(sale["MONTANT HT"])||0;
  const progress = totalAmount>0?totalPaid/totalAmount*100:0;

  const extractAmount = (txt)=>txt.match(/(\d+[\.,]\d{2})/)?.[1].replace(",", ".");

  const handleImageUpload = async (e)=>{
    const file = e.target.files[0]; if(!file) return;
    setOcrLoading(true);
    try{
      const { default: Tesseract } = await import("tesseract.js");
      const { data } = await Tesseract.recognize(file,"fra");
      const amt = extractAmount(data.text);
      if(amt) setNewPayment(p=>({...p,amount:amt})); else toast.warn("Aucun montant détecté");
    }catch{ toast.error("Erreur OCR"); } finally{ setOcrLoading(false); }
  };

  const addPayment = ()=>{
    const amt = parseFloat(String(newPayment.amount).replace(",", "."));
    if(isNaN(amt)||!newPayment.date) return toast.error("Champs invalides");
    // Le parent attend la nouvelle liste, pas une fonction de mise à jour
    setPayments([...payments,{ id:Date.now(),montant:amt,date:newPayment.date,comment:newPayment.comment }]);
    setNewPayment({ amount:"",date:"",comment:"" });
  };

  return (
    <Dialog
      size="lg"
      title={`Paiements – ${sale["NOM DU CLIENT"]}`}
      sub={`Total : ${formatNumber(totalAmount)} · Payé : ${formatNumber(totalPaid)}`}
      onClose={onClose}
      footer={<>
        <Button icon="plus" onClick={addPayment}>Ajouter</Button>
        <Button variant="pri" onClick={onSave}>Sauvegarder</Button>
      </>}
    >
      <div className="adat-stack">
        <span className="adat-prog" title={`Payé : ${Math.round(progress)} %`}>
          <i style={{ width:`${Math.min(100,progress)}%` }}/>
        </span>

        <section>
          <div className="adat-ct" style={{ marginBottom:4 }}><h2>Historique</h2></div>
          {payments.length ? (
            <ul className="adat-list">
              {payments.map((p,i)=>(
                <li key={p.id ?? i}>
                  <div className="adat-li">
                    <span className="t">
                      <b>{formatNumber(p.montant)}</b>
                      {p.comment && <small style={{ whiteSpace:"normal" }}>{p.comment}</small>}
                    </span>
                    <span className="adat-mute">{formatDate(p.date)}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="adat-mute">Aucun paiement.</p>}
        </section>

        <section>
          <div className="adat-ct"><h2>Nouveau paiement</h2></div>
          <div className="adat-form">
            <Field label="Montant">
              <input type="number" step="0.01" className="adat-inp num" value={newPayment.amount}
                     onChange={e=>setNewPayment(p=>({...p,amount:e.target.value}))}/>
            </Field>
            <Field label="Date">
              <input type="date" className="adat-inp" value={newPayment.date}
                     onChange={e=>setNewPayment(p=>({...p,date:e.target.value}))}/>
            </Field>
            <Field label="Commentaire" all>
              <textarea className="adat-inp" value={newPayment.comment}
                        onChange={e=>setNewPayment(p=>({...p,comment:e.target.value}))}/>
            </Field>
            <Field label="Photo du justificatif" all hint={ocrLoading ? "Analyse OCR…" : "Le montant est lu sur l'image."}>
              <input type="file" accept="image/*" className="adat-inp" style={{ paddingTop:6 }} onChange={handleImageUpload}/>
            </Field>
          </div>
        </section>
      </div>
    </Dialog>
  );
};

// ------------------------------------------------------------------
// Composant principal
// ------------------------------------------------------------------
const readList = (key) => {
  try{ return JSON.parse(localStorage.getItem(key)||"[]"); }catch{ return []; }
};

const AllSales = () => {
  const router = useRouter();
  const [sales,setSales] = useState([]);
  const [showAllSales,setShowAllSales] = useState(true);
  const [selectedMonth,setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear,setSelectedYear] = useState(new Date().getFullYear());
  const [searchTerm,setSearchTerm] = useState("");
  const [sort,setSort] = useState({ key:"DATE DE VENTE",dir:"asc" });
  const [currentPage,setCurrentPage] = useState(1);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState(null);
  const [modalSale,setModalSale] = useState(null);
  const [duplicated,setDuplicated] = useState(null);
  const [pickColumns,setPickColumns] = useState(false);
  const [hiddenSales,setHiddenSales] = useState(()=>readList("hiddenSales"));
  const [hiddenColumns,setHiddenColumns] = useState(()=>readList("ventesColonnesCachees"));

  // "version" force un rechargement (après sauvegarde) ; les setState n'ont lieu
  // qu'après la réponse réseau, jamais de façon synchrone dans l'effet
  const [version, setVersion] = useState(0);
  const refetchSales = useCallback(()=>setVersion(v=>v+1),[]);

  useEffect(()=>{
    const controller = new AbortController();
    (async ()=>{
      try{
        const res = await fetch("/api/ventes", { signal: controller.signal, cache: version ? "reload" : "default" });
        if(!res.ok) throw new Error(res.statusText);
        const data = await res.json();
        setSales(processSalesData(data.data || []));
      }catch(err){
        if (err?.name !== "AbortError") setError(err.message);
      } finally{
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return ()=> controller.abort();
  },[version]);

  // Filtres
  const filteredSales = useMemo(()=>sales.filter(s=>{
    if(hiddenSales.includes(s._id)) return false;
    const d = new Date(s["DATE DE VENTE"]);
    if(!showAllSales && (d.getMonth()!==selectedMonth||d.getFullYear()!==selectedYear)) return false;
    if(searchTerm){
      const n = normalizeString(searchTerm);
      const fields=[s["NOM DU CLIENT"],s["TELEPHONE"],s["ADRESSE DU CLIENT"],s["VENDEUR"],s["DESIGNATION"]];
      if(!fields.some(f=>normalizeString(f||"").includes(n))) return false;
    }
    return true;
  }),[sales,hiddenSales,showAllSales,selectedMonth,selectedYear,searchTerm]);

  const allColumns = showAllSales ? COLUMNS_ALL : COLUMNS_MONTH;
  const columns = useMemo(()=>{
    const shown = allColumns.filter(c=>!hiddenColumns.includes(c.key));
    return shown.length ? shown : allColumns;
  },[allColumns,hiddenColumns]);

  const sortedSales = useMemo(()=>{
    const c = [...COLUMNS_ALL,...COLUMNS_MONTH].find(x=>x.key===sort.key);
    const rank = (s)=>{
      const v = c.value(s);
      if(c.type==="date") return new Date(v||0).getTime()||0;
      if(c.type==="eur") return parseFloat(v)||0;
      return normalizeString(v);
    };
    const way = sort.dir==="asc" ? 1 : -1;
    return filteredSales
      .map(s=>[rank(s),s])
      .sort(([a],[b])=>way*(typeof a==="string" ? a.localeCompare(b,"fr",{ numeric:true }) : a-b))
      .map(([,s])=>s);
  },[filteredSales,sort]);

  const paginatedSales = useMemo(()=>{
    const start=(currentPage-1)*ITEMS_PER_PAGE;
    return sortedSales.slice(start,start+ITEMS_PER_PAGE);
  },[sortedSales,currentPage]);

  const totalPages = Math.max(1,Math.ceil(sortedSales.length/ITEMS_PER_PAGE));

  // Totaux de toutes les ventes affichées, hors annulées
  const totals = useMemo(()=>{
    const t={ ttc:0,ht:0,com:0,valid:0,cancelled:0 };
    sortedSales.forEach(s=>{
      if(isCancelled(s)){ t.cancelled++; return; }
      t.valid++;
      t.ttc+=parseFloat(s["MONTANT TTC"])||0;
      t.ht +=parseFloat(s["MONTANT HT"]) ||0;
      t.com+=parseFloat(s["MONTANT COMMISSIONS"])||0;
    });
    return t;
  },[sortedSales]);

  // Handlers
  const handleHideSale = (sale)=>{
    if(confirm("Cacher cette vente ?")){
      const updated=[...hiddenSales,sale._id];
      setHiddenSales(updated);
      localStorage.setItem("hiddenSales",JSON.stringify(updated));
      toast.success("Vente cachée");
    }
  };

  const showHiddenSales = ()=>{
    setHiddenSales([]);
    localStorage.removeItem("hiddenSales");
  };

  const changeColumns = (keys)=>{
    setHiddenColumns(keys);
    localStorage.setItem("ventesColonnesCachees",JSON.stringify(keys));
  };

  const changeSort = (key)=>{
    setSort(s=>({ key,dir:s.key===key && s.dir==="asc" ? "desc" : "asc" }));
    setCurrentPage(1);
  };

  const period = showAllSales ? "Toutes les ventes" : `${months[selectedMonth]} ${selectedYear}`;

  // Une ligne : mise en forme dans Excel, et à coller dans le planning du CRM
  const handleCopySale = (sale)=>{
    const txt = tableText(columns,[sale],false);
    keepCopiedSale(sale,txt);
    copyRich(tableHtml(columns,[sale],toneOf,false),txt)
      .then(()=>toast.success("Ligne copiée : collez-la dans Excel ou dans le planning"),()=>toast.error("Copie impossible"));
  };

  const handleCopyTable = ()=>{
    if(!sortedSales.length) return toast.info("Rien à copier");
    copyRich(tableHtml(columns,sortedSales,toneOf),tableText(columns,sortedSales))
      .then(()=>toast.success(`${sortedSales.length} ventes copiées : collez dans Excel`),()=>toast.error("Copie impossible"));
  };

  const handleDownload = ()=>{
    if(!sortedSales.length) return toast.info("Rien à télécharger");
    download(xlsxBlob(columns,sortedSales,toneOf,period),`Renov Habitat - ${period}.xlsx`);
  };

  const handleSaveModalSale = async ()=>{
    if(!modalSale) return;
    try{
      const res = await fetch(`/api/ventes/${modalSale._id}`,{
        method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(modalSale)
      });
      if(!res.ok) throw new Error(await res.text());
      toast.success("Sauvegardé !");
      setModalSale(null); refetchSales();
    }catch(err){ toast.error(err.message);}
  };

  // ----------------------------------------------------------------
  // Render
  // ----------------------------------------------------------------
  if(loading) return (
    <Page width="full" title="Toutes les ventes" sub="Chargement des ventes…" back>
      <div className="adat-stack"><KpiSkeleton/><TableSkeleton rows={12}/></div>
    </Page>
  );
  if(error)  return <Page width="full" title="Toutes les ventes" back><ErrorNote>Erreur : {error}</ErrorNote></Page>;

  const plural = (n,one,many)=>`${n.toLocaleString("fr-FR")} ${n>1?many:one}`;

  return (
    <Page
      width="full" back title="Toutes les ventes"
      sub={showAllSales ? "Toutes périodes" : period}
      actions={<>
        <Button icon="widgets" onClick={()=>setPickColumns(true)}>Colonnes</Button>
        <Button icon="download" onClick={handleDownload}>Télécharger Excel</Button>
        <Button variant="pri" icon="copy" onClick={handleCopyTable}>Copier pour Excel</Button>
      </>}
    >
      <div className="adat-stack">
        <div className="adat-grid">
          <Kpi label="Chiffre d'affaires TTC" value={euros(totals.ttc)}>Hors ventes annulées</Kpi>
          <Kpi label="Chiffre d'affaires HT" value={euros(totals.ht)}>Hors ventes annulées</Kpi>
          <Kpi label="Ventes" value={totals.valid.toLocaleString("fr-FR")}>{plural(totals.cancelled,"annulée","annulées")} en plus</Kpi>
          <Kpi label="Commissions" value={euros(totals.com)}>Selon le barème</Kpi>
        </div>

        <Card flush>
          <div className="adat-bar">
            <Segmented
              label="Période affichée"
              value={showAllSales ? "all" : "month"}
              onChange={v=>{ setShowAllSales(v==="all"); if(v==="all" && !COLUMNS_ALL.some(c=>c.key===sort.key)) setSort({ key:"DATE DE VENTE",dir:"asc" }); setCurrentPage(1); }}
              options={[["all","Toutes"],["month","Par mois"]]}
            />
            {!showAllSales && <>
              <Segmented label="Mois" value={selectedMonth} onChange={m=>{ setSelectedMonth(m); setCurrentPage(1); }} options={months.map((m,i)=>[i,m])} />
              <select value={selectedYear} onChange={e=>{ setSelectedYear(+e.target.value); setCurrentPage(1); }} className="adat-inp sm" style={{ width:"auto" }} aria-label="Année">
                {Array.from({length:10},(_,k)=>new Date().getFullYear()-k).map(y=>(
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </>}
            <SearchInput
              value={searchTerm} onChange={e=>{ setSearchTerm(e.target.value); setCurrentPage(1); }}
              placeholder="Client, téléphone, adresse, vendeur…" aria-label="Rechercher une vente"
              style={{ flex:"0 1 300px", marginLeft:"auto" }}
            />
          </div>
          <SalesTable
            sales={paginatedSales} columns={columns} sort={sort} onSort={changeSort}
            onDoubleClick={setModalSale}
            onEdit={s=>router.push(`/sales/edit/${s._id}`)}
            onDetails={s=>router.push(`/file/details/${s._id}`)}
            onCopy={handleCopySale} onDuplicate={setDuplicated} onHide={handleHideSale}
          />
          <div className="adat-foot">
            <span>{plural(sortedSales.length,"vente","ventes")}</span>
            <span className="key bad">Annulée</span>
            <span className="key warn">Adresse manquante</span>
            <span className="hint">Double-clic sur une ligne : paiements</span>
            {hiddenSales.length>0 && <Button size="sm" onClick={showHiddenSales}>Réafficher {plural(hiddenSales.length,"vente cachée","ventes cachées")}</Button>}
          </div>
        </Card>

        {/* Pagination */}
        {totalPages>1 && (
          <div className="flex items-center justify-center gap-2">
            <Button size="sm" icon="prev" label="Page précédente" disabled={currentPage===1} onClick={()=>setCurrentPage(p=>p-1)}/>
            <span className="adat-mute">{currentPage} / {totalPages}</span>
            <Button size="sm" icon="next" label="Page suivante" disabled={currentPage===totalPages} onClick={()=>setCurrentPage(p=>p+1)}/>
          </div>
        )}
      </div>

      {pickColumns && (
        <ColumnsDialog columns={allColumns} hidden={hiddenColumns} onChange={changeColumns} onClose={()=>setPickColumns(false)}/>
      )}

      {duplicated && (
        <DuplicateSale sale={duplicated} onClose={()=>setDuplicated(null)} onCreated={()=>{ setDuplicated(null); refetchSales(); }}/>
      )}

      {modalSale && (
        <PaymentModal
          sale={modalSale}
          payments={modalSale.payments||[]}
          setPayments={p=>setModalSale(s=>({...s,payments:p}))}
          onClose={()=>setModalSale(null)}
          onSave={handleSaveModalSale}
        />
      )}
    </Page>
  );
};

export default AllSales;
