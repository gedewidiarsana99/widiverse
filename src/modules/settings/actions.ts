"use server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sites } from "@/db/schema";
import { assertPermission, PermissionError } from "@/lib/rbac";
import { saveSettingsGroup } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { settingsSchemas, type SettingsGroup } from "@/lib/settings-schema";
import type { ActionResult } from "@/lib/utils";
import { revalidate } from "@/lib/public-cache";

export async function saveSettingsAction(group: SettingsGroup, values: unknown): Promise<ActionResult> {
  try {
    const ctx = await assertPermission(group === "code" ? "code.inject" : group === "seo" ? "seo.manage" : group === "api" ? "api.manage" : group === "newsletter" ? "newsletter.manage" : "settings.manage");
    // Backups hold the whole site and can be emailed out: same rule as the backup page.
    if (group === "backup" && !(ctx.user.isSuperAdmin || ctx.role.level >= 80)) return { ok: false, error: "Tidak diizinkan." };
    const schema = settingsSchemas[group];
    if (!schema) return { ok: false, error: "Grup pengaturan tidak dikenal" };
    let input = values as Record<string, unknown>;
    if (group === "smtp" && input?.password === "__unchanged__") {
      const { getSettings } = await import("@/lib/settings");
      input = { ...input, password: (await getSettings(ctx.site.id)).smtp.password };
    }
    if (group === "antispam" && input?.turnstileSecretKey === "__unchanged__") {
      const { getSettings } = await import("@/lib/settings");
      input = { ...input, turnstileSecretKey: (await getSettings(ctx.site.id)).antispam.turnstileSecretKey };
    }
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Periksa kembali isian", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), [i.message]])) };
    await saveSettingsGroup(ctx.site.id, group, parsed.data as never);
    if (group === "general") await db.update(sites).set({ name: (parsed.data as { siteName: string }).siteName }).where(eq(sites.id, ctx.site.id));
    await logActivity({ siteId: ctx.site.id, userId: ctx.user.id, action: "settings.updated", summary: `Memperbarui pengaturan ${group}` });
    revalidate("/", "layout");
    return { ok: true, message: "Pengaturan disimpan" };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal menyimpan" };
  }
}

/** Sends a test email to the signed-in admin with the saved SMTP settings. */
export async function sendTestEmailAction(): Promise<ActionResult> {
  try {
    const ctx = await assertPermission("settings.manage");
    const { sendMail, emailTemplate } = await import("@/lib/mail");
    const { getSettings } = await import("@/lib/settings");
    const s = await getSettings(ctx.site.id);
    const { html, text } = emailTemplate({
      siteName: s.general.siteName,
      heading: "Email uji berhasil",
      paragraphs: [`Halo ${ctx.user.name},`, "Pengaturan email website Anda sudah berfungsi. Email reset kata sandi dan notifikasi komentar akan dikirim lewat pengaturan ini."],
    });
    const r = await sendMail(ctx.site.id, { to: ctx.user.email, subject: `Email uji dari ${s.general.siteName}`, text, html });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, message: r.logged ? "SMTP belum disetel: email hanya ditampilkan di log server (mode pengembangan)." : `Email uji dikirim ke ${ctx.user.email}` };
  } catch (e) {
    return { ok: false, error: e instanceof PermissionError ? e.message : "Gagal mengirim email uji" };
  }
}
