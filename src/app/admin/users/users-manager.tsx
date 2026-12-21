"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { format } from "date-fns";
import { KeyRound, Loader2, Pencil, Plus, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { adminDisableTotpAction } from "@/modules/users/security-actions";
import { Button } from "@/components/ui/button";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { removeUserAction, saveUserAction, sendPasswordResetLinkAction, type UserInput } from "@/modules/users/actions";
import { PERMISSIONS } from "@/lib/permissions";
import { UserAvatar } from "@/components/admin/user-avatar";
import { AvatarEditor } from "@/components/admin/avatar-editor";

type U = { id: string; name: string; email: string; username: string; bio: string | null; avatarUrl: string | null; lastLoginAt: Date | null; twoFactor: boolean; lockedUntil: Date | null; roleKey: string; roleName: string; roleLevel: number; posts: number };
type R = { key: string; name: string; description: string; permissions: string[] };

export function UsersManager({ users, roles, currentUserId, currentLevel }: { users: U[]; roles: R[]; currentUserId: string; currentLevel: number }) {
  const [editing, setEditing] = useState<U | "new" | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const form = useForm<UserInput>();

  const open = (u: U | "new") => {
    setEditing(u);
    form.reset(u === "new" ? { email: "", username: "", name: "", roleKey: "author", password: "", bio: "" } : { id: u.id, email: u.email, username: u.username, name: u.name, roleKey: u.roleKey, password: "", bio: u.bio ?? "" });
  };
  const submit = form.handleSubmit((v) =>
    start(async () => {
      const r = await saveUserAction(v);
      if (r.ok) { toast.success(r.message); setEditing(null); router.refresh(); }
      else { toast.error(r.error); for (const [k, m] of Object.entries(r.fieldErrors ?? {})) form.setError(k as never, { message: m[0] }); }
    }),
  );
  const tone = (k: string) => (k === "super_admin" || k === "administrator" ? "violet" : k === "editor" ? "blue" : k === "author" ? "green" : "gray") as "violet";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>{users.length} pengguna</CardTitle><Button size="sm" onClick={() => open("new")}><Plus /> Tambah Pengguna</Button></CardHeader>
        <Table>
          <THead><tr><TH>Nama</TH><TH className="hidden md:table-cell">Email</TH><TH>Role</TH><TH className="hidden sm:table-cell">Artikel</TH><TH className="hidden lg:table-cell">Login terakhir</TH><TH /></tr></THead>
          <TBody>
            {users.map((u) => (
              <TR key={u.id}>
                <TD><div className="flex items-center gap-3"><UserAvatar name={u.name} url={u.avatarUrl} className="size-9" /><div className="min-w-0"><div className="font-medium">{u.name}{u.id === currentUserId && <span className="ml-1 text-xs text-muted-foreground">(Anda)</span>}</div><div className="text-xs text-muted-foreground">@{u.username}</div></div></div></TD>
                <TD className="hidden text-muted-foreground md:table-cell">{u.email}</TD>
                <TD>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={tone(u.roleKey)}>{u.roleName}</Badge>
                    {u.twoFactor && <Badge tone="green" title="Verifikasi dua langkah aktif">2FA</Badge>}
                    {u.lockedUntil && new Date(u.lockedUntil) > new Date() && <Badge tone="red" title={`Dikunci sampai ${format(new Date(u.lockedUntil), "HH:mm")}`}>Terkunci</Badge>}
                  </div>
                </TD>
                <TD className="hidden sm:table-cell">{u.posts}</TD>
                <TD className="hidden text-xs text-muted-foreground lg:table-cell">{u.lastLoginAt ? format(new Date(u.lastLoginAt), "d MMM yyyy HH:mm") : "—"}</TD>
                <TD className="whitespace-nowrap text-right">
                  {u.roleLevel <= currentLevel && <Button variant="ghost" size="icon" onClick={() => open(u)} aria-label="Edit"><Pencil /></Button>}
                  {u.id !== currentUserId && u.roleLevel <= currentLevel && (
                    <Button variant="ghost" size="icon" aria-label="Hapus" onClick={() => confirm(`Hapus ${u.name} dari website ini? Artikelnya tetap tersimpan.`) && start(async () => { const r = await removeUserAction(u.id); if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error); })}><Trash2 /></Button>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4" /> Matriks hak akses role</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-xs">
            <thead className="bg-surface"><tr><th className="px-4 py-2 text-left font-medium">Izin</th>{roles.map((r) => <th key={r.key} className="px-3 py-2 font-medium">{r.name}</th>)}</tr></thead>
            <tbody className="divide-y">
              {Object.entries(PERMISSIONS).map(([k, label]) => (
                <tr key={k}><td className="px-4 py-1.5 text-muted-foreground">{label}</td>{roles.map((r) => <td key={r.key} className="text-center">{r.permissions.includes(k) ? "✓" : <span className="text-muted-foreground/40">—</span>}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent title={editing === "new" ? "Tambah pengguna" : `Edit ${editing.name}`}>
            <form onSubmit={submit} className="space-y-3">
              {editing !== "new" && (editing.id === currentUserId || editing.roleLevel <= currentLevel) && (
                <div className="rounded-lg border bg-surface/50 p-3">
                  <AvatarEditor compact name={editing.name} avatarUrl={editing.avatarUrl} userId={editing.id === currentUserId ? undefined : editing.id} />
                </div>
              )}
              <Field label="Nama" error={form.formState.errors.name?.message}><Input {...form.register("name")} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Email" error={form.formState.errors.email?.message}><Input type="email" {...form.register("email")} /></Field>
                <Field label="Username" error={form.formState.errors.username?.message}><Input {...form.register("username")} /></Field>
              </div>
              <Field label="Role">
                <Select {...form.register("roleKey")}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name} — {r.description}</option>)}</Select>
              </Field>
              <Field label={editing === "new" ? "Kata sandi" : "Kata sandi baru (opsional)"} hint="Min. 8 karakter, huruf dan angka" error={form.formState.errors.password?.message}><Input type="password" autoComplete="new-password" {...form.register("password")} /></Field>
              <Field label="Bio"><Textarea rows={2} {...form.register("bio")} /></Field>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {editing !== "new" && editing.id !== currentUserId && editing.roleLevel <= currentLevel && (
                  <Button type="button" variant="ghost" className="mr-auto" disabled={pending} title="Kirim email berisi link untuk membuat kata sandi baru"
                    onClick={() => { const id = editing.id; start(async () => { const r = await sendPasswordResetLinkAction(id); if (r.ok) toast.success(r.message); else toast.error(r.error); }); }}>
                    <KeyRound /> Kirim link reset sandi
                  </Button>
                )}
                {editing !== "new" && editing.id !== currentUserId && editing.roleLevel <= currentLevel && editing.twoFactor && (
                  <Button type="button" variant="ghost" className="text-destructive" disabled={pending} title="Untuk anggota yang kehilangan ponsel dan kode cadangannya"
                    onClick={() => { const u = editing; if (!confirm(`Matikan verifikasi dua langkah milik ${u.name}? Semua sesinya juga dikeluarkan.`)) return; start(async () => { const r = await adminDisableTotpAction(u.id); if (r.ok) { toast.success(r.message); setEditing(null); router.refresh(); } else toast.error(r.error); }); }}>
                    <ShieldOff /> Matikan 2FA
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>Batal</Button>
                <Button disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan</Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
