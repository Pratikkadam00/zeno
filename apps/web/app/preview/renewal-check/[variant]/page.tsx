import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentShell } from "@/components/site/ContentShell";
import { isPreviewEnabled } from "@/lib/preview-flag";
import { HEADINGS, type HeadingVariant as Variant } from "@/lib/renewal-check";
import { RenewalCheck } from "./RenewalCheck";

// C06: an UNPUBLISHED preview. Two headings, same layout and CTA. Served only
// when the preview flag is on (lib/preview-flag.ts); noindex, never in the
// sitemap, linked from nowhere. No analytics: the headings are compared in
// reviewed sessions, never by declaring a winner from traffic.

export const dynamicParams = false;

export function generateStaticParams(): { variant: Variant }[] {
  return [{ variant: "a" }, { variant: "b" }];
}

export const metadata: Metadata = {
  title: "Renewal check (preview) — Zeno",
  description: "A preview of a renewal exercise using fictional sample data.",
  robots: { index: false, follow: false }
};

export default async function RenewalCheckPreview({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  if (!isPreviewEnabled() || !(variant in HEADINGS)) notFound();
  return (
    <ContentShell
      eyebrow="Preview · sample data"
      title={HEADINGS[variant as Variant]}
      lead="A worked example with fictional plans. Choose how each plan is billed to see what to do before it renews."
    >
      <RenewalCheck />
    </ContentShell>
  );
}
