"use client";
import { useActionState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { loginAction } from "./actions";

export function LoginForm({ callbackUrl, forgotUrl }: { callbackUrl: string; forgotUrl: string }) {
  const [state, action, pending] = useActionState(loginAction, undefined);
  const error = state?.error;
  const done = !!state?.redirectTo;
  useEffect(() => {
    if (state?.redirectTo) window.location.assign(state.redirectTo);
  }, [state]);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <Field label="Email atau username" htmlFor="email">
        <Input id="email" name="email" autoComplete="username" required autoFocus />
      </Field>
      <Field label="Kata sandi" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className="-mt-2 text-right text-sm">
        <a href={forgotUrl} className="text-primary hover:underline">Lupa kata sandi?</a>
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>}
      <Button className="w-full" disabled={pending || done}>
        {(pending || done) && <Loader2 className="animate-spin" />} Masuk
      </Button>
    </form>
  );
}
