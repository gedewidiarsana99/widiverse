"use client";
/**
 * Change / remove a profile photo. The picked image is cropped in the browser
 * (drag to move, slider / wheel to zoom, rotate) to a 512×512 square and sent to
 * POST /api/profile/avatar, which re-encodes it and stores it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera, Loader2, RotateCw, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { UserAvatar } from "@/components/admin/user-avatar";

const VIEW = 288; // crop window, CSS px
const OUT = 512; // exported square, px
const MAX_ZOOM = 4;
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const MAX_INPUT_BYTES = 20 * 1024 * 1024;

type Props = {
  name: string;
  avatarUrl: string | null;
  /** Another user's id (admins with users.manage); omit for your own photo. */
  userId?: string;
  onChange?: (url: string | null) => void;
  compact?: boolean;
};

type Crop = { zoom: number; x: number; y: number; rot: 0 | 90 | 180 | 270 };

export function AvatarEditor({ name, avatarUrl, userId, onChange, compact }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(avatarUrl);
  const [source, setSource] = useState<{ img: HTMLImageElement; src: string } | null>(null);
  const [crop, setCrop] = useState<Crop>({ zoom: 1, x: 0, y: 0, rot: 0 });
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  // Follow a new value from the server (e.g. after router.refresh) without an effect.
  const [prevProp, setPrevProp] = useState(avatarUrl);
  if (prevProp !== avatarUrl) {
    setPrevProp(avatarUrl);
    setUrl(avatarUrl);
  }
  useEffect(() => () => void (source && URL.revokeObjectURL(source.src)), [source]);

  // Geometry: the (rotated) image always covers the square crop window.
  const nat = source ? { w: source.img.naturalWidth, h: source.img.naturalHeight } : { w: 1, h: 1 };
  const swapped = crop.rot === 90 || crop.rot === 270;
  const rw = swapped ? nat.h : nat.w;
  const rh = swapped ? nat.w : nat.h;
  const scale = (VIEW / Math.min(rw, rh)) * crop.zoom;
  const clamp = useCallback(
    (c: Crop): Crop => {
      const sw = c.rot === 90 || c.rot === 270;
      const w = sw ? nat.h : nat.w;
      const h = sw ? nat.w : nat.h;
      const s = (VIEW / Math.min(w, h)) * c.zoom;
      const mx = Math.max(0, (w * s - VIEW) / 2);
      const my = Math.max(0, (h * s - VIEW) / 2);
      return { ...c, x: Math.min(mx, Math.max(-mx, c.x)), y: Math.min(my, Math.max(-my, c.y)) };
    },
    [nat.w, nat.h],
  );
  const update = (patch: Partial<Crop>) => setCrop((c) => clamp({ ...c, ...patch }));

  function pick(file: File | undefined | null) {
    if (!file) return;
    if (!ACCEPT.split(",").includes(file.type)) return toast.error("Pilih file gambar JPG, PNG, WebP, GIF, atau AVIF.");
    if (file.size > MAX_INPUT_BYTES) return toast.error("Ukuran file maksimal 20 MB.");
    const src = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setCrop({ zoom: 1, x: 0, y: 0, rot: 0 });
      setSource({ img, src });
    };
    img.onerror = () => {
      URL.revokeObjectURL(src);
      toast.error("Gambar tidak bisa dibaca.");
    };
    img.src = src;
  }

  async function save() {
    if (!source) return;
    setBusy("save");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = OUT;
      const g = canvas.getContext("2d")!;
      const k = OUT / VIEW;
      g.imageSmoothingQuality = "high";
      g.translate(OUT / 2 + crop.x * k, OUT / 2 + crop.y * k);
      g.rotate((crop.rot * Math.PI) / 180);
      const w = nat.w * scale * k;
      const h = nat.h * scale * k;
      g.drawImage(source.img, -w / 2, -h / 2, w, h);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.92));
      if (!blob) throw new Error("Gagal memproses gambar.");
      const fd = new FormData();
      fd.append("file", new File([blob], "avatar.webp", { type: blob.type || "image/webp" }));
      if (userId) fd.append("userId", userId);
      const res = await fetch("/api/profile/avatar", { method: "POST", body: fd });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error ?? "Gagal menyimpan foto.");
      setUrl(json.url);
      onChange?.(json.url);
      setSource(null);
      toast.success("Foto profil diperbarui");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menyimpan foto.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm("Hapus foto profil?")) return;
    setBusy("delete");
    try {
      const res = await fetch(`/api/profile/avatar${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`, { method: "DELETE" });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Gagal menghapus foto.");
      setUrl(null);
      onChange?.(null);
      toast.success("Foto profil dihapus");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Gagal menghapus foto.");
    } finally {
      setBusy(null);
    }
  }

  const minZoomPct = 100;
  return (
    <div className={compact ? "flex items-center gap-3" : "flex flex-col items-center gap-4 sm:flex-row sm:items-center"}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          pick(e.dataTransfer.files?.[0]);
        }}
        className={`group relative shrink-0 rounded-full outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-primary ${dragOver ? "ring-2 ring-primary" : ""}`}
        aria-label="Ganti foto profil"
        title="Klik atau seret foto ke sini"
      >
        <UserAvatar name={name} url={url} className={compact ? "size-14 text-lg" : "size-24 text-3xl"} />
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <Camera className={compact ? "size-5" : "size-6"} />
        </span>
      </button>
      <div className={compact ? "space-y-1.5" : "space-y-2 text-center sm:text-left"}>
        <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
          <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={!!busy}>
            <Camera /> {url ? "Ganti foto" : "Unggah foto"}
          </Button>
          {url && (
            <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={remove} disabled={!!busy}>
              {busy === "delete" ? <Loader2 className="animate-spin" /> : <Trash2 />} Hapus
            </Button>
          )}
        </div>
        {!compact && <p className="text-xs text-muted-foreground">JPG, PNG, WebP, GIF, atau AVIF. Foto dipotong persegi dan ditampilkan bulat.</p>}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <Dialog open={!!source} onOpenChange={(o) => !o && !busy && setSource(null)}>
        {source && (
          <DialogContent title="Atur foto profil" description="Geser untuk memindahkan, gunakan slider atau scroll untuk memperbesar." className="max-w-sm">
            <div className="flex flex-col items-center gap-4">
              <div
                className="relative cursor-grab touch-none select-none overflow-hidden overscroll-contain rounded-lg bg-muted outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
                style={{ width: VIEW, height: VIEW }}
                tabIndex={0}
                role="application"
                aria-label="Area pemotongan foto. Gunakan tombol panah untuk menggeser, plus dan minus untuk memperbesar."
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { px: e.clientX, py: e.clientY, x: crop.x, y: crop.y };
                }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (d) update({ x: d.x + e.clientX - d.px, y: d.y + e.clientY - d.py });
                }}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
                onWheel={(e) => update({ zoom: Math.min(MAX_ZOOM, Math.max(1, crop.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))) })}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 20 : 5;
                  const map: Record<string, Partial<Crop>> = {
                    ArrowLeft: { x: crop.x + step },
                    ArrowRight: { x: crop.x - step },
                    ArrowUp: { y: crop.y + step },
                    ArrowDown: { y: crop.y - step },
                    "+": { zoom: Math.min(MAX_ZOOM, crop.zoom + 0.1) },
                    "=": { zoom: Math.min(MAX_ZOOM, crop.zoom + 0.1) },
                    "-": { zoom: Math.max(1, crop.zoom - 0.1) },
                  };
                  if (map[e.key]) {
                    e.preventDefault();
                    update(map[e.key]);
                  }
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
                <img
                  src={source.src}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute max-w-none"
                  style={{
                    left: VIEW / 2 + crop.x,
                    top: VIEW / 2 + crop.y,
                    width: nat.w * scale,
                    height: nat.h * scale,
                    transform: `translate(-50%, -50%) rotate(${crop.rot}deg)`,
                  }}
                />
                {/* circular guide: shows how the photo will look */}
                <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgb(0_0_0/0.5)] ring-2 ring-white/80" />
              </div>

              <div className="flex w-full items-center gap-2">
                <button type="button" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" onClick={() => update({ zoom: Math.max(1, crop.zoom - 0.2) })} aria-label="Perkecil">
                  <ZoomOut className="size-4" />
                </button>
                <input
                  type="range"
                  min={minZoomPct}
                  max={MAX_ZOOM * 100}
                  value={Math.round(crop.zoom * 100)}
                  onChange={(e) => update({ zoom: Number(e.target.value) / 100 })}
                  className="flex-1 accent-[var(--primary)]"
                  aria-label="Perbesar foto"
                />
                <button type="button" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" onClick={() => update({ zoom: Math.min(MAX_ZOOM, crop.zoom + 0.2) })} aria-label="Perbesar">
                  <ZoomIn className="size-4" />
                </button>
                <button
                  type="button"
                  className="ml-1 rounded-md p-1.5 text-muted-foreground hover:bg-muted"
                  onClick={() => update({ rot: (((crop.rot + 90) % 360) as Crop["rot"]), x: 0, y: 0 })}
                  aria-label="Putar 90 derajat"
                  title="Putar"
                >
                  <RotateCw className="size-4" />
                </button>
              </div>

              <div className="flex w-full justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setSource(null)} disabled={!!busy}>
                  Batal
                </Button>
                <Button type="button" onClick={save} disabled={!!busy}>
                  {busy === "save" && <Loader2 className="animate-spin" />} Simpan foto
                </Button>
              </div>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
