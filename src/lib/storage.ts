/**
 * Storage abstraction: local filesystem (default) or any S3-compatible object
 * store (AWS S3, MinIO, Cloudflare R2, Wasabi…). Selected via STORAGE_DRIVER.
 */
import "server-only";
import path from "node:path";
import { mkdir, writeFile, unlink, readFile, stat } from "node:fs/promises";

export interface StorageDriver {
  put(key: string, body: Buffer, contentType: string): Promise<string>; // returns public URL
  delete(key: string): Promise<void>;
  /** File contents, or null when it does not exist. */
  get(key: string): Promise<Buffer | null>;
}

const uploadRoot = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.UPLOAD_DIR ?? "./storage/uploads");

function safeKey(key: string) {
  const normalized = path.posix.normalize(key).replace(/^(\.\.(\/|$))+/, "");
  if (normalized.startsWith("/") || normalized.includes("..")) throw new Error("Invalid storage key");
  return normalized;
}

class LocalStorage implements StorageDriver {
  async put(key: string, body: Buffer) {
    const k = safeKey(key);
    const file = path.join(/* turbopackIgnore: true */ uploadRoot(), k);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
    return `/uploads/${k}`;
  }
  async delete(key: string) {
    await unlink(path.join(/* turbopackIgnore: true */ uploadRoot(), safeKey(key))).catch(() => undefined);
  }
  async get(key: string) {
    return (await readLocalFile(key))?.body ?? null;
  }
}

class S3Storage implements StorageDriver {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private client: any;
  private bucket = process.env.S3_BUCKET!;
  private async s3() {
    if (!this.client) {
      const { S3Client } = await import("@aws-sdk/client-s3");
      this.client = new S3Client({
        region: process.env.S3_REGION ?? "auto",
        endpoint: process.env.S3_ENDPOINT,
        forcePathStyle: true,
        credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
      });
    }
    return this.client;
  }
  async put(key: string, body: Buffer, contentType: string) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const k = safeKey(key);
    await (await this.s3()).send(new PutObjectCommand({ Bucket: this.bucket, Key: k, Body: body, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }));
    const base = process.env.S3_PUBLIC_URL ?? `${process.env.S3_ENDPOINT}/${this.bucket}`;
    return `${base.replace(/\/$/, "")}/${k}`;
  }
  async delete(key: string) {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.s3()).send(new DeleteObjectCommand({ Bucket: this.bucket, Key: safeKey(key) }));
  }
  async get(key: string) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    try {
      const out = await (await this.s3()).send(new GetObjectCommand({ Bucket: this.bucket, Key: safeKey(key) }));
      return Buffer.from(await out.Body.transformToByteArray());
    } catch {
      return null;
    }
  }
}

let driver: StorageDriver | undefined;
export function storage(): StorageDriver {
  return (driver ??= process.env.STORAGE_DRIVER === "s3" ? new S3Storage() : new LocalStorage());
}

/** Reads a locally stored file (used by the /uploads route). */
export async function readLocalFile(key: string): Promise<{ body: Buffer; size: number } | null> {
  try {
    const file = path.join(/* turbopackIgnore: true */ uploadRoot(), safeKey(key));
    const st = await stat(file);
    if (!st.isFile()) return null;
    return { body: await readFile(file), size: st.size };
  } catch {
    return null;
  }
}

/** Public URL prefixes that point into this storage (local `/uploads/` and the S3 base). */
export function storageUrlPrefixes(): string[] {
  const out = ["/uploads/"];
  const base = process.env.S3_PUBLIC_URL ?? (process.env.S3_ENDPOINT && process.env.S3_BUCKET ? `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}` : "");
  if (base) out.push(base.replace(/\/$/, "") + "/");
  return out;
}

/** Storage key for a URL produced by `put`, or null for external URLs. */
export function storageKeyFromUrl(url: string): string | null {
  const clean = url.split(/[?#]/)[0];
  for (const prefix of storageUrlPrefixes()) {
    if (clean.startsWith(prefix)) {
      try {
        return safeKey(decodeURIComponent(clean.slice(prefix.length)));
      } catch {
        return null;
      }
    }
  }
  return null;
}
