"use client";
import { startTransition, useActionState, useState } from "react";
import { submitCommentAction } from "@/modules/comments/actions";
import { Turnstile } from "./turnstile";

export type AntispamProps = { token: string; turnstileSiteKey: string };

export function CommentForm({ postId, parentId, compact, requireNameEmail, antispam }: { postId: string; parentId?: string; compact?: boolean; requireNameEmail: boolean; antispam: AntispamProps }) {
  const [open, setOpen] = useState(!compact);
  const [state, action, pending] = useActionState(submitCommentAction, null);
  // Submit inside a transition instead of <form action>: React would otherwise clear
  // every field after the action, so a rejected message would be lost.
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  if (!open) return <button onClick={() => setOpen(true)} className="mt-2 text-xs font-medium text-[var(--primary)] hover:underline">Balas</button>;
  if (state?.ok) return <p className="mt-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">{state.message}</p>;
  const input = "h-10 w-full rounded-lg border bg-transparent px-3 text-sm outline-none focus:ring-2 focus:ring-[var(--primary)]/30";
  return (
    <form onSubmit={submit} className={`space-y-3 ${compact ? "mt-3" : ""}`}>
      {!compact && <h3 className="font-semibold">Tinggalkan komentar</h3>}
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="parentId" value={parentId ?? ""} />
      <input type="hidden" name="_t" value={antispam.token} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <textarea name="content" required minLength={2} maxLength={5000} rows={compact ? 3 : 5} placeholder="Tulis komentar…" aria-label="Komentar" className="w-full rounded-lg border bg-transparent p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--primary)]/30" />
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="name" placeholder={`Nama${requireNameEmail ? " *" : ""}`} aria-label="Nama" maxLength={80} required={requireNameEmail} className={input} />
        <input name="email" type="email" placeholder={`Email${requireNameEmail ? " *" : ""} (tidak ditampilkan)`} aria-label="Email" required={requireNameEmail} className={input} />
      </div>
      <Turnstile siteKey={antispam.turnstileSiteKey} resetKey={state} />
      {state && !state.ok && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="rounded-lg bg-[var(--primary)] px-5 py-2 text-sm font-medium text-white disabled:opacity-60">{pending ? "Mengirim…" : "Kirim komentar"}</button>
    </form>
  );
}
