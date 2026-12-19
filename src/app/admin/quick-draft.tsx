"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { savePostAction } from "@/modules/content/post-actions";

export function QuickDraft() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await savePostAction({ title, content: body.split(/\n{2,}/).map((p) => `<p>${p.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</p>`).join(""), status: "draft" });
          if (r.ok) { toast.success("Draf tersimpan"); setTitle(""); setBody(""); router.refresh(); } else toast.error(r.error);
        });
      }}
    >
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Judul" required />
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Apa yang ada di pikiran Anda?" rows={4} />
      <Button size="sm" disabled={pending || !title.trim()}>Simpan Draf</Button>
    </form>
  );
}
