"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BarChart3, ClipboardCheck, Landmark, LayoutDashboard, Menu, Plus, Radio, Settings2, Share2, Store, Trophy, X } from "lucide-react";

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
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return <div className="organizer-nav-wrap" ref={menuRef}>
    <button
      className="organizer-menu-toggle"
      type="button"
      aria-expanded={open}
      aria-controls="organizer-navigation-links"
      aria-label={open ? "Cerrar menú de administración" : "Abrir menú de administración"}
      onClick={() => setOpen((value) => !value)}
    >
      {open ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
      <span>Administración</span>
    </button>
    <nav id="organizer-navigation-links" className={`organizer-nav${open ? " is-open" : ""}`} aria-label="Administración">
      {items.filter(({ href }) => canManageRaffles || (href !== "/organizador/rifas" && href !== "/organizador/rifas/nueva" && href !== "/organizador/metodos-de-pago" && href !== "/organizador/perfil")).map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : href === "/organizador/rifas"
          ? pathname === href || (pathname.startsWith(href + "/") && !pathname.startsWith(href + "/nueva"))
          : pathname === href || pathname.startsWith(href + "/");
        return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className={active ? "active" : undefined}>
          <Icon size={19} aria-hidden="true" /><span>{label}</span>
        </Link>;
      })}
      <Link href="/" target="_blank" onClick={() => setOpen(false)}><Store size={19} aria-hidden="true" /><span>Ver sitio público</span></Link>
    </nav>
  </div>;
}
