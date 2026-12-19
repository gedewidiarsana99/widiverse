"use client";
import { useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { updateProfileAction } from "@/modules/users/actions";
import { AvatarEditor } from "@/components/admin/avatar-editor";

type F = { name: string; bio: string; currentPassword: string; newPassword: string; confirmPassword: string };

export function ProfileForm({ initial, avatarUrl }: { initial: { name: string; bio: string }; avatarUrl: string | null }) {
  const [pending, start] = useTransition();
  const form = useForm<F>({ defaultValues: { ...initial, currentPassword: "", newPassword: "", confirmPassword: "" } });
  const submit = form.handleSubmit((v) => start(async () => {
    const r = await updateProfileAction(v);
    if (r.ok) { toast.success(r.message); form.resetField("currentPassword"); form.resetField("newPassword"); form.resetField("confirmPassword"); } else toast.error(r.error);
  }));
  return (
    <form onSubmit={submit} className="grid max-w-4xl gap-6 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Foto profil</CardTitle></CardHeader>
        <CardContent>
          <AvatarEditor name={initial.name} avatarUrl={avatarUrl} />
          <p className="mt-3 text-xs text-muted-foreground">Foto tampil di dashboard, kotak penulis artikel, dan halaman penulis. Perubahan foto langsung tersimpan.</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Informasi publik</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Field label="Nama tampilan"><Input {...form.register("name", { required: true })} /></Field>
          <Field label="Bio" hint="Ditampilkan di halaman penulis"><Textarea rows={4} {...form.register("bio")} /></Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Ganti kata sandi</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Field label="Kata sandi saat ini"><Input type="password" autoComplete="current-password" {...form.register("currentPassword")} /></Field>
          <Field label="Kata sandi baru" hint="Min. 8 karakter, huruf dan angka"><Input type="password" autoComplete="new-password" {...form.register("newPassword")} /></Field>
          <Field label="Ulangi kata sandi baru" error={form.formState.errors.confirmPassword?.message}>
            <Input type="password" autoComplete="new-password" {...form.register("confirmPassword", { validate: (v, all) => !all.newPassword || v === all.newPassword || "Tidak sama dengan kata sandi baru" })} />
          </Field>
        </CardContent>
      </Card>
      <div><Button disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan profil</Button></div>
    </form>
  );
}
