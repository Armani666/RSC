import { ResultCard } from "@/components/result-card";
import { listResults } from "@/lib/catalog";

export const metadata = { title: "Resultados" };
export const dynamic = "force-dynamic";

export default async function Results() {
  const results = await listResults();
  return <section className="wrap section standalone">
    <div className="page-heading"><h1>Resultados de rifas</h1><p>Consulta el número ganador, la regla registrada y la fuente de cada sorteo publicado.</p></div>
    <div className="result-list">
      {results.length ? results.map((rule) => <ResultCard key={rule.raffle.id} rule={rule} />)
        : <p className="empty">Aún no hay resultados publicados.</p>}
    </div>
  </section>;
}
