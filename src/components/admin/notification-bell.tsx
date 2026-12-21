"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Inbox, KeyRound, MessageSquare, ShieldAlert, FileText } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { adminUrl } from "@/lib/admin-path";
import { cn } from "@/lib/utils";
import { latestNotificationsAction, markNotificationsReadAction, unreadCountAction, type NotificationItem } from "@/modules/notifications/actions";

const icon = (type: string) =>
  type.startsWith("security.") ? (type.includes("2fa") || type.includes("password") ? KeyRound : ShieldAlert)
  : type.startsWith("contact.") ? Inbox
  : type.startsWith("comment.") ? MessageSquare
  : FileText;

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "baru saja";
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

export function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationItem[] | null>(null);

  // Light polling for the badge; the list itself loads when the menu opens.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") unreadCountAction().then(setUnread).catch(() => undefined); }, 60_000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(() => latestNotificationsAction().then((r) => { setItems(r.items); setUnread(r.unread); }).catch(() => setItems([])), []);

  const readAll = () => markNotificationsReadAction().then(() => { setUnread(0); setItems((l) => l?.map((i) => ({ ...i, read: true })) ?? l); });
  const open = (n: NotificationItem) => { if (!n.read) markNotificationsReadAction([n.id]).catch(() => undefined); };

  return (
    <DropdownMenu onOpenChange={(o) => o && load()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"}>
          <Bell />
          {unread > 0 && <span className="absolute right-1 top-1 min-w-4 rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-white">{unread > 99 ? "99+" : unread}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span className="font-medium text-foreground">Notifikasi</span>
          {unread > 0 && <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-xs text-primary hover:underline"><CheckCheck className="size-3.5" /> Tandai semua dibaca</button>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items === null ? <p className="px-3 py-6 text-center text-sm text-muted-foreground">Memuat…</p>
          : items.length === 0 ? <p className="px-3 py-6 text-center text-sm text-muted-foreground">Belum ada notifikasi.</p>
          : items.map((n) => {
            const Icon = icon(n.type);
            const body = (
              <span className="flex gap-2.5">
                <Icon className={cn("mt-0.5 size-4 shrink-0", n.read ? "text-muted-foreground" : "text-primary")} />
                <span className="min-w-0">
                  <span className={cn("block text-sm leading-snug", !n.read && "font-semibold")}>{n.title}</span>
                  {n.body && <span className="line-clamp-2 block text-xs text-muted-foreground">{n.body}</span>}
                  <span className="block text-[11px] text-muted-foreground">{ago(n.createdAt)}</span>
                </span>
              </span>
            );
            return (
              <DropdownMenuItem key={n.id} asChild={!!n.url} onSelect={() => open(n)} className="items-start">
                {n.url ? <Link href={adminUrl(n.url)}>{body}</Link> : body}
              </DropdownMenuItem>
            );
          })}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href={adminUrl("/admin/notifications")} className="justify-center text-sm">Lihat semua notifikasi</Link></DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
