import { requireAdmin } from "@/lib/rbac";
import { PageHeader } from "@/components/admin/page-header";
import { MediaBrowser } from "@/components/admin/media-browser";

export const metadata = { title: "Media" };

export default async function MediaPage() {
  await requireAdmin("media.upload");
  return (
    <>
      <PageHeader title="Media Library" description="Gambar, dokumen, video, dan audio untuk website Anda." />
      <MediaBrowser mode="library" />
    </>
  );
}
