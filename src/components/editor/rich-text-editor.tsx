"use client";
/**
 * Tiptap-based rich text editor: headings, marks, lists, quotes, code, images
 * with captions (from the media library), YouTube, links, tables, dividers,
 * undo/redo, HTML source mode and Markdown import/paste.
 */
import { useEffect, useState } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import {
  Bold, Code, Code2, Columns3, FileCode2, Heading, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Quote, Redo2,
  Rows3, Strikethrough, Table as TableIcon, Trash2, Underline as UnderlineIcon, Undo2, Video as Youtube, FileDown, Captions, Unlink,
  MessageSquareWarning, Blocks, Highlighter, Subscript as SubIcon, Superscript as SupIcon, AlignLeft, AlignCenter, AlignRight, AlignJustify, ListCollapse,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Field } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MediaPicker, type PickedMedia } from "@/components/admin/media-picker";
import { CALLOUT_LABELS, CALLOUT_TYPES, editorExtensions } from "./extensions";
import { listBlocksAction } from "@/modules/blocks/actions";

type Props = { value: string; onChange: (html: string) => void; placeholder?: string };

function ToolButton({ active, disabled, onClick, title, children }: { active?: boolean; disabled?: boolean; onClick: () => void; title: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 [&_svg]:size-4", active && "bg-muted text-foreground")}
    >
      {children}
    </button>
  );
}

const ALIGNMENTS = [
  { value: "left", label: "Rata kiri", icon: AlignLeft },
  { value: "center", label: "Rata tengah", icon: AlignCenter },
  { value: "right", label: "Rata kanan", icon: AlignRight },
  { value: "justify", label: "Rata kanan-kiri", icon: AlignJustify },
];

const Sep = () => <span className="mx-1 h-5 w-px bg-border" />;

export function RichTextEditor({ value, onChange, placeholder }: Props) {
  const [sourceMode, setSourceMode] = useState(false);
  const [source, setSource] = useState(value);
  const [dialog, setDialog] = useState<null | "link" | "youtube" | "markdown" | "caption" | "alt" | "imageUrl" | "block">(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [, force] = useState(0);

  const editor = useEditor({
    extensions: editorExtensions(placeholder),
    content: value,
    immediatelyRender: false,
    editorProps: { attributes: { class: "prose-cms tiptap px-1 py-4" } },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    onSelectionUpdate: () => force((n) => n + 1),
    onTransaction: () => force((n) => n + 1),
  });

  // Replace content when the parent swaps it (e.g. restoring a revision).
  useEffect(() => {
    if (editor && !editor.isFocused && value !== editor.getHTML()) editor.commands.setContent(value, { emitUpdate: false });
  }, [value, editor]);

  if (!editor) return <div className="min-h-[480px] animate-pulse rounded-xl border bg-muted/40" />;

  const toggleSource = () => {
    if (sourceMode) {
      editor.commands.setContent(source, { emitUpdate: true });
    } else {
      setSource(editor.getHTML());
    }
    setSourceMode(!sourceMode);
  };

  const insertMedia = (m: PickedMedia) => {
    if (m.mimeType.startsWith("image/")) {
      if (m.caption) editor.chain().focus().setFigure({ src: m.url, alt: m.alt ?? "", caption: m.caption }).run();
      else editor.chain().focus().setImage({ src: m.url, alt: m.alt ?? "", title: m.title ?? undefined }).run();
    } else {
      editor.chain().focus().insertContent(`<a href="${m.url}">${m.title || m.originalName}</a>`).run();
    }
  };

  const headingLevel = ([1, 2, 3, 4, 5, 6] as const).find((l) => editor.isActive("heading", { level: l }));

  const AlignIcon = ALIGNMENTS.find((a) => editor.isActive({ textAlign: a.value }))?.icon ?? AlignLeft;

  return (
    <div className="rounded-xl border bg-background">
      <div className="sticky top-[var(--editor-top,3.5rem)] z-10 flex flex-wrap items-center gap-0.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[&_button]:shrink-0 rounded-t-xl border-b bg-background/95 px-2 py-1.5 backdrop-blur">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" disabled={sourceMode} className="flex h-8 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted disabled:opacity-40">
              <Heading className="size-4" /> {headingLevel ? `H${headingLevel}` : "Paragraf"}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem onSelect={() => editor.chain().focus().setParagraph().run()}>Paragraf</DropdownMenuItem>
            {([1, 2, 3, 4, 5, 6] as const).map((l) => (
              <DropdownMenuItem key={l} onSelect={() => editor.chain().focus().toggleHeading({ level: l }).run()}>
                <span style={{ fontSize: `${1.4 - l * 0.08}rem` }} className="font-semibold">Heading {l}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Sep />
        <fieldset disabled={sourceMode} className="contents">
          <ToolButton title="Tebal (Ctrl+B)" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}><Bold /></ToolButton>
          <ToolButton title="Miring (Ctrl+I)" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic /></ToolButton>
          <ToolButton title="Garis bawah (Ctrl+U)" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon /></ToolButton>
          <ToolButton title="Coret" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}><Strikethrough /></ToolButton>
          <ToolButton title="Kode inline" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()}><Code /></ToolButton>
          <ToolButton title="Stabilo" active={editor.isActive("highlight")} onClick={() => editor.chain().focus().toggleHighlight().run()}><Highlighter /></ToolButton>
          <ToolButton title="Pangkat (x²)" active={editor.isActive("superscript")} onClick={() => editor.chain().focus().unsetSubscript().toggleSuperscript().run()}><SupIcon /></ToolButton>
          <ToolButton title="Indeks (H₂O)" active={editor.isActive("subscript")} onClick={() => editor.chain().focus().unsetSuperscript().toggleSubscript().run()}><SubIcon /></ToolButton>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" title="Perataan teks" aria-label="Perataan teks" disabled={sourceMode} className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40"><AlignIcon className="size-4" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {ALIGNMENTS.map((a) => (
                <DropdownMenuItem key={a.value} onSelect={() => (a.value === "left" ? editor.chain().focus().unsetTextAlign() : editor.chain().focus().setTextAlign(a.value)).run()}><a.icon /> {a.label}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Sep />
          <ToolButton title="Daftar poin" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}><List /></ToolButton>
          <ToolButton title="Daftar bernomor" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered /></ToolButton>
          <ToolButton title="Kutipan" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quote /></ToolButton>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" title="Kotak info / peringatan" disabled={sourceMode} className={cn("flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40", editor.isActive("callout") && "bg-muted text-foreground")}><MessageSquareWarning className="size-4" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {CALLOUT_TYPES.map((t) => (
                <DropdownMenuItem key={t} onSelect={() => editor.chain().focus().setCallout(t).run()}>
                  <span className={`callout-dot callout-${t}`} /> {CALLOUT_LABELS[t].menu}{editor.isActive("callout", { type: t }) ? " ✓" : ""}
                </DropdownMenuItem>
              ))}
              {editor.isActive("callout") && <DropdownMenuItem onSelect={() => editor.chain().focus().unsetCallout().run()}>Hapus kotak</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" title="Akordeon / FAQ" aria-label="Akordeon / FAQ" disabled={sourceMode} className={cn("flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40", editor.isActive("details") && "bg-muted text-foreground")}><ListCollapse className="size-4" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem disabled={editor.isActive("details")} onSelect={() => editor.chain().focus().insertAccordion(false).run()}>Akordeon (buka-tutup)</DropdownMenuItem>
              <DropdownMenuItem disabled={editor.isActive("details")} onSelect={() => editor.chain().focus().insertAccordion(true).run()}>Tanya jawab (FAQ)</DropdownMenuItem>
              {editor.isActive("details") && <DropdownMenuItem onSelect={() => editor.chain().focus().unsetDetails().run()}>Hapus akordeon</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          <ToolButton title="Blok kode" active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Code2 /></ToolButton>
          <ToolButton title="Garis pemisah" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus /></ToolButton>
          <Sep />
          <ToolButton title="Tautan" active={editor.isActive("link")} onClick={() => setDialog("link")}><Link2 /></ToolButton>
          {editor.isActive("link") && <ToolButton title="Hapus tautan" onClick={() => editor.chain().focus().unsetLink().run()}><Unlink /></ToolButton>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" title="Gambar" className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"><ImagePlus className="size-4" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => setPickerOpen(true)}>Dari Media</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog("imageUrl")}>Dari URL</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {editor.isActive("figure") || editor.isActive("image") ? (
            <ToolButton title="Keterangan gambar (caption)" onClick={() => setDialog("caption")}><Captions /></ToolButton>
          ) : null}
          {editor.isActive("figure") || editor.isActive("image") ? (
            <ToolButton title="Teks alt gambar" onClick={() => setDialog("alt")}><span className="text-[11px] font-bold">ALT</span></ToolButton>
          ) : null}
          <ToolButton title="Embed YouTube" onClick={() => setDialog("youtube")}><Youtube /></ToolButton>
          <ToolButton title="Sisipkan blok" onClick={() => setDialog("block")}><Blocks /></ToolButton>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" title="Tabel" className={cn("flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted", editor.isActive("table") && "bg-muted text-foreground")}><TableIcon className="size-4" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon /> Sisipkan tabel 3×3</DropdownMenuItem>
              <DropdownMenuItem disabled={!editor.can().addRowAfter()} onSelect={() => editor.chain().focus().addRowAfter().run()}><Rows3 /> Tambah baris</DropdownMenuItem>
              <DropdownMenuItem disabled={!editor.can().addColumnAfter()} onSelect={() => editor.chain().focus().addColumnAfter().run()}><Columns3 /> Tambah kolom</DropdownMenuItem>
              <DropdownMenuItem disabled={!editor.can().deleteRow()} onSelect={() => editor.chain().focus().deleteRow().run()}><Rows3 /> Hapus baris</DropdownMenuItem>
              <DropdownMenuItem disabled={!editor.can().deleteColumn()} onSelect={() => editor.chain().focus().deleteColumn().run()}><Columns3 /> Hapus kolom</DropdownMenuItem>
              <DropdownMenuItem disabled={!editor.can().deleteTable()} onSelect={() => editor.chain().focus().deleteTable().run()}><Trash2 /> Hapus tabel</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Sep />
          <ToolButton title="Undo (Ctrl+Z)" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Undo2 /></ToolButton>
          <ToolButton title="Redo (Ctrl+Shift+Z)" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Redo2 /></ToolButton>
        </fieldset>
        <div className="flex-1" />
        <ToolButton title="Impor Markdown" onClick={() => setDialog("markdown")}><FileDown /></ToolButton>
        <ToolButton title="Edit HTML" active={sourceMode} onClick={toggleSource}><FileCode2 /></ToolButton>
      </div>

      <div className="px-4 sm:px-8">
        {sourceMode ? (
          <textarea
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              onChange(e.target.value);
            }}
            spellCheck={false}
            className="my-4 min-h-[480px] w-full rounded-lg border bg-surface p-3 font-mono text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring"
          />
        ) : (
          <EditorContent editor={editor} />
        )}
      </div>
      <div className="flex justify-end border-t px-4 py-1.5 text-xs text-muted-foreground">
        {`${editor.getText().split(/\s+/).filter(Boolean).length} kata`}
      </div>

      <EditorDialogs editor={editor} dialog={dialog} close={() => setDialog(null)} />
      <MediaPicker open={pickerOpen} onOpenChange={setPickerOpen} accept="image" onSelect={(m) => insertMedia(m)} />
    </div>
  );
}

function EditorDialogs({ editor, dialog, close }: { editor: Editor; dialog: string | null; close: () => void }) {
  const titles: Record<string, string> = { link: "Sisipkan tautan", youtube: "Embed video YouTube", imageUrl: "Gambar dari URL", caption: "Keterangan gambar", alt: "Teks alt gambar", markdown: "Impor Markdown", block: "Sisipkan blok" };
  const initial = dialog === "link" ? (editor.getAttributes("link").href ?? "") : dialog === "caption" ? (editor.getAttributes("figure").caption ?? "") : dialog === "alt" ? (editor.getAttributes(editor.isActive("figure") ? "figure" : "image").alt ?? "") : "";
  return (
    <Dialog open={!!dialog} onOpenChange={(o) => !o && close()}>
      {dialog && (
        <DialogContent title={titles[dialog]}>
          <DialogForm key={dialog} editor={editor} dialog={dialog} initial={initial} close={close} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function BlockPicker({ editor, close }: { editor: Editor; close: () => void }) {
  const [blocks, setBlocks] = useState<{ name: string; key: string }[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    listBlocksAction().then((r) => (r.ok ? setBlocks(r.data ?? []) : setError(r.error)));
  }, []);
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!blocks) return <p className="text-sm text-muted-foreground">Memuat…</p>;
  if (!blocks.length) return <p className="text-sm text-muted-foreground">Belum ada blok. Buat dulu di menu Konten → Blok.</p>;
  return (
    <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
      {blocks.map((b) => (
        <li key={b.key}>
          <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { editor.chain().focus().insertContent(`<p>[blok:${b.key}]</p>`).run(); close(); }}>
            <span className="font-medium">{b.name}</span>
            <code className="text-xs text-muted-foreground">[blok:{b.key}]</code>
          </button>
        </li>
      ))}
    </ul>
  );
}

function DialogForm({ editor, dialog, initial, close }: { editor: Editor; dialog: string; initial: string; close: () => void }) {
  const [text, setText] = useState(initial);
  const [newTab, setNewTab] = useState(false);

  if (dialog === "block") return <BlockPicker editor={editor} close={close} />;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    switch (dialog) {
      case "link":
        if (!v) editor.chain().focus().extendMarkRange("link").unsetLink().run();
        else if (/^(https?:|mailto:|tel:|\/|#)/i.test(v)) editor.chain().focus().extendMarkRange("link").setLink({ href: v, target: newTab ? "_blank" : null }).run();
        break;
      case "youtube":
        if (v) editor.chain().focus().setYoutubeVideo({ src: v }).run();
        break;
      case "imageUrl":
        if (/^https?:\/\//.test(v) || v.startsWith("/")) editor.chain().focus().setImage({ src: v }).run();
        break;
      case "caption":
        if (editor.isActive("image")) {
          const { src, alt } = editor.getAttributes("image");
          editor.chain().focus().deleteSelection().setFigure({ src, alt, caption: v }).run();
        } else editor.chain().focus().updateFigureCaption(v).run();
        break;
      case "alt":
        editor.chain().focus().updateAttributes(editor.isActive("figure") ? "figure" : "image", { alt: v }).run();
        break;
      case "markdown":
        if (v) editor.chain().focus().insertContent(v).run(); // tiptap-markdown parses markdown on insert
        break;
    }
    close();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {dialog === "markdown" ? (
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} className="font-mono text-xs" placeholder={"# Judul\n\nParagraf dengan **tebal** dan [tautan](https://example.com)"} autoFocus />
      ) : (
        <Field label={dialog === "caption" ? "Caption" : dialog === "alt" ? "Teks alt" : "URL"} hint={dialog === "alt" ? "Jelaskan isi gambar, untuk Google dan pembaca layar." : undefined}>
          <Input value={text} onChange={(e) => setText(e.target.value)} autoFocus placeholder={dialog === "youtube" ? "https://www.youtube.com/watch?v=…" : dialog === "caption" ? "Tulis keterangan…" : dialog === "alt" ? "mis. Menu klik kanan klasik di Windows 11" : "https://"} />
        </Field>
      )}
      {dialog === "link" && (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={newTab} onChange={(e) => setNewTab(e.target.checked)} /> Buka di tab baru</label>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={close}>Batal</Button>
        <Button type="submit">Terapkan</Button>
      </div>
    </form>
  );
}
