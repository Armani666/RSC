import { ShoppingBag } from "lucide-react";
import { money } from "@/lib/format";

export function DirectPurchaseButton({ raffleName, prize, priceCents }: {
  raffleName: string; prize: string; priceCents: number | null;
}) {
  if (priceCents === null) return null;
  const phone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "");
  const message = encodeURIComponent(`Hola, me interesa comprar directamente ${prize} de la rifa ${raffleName}.`);
  const href = phone && phone.length >= 10 && phone.length <= 15
    ? `https://wa.me/${phone}?text=${message}`
    : "/#redes";
  return <div className="direct-sale-callout">
    <div><strong>¿Prefieres comprar el producto directamente?</strong><span>Precio directo: {money(priceCents)} MXN</span></div>
    <a className="button button-outline" href={href} target={href.startsWith("https:") ? "_blank" : undefined}
      rel={href.startsWith("https:") ? "noreferrer" : undefined}>
      <ShoppingBag size={18} aria-hidden="true" />¿Te interesa comprarlo?
    </a>
  </div>;
}
