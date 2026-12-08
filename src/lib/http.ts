import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { privateHash } from "./crypto";
import { db } from "./db";
import { DomainError } from "./errors";

export function requestMeta(headers: Pick<Headers, "get">) {
  const headerName = process.env.TRUSTED_CLIENT_IP_HEADER;
  const address = headerName ? headers.get(headerName)?.trim() : undefined;
  return {
    requestId: randomUUID(),
    ipHash: address && isIP(address) ? privateHash("ip:" + address) : null,
    userAgent: headers.get("user-agent")?.slice(0, 255) ?? null,
  };
}

export async function rateLimit(scope: string, identity: string | null, limit: number, minutes = 1) {
  const key = privateHash(scope + ":" + (identity ?? "shared"));
  const windowMs = minutes * 60_000;
  const window = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  const expiresAt = new Date(window.getTime() + windowMs);
  const rows = await db.$queryRaw<{ count: number }[]>(Prisma.sql`
    INSERT INTO "RateLimitBucket" ("key", "window", "count", "expiresAt")
    VALUES (${key}, ${window}, 1, ${expiresAt})
    ON CONFLICT ("key", "window") DO UPDATE
    SET "count" = "RateLimitBucket"."count" + 1
    WHERE "RateLimitBucket"."count" < ${limit}::int
    RETURNING "count"
  `);
  if (!rows.length) throw new DomainError(429, "RATE_LIMIT", "Demasiadas solicitudes. Intenta de nuevo en un momento.");
}

export async function readJson(request: Request, maxBytes = 8192): Promise<unknown> {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new DomainError(403, "ORIGIN", "Solicitud no permitida.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    throw new DomainError(415, "CONTENT_TYPE", "El contenido debe enviarse en JSON.");
  }
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw new DomainError(413, "BODY_TOO_LARGE", "La solicitud es demasiado grande.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new DomainError(400, "INVALID_INPUT", "Faltan los datos de la solicitud.");
  const decoder = new TextDecoder();
  let size = 0;
  let body = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new DomainError(413, "BODY_TOO_LARGE", "La solicitud es demasiado grande.");
    }
    body += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(body + decoder.decode());
  } catch {
    throw new DomainError(400, "INVALID_INPUT", "Los datos enviados no son válidos.");
  }
}

export const noStore = { "Cache-Control": "private, no-store" };

export async function handle(requestId: string, operation: () => Promise<unknown>, status = 200) {
  const headers = { ...noStore, "X-Request-Id": requestId };
  try {
    return Response.json(await operation(), { status, headers });
  } catch (error) {
    if (error instanceof DomainError) {
      return Response.json({ code: error.code, message: error.message, requestId }, { status: error.status, headers });
    }
    if (error instanceof z.ZodError) {
      return Response.json(
        { code: "INVALID_INPUT", message: "Revisa los datos de la solicitud.", requestId },
        { status: 400, headers },
      );
    }
    console.error({ requestId, error: error instanceof Error ? error.name : "UnknownError" });
    return Response.json(
      { code: "INTERNAL", message: "No pudimos completar la solicitud. Intenta de nuevo.", requestId },
      { status: 500, headers },
    );
  }
}
