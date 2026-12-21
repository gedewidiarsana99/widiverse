"use client";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Check, ChevronsUpDown, LogOut, Moon, Plus, ShieldCheck, Sun, User } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { switchSiteAction, logoutAction } from "@/app/admin/actions";
import { adminUrl } from "@/lib/admin-path";
import { UserAvatar } from "@/components/admin/user-avatar";
import { NotificationBell } from "@/components/admin/notification-bell";

export function AdminTopbar({
  user, role, sites, currentSiteId, canCreatePost, unreadNotifications,
}: {
  user: { name: string; email: string; avatarUrl?: string | null };
  role: string;
  sites: { id: string; name: string }[];
  currentSiteId: string;
  canCreatePost: boolean;
  unreadNotifications: number;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const current = sites.find((s) => s.id === currentSiteId);
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/85 px-4 pl-14 backdrop-blur lg:pl-6">
      {sites.length > 1 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="gap-1.5">
              {current?.name} <ChevronsUpDown className="opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Pindah website</DropdownMenuLabel>
            {sites.map((s) => (
              <DropdownMenuItem key={s.id} onSelect={() => switchSiteAction(s.id).then((ok) => ok && window.location.assign(adminUrl("/admin")))}>
                <Check className={s.id === currentSiteId ? "" : "invisible"} /> {s.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="text-sm font-medium text-muted-foreground">{current?.name}</span>
      )}
      <div className="flex-1" />
      {canCreatePost && (
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link href={adminUrl("/admin/posts/new")}><Plus /> Artikel Baru</Link>
        </Button>
      )}
      <NotificationBell initialUnread={unreadNotifications} />
      <Button variant="ghost" size="icon" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} aria-label="Ganti mode gelap">
        <Sun className="hidden dark:block" /><Moon className="dark:hidden" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="rounded-full outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-primary" aria-label="Menu pengguna">
            <UserAvatar name={user.name} url={user.avatarUrl} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel className="flex items-center gap-2.5">
            <UserAvatar name={user.name} url={user.avatarUrl} className="size-9" />
            <span className="min-w-0">
              <span className="block truncate font-medium text-foreground">{user.name}</span>
              <span className="block truncate">{user.email} · {role}</span>
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link href={adminUrl("/admin/profile")}><User /> Profil saya</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link href={adminUrl("/admin/profile/security")}><ShieldCheck /> Keamanan</Link></DropdownMenuItem>
          <DropdownMenuItem onSelect={() => logoutAction()}><LogOut /> Keluar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
