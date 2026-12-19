import { Badge } from "@/components/ui/card";

const MAP: Record<string, { label: string; tone: "gray" | "green" | "amber" | "blue" | "red" | "violet" }> = {
  draft: { label: "Draf", tone: "gray" },
  pending: { label: "Menunggu review", tone: "amber" },
  scheduled: { label: "Terjadwal", tone: "blue" },
  published: { label: "Terbit", tone: "green" },
  private: { label: "Privat", tone: "violet" },
  trash: { label: "Sampah", tone: "red" },
  approved: { label: "Disetujui", tone: "green" },
  spam: { label: "Spam", tone: "red" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = MAP[status] ?? { label: status, tone: "gray" as const };
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
