"use server";
/** Starts a broken-link scan in the background (seo.manage). */
import { after } from "next/server";
import { assertPermission, PermissionError } from "@/lib/rbac";
import type { ActionResult } from "@/lib/utils";
import { claimScan, scanLinks } from "./service";

export async function scanLinksAction(): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("seo.manage");
    const siteId = ctx.site.id;
    if (!(await claimScan(siteId))) return { ok: false, error: "Pemeriksaan masih berjalan." };
    after(() => scanLinks(siteId).catch((e) => console.error("[links] pemeriksaan gagal", e)));
    return { ok: true, message: "Pemeriksaan dimulai" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal memulai pemeriksaan" };
  }
}
