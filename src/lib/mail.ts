/**
 * Outgoing email. Uses the site's SMTP settings (Settings → SMTP); when those
 * are empty it falls back to the SMTP_URL environment variable
 * (e.g. smtps://user:pass@mail.example.com:465). Without either, emails are
 * printed to the server log in development and reported as "not configured"
 * in production.
 */
import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { getSettings } from "@/lib/settings";

export type MailInput = { to: string; subject: string; text: string; html: string; replyTo?: string; headers?: Record<string, string>; attachments?: { filename: string; content: Buffer; contentType?: string }[] };
export type MailResult = { ok: true; logged?: boolean } | { ok: false; error: string };

type Smtp = { host: string; port: number; secure: boolean; user: string; password: string; fromEmail: string; fromName: string };

function transportFor(smtp: Smtp): { transport: Transporter; from: string } | null {
  const fromName = smtp.fromName.replace(/["\r\n]/g, "").trim();
  if (smtp.host) {
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port || (smtp.secure ? 465 : 587),
      secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.password } : undefined,
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
    const email = smtp.fromEmail || smtp.user;
    return { transport, from: fromName ? `"${fromName}" <${email}>` : email };
  }
  const url = process.env.SMTP_URL?.trim();
  if (url) {
    const transport = nodemailer.createTransport(url);
    const email = smtp.fromEmail || process.env.MAIL_FROM?.trim() || "";
    return { transport, from: fromName && email ? `"${fromName}" <${email}>` : email };
  }
  return null;
}

/** True when this site can send email (site SMTP or SMTP_URL). */
export async function mailConfigured(siteId: string) {
  const s = await getSettings(siteId);
  return !!(s.smtp.host || process.env.SMTP_URL?.trim());
}

export async function sendMail(siteId: string, mail: MailInput): Promise<MailResult> {
  const settings = await getSettings(siteId);
  const t = transportFor({ ...settings.smtp, fromName: settings.smtp.fromName || settings.general.siteName });
  if (!t) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[mail] (SMTP belum disetel, email hanya ditampilkan di log)\nKepada: ${mail.to}\nSubjek: ${mail.subject}\n\n${mail.text}\n${mail.attachments?.map((a) => `[lampiran] ${a.filename} (${a.content.length} byte)\n`).join("") ?? ""}`);
      return { ok: true, logged: true };
    }
    return { ok: false, error: "SMTP belum disetel. Isi di Pengaturan → SMTP." };
  }
  if (!t.from) return { ok: false, error: "Email pengirim belum diisi di Pengaturan → SMTP." };
  try {
    await t.transport.sendMail({ from: t.from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html, replyTo: mail.replyTo, headers: mail.headers, attachments: mail.attachments });
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[mail] gagal mengirim:", msg);
    return { ok: false, error: `Gagal mengirim email: ${msg.slice(0, 200)}` };
  } finally {
    t.transport.close();
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Simple, email-client-safe layout. `paragraphs` are plain text (escaped here);
 * the optional button links to `button.url`.
 */
export function emailTemplate(opts: { siteName: string; heading: string; paragraphs: string[]; button?: { label: string; url: string }; quote?: string; footer?: string }) {
  const p = (t: string) => `<p style="margin:0 0 14px;line-height:1.6">${esc(t).replace(/\n/g, "<br>")}</p>`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:28px">
<tr><td>
<div style="font-size:13px;color:#71717a;margin-bottom:18px">${esc(opts.siteName)}</div>
<h1 style="font-size:20px;margin:0 0 16px">${esc(opts.heading)}</h1>
${opts.paragraphs.map(p).join("")}
${opts.quote ? `<blockquote style="margin:0 0 16px;padding:10px 14px;border-left:3px solid #d4d4d8;background:#fafafa;color:#3f3f46;line-height:1.6">${esc(opts.quote).replace(/\n/g, "<br>")}</blockquote>` : ""}
${opts.button ? `<p style="margin:22px 0"><a href="${esc(opts.button.url)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:600">${esc(opts.button.label)}</a></p><p style="margin:0 0 14px;font-size:12px;color:#71717a;word-break:break-all">Jika tombol tidak berfungsi, salin alamat ini ke browser:<br>${esc(opts.button.url)}</p>` : ""}
${opts.footer ? `<p style="margin:18px 0 0;font-size:12px;color:#a1a1aa;line-height:1.5">${esc(opts.footer)}</p>` : ""}
</td></tr></table></td></tr></table></body></html>`;
  const text = [opts.heading, "", ...opts.paragraphs, ...(opts.quote ? ["", opts.quote] : []), ...(opts.button ? ["", `${opts.button.label}: ${opts.button.url}`] : []), ...(opts.footer ? ["", opts.footer] : [])].join("\n");
  return { html, text };
}
