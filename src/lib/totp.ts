/**
 * Two-factor authentication helpers (RFC 6238 TOTP, the codes shown by Google
 * Authenticator, Microsoft Authenticator, Aegis, 1Password, …), built on
 * node:crypto only.
 *
 * - Secrets are stored AES-256-GCM encrypted with a key derived from AUTH_SECRET,
 *   so a database dump alone cannot generate codes.
 * - `verifyTotp` accepts the previous, current and next 30-second step (clock
 *   drift) and returns the matched step so the caller can refuse a replay.
 * - Backup codes are random, shown once, and stored as SHA-256 hashes.
 */
import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const STEP = 30;
const DIGITS = 6;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** New random secret (160 bits, the RFC 4226 recommendation), base32. */
export const generateTotpSecret = () => base32Encode(randomBytes(20));

function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** DIGITS).padStart(DIGITS, "0");
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP);

/** Returns the matched time step, or null. `afterStep` rejects codes at or before it (replay). */
export function verifyTotp(secretB32: string, code: string, afterStep?: number | null): number | null {
  const c = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(c)) return null;
  const key = base32Decode(secretB32);
  const now = currentStep();
  for (const step of [now - 1, now, now + 1]) {
    if (afterStep != null && step <= afterStep) continue;
    const expected = Buffer.from(hotp(key, step));
    if (timingSafeEqual(expected, Buffer.from(c))) return step;
  }
  return null;
}

/** otpauth:// URI that authenticator apps understand (tap on a phone, or scan as a QR code). */
export function otpauthUri(secretB32: string, account: string, issuer: string) {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP}`;
}

/* ---------------- secret encryption ---------------- */

function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET belum disetel");
  return createHash("sha256").update(`cms-totp:${secret}`).digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${enc.toString("base64url")}`;
}

/** Null when the value cannot be decrypted (e.g. AUTH_SECRET was changed). */
export function decryptSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const [v, iv, tag, data] = stored.split(".");
  if (v !== "v1" || !iv || !tag || !data) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/* ---------------- backup codes ---------------- */

const normalizeBackup = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");
export const hashBackupCode = (code: string) => createHash("sha256").update(`cms-backup:${normalizeBackup(code)}`).digest("hex");

/** Ten codes like "k7m2-9xqp"; returns the plain codes (show once) and their hashes (store). */
export function generateBackupCodes(n = 10) {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const plain = Array.from({ length: n }, () => {
    const b = randomBytes(8);
    const s = Array.from(b, (x) => alphabet[x % alphabet.length]).join("");
    return `${s.slice(0, 4)}-${s.slice(4)}`;
  });
  return { plain, hashes: plain.map(hashBackupCode) };
}

/** Index of the matching backup-code hash, or -1. */
export function matchBackupCode(hashes: string[], code: string) {
  if (normalizeBackup(code).length !== 8) return -1;
  const h = hashBackupCode(code);
  return hashes.findIndex((x) => x.length === h.length && timingSafeEqual(Buffer.from(x), Buffer.from(h)));
}
