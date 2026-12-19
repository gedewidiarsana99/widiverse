/**
 * Profile photo.
 *   POST   multipart: file (+ optional userId to change another user's photo) → { url }
 *   DELETE ?userId=…  (optional)                                             → { ok }
 */
import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { getAdminContext } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import { AvatarError, assertCanEditAvatar, deleteAvatar, saveAvatar } from "@/modules/users/avatar";

const UUID = /^[0-9a-f-]{36}$/i;

function fail(e: unknown) {
  if (e instanceof AvatarError) return NextResponse.json({ error: e.message }, { status: e.status });
  console.error("[cms] avatar", e);
  return NextResponse.json({ error: "Gagal memproses foto." }, { status: 500 });
}

async function target(req: NextRequest, given: FormDataEntryValue | string | null) {
  const ctx = await getAdminContext();
  if (!ctx) throw new AvatarError("Silakan masuk terlebih dahulu.", 401);
  const userId = typeof given === "string" && given ? given : ctx.user.id;
  if (!UUID.test(userId)) throw new AvatarError("Pengguna tidak valid.");
  await assertCanEditAvatar(ctx, userId);
  if (!(await rateLimit(`avatar:${ctx.user.id}`, 20, 10 * 60_000)).ok) throw new AvatarError("Terlalu sering mengganti foto. Coba lagi beberapa menit lagi.", 429);
  return { ctx, userId };
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const { ctx, userId } = await target(req, form.get("userId"));
    const file = form.get("file");
    if (!(file instanceof File)) throw new AvatarError("File foto tidak ditemukan.");
    const url = await saveAvatar(ctx, userId, file);
    revalidatePath("/", "layout");
    return NextResponse.json({ url });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { ctx, userId } = await target(req, req.nextUrl.searchParams.get("userId"));
    await deleteAvatar(ctx, userId);
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
