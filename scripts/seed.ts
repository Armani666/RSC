import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Prisma, RaffleStatus } from "@prisma/client";
import { activeKey, hash, publicFolio, reservationToken, signTicket, ticketQrToken } from "../src/lib/crypto";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/organizer-auth";

const day = 86_400_000;
const now = Date.now();
const relative = (days: number) => new Date(now + days * day);

const fixtures = [
  {
    slug: "ford-bronco-badlands", name: "Ford Bronco Badlands", prize: "Ford Bronco Badlands",
    description: "Un 4×4 para ir más lejos. Participa por una Ford Bronco Badlands con tracción integral y equipamiento todoterreno.",
    image: "/imagenes/bronco.webp", category: "Vehículos", total: 10_000, paid: 4_280, cents: 14900, days: 18, featured: true,
  },
  {
    slug: "iphone-17-pro", name: "iPhone 17 Pro", prize: "iPhone 17 Pro",
    description: "Participa por un iPhone 17 Pro de 256 GB. Elige tus números disponibles o deja que la suerte elija por ti.",
    image: "/imagenes/telefono.webp", category: "Tecnología", total: 1000, paid: 318, cents: 3900, days: 12,
  },
  {
    slug: "playstation-5-pro", name: "PlayStation 5 Pro", prize: "PlayStation 5 Pro",
    description: "Una consola PlayStation 5 Pro con mando inalámbrico para estrenar tu próximo juego.",
    image: "/imagenes/consola.webp", category: "Gaming", total: 1000, paid: 145, cents: 4900, days: 24,
  },
  {
    slug: "rzr-trail-ultimate", name: "RZR Trail Ultimate", prize: "RZR Trail Ultimate",
    description: "Un vehículo recreativo para terracería y caminos de aventura. Encuentra tu número en el buscador o elige al azar.",
    image: "/imagenes/atv.webp", category: "Aventura", total: 1_000_000_000, paid: 36, cents: 9900, days: 39,
  },
  {
    slug: "iphone-17-pro-duo", name: "Dúo iPhone 17 Pro", prize: "Dos iPhone 17 Pro",
    description: "Dos teléfonos nuevos para compartir. Los apartados comenzarán en la fecha anunciada.",
    image: "/imagenes/telefono.webp", category: "Tecnología", total: 1000, paid: 0, cents: 5900, days: 55,
    status: RaffleStatus.SCHEDULED,
  },
  {
    slug: "edicion-gaming", name: "Edición Gaming", prize: "Consola y control inalámbrico",
    description: "Consulta el resultado y la regla registrada de la rifa finalizada.",
    image: "/imagenes/consola.webp", category: "Gaming", total: 100, paid: 65, cents: 5900, days: -6,
    status: RaffleStatus.COMPLETED,
  },
];

async function seed() {
  const previousDemo = await db.organization.findUnique({ where: { slug: "club-sierra" }, select: { id: true } });
  if (previousDemo) {
    await db.organization.update({ where: { id: previousDemo.id }, data: { slug: "club-bajio", name: "Club Bajío" } });
  }
  const previousOrganizer = await db.user.findUnique({ where: { email: "organizador@club-sierra.demo" }, select: { id: true } });
  const renamedOrganizer = await db.user.findUnique({ where: { email: "organizador@club-bajio.demo" }, select: { id: true } });
  if (previousOrganizer && !renamedOrganizer) {
    await db.user.update({ where: { id: previousOrganizer.id }, data: { email: "organizador@club-bajio.demo" } });
  }
  const demo = await db.organization.upsert({
    where: { slug: "club-bajio" },
    create: {
      slug: "club-bajio", name: "Club Bajío", demo: true, createdAt: relative(-110),
      identityVerifiedAt: relative(-100),
    },
    update: { name: "Club Bajío" },
  });
  if (!demo.demo) throw new Error("El slug de demostración ya está en uso");
  const organizerEmail = (process.env.DEMO_ORGANIZER_EMAIL ?? "organizador@club-bajio.demo").trim().toLowerCase();
  const organizerPassword = process.env.DEMO_ORGANIZER_PASSWORD ?? "SuerteClaraDemo2026!";
  const user = await db.user.upsert({
    where: { email: organizerEmail },
    create: { email: organizerEmail, passwordHash: await hashPassword(organizerPassword) },
    update: {},
  });
  await db.organizationMember.upsert({
    where: { organizationId_userId: { organizationId: demo.id, userId: user.id } },
    create: { organizationId: demo.id, userId: user.id, role: "OWNER", status: "ACTIVE" },
    update: { role: "OWNER", status: "ACTIVE" },
  });
  const methodId = "32822e44-8806-4acd-9f67-dadd047aef38";
  const method = await db.paymentMethod.upsert({
    where: { id: methodId },
    create: {
      id: methodId, organizationId: demo.id, type: "TRANSFER", label: "Transferencia bancaria",
      instructions: "Este apartado pertenece a una demostración. Puedes guardar tu folio y revisar su estado en Verificar boleto.",
    },
    update: {},
  });
  if (method.organizationId !== demo.id) throw new Error("El medio de demostración ya está en uso");
  const additionalMethods = [
    {
      id: "64217177-30a1-4a61-909a-d33b2f565014",
      type: "DEPOSIT" as const,
      label: "Depósito en efectivo",
      instructions: "MODO DEMOSTRACIÓN: no hagas depósitos reales. En una operación real, aquí aparecerían el banco y los datos autorizados por la organización.",
    },
    {
      id: "70a0d6a0-bd82-4c16-b02d-c31777fdc51f",
      type: "OXXO" as const,
      label: "Pago en OXXO",
      instructions: "MODO DEMOSTRACIÓN: no hay una referencia de pago activa y no debes entregar dinero. En producción se necesitaría una referencia vigente del proveedor de pagos.",
    },
    {
      id: "8079165c-63b7-4900-a3d2-5c3c46b51d70",
      type: "INTERNATIONAL" as const,
      label: "Transferencia internacional",
      instructions: "MODO DEMOSTRACIÓN: no envíes dinero. En una operación real, aquí se indicarían los datos internacionales verificados por la organización.",
    },
  ];
  for (const option of additionalMethods) {
    const seededMethod = await db.paymentMethod.upsert({
      where: { id: option.id },
      create: { ...option, organizationId: demo.id },
      update: { type: option.type, label: option.label, instructions: option.instructions, active: true },
    });
    if (seededMethod.organizationId !== demo.id) throw new Error("El medio de demostración ya está en uso");
  }
  const customer = await db.customer.upsert({
    where: { organizationId_phone: { organizationId: demo.id, phone: "+525500000001" } },
    create: { organizationId: demo.id, phone: "+525500000001", name: "Mariana Demo" },
    update: {},
  });

  for (const fixture of fixtures) {
    if (await db.raffle.findUnique({ where: { slug: fixture.slug }, select: { id: true } })) continue;
    await db.$transaction(async (tx) => {
      const issuedAt = relative(-12);
      const raffle = await tx.raffle.create({
        data: {
          organizationId: demo.id, slug: fixture.slug, name: fixture.name, prize: fixture.prize,
          description: fixture.description, image: fixture.image, category: fixture.category,
          status: fixture.status ?? "ACTIVE", featured: fixture.featured ?? false,
          startNumber: 0, endNumber: fixture.total - 1, totalNumbers: fixture.total,
          numberWidth: Math.max(2, String(fixture.total - 1).length),
          priceCents: fixture.cents, maxPerBuyer: fixture.total === 1_000_000_000 ? 100 : 10, reserveMinutes: 25,
          salesStartAt: relative(fixture.status === "SCHEDULED" ? 27 : -32),
          salesEndAt: relative(fixture.days - 1), drawAt: relative(fixture.days),
          createdAt: relative(-36),
        },
      });
      const digits = raffle.numberWidth;
      const rule = {
        organizationId: demo.id, raffleId: raffle.id, sourceLabel: "Registro de sorteo de demostración",
        method: "Últimos " + digits + " dígitos del resultado registrado",
        digits, fallback: "Si el número queda fuera del rango o libre, se espera el siguiente resultado registrado.",
        lockedAt: relative(-33),
      };
      await tx.drawRule.create({
        data: {
          ...rule, ruleHash: hash(JSON.stringify(rule)),
          result: fixture.status === "COMPLETED" ? {
            create: {
              rawValue: "90271827", winningNumber: 27, winnerMask: "Mariana D.", observedAt: relative(-6),
              checkedAt: relative(-5.9), publishedAt: relative(-5.8), deliveryStatus: "Entregado en la demostración",
              deliveredAt: relative(-2),
            },
          } : undefined,
        },
      });

      if (!fixture.paid) return;
      // Keep first pages interactive by spreading demo sales across the number space.
      const numbers = new Set<number>(fixture.status === "COMPLETED" ? [27, 36] : [3, 9, 11, 15, 21, 29, 32, 45, 51]);
      for (let i = 0; numbers.size < fixture.paid; i++) {
        numbers.add(Math.floor(i * fixture.total / fixture.paid));
      }
      const ordered = [...numbers].sort((a, b) => a - b);
      const accessKeyId = activeKey("ACCESS");
      const keyId = activeKey("TICKET");
      const reservations: Prisma.ReservationCreateManyInput[] = [];
      const allocations: Prisma.ReservedNumberCreateManyInput[] = [];
      const payments: Prisma.PaymentCreateManyInput[] = [];
      const tickets: Prisma.DigitalTicketCreateManyInput[] = [];
      const tokens: Prisma.VerificationTokenCreateManyInput[] = [];
      for (let i = 0; i < ordered.length; i += 10) {
        const id = randomUUID();
        const paymentId = randomUUID();
        const batch = ordered.slice(i, i + 10);
        const amount = BigInt(fixture.cents) * BigInt(batch.length);
        reservations.push({
          id, organizationId: demo.id, raffleId: raffle.id, customerId: customer.id, paymentMethodId: method.id,
          paymentLabel: method.label, paymentInstructions: method.instructions, status: "PAID",
          folio: publicFolio("RF"), idempotencyKey: randomUUID(), requestHash: hash("demo:" + id),
          accessHash: hash(reservationToken(id, accessKeyId)), accessKeyId, quantity: batch.length,
          unitPriceCents: fixture.cents, totalCents: amount, createdAt: relative(-13), expiresAt: relative(-11),
        });
        payments.push({
          id: paymentId, organizationId: demo.id, reservationId: id, status: "CONFIRMED",
          amountCents: amount, confirmedAt: issuedAt,
        });
        for (const number of batch) {
          const allocationId = randomUUID();
          allocations.push({
            id: allocationId, organizationId: demo.id, raffleId: raffle.id,
            reservationId: id, number, status: "PAID",
          });
          const fields = { id: randomUUID(), raffleId: raffle.id, number, paymentId, issuedAt, version: 1 };
          const sample = fixture.status === "COMPLETED" && number === 27;
          const revoked = fixture.status === "COMPLETED" && number === 36;
          tickets.push({
            ...fields, organizationId: demo.id, allocationId, keyId, signature: signTicket(fields, keyId),
            folio: sample ? "SC-5C10A047E0B0139A0027" : revoked ? "SC-5C10A047E0B0139A0036" : publicFolio("SC"),
            status: revoked ? "REVOKED" : "VALID",
          });
          if (sample || revoked) {
            tokens.push({
              organizationId: demo.id, ticketId: fields.id, tokenHash: hash(ticketQrToken(fields.id, keyId)),
            });
          }
        }
      }
      await tx.reservation.createMany({ data: reservations });
      await tx.reservedNumber.createMany({ data: allocations });
      await tx.payment.createMany({ data: payments });
      await tx.digitalTicket.createMany({ data: tickets });
      await tx.verificationToken.createMany({ data: tokens });
    }, { timeout: 30_000 });
  }
  console.log("Catálogo de demostración listo");
  console.log(`Acceso local del organizador: ${organizerEmail} / ${organizerPassword}`);
}

seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
