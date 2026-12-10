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
import { PageHeader, EtatChip } from "@/components/ui";
import { todayLocal } from "@/lib/planning";
import Swal from "sweetalert2";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEdit, faTrash } from "@fortawesome/free-solid-svg-icons";

// 1) ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
// 1.1) Helpers / Fonctions utilitaires externes
//--------------------------------------------------------------------

// Titre de page : « Jeudi 10 décembre » (mois en italique)
function titleDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  if (isNaN(d.getTime())) return dateStr;
  const jour = d.toLocaleDateString("fr-FR", { weekday: "long", timeZone: "UTC" });
  const mois = d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
  return <>{jour.charAt(0).toUpperCase() + jour.slice(1)} <em>{mois}</em></>;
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

function PlanningLoader() {
  return (
    <div>
      <div className="overflow-x-auto mb-4 rounded-lg shadow-sm">
        <table className="min-w-full border border-black font-garamond text-[15px] text-black" style={{ backgroundColor: "#FFFACD" }}>
          <thead>
            <tr>
              {COLS.map(h => (
                <th key={h} className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 15 }).map((_, i) => (
              <tr key={i}>
                {COL_WIDTHS.map((w, j) => (
                  <td key={j} className="border border-black px-2 py-1">
                    <div
                      className="h-4 rounded animate-pulse"
                      style={{
                        width: w,
                        backgroundColor: "#e8e0a0",
                        opacity: Math.max(0.2, 1 - i * 0.05),
                        animationDelay: `${i * 40 + j * 15}ms`,
                      }}
                    />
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
      <tr key={sale._id || index} className="hover:bg-[#fdf6b8] transition-colors">
        {/* Colonne Heure */}
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          {isEditing ? (
            <input
              className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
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
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          {isEditing ? (
            <input
              ref={clientNameRef}
              className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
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
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          {isEditing ? (
            <input
              ref={phoneNumberRef}
              className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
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
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          {isEditing ? (
            <input
              ref={addressRef}
              className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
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
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          {isEditing ? (
            <input
              ref={orderNumberRef}
              className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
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
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          {isEditing ? (
            <input
              ref={workDescriptionRef}
              className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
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
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          {isEditing ? (
            <input
              ref={statusRef}
              className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
              type="text"
              name="ETAT"
              value={sale["ETAT"] || ""}
              onChange={(e) => handleInputChange(e, index, "ETAT", e.target.value)}
              list="status-options"
            />
          ) : (
            <EtatChip etat={sale["ETAT"]} />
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
        <td className="border border-black px-2 py-1 whitespace-nowrap">
          <div className="flex gap-2">
            <button
              onClick={() => handleEditSaveClick(sale["_id"])}
              className={`${isEditing ? "bg-green-600 hover:bg-green-700" : "bg-blue-500 hover:bg-blue-600"} text-white p-2 rounded-md transition-colors`}
              title={isEditing ? "Save" : "Edit"}
            >
              <FontAwesomeIcon icon={faEdit} />
            </button>
            <button
              onClick={() => handleDeleteSale(sale["_id"])}
              className="bg-red-500 hover:bg-red-600 text-white p-2 rounded-md transition-colors"
              title="Delete"
            >
              <FontAwesomeIcon icon={faTrash} />
            </button>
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
    <tr>
      <td className="border border-black px-2 py-1 whitespace-nowrap">
        <input
          ref={saleTimeRef}
          className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
          type="time"
          name="saleTime"
          value={newSale.saleTime}
          onChange={(e) => handleInputChange(e, -1, "saleTime", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, clientNameRef)}
        />
      </td>

      <td className="border border-black px-2 py-1 whitespace-nowrap relative">
        <input
          ref={clientNameRef}
          className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
          type="text"
          name="clientName"
          value={newSale.clientName}
          onChange={(e) => handleInputChange(e, -1, "clientName", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, phoneNumberRef)}
          required
        />
        {isSearching && <div>Searching...</div>}
        {searchResults.length > 0 && (
          <ul className="absolute panel shadow-lg mt-1 max-h-60 overflow-auto z-10">
            {searchResults.map((sale, idx) => (
              <li
                key={idx}
                className="px-4 py-2 hover:bg-soft cursor-pointer border-b border-line-2"
                onMouseDown={(event) => handleSelectSale(sale, event)}
              >
                {sale["NOM DU CLIENT"]} - {sale["TELEPHONE"]}
              </li>
            ))}
          </ul>
        )}
      </td>

      <td className="border border-black px-2 py-1 whitespace-nowrap">
        <input
          ref={phoneNumberRef}
          className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
          type="text"
          name="phoneNumber"
          value={formatPhoneNumber(newSale.phoneNumber)}
          onChange={(e) => handleInputChange(e, -1, "phoneNumber", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, addressRef)}
          required
        />
      </td>

      <td className="border border-black px-2 py-1 whitespace-nowrap">
        <input
          ref={addressRef}
          className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
          type="text"
          name="address"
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

      <td className="border border-black px-2 py-1 whitespace-nowrap">
        <input
          ref={orderNumberRef}
          className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
          type="text"
          name="orderNumber"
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

      <td className="border border-black px-2 py-1 whitespace-nowrap">
        <input
          ref={workDescriptionRef}
          className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
          type="text"
          name="workDescription"
          value={newSale.workDescription}
          onChange={(e) => handleInputChange(e, -1, "workDescription", e.target.value)}
          onKeyDown={(e) => handleKeyPress(e, statusRef)}
          required
        />
      </td>

      <td className="border border-black px-2 py-1 whitespace-nowrap">
        <input
          ref={statusRef}
          className="border border-gray-400 bg-white text-black p-1.5 rounded-md w-full outline-none focus:border-black"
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

      <td className="border border-black px-2 py-1 whitespace-nowrap">
        <button
          onClick={handleAddSale}
          className="bg-blue-500 text-white py-2 px-4 rounded-md hover:bg-blue-600 transition-colors font-sans text-sm font-semibold"
          type="button"
        >
          Ajouter
        </button>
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
        setNewSale((prev) => ({ ...prev, [field]: value.toUpperCase() }));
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
      phoneNumber: sale["TELEPHONE"] || "",
      orderNumber: sale["VENDEUR"] || "",
      address: sale["VILLE"] || "",
    }));
    setSearchResults([]);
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
      text: "Il ira dans la corbeille : un administrateur pourra le restaurer.",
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

  return (
    <>
      <Navbar />

      <div className="px-4 md:px-8 pt-6 md:pt-8 pb-14 max-w-[1500px]">
        {/* Titre + navigation de jour */}
        <PageHeader
          eyebrow={
            <button onClick={() => router.push(`/planning?semaine=${date}`)} className="hover:text-ink transition-colors">
              ‹ Planning de la semaine
            </button>
          }
          title={titleDate(date)}
          sub={loading ? "Chargement…" : `${filteredSales.length} rendez-vous`}
        >
          <button onClick={() => router.push(`/dates/${shiftDate(date, -1)}`)} title="Jour précédent" className="btn !px-3 text-lg">‹</button>
          <button onClick={() => router.push(`/dates/${todayLocal()}`)} disabled={date === todayLocal()} className="btn">Aujourd&apos;hui</button>
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && router.push(`/dates/${e.target.value}`)}
            className="field !w-auto !min-h-[40px] cursor-pointer"
          />
          <button onClick={() => router.push(`/dates/${shiftDate(date, 1)}`)} title="Jour suivant" className="btn !px-3 text-lg">›</button>
        </PageHeader>

        {loading ? (
          <PlanningLoader />
        ) : error ? (
          <p>{error}</p>
        ) : (
          <>
            <div className="overflow-x-auto mb-4 rounded-lg shadow-sm">
              <table
                className="min-w-full border border-black font-garamond text-[15px] text-black"
                style={{ backgroundColor: "#FFFACD" }}
              >
                <thead>
                  <tr>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Heure
                    </th>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Nom
                    </th>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Tel
                    </th>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Ville
                    </th>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Vtc
                    </th>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Travaux
                    </th>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Résultat
                    </th>
                    <th className="border border-black px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-black">
                      Actions
                    </th>
                  </tr>
                </thead>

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
                    isSearching={isSearching}
                    searchResults={searchResults}
                    handleSelectSale={handleSelectSale}
                    cities={cities}
                    vendors={vendors}
                  />

                  {/* Lignes vides */}
                  {Array.from({ length: emptyRowsCount }).map((_, i) => (
                    <tr key={`empty-${i}`}>
                      {Array.from({ length: 7 }).map((_, j) => (
                        <td
                          key={j}
                          className="border border-black px-2 py-1 whitespace-nowrap"
                        >
                          &nbsp;
                        </td>
                      ))}
                      <td className="border border-black px-2 py-1 whitespace-nowrap"></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pied de page : validation + total */}
            <div className="flex flex-wrap justify-between items-center gap-3 mt-4">
              <button
                onClick={() => {
                  Swal.fire({
                    title: "Succès",
                    text: "Le planning a été validé avec succès",
                    icon: "success",
                    confirmButtonText: "OK",
                  }).then(() => {
                    router.push(`/planning?semaine=${date}`);
                  });
                  // Jouer un son
                  new Audio("/bell-sound.mp3").play();
                }}
                className="btn btn-primary"
              >
                ✓ Valider le planning
              </button>

              <div className="flex items-baseline gap-3 px-5 py-2.5 rounded-lg border border-black font-garamond" style={{ backgroundColor: "#FFFACD" }}>
                <span className="text-lg font-bold" style={{ color: "#c26a00" }}>Total du jour :</span>
                <span className="text-xl font-bold text-black">{totalAmount.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</span>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}