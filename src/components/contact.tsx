import { Facebook, Instagram } from "lucide-react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

function externalUrl(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function WhatsAppIcon({ size = 21 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><path d="M16.03 3.2A12.65 12.65 0 0 0 5.17 22.33L3.5 28.4l6.23-1.63A12.65 12.65 0 1 0 16.03 3.2Zm0 22.96c-1.9 0-3.77-.51-5.4-1.49l-.39-.23-3.7.97.99-3.6-.25-.4a10.25 10.25 0 1 1 8.75 4.75Zm5.63-7.68c-.3-.15-1.78-.88-2.05-.98-.28-.1-.48-.15-.68.15-.2.3-.78.98-.96 1.18-.18.2-.36.23-.66.08-.3-.15-1.27-.47-2.42-1.5-.9-.8-1.5-1.79-1.68-2.09-.18-.3-.02-.46.14-.61.13-.13.3-.36.45-.53.15-.18.2-.3.3-.5.1-.2.05-.38-.03-.53-.08-.15-.68-1.63-.93-2.23-.24-.58-.49-.5-.68-.51h-.58c-.2 0-.53.08-.8.38-.28.3-1.05 1.03-1.05 2.5s1.08 2.9 1.23 3.1c.15.2 2.12 3.24 5.14 4.54.72.31 1.28.5 1.72.64.72.23 1.37.2 1.89.12.58-.09 1.78-.73 2.03-1.43.25-.7.25-1.3.18-1.43-.08-.12-.28-.2-.58-.35Z"/></svg>;
}

export function WhatsAppContact() {
  const phone = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "");
  if (!phone || phone.length < 10 || phone.length > 15) return null;
  const message = encodeURIComponent("Hola, tengo una duda sobre Suerte Clara.");
  return <a className="whatsapp-social" href={`https://wa.me/${phone}?text=${message}`} target="_blank" rel="noreferrer" aria-label="Escríbenos por WhatsApp">
    <WhatsAppIcon size={21} />
  </a>;
}

export async function SocialLinks() {
  const settings = await db.siteSettings.findUnique({ where: { id: "global" }, select: { instagramUrls: true, facebookUrl: true } }).catch((error: unknown) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") return null;
    throw error;
  });
  const configuredInstagram = settings?.instagramUrls.slice(0, 1) ?? [];
  const instagramUrls = configuredInstagram.length
    ? configuredInstagram
    : [externalUrl(process.env.NEXT_PUBLIC_INSTAGRAM_URL)].filter((url): url is string => Boolean(url));
  const facebookUrl = externalUrl(settings?.facebookUrl ?? process.env.NEXT_PUBLIC_FACEBOOK_URL);
  const links: { label: string; href: string | null; Icon: typeof Instagram }[] = [
    ...(instagramUrls.length
      ? instagramUrls.map((href, index) => ({ label: `Instagram${instagramUrls.length > 1 ? ` ${index + 1}` : ""}`, href, Icon: Instagram }))
      : [{ label: "Instagram", href: null, Icon: Instagram }]),
    { label: "Facebook", href: facebookUrl, Icon: Facebook },
  ];
  return <nav className="social-links" id="redes" aria-label="Redes sociales">
    {links.length > 0 && <span>Síguenos</span>}
    <div className="social-network-list">
      {links.map(({ label, href, Icon }) => href
        ? <a className="social-icon" key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label}><Icon size={21} aria-hidden="true" /></a>
        : <span className="social-icon social-icon-unconfigured" key={label} role="img" aria-label={`${label}, enlace pendiente de configurar`} title={`Configura ${label} desde el perfil de Suerte Clara`}><Icon size={21} aria-hidden="true" /></span>)}
    </div>
    <WhatsAppContact />
  </nav>;
}
