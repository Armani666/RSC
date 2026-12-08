import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ORGANIZER_SESSION_COOKIE, resolveOrganizerSession, type OrganizerContext } from "@/lib/organizer-auth";
export { findOrganizerRaffle, listOrganizerActivity, listOrganizerRaffles, listOrganizerResults, listPendingReservations } from "@/lib/organizer-data";

export async function currentOrganizer() {
  const token = (await cookies()).get(ORGANIZER_SESSION_COOKIE)?.value;
  return resolveOrganizerSession(token);
}

export async function requireOrganizer(): Promise<OrganizerContext> {
  const context = await currentOrganizer();
  if (!context) redirect("/organizador/login");
  return context;
}

