"use client";

// Fond d'écran du bureau, au choix de chaque utilisateur : un modèle ou sa propre photo.
// Le choix est rangé avec la disposition du bureau, la photo dans IndexedDB : rien n'est envoyé au serveur.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "react-toastify";
import { setWall, useDesk } from "./desk";
import { WALL_EVENT } from "./events";
import { Icon } from "./icons";
import { PRESET } from "./preset";
import { Button, Dialog } from "./ui";

const glow = (x, y, color, size = "60%") => `radial-gradient(circle at ${x} ${y}, ${color}, transparent ${size})`;
const HOUSE = `url('${PRESET.wallpaper}')`;
const WALLS = [
  ["maison", "Maison", HOUSE],
  ["foret", "Forêt", [glow("18%", "12%", "#7fae5c"), glow("85%", "25%", "#2f7d5b"), glow("60%", "95%", "#0d3b2e", "70%"), "linear-gradient(160deg, #4b8a4f, #12402f)"].join(", ")],
  ["ocean", "Océan", [glow("20%", "15%", "#5fb7d4"), glow("90%", "30%", "#2c6fb0"), glow("50%", "100%", "#0b2d55", "70%"), "linear-gradient(170deg, #3f93bd, #0f3a66)"].join(", ")],
  ["couchant", "Couchant", [glow("75%", "20%", "#ffb27a"), glow("15%", "35%", "#e06a6f"), glow("50%", "100%", "#3c2a5c", "70%"), "linear-gradient(175deg, #e58a63, #54305f)"].join(", ")],
  ["montagne", "Montagne", [glow("25%", "10%", "#b9c7d6"), glow("85%", "45%", "#6c83a0"), glow("40%", "100%", "#2c3a4d", "70%"), "linear-gradient(170deg, #8fa3ba, #35465c)"].join(", ")],
  ["lavande", "Lavande", [glow("20%", "20%", "#b9a3e3"), glow("85%", "20%", "#8f7fd6"), glow("60%", "100%", "#3f3579", "70%"), "linear-gradient(165deg, #9b8ad6, #4a3f8a)"].join(", ")],
  ["sable", "Sable", [glow("20%", "15%", "#e2cba4"), glow("85%", "35%", "#b98f66"), glow("50%", "100%", "#6d4f3a", "70%"), "linear-gradient(165deg, #cfae84, #7d5c44)"].join(", ")],
  ["nuit", "Nuit", [glow("22%", "18%", "#3a4a6b"), glow("85%", "30%", "#2b3350"), glow("55%", "100%", "#0a0d16", "70%"), "linear-gradient(165deg, #27314b, #0c0f1a)"].join(", ")],
];
const PHOTO = "photo";
const MAX_SIDE = 2560;

// ----- Photo personnelle -----
const photos = new Map(); // utilisateur → adresse locale de la photo, null s'il n'y en a pas
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const keyOf = (uid) => uid || "invite";

function store(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("adat-fonds", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("photos");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("photos", mode);
      const req = run(tx.objectStore("photos"));
      tx.oncomplete = () => { db.close(); resolve(req.result); };
      tx.onabort = tx.onerror = () => { db.close(); reject(tx.error); };
    };
  });
}

function show(uid, blob) {
  const old = photos.get(keyOf(uid));
  photos.set(keyOf(uid), blob ? URL.createObjectURL(blob) : null);
  emit();
  if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
}

function usePhoto(uid) {
  const url = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => photos.get(keyOf(uid)), () => undefined);
  useEffect(() => {
    if (photos.has(keyOf(uid))) return;
    photos.set(keyOf(uid), undefined);
    store("readonly", (s) => s.get(keyOf(uid))).then((blob) => show(uid, blob), () => show(uid, null));
  }, [uid]);
  return url;
}

// Ramener la photo à la taille d'un grand écran : elle s'affiche vite et prend peu de place.
async function shrink(file) {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
    if (!blob) throw new Error("image vide");
    return blob;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export async function putPhoto(uid, file) {
  let blob;
  try {
    blob = await shrink(file);
  } catch {
    toast.error("Cette image ne peut pas être lue. Choisissez une photo JPG ou PNG.");
    return;
  }
  show(uid, blob);
  setWall(uid, PHOTO);
  try {
    await store("readwrite", (s) => s.put(blob, keyOf(uid)));
    toast.success("Votre photo est en fond d'écran");
  } catch {
    toast.warn("Photo affichée, mais ce navigateur refuse de la garder : elle disparaîtra au rechargement.");
  }
}

async function removePhoto(uid, current) {
  if (current) setWall(uid, "maison");
  show(uid, null);
  try { await store("readwrite", (s) => s.delete(keyOf(uid))); } catch { /* rien d'enregistré */ }
}

// ----- Affichage -----
// Le fond choisi est posé sur la page entière : le bureau le montre net, les autres écrans flouté derrière le verre.
export function useWallpaper(uid) {
  const { wall } = useDesk(uid);
  const photo = usePhoto(uid);
  const image = wall === PHOTO ? (photo ? `url('${photo}')` : photo === undefined ? "none" : HOUSE) : (WALLS.find(([id]) => id === wall) || WALLS[0])[2];
  useEffect(() => {
    document.documentElement.style.setProperty("--adat-wall", image);
    return () => document.documentElement.style.removeProperty("--adat-wall");
  }, [image]);
}

export default function Wallpaper({ uid }) {
  useWallpaper(uid);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(WALL_EVENT, on);
    return () => window.removeEventListener(WALL_EVENT, on);
  }, []);
  return open ? <Picker uid={uid} onClose={() => setOpen(false)} /> : null;
}

function Picker({ uid, onClose }) {
  const { wall } = useDesk(uid);
  const photo = usePhoto(uid);
  const file = useRef(null);
  const [busy, setBusy] = useState(false);
  const current = wall === PHOTO && !photo ? "maison" : wall;
  const pick = async (f) => {
    if (!f) return;
    setBusy(true);
    await putPhoto(uid, f);
    setBusy(false);
  };
  return (
    <Dialog
      title="Fond d'écran"
      sub="Cliquez sur un fond : il s'applique tout de suite."
      size="lg wall"
      onClose={onClose}
      footer={<>
        {photo && <Button onClick={() => removePhoto(uid, wall === PHOTO)}>Retirer ma photo</Button>}
        <Button variant="pri" onClick={onClose}>Terminé</Button>
      </>}
    >
      <div className="adat-walls">
        <button type="button" className="up" disabled={busy} onClick={() => file.current?.click()}>
          <span><Icon name="plus" width={2} /></span>{busy ? "Préparation…" : photo ? "Changer ma photo" : "Mettre ma photo"}
        </button>
        {photo && <Wall label="Ma photo" image={`url('${photo}')`} on={current === PHOTO} onClick={() => setWall(uid, PHOTO)} />}
        {WALLS.map(([id, label, image]) => <Wall key={id} label={label} image={image} on={current === id} onClick={() => setWall(uid, id)} />)}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      <p className="adat-wallnote">Vous pouvez aussi déposer une photo directement sur le bureau. Elle reste sur cet ordinateur.</p>
    </Dialog>
  );
}

const Wall = ({ label, image, on, onClick }) => (
  <button type="button" aria-pressed={on} onClick={onClick}><span style={{ backgroundImage: image }} />{label}</button>
);
