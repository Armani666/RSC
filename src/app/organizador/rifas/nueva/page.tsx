import Link from "next/link";
import { RaffleEditorForm } from "@/components/raffle-editor-form";
import { createRaffle } from "@/app/organizador/raffle-actions";
import { requireOrganizer } from "@/lib/organizer";

export const metadata = { title: "Crear rifa" };

export default async function NewRafflePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const organizer = await requireOrganizer();
  if (organizer.role === "OPERATOR") return <section className="organizer-page"><h1>Acceso restringido</h1><p>Solicita permisos para crear rifas.</p></section>;
  const { error } = await searchParams;
  return <section className="organizer-page">
    <Link className="text-link admin-back-link" href="/organizador/rifas">← Mis rifas</Link>
    <div className="admin-page-heading"><div><p className="eyebrow">NUEVA PUBLICACIÓN</p><h1>Crear una rifa</h1><p>Completa la información. Podrás revisar los cambios antes de compartirla.</p></div></div>
    <RaffleEditorForm action={createRaffle} error={error} />
  </section>;
}
