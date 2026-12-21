"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Download, KeyRound, Laptop, Loader2, LogOut, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Switch } from "@/components/ui/input";
import {
  confirmTotpAction, disableTotpAction, regenerateBackupCodesAction, revokeOtherSessionsAction, revokeSessionAction, saveNotifyPrefsAction, startTotpSetupAction,
} from "@/modules/users/security-actions";

type SessionRow = { id: string; device: string; ip: string; created: string; lastSeen: string; current: boolean };
type Props = {
  twoFactor: { enabled: boolean; since: string | null; backupLeft: number };
  sessions: SessionRow[];
  history: { id: string; summary: string; ip: string; at: string }[];
  prefs: Record<string, boolean>;
  categories: { key: string; label: string; hint: string }[];
};

export function SecurityPanel(p: Props) {
  return (
    <div className="grid max-w-4xl gap-6">
      <TwoFactorCard {...p.twoFactor} />
      <SessionsCard sessions={p.sessions} />
      <NotifyCard prefs={p.prefs} categories={p.categories} />
      <Card>
        <CardHeader><CardTitle>Riwayat keamanan</CardTitle></CardHeader>
        <CardContent>
          {p.history.length ? (
            <ul className="divide-y text-sm">
              {p.history.map((h) => (
                <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{h.summary}{h.ip && <span className="text-muted-foreground"> · IP {h.ip}</span>}</span>
                  <time className="text-xs text-muted-foreground">{h.at}</time>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Belum ada catatan.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

/* ---------------- 2FA ---------------- */

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = `Kode cadangan verifikasi dua langkah\nSetiap kode hanya bisa dipakai sekali.\n\n${codes.join("\n")}\n`;
  return (
    <div className="space-y-3">
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
        Simpan kode-kode ini di tempat aman (pengelola kata sandi atau kertas). Pakai salah satu kalau ponsel hilang. <b>Kode hanya ditampilkan sekali ini.</b>
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-3 font-mono text-sm sm:grid-cols-5">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Disalin"))}><Copy /> Salin</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
          a.download = "kode-cadangan-2fa.txt";
          a.click();
          URL.revokeObjectURL(a.href);
        }}><Download /> Unduh .txt</Button>
        <Button type="button" size="sm" onClick={onDone}>Sudah saya simpan</Button>
      </div>
    </div>
  );
}

function TwoFactorCard({ enabled, since, backupLeft }: Props["twoFactor"]) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [manage, setManage] = useState<"disable" | "regen" | null>(null);
  const [pw, setPw] = useState("");
  const [mcode, setMcode] = useState("");

  const finish = () => { setCodes(null); setSetup(null); setCode(""); router.refresh(); };

  if (codes) {
    return (
      <Card>
        <CardHeader><CardTitle>Kode cadangan</CardTitle></CardHeader>
        <CardContent><BackupCodes codes={codes} onDone={finish} /></CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2"><Smartphone className="size-4" /> Verifikasi dua langkah (2FA)</CardTitle>
        {enabled ? <Badge tone="green">Aktif</Badge> : <Badge tone="amber">Belum aktif</Badge>}
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!enabled && !setup && (
          <>
            <p className="text-muted-foreground">Selain kata sandi, login juga meminta kode 6 digit dari aplikasi authenticator di ponsel (Google Authenticator, Microsoft Authenticator, Aegis, 1Password, dan lainnya). Kata sandi yang bocor tidak cukup untuk masuk.</p>
            <Button disabled={pending} onClick={() => start(async () => {
              const r = await startTotpSetupAction();
              if (r.ok && r.data) setSetup(r.data); else if (!r.ok) toast.error(r.error);
            })}>{pending ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Aktifkan verifikasi dua langkah</Button>
          </>
        )}

        {!enabled && setup && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
            const r = await confirmTotpAction(code);
            if (r.ok && r.data) { toast.success(r.message); setCodes(r.data.backupCodes); } else if (!r.ok) toast.error(r.error);
          }); }}>
            <ol className="list-decimal space-y-3 pl-5">
              <li>
                Di aplikasi authenticator, pilih <b>Tambah akun → Masukkan kunci penyiapan</b> (jenis: berbasis waktu), lalu ketik kunci ini:
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="rounded-lg border bg-muted/40 px-3 py-2 font-mono text-base tracking-wider">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
                  <Button type="button" variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(setup.secret).then(() => toast.success("Kunci disalin"))}><Copy /> Salin</Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Membuka halaman ini di ponsel? <a href={setup.uri} className="text-primary underline">Ketuk di sini</a> untuk langsung menambahkannya ke aplikasi authenticator.</p>
              </li>
              <li>
                Masukkan kode 6 digit yang muncul di aplikasi:
                <div className="mt-2 flex max-w-xs gap-2">
                  <Input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={6} required aria-label="Kode verifikasi" />
                  <Button disabled={pending || code.length < 6}>{pending && <Loader2 className="animate-spin" />} Verifikasi</Button>
                </div>
              </li>
            </ol>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSetup(null)}>Batal</Button>
          </form>
        )}

        {enabled && (
          <>
            <p>Aktif sejak {since}. Sisa kode cadangan: <b className={backupLeft <= 2 ? "text-destructive" : ""}>{backupLeft}</b>{backupLeft <= 2 && " — sebaiknya buat kode baru."}</p>
            {!manage ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => setManage("regen")}><KeyRound /> Buat kode cadangan baru</Button>
                <Button variant="outline" className="text-destructive" onClick={() => setManage("disable")}><ShieldOff /> Matikan</Button>
              </div>
            ) : (
              <form className="max-w-md space-y-3 rounded-lg border p-4" onSubmit={(e) => { e.preventDefault(); start(async () => {
                const input = { password: pw, code: mcode };
                if (manage === "disable") {
                  const r = await disableTotpAction(input);
                  if (r.ok) { toast.success(r.message); setManage(null); router.refresh(); } else toast.error(r.error);
                } else {
                  const r = await regenerateBackupCodesAction(input);
                  if (r.ok && r.data) { toast.success(r.message); setManage(null); setCodes(r.data.backupCodes); } else if (!r.ok) toast.error(r.error);
                }
                setPw(""); setMcode("");
              }); }}>
                <p className="font-medium">{manage === "disable" ? "Matikan verifikasi dua langkah" : "Buat kode cadangan baru"}</p>
                <Field label="Kata sandi"><Input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
                <Field label="Kode dari aplikasi (atau kode cadangan)"><Input value={mcode} onChange={(e) => setMcode(e.target.value)} autoComplete="one-time-code" required /></Field>
                <div className="flex gap-2">
                  <Button variant={manage === "disable" ? "destructive" : "default"} disabled={pending}>{pending && <Loader2 className="animate-spin" />} {manage === "disable" ? "Matikan 2FA" : "Buat kode baru"}</Button>
                  <Button type="button" variant="ghost" onClick={() => setManage(null)}>Batal</Button>
                </div>
              </form>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* ---------------- sessions ---------------- */

function SessionsCard({ sessions }: { sessions: SessionRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => {
    const r = await fn();
    if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
  });
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2"><Laptop className="size-4" /> Perangkat yang sedang login</CardTitle>
        {sessions.length > 1 && <Button variant="outline" size="sm" disabled={pending} onClick={() => run(revokeOtherSessionsAction)}><LogOut /> Keluarkan semua perangkat lain</Button>}
      </CardHeader>
      <CardContent>
        <ul className="divide-y text-sm">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <div>
                <p className="font-medium">{s.device} {s.current && <Badge tone="green" className="ml-1">Perangkat ini</Badge>}</p>
                <p className="text-xs text-muted-foreground">IP {s.ip} · login {s.created} · aktif terakhir {s.lastSeen}</p>
              </div>
              {!s.current && <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => revokeSessionAction(s.id))}>Keluarkan</Button>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Mengganti kata sandi otomatis mengeluarkan semua perangkat lain.</p>
      </CardContent>
    </Card>
  );
}

/* ---------------- notification prefs ---------------- */

function NotifyCard({ prefs, categories }: { prefs: Record<string, boolean>; categories: Props["categories"] }) {
  const [v, setV] = useState(prefs);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader><CardTitle>Email notifikasi</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Semua notifikasi selalu muncul di ikon lonceng dashboard. Pilih mana yang juga dikirim ke email Anda.</p>
        {categories.map((c) => (
          <label key={c.key} className="flex items-center justify-between gap-4 text-sm">
            <span>{c.label}<span className="block text-xs text-muted-foreground">{c.hint}</span></span>
            <Switch checked={!!v[c.key]} onChange={(e) => setV({ ...v, [c.key]: e.target.checked })} />
          </label>
        ))}
        <Button disabled={pending} onClick={() => start(async () => {
          const r = await saveNotifyPrefsAction(v);
          if (r.ok) toast.success(r.message); else toast.error(r.error);
        })}>{pending && <Loader2 className="animate-spin" />} Simpan preferensi</Button>
      </CardContent>
    </Card>
  );
}
