import Journal from '../models/journal';
import { clientIp } from './auth';

const norm = (v) => {
  if (v instanceof Date) return v.toISOString();
  if (v === undefined || v === '') return null;
  if (Array.isArray(v)) return `${v.length} élément(s)`;
  return v;
};

// Différences entre l'ancien document et les champs envoyés
export function diffFields(before = {}, updates = {}) {
  const changes = [];
  for (const [field, after] of Object.entries(updates)) {
    if (field === 'updatedAt') continue;
    const a = norm(before[field]);
    const b = norm(after);
    if (JSON.stringify(a) !== JSON.stringify(b)) changes.push({ field, before: a, after: b });
  }
  return changes;
}

// N'interrompt jamais la requête : un échec du journal est seulement signalé
export async function logAction(req, { type, action, target, label, changes = [] }) {
  try {
    await Journal.create({
      user: req.user?._id,
      userName: req.user?.name || req.user?.email,
      type, action, target, label, changes,
      ip: clientIp(req),
    });
  } catch (err) {
    console.error('Journal: écriture impossible', err);
  }
}

export const venteLabel = (v) =>
  [v?.['NOM DU CLIENT'], v?.['NUMERO BC'] && `BC ${v['NUMERO BC']}`].filter(Boolean).join(' · ');
