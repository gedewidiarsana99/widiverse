import { cn } from "@/lib/utils";

/** Profile photo, or the first letter of the name when there is none. */
export function UserAvatar({ name, url, className }: { name: string; url?: string | null; className?: string }) {
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- user-uploaded or external URL
    <img src={url} alt="" className={cn("size-8 shrink-0 rounded-full bg-muted object-cover", className)} />
  ) : (
    <span aria-hidden className={cn("flex size-8 shrink-0 select-none items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary", className)}>
      {initial}
    </span>
  );
}
