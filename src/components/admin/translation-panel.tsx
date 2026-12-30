"use client";
import Link from "next/link";
import { Languages, Plus, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { StatusBadge } from "@/components/admin/status-badge";
import { adminUrl } from "@/lib/admin-path";

export type TranslationData = {
  main: string;
  all: string[];
  names: Record<string, string>;
  members: { id: string; title: string; language: string; status: string }[];
  candidates: { id: string; title: string; language: string }[];
};

/**
 * Language of a post/page and its translations. `translationOf` follows the
 * save action: undefined = unchanged, null = leave the group, id = join that
 * item's group.
 */
export function TranslationPanel({ kind, id, data, language, onLanguage, translationOf, onTranslationOf }: {
  kind: "posts" | "pages";
  id?: string;
  data: TranslationData;
  language: string | null | undefined;
  onLanguage: (v: string | null) => void;
  translationOf: string | null | undefined;
  onTranslationOf: (v: string | null | undefined) => void;
}) {
  const lang = language || data.main;
  const memberIds = new Set(data.members.map((m) => m.id));
  const linked = translationOf ? data.candidates.find((c) => c.id === translationOf) : null;
  const inGroup = translationOf !== null && (data.members.length > 0 || !!linked);
  const label = (code: string) => `${data.names[code] ?? code} (${code})`;

  return (
    <div className="space-y-3">
      <Field label="Bahasa">
        <Select value={lang} onChange={(e) => onLanguage(e.target.value === data.main ? null : e.target.value)}>
          {data.all.map((c) => <option key={c} value={c}>{label(c)}{c === data.main ? " · utama" : ""}</option>)}
        </Select>
      </Field>

      {translationOf !== null && data.members.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-medium">Terjemahan</p>
          <ul className="space-y-1 text-sm">
            {data.members.map((m) => (
              <li key={m.id} className="flex items-center gap-2">
                <code className="rounded bg-muted px-1 text-xs uppercase">{m.language}</code>
                <Link href={adminUrl(`/admin/${kind}/${m.id}`)} className="min-w-0 flex-1 truncate hover:underline">{m.title}</Link>
                <StatusBadge status={m.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {!inGroup && (
        <Field label="Terjemahan dari" hint="Hubungkan dengan versi bahasa lain yang sudah ada.">
          <Select value={translationOf ?? ""} onChange={(e) => onTranslationOf(e.target.value || (translationOf === null ? null : undefined))}>
            <option value="">— Tidak terhubung —</option>
            {data.candidates.filter((c) => c.language !== lang && !memberIds.has(c.id)).map((c) => (
              <option key={c.id} value={c.id}>[{c.language.toUpperCase()}] {c.title}</option>
            ))}
          </Select>
        </Field>
      )}
      {linked && <p className="text-xs text-muted-foreground">Akan dihubungkan dengan “{linked.title}” saat disimpan.</p>}

      <div className="flex flex-wrap gap-2">
        {id && <Button asChild size="sm" variant="outline"><Link href={adminUrl(`/admin/${kind}/new?translate=${id}`)}><Plus /> Buat terjemahan</Link></Button>}
        {inGroup && <Button type="button" size="sm" variant="ghost" onClick={() => onTranslationOf(null)}><Unlink /> Lepas dari terjemahan</Button>}
        {translationOf === null && <p className="flex items-center gap-1 text-xs text-muted-foreground"><Languages className="size-3.5" /> Dilepas saat disimpan.</p>}
      </div>
    </div>
  );
}
