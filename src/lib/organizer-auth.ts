import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "@/lib/db";
import { hash } from "@/lib/crypto";

const scrypt = promisify(scryptCallback);
export const ORGANIZER_SESSION_COOKIE = "suerte_organizer_session";
export const ORGANIZER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const HASH_BYTES = 64;
const ORGANIZER_ROLES = new Set(["OWNER", "ADMINISTRATOR", "OPERATOR"]);

export type OrganizerContext = {
  userId: string;
  organizationId: string;
  organizationName: string;
  role: "OWNER" | "ADMINISTRATOR" | "OPERATOR";
};

function isOrganizerRole(role: string): role is OrganizerContext["role"] {
  return ORGANIZER_ROLES.has(role);
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, HASH_BYTES) as Buffer;
  return `scrypt$${salt}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, salt, expectedHex] = encoded.split("$");
  if (algorithm !== "scrypt" || !/^[a-f0-9]{32}$/.test(salt ?? "") || !/^[a-f0-9]{128}$/.test(expectedHex ?? "")) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = await scrypt(password, salt, HASH_BYTES) as Buffer;
  return timingSafeEqual(actual, expected);
}

export async function authenticateOrganizer(email: string, password: string) {
  const user = await db.user.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: {
      id: true, passwordHash: true,
      memberships: {
        where: { status: "ACTIVE", organization: { suspendedAt: null } },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { role: true },
      },
    },
  });
  if (!user || !user.memberships.length || !isOrganizerRole(user.memberships[0].role) || !await verifyPassword(password, user.passwordHash)) return null;
  return user.id;
}

export async function createOrganizerSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: { userId, tokenHash: hash(token), expiresAt: new Date(Date.now() + ORGANIZER_SESSION_TTL_MS) },
  });
  return token;
}

export async function deleteOrganizerSession(token: string) {
  await db.session.deleteMany({ where: { tokenHash: hash(token) } });
}

export async function resolveOrganizerSession(token: string | undefined): Promise<OrganizerContext | null> {
  if (!token || token.length > 100) return null;
  const session = await db.session.findFirst({
    where: { tokenHash: hash(token), expiresAt: { gt: new Date() } },
    select: {
      userId: true,
      user: {
        select: {
          memberships: {
            where: { status: "ACTIVE", organization: { suspendedAt: null } },
            orderBy: { createdAt: "asc" },
            take: 1,
            select: { role: true, organization: { select: { id: true, name: true } } },
          },
        },
      },
    },
  });
  const membership = session?.user.memberships[0];
  if (!session || !membership || !isOrganizerRole(membership.role)) return null;
  return {
    userId: session.userId,
    organizationId: membership.organization.id,
    organizationName: membership.organization.name,
    role: membership.role,
  };
}
