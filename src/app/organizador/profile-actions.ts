"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";

function instagramUrl(form: FormData) {
  const value = String(form.get("instagramUrl") ?? "").trim();
  if (!value) return null;
  if (value.length > 500) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(url.hostname.toLowerCase()) || url.pathname === "/") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

function facebookUrl(form: FormData) {
  const value = String(form.get("facebookUrl") ?? "").trim();
  if (!value) return null;
  if (value.length > 1000) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["facebook.com", "www.facebook.com", "m.facebook.com"].includes(url.hostname.toLowerCase()) || url.pathname === "/") return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

export async function saveSiteSocialLinks(form: FormData) {
  const organizer = await requireOrganizer();
  if (organizer.role !== "OWNER" && organizer.role !== "ADMINISTRATOR") redirect("/organizador?acceso=sin-permiso");
  const instagram = instagramUrl(form);
  const facebook = facebookUrl(form);
  if (instagram === undefined) redirect("/organizador/perfil?error=instagram");
  if (facebook === undefined) redirect("/organizador/perfil?error=facebook");
  const urls = instagram ? [instagram] : [];

  const previous = await db.siteSettings.findUnique({ where: { id: "global" }, select: { instagramUrls: true, facebookUrl: true } });
  await db.$transaction(async (tx) => {
    await tx.siteSettings.upsert({
      where: { id: "global" },
      create: { id: "global", instagramUrls: urls, facebookUrl: facebook },
      update: { instagramUrls: urls, facebookUrl: facebook },
    });
    await tx.auditLog.create({
      data: {
        organizationId: organizer.organizationId, actor: organizer.userId,
        action: "site.social.updated", resource: "site_settings", resourceId: "global",
        requestId: randomUUID(), previous: { instagramCount: previous?.instagramUrls.length ?? 0, hasFacebook: Boolean(previous?.facebookUrl) },
        next: { instagramCount: urls.length, hasFacebook: Boolean(facebook) }, reason: "administrator_updated_site_social_links",
      },
    });
  });
  revalidatePath("/");
  revalidatePath("/nosotros");
  redirect("/organizador/perfil?guardado=ok");
}
