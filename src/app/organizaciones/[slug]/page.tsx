import { notFound } from "next/navigation";
import { RaffleCard } from "@/components/raffle-card";
import { DemoNotice, Identity } from "@/components/site";
import { getOrganization } from "@/lib/catalog";
import { integer } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function OrganizationPage({ params }: { params: Promise<{ slug: string }> }) {
  const organization = await getOrganization((await params).slug);
  if (!organization) notFound();
  return <section className="wrap section standalone">
    <div className="page-heading">
      <h1>{organization.name}</h1>
      {organization.identityVerifiedAt && <Identity demo={organization.demo} />}
      <p>Activo desde {organization.createdAt.getUTCFullYear()}</p>
      {organization.demo && <DemoNotice />}
    </div>
    <div className="profile-stats" aria-label="Historial del organizador">
      <div><strong>{integer.format(organization._count.raffles)}</strong> Rifas finalizadas</div>
      <div><strong>{integer.format(organization.tickets)}</strong> Boletos confirmados</div>
      <div><strong>{integer.format(organization.winners)}</strong> Ganadores</div>
    </div>
    <h2>Historial de rifas</h2>
    {organization.raffles.length ? <div className="card-grid">{organization.raffles.map((raffle) => <RaffleCard key={raffle.id} raffle={raffle} />)}</div>
      : <p className="empty">Esta organización aún no ha publicado rifas.</p>}
  </section>;
}
