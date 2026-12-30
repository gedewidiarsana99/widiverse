/** Notification categories. Each can be emailed or not, per user (Profile → Notifikasi). */
export const NOTIFY_CATEGORIES = {
  security: { label: "Keamanan akun", hint: "Login dari perangkat baru, akun dikunci, 2FA dan kata sandi diubah", emailDefault: true },
  reviews: { label: "Review artikel", hint: "Artikel dikirim untuk direview, atau artikel Anda diterbitkan", emailDefault: true },
  messages: { label: "Pesan form kontak", hint: "Pesan baru dari pengunjung", emailDefault: false },
  comments: { label: "Komentar menunggu moderasi", hint: "Email ke penulis artikel diatur terpisah di Pengaturan → Komentar", emailDefault: false },
  system: { label: "Masalah sistem", hint: "Misalnya backup otomatis yang gagal", emailDefault: true },
} as const;

export type NotifyCategory = keyof typeof NOTIFY_CATEGORIES;

export const emailWanted = (prefs: Record<string, boolean> | null | undefined, cat: NotifyCategory) =>
  prefs?.[cat] ?? NOTIFY_CATEGORIES[cat].emailDefault;
