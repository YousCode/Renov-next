import { NextResponse } from "next/server";

// Pages réservées aux comptes connectés
const PROTECTED = [
  "/dashboard", "/planning", "/dates", "/explorer", "/search-client", "/all-sales", "/sales",
  "/file", "/statistics", "/map", "/account", "/admin",
];

// Politique de sécurité du contenu : seuls les scripts portant le nonce de la
// requête (ceux de Next.js) s'exécutent. Un script injecté dans une fiche client
// ou par une extension ne peut rien faire.
function buildCsp(nonce) {
  const isDev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    // wasm-unsafe-eval : moteur PDF et OCR (WebAssembly) ; unsafe-eval seulement en dev (React)
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    // styles en ligne : Leaflet, SweetAlert, attributs style= de React
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.basemaps.cartocdn.com https://www.gravatar.com",
    "font-src 'self' data:",
    // adresses (BAN), OCR des justificatifs (tesseract : moteur + données de langue)
    "connect-src 'self' https://api-adresse.data.gouv.fr https://cdn.jsdelivr.net https://tessdata.projectnaptha.com data: blob:",
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function proxy(request) {
  const { pathname, search } = request.nextUrl;

  // Vérification « optimiste » : sans cookie de session, pas la peine de charger
  // une page du CRM. La vraie vérification reste faite par chaque route /api.
  const isProtected = PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isProtected && !request.cookies.get("jwt")?.value) {
    const url = new URL("/", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // tout sauf l'API, les fichiers de Next et les fichiers statiques (images, polices, pdf…)
      source: "/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
