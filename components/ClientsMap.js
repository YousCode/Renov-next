"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, Tooltip, Popup, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Card, Button, SearchInput, Chip, Loading, Empty, ErrorNote } from "@/components/adat/ui";
import { Icon } from "@/components/adat/icons";

// ────────────────────────────────────────────────────────────────
// Constantes — cadrage Île-de-France
// ────────────────────────────────────────────────────────────────
const BAN_URL = "https://api-adresse.data.gouv.fr/search/";
const CACHE_KEY = "clientsMapGeocodeCache_v2";

const IDF_CENTER = [48.8499, 2.5];
const IDF_ZOOM = 9;
const IDF_BOUNDS = [
  [48.10, 1.30], // SW
  [49.30, 3.60], // NE — couvre IdF + Oise/Eure/Yonne
];
const IDF_MIN_ZOOM = 8;
const IDF_MAX_ZOOM = 18;
const BAN_LAT_BIAS = 48.85;
const BAN_LNG_BIAS = 2.35;

const STATUS_META = {
  validated: { color: "#16a34a", label: "Traités",    desc: "vente validée / avec prix" },
  mixed:     { color: "#f59e0b", label: "Partiels",   desc: "validés et annulés mêlés" },
  cancelled: { color: "#dc2626", label: "Annulés",    desc: "vente annulée" },
  pending:   { color: "#6b7280", label: "En attente", desc: "ni prix ni état" },
};
// Ton de la pastille du kit équivalent à chaque couleur de marqueur
const STATUS_TONE = { validated: "ok", mixed: "warn", cancelled: "bad" };
const STATUS_ORDER = ["validated", "mixed", "cancelled", "pending"];

// ────────────────────────────────────────────────────────────────
// Helpers purs
// ────────────────────────────────────────────────────────────────
const norm = (s) => {
  if (s == null || s === "") return "";
  return String(s).trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
};

const parsePrice = (v) => {
  if (v == null || v === "") return 0;
  const num = parseFloat(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(num) ? num : 0;
};

const saleAmount = (sale) =>
  parsePrice(sale?.["MONTANT TTC"] ?? sale?.["MONTANT TTC "] ?? sale?.["MONTANT HT"]);

const isCancelled = (sale) => norm(sale?.["ETAT"]).includes("annule");

const isValidated = (sale) => {
  if (isCancelled(sale)) return false;
  const n = norm(sale?.["ETAT"]);
  if (["valide", "ok", "termine", "termin", "fini", "pose", "installe"].some((k) => n.includes(k))) {
    return true;
  }
  // toute vente avec un prix réel compte comme validée (sauf si annulée)
  return saleAmount(sale) > 0;
};

const statusOf = (sales) => {
  const cancelled = sales.filter(isCancelled).length;
  const validated = sales.filter(isValidated).length;
  if (validated > 0 && cancelled === 0) return "validated";
  if (cancelled > 0 && validated === 0) return "cancelled";
  if (validated > 0 && cancelled > 0)   return "mixed";
  return "pending";
};

const buildAddressString = (sale) =>
  [sale["ADRESSE DU CLIENT"], sale["CP"], sale["VILLE"]]
    .map((p) => (p == null ? "" : String(p).trim()))
    .filter(Boolean)
    .join(" ");

const groupKey = (sale) =>
  [
    norm(sale["NOM DU CLIENT"]),
    norm(sale["ADRESSE DU CLIENT"]),
    norm(sale["VILLE"]),
    norm(sale["CP"]),
  ].join("|");

const fmtMoney = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(num);
};

// Mois en français (pour la recherche)
const MONTHS_FR = [
  "janvier", "fevrier", "mars", "avril", "mai", "juin",
  "juillet", "aout", "septembre", "octobre", "novembre", "decembre",
];

const saleSearchTokens = (sale) => {
  const tokens = [
    sale?.["DESIGNATION"],
    sale?.["VENDEUR"],
    sale?.["NUMERO BC"],
    sale?.["ETAT"],
  ];
  const d = new Date(sale?.["DATE DE VENTE"]);
  if (!isNaN(d.getTime())) {
    tokens.push(String(d.getFullYear()));
    tokens.push(MONTHS_FR[d.getMonth()]);
    tokens.push(`${MONTHS_FR[d.getMonth()]} ${d.getFullYear()}`);
  }
  return tokens;
};

// Concatène tous les champs cherchables d'un client en une seule chaîne normalisée.
const buildHaystack = (point) => {
  const parts = [
    point.name,
    point.address,
    point.city,
    point.cp,
    point.phone,
    ...point.sales.flatMap(saleSearchTokens),
  ];
  return parts.map(norm).filter(Boolean).join(" ");
};

// ────────────────────────────────────────────────────────────────
// Cache de géocodage (localStorage)
// ────────────────────────────────────────────────────────────────
const loadCache = () => {
  if (typeof window === "undefined") return {};
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); }
  catch { return {}; }
};
const saveCache = (cache) => {
  if (typeof window === "undefined") return;
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); }
  catch { /* quota */ }
};

const geocode = async (query, signal) => {
  if (!query || query.length < 3) return null;
  const url = `${BAN_URL}?q=${encodeURIComponent(query)}&limit=1&lat=${BAN_LAT_BIAS}&lon=${BAN_LNG_BIAS}`;
  const r = await fetch(url, { signal });
  if (!r.ok) return null;
  const data = await r.json();
  const feat = data?.features?.[0];
  if (!feat) return null;
  const [lng, lat] = feat.geometry?.coordinates || [];
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, label: feat.properties?.label || query };
};

// ────────────────────────────────────────────────────────────────
// Hook : ventes → groupes par client → points géocodés
// ────────────────────────────────────────────────────────────────
const useGeocodedPoints = () => {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [points, setPoints] = useState([]);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const cacheRef = useRef(loadCache());

  // 1) Fetch ventes
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/ventes", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.statusText))))
      .then((data) => setSales(Array.isArray(data?.data) ? data.data : []))
      .catch((e) => { if (e.name !== "AbortError") setError(e.message); })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, []);

  // 2) Groupement par client
  const groups = useMemo(() => {
    const map = new Map();
    for (const sale of sales) {
      const key = groupKey(sale);
      if (!key.replace(/\|/g, "")) continue;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name:    sale["NOM DU CLIENT"] || "—",
          address: sale["ADRESSE DU CLIENT"] || "",
          city:    sale["VILLE"] || "",
          cp:      sale["CP"] || "",
          phone:   sale["TELEPHONE"] || "",
          query:   buildAddressString(sale),
          sales:   [],
        });
      }
      map.get(key).sales.push(sale);
    }
    return Array.from(map.values()).filter((g) => g.query.length >= 3);
  }, [sales]);

  // 3) Géocodage avec cache + throttle ~8 req/s
  useEffect(() => {
    if (!groups.length) return;
    let cancelled = false;
    const ctrl = new AbortController();

    (async () => {
      const cache = cacheRef.current;
      const out = [];
      const todo = [];

      for (const g of groups) {
        const cached = cache[g.query];
        if (cached === null) continue;
        if (cached && Number.isFinite(cached.lat) && Number.isFinite(cached.lng)) {
          out.push({ ...g, lat: cached.lat, lng: cached.lng });
        } else {
          todo.push(g);
        }
      }

      const cachedCount = out.length;
      setPoints(out);
      setProgress({ done: cachedCount, total: cachedCount + todo.length });

      let dirty = false;
      for (let i = 0; i < todo.length; i++) {
        if (cancelled) break;
        const g = todo[i];
        try {
          const res = await geocode(g.query, ctrl.signal);
          if (res && Number.isFinite(res.lat) && Number.isFinite(res.lng)) {
            cache[g.query] = { lat: res.lat, lng: res.lng };
            out.push({ ...g, lat: res.lat, lng: res.lng });
            setPoints([...out]);
          } else {
            cache[g.query] = null;
          }
          dirty = true;
        } catch (err) {
          if (err.name === "AbortError") break;
        }
        setProgress({ done: cachedCount + i + 1, total: cachedCount + todo.length });
        // l'API adresse (BAN) autorise 50 req/s ; ~12 req/s reste très prudent
        await new Promise((r) => setTimeout(r, 80));
        if ((i + 1) % 20 === 0 && dirty) { saveCache(cache); dirty = false; }
      }
      if (dirty) saveCache(cache);
    })();

    return () => { cancelled = true; ctrl.abort(); };
  }, [groups]);

  // sans groupe à géocoder, aucun point n'est à afficher (valeur dérivée, pas d'état)
  return { points: groups.length ? points : [], loading, error, progress };
};

// ────────────────────────────────────────────────────────────────
// Fond de carte, marqueurs et regroupements
// ────────────────────────────────────────────────────────────────
const TILE_KEY = "cb1_2uvr_1_537408c7041d79b8f8111284";
const tileUrl = (dark) =>
  `https://{s}.basemaps.cartocdn.com/rastertiles/${dark ? "dark_all" : "voyager"}/{z}/{x}/{y}{r}.png?key=${TILE_KEY}`;

const DARK = "(prefers-color-scheme: dark)";
const subscribeDark = (cb) => {
  const mq = window.matchMedia(DARK);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useDark = () => useSyncExternalStore(subscribeDark, () => window.matchMedia(DARK).matches, () => false);

const GROUP_PX = 52;      // deux clients plus proches que ça à l'écran sont regroupés
const GROUP_MAX_ZOOM = 16; // au-delà, chaque client a son propre point
const LIST_MAX = 60;

// Place occupée par le panneau, pour ne jamais cadrer un client derrière lui
const panelSpace = (map) => (map.getSize().x > 700 ? 336 : 0);

const groupPoints = (map, points, zoom) => {
  if (zoom > GROUP_MAX_ZOOM) return points.map((p) => ({ key: p.key, lat: p.lat, lng: p.lng, items: [p] }));
  const cells = new Map();
  const out = [];
  for (const p of points) {
    const { x, y } = map.project([p.lat, p.lng], zoom);
    const cx = Math.floor(x / GROUP_PX), cy = Math.floor(y / GROUP_PX);
    let hit = null;
    for (let i = cx - 1; i <= cx + 1 && !hit; i++) {
      for (let j = cy - 1; j <= cy + 1 && !hit; j++) {
        hit = (cells.get(`${i}:${j}`) || []).find((g) => Math.hypot(g.x - x, g.y - y) < GROUP_PX) || null;
      }
    }
    if (hit) { hit.items.push(p); continue; }
    const g = { key: p.key, lat: p.lat, lng: p.lng, x, y, items: [p] };
    const cell = `${cx}:${cy}`;
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push(g);
    out.push(g);
  }
  return out;
};

const icons = new Map();
const icon = (key, size, className, html) => {
  if (!icons.has(key)) icons.set(key, L.divIcon({ className, html, iconSize: [size, size] }));
  return icons.get(key);
};

const pointIcon = (point, active) => {
  const status = statusOf(point.sales);
  const size = Math.min(24, 15 + Math.round(Math.log2(point.sales.length)) * 3) + (active ? 6 : 0);
  return icon(`p${status}${size}${active}`, size, `adat-pin${active ? " on" : ""}`, `<i style="background:${STATUS_META[status].color}"></i>`);
};

// Pastille de verre : le nombre de clients, cerclé par la part de chaque statut
const groupIcon = (items) => {
  const counts = STATUS_ORDER.map((s) => items.filter((p) => statusOf(p.sales) === s).length);
  const n = items.length;
  const size = n < 10 ? 38 : n < 100 ? 46 : 56;
  let from = 0;
  const ring = counts
    .map((c, i) => {
      const to = from + (c / n) * 100;
      const part = c ? `${STATUS_META[STATUS_ORDER[i]].color} ${from}% ${to}%` : "";
      from = to;
      return part;
    })
    .filter(Boolean)
    .join(",");
  return icon(`g${counts.join("-")}`, size, "adat-pins", `<i style="background:conic-gradient(${ring})"></i><b>${n}</b>`);
};

const projectsLabel = (n) => `${n} projet${n > 1 ? "s" : ""}`;
const clientsLabel = (n) => `${n.toLocaleString("fr-FR")} client${n > 1 ? "s" : ""}`;

const Markers = ({ points, selected, onSelect }) => {
  const map = useMap();
  const [view, setView] = useState(() => ({ zoom: map.getZoom(), bounds: map.getBounds().pad(0.3) }));
  useMapEvents({ moveend: () => setView({ zoom: map.getZoom(), bounds: map.getBounds().pad(0.3) }) });

  const groups = useMemo(() => groupPoints(map, points, view.zoom), [map, points, view.zoom]);

  const openGroup = (items) =>
    map.flyToBounds(L.latLngBounds(items.map((p) => [p.lat, p.lng])), {
      paddingTopLeft: [panelSpace(map) + 60, 60],
      paddingBottomRight: [60, 60],
      maxZoom: GROUP_MAX_ZOOM + 1,
      duration: 0.6,
    });

  // seuls les marqueurs proches de l'écran sont dessinés
  return groups
    .filter((g) => view.bounds.contains([g.lat, g.lng]))
    .map((g) => {
      const one = g.items.length === 1 ? g.items[0] : null;
      return (
        <Marker
          key={g.key}
          position={[g.lat, g.lng]}
          icon={one ? pointIcon(one, selected?.key === one.key) : groupIcon(g.items)}
          alt={one ? one.name : clientsLabel(g.items.length)}
          zIndexOffset={one ? 0 : 500}
          eventHandlers={{ click: () => (one ? onSelect(one) : openGroup(g.items)) }}
        >
          <Tooltip direction="top" offset={[0, -12]} opacity={1}>
            <b style={{ fontWeight: 600 }}>{one ? one.name : clientsLabel(g.items.length)}</b>
            <div className="adat-mute">
              {one ? `${projectsLabel(one.sales.length)} · ${STATUS_META[statusOf(one.sales)].label}` : "Cliquez pour zoomer"}
            </div>
          </Tooltip>
        </Marker>
      );
    });
};

// Cadre tous les clients une fois le géocodage terminé, sauf si l'utilisateur a déjà bougé la carte
const FitOnce = ({ points, ready }) => {
  const map = useMap();
  const doneRef = useRef(false);
  useMapEvents({
    dragstart: () => { doneRef.current = true; },
    popupopen: () => { doneRef.current = true; },
  });
  useEffect(() => {
    if (doneRef.current || !ready || !points.length) return;
    const size = map.getSize();
    if (!size.x || !size.y) { map.invalidateSize(); return; }
    doneRef.current = true;
    map.fitBounds(points.map((p) => [p.lat, p.lng]), {
      paddingTopLeft: [panelSpace(map) + 40, panelSpace(map) ? 40 : 290],
      paddingBottomRight: [40, 40],
      maxZoom: 13,
    });
  }, [points, ready, map]);
  return null;
};

// Fenêtre redimensionnée (bureau ADAT) : la carte reprend toute la place
const KeepSize = () => {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
};

// ────────────────────────────────────────────────────────────────
// Fiche du client sélectionné
// ────────────────────────────────────────────────────────────────
const ClientPopup = ({ point, onClose }) => {
  const map = useMap();
  const status = statusOf(point.sales);
  const total = point.sales.reduce((sum, s) => sum + saleAmount(s), 0);
  const more = point.sales.length - 6;
  return (
    <Popup
      position={[point.lat, point.lng]}
      offset={[0, -8]}
      minWidth={270}
      maxWidth={300}
      autoPanPaddingTopLeft={[panelSpace(map) + 20, 20]}
      autoPanPaddingBottomRight={[20, 20]}
      eventHandlers={{ remove: onClose }}
    >
      <div className="grid gap-3">
        <div style={{ paddingRight: 20 }}>
          <b style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-.01em" }}>{point.name}</b>
          <div className="adat-mute">
            {point.address && <div>{point.address}</div>}
            <div>{point.cp} {point.city}</div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <Chip tone={STATUS_TONE[status]}>{STATUS_META[status].label}</Chip>
          <b className="tabular-nums" style={{ fontSize: 16, fontWeight: 600 }}>{total > 0 ? fmtMoney(total) : "—"}</b>
        </div>
        {point.phone && (
          <a className="adat-b sm" style={{ justifyContent: "center" }} href={`tel:${String(point.phone).replace(/\s/g, "")}`}>
            <Icon name="phone" />{point.phone}
          </a>
        )}
        {/* Accès direct aux fiches de vente du client */}
        <ul className="adat-map-sales">
          {point.sales.slice(0, 6).map((s) => (
            <li key={s._id}>
              <a href={`/file/details/${s._id}`} title="Ouvrir la fiche">
                <span className="t">
                  <b>{s["DESIGNATION"] || "Vente"}</b>
                  <small>{new Date(s["DATE DE VENTE"]).toLocaleDateString("fr-FR")}</small>
                </span>
                <span className="tabular-nums">{saleAmount(s) > 0 ? fmtMoney(saleAmount(s)) : ""}</span>
              </a>
            </li>
          ))}
          {more > 0 && <li className="adat-mute">+ {more} autre{more > 1 ? "s" : ""} vente{more > 1 ? "s" : ""}</li>}
        </ul>
      </div>
    </Popup>
  );
};

// ────────────────────────────────────────────────────────────────
// Panneau : chiffres, recherche, filtres et liste des clients
// ────────────────────────────────────────────────────────────────
const Dot = ({ status }) => <i className="adat-map-dot" style={{ background: STATUS_META[status].color }} />;

const MapPanel = ({ totals, stats, progress, search, onSearch, filter, onFilter, points, selected, onPick }) => (
  <aside className="adat-card adat-map-panel" aria-label="Clients de la carte">
    <div className="top">
      <h1>Carte des clients</h1>
      <div className="adat-mute">Île-de-France</div>
      <dl className="nums">
        <div><dt>Clients</dt><dd>{totals.clients.toLocaleString("fr-FR")}</dd></div>
        <div><dt>Projets</dt><dd>{totals.projects.toLocaleString("fr-FR")}</dd></div>
        <div><dt>Revenu</dt><dd>{fmtMoney(totals.revenue)}</dd></div>
      </dl>
      {progress.done < progress.total && (
        <div className="geo">
          <span className="adat-prog"><i style={{ width: `${(progress.done / progress.total) * 100}%` }} /></span>
          <span className="adat-mute tabular-nums">Géocodage {progress.done} / {progress.total}</span>
        </div>
      )}
      <SearchInput
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        placeholder="Nom, ville, vendeur, BC, mars 2026…"
        aria-label="Rechercher un client"
        style={{ width: "100%" }}
      />
      <div className="fil" role="group" aria-label="Filtrer par statut">
        {STATUS_ORDER.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={filter === s}
            title={STATUS_META[s].desc}
            onClick={() => onFilter(filter === s ? "all" : s)}
          >
            <Dot status={s} />{STATUS_META[s].label}<b>{stats[s]}</b>
          </button>
        ))}
      </div>
    </div>
    <ul className="lst">
      {points.slice(0, LIST_MAX).map((p) => {
        const total = p.sales.reduce((sum, s) => sum + (isCancelled(s) ? 0 : saleAmount(s)), 0);
        return (
          <li key={p.key}>
            <button type="button" aria-pressed={selected?.key === p.key} onClick={() => onPick(p)}>
              <Dot status={statusOf(p.sales)} />
              <span className="t"><b>{p.name}</b><small>{[p.city, projectsLabel(p.sales.length)].filter(Boolean).join(" · ")}</small></span>
              <span className="tabular-nums">{total > 0 ? fmtMoney(total) : ""}</span>
            </button>
          </li>
        );
      })}
      {points.length > LIST_MAX && (
        <li className="more">{clientsLabel(points.length - LIST_MAX)} de plus : affinez la recherche.</li>
      )}
    </ul>
  </aside>
);

// Carte de verre centrée au-dessus de la carte, sans bloquer les déplacements autour
const MapOverlay = ({ children }) => (
  <div className="absolute inset-0 grid place-items-center pointer-events-none" style={{ zIndex: 2, padding: 16 }}>
    <Card className="pointer-events-auto" style={{ padding: "0 20px" }}>{children}</Card>
  </div>
);

// ────────────────────────────────────────────────────────────────
// Composant principal
// ────────────────────────────────────────────────────────────────
const ClientsMap = () => {
  const { points, loading, error, progress } = useGeocodedPoints();
  const dark = useDark();
  const [map, setMap] = useState(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  // Haystack normalisé par client, mémoïsé une fois par changement de points.
  const searchablePoints = useMemo(
    () => points.map((p) => ({ point: p, haystack: buildHaystack(p) })),
    [points],
  );

  const visiblePoints = useMemo(() => {
    const tokens = norm(search).split(/\s+/).filter(Boolean);
    return searchablePoints
      .filter(({ point, haystack }) => {
        if (filter !== "all" && statusOf(point.sales) !== filter) return false;
        return tokens.every((t) => haystack.includes(t));
      })
      .map(({ point }) => point);
  }, [searchablePoints, filter, search]);

  const stats = useMemo(() => {
    const s = { validated: 0, cancelled: 0, mixed: 0, pending: 0 };
    for (const p of points) s[statusOf(p.sales)]++;
    return s;
  }, [points]);

  const totals = useMemo(() => {
    let revenue = 0, projects = 0;
    for (const p of points) {
      projects += p.sales.length;
      for (const s of p.sales) if (!isCancelled(s)) revenue += saleAmount(s);
    }
    return { revenue, projects, clients: points.length };
  }, [points]);

  const resetFilters = () => { setFilter("all"); setSearch(""); };

  // Depuis la liste : la carte va jusqu'au client, décalée pour laisser la place au panneau, puis sa fiche s'ouvre
  const pick = (p) => {
    if (!map) return;
    const zoom = Math.max(map.getZoom(), GROUP_MAX_ZOOM + 1);
    const center = map.unproject(map.project([p.lat, p.lng], zoom).subtract([panelSpace(map) / 2, 90]), zoom);
    setSelected(null);
    map.once("moveend", () => setSelected(p));
    map.flyTo(center, zoom, { duration: 0.8 });
  };

  const isEmpty = !loading && !error && points.length > 0 && visiblePoints.length === 0;

  return (
    <div className="adat adat-map">
      {loading && <MapOverlay><Loading>Chargement des ventes…</Loading></MapOverlay>}
      {error && <MapOverlay><div style={{ padding: "20px 0" }}><ErrorNote>Erreur : {error}</ErrorNote></div></MapOverlay>}
      {isEmpty && (
        <MapOverlay>
          <Empty title="Aucun client à afficher" action={<Button variant="pri" icon="reset" onClick={resetFilters}>Réinitialiser</Button>}>
            Essayez un autre filtre ou une autre recherche.
          </Empty>
        </MapOverlay>
      )}

      <MapPanel
        totals={totals}
        stats={stats}
        progress={progress}
        search={search}
        onSearch={setSearch}
        filter={filter}
        onFilter={setFilter}
        points={visiblePoints}
        selected={selected}
        onPick={pick}
      />

      <div className="isolate h-full">
        <MapContainer
          ref={setMap}
          center={IDF_CENTER}
          zoom={IDF_ZOOM}
          minZoom={IDF_MIN_ZOOM}
          maxZoom={IDF_MAX_ZOOM}
          maxBounds={IDF_BOUNDS}
          maxBoundsViscosity={1.0}
          worldCopyJump={false}
          scrollWheelZoom
          zoomControl={false}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            key={dark ? "dark" : "light"}
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url={tileUrl(dark)}
            className={dark ? "adat-tiles-dark" : "adat-tiles"}
            subdomains="abcd"
            maxZoom={IDF_MAX_ZOOM}
          />
          <ZoomControl position="bottomright" zoomInTitle="Zoomer" zoomOutTitle="Dézoomer" />
          <KeepSize />
          <FitOnce points={points} ready={progress.total > 0 && progress.done >= progress.total} />
          <Markers points={visiblePoints} selected={selected} onSelect={setSelected} />
          {selected && <ClientPopup key={selected.key} point={selected} onClose={() => setSelected((s) => (s?.key === selected.key ? null : s))} />}
        </MapContainer>
      </div>
    </div>
  );
};

export default ClientsMap;
