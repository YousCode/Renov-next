// Configuration serveur centralisée.
// En production, JWT_SECRET est OBLIGATOIRE : un secret par défaut permettrait
// à n'importe qui de forger un jeton admin.
const isProd = process.env.NODE_ENV === "production";

const secret = process.env.JWT_SECRET || process.env.SECRET_KEY;
if (!secret && isProd && process.env.NEXT_PHASE !== "phase-production-build") {
  throw new Error("JWT_SECRET doit être défini en production");
}

const config = {
  secret: secret || "dev-only-secret-ne-pas-utiliser-en-prod",
  ENVIRONMENT: process.env.NODE_ENV,
};

export default config;
