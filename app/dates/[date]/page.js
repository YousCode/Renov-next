"use client";

import React, {
  useEffect,
  useState,
  useRef,
  useMemo,
  useCallback
} from "react";
import { useRouter, useParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Swal from "sweetalert2";
import { Page, Button, ErrorNote } from "@/components/adat/ui";
import { useCopiedSale } from "@/components/adat/clip";

// 1) ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
// 1.1) Helpers / Fonctions utilitaires externes
//--------------------------------------------------------------------

// Formate la date pour l'en-tête (ex: "Planning du Mardi 07/03/2023")
function formatHeaderDate(dateStr) {
  if (!dateStr) return "";
  const days = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  const dateObj = new Date(dateStr);
  const dayName = days[dateObj.getUTCDay()];
  const day = String(dateObj.getUTCDate()).padStart(2, "0");
  const month = String(dateObj.getUTCMonth() + 1).padStart(2, "0");
  const year = dateObj.getUTCFullYear();
  return `Planning du ${dayName} ${day}/${month}/${year}`;
}

// Normalise "DATE DE VENTE" pour toujours comparer en YYYY-MM-DD
function normalizeDate(dateStr) {
  if (typeof dateStr !== "string" || !dateStr) return "";
  return new Date(dateStr).toISOString().split("T")[0];
}

// Formate un numéro de téléphone en XX XX XX ...
function formatPhoneNumber(number = "") {
  return number.replace(/(\d{2})(?=\d)/g, "$1 ");
}

// Décale une date YYYY-MM-DD de n jours (pour naviguer hier/demain)
function shiftDate(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

// Génère un numéro BC unique à 6 chiffres qui n'existe pas déjà
function generateUniqueBCNumber(existingBCNumbers) {
  const generateBC = () => String(Math.floor(100000 + Math.random() * 900000));
  let bcNumber;
  do {
    bcNumber = generateBC();
  } while (existingBCNumbers.includes(bcNumber));
  return bcNumber;
}

// 1.2) Hook personnalisé pour gérer l'état global des ventes
//--------------------------------------------------------------------
function useSales(dateFilter) {
  // "version" s'incrémente à chaque refresh ; la clé de requête identifie
  // la réponse attendue. loading est dérivé (pas de setState synchrone dans l'effet).
  const [version, setVersion] = useState(0);
  const requestKey = `${dateFilter ?? ""}#${version}`;
  const [result, setResult] = useState({ key: null, sales: [], error: null });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const url = dateFilter ? `/api/ventes?date=${dateFilter}` : "/api/ventes";
        const response = await fetch(url, { credentials: "include" });
        if (!response.ok) throw new Error("Failed to fetch sales data");
        const data = await response.json();
        if (!cancelled) setResult({ key: requestKey, sales: data.data || [], error: null });
      } catch (err) {
        // en cas d'échec on garde les ventes déjà affichées
        if (!cancelled) setResult((r) => ({ key: requestKey, sales: r.sales, error: `Error: ${err.message}` }));
      }
    })();
    return () => { cancelled = true; };
  }, [dateFilter, requestKey]);

  const setSales = useCallback(
    (updater) => setResult((r) => ({ ...r, sales: typeof updater === "function" ? updater(r.sales) : updater })),
    []
  );
  const refreshSales = useCallback(() => setVersion((v) => v + 1), []);

  return { sales: result.sales, loading: result.key !== requestKey, error: result.error, setSales, refreshSales };
}

// 1.3) Skeleton loader pour la page planning
//--------------------------------------------------------------------
const COLS = ["Heure","Nom","Tel","Ville","Vtc","Travaux","Résultat","Actions"];
const COL_WIDTHS = [50, 120, 80, 80, 60, 100, 70, 60];

const ETAT_TONE = { DV: "ok", DNV: "bad", ND: "bad", "EN ATTENTE": "wait" };

const PlanHead = () => (
  <thead>
    <tr>{COLS.map((h) => <th key={h}>{h}</th>)}</tr>
  </thead>
);

function PlanningLoader() {
  return (
    <div className="adat-card adat-plan" aria-busy="true">
      <div className="adat-tblwrap">
        <table>
          <PlanHead />
          <tbody>
            {Array.from({ length: 15 }).map((_, i) => (
              <tr key={i}>
                {COL_WIDTHS.map((w, j) => (
                  <td key={j}>
                    <span className="adat-sk" style={{ width: w, height: 14, animationDelay: `${i * 40 + j * 15}ms` }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 2) ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
// 2.1) Composant d'affichage du tableau des ventes (listing + édition)
//--------------------------------------------------------------------
function SalesTable({
  filteredSales,
  editingId,
  handleEditSaveClick,
  handleDeleteSale,
  handleInputChange,
}) {
  // Références pour déplacer le focus d'un champ à l'autre
  const clientNameRef = useRef(null);
  const phoneNumberRef = useRef(null);
  const addressRef = useRef(null);
  const orderNumberRef = useRef(null);
  const workDescriptionRef = useRef(null);
  const statusRef = useRef(null);

  // Fonction utilitaire pour gérer le "Enter" et passer au champ suivant
  const handleKeyPress = (e, nextRef) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (nextRef && nextRef.current) {
        nextRef.current.focus();
      }
    }
  };

  const renderRow = (sale, index) => {
    const saleTime = new Date(sale["DATE DE VENTE"]).toLocaleTimeString("fr-FR", {
      timeZone: "UTC",
      hour: "2-digit",
      minute: "2-digit",
    });

    // Suivre l'édition par _id et non par position : la liste est triée par
    // heure, donc changer l'heure re-trie les lignes et un suivi par index
    // ferait sauter l'édition sur un autre rendez-vous
    const isEditing = editingId === sale._id;

    return (
      <tr key={sale._id || index} className={isEditing ? "rdv edit" : "rdv"}>
        {/* Colonne Heure */}
        <td className="h">
          {isEditing ? (
            <input
              className="adat-inp"
              type="time"
              value={saleTime}
              onChange={(e) => handleInputChange(e, index, "DATE DE VENTE", e.target.value)}
              onKeyDown={(e) => handleKeyPress(e, clientNameRef)}
            />
          ) : (
            `${saleTime} H`
          )}
        </td>

        {/* Nom du client */}
        <td>
          {isEditing ? (
            <input
              ref={clientNameRef}
              className="adat-inp"
              type="text"
              name="clientName"
              value={sale["NOM DU CLIENT"] || ""}
              onChange={(e) => handleInputChange(e, index, "NOM DU CLIENT", e.target.value)}
              onKeyDown={(e) => handleKeyPress(e, phoneNumberRef)}
            />
          ) : (
            sale["NOM DU CLIENT"] || ""
          )}
        </td>

        {/* Téléphone */}
        <td>
          {isEditing ? (
            <input
              ref={phoneNumberRef}
              className="adat-inp"
              type="text"
              name="TELEPHONE"
              value={formatPhoneNumber(sale["TELEPHONE"] || "")}
              onChange={(e) => handleInputChange(e, index, "TELEPHONE", e.target.value)}
              onKeyDown={(e) => handleKeyPress(e, addressRef)}
            />
          ) : (
            formatPhoneNumber(sale["TELEPHONE"] || "")
          )}
        </td>

        {/* Ville */}
        <td>
          {isEditing ? (
            <input
              ref={addressRef}
              className="adat-inp"
              type="text"
              name="VILLE"
              value={sale["VILLE"] || ""}
              onChange={(e) => handleInputChange(e, index, "VILLE", e.target.value)}
              onKeyDown={(e) => handleKeyPress(e, orderNumberRef)}
            />
          ) : (
            sale["VILLE"] || ""
          )}
        </td>

        {/* Vendeur */}
        <td>
          {isEditing ? (
            <input
              ref={orderNumberRef}
              className="adat-inp"
              type="text"
              name="VENDEUR"
              value={sale["VENDEUR"] || ""}
              onChange={(e) => handleInputChange(e, index, "VENDEUR", e.target.value)}
              onKeyDown={(e) => handleKeyPress(e, workDescriptionRef)}
            />
          ) : (
            sale["VENDEUR"] || ""
          )}
        </td>

        {/* Travaux */}
        <td>
          {isEditing ? (
            <input
              ref={workDescriptionRef}
              className="adat-inp"
              type="text"
              name="DESIGNATION"
              value={sale["DESIGNATION"] || ""}
              onChange={(e) => handleInputChange(e, index, "DESIGNATION", e.target.value)}
              onKeyDown={(e) => handleKeyPress(e, statusRef)}
            />
          ) : (
            sale["DESIGNATION"] || ""
          )}
        </td>

        {/* ETAT / Résultat */}
        <td>
          {isEditing ? (
            <input
              ref={statusRef}
              className="adat-inp"
              type="text"
              name="ETAT"
              value={sale["ETAT"] || ""}
              onChange={(e) => handleInputChange(e, index, "ETAT", e.target.value)}
              list="status-options"
            />
          ) : (
            sale["ETAT"] && <span className={`adat-etat ${ETAT_TONE[sale["ETAT"].trim()] || ""}`}>{sale["ETAT"]}</span>
          )}
          {/* Datalist en mode édition seulement */}
          {isEditing && (
            <datalist id="status-options">
              <option value="EN ATTENTE" />
              <option value="DV" />
              <option value="DNV" />
              <option value="ND" />
            </datalist>
          )}
        </td>

        {/* Actions */}
        <td>
          <div style={{ display: "flex", gap: 6 }}>
            <Button
              size="sm"
              variant={isEditing ? "pri" : undefined}
              icon={isEditing ? "check" : "edit"}
              label={isEditing ? "Enregistrer" : "Modifier"}
              onClick={() => handleEditSaveClick(sale["_id"])}
            />
            <Button size="sm" variant="dng" icon="trash" label="Supprimer" onClick={() => handleDeleteSale(sale["_id"])} />
          </div>
        </td>
      </tr>
    );
  };

  return (
    <>
      {filteredSales.map((sale, index) => renderRow(sale, index))}
    </>
  );
}

// 2.2) Composant pour la ligne d'ajout
//--------------------------------------------------------------------
function AddSaleRow({
  newSale,
  handleInputChange,
  handleAddSale,
  handlePaste,
  isSearching,
  searchResults,
  handleSelectSale,
  cities,
  vendors
}) {
  // Références pour le focus
  const saleTimeRef = useRef(null);
  const clientNameRef = useRef(null);
  const phoneNumberRef = useRef(null);
  const addressRef = useRef(null);
  const orderNumberRef = useRef(null);
  const workDescriptionRef = useRef(null);
  const statusRef = useRef(null);

  // Navigation au "Enter"
  const handleKeyPress = (e, nextRef) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (nextRef && nextRef.current) {
        nextRef.current.focus();
      }
    }
  };

  return (
    <tr className="add" onPaste={handlePaste}>
      <td>
        <input
          ref={saleTimeRef}
          className="adat-inp"
          type="time"
          name="saleTime"
          value={newSale.saleTime}
          onChange={(e) => handleInputChange(e, -1, "saleTime", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, clientNameRef)}
        />
      </td>

      <td style={{ position: "relative" }}>
        <input
          ref={clientNameRef}
          className="adat-inp"
          type="text"
          name="clientName"
          placeholder="Nom"
          value={newSale.clientName}
          onChange={(e) => handleInputChange(e, -1, "clientName", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, phoneNumberRef)}
          required
        />
        {isSearching && <div className="adat-mute" style={{ fontSize: 12 }}>Recherche…</div>}
        {searchResults.length > 0 && (
          <ul className="adat-sugg">
            {searchResults.map((sale, idx) => (
              <li
                key={idx}
                onMouseDown={(event) => handleSelectSale(sale, event)}
              >
                {sale["NOM DU CLIENT"]} - {sale["TELEPHONE"]}
              </li>
            ))}
          </ul>
        )}
      </td>

      <td>
        <input
          ref={phoneNumberRef}
          className="adat-inp"
          type="text"
          name="phoneNumber"
          placeholder="Téléphone"
          value={formatPhoneNumber(newSale.phoneNumber)}
          onChange={(e) => handleInputChange(e, -1, "phoneNumber", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, addressRef)}
          required
        />
      </td>

      <td>
        <input
          ref={addressRef}
          className="adat-inp"
          type="text"
          name="address"
          placeholder="Ville"
          value={newSale.address}
          onChange={(e) => handleInputChange(e, -1, "address", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, orderNumberRef)}
          required
          list="city-options"
        />
        <datalist id="city-options">
          {cities.map((city, idx) => (
            <option key={idx} value={city} />
          ))}
        </datalist>
      </td>

      <td>
        <input
          ref={orderNumberRef}
          className="adat-inp"
          type="text"
          name="orderNumber"
          placeholder="Vendeur"
          value={newSale.orderNumber}
          onChange={(e) => handleInputChange(e, -1, "orderNumber", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, workDescriptionRef)}
          required
          list="vendor-options"
        />
        <datalist id="vendor-options">
          {vendors.map((vendor, idx) => (
            <option key={idx} value={vendor} />
          ))}
        </datalist>
      </td>

      <td>
        <input
          ref={workDescriptionRef}
          className="adat-inp"
          type="text"
          name="workDescription"
          placeholder="Travaux"
          value={newSale.workDescription}
          onChange={(e) => handleInputChange(e, -1, "workDescription", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, statusRef)}
          required
        />
      </td>

      <td>
        <input
          ref={statusRef}
          className="adat-inp"
          type="text"
          name="status"
          value={newSale.status}
          onChange={(e) => handleInputChange(e, -1, "status", e.target.value)}
          required
          list="status-options"
        />
        <datalist id="status-options">
          <option value="EN ATTENTE" />
          <option value="DV" />
          <option value="DNV" />
          <option value="ND" />
        </datalist>
      </td>

      <td>
        <Button size="sm" variant="pri" icon="plus" onClick={handleAddSale}>Ajouter</Button>
      </td>
    </tr>
  );
}

// 3) ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
// 3) Composant principal DateDetails
//--------------------------------------------------------------------
export default function DateDetails() {
  const { date } = useParams();
  const router = useRouter();

  // Récupère les ventes (sales) via le hook — filtré par date côté serveur
  const { sales, loading, error, setSales, refreshSales } = useSales(date);

  // Gère la recherche de clients
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);

  // Gère le mode édition (par _id de la vente, pas par position)
  const [editingId, setEditingId] = useState(null);

  // Villes / vendeurs
  const [cities, setCities] = useState([]);
  const [vendors, setVendors] = useState([]);

  // Nouveau sale (ligne d'ajout)
  const defaultNewSale = {
    clientName: "",
    phoneNumber: "",
    address: "",
    orderNumber: "",
    workDescription: "",
    montantHT: "",
    status: "EN ATTENTE",
    saleTime: "",
    client: null, // fiche du client reprise d'une vente collée
  };
  const [newSale, setNewSale] = useState(defaultNewSale);

  // Au montage, on importe les JSON (cities/vendors)
  useEffect(() => {
    async function fetchCitiesAndVendors() {
      const [citiesData, vendorsData] = await Promise.all([
        import("./cities.json").then((mod) => mod.default),
        import("./vendors.json").then((mod) => mod.default),
      ]);
      setCities(citiesData);
      setVendors(vendorsData);
    }
    fetchCitiesAndVendors();
  }, []);

  // 3.1) Calculer filteredSales + totalAmount selon la "date" choisie
  //-----------------------------------------------------------------
  const filteredSales = useMemo(() => {
    if (!date || !sales.length) return [];
    const normalizedInputDate = new Date(`${date}T00:00:00.000Z`)
      .toISOString()
      .split("T")[0];

    return sales
      .filter((sale) => normalizeDate(sale["DATE DE VENTE"]) === normalizedInputDate)
      .sort((a, b) => new Date(a["DATE DE VENTE"]) - new Date(b["DATE DE VENTE"]));
  }, [date, sales]);

  const totalAmount = useMemo(() => {
    return filteredSales.reduce((sum, sale) => {
      // Suppose qu'on additionne un champ "RESULTAT" + un éventuel nombre dans "ETAT"
      const resultValueStr = sale["RESULTAT"]
        ? sale["RESULTAT"].replace(/[^0-9.-]+/g, "")
        : "0";
      const resultValue = parseFloat(resultValueStr) || 0;

      const statusValue = sale["ETAT"] ? sale["ETAT"].match(/\d+/) : null;
      const statusNumber = statusValue ? parseFloat(statusValue[0]) : 0;
      return sum + resultValue + statusNumber;
    }, 0);
  }, [filteredSales]);

  // 3.2) Recherche de clients (auto-complétion)
  //-----------------------------------------------------------------
  async function performSearch(searchTerm) {
    setIsSearching(true);
    try {
      if (searchTerm.length > 1) {
        const response = await fetch(
          `/api/ventes/search?q=${encodeURIComponent(searchTerm)}`
        );
        if (!response.ok) {
          throw new Error(`Failed to fetch: ${response.statusText}`);
        }
        const data = await response.json();
        if (data.success) {
          setSearchResults(
            data.data.filter((sale) =>
              sale["NOM DU CLIENT"].toUpperCase().startsWith(searchTerm.toUpperCase())
            )
          );
        } else {
          setSearchResults([]);
        }
      } else {
        setSearchResults([]);
      }
    } catch (error) {
      console.error("Search error:", error);
    } finally {
      setIsSearching(false);
    }
  }

  // 3.3) Gestion du changement dans les inputs
  //-----------------------------------------------------------------
  function handleInputChange(e, index, field, value) {
    // Si on modifie la ligne d'ajout (index === -1)
    if (index === -1) {
      // Mettez en majuscules si nécessaire
      if (field === "clientName") {
        setNewSale((prev) => ({ ...prev, [field]: value.toUpperCase(), client: null }));
        performSearch(value); // auto-complétion si on tape le nom
        // S'il existe déjà un client du même nom, on pré-remplit
        const matchingSale = sales.find(
          (s) => s["NOM DU CLIENT"]?.toUpperCase() === value.toUpperCase()
        );
        if (matchingSale) {
          setNewSale((prev) => ({
            ...prev,
            phoneNumber: matchingSale["TELEPHONE"] || "",
            address: matchingSale["VILLE"] || "",
            orderNumber: matchingSale["VENDEUR"] || "",
          }));
        }
      } else {
        // Champs classiques
        setNewSale((prev) => ({ ...prev, [field]: value.toUpperCase() }));
      }
      setSearchResults([]);
    } else {
      // On modifie une vente existante en mode édition
      const saleId = filteredSales[index]._id;
      let newValue = value.toUpperCase();

      if (field === "DATE DE VENTE") {
        // l'input "Heure" envoie "HH:MM" : fusionner avec la date existante,
        // ne JAMAIS remplacer la date complète par la seule heure
        const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(value);
        if (timeMatch) {
          let base = new Date(filteredSales[index]["DATE DE VENTE"]);
          if (isNaN(base.getTime())) base = new Date(`${date}T00:00:00.000Z`);
          base.setUTCHours(+timeMatch[1], +timeMatch[2], 0, 0);
          newValue = base.toISOString();
        } else {
          newValue = value;
        }
      }

      const newAllSales = sales.map((s) =>
        s._id === saleId ? { ...s, [field]: newValue } : s
      );
      setSales(newAllSales);
    }
  }

  function handleSelectSale(sale, event) {
    event.stopPropagation();
    setNewSale((prev) => ({
      ...prev,
      clientName: sale["NOM DU CLIENT"].toUpperCase(),
      client: null,
      phoneNumber: sale["TELEPHONE"] || "",
      orderNumber: sale["VENDEUR"] || "",
      address: sale["VILLE"] || "",
    }));
    setSearchResults([]);
  }

  // Coller une ligne copiée dans « Toutes les ventes » : client et travaux, sans les montants
  // (ils seraient comptés deux fois dans le chiffre d'affaires)
  const copied = useCopiedSale();
  function pasteSale() {
    const { sale } = copied;
    const keep = ["CIVILITE", "prenom", "ADRESSE DU CLIENT", "CODE INTERP etage", "CP"];
    setNewSale((prev) => ({
      ...prev,
      clientName: (sale["NOM DU CLIENT"] || "").toUpperCase(),
      phoneNumber: String(sale["TELEPHONE"] || ""),
      address: sale["VILLE"] || "",
      orderNumber: sale["VENDEUR"] || "",
      workDescription: sale["DESIGNATION"] || "",
      client: Object.fromEntries(keep.filter((k) => sale[k]).map((k) => [k, sale[k]])),
    }));
    setSearchResults([]);
  }
  function handlePaste(event) {
    if (!copied?.matches(event.clipboardData.getData("text/plain"))) return;
    event.preventDefault();
    pasteSale();
  }

  // 3.4) Ajout d'une nouvelle vente
  //-----------------------------------------------------------------
  async function handleAddSale(event) {
    event.preventDefault();
    const saleDate = new Date(`${date}T00:00:00.000Z`);
    const [hours, minutes] = newSale.saleTime.split(":");
    saleDate.setUTCHours(hours || 0, minutes || 0);

    // On génère un nouveau BC
    const existingBCNumbers = sales.map((sale) => sale["NUMERO BC"]);
    const numeroBC = generateUniqueBCNumber(existingBCNumbers);

    const newSaleEntry = {
      ...newSale.client,
      "DATE DE VENTE": saleDate.toISOString(),
      "NOM DU CLIENT": newSale.clientName,
      TELEPHONE: newSale.phoneNumber,
      VILLE: newSale.address,
      "NUMERO BC": numeroBC,
      VENDEUR: newSale.orderNumber,
      DESIGNATION: newSale.workDescription,
      "MONTANT HT": newSale.montantHT,
      ETAT: newSale.status,
    };

    try {
      const response = await fetch("/api/ventes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newSaleEntry),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Error: ${response.status}`);
      }
      const savedSale = await response.json();
      // On ajoute la nouvelle vente au tableau global
      setSales((prev) => [...prev, savedSale.data]);
      // On remet à zéro le formulaire
      setNewSale(defaultNewSale);
    } catch (error) {
      Swal.fire({
        title: "Échec de l'ajout",
        text: error.message,
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  }

  // 3.5) Édition d'une vente (PUT)
  //-----------------------------------------------------------------
  async function handleEditSale(saleId) {
    // La vente à jour est déjà dans "sales", on récupère la version la plus récente
    const saleToUpdate = sales.find((s) => s._id === saleId);
    if (!saleToUpdate) return;

    try {
      const response = await fetch(`/api/ventes/${saleId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saleToUpdate),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Error: ${response.status}`);
      }
      const updatedSaleResp = await response.json(); // { success, data: {...} }
      const updatedSale = updatedSaleResp.data;

      // Mettre à jour la liste globale 'sales'
      const newAllSales = sales.map((s) => (s._id === saleId ? updatedSale : s));
      setSales(newAllSales);

    } catch (error) {
      // afficher l'échec et resynchroniser avec le serveur : sinon l'écran
      // garde des valeurs jamais enregistrées et l'utilisateur croit avoir sauvegardé
      Swal.fire({
        title: "Échec de la mise à jour",
        text: error.message,
        icon: "error",
        confirmButtonText: "OK",
      });
      refreshSales();
    }
  }

  // 3.6) Bouton Edit/Save
  //-----------------------------------------------------------------
  function handleEditSaveClick(saleId) {
    if (editingId === saleId) {
      // On sauvegarde
      handleEditSale(saleId);
      setEditingId(null);
    } else {
      // On passe en mode édition
      setEditingId(saleId);
    }
  }

  // 3.7) Suppression d'une vente
  //-----------------------------------------------------------------
  async function handleDeleteSale(saleId) {
    // confirmation obligatoire : la suppression est définitive
    const confirmation = await Swal.fire({
      title: "Supprimer ce rendez-vous ?",
      text: "Cette action est définitive.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Supprimer",
      cancelButtonText: "Annuler",
      confirmButtonColor: "#d33",
    });
    if (!confirmation.isConfirmed) return;

    try {
      const response = await fetch(`/api/ventes/${saleId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to delete sale");
      }
      // On enlève la vente supprimée
      const updatedAllSales = sales.filter((s) => s._id !== saleId);
      setSales(updatedAllSales);
    } catch (error) {
      Swal.fire({
        title: "Échec de la suppression",
        text: error.message,
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  }

  // 3.8) Rendu JSX
  //-----------------------------------------------------------------
  const MIN_ROWS = 15;
  const emptyRowsCount = Math.max(0, MIN_ROWS - filteredSales.length - 1);

  const formattedDate = formatHeaderDate(date);

  return (
    <>
      <Navbar />
      <Page
        width="full"
        back
        title={formattedDate}
        sub={loading || error ? "Planning" : `${filteredSales.length} rendez-vous`}
        actions={
          <>
            {copied && <Button icon="copy" onClick={pasteSale} title="Remplit la ligne d'ajout avec la vente copiée">Coller {copied.sale["NOM DU CLIENT"]}</Button>}
            <Button icon="prev" label="Jour précédent" onClick={() => router.push(`/dates/${shiftDate(date, -1)}`)} />
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && router.push(`/dates/${e.target.value}`)}
              className="adat-inp"
              style={{ width: 150 }}
              aria-label="Choisir un jour"
            />
            <Button icon="next" label="Jour suivant" onClick={() => router.push(`/dates/${shiftDate(date, 1)}`)} />
          </>
        }
      >
        {loading ? (
          <PlanningLoader />
        ) : error ? (
          <ErrorNote>{error}</ErrorNote>
        ) : (
          <div className="adat-stack">
            <div className="adat-card adat-plan">
              <div className="adat-tblwrap">
                <table>
                  <PlanHead />
                  <tbody>
                    {/* Lignes existantes (filtrées) */}
                    <SalesTable
                      filteredSales={filteredSales}
                      editingId={editingId}
                      handleEditSaveClick={handleEditSaveClick}
                      handleDeleteSale={handleDeleteSale}
                      handleInputChange={handleInputChange}
                    />

                    {/* Ligne d'ajout */}
                    <AddSaleRow
                      newSale={newSale}
                      handleInputChange={handleInputChange}
                      handleAddSale={handleAddSale}
                      handlePaste={handlePaste}
                      isSearching={isSearching}
                      searchResults={searchResults}
                      handleSelectSale={handleSelectSale}
                      cities={cities}
                      vendors={vendors}
                    />

                    {/* Lignes vides */}
                    {Array.from({ length: emptyRowsCount }).map((_, i) => (
                      <tr key={`empty-${i}`}>
                        {COLS.map((c) => <td key={c}>&nbsp;</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pied de page : validation + total */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <Button
                variant="pri"
                icon="check"
                onClick={() => {
                  Swal.fire({
                    title: "Succès",
                    text: "Le planning a été validé avec succès",
                    icon: "success",
                    confirmButtonText: "OK",
                  }).then(() => {
                    router.push("/dashboard");
                  });
                }}
              >
                Valider le planning
              </Button>
              <div className="adat-total">
                <span>Total €</span>
                <b>{totalAmount.toFixed(2)}</b>
              </div>
            </div>
          </div>
        )}
      </Page>
    </>
  );
}
