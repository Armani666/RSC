"use client";

import { useEffect, useState } from "react";
import { Ticket } from "lucide-react";
import { money } from "@/lib/format";

export function MobilePurchaseBar({ priceCents }: { priceCents: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = document.getElementById("numeros");
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), { threshold: 0.05 });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  if (!visible) return null;
  return <div className="mobile-purchase-bar"><strong>{money(priceCents)} <small>MXN por boleto</small></strong>
    <a className="button button-lime" href="#numeros"><Ticket size={17} aria-hidden="true" />Elegir números</a></div>;
}
