import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { getSiteContext, listPublishedPosts } from "@/modules/public/queries";
import { buildMetadata } from "@/modules/seo/metadata";
import { getThemeModule } from "@/themes/registry";

type Props = { params: Promise<{ year: string; month?: string[] }>; searchParams: Promise<{ page?: string }> };
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

function parse(year: string, month?: string[]) {
  const y = Number(year);
  const m = month?.[0] ? Number(month[0]) : undefined;
  if (!Number.isInteger(y) || y < 1970 || y > 2200 || (month && month.length > 1) || (m !== undefined && (!Number.isInteger(m) || m < 1 || m > 12))) return null;
  return { y, m, label: m ? `${MONTHS[m - 1]} ${y}` : String(y) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const site = await getPublicSite();
  const { year, month } = await params;
  const p = parse(year, month);
  if (!site || !p) return {};
  return buildMetadata({ site, title: `Arsip ${p.label}`, path: `/archive/${year}${p.m ? `/${month![0]}` : ""}` });
}

export default async function ArchivePage({ params, searchParams }: Props) {
  const site = await getPublicSite();
  const { year, month } = await params;
  const p = parse(year, month);
  if (!site || !p) notFound();
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const [ctx, list] = await Promise.all([getSiteContext(site), listPublishedPosts({ siteId: site.id, year: p.y, month: p.m, page })]);
  return getThemeModule(ctx.codeTheme).Listing({
    site: ctx, total: list.total, kind: "archive", heading: `Arsip: ${p.label}`, description: `${list.total} artikel`, posts: list.posts, page, totalPages: list.totalPages,
    basePath: `/archive/${year}${p.m ? `/${month![0]}` : ""}`,
    breadcrumbs: [{ label: "Beranda", href: "/" }, { label: "Arsip", href: "/archive" }, { label: p.label }],
  });
}
