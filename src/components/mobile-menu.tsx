"use client";

import { useEffect, useRef } from "react";
import { Menu } from "lucide-react";
import Link from "next/link";

type NavigationItem = readonly [string, string];

export function MobileMenu({ links }: { links: readonly NavigationItem[] }) {
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (menuRef.current?.open && !menuRef.current.contains(event.target as Node)) {
        menuRef.current.open = false;
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menuRef.current?.open) {
        menuRef.current.open = false;
        menuRef.current.querySelector("summary")?.focus();
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const closeMenu = () => {
    if (menuRef.current) menuRef.current.open = false;
  };

  return <details className="mobile-menu" ref={menuRef}>
    <summary aria-label="Abrir menú"><Menu size={23} aria-hidden="true" /></summary>
    <nav aria-label="Principal">
      {links.map(([href, label]) => <Link key={href} className={href === "/en-vivo" ? "nav-live" : undefined} href={href} onClick={closeMenu}>{label}</Link>)}
    </nav>
  </details>;
}
