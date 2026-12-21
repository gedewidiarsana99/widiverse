"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markNotificationsReadAction } from "@/modules/notifications/actions";

export function MarkAllRead() {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { await markNotificationsReadAction(); router.refresh(); })}>
      {pending ? <Loader2 className="animate-spin" /> : <CheckCheck />} Tandai semua dibaca
    </Button>
  );
}
