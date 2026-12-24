import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Youtube from "@tiptap/extension-youtube";
import Placeholder from "@tiptap/extension-placeholder";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Details, DetailsContent, DetailsSummary } from "@tiptap/extension-details";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import TextAlign from "@tiptap/extension-text-align";
import { Markdown } from "tiptap-markdown";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    figure: {
      setFigure: (attrs: { src: string; alt?: string; caption?: string }) => ReturnType;
      updateFigureCaption: (caption: string) => ReturnType;
    };
    accordion: {
      /** Inserts an accordion; `faq` marks it as question + answer for search engines. */
      insertAccordion: (faq: boolean) => ReturnType;
    };
    callout: {
      setCallout: (type: CalloutType) => ReturnType;
      unsetCallout: () => ReturnType;
    };
  }
}

export const CALLOUT_TYPES = ["info", "tip", "warning", "danger"] as const;
export type CalloutType = (typeof CALLOUT_TYPES)[number];
export const CALLOUT_LABELS: Record<CalloutType, { menu: string; title: string }> = {
  info: { menu: "Info (biru)", title: "Info" },
  tip: { menu: "Tips (hijau)", title: "Tips" },
  warning: { menu: "Perhatian (oranye)", title: "Perhatian" },
  danger: { menu: "Penting / bahaya (merah)", title: "Penting" },
};

/**
 * Callout box: <div class="callout callout-warning"><p>Judul</p><p>Isi…</p></div>.
 * The first line is styled as the title (with an icon) when there is more than one line.
 */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      type: {
        default: "info",
        parseHTML: (el) => CALLOUT_TYPES.find((t) => (el as HTMLElement).classList.contains(`callout-${t}`)) ?? "info",
        renderHTML: () => ({}),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div.callout" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: `callout callout-${node.attrs.type}` }), 0];
  },
  addCommands() {
    return {
      setCallout:
        (type) =>
        ({ editor, commands, chain }) => {
          if (editor.isActive(this.name)) {
            if (editor.isActive(this.name, { type })) return commands.lift(this.name);
            return commands.updateAttributes(this.name, { type });
          }
          const { $from, empty } = editor.state.selection;
          // On an empty line, insert a ready-made box: title + an empty line to type in.
          if (empty && $from.parent.type.name === "paragraph" && $from.parent.content.size === 0) {
            const title = CALLOUT_LABELS[type].title;
            const start = $from.before();
            // Replace the empty line, then put the cursor on the box's (empty) second line.
            return chain()
              .insertContentAt({ from: start, to: $from.after() }, { type: this.name, attrs: { type }, content: [{ type: "paragraph", content: [{ type: "text", text: title }] }, { type: "paragraph" }] })
              .setTextSelection(start + title.length + 4)
              .run();
          }
          return commands.wrapIn(this.name, { type });
        },
      unsetCallout:
        () =>
        ({ commands }) =>
          commands.lift(this.name),
    };
  },
});

/** Image with caption: <figure><img><figcaption>…</figcaption></figure> */
export const Figure = Node.create({
  name: "figure",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { src: { default: null }, alt: { default: "" }, caption: { default: "" } };
  },
  parseHTML() {
    return [
      {
        tag: "figure",
        getAttrs: (el) => {
          const img = (el as HTMLElement).querySelector("img");
          if (!img) return false;
          return { src: img.getAttribute("src"), alt: img.getAttribute("alt") ?? "", caption: (el as HTMLElement).querySelector("figcaption")?.textContent ?? "" };
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const { src, alt, caption } = HTMLAttributes as { src: string; alt: string; caption: string };
    const img = ["img", mergeAttributes({ src, alt, loading: "lazy" })];
    return caption ? ["figure", {}, img, ["figcaption", {}, caption]] : ["figure", {}, img];
  },
  addCommands() {
    return {
      setFigure:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
      updateFigureCaption:
        (caption) =>
        ({ commands }) =>
          commands.updateAttributes(this.name, { caption }),
    };
  },
});

/** Accordion: <details><summary>…</summary><div data-type="detailsContent">…</div></details>, class "faq" for questions. */
const Accordion = Details.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      faq: {
        default: false,
        parseHTML: (el: HTMLElement) => el.classList.contains("faq"),
        renderHTML: ({ faq }: { faq?: boolean }) => (faq ? { class: "faq" } : {}),
      },
    };
  },
  addCommands() {
    return {
      ...this.parent?.(),
      insertAccordion:
        (faq: boolean) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: { faq },
            content: [
              { type: "detailsSummary", content: [{ type: "text", text: faq ? "Tulis pertanyaan di sini" : "Judul akordeon" }] },
              { type: "detailsContent", content: [{ type: "paragraph", content: [{ type: "text", text: faq ? "Tulis jawabannya di sini." : "Isi yang bisa dibuka dan ditutup." }] }] },
            ],
          }),
    };
  },
});

export function editorExtensions(placeholder = "Mulai menulis… (Markdown didukung saat menempel teks)") {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } },
    }),
    Image.configure({ inline: false, allowBase64: false }),
    Figure,
    Callout,
    Accordion,
    DetailsSummary,
    // Without its node view the content is never hidden while editing.
    DetailsContent.extend({ addNodeView: () => null }),
    Highlight,
    Subscript,
    Superscript,
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
    Youtube.configure({ nocookie: true, modestBranding: true, width: 640, height: 360 }),
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    Placeholder.configure({ placeholder }),
    Markdown.configure({ html: true, transformPastedText: true, transformCopiedText: false, linkify: true }),
  ];
}
