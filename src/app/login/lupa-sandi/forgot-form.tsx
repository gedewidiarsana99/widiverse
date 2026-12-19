"use client";
import { useActionState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { requestResetAction } from "../actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestResetAction, undefined);
  if (state?.done) {
    return (
      <div className="space-y-3 text-center text-sm">
        <MailCheck className="mx-auto size-10 text-primary" />
        <p className="font-medium">Periksa email Anda</p>
        <p className="text-muted-foreground">Jika email atau username tersebut terdaftar, link untuk membuat kata sandi baru sudah dikirim. Link berlaku 60 menit. Periksa juga folder spam.</p>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Field label="Email atau username" htmlFor="email">
        <Input id="email" name="email" autoComplete="username" required autoFocus />
      </Field>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{state.error}</p>}
      <Button className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />} Kirim link reset</Button>
    </form>
  );
}
