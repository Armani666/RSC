import Link from "next/link";
import { BadgeCheck, FileCheck2, PackagePlus, Radio, ShieldCheck, Ticket, Trophy } from "lucide-react";
import { RaffleCard } from "@/components/raffle-card";
import { RaffleGallery } from "@/components/raffle-gallery";
import { ResultCard } from "@/components/result-card";
import { DrawCountdown } from "@/components/draw-countdown";
import { DemoNotice, filterValue, Identity, RaffleCategoryTabs, RaffleTabs } from "@/components/site";
import { getCurrentLiveRaffle, getFeaturedRaffle, listRaffleCategories, listRaffles, listResults, platformStats, verifiedOrganizations } from "@/lib/catalog";
import { integer, money } from "@/lib/format";
import { WhatsAppIcon } from "@/components/contact";

export const dynamic = "force-dynamic";

const metrics = [
  { key: "raffles", label: "Rifas publicadas", icon: Ticket },
  { key: "winners", label: "Ganadores", icon: Trophy },
  { key: "tickets", label: "Boletos confirmados", icon: BadgeCheck },
  { key: "checked", label: "Resultados verificados", icon: ShieldCheck },
] as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ estado?: string; categoria?: string }> }) {
  const query = await searchParams;
  const filter = filterValue(query.estado);
  const category = typeof query.categoria === "string" ? query.categoria.slice(0, 40) : undefined;
  const [active, listed, results, metricsValue, organizations, liveRaffle, categories, selectedFeatured] = await Promise.all([
    listRaffles("activa", 0, 4), listRaffles(filter, 0, 4, category), listResults(3),
    platformStats(), verifiedOrganizations(), getCurrentLiveRaffle(), listRaffleCategories(), getFeaturedRaffle(),
  ]);
  const featured = selectedFeatured ?? active.find(({ featured }) => featured) ?? active[0];
  const cards = listed.filter((raffle) => raffle.id !== featured?.id).slice(0, 3);
  const catalog = cards.length ? cards : listed.slice(0, 3);
  const demo = active.length > 0
    ? active.every(({ organization }) => organization.demo)
    : Boolean(featured?.organization.demo);
  const whatsappPhone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "");
  const serviceWhatsAppUrl = whatsappPhone && whatsappPhone.length >= 10 && whatsappPhone.length <= 15
    ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent("Hola, quiero información para organizar una rifa con Suerte Clara. El producto que quiero ofrecer es:")}`
    : null;
  const minimumMetric = Math.max(0, Number.parseInt(process.env.PUBLIC_METRIC_MINIMUM ?? "10", 10) || 0);
  const visibleMetrics = metrics.filter(({ key }) => metricsValue[key] >= minimumMetric);

  return <>
    <section className="hero">
      <div className="wrap hero-inner">
        {featured && <div className="hero-art">
          <RaffleGallery cover={featured.image} photos={featured.gallery} alt={featured.prize} compact />
        </div>}
        <div className="hero-copy">
          <p className="hero-kicker"><span aria-hidden="true" />RIFAS DIGITALES EN MÉXICO</p>
          <h1>La suerte<br />juega en <em>claro.</em></h1>
          <p className="hero-description">Elige tus números, aparta tu boleto y consulta el resultado en un mismo lugar.</p>
          <div className="hero-actions">
            <Link className="button button-lime" href="#rifas"><Ticket size={21} aria-hidden="true" /> Explorar rifas</Link>
            <Link className="button button-ghost" href="/verificar"><ShieldCheck size={20} aria-hidden="true" /> Verificar boleto</Link>
          </div>
          {featured && <DrawCountdown drawAt={featured.drawAt.toISOString()} />}
          {demo && <DemoNotice />}
        </div>
        {featured && <Link className="feature-ticket" href={"/rifas/" + featured.slug}>
          <div><span>Rifa destacada</span><strong>{featured.name}</strong></div>
          <div className="feature-price"><strong>{money(featured.priceCents)}</strong><span>MXN / boleto</span></div>
        </Link>}
      </div>
    </section>
    {visibleMetrics.length > 0 && <section className="metrics" aria-label={demo ? "Estadísticas de demostración" : "Estadísticas de la plataforma"}>
      <div className="wrap metrics-grid">
        {visibleMetrics.map(({ key, label, icon: Icon }) => <div key={key} className="metric">
          <span className="metric-icon"><Icon size={22} aria-hidden="true" /></span>
          <div><strong>{integer.format(metricsValue[key])}</strong><span>{label}</span></div>
        </div>)}
      </div>
    </section>}
    <section className="live-promo" aria-label="Transmisiones en vivo de rifas">
      <div className="wrap live-promo-inner">
        <div className="live-promo-icon"><Radio size={22} aria-hidden="true" /></div>
        <div className="live-promo-copy"><p className="eyebrow">TRANSMISIONES EN VIVO</p>
          <strong>{liveRaffle ? `Sorteo en vivo: ${liveRaffle.name}` : "Sorteos de tus rifas"}</strong>
          <p>{liveRaffle ? "Consulta la transmisión de la rifa activa destacada." : "Consulta las transmisiones programadas por los organizadores."}</p></div>
        <Link className="button button-dark" href={liveRaffle ? `/en-vivo?rifa=${encodeURIComponent(liveRaffle.slug)}` : "/en-vivo"}>Ver en vivo</Link>
      </div>
    </section>
    <section className="wrap section how-it-works" id="como-funciona">
      <div className="section-heading"><div><p className="eyebrow">TU RECORRIDO EN 4 PASOS</p><h2>Cómo funciona</h2></div></div>
      <div className="steps-grid">
        <article className="step-card"><span>01</span><h3>Elige tu rifa</h3><p>Revisa el premio, el precio, la fecha y la regla publicada.</p></article>
        <article className="step-card"><span>02</span><h3>Escoge tus números</h3><p>Elige en la cuadrícula, busca uno en particular o pide números al azar.</p></article>
        <article className="step-card"><span>03</span><h3>Completa tu apartado</h3><p>Recibe tu folio e instrucciones. Puedes avisar al organizador por WhatsApp.</p></article>
        <article className="step-card"><span>04</span><h3>Consulta el resultado</h3><p>Cuando el organizador confirme el pago, conserva tu boleto y verifica el resultado.</p></article>
      </div>
    </section>
    <section className="trust-band" aria-labelledby="trust-title">
      <div className="wrap section trust-section">
        <div className="section-heading"><div><p className="eyebrow">TRANSPARENCIA VERIFICABLE</p><h2 id="trust-title">¿Por qué confiar?</h2></div></div>
        <div className="trust-grid">
          <article className="trust-card"><span><FileCheck2 size={23} aria-hidden="true" /></span><h3>Reglas a la vista</h3><p>Consulta la fuente y el método publicados para cada sorteo.</p><Link className="text-link" href="/resultados">Ver resultados y reglas</Link></article>
          <article className="trust-card"><span><ShieldCheck size={23} aria-hidden="true" /></span><h3>Boletos verificables</h3><p>Comprueba folios y códigos QR desde el verificador público.</p><Link className="text-link" href="/verificar">Verificar un boleto</Link></article>
          <article className="trust-card"><span><BadgeCheck size={23} aria-hidden="true" /></span><h3>Organizadores identificables</h3><p>Revisa la identidad y el historial público de cada organización.</p><Link className="text-link" href="/rifas">Explorar rifas</Link></article>
        </div>
      </div>
    </section>
    <section className="wrap rifa-service-section" aria-labelledby="rifa-service-title">
      <div className="rifa-service-card">
        <span className="rifa-service-icon"><PackagePlus size={27} aria-hidden="true" /></span>
        <div className="rifa-service-copy">
          <p className="eyebrow">¿QUIERES OFRECER UN PRODUCTO?</p>
          <h2 id="rifa-service-title">Te ayudamos a organizar tu rifa</h2>
          <p>Cuéntanos qué quieres vender y platicamos contigo sobre cómo poner tu rifa en marcha en Suerte Clara.</p>
        </div>
        <a className="button button-whatsapp rifa-service-cta" href={serviceWhatsAppUrl ?? "/#redes"}
          target={serviceWhatsAppUrl ? "_blank" : undefined} rel={serviceWhatsAppUrl ? "noreferrer" : undefined}>
          <WhatsAppIcon size={21} /> Quiero rifar mi producto
        </a>
      </div>
    </section>
    <section className="wrap section catalog-section" id="rifas">
      <div className="section-heading">
        <h2>Explora las rifas</h2>
        <Link className="text-link" href={"/rifas?estado=" + filter + (category ? "&categoria=" + encodeURIComponent(category) : "")}>Ver catálogo completo</Link>
      </div>
      <RaffleTabs active={filter} base="/" category={category} />
      <RaffleCategoryTabs active={filter} base="/" category={category} categories={categories} />
      {catalog.length ? <div className="card-grid">{catalog.map((raffle) => <RaffleCard key={raffle.id} raffle={raffle} />)}</div>
        : <p className="empty">Por ahora no hay rifas en esta categoría.</p>}
    </section>
    {results.length > 0 && <section className="results-band">
      <div className="wrap section">
        <div className="section-heading">
          <h2>Ganadores recientes</h2><Link className="text-link" href="/resultados">Ver historial</Link>
        </div>
        <div className="result-list">{results.map((rule) => <ResultCard key={rule.raffle.id} rule={rule} />)}</div>
      </div>
    </section>}
    {organizations.length > 0 && <section className="wrap section organization-section">
      <h2>Organizaciones verificadas</h2>
      <div className="org-list">
        {organizations.map((organization) => <Link key={organization.slug} className="org-card" href={"/organizaciones/" + organization.slug}>
          <div className="org-avatar" aria-hidden="true">{organization.name.slice(0, 1)}</div>
          <div><h3>{organization.name}</h3><Identity demo={organization.demo} /></div>
        </Link>)}
      </div>
    </section>}
    <section className="faq-band">
      <div className="wrap section faq-section">
        <div><p className="eyebrow">TRANSPARENCIA</p><h2>Dudas frecuentes</h2><p className="muted">Conoce qué ocurre en cada etapa de una rifa.</p></div>
        <div className="faq-list">
          <details><summary>¿Apartar significa que mi pago ya está confirmado?</summary><p>No. El apartado guarda tus números durante el plazo indicado. El organizador confirma el pago después de revisar que esté acreditado.</p></details>
          <details><summary>¿Cómo envío un comprobante?</summary><p>Abre el chat de WhatsApp desde tu página de apartado y adjunta la imagen con el botón de clip o “+”.</p></details>
          <details><summary>¿Dónde consulto la regla y el resultado?</summary><p>En la página de cada rifa y en Resultados se muestran la fuente y el método publicados por el organizador.</p></details>
          <details><summary>¿Suerte Clara realiza el sorteo?</summary><p>No. El resultado se toma del sorteo publicado por la Lotería Nacional. Suerte Clara no realiza ese sorteo; en cada rifa puedes consultar la fuente y la regla usada para obtener el número ganador.</p></details>
        </div>
      </div>
    </section>
  </>;
}
