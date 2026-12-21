"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { loginAction } from "./actions";

export function LoginForm({ callbackUrl, forgotUrl }: { callbackUrl: string; forgotUrl: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const error = state?.error;
  const done = !!state?.redirectTo;
  const needCode = !!state?.needCode;
  const codeRef = useRef<HTMLInputElement>(null);
  // Controlled: React resets uncontrolled fields after every action, which would
  // empty the hidden step-1 fields before the code is submitted.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    if (state?.redirectTo) window.location.assign(state.redirectTo);
    if (state?.needCode) codeRef.current?.focus();
  }, [state]);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      {/* Step 1 fields stay in the form (hidden) on step 2, so they are sent again with the code. */}
      <div className={needCode ? "hidden" : "space-y-4"}>
        <Field label="Email atau username" htmlFor="email">
          <Input id="email" name="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Kata sandi" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="-mt-2 text-right text-sm">
          <a href={forgotUrl} className="text-primary hover:underline">Lupa kata sandi?</a>
        </div>
      </div>
      {needCode && (
        <div className="space-y-3">
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            Buka aplikasi authenticator lalu masukkan kode 6 digit. Kalau ponsel tidak ada, pakai salah satu kode cadangan.
          </p>
          <Field label="Kode verifikasi" htmlFor="code">
            <Input ref={codeRef} id="code" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="123456 atau kode cadangan" required maxLength={20} />
          </Field>
        </div>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
      <Button className="w-full" disabled={pending || done}>
        {(pending || done) && <Loader2 className="animate-spin" />} {needCode ? "Verifikasi" : "Masuk"}
      </Button>
      {needCode && (
        <button type="button" onClick={() => window.location.reload()} className="block w-full text-center text-sm text-muted-foreground hover:underline">
          Kembali
        </button>
      )}
    </form>
  );
}
