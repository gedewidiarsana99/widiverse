"use client";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { MediaBrowser, type MediaItem } from "./media-browser";

export type PickedMedia = MediaItem;

export function MediaPicker({ open, onOpenChange, onSelect, accept = "image" }: { open: boolean; onOpenChange: (o: boolean) => void; onSelect: (m: PickedMedia) => void; accept?: "image" | "all" }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent title="Pilih media" description="Klik untuk memilih, klik dua kali untuk langsung menggunakan." className="max-w-5xl">
          <MediaBrowser mode="picker" accept={accept} onSelect={(m) => { onSelect(m); onOpenChange(false); }} />
        </DialogContent>
      )}
    </Dialog>
  );
}
