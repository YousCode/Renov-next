import { redirect } from "next/navigation";

// Ancienne adresse : tout se fait maintenant sur la fiche vente
export default async function Page({ params }) {
  const { id } = await params;
  redirect(`/file/details/${encodeURIComponent(id)}`);
}
