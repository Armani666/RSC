import Link from "next/link";
import { RaffleCard } from "@/components/raffle-card";
import { filterValue, RaffleCategoryTabs, RaffleTabs } from "@/components/site";
import { listRaffleCategories, listRaffles } from "@/lib/catalog";

export const metadata = { title: "Rifas" };
export const dynamic = "force-dynamic";

export default async function Raffles({ searchParams }: { searchParams: Promise<{ estado?: string; pagina?: string; categoria?: string }> }) {
  const query = await searchParams;
  const filter = filterValue(query.estado);
  const category = typeof query.categoria === "string" ? query.categoria.slice(0, 40) : undefined;
  const parsedPage = Number(query.pagina);
  const page = Number.isInteger(parsedPage) && parsedPage >= 1 && parsedPage <= 10_000 ? parsedPage : 1;
  const size = 12;
  const [raffles, categories] = await Promise.all([
    listRaffles(filter, (page - 1) * size, size + 1, category), listRaffleCategories(),
  ]);
  return <section className="wrap section standalone">
    <div className="page-heading"><h1>Catálogo de rifas</h1></div>
    <RaffleTabs active={filter} base="/rifas" category={category} />
    <RaffleCategoryTabs active={filter} base="/rifas" category={category} categories={categories} />
    {raffles.length ? <div className="card-grid">{raffles.slice(0, size).map((raffle) => <RaffleCard key={raffle.id} raffle={raffle} />)}</div>
      : <p className="empty">Por ahora no hay rifas en esta categoría.</p>}
    {(page > 1 || raffles.length > size) && <nav className="pager" aria-label="Páginas del catálogo">
      {page > 1 && <Link className="button button-outline" href={`/rifas?estado=${filter}${category ? `&categoria=${encodeURIComponent(category)}` : ""}&pagina=${page - 1}`}>Anterior</Link>}
      {raffles.length > size && <Link className="button button-outline" href={`/rifas?estado=${filter}${category ? `&categoria=${encodeURIComponent(category)}` : ""}&pagina=${page + 1}`}>Siguiente</Link>}
    </nav>}
  </section>;
}
