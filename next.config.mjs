/** @type {import('next').NextConfig} */
const nextConfig = {
  // @react-pdf/renderer doit rester un module Node natif côté serveur (pas bundlé)
  serverExternalPackages: ["@react-pdf/renderer"],
};

export default nextConfig;
