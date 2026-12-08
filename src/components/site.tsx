import { BadgeCheck, ShieldCheck, TicketCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicStatus } from "@/lib/catalog";
import { SocialLinks } from "@/components/contact";
import { MobileMenu } from "@/components/mobile-menu";

export function Brand() {
  return <Link href="/" className="brand" aria-label="Suerte Clara, inicio">
    <Image src="/logos/suerte-clara-verde.png" width={600} height={300} alt="Suerte Clara" />
  </Link>;
}

const navigation: readonly (readonly [string, string])[] = [
  ["/", "Inicio"],
  ["/rifas", "Rifas"],
  ["/#como-funciona", "Cómo funciona"],
  ["/resultados", "Resultados"],
  ["/nosotros", "Nosotros"],
  ["/en-vivo", "En vivo"],
];

export function Header() {
  return <header className="site-header">
    <div className="wrap header-inner">
      <Brand />
      <nav className="desktop-nav" aria-label="Principal">
        {navigation.map(([href, label]) => <Link key={href} className={href === "/en-vivo" ? "nav-live" : undefined} href={href}>{label}</Link>)}
      </nav>
      <div className="header-actions">
        <Link className="button button-outline header-verify" href="/verificar">
          <ShieldCheck size={18} aria-hidden="true" /> Verificar boleto
        </Link>
        <MobileMenu links={navigation} />
      </div>
    </div>
  </header>;
}

export function Footer() {
  return <footer className="site-footer">
    <div className="wrap footer-inner">
      <Brand />
      <p>Rifas digitales en México</p>
      <nav aria-label="Pie de página">
        <Link href="/rifas">Rifas</Link>
        <Link href="/#como-funciona">Cómo funciona</Link>
        <Link href="/resultados">Resultados</Link>
        <Link href="/verificar">Verificar boleto</Link>
        <Link href="/nosotros">Quiénes somos</Link>
      </nav>
      <SocialLinks />
      {(process.env.NEXT_PUBLIC_LEGAL_PERMIT || process.env.NEXT_PUBLIC_LEGAL_COMPANY || process.env.NEXT_PUBLIC_LEGAL_CONTACT) &&
        <div className="footer-legal">
          {process.env.NEXT_PUBLIC_LEGAL_PERMIT && <p>Permiso: {process.env.NEXT_PUBLIC_LEGAL_PERMIT}</p>}
          {process.env.NEXT_PUBLIC_LEGAL_COMPANY && <p>{process.env.NEXT_PUBLIC_LEGAL_COMPANY}</p>}
          {process.env.NEXT_PUBLIC_LEGAL_CONTACT && <p><a href={process.env.NEXT_PUBLIC_LEGAL_CONTACT.startsWith("http") ? process.env.NEXT_PUBLIC_LEGAL_CONTACT : "mailto:" + process.env.NEXT_PUBLIC_LEGAL_CONTACT}>Contacto</a></p>}
        </div>}
    </div>
  </footer>;
}

const states = {
  todas: "Todas",
  activa: "Activa",
  proxima: "Próxima",
  finalizada: "Finalizada",
  pausada: "Pausada",
};

export function Status({ status }: { status: PublicStatus }) {
  return <span className={"status status-" + status}><span aria-hidden="true" />{states[status]}</span>;
}

export function Identity({ demo }: { demo: boolean }) {
  return <span className="identity"><BadgeCheck size={17} aria-hidden="true" />
    {demo ? "Identidad de demostración" : "Identidad verificada"}
  </span>;
}

export function DemoNotice({ children }: { children?: ReactNode }) {
  return <p className="demo-note"><TicketCheck size={17} aria-hidden="true" />{children ?? "Demostración · Rifas y premios de ejemplo"}</p>;
}

export function RaffleTabs({ active, base, category }: { active: PublicStatus; base: string; category?: string }) {
  return <nav className="filter-tabs" aria-label="Estado de las rifas">
    <Link href={base + (category ? "?categoria=" + encodeURIComponent(category) : "") + (base === "/" ? "#rifas" : "")} aria-current={active === "todas" ? "page" : undefined}>Todas</Link>
    {([["activa", "Activas"], ["proxima", "Próximas"], ["finalizada", "Finalizadas"]] as const).map(([status, label]) =>
      <Link key={status} href={base + "?estado=" + status + (category ? "&categoria=" + encodeURIComponent(category) : "") + (base === "/" ? "#rifas" : "")} aria-current={active === status ? "page" : undefined}>
        {label}
      </Link>
    )}
  </nav>;
}

export function RaffleCategoryTabs({ active, base, category, categories }: {
  active: PublicStatus; base: string; category?: string; categories: string[];
}) {
  if (!categories.length) return null;
  const makeHref = (value?: string) => base + "?estado=" + active +
    (value ? "&categoria=" + encodeURIComponent(value) : "") + (base === "/" ? "#rifas" : "");
  return <nav className="category-tabs" aria-label="Categoría de las rifas">
    <Link href={makeHref()} aria-current={!category ? "page" : undefined}>Todas</Link>
    {categories.map((value) => <Link key={value} href={makeHref(value)} aria-current={category === value ? "page" : undefined}>{value}</Link>)}
  </nav>;
}

export function filterValue(value: string | string[] | undefined): PublicStatus {
  if (value === "activa" || value === "proxima" || value === "finalizada" || value === "pausada") return value;
  return "todas";
}
