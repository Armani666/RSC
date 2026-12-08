"use server";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { RaffleStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { savePublicImageUpload } from "@/lib/image-storage";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { hash } from "@/lib/crypto";
import { parseAdditionalPrizeLines, parsePackageLines } from "@/lib/ticket-packages";
import { publicationIssue, shouldRegisterDrawRule } from "@/lib/publication";
import { raffleDeletionBlockReason } from "@/lib/raffle-deletion";
import { phaseOneColumns } from "@/lib/phase-one-schema";
import { defaultTicketPackages } from "@/lib/ticket-packages";
import { testRafflePurgeIssue } from "@/lib/test-raffle-purge";

const ADMIN_ROLES = new Set(["OWNER", "ADMINISTRATOR"]);
const STATUSES = new Set<RaffleStatus>(["DRAFT", "SCHEDULED", "ACTIVE", "PAUSED", "ENDED", "COMPLETED"]);

function value(form: FormData, key: string, max = 4000) {
  return String(form.get(key) ?? "").trim().slice(0, max);
}

function integerField(form: FormData, key: string, min: number, max: number) {
  const raw = value(form, key, 20);
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

function priceField(form: FormData, key = "price") {
  const raw = value(form, key, 24);
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) return null;
  const [pesos, cents = ""] = raw.split(".");
  const amount = Number(pesos) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

function dateField(form: FormData, key: string) {
  const raw = value(form, key, 32);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return null;
  const date = new Date(raw + ":00-06:00"); // The organizer panel uses Mexico City time.
  return Number.isNaN(date.getTime()) ? null : date;
}

function slugFrom(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "rifa";
}

async function saveImage(form: FormData, currentImage?: string) {
  const hasCoverUpload = form.get("imageFile") instanceof File && (form.get("imageFile") as File).size > 0;
  const galleryUploadCount = form.getAll("galleryFiles").filter((entry) => entry instanceof File && entry.size > 0).length;
  if (galleryUploadCount > (hasCoverUpload ? 1 : 2)) throw new Error("Sube hasta 2 fotos por guardado, o 1 si también cambias la portada.");
  const sharedUpload = await savePublicImageUpload(form.get("imageFile"));
  if (sharedUpload) return sharedUpload;
  const file = form.get("imageFile");
  if (file instanceof File && file.size > 0) {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_LOCAL_IMAGE_UPLOADS !== "true") {
      throw new Error("En el portal publicado usa un enlace HTTPS. Las cargas requieren almacenamiento persistente.");
    }
    if (file.size > 2 * 1024 * 1024) throw new Error("La imagen debe pesar máximo 2 MB.");
    const allowed = new Map([
      ["image/jpeg", { ext: "jpg", signature: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff }],
      ["image/png", { ext: "png", signature: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }],
      ["image/webp", { ext: "webp", signature: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" }],
    ]);
    const imageType = allowed.get(file.type);
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!imageType || !imageType.signature(bytes)) throw new Error("Usa una imagen JPG, PNG o WebP válida.");
    const fileName = randomUUID() + "." + imageType.ext;
    const uploadDirectory = path.join(process.cwd(), "public", "uploads");
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(path.join(uploadDirectory, fileName), bytes, { flag: "wx" });
    return "/uploads/" + fileName;
  }

  const image = value(form, "imageUrl", 1000) || currentImage || "";
  if (!(image.startsWith("/") && !image.startsWith("//")) && !/^https:\/\//i.test(image)) {
    throw new Error("Agrega una imagen del sitio o un enlace HTTPS.");
  }
  return image;
}

async function saveGallery(form: FormData) {
  const kept = form.getAll("galleryKeep").map((entry) => String(entry)).filter(Boolean);
  if (kept.length > 20 || kept.some((url) => url.length > 1000 ||
    (!(url.startsWith("/") && !url.startsWith("//")) && !/^https:\/\//i.test(url)))) {
    throw new Error("La galería admite hasta 20 fotos con enlaces válidos.");
  }
  const urls = String(form.get("galleryUrls") ?? "").split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
  if (urls.some((url) => url.length > 1000 || !/^https:\/\//i.test(url) || !isHttpsUrl(url))) {
    throw new Error("Revisa los enlaces: deben ser direcciones HTTPS públicas que apunten directamente a una imagen.");
  }
  const files = form.getAll("galleryFiles").filter((entry) => entry instanceof File && entry.size > 0);
  const hasCoverUpload = form.get("imageFile") instanceof File && (form.get("imageFile") as File).size > 0;
  if (files.length > (hasCoverUpload ? 1 : 2)) throw new Error("Sube hasta 2 fotos por guardado, o 1 si también cambias la portada.");
  const combined = [...new Set([...kept, ...urls])];
  if (combined.length + files.length > 20) throw new Error("La galería admite hasta 20 fotos adicionales.");
  const uploaded: string[] = [];
  for (const file of files) {
    const url = await savePublicImageUpload(file);
    if (url) uploaded.push(url);
  }
  return [...combined, ...uploaded];
}

function isHttpsUrl(value: string) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

function raffleFields(form: FormData) {
  const name = value(form, "name", 100);
  const prize = value(form, "prize", 140);
  const description = value(form, "description", 2000);
  const category = value(form, "category", 40);
  const priceCents = priceField(form);
  const prizeCostRaw = value(form, "prizeCost", 24);
  const prizeCostCents = prizeCostRaw ? priceField(form, "prizeCost") : null;
  const directSaleEnabled = form.get("directSaleEnabled") === "on";
  const directSalePriceCents = directSaleEnabled ? priceField(form, "directSalePrice") : null;
  const startNumber = integerField(form, "startNumber", 0, 999_999_999);
  const endNumber = integerField(form, "endNumber", 1, 999_999_999);
  const numberWidth = integerField(form, "numberWidth", 1, 9);
  const maxPerBuyer = integerField(form, "maxPerBuyer", 1, 500);
  const reserveMinutes = integerField(form, "reserveMinutes", 5, 10_080);
  const salesStartAt = dateField(form, "salesStartAt");
  const salesEndAt = dateField(form, "salesEndAt");
  const drawAt = dateField(form, "drawAt");
  const liveUrl = value(form, "liveUrl", 1000) || null;
  const status = value(form, "status", 20) as RaffleStatus;
  const ticketPackages = parsePackageLines(value(form, "ticketPackages", 500));
  const additionalPrizes = parseAdditionalPrizeLines(value(form, "additionalPrizes", 4000));
  const earlyBirdPrize = value(form, "earlyBirdPrize", 140) || null;
  const earlyBirdDeadline = dateField(form, "earlyBirdDeadline");
  if (Boolean(earlyBirdPrize) !== Boolean(earlyBirdDeadline)) throw new Error("Completa el nombre del premio anticipado y la fecha límite de pago.");
  if (liveUrl && !youtubeEmbedUrl(liveUrl)) throw new Error("Usa un enlace HTTPS de una transmisión o video de YouTube con un ID válido.");
  const descriptionIssue = publicationIssue(description, status);
  if (descriptionIssue) throw new Error(descriptionIssue);
  if (!name || !prize || (!description && status !== "DRAFT") || !category || priceCents === null || startNumber === null ||
    endNumber === null || numberWidth === null || maxPerBuyer === null || reserveMinutes === null ||
    !salesStartAt || !salesEndAt || !drawAt || !STATUSES.has(status) || endNumber < startNumber ||
    endNumber - startNumber + 1 > 1_000_000_000 || drawAt < salesEndAt || salesEndAt <= salesStartAt ||
    maxPerBuyer > endNumber - startNumber + 1) {
    throw new Error("Revisa los datos. El sorteo debe ser posterior al cierre de venta y las fechas deben estar en orden.");
  }
  if (directSaleEnabled && directSalePriceCents === null) {
    throw new Error("Indica un precio válido para ofrecer la compra directa.");
  }
  if (prizeCostRaw && prizeCostCents === null) {
    throw new Error("Indica un costo real válido para el premio.");
  }
  const effectiveSalesStartAt = status === "ACTIVE" && salesStartAt > new Date() ? new Date() : salesStartAt;
  return {
    name, prize, description, category, priceCents, startNumber, endNumber,
    totalNumbers: endNumber - startNumber + 1, numberWidth, maxPerBuyer,
    reserveMinutes, salesStartAt: effectiveSalesStartAt, salesEndAt, drawAt, status,
    featured: form.get("featured") === "on", liveUrl, directSaleEnabled, directSalePriceCents, prizeCostCents,
    ticketPackages, additionalPrizes, earlyBirdPrize, earlyBirdDeadline,
  };
}

function managePath(error: string, id?: string): never {
  redirect(id ? `/organizador/rifas/${id}?error=${encodeURIComponent(error)}` : `/organizador/rifas/nueva?error=${encodeURIComponent(error)}`);
}

function refreshRafflePages(slug?: string) {
  revalidatePath("/");
  revalidatePath("/rifas");
  revalidatePath("/organizador");
  revalidatePath("/organizador/rifas");
  if (slug) revalidatePath("/rifas/" + slug);
}

function withoutPhaseOneSettings(fields: ReturnType<typeof raffleFields>) {
  const { ticketPackages: _ticketPackages, additionalPrizes: _additionalPrizes, earlyBirdPrize: _earlyBirdPrize,
    earlyBirdDeadline: _earlyBirdDeadline, ...base } = fields;
  void _ticketPackages;
  void _additionalPrizes;
  void _earlyBirdPrize;
  void _earlyBirdDeadline;
  return base;
}

function hasCustomPhaseOneSettings(fields: ReturnType<typeof raffleFields>) {
  return JSON.stringify(fields.ticketPackages) !== JSON.stringify(defaultTicketPackages) ||
    fields.additionalPrizes.length > 0 || Boolean(fields.earlyBirdPrize) || Boolean(fields.earlyBirdDeadline);
}

export async function createRaffle(form: FormData) {
  const organizer = await requireOrganizer();
  if (!ADMIN_ROLES.has(organizer.role)) redirect("/organizador?acceso=sin-permiso");
  let fields: ReturnType<typeof raffleFields>;
  let image: string;
  let gallery: string[];
  try {
    fields = raffleFields(form);
    image = await saveImage(form);
    gallery = await saveGallery(form);
  } catch (error) {
    managePath(error instanceof Error ? error.message : "No se pudo guardar la rifa.");
  }
  if (fields.status === "COMPLETED") managePath("Una rifa solo queda finalizada cuando se publica su resultado.");

  const schema = await phaseOneColumns();
  if (!schema.raffleSettings && hasCustomPhaseOneSettings(fields)) {
    managePath("Para guardar paquetes o premios personalizados, primero hay que aplicar la actualización pendiente de la base de datos.");
  }

  if (fields.status === "ACTIVE") {
    const issue = publicationIssue(fields.description, fields.status, await db.paymentMethod.count({ where: { organizationId: organizer.organizationId, active: true, type: "TRANSFER" } }));
    if (issue) managePath(issue);
  }

  const baseSlug = slugFrom(fields.name);
  const raffle = await db.$transaction(async (tx) => {
    let slug = baseSlug;
    if (await tx.raffle.findUnique({ where: { slug }, select: { id: true } })) slug = baseSlug + "-" + randomUUID().slice(0, 6);
    if (fields.featured) await tx.raffle.updateMany({
      where: { organizationId: organizer.organizationId, featured: true }, data: { featured: false },
    });
    const created = await tx.raffle.create({
      data: { ...(schema.raffleSettings ? fields : withoutPhaseOneSettings(fields)), image, gallery, slug, organizationId: organizer.organizationId },
      select: { id: true, slug: true },
    });
    if (fields.status !== "DRAFT") {
      const lockedAt = new Date();
      const digits = fields.numberWidth;
      const sourceLabel = "Lotería Nacional";
      const method = `Últimos ${digits} dígitos del premio mayor publicado`;
      const fallback = "Si el número no corresponde a un boleto pagado, se espera el siguiente resultado oficial; no se remapea.";
      const ruleHash = hash(JSON.stringify({ organizationId: organizer.organizationId, raffleId: created.id, sourceLabel, method, digits, fallback, lockedAt }));
      await tx.drawRule.create({ data: { organizationId: organizer.organizationId, raffleId: created.id, sourceLabel, method, digits, fallback, lockedAt, ruleHash } });
    }
    await tx.auditLog.create({
      data: {
        organizationId: organizer.organizationId, actor: organizer.userId, action: "raffle.created",
        resource: "raffle", resourceId: created.id, requestId: randomUUID(),
        next: { slug, name: fields.name, status: fields.status }, reason: "organizer_created_raffle",
      },
    });
    return created;
  });
  refreshRafflePages(raffle.slug);
  redirect("/organizador/rifas/" + raffle.id + "?guardado=creada");
}

export async function updateRaffle(form: FormData) {
  const organizer = await requireOrganizer();
  if (!ADMIN_ROLES.has(organizer.role)) redirect("/organizador?acceso=sin-permiso");
  const raffleId = value(form, "raffleId", 36);
  if (!/^[0-9a-f-]{36}$/i.test(raffleId)) redirect("/organizador/rifas?error=rifa-invalida");
  const current = await db.raffle.findFirst({
    where: { id: raffleId, organizationId: organizer.organizationId },
    select: { id: true, slug: true, image: true, gallery: true, status: true, startNumber: true, endNumber: true, numberWidth: true },
  });
  if (!current) redirect("/organizador/rifas?error=rifa-invalida");

  let fields: ReturnType<typeof raffleFields>;
  let image: string;
  let gallery: string[];
  try {
    fields = raffleFields(form);
    image = await saveImage(form, current.image);
    gallery = await saveGallery(form);
  } catch (error) {
    managePath(error instanceof Error ? error.message : "No se pudo guardar la rifa.", raffleId);
  }
  const schema = await phaseOneColumns();
  if (!schema.raffleSettings && hasCustomPhaseOneSettings(fields)) {
    managePath("Para guardar paquetes o premios personalizados, primero hay que aplicar la actualización pendiente de la base de datos.", raffleId);
  }
  if ((fields.status === "COMPLETED" && current.status !== "COMPLETED") ||
    (current.status === "COMPLETED" && fields.status !== "COMPLETED")) {
    managePath("Una rifa finalizada no puede cambiar de estado desde el editor. Para eliminar datos de prueba, usa la opción de borrado en Mis rifas.", raffleId);
  }
  if (fields.status === "ACTIVE") {
    const issue = publicationIssue(fields.description, fields.status, await db.paymentMethod.count({ where: { organizationId: organizer.organizationId, active: true, type: "TRANSFER" } }));
    if (issue) managePath(issue, raffleId);
  }
  const updateError = await db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Raffle" WHERE "id" = ${raffleId}::uuid
        AND "organizationId" = ${organizer.organizationId}::uuid FOR UPDATE
    `;
    if (!locked.length) return "La rifa ya no está disponible para editar.";
    const existingRule = await tx.drawRule.findUnique({ where: { raffleId }, select: { digits: true } });
    if (existingRule && existingRule.digits !== fields.numberWidth) {
      return "La regla del sorteo ya está registrada. No puedes cambiar sus dígitos.";
    }
    if (shouldRegisterDrawRule(current.status, fields.status, Boolean(existingRule))) {
      const lockedAt = new Date();
      const digits = fields.numberWidth;
      const sourceLabel = "Lotería Nacional";
      const method = `Últimos ${digits} dígitos del premio mayor publicado`;
      const fallback = "Si el número no corresponde a un boleto pagado, se espera el siguiente resultado oficial; no se remapea.";
      const ruleHash = hash(JSON.stringify({ organizationId: organizer.organizationId, raffleId, sourceLabel, method, digits, fallback, lockedAt }));
      await tx.drawRule.create({ data: { organizationId: organizer.organizationId, raffleId, sourceLabel, method, digits, fallback, lockedAt, ruleHash } });
    }
    if (fields.startNumber !== current.startNumber || fields.endNumber !== current.endNumber || fields.numberWidth !== current.numberWidth) {
      const hasAllocations = await tx.reservedNumber.count({ where: { organizationId: organizer.organizationId, raffleId } });
      if (hasAllocations > 0) return "No se puede cambiar el rango porque ya existen apartados o boletos en esta rifa.";
    }
    if (fields.featured) await tx.raffle.updateMany({
      where: { organizationId: organizer.organizationId, featured: true, id: { not: raffleId } }, data: { featured: false },
    });
    const result = await tx.raffle.updateMany({
      where: { id: raffleId, organizationId: organizer.organizationId },
      data: { ...(schema.raffleSettings ? fields : withoutPhaseOneSettings(fields)), image, gallery },
    });
    if (result.count !== 1) return "La rifa ya no está disponible para editar.";
    await tx.auditLog.create({
      data: {
        organizationId: organizer.organizationId, actor: organizer.userId, action: "raffle.updated",
        resource: "raffle", resourceId: raffleId, requestId: randomUUID(),
        previous: { status: current.status, slug: current.slug },
        next: { status: fields.status, name: fields.name, slug: current.slug }, reason: "organizer_updated_raffle",
      },
    });
    return null;
  });
  if (updateError) managePath(updateError, raffleId);
  refreshRafflePages(current.slug);
  redirect("/organizador/rifas/" + raffleId + "?guardado=actualizada");
}

export async function deleteEmptyRaffle(form: FormData) {
  const organizer = await requireOrganizer();
  if (!ADMIN_ROLES.has(organizer.role)) redirect("/organizador?acceso=sin-permiso");
  const raffleId = value(form, "raffleId", 36);
  if (!/^[0-9a-f-]{36}$/i.test(raffleId)) redirect("/organizador/rifas?eliminacion=invalida");
  let removed: { id: string; name: string; slug: string; featured: boolean; rule: { id: string; result: { id: string } | null } | null } | null;
  try {
    removed = await db.$transaction(async (tx) => {
    const raffle = await tx.raffle.findFirst({ where: { id: raffleId, organizationId: organizer.organizationId }, select: {
      id: true, name: true, slug: true, featured: true, rule: { select: { id: true, result: { select: { id: true } } } },
    } });
    if (!raffle) return null;
    const [reservations, numbers, tickets] = await Promise.all([
      tx.reservation.count({ where: { organizationId: organizer.organizationId, raffleId } }),
      tx.reservedNumber.count({ where: { organizationId: organizer.organizationId, raffleId } }),
      tx.digitalTicket.count({ where: { organizationId: organizer.organizationId, raffleId } }),
    ]);
    const blockReason = raffleDeletionBlockReason({ featured: raffle.featured, reservations, numbers, tickets, hasResult: Boolean(raffle.rule?.result) });
    if (blockReason) return null;
    if (raffle.rule) {
      // La regla es inmutable. La base solo permite eliminarla dentro de esta
      // transacción controlada y si la rifa sigue vacía, sin resultado y sin destacar.
      await tx.$queryRaw`SELECT set_config('suerte_clara.allow_empty_raffle_rule_delete', 'on', true)`;
      await tx.drawRule.delete({ where: { id: raffle.rule.id } });
      await tx.$queryRaw`SELECT set_config('suerte_clara.allow_empty_raffle_rule_delete', 'off', true)`;
    }
    await tx.auditLog.create({ data: {
      organizationId: organizer.organizationId, actor: organizer.userId, action: "raffle.deleted", resource: "raffle", resourceId: raffle.id,
      requestId: randomUUID(), previous: { name: raffle.name }, reason: "organizer_deleted_empty_raffle",
    } });
    await tx.raffle.delete({ where: { id: raffle.id } });
      return raffle;
    });
  } catch {
    redirect("/organizador/rifas?eliminacion=error");
  }
  if (!removed) redirect("/organizador/rifas?eliminacion=protegida");
  revalidatePath("/"); revalidatePath("/rifas"); revalidatePath("/organizador"); revalidatePath("/organizador/rifas");
  redirect("/organizador/rifas?eliminacion=ok");
}

export async function purgeCompletedTestRaffle(form: FormData) {
  const organizer = await requireOrganizer();
  if (!ADMIN_ROLES.has(organizer.role)) redirect("/organizador?acceso=sin-permiso");
  const raffleId = value(form, "raffleId", 36);
  const confirmedName = value(form, "confirmedName", 120);
  const confirmedTestData = form.get("confirmedTestData") === "on";
  if (!/^[0-9a-f-]{36}$/i.test(raffleId)) redirect("/organizador/rifas?eliminacion=invalida");

  let outcome: "deleted" | "protected" | "confirmation" | "missing";
  try {
    outcome = await db.$transaction(async (tx) => {
      const raffle = await tx.raffle.findFirst({
        where: { id: raffleId, organizationId: organizer.organizationId },
        select: {
          id: true, name: true, slug: true, status: true, featured: true,
          rule: { select: { id: true, ruleHash: true, result: { select: { id: true } } } },
          reservations: { select: { id: true, customerId: true, status: true, payment: { select: { status: true } } } },
        },
      });
      if (!raffle) return "missing";
      const issue = testRafflePurgeIssue({
        role: organizer.role, status: raffle.status, featured: raffle.featured,
        hasResult: Boolean(raffle.rule?.result), raffleName: raffle.name, confirmedName, confirmedTestData,
      });
      if (issue === "PROTECTED" || issue === "ROLE") return "protected";
      if (issue === "CONFIRMATION") return "confirmation";

      const [numbers, tickets] = await Promise.all([
        tx.reservedNumber.count({ where: { organizationId: organizer.organizationId, raffleId } }),
        tx.digitalTicket.findMany({ where: { organizationId: organizer.organizationId, raffleId }, select: { id: true } }),
      ]);
      const reservationIds = raffle.reservations.map(({ id }) => id);
      const customerIds = [...new Set(raffle.reservations.map(({ customerId }) => customerId))];
      const confirmedReservations = raffle.reservations.filter(({ status, payment }) => status === "PAID" && payment?.status === "CONFIRMED").length;

      await tx.auditLog.create({ data: {
        organizationId: organizer.organizationId,
        actor: organizer.userId,
        action: "raffle.test_data.purged",
        resource: "raffle",
        resourceId: raffle.id,
        requestId: randomUUID(),
        previous: {
          name: raffle.name, slug: raffle.slug, status: raffle.status,
          reservationCount: reservationIds.length, confirmedReservationCount: confirmedReservations,
          numberCount: numbers, ticketCount: tickets.length, drawRuleHash: raffle.rule?.ruleHash ?? null,
        },
        reason: "owner_confirmed_all_raffle_movements_are_test_data",
      } });

      const ticketIds = tickets.map(({ id }) => id);
      if (ticketIds.length) await tx.verificationToken.deleteMany({ where: { organizationId: organizer.organizationId, ticketId: { in: ticketIds } } });
      await tx.digitalTicket.deleteMany({ where: { organizationId: organizer.organizationId, raffleId } });
      await tx.reservedNumber.deleteMany({ where: { organizationId: organizer.organizationId, raffleId } });
      if (reservationIds.length) {
        await tx.payment.deleteMany({ where: { organizationId: organizer.organizationId, reservationId: { in: reservationIds } } });
        await tx.reservation.deleteMany({ where: { organizationId: organizer.organizationId, id: { in: reservationIds } } });
      }
      if (customerIds.length) await tx.customer.deleteMany({
        where: { organizationId: organizer.organizationId, id: { in: customerIds }, reservations: { none: {} } },
      });
      if (raffle.rule) {
        await tx.$queryRaw`SELECT set_config('suerte_clara.allow_empty_raffle_rule_delete', 'on', true)`;
        await tx.drawRule.delete({ where: { id: raffle.rule.id } });
      }
      await tx.raffle.delete({ where: { id: raffle.id } });
      return "deleted";
    }, { maxWait: 8_000, timeout: 30_000 });
  } catch {
    redirect("/organizador/rifas?eliminacion=error");
  }

  if (outcome === "protected") redirect("/organizador/rifas?eliminacion=protegida");
  if (outcome === "confirmation") redirect("/organizador/rifas?eliminacion=confirmacion");
  if (outcome === "missing") redirect("/organizador/rifas?eliminacion=invalida");
  revalidatePath("/");
  revalidatePath("/rifas");
  revalidatePath("/resultados");
  revalidatePath("/organizador");
  revalidatePath("/organizador/rifas");
  redirect("/organizador/rifas?eliminacion=ok");
}

export async function saveRaffleLiveStream(form: FormData) {
  const organizer = await requireOrganizer();
  if (!ADMIN_ROLES.has(organizer.role)) redirect("/organizador?acceso=sin-permiso");
  const raffleId = value(form, "raffleId", 36);
  const liveUrl = value(form, "liveUrl", 1000) || null;
  if (!/^[0-9a-f-]{36}$/i.test(raffleId) || (liveUrl && !youtubeEmbedUrl(liveUrl))) {
    redirect("/organizador/en-vivo?error=enlace");
  }
  const raffle = await db.raffle.findFirst({
    where: { id: raffleId, organizationId: organizer.organizationId },
    select: { id: true, name: true, liveUrl: true },
  });
  if (!raffle) redirect("/organizador/en-vivo?error=rifa");
  await db.$transaction(async (tx) => {
    await tx.raffle.update({ where: { id: raffle.id }, data: { liveUrl } });
    await tx.auditLog.create({ data: {
      organizationId: organizer.organizationId, actor: organizer.userId, action: "raffle.livestream.updated",
      resource: "raffle", resourceId: raffle.id, requestId: randomUUID(),
      previous: { hasLiveUrl: Boolean(raffle.liveUrl) }, next: { hasLiveUrl: Boolean(liveUrl) }, reason: "organizer_updated_raffle_livestream",
    } });
  });
  revalidatePath("/en-vivo");
  revalidatePath("/organizador/en-vivo");
  revalidatePath("/organizador");
  redirect("/organizador/en-vivo?guardado=ok");
}
