"use client";
import { useActionState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { resetPasswordAction } from "../actions";

export function ResetForm({ token, username }: { token: string; username: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, undefined);
  if (state?.done) {
    return (
      <div className="space-y-3 text-center text-sm">
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
        <p className="font-medium">Kata sandi berhasil diganti</p>
        <a href={state.loginUrl} className="inline-flex h-9 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground">Masuk sekarang</a>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {/* lets password managers save the new password under the right account */}
      <input type="text" name="username" value={username} autoComplete="username" readOnly hidden />
      <Field label="Kata sandi baru" htmlFor="password" hint="Minimal 8 karakter, berisi huruf dan angka">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus />
      </Field>
      <Field label="Ulangi kata sandi baru" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{state.error}</p>}
      <Button className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Simpan kata sandi</Button>
    </form>
  );
}
