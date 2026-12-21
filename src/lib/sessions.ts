/**
 * Server-side records of JWT sessions (table user_sessions), so a session can be
 * listed, revoked ("log out this device / all other devices") and ended when the
 * password changes. The JWT carries `sid`; `checkSession` runs on every auth()
 * call and caches its answer for 30 s per process to spare the database.
 */
import "server-only";
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { userSessions } from "@/db/schema";

export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // seconds, matches src/auth.ts
const CACHE_MS = 30_000;
const TOUCH_MS = 5 * 60_000;

type Cached = { ok: boolean; at: number; touched: number };
const g = globalThis as unknown as { __cmsSess?: Map<string, Cached> };
const cache = (g.__cmsSess ??= new Map());

export async function createSession(userId: string, ip: string | null, userAgent: string | null) {
  const [row] = await db
    .insert(userSessions)
    .values({ userId, ip, userAgent: userAgent?.slice(0, 300) ?? null, expiresAt: new Date(Date.now() + SESSION_MAX_AGE * 1000) })
    .returning({ id: userSessions.id });
  return row.id;
}

/** True while the session row exists, is not revoked and not expired. */
export async function checkSession(sid: string, userId: string): Promise<boolean> {
  const now = Date.now();
  const hit = cache.get(sid);
  if (hit && now - hit.at < CACHE_MS) return hit.ok;
  const [row] = await db
    .select({ id: userSessions.id, lastSeenAt: userSessions.lastSeenAt })
    .from(userSessions)
    .where(and(eq(userSessions.id, sid), eq(userSessions.userId, userId), isNull(userSessions.revokedAt), gt(userSessions.expiresAt, new Date())))
    .limit(1);
  const ok = !!row;
  let touched = hit?.touched ?? row?.lastSeenAt.getTime() ?? 0;
  if (ok && now - touched > TOUCH_MS) {
    touched = now;
    await db.update(userSessions).set({ lastSeenAt: new Date() }).where(eq(userSessions.id, sid)).catch(() => undefined);
  }
  cache.set(sid, { ok, at: now, touched });
  if (cache.size > 5000) for (const [k, v] of cache) if (now - v.at > CACHE_MS) cache.delete(k);
  return ok;
}

const forget = (ids: string[]) => ids.forEach((id) => cache.delete(id));

export async function revokeSession(userId: string, sid: string) {
  const rows = await db.update(userSessions).set({ revokedAt: new Date() }).where(and(eq(userSessions.id, sid), eq(userSessions.userId, userId), isNull(userSessions.revokedAt))).returning({ id: userSessions.id });
  forget(rows.map((r) => r.id));
  return rows.length;
}

/** Revokes every session of the user, except `keep` when given. Returns how many. */
export async function revokeAllSessions(userId: string, keep?: string | null) {
  const rows = await db
    .update(userSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt), keep ? ne(userSessions.id, keep) : undefined))
    .returning({ id: userSessions.id });
  forget(rows.map((r) => r.id));
  return rows.length;
}

export async function activeSessions(userId: string) {
  return db
    .select()
    .from(userSessions)
    .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt), gt(userSessions.expiresAt, new Date())))
    .orderBy(desc(userSessions.lastSeenAt))
    .limit(50);
}

/** Whether this user agent has signed in before (for "new device" notices). */
export async function knownDevice(userId: string, userAgent: string | null) {
  if (!userAgent) return true;
  const rows = await db.select({ ua: userSessions.userAgent }).from(userSessions).where(eq(userSessions.userId, userId)).orderBy(desc(userSessions.createdAt)).limit(30);
  if (!rows.length) return true; // first sign-in ever: nothing to compare with
  return rows.some((r) => r.ua === userAgent.slice(0, 300));
}

/** Short "Chrome · Windows" style label from a user agent. */
export function deviceLabel(ua: string | null | undefined) {
  if (!ua) return "Perangkat tidak dikenal";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} · ${os}` : browser;
}
