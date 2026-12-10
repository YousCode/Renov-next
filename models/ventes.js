import mongoose from 'mongoose';

// Paiements reçus sur une vente (acomptes, solde…)
const paymentSchema = new mongoose.Schema({
  montant: { type: Number, required: true, min: 0 },
  date: { type: Date, required: true },
  comment: { type: String, trim: true, maxlength: 500 },
  id: { type: Number }, // identifiant côté client (compatibilité)
}, { _id: true });

const venteSchema = new mongoose.Schema({
  "DATE DE VENTE": { type: Date, required: true },
  "CIVILITE": { type: String },
  "NOM DU CLIENT": { type: String, required: true },
  "prenom": { type: String },
  "NUMERO BC": { type: String, required: true },
  "TE": { type: String },
  "ADRESSE DU CLIENT": { type: String },
  "CODE INTERP etage": { type: String },
  "VILLE": { type: String },
  "CP": { type: String },
  "TELEPHONE": { type: String },
  "VENDEUR": { type: String },
  "DESIGNATION": { type: String },
  "TAUX TVA": { type: Number },
  "COMISSION SOLO": { type: Number },
  "MONTANT TTC": { type: Number },
  "MONTANT HT": { type: Number },
  "MONTANT ANNULE": { type: Number },
  "CA MENSUEL": { type: Number },
  "ETAT": { type: String },
  "PREVISION CHANTIER": { type: Date },
  "OBSERVATION": { type: String },
  "Barème COM": { type: Number },
  "Montant commissions en €": { type: Number },
  "DATE PIT": { type: Date },
  "DATE TRAVAUX": { type: Date },
  "qte": { type: String },
  "SURFACE": { type: String },
  "EMPLACEMENT": { type: String },
  payments: { type: [paymentSchema], default: undefined },
  // Corbeille : une vente supprimée est masquée partout mais récupérable par un admin
  deletedAt: { type: Date, default: null },
  deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Middleware `pre` pour valider et transformer `NUMERO BC`
venteSchema.pre('save', function(next) {
  if (this.isModified(['NUMERO BC'])) {
    const numeroBC = this['NUMERO BC'].toString();
    this['NUMERO BC'] = numeroBC.replace(/\s/g, '').padStart(6, '0');
    if (!/^\d{6}$/.test(this['NUMERO BC'])) {
      return next(new Error('NUMERO BC doit être au format numérique à 6 chiffres'));
    }
  }
  next();
});

// Commission = barème (%) × montant HT, recalculée à chaque modification
venteSchema.pre('save', function(next) {
  if (this.isModified(['Barème COM', 'MONTANT HT'])) {
    const bareme = this["Barème COM"];
    const montantHT = this["MONTANT HT"] || 0;
    if (Number.isFinite(bareme)) {
      this["Montant commissions en €"] = Math.round(bareme * montantHT) / 100;
    }
  }
  next();
});

// Toutes les lectures ignorent la corbeille, sauf demande explicite :
//   Vente.find(...).setOptions({ withDeleted: true })
function hideDeleted() {
  if (this.getOptions().withDeleted) return;
  if (this.getFilter().deletedAt !== undefined) return;
  this.where({ deletedAt: null });
}
venteSchema.pre(/^find/, hideDeleted);
venteSchema.pre("countDocuments", hideDeleted);

venteSchema.index({ "DATE DE VENTE": -1 });
venteSchema.index({ "NOM DU CLIENT": 1 });
venteSchema.index({ "VENDEUR": 1 });
venteSchema.index({ "TELEPHONE": 1 });

const Vente = mongoose.models.Vente || mongoose.model('Vente', venteSchema);
export default Vente;
