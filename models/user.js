// models/user.js
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const ROLES = ["admin", "normal", "lecture"];

const userSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  email: { type: String, required: true, unique: true, trim: true },
  workspace_id: { type: String },
  workspace_name: { type: String },
  avatar: { type: String, default: "https://www.gravatar.com/avatar/00000000000000000000000000000000?d=mp&f=y" },
  // Les secrets ne sortent jamais d'une requête sauf demande explicite (.select('+password'))
  password: { type: String, select: false },
  // REFUSED = compte désactivé : plus aucune connexion ni requête acceptée
  status: { type: String, enum: ["PENDING", "ACCEPTED", "REFUSED"], default: "PENDING" },
  invitation_token: { type: String, select: false },
  invitation_expires: { type: Date },
  forgot_password_reset_token: { type: String, select: false },
  forgot_password_reset_expires: { type: Date },
  // admin : tout ; normal : commercial (lecture + écriture) ; lecture : consultation seule
  role: { type: String, enum: ROLES, default: "normal" },
  language: { type: String, enum: ["fr", "en"], default: "fr" },

  // Sessions : incrémenter session_version déconnecte toutes les sessions ouvertes
  session_version: { type: Number, default: 0 },

  // Blocage progressif après des échecs de connexion
  failed_logins: { type: Number, default: 0 },
  locked_until: { type: Date },

  // Code admin (2e étape de connexion des administrateurs) : 4 à 6 chiffres,
  // choisi à la première connexion, haché (bcrypt), jamais renvoyé.
  mfa_enabled: { type: Boolean, default: false }, // = code admin créé
  admin_pin: { type: String, select: false },
  pin_length: { type: Number },
  // anciens secrets Google Authenticator (plus utilisés, effacés à la création du code)
  mfa_secret: { type: String, select: false },
  mfa_pending_secret: { type: String, select: false },

  last_login_at: { type: Date, default: Date.now },
  registered_at: { type: Date },
  created_at: { type: Date, default: Date.now },
});

userSchema.pre("save", function(next) {
  // les utilisateurs invités n'ont pas encore de mot de passe : ne pas hasher undefined
  if ((this.isModified("password") || this.isNew) && this.password) {
    bcrypt.hash(this.password, 10, (e, hash) => {
      if (e) return next(e);
      this.password = hash;
      return next();
    });
  } else {
    return next();
  }
});

userSchema.methods.comparePassword = function(password) {
  // utilisateur invité sans mot de passe défini : refuser au lieu de crasher
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(password, this.password);
};

// Champs sûrs à renvoyer au navigateur
userSchema.methods.toSafeJSON = function() {
  const o = this.toObject();
  for (const k of ["password", "invitation_token", "forgot_password_reset_token", "mfa_secret", "mfa_pending_secret", "admin_pin"]) delete o[k];
  return o;
};

export default mongoose.models.User || mongoose.model("User", userSchema);
