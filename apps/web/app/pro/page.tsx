import { siteUrl } from "@/lib/site";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { ContentShell } from "@/components/site/ContentShell";
import { JsonLd } from "@/components/site/JsonLd";
import { ProPrices } from "./ProPrices";
import { ComparePageCta } from "@/components/site/ComparePageCta";
import styles from "@/components/site/content.module.css";

// D24 (docs/OWNER_ACTIONS.md): Pro is also sold here, because Google Play
// requires its own billing only for purchases made INSIDE the app. What this
// page offers is whatever the API has a configured price for — nothing is
// written into the page, so a price is an environment change on the server and
// this page follows. With no prices set, it offers nothing and says where Pro
// can be bought instead, which is the honest state and today's.
//
// The page is prerendered, like every page here: that is what lets
// scripts/csp-script-hashes.mjs give it a policy naming its own inline
// scripts, and e2e requires every route to have one. The prices therefore
// arrive client-side from our own origin (ProPrices), which also means a
// price change needs no rebuild.
//
// The purchase flow itself (sign in, Razorpay Checkout) lands with the keys
// that make it testable; until then this page never shows a button that cannot
// work. docs/RAZORPAY_WEB_CHECKOUT.md has the order of work.
export const metadata: Metadata = pageMetadata({
  title: "Get Zeno Pro",
  description:
    "Compare Zeno Free and Pro. Track ten subscriptions free with renewal reminders, or get unlimited tracking, category budgets and envelopes with Pro.",
  path: "/pro"
});

// Shown whatever is for sale: the reason to pay, not the price.
const PRO_INCLUDES = [
  "Unlimited subscriptions. Track every renewal beyond the ten included free.",
  "Category budgets. Set separate limits for work tools, streaming and other categories.",
  "Envelope budgeting. Set money aside for each envelope and see what remains."
] as const;

export default function ProPage() {
  return (
    <ContentShell
      eyebrow="Pro"
      title="Get Zeno Pro"
      lead="Track up to ten subscriptions free, with no card or time limit. Choose Pro if you need more subscriptions, separate category limits or envelopes."
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: siteUrl("/") },
            { "@type": "ListItem", position: 2, name: "Pro", item: siteUrl("/pro") }
          ]
        }}
      />

      {/* Most search visitors land here (Search Console, Dec 2026), and the page
          had no way to sign up. The waitlist is the one action that works
          before launch, so it comes first. */}
      <ComparePageCta title="Get one email when Zeno launches" />

      <h2>What Pro adds</h2>
      <ul className={styles.list}>
        {PRO_INCLUDES.map((line) => (
          <li key={line}>
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <ProPrices />

      <h2>What the free plan already covers</h2>
      <p>
        Free includes renewal reminders, cancellation guides, spending insights and one overall subscription budget.
        The spend coach is included free. AI suggestions are optional and require your permission and a connection.
        Explore the <Link href="/features">features</Link> or see how to track renewals with <Link href="/compare/no-bank-login">no bank login</Link>.
      </p>

      <div className={styles.backRow}>
        <Link href="/">← Back to Zeno</Link>
      </div>
    </ContentShell>
  );
}
