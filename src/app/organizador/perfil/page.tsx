import { Facebook, Instagram } from "lucide-react";
import { saveSiteSocialLinks } from "@/app/organizador/profile-actions";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";

export const metadata = { title: "Perfil público" };

export default async function SiteProfilePage({ searchParams }: { searchParams: Promise<{ guardado?: string; error?: string }> }) {
  const organizer = await requireOrganizer();
  const query = await searchParams;
  if (organizer.role === "OPERATOR") return <section className="organizer-page"><h1>Acceso restringido</h1><p>Solicita permisos para editar el perfil público.</p></section>;
  const settings = await db.siteSettings.findUnique({ where: { id: "global" }, select: { instagramUrls: true, facebookUrl: true } });

  return <section className="organizer-page">
    <div className="admin-page-heading"><div><p className="eyebrow">PRESENCIA PÚBLICA</p><h1>Perfil de Suerte Clara</h1>
      <p>Configura un perfil de Instagram y una página de Facebook para el footer.</p></div></div>
    {query.guardado === "ok" && <p className="organizer-feedback" role="status">Perfiles guardados y publicados.</p>}
    {(query.error === "enlaces" || query.error === "instagram") && <p className="form-error" role="alert">Agrega un enlace válido al perfil de Instagram.</p>}
    {query.error === "facebook" && <p className="form-error" role="alert">Agrega un enlace válido a tu página de Facebook.</p>}
    <form className="surface winner-story-form" action={saveSiteSocialLinks}>
      <label>Instagram de Suerte Clara
        <input name="instagramUrl" type="url" inputMode="url" maxLength={500} defaultValue={settings?.instagramUrls[0] ?? ""} placeholder="https://www.instagram.com/suerteclara/" />
      </label>
      <small>Guarda un solo perfil; ese enlace se usará para el ícono de Instagram del footer.</small>
      <label>Facebook
        <input name="facebookUrl" type="url" inputMode="url" maxLength={1000} defaultValue={settings?.facebookUrl ?? ""} placeholder="https://www.facebook.com/tu-pagina" />
      </label>
      <small>Agrega el enlace de la página para mostrar su ícono junto a Instagram y WhatsApp.</small>
      <button className="button button-dark" type="submit"><Instagram size={18} aria-hidden="true" /><Facebook size={18} aria-hidden="true" />Guardar redes</button>
    </form>
  </section>;
}
