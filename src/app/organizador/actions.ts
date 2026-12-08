"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { authenticateOrganizer, createOrganizerSession, deleteOrganizerSession, ORGANIZER_SESSION_COOKIE, ORGANIZER_SESSION_TTL_MS } from "@/lib/organizer-auth";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { numberLabel } from "@/lib/format";
import { savePublicImageUpload } from "@/lib/image-storage";
import { activeKey, hash, publicFolio, signTicket } from "@/lib/crypto";
import { getPaidNumberContact } from "@/lib/verification";
import { parseEvidenceUrl } from "@/lib/evidence";
import { winnerStoryNeedsConsent } from "@/lib/winner-story";

export async function registerOfficialWinner(formData: FormData) {
  const organizer = await requireOrganizer();
  if (organizer.role !== "OWNER" && organizer.role !== "ADMINISTRATOR") redirect("/organizador?acceso=sin-permiso");
  const raffleId = String(formData.get("raffleId") ?? "");
  const selectedNumber = Number(formData.get("selectedNumber"));
  const rawValue = String(formData.get("rawValue") ?? "").trim();
  const rawEvidenceUrl = String(formData.get("evidenceUrl") ?? "").trim();
  const returnTo = "/organizador/ganadores?rifa=" + encodeURIComponent(raffleId) + "&numero=" + encodeURIComponent(String(selectedNumber));
  if (!/^[0-9a-f-]{36}$/i.test(raffleId) || !Number.isSafeInteger(selectedNumber) || selectedNumber < 0 ||
    !/^\d{1,32}$/.test(rawValue) || formData.get("confirmOfficialResult") !== "on" || rawEvidenceUrl.length > 1000) {
    redirect(returnTo + "&resultado=invalido");
  }
  let evidenceUrl: string;
  try {
    const parsed = parseEvidenceUrl(rawEvidenceUrl);
    if (!parsed) throw new Error("Fuente no permitida");
    evidenceUrl = parsed.toString();
  } catch {
    redirect(returnTo + "&resultado=evidencia");
  }

  const raffle = await db.raffle.findFirst({
    where: { id: raffleId, organizationId: organizer.organizationId },
    select: { id: true, name: true, slug: true, status: true, startNumber: true, endNumber: true, numberWidth: true,
      rule: { select: { id: true, digits: true, method: true, sourceLabel: true, fallback: true, result: { select: { id: true, winningNumber: true } } } } },
  });
  if (!raffle || raffle.status === "DRAFT" || selectedNumber < raffle.startNumber || selectedNumber > raffle.endNumber) {
    redirect(returnTo + "&resultado=rifa");
  }
  if (raffle.rule?.result) redirect(returnTo + "&resultado=ya-registrado");
  const digits = raffle.rule?.digits ?? raffle.numberWidth;
  const suffixRule = raffle.rule ? /(?:últimos|ultimos)\s+(\d+)\s+d[ií]gitos/i.exec(raffle.rule.method) : null;
  if (raffle.rule && (!suffixRule || Number(suffixRule[1]) !== digits)) redirect(returnTo + "&resultado=regla");
  if (!Number.isInteger(digits) || digits < 1 || rawValue.length < digits) redirect(returnTo + "&resultado=valor");
  const winningNumber = Number(rawValue.slice(-digits));
  if (winningNumber < raffle.startNumber || winningNumber > raffle.endNumber || winningNumber !== selectedNumber) {
    redirect(returnTo + "&resultado=no-coincide&esperado=" + encodeURIComponent(numberLabel(winningNumber, raffle.numberWidth)));
  }
  const winner = await getPaidNumberContact(organizer.organizationId, raffleId, winningNumber);
  if (!winner) redirect(returnTo + "&resultado=sin-boleto");

  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Raffle" WHERE "id" = ${raffleId}::uuid AND "organizationId" = ${organizer.organizationId}::uuid FOR UPDATE`;
    const current = await tx.raffle.findFirst({
      where: { id: raffleId, organizationId: organizer.organizationId },
      select: { id: true, name: true, slug: true, status: true, numberWidth: true,
        rule: { select: { id: true, digits: true, method: true, sourceLabel: true, fallback: true, result: { select: { id: true } } } } },
    });
    if (!current || current.status === "DRAFT") return "rifa" as const;
    if (current.rule?.result) return "ya-registrado" as const;
    const effectiveDigits = current.rule?.digits ?? current.numberWidth;
    const currentSuffixRule = current.rule ? /(?:últimos|ultimos)\s+(\d+)\s+d[ií]gitos/i.exec(current.rule.method) : null;
    if ((current.rule && (!currentSuffixRule || Number(currentSuffixRule[1]) !== effectiveDigits)) ||
      rawValue.length < effectiveDigits || Number(rawValue.slice(-effectiveDigits)) !== selectedNumber) return "no-coincide" as const;

    const now = new Date();
    const sourceLabel = current.rule?.sourceLabel ?? "Lotería Nacional (captura manual)";
    const method = current.rule?.method ?? `Últimos ${effectiveDigits} dígitos del premio mayor publicado`;
    const fallback = current.rule?.fallback ?? "Si el número no corresponde a un boleto pagado, se espera el siguiente resultado oficial; no se remapea.";
    const lockedAt = now;
    const ruleHash = hash(JSON.stringify({ organizationId: organizer.organizationId, raffleId, sourceLabel, method, digits: effectiveDigits, fallback, lockedAt }));
    const ruleId = current.rule?.id ?? randomUUID();
    if (!current.rule) await tx.drawRule.create({ data: {
      id: ruleId, organizationId: organizer.organizationId, raffleId, sourceLabel, method,
      digits: effectiveDigits, fallback, lockedAt, ruleHash,
    } });
    const nameParts = winner.name.trim().split(/\s+/).filter(Boolean);
    const winnerMask = nameParts.length > 1 ? `${nameParts[0]} ${nameParts.at(-1)![0]}.` : nameParts[0] ?? "Ganador confirmado";
    await tx.$executeRaw`
      INSERT INTO "DrawResult" (
        "id", "organizationId", "ruleId", "rawValue", "winningNumber", "winnerMask",
        "observedAt", "checkedAt", "publishedAt", "evidenceUrl", "deliveryStatus"
      ) VALUES (
        ${randomUUID()}::uuid, ${organizer.organizationId}::uuid, ${ruleId}::uuid, ${rawValue}, ${winningNumber}, ${winnerMask},
        ${now}, ${now}, ${now}, ${evidenceUrl}, ${"Resultado oficial verificado por administración"}
      )
    `;
    await tx.raffle.update({ where: { id: raffleId }, data: { status: "COMPLETED" } });
    await tx.auditLog.create({ data: {
      organizationId: organizer.organizationId, actor: organizer.userId, action: "draw.result.published",
      resource: "raffle_result", resourceId: raffleId, requestId: randomUUID(),
      next: { raffleName: current.name, winningNumber, sourceLabel, evidenceUrl, winnerMask },
      reason: "administrator_verified_loteria_nacional_result",
    } });
    return "published" as const;
  });
  if (result === "rifa") redirect(returnTo + "&resultado=rifa");
  if (result === "ya-registrado") redirect(returnTo + "&resultado=ya-registrado");
  if (result === "no-coincide") redirect(returnTo + "&resultado=no-coincide");
  revalidatePath("/");
  revalidatePath("/rifas");
  revalidatePath("/rifas/" + raffle.slug);
  revalidatePath("/resultados");
  revalidatePath("/resultados/" + raffle.slug);
  revalidatePath("/organizador");
  revalidatePath("/organizador/ganadores");
  redirect(returnTo + "&resultado=publicado");
}

export async function confirmReservationPayment(formData: FormData) {
  const organizer = await requireOrganizer();
  const returnTo = formData.get("returnTo") === "/organizador/pagos" ? "/organizador/pagos" : "/organizador";
  const reservationId = String(formData.get("reservationId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(reservationId) || formData.get("confirmFunds") !== "on") {
    redirect(returnTo + "?pago=invalido");
  }

  const result = await db.$transaction(async (tx) => {
    const now = new Date();
    const reservation = await tx.reservation.findFirst({
      where: {
        id: reservationId,
        organizationId: organizer.organizationId,
        status: { in: ["RESERVED", "PAYMENT_PENDING"] },
        expiresAt: { gt: now },
        payment: { is: null },
      },
      select: {
        id: true, raffleId: true, organizationId: true, totalCents: true, quantity: true,
        numbers: { select: { id: true, number: true, status: true } },
      },
    });
    if (!reservation || reservation.numbers.length !== reservation.quantity ||
      reservation.numbers.some(({ status }) => status !== "RESERVED")) return false;

    const reservationUpdate = await tx.reservation.updateMany({
      where: {
        id: reservation.id,
        organizationId: organizer.organizationId,
        status: { in: ["RESERVED", "PAYMENT_PENDING"] },
        expiresAt: { gt: now },
        payment: { is: null },
      },
      data: { status: "PAID" },
    });
    if (reservationUpdate.count !== 1) return false;

    const paymentId = randomUUID();
    await tx.payment.create({
      data: {
        id: paymentId,
        organizationId: organizer.organizationId,
        reservationId: reservation.id,
        status: "CONFIRMED",
        amountCents: reservation.totalCents,
        confirmedAt: now,
      },
    });
    const allocationUpdate = await tx.reservedNumber.updateMany({
      where: {
        organizationId: organizer.organizationId,
        raffleId: reservation.raffleId,
        reservationId: reservation.id,
        status: "RESERVED",
      },
      data: { status: "PAID" },
    });
    if (allocationUpdate.count !== reservation.quantity) throw new Error("No coinciden los boletos del apartado.");

    const keyId = activeKey("TICKET");
    const issuedAt = now;
    const tickets = reservation.numbers.map(({ id: allocationId, number }) => {
      const fields = { id: randomUUID(), raffleId: reservation.raffleId, number, paymentId, issuedAt, version: 1 };
      return {
        ...fields,
        organizationId: organizer.organizationId,
        allocationId,
        folio: publicFolio("SC"),
        status: "VALID" as const,
        keyId,
        signature: signTicket(fields, keyId),
      };
    });
    await tx.digitalTicket.createMany({ data: tickets });
    await tx.auditLog.create({
      data: {
        organizationId: organizer.organizationId,
        actor: organizer.userId,
        action: "payment.confirmed",
        resource: "reservation",
        resourceId: reservation.id,
        requestId: randomUUID(),
        previous: { status: "RESERVED" },
        next: { status: "PAID", quantity: reservation.quantity, ticketCount: tickets.length },
        reason: "administrator_confirmed_funds",
      },
    });
    return true;
  }, { maxWait: 8_000, timeout: 15_000 });

  if (!result) redirect(returnTo + "?pago=ya-procesado");
  revalidatePath("/organizador");
  revalidatePath("/organizador/pagos");
  redirect(returnTo + "?pago=confirmado");
}

export async function deleteUnpaidMovement(formData: FormData) {
  const organizer = await requireOrganizer();
  if (organizer.role !== "OWNER" && organizer.role !== "ADMINISTRATOR") redirect("/organizador?acceso=sin-permiso");
  const reservationId = String(formData.get("reservationId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(reservationId)) redirect("/organizador/reportes?eliminacion=invalida");
  const removed = await db.$transaction(async (tx) => {
    const reservation = await tx.reservation.findFirst({
      where: { id: reservationId, organizationId: organizer.organizationId, status: { not: "PAID" }, payment: { is: null } },
      select: { id: true, raffleId: true, folio: true, status: true, numbers: { select: { id: true } }, raffle: { select: { name: true } } },
    });
    if (!reservation) return false;
    const tickets = await tx.digitalTicket.count({ where: { organizationId: organizer.organizationId, allocationId: { in: reservation.numbers.map(({ id }) => id) } } });
    if (tickets) return false;
    await tx.auditLog.create({ data: {
      organizationId: organizer.organizationId, actor: organizer.userId, action: "reservation.deleted", resource: "reservation", resourceId: reservation.id,
      requestId: randomUUID(), previous: { folio: reservation.folio, status: reservation.status, raffle: reservation.raffle.name }, reason: "organizer_removed_unpaid_movement",
    } });
    await tx.reservedNumber.deleteMany({ where: { organizationId: organizer.organizationId, raffleId: reservation.raffleId, reservationId: reservation.id } });
    await tx.reservation.delete({ where: { id: reservation.id } });
    return true;
  });
  if (!removed) redirect("/organizador/reportes?eliminacion=protegida");
  revalidatePath("/organizador"); revalidatePath("/organizador/reportes"); revalidatePath("/organizador/pagos"); revalidatePath("/organizador/rifas");
  redirect("/organizador/reportes?eliminacion=ok");
}

export async function publishWinnerStory(formData: FormData) {
  const organizer = await requireOrganizer();
  if (organizer.role !== "OWNER" && organizer.role !== "ADMINISTRATOR") redirect("/organizador?historia=sin-permiso");
  const returnTo = formData.get("returnTo") === "/organizador/ganadores" ? "/organizador/ganadores" : "/organizador";

  const raffleId = String(formData.get("raffleId") ?? "");
  const rawPhotoUrl = String(formData.get("photoUrl") ?? "").trim();
  const rawPublicationUrl = String(formData.get("winnerPublicationUrl") ?? "").trim();
  const testimonial = String(formData.get("testimonial") ?? "").trim().replace(/\s+/g, " ");
  const consent = formData.get("consent") === "on";
  let winnerPublicationUrl: string | null = null;
  if (rawPublicationUrl) {
    if (rawPublicationUrl.length > 1000) redirect(returnTo + "?historia=invalida");
    try {
      const parsed = new URL(rawPublicationUrl);
      if (parsed.protocol !== "https:" || !["instagram.com", "www.instagram.com"].includes(parsed.hostname.toLowerCase()) || parsed.pathname === "/") redirect(returnTo + "?historia=invalida");
      winnerPublicationUrl = parsed.toString();
    } catch {
      redirect(returnTo + "?historia=invalida");
    }
  }
  let photoUrl: string | null;
  try {
    photoUrl = await savePublicImageUpload(formData.get("winnerPhotoFile"));
    if (!photoUrl && rawPhotoUrl) {
      if (rawPhotoUrl.length > 1000) redirect(returnTo + "?historia=invalida");
      if (rawPhotoUrl.startsWith("/uploads/") && !rawPhotoUrl.includes("..")) photoUrl = rawPhotoUrl;
      else {
        const parsed = new URL(rawPhotoUrl);
        if (parsed.protocol !== "https:") redirect(returnTo + "?historia=invalida");
        photoUrl = parsed.toString();
      }
    }
  } catch {
    redirect(returnTo + "?historia=invalida");
  }
  if (!raffleId || testimonial.length > 500 || (winnerStoryNeedsConsent({ photoUrl, testimonial, publicationUrl: winnerPublicationUrl }) && !consent)) {
    redirect(returnTo + "?historia=invalida");
  }

  const updated = await db.$transaction(async (tx) => {
    const raffle = await tx.raffle.findFirst({ where: { id: raffleId, organizationId: organizer.organizationId }, select: { name: true } });
    if (!raffle) return false;
    const column = await tx.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'DrawResult' AND column_name = 'winnerPublicationUrl'
      ) AS "exists"
    `;
    const publicationSupported = Boolean(column[0]?.exists);
    const consentAt = consent && winnerStoryNeedsConsent({ photoUrl, testimonial, publicationUrl: winnerPublicationUrl }) ? new Date() : null;
    const updatedCount = await tx.$executeRaw`
      UPDATE "DrawResult" SET
        "winnerPhotoUrl" = ${photoUrl},
        "winnerTestimonial" = ${testimonial || null},
        "winnerConsentAt" = ${consentAt}
      WHERE "organizationId" = ${organizer.organizationId}::uuid
        AND "ruleId" IN (SELECT "id" FROM "DrawRule" WHERE "organizationId" = ${organizer.organizationId}::uuid AND "raffleId" = ${raffleId}::uuid)
    `;
    if (updatedCount !== 1) return false;
    if (publicationSupported) await tx.$executeRaw`
      UPDATE "DrawResult" SET "winnerPublicationUrl" = ${winnerPublicationUrl}
      WHERE "organizationId" = ${organizer.organizationId}::uuid
        AND "ruleId" IN (SELECT "id" FROM "DrawRule" WHERE "organizationId" = ${organizer.organizationId}::uuid AND "raffleId" = ${raffleId}::uuid)
    `;
    await tx.raffle.updateMany({
      where: { id: raffleId, organizationId: organizer.organizationId, status: { not: "COMPLETED" } },
      data: { status: "COMPLETED" },
    });
    await tx.auditLog.create({
      data: {
        organizationId: organizer.organizationId, actor: organizer.userId, action: "winner.story.updated",
        resource: "raffle_winner_story", resourceId: raffleId, requestId: randomUUID(),
        next: { raffleName: raffle.name, hasPhoto: Boolean(photoUrl), hasTestimonial: Boolean(testimonial), hasPublication: publicationSupported && Boolean(winnerPublicationUrl), consentConfirmed: consent },
        reason: "organizer_updated_winner_story",
      },
    });
    return { publicationSupported };
  });
  if (!updated) redirect(returnTo + "?historia=invalida");
  revalidatePath("/organizador");
  revalidatePath("/organizador/ganadores");
  revalidatePath("/resultados");
  revalidatePath("/resultados/[slug]", "page");
  redirect(returnTo + "?historia=" + (updated.publicationSupported ? "guardada" : "guardada-sin-enlace"));
}

export async function withdrawOfficialWinner(formData: FormData) {
  const organizer = await requireOrganizer();
  if (organizer.role !== "OWNER" && organizer.role !== "ADMINISTRATOR") redirect("/organizador?acceso=sin-permiso");
  const raffleId = String(formData.get("raffleId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(raffleId)) redirect("/organizador/ganadores?resultado=invalido");

  const raffle = await db.$transaction(async (tx) => {
    const current = await tx.raffle.findFirst({
      where: { id: raffleId, organizationId: organizer.organizationId },
      select: { id: true, name: true, slug: true, rule: { select: { id: true, ruleHash: true, result: {
        select: { rawValue: true, winningNumber: true, winnerMask: true, observedAt: true, publishedAt: true, evidenceUrl: true },
      } } } },
    });
    const result = current?.rule?.result;
    if (!current || !current.rule || !result) return null;

    await tx.auditLog.create({ data: {
      organizationId: organizer.organizationId,
      actor: organizer.userId,
      action: "draw.result.withdrawn",
      resource: "raffle_result",
      resourceId: current.id,
      requestId: randomUUID(),
      previous: {
        raffleName: current.name,
        rawValue: result.rawValue,
        winningNumber: result.winningNumber,
        winnerMask: result.winnerMask,
        observedAt: result.observedAt.toISOString(),
        publishedAt: result.publishedAt.toISOString(),
        evidenceUrl: result.evidenceUrl,
        ruleHash: current.rule.ruleHash,
      },
      reason: "owner_withdrew_published_winner_to_reset_public_results",
    } });
    const removed = await tx.drawResult.deleteMany({ where: { organizationId: organizer.organizationId, ruleId: current.rule.id } });
    return removed.count === 1 ? { slug: current.slug } : null;
  });
  if (!raffle) redirect("/organizador/ganadores?resultado=no-encontrado");

  revalidatePath("/");
  revalidatePath("/resultados");
  revalidatePath("/resultados/" + raffle.slug);
  revalidatePath("/organizador");
  revalidatePath("/organizador/ganadores");
  redirect("/organizador/ganadores?resultado=retirado");
}

export async function saveOfficialEvidence(formData: FormData) {
  const organizer = await requireOrganizer();
  if (organizer.role !== "OWNER" && organizer.role !== "ADMINISTRATOR") redirect("/organizador?acceso=sin-permiso");
  const raffleId = String(formData.get("raffleId") ?? "");
  const rawUrl = String(formData.get("evidenceUrl") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(raffleId) || rawUrl.length > 1000) redirect("/organizador/ganadores?evidencia=invalida");
  let evidenceUrl: string | null = null;
  if (rawUrl) {
    const parsed = parseEvidenceUrl(rawUrl);
    if (!parsed) redirect("/organizador/ganadores?evidencia=invalida");
    evidenceUrl = parsed.toString();
  }

  const updated = await db.$transaction(async (tx) => {
    const raffle = await tx.raffle.findFirst({
      where: { id: raffleId, organizationId: organizer.organizationId },
      select: { id: true, name: true, slug: true, rule: { select: { id: true, result: { select: { evidenceUrl: true } } } } },
    });
    if (!raffle?.rule?.result) return null;
    const count = await tx.drawResult.updateMany({
      where: { organizationId: organizer.organizationId, ruleId: raffle.rule.id },
      data: { evidenceUrl },
    });
    if (count.count !== 1) return null;
    await tx.auditLog.create({ data: {
      organizationId: organizer.organizationId,
      actor: organizer.userId,
      action: "draw.evidence.updated",
      resource: "raffle_result",
      resourceId: raffle.id,
      requestId: randomUUID(),
      previous: { evidenceUrl: raffle.rule.result.evidenceUrl },
      next: { evidenceUrl },
      reason: "administrator_updated_result_evidence_link",
    } });
    return { slug: raffle.slug };
  });
  if (!updated) redirect("/organizador/ganadores?evidencia=sin-resultado");

  revalidatePath("/resultados");
  revalidatePath("/resultados/" + updated.slug);
  revalidatePath("/organizador/ganadores");
  redirect("/organizador/ganadores?evidencia=guardada");
}

export async function loginOrganizer(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  if (email.length > 254 || password.length > 1024) redirect("/organizador/login?error=credenciales");

  const userId = await authenticateOrganizer(email, password);
  if (!userId) redirect("/organizador/login?error=credenciales");

  const token = await createOrganizerSession(userId);
  (await cookies()).set(ORGANIZER_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/organizador",
    maxAge: ORGANIZER_SESSION_TTL_MS / 1000,
  });
  redirect("/organizador");
}

export async function logoutOrganizer() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ORGANIZER_SESSION_COOKIE)?.value;
  if (token) await deleteOrganizerSession(token);
  cookieStore.set(ORGANIZER_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/organizador",
    maxAge: 0,
  });
  redirect("/organizador/login");
}
