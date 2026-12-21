"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, KeyRound, Loader2, Plus, RefreshCw, Send, Trash2, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Field, Input, Switch, Textarea } from "@/components/ui/input";
import { saveSettingsAction } from "@/modules/settings/actions";
import { createApiKeyAction, deleteWebhookAction, revokeApiKeyAction, rotateWebhookSecretAction, saveWebhookAction, testWebhookAction } from "@/modules/api/actions";

type Key = { id: string; name: string; prefix: string; lastUsed: string | null; created: string };
type Hook = { id: string; name: string; url: string; events: string[]; active: boolean; lastStatus: string | null; last: string | null; failures: number };
type ApiSettings = { enabled: boolean; allowAnonymous: boolean; corsOrigins: string };

function Secret({ label, value, onClose }: { label: string; value: string; onClose: () => void }) {
  return (
    <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm dark:border-emerald-800 dark:bg-emerald-950">
      <p className="font-medium text-emerald-900 dark:text-emerald-100">{label} — salin sekarang, tidak akan ditampilkan lagi.</p>
      <div className="flex gap-2">
        <code className="min-w-0 flex-1 break-all rounded bg-background px-2 py-1.5 font-mono text-xs">{value}</code>
        <Button type="button" size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(value).then(() => toast.success("Disalin"))}><Copy /> Salin</Button>
      </div>
      <Button type="button" size="sm" variant="ghost" onClick={onClose}>Sudah saya simpan</Button>
    </div>
  );
}

export function ApiManager({ apiBase, settings, keys, hooks, events }: { apiBase: string; settings: ApiSettings; keys: Key[]; hooks: Hook[]; events: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [s, setS] = useState(settings);
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [form, setForm] = useState<{ id?: string; name: string; url: string; events: string[]; active: boolean } | null>(null);

  const run = <T,>(fn: () => Promise<{ ok: boolean; error?: string; message?: string; data?: T }>, then?: (d?: T) => void) => start(async () => {
    const r = await fn();
    if (!r.ok) { toast.error(r.error); return; }
    if (r.message) toast.success(r.message);
    then?.(r.data);
    router.refresh();
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>REST API (baca saja)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center gap-3 text-sm"><Switch checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} /> Aktifkan API di <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{apiBase}</code></label>
          <label className="flex items-center gap-3 text-sm"><Switch checked={s.allowAnonymous} onChange={(e) => setS({ ...s, allowAnonymous: e.target.checked })} /> Izinkan tanpa API key (hanya konten yang sudah terbit, sama seperti website)</label>
          <Field label="Origin CORS yang diizinkan" hint="Satu per baris, misalnya https://app.contoh.com. Isi * untuk semua. Kosongkan jika API hanya dipanggil dari server.">
            <Textarea rows={2} value={s.corsOrigins} onChange={(e) => setS({ ...s, corsOrigins: e.target.value })} className="font-mono text-xs" />
          </Field>
          <Button disabled={pending} onClick={() => run(() => saveSettingsAction("api", s))}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Daftar endpoint</summary>
            <ul className="mt-2 space-y-1 font-mono text-xs text-muted-foreground">
              {["/site", "/posts?page=1&per_page=10&category=slug&tag=slug&search=kata&include=content", "/posts/{slug}", "/pages", "/pages/{slug}", "/categories", "/tags", "/types", "/entries/{jenis}?page=1", "/entries/{jenis}/{slug}"].map((p) => <li key={p}>GET {p}</li>)}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Kirim kunci lewat header <code>Authorization: Bearer cms_…</code> atau <code>X-API-Key</code>. Batas 120 permintaan per menit per kunci.</p>
          </details>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="size-4" /> API key</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {newKey && <Secret label="API key baru" value={newKey} onClose={() => setNewKey(null)} />}
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(() => createApiKeyAction(keyName), (d) => { setNewKey(d?.key ?? null); setKeyName(""); }); }}>
            <Input value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="Nama, misalnya Aplikasi mobile" maxLength={80} />
            <Button disabled={pending || !keyName.trim()}><Plus /> Buat kunci</Button>
          </form>
          {keys.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada kunci.</p> : (
            <ul className="divide-y rounded-lg border">
              {keys.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <div>
                    <p className="font-medium">{k.name} <code className="ml-1 text-xs text-muted-foreground">{k.prefix}…</code></p>
                    <p className="text-xs text-muted-foreground">Dibuat {k.created} · {k.lastUsed ? `terakhir dipakai ${k.lastUsed}` : "belum pernah dipakai"}</p>
                  </div>
                  <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => confirm(`Cabut kunci “${k.name}”? Aplikasi yang memakainya akan berhenti bekerja.`) && run(() => revokeApiKeyAction(k.id))}><Trash2 /> Cabut</Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Webhook className="size-4" /> Webhook</CardTitle>
          {!form && <Button size="sm" variant="outline" onClick={() => setForm({ name: "", url: "", events: ["post.published"], active: true })}><Plus /> Tambah webhook</Button>}
        </CardHeader>
        <CardContent className="space-y-4">
          {secret && <Secret label="Secret penanda tangan" value={secret} onClose={() => setSecret(null)} />}
          {form && (
            <form className="space-y-3 rounded-lg border p-3" onSubmit={(e) => { e.preventDefault(); run(() => saveWebhookAction(form), (d) => { if (d?.secret) setSecret(d.secret); setForm(null); }); }}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nama"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} required /></Field>
                <Field label="URL tujuan"><Input type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://" required /></Field>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {Object.entries(events).map(([k, label]) => (
                  <label key={k} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.events.includes(k)} onChange={(e) => setForm({ ...form, events: e.target.checked ? [...form.events, k] : form.events.filter((x) => x !== k) })} />
                    {label} <code className="text-xs text-muted-foreground">{k}</code>
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-3 text-sm"><Switch checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Aktif</label>
              <div className="flex gap-2">
                <Button disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan webhook</Button>
                <Button type="button" variant="ghost" onClick={() => setForm(null)}>Batal</Button>
              </div>
            </form>
          )}
          {hooks.length === 0 && !form ? <p className="text-sm text-muted-foreground">Belum ada webhook.</p> : (
            <ul className="divide-y rounded-lg border">
              {hooks.map((h) => (
                <li key={h.id} className="space-y-2 px-3 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{h.name} {!h.active && <Badge tone="amber" className="ml-1">{h.failures >= 20 ? "dimatikan karena gagal terus" : "nonaktif"}</Badge>}</p>
                      <p className="truncate text-xs text-muted-foreground">{h.url}</p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => testWebhookAction(h.id))}><Send /> Uji</Button>
                      <Button size="sm" variant="ghost" onClick={() => setForm({ id: h.id, name: h.name, url: h.url, events: h.events, active: h.active })}>Ubah</Button>
                      <Button size="sm" variant="ghost" disabled={pending} onClick={() => confirm("Buat secret baru? Secret lama langsung tidak berlaku.") && run(() => rotateWebhookSecretAction(h.id), (d) => setSecret(d?.secret ?? null))}><RefreshCw /> Secret</Button>
                      <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => confirm(`Hapus webhook “${h.name}”?`) && run(() => deleteWebhookAction(h.id))}><Trash2 /></Button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{h.events.map((e) => events[e] ?? e).join(", ")}{h.last && <> · terakhir {h.last}: <span className={h.lastStatus?.startsWith("HTTP 2") ? "text-emerald-600" : "text-destructive"}>{h.lastStatus}</span></>}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">Setiap kiriman berisi JSON <code>{"{ event, createdAt, data }"}</code> dan header <code>X-CMS-Signature: sha256=…</code> (HMAC-SHA256 isi body dengan secret). Webhook dimatikan otomatis setelah 20 kali gagal berturut-turut.</p>
        </CardContent>
      </Card>
    </div>
  );
}
