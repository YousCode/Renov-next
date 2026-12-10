// Crée (ou réinitialise) un compte administrateur.
// Usage : MONGODB_URI=... node scripts/createAdmin.mjs email@exemple.fr "MotDePasse1" "Nom"
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const [email, password, name = "Admin"] = process.argv.slice(2);
const uri = process.env.MONGODB_URI;

if (!uri || !email || !password) {
  console.error('Usage : MONGODB_URI=... node scripts/createAdmin.mjs <email> <motdepasse> [nom]');
  process.exit(1);
}
if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
  console.error("Mot de passe : 8 caractères min., une majuscule, une minuscule et un chiffre.");
  process.exit(1);
}

await mongoose.connect(uri);
const users = mongoose.connection.db.collection("users");
const hash = await bcrypt.hash(password, 10);
const now = new Date();
const normalized = email.trim().toLowerCase();

await users.updateOne(
  { email: normalized },
  {
    $set: { password: hash, role: "admin", status: "ACCEPTED", name },
    $setOnInsert: { email: normalized, workspace_id: "renov", language: "fr", created_at: now, registered_at: now },
  },
  { upsert: true },
);
console.log(`Administrateur prêt : ${normalized}`);
await mongoose.disconnect();
