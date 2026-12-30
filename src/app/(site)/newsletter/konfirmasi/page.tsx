import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicSite } from "@/lib/tenant";
import { NewsletterTokenAction } from "@/components/site/newsletter-form";

export const metadata: Metadata = { title: "Konfirmasi langganan", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const site = await getPublicSite();
  if (!site) notFound();
  const token = (await searchParams).token ?? "";
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 sm:py-20">
      <section className="cms-newsletter not-prose">
        <h1 className="cms-newsletter__title">Konfirmasi langganan</h1>
        <p className="cms-newsletter__text">Satu langkah lagi: tekan tombol di bawah untuk mulai menerima newsletter.</p>
        {token ? <NewsletterTokenAction token={token} kind="confirm" /> : <p className="cms-newsletter__error">Tautan tidak lengkap.</p>}
      </section>
    </div>
  );
}
