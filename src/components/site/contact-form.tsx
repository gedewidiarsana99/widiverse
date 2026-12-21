"use client";
import { startTransition, useActionState } from "react";
import { Send } from "lucide-react";
import { submitContactAction } from "@/modules/contact/actions";
import { Turnstile } from "./turnstile";
import type { AntispamProps } from "./comment-form";

export function ContactForm({ heading, intro, askSubject, antispam }: { heading: string; intro: string; askSubject: boolean; antispam: AntispamProps }) {
  const [state, action, pending] = useActionState(submitContactAction, null);
  // Submit inside a transition instead of <form action>: React would otherwise clear
  // every field after the action, so a rejected message would be lost.
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  return (
    <section className="contact-form not-prose" aria-labelledby="contact-form-title">
      <h2 id="contact-form-title" className="contact-form__title">{heading}</h2>
      {intro && <p className="contact-form__intro">{intro}</p>}
      {state?.ok ? (
        <p role="status" className="contact-form__done">{state.message}</p>
      ) : (
        <form onSubmit={submit} className="contact-form__grid">
          <input type="hidden" name="_t" value={antispam.token} />
          {/* Honeypot: hidden from people, filled in by bots. */}
          <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          <label className="contact-form__field">
            <span>Nama *</span>
            <input name="name" required minLength={2} maxLength={80} autoComplete="name" />
          </label>
          <label className="contact-form__field">
            <span>Email *</span>
            <input name="email" type="email" required maxLength={200} autoComplete="email" />
          </label>
          {askSubject && (
            <label className="contact-form__field contact-form__field--wide">
              <span>Subjek</span>
              <input name="subject" maxLength={150} />
            </label>
          )}
          <label className="contact-form__field contact-form__field--wide">
            <span>Pesan *</span>
            <textarea name="message" required minLength={10} maxLength={5000} rows={6} />
          </label>
          <div className="contact-form__field--wide">
            <Turnstile siteKey={antispam.turnstileSiteKey} resetKey={state} />
          </div>
          {state && !state.ok && <p role="alert" className="contact-form__error contact-form__field--wide">{state.error}</p>}
          <div className="contact-form__field--wide">
            <button disabled={pending} className="contact-form__submit">
              <Send className="size-4" aria-hidden /> {pending ? "Mengirim…" : "Kirim pesan"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
