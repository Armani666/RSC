import Link from "next/link";
import { BadgeCheck, ShieldCheck, TicketCheck } from "lucide-react";

export const metadata = { title: "Quiénes somos" };

const principles = [
  {
    icon: TicketCheck,
    title: "Rifas claras",
    text: "Consulta el premio, el precio, los números disponibles y las fechas antes de participar.",
  },
  {
    icon: BadgeCheck,
    title: "Organizadores identificables",
    text: "Cada rifa muestra quién la organiza para que sepas con quién estás participando.",
  },
  {
    icon: ShieldCheck,
    title: "Boletos verificables",
    text: "Puedes revisar el folio o el código QR de un boleto desde la página de verificación.",
  },
];

export default function AboutPage() {
  return <section className="wrap section standalone about-page">
    <div className="about-intro">
      <p className="eyebrow">QUIÉNES SOMOS</p>
      <h1>La emoción de participar, con la información clara.</h1>
      <p>Suerte Clara es una plataforma para descubrir rifas digitales, elegir números y consultar resultados desde un mismo lugar.</p>
      <div className="hero-actions">
        <Link className="button button-dark" href="/rifas">Explorar rifas</Link>
        <Link className="button button-outline" href="/verificar">Verificar un boleto</Link>
      </div>
    </div>

    <div className="about-grid">
      {principles.map(({ icon: Icon, title, text }) => <article className="about-card" key={title}>
        <span className="about-card-icon"><Icon size={23} aria-hidden="true" /></span>
        <h2>{title}</h2>
        <p>{text}</p>
      </article>)}
    </div>

    <div className="about-how surface">
      <div><p className="eyebrow">ASÍ FUNCIONA</p><h2>De elegir un número a consultar el resultado.</h2></div>
      <ol>
        <li>Explora una rifa y revisa sus condiciones y fechas.</li>
        <li>Selecciona tus números y guarda el enlace de tu apartado.</li>
        <li>Consulta tu boleto o el resultado en las secciones de verificación y resultados.</li>
      </ol>
    </div>
  </section>;
}
