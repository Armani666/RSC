import "dotenv/config";
import { setTimeout } from "node:timers/promises";
import { db } from "../src/lib/db";
import { expireBatch } from "../src/lib/reservations";

const controller = new AbortController();
process.once("SIGTERM", () => controller.abort());
process.once("SIGINT", () => controller.abort());

async function run() {
  console.log("Worker de expiración activo");
  while (!controller.signal.aborted) {
    try {
      const expired = await expireBatch();
      await db.rateLimitBucket.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 60_000) } } });
      if (expired) console.log({ expired });
    } catch (error) {
      console.error("No se completó el lote", error instanceof Error ? error.name : "UnknownError");
    }
    await setTimeout(15_000, undefined, { signal: controller.signal }).catch(() => undefined);
  }
}

run().catch(() => { process.exitCode = 1; }).finally(() => db.$disconnect());
