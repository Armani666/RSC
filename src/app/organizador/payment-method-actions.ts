"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizer } from "@/lib/organizer";
import { db } from "@/lib/db";
import { serializePaymentDestination } from "@/lib/payment-destination";

function field(form: FormData, name: string, maxLength: number) {
  return String(form.get(name) ?? "").trim().slice(0, maxLength);
}

function returnTo(status: string): never {
  redirect("/organizador/metodos-de-pago?" + status);
}

export async function savePaymentMethod(form: FormData) {
  const organizer = await requireOrganizer();
  if (organizer.role !== "OWNER" && organizer.role !== "ADMINISTRATOR") {
    redirect("/organizador?acceso=sin-permiso");
  }

  const id = field(form, "id", 36);
  const label = field(form, "label", 80);
  const bank = field(form, "bank", 100);
  const holder = field(form, "holder", 120);
  const accountNumber = field(form, "accountNumber", 40);
  const clabe = field(form, "clabe", 40);
  const notes = field(form, "notes", 500);
  const instructions = serializePaymentDestination({ bank, holder, accountNumber, clabe, notes });
  const active = form.get("active") === "on";
  if ((id && !/^[0-9a-f-]{36}$/i.test(id)) || label.length < 2 || bank.length < 2 || holder.length < 2 || (!accountNumber && !clabe)) {
    returnTo("error=datos");
  }
  const paymentType = "TRANSFER" as const;

  const saved = await db.$transaction(async (tx) => {
    if (id) {
      const previous = await tx.paymentMethod.findFirst({
        where: { id, organizationId: organizer.organizationId, type: "TRANSFER" },
        select: { id: true, label: true, type: true, active: true },
      });
      if (!previous) return null;
      const updated = await tx.paymentMethod.update({
        where: { organizationId_id: { organizationId: organizer.organizationId, id } },
        data: { label, type: paymentType, instructions, active },
        select: { id: true },
      });
      await tx.auditLog.create({
        data: {
          organizationId: organizer.organizationId, actor: organizer.userId,
          action: "payment_method.updated", resource: "payment_method", resourceId: updated.id,
          requestId: randomUUID(), previous, next: { label, type: paymentType, active },
          reason: "organizer_updated_manual_deposit_method",
        },
      });
      return { id: updated.id, created: false };
    }

    const created = await tx.paymentMethod.create({
      data: { organizationId: organizer.organizationId, label, type: paymentType, instructions, active },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        organizationId: organizer.organizationId, actor: organizer.userId,
        action: "payment_method.created", resource: "payment_method", resourceId: created.id,
        requestId: randomUUID(), next: { label, type: paymentType, active },
        reason: "organizer_created_manual_deposit_method",
      },
    });
    return { id: created.id, created: true };
  });

  if (!saved) returnTo("error=metodo");
  revalidatePath("/organizador/metodos-de-pago");
  revalidatePath("/");
  revalidatePath("/rifas");
  returnTo(saved.created ? "guardado=creado" : "guardado=actualizado");
}
