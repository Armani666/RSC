import type { ReactNode } from "react";
import { Brand } from "@/components/site";
import { OrganizerNavigation } from "@/components/organizer-navigation";
import { logoutOrganizer } from "@/app/organizador/actions";
import { currentOrganizer } from "@/lib/organizer";

export default async function OrganizerLayout({ children }: { children: ReactNode }) {
  const organizer = await currentOrganizer();
  if (!organizer) return children;
  return <div className="organizer-app">
    <aside className="organizer-sidebar">
      <Brand />
      <div className="organizer-account"><span>ADMINISTRACIÓN</span><strong>{organizer.organizationName}</strong><small>{organizer.role.toLowerCase()}</small></div>
      <OrganizerNavigation canManageRaffles={organizer.role !== "OPERATOR"} />
      <form action={logoutOrganizer} className="organizer-logout-form">
        <button className="button button-outline" type="submit">Cerrar sesión</button>
      </form>
      <p className="organizer-help">Los cambios que guardes se reflejan en las páginas públicas.</p>
    </aside>
    <div className="organizer-main">{children}</div>
  </div>;
}
