import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const runtime = globalThis as typeof globalThis & { prisma?: PrismaClient };

export const db = runtime.prisma ?? new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 8 }),
});

if (process.env.NODE_ENV !== "production") {
  runtime.prisma = db;
}
