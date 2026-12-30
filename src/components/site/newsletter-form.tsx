"use client";
import { startTransition, useActionState, useState } from "react";
import { Mail } from "lucide-react";
import { confirmSubscriptionAction, subscribeAction, unsubscribeAction } from "@/modules/newsletter/public-actions";

/** Subscribe box (under articles and on /newsletter). */
export function NewsletterForm({ title, text, token }: { title: string; text: string; token: string }) {
  const [state, action, pending] = useActionState(subscribeAction, null);
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <section className="cms-newsletter not-prose" aria-labelledby="cms-newsletter-title">
      <div className="cms-newsletter__icon" aria-hidden><Mail className="size-5" /></div>
      <h2 id="cms-newsletter-title" className="cms-newsletter__title">{title}</h2>
      {text && <p className="cms-newsletter__text">{text}</p>}
      {state?.ok ? (
        <p role="status" className="cms-newsletter__done">{state.message}</p>
      ) : (
        <form onSubmit={submit} className="cms-newsletter__form">
          <input type="hidden" name="_t" value={token} />
          <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          <label className="sr-only" htmlFor="cms-newsletter-email">Email</label>
          <input id="cms-newsletter-email" name="email" type="email" required maxLength={200} autoComplete="email" placeholder="nama@email.com" />
          <button type="submit" disabled={pending}>{pending ? "Mengirim…" : "Berlangganan"}</button>
          {state && !state.ok && <p role="alert" className="cms-newsletter__error">{state.error}</p>}
        </form>
      )}
    </section>
  );
}

/** The confirm / unsubscribe pages: one button, so opening the link alone changes nothing. */
export function NewsletterTokenAction({ token, kind }: { token: string; kind: "confirm" | "unsubscribe" }) {
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const run = async () => {
    setPending(true);
    const r = await (kind === "confirm" ? confirmSubscriptionAction(token) : unsubscribeAction(token));
    setResult({ ok: r.ok, text: r.ok ? r.message ?? "" : r.error });
    setPending(false);
  };
  if (result) return <p role="status" className={result.ok ? "cms-newsletter__done" : "cms-newsletter__error"}>{result.text}</p>;
  return (
    <button type="button" className="cms-newsletter__button" onClick={run} disabled={pending}>
      {pending ? "Memproses…" : kind === "confirm" ? "Konfirmasi langganan" : "Berhenti berlangganan"}
    </button>
  );
}
