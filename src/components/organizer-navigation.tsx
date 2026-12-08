"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ClipboardCheck, Landmark, LayoutDashboard, Plus, Radio, Settings2, Share2, Store, Trophy } from "lucide-react";

const items = [
  { href: "/organizador", label: "Resumen", icon: LayoutDashboard, exact: true },
  { href: "/organizador/rifas", label: "Mis rifas", icon: Settings2 },
  { href: "/organizador/rifas/nueva", label: "Crear rifa", icon: Plus },
  { href: "/organizador/pagos", label: "Pagos por revisar", icon: ClipboardCheck },
  { href: "/organizador/metodos-de-pago", label: "Transferencias", icon: Landmark },
  { href: "/organizador/en-vivo", label: "En vivo", icon: Radio },
  { href: "/organizador/reportes", label: "Reportes y depósitos", icon: BarChart3 },
  { href: "/organizador/ganadores", label: "Ganadores", icon: Trophy },
  { href: "/organizador/perfil", label: "Redes sociales", icon: Share2 },
];

export function OrganizerNavigation({ canManageRaffles }: { canManageRaffles: boolean }) {
  const pathname = usePathname();
  return <nav className="organizer-nav" aria-label="Administración">
    {items.filter(({ href }) => canManageRaffles || (href !== "/organizador/rifas" && href !== "/organizador/rifas/nueva" && href !== "/organizador/metodos-de-pago" && href !== "/organizador/perfil")).map(({ href, label, icon: Icon, exact }) => {
      const active = exact ? pathname === href : href === "/organizador/rifas"
        ? pathname === href || (pathname.startsWith(href + "/") && !pathname.startsWith(href + "/nueva"))
        : pathname === href || pathname.startsWith(href + "/");
      return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={active ? "active" : undefined}>
        <Icon size={19} aria-hidden="true" /><span>{label}</span>
      </Link>;
    })}
    <Link href="/" target="_blank"><Store size={19} aria-hidden="true" /><span>Ver sitio público</span></Link>
  </nav>;
}
