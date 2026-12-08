import Link from "next/link";
import { notFound } from "next/navigation";
import { RaffleEditorForm } from "@/components/raffle-editor-form";
import { updateRaffle } from "@/app/organizador/raffle-actions";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { phaseOneColumns } from "@/lib/phase-one-schema";
import { defaultTicketPackages } from "@/lib/ticket-packages";

export const metadata = { title: "Editar rifa" };

export default async function EditRafflePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; guardado?: string }>;
}) {
  const organizer = await requireOrganizer();
  if (organizer.role === "OPERATOR") return <section className="organizer-page"><h1>Acceso restringido</h1><p>Solicita permisos para editar rifas.</p></section>;
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const raffleBase = await db.raffle.findFirst({
    where: { id, organizationId: organizer.organizationId },
    select: { id: true, name: true, prize: true, description: true, category: true, image: true, gallery: true, liveUrl: true, status: true,
      featured: true, directSaleEnabled: true, directSalePriceCents: true, prizeCostCents: true,
      startNumber: true, endNumber: true, numberWidth: true, priceCents: true, maxPerBuyer: true,
      reserveMinutes: true, salesStartAt: true, salesEndAt: true, drawAt: true,
      _count: { select: { numbers: true } } },
  });
  if (!raffleBase) notFound();
  const columns = await phaseOneColumns();
  const raffleSettings = columns.raffleSettings
    ? (await db.$queryRaw<{ ticketPackages: unknown; additionalPrizes: unknown; earlyBirdPrize: string | null; earlyBirdDeadline: Date | null }[]>`
        SELECT "ticketPackages", "additionalPrizes", "earlyBirdPrize", "earlyBirdDeadline"
        FROM "Raffle" WHERE "id" = ${id}::uuid AND "organizationId" = ${organizer.organizationId}::uuid
      `)[0]
    : null;
  const raffle = {
    ...raffleBase,
    ticketPackages: raffleSettings?.ticketPackages ?? defaultTicketPackages,
    additionalPrizes: raffleSettings?.additionalPrizes ?? [],
    earlyBirdPrize: raffleSettings?.earlyBirdPrize ?? null,
    earlyBirdDeadline: raffleSettings?.earlyBirdDeadline ?? null,
  };
  const { _count, ...fields } = raffle;
  return <section className="organizer-page">
    <Link className="text-link admin-back-link" href="/organizador/rifas">← Mis rifas</Link>
    <div className="admin-page-heading"><div><p className="eyebrow">EDITAR PUBLICACIÓN</p><h1>{raffle.name}</h1><p>Actualiza el contenido de la página pública.</p></div></div>
    {!columns.raffleSettings && <p className="form-error" role="status">La base aún requiere la migración para guardar paquetes y premios. Puedes revisar la configuración; los demás cambios de la rifa siguen disponibles.</p>}
    <RaffleEditorForm action={updateRaffle} raffle={{ ...fields, allocationsExist: _count.numbers > 0 }} error={query.error}
      feedback={query.guardado === "creada" ? "Rifa creada. Ya puedes editarla y revisar cómo quedó publicada." : query.guardado === "actualizada" ? "Cambios guardados y publicados." : undefined} />
  </section>;
}
