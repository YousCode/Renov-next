import mongoose from 'mongoose';

// Journal des actions : qui a fait quoi, quand, et quelles valeurs ont changé.
// En ajout seul : l'API n'expose aucune modification ni suppression.
const journalSchema = new mongoose.Schema({
  at: { type: Date, default: Date.now },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userName: String,
  type: { type: String, enum: ['vente', 'utilisateur', 'connexion'], required: true },
  action: { type: String, enum: ['create', 'update', 'delete', 'restore', 'purge'], required: true },
  target: { type: mongoose.Schema.Types.ObjectId, index: true },
  label: String,
  changes: [{ _id: false, field: String, before: mongoose.Schema.Types.Mixed, after: mongoose.Schema.Types.Mixed }],
  ip: String,
}, { versionKey: false });

// Conservation : 2 ans
journalSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 730, name: 'journal_ttl' });

export default mongoose.models.Journal || mongoose.model('Journal', journalSchema, 'journal');
