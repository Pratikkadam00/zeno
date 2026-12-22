// @vitest-environment jsdom
import { findServiceBySlug, isGeneralCancelGuide, services } from "@zeno/service-catalog";
import { isGuessedCancelUrl } from "@/lib/guides";
import { billingReviews } from "@/lib/billing-reviews";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { siteUrl } from "@/lib/site";
import { jsonLd, parse } from "@/test-support/pages";
import CancelHubPage from "./page";
import GuidePage, { dynamicParams, generateMetadata, generateStaticParams } from "./[slug]/page";
import { CancelHubBrowser } from "./CancelHubBrowser";

const props = (slug: string) => ({ params: Promise.resolve({ slug }) });

type Guide = { slug: string; doc: Document; meta: Awaited<ReturnType<typeof generateMetadata>> };
let guides: Guide[] = [];
beforeAll(async () => {
  guides = await Promise.all(
    services.map(async (s) => ({ slug: s.slug, doc: parse(renderToStaticMarkup(await GuidePage(props(s.slug)))), meta: await generateMetadata(props(s.slug)) }))
  );
}, 60_000);

describe("the cancel guides: one per catalog service", () => {
  it.each([
    ["flo-premium", "help.flo.health", "Subscription Hub"],
    ["mediafire-pro", "mediafire.zendesk.com", "Continue Cancellation"],
    ["webull-premium", "www.webull.com", "Subscription Management"],
    ["bolt-new", "support.bolt.new", "Continue cancelling"],
    ["fathom", "help.fathom.video", "Premium Features"],
    ["goodnotes-pro", "support.goodnotes.com", "Manage Account"],
    ["splice-sounds", "support.splice.com", "cancellation survey"],
    ["landr-studio", "support.landr.com", "Plans & Credits"],
    ["v0-by-vercel", "v0.app", "Current Plan section"],
    ["pluralsight", "help.pluralsight.com", "Confirm cancellation"],
    ["sketch", "www.sketch.com", "Switch Workspace"],
    ["lovable", "docs.lovable.dev", "Downgrade to free"],
    ["ideogram", "docs.ideogram.ai", "Plan canceled"],
    ["hey-email", "help.hey.com", "Billing & Invoices"],
    ["trainerroad", "support.trainerroad.com", "Refund Payment"],
    ["monarch-money", "help.monarch.com", "Manage subscription"],
    ["udio", "help.udio.com", "Manage subscription"],
    ["jottacloud", "docs.jottacloud.com", "empty the trash"],
    ["incogni", "support.incogni.com", "Manage billing"],
    ["lunch-money", "support.lunchmoney.app", "Billing page"],
    ["tunnelbear", "help.tunnelbear.com", "Overview tab"],
    ["whimsical", "help.whimsical.com", "Manage plan"],
    ["n8n-cloud", "support.n8n.io", "Cancel plan"],
    ["motley-fool-stock-advisor", "support.fool.com", "Member Services"],
    ["wordpress-com", "wordpress.com", "Active Upgrades"],
    ["criterion-channel", "criterionchannel.zendesk.com", "Current plan"],
    ["viaplay", "help.viaplay.com", "Package information"],
    ["benzinga-pro", "help.benzinga.com", "blue chat bubble"],
    ["parsec-warp", "support.parsec.app", "Warp is an individual plan"],
    ["beatport", "support.beatport.com", "Yearly"],
    ["smugmug", "www.smugmughelp.com", "Cancel My Subscription"],
    ["flickr-pro", "www.flickrhelp.com", "Membership status"],
    ["pdf-expert-premium", "support.readdle.com", "View My Account"],
    ["vercel-pro", "vercel.com", "Cancel Pro Now"],
    ["beatstars-pro", "help.beatstars.com", "Manage Subscription"],
    ["boosteroid", "help.boosteroid.com", "Plan details"],
    ["nytimes-games", "support.apple.com", "NYT Games"],
    ["carrd-pro", "carrd.com", "Current Plan"],
    ["ultimate-guitar-pro", "support.apple.com", "Ultimate Guitar"],
    ["ticktick-premium", "help.ticktick.com", "Manage Subscription"],
    ["gamma", "help.gamma.app", "Resubscribe"],
    ["linktree-pro", "linktr.ee", "Cancel plan"],
    ["dropout", "watch.dropout.tv", "Confirm Cancellation"],
    ["google-photos-storage", "support.google.com", "Cancel membership"],
    ["crunchyroll-premium", "help.crunchyroll.com", "Membership Info"],
    ["liveone", "support.liveone.com", "Downgrade to Basic"],
    ["linear", "linear.app", "250 issues"],
    ["khan-academy", "support.khanacademy.org", "Manage Donation"],
    ["sofi-plus", "support.sofi.com", "Membership & Rewards"],
    ["etsy-plus", "help.etsy.com", "Your subscription"],
    ["pubg-plus", "pubg.com", "one-time upgrade"],
    ["make-com", "help.make.com", "My Plan"],
    ["loopcloud", "www.loopcloud.com", "Cloud Storage"],
    ["raycast-pro", "manual.raycast.com", "Manage Subscription"],
    ["melodics", "support.melodics.com", "24 hours"],
    ["nike-run-club", "www.nike.com", "membership is free"],
    ["wynk-music", "www.airtel.in", "Help & Support"],
    ["wow-presents-plus", "www.wowpresentsplus.com", "Confirm Cancellation"],
    ["runescape-membership", "support.runescape.com", "Jagex Account Management"],
    ["educative", "www.educative.io", "Transactions page"],
    ["eight-sleep", "help.eightsleep.com", "Manage Autopilot plan"],
    ["mixcloud-premium", "help.mixcloud.com", "My billing info"],
    ["rise-sleep", "help.risescience.com", "Cancel Subscription Renewal"],
    ["domestika-plus", "support.domestika.org", "Manage subscription"],
    ["sleep-cycle-premium", "support.sleepcycle.com", "FastSpring"],
    ["krisp", "help.krisp.ai", "Downgrade"],
    ["garmin-connect-plus", "support.garmin.com", "Subscription & Service Plans"],
    ["seeking-alpha-premium", "help.seekingalpha.com", "Show Details"],
    ["roll20-plus", "help.roll20.net", "Free tier"],
    ["oura-membership", "support.ouraring.com", "Membership Hub"],
    ["tradingview-essential", "www.tradingview.com", "Settings and billing"],
    ["magnific-ai", "www.magnific.com", "Danger zone"],
    ["supabase-pro", "supabase.com", "Change subscription plan"],
    ["render", "render.com", "Update Plan"],
    ["topaz-photo-ai", "docs.topazlabs.com", "Cancel anyway"],
    ["krea-ai", "www.krea.ai", "automatic renewal"],
    ["simply-piano", "piano-help.hellosimply.com", "Stripe"],
    ["railway", "docs.railway.com", "Cancel Plan"],
    ["chess-com-premium", "support.chess.com", "Cancel My Membership"],
    ["obsidian-sync", "obsidian.md", "remote data immediately"],
    ["topaz-video-ai", "docs.topazlabs.com", "annual plans"],
    ["wasabi", "docs.wasabi.com", "cannot recover"],
    ["gta-plus", "support.rockstargames.com", "Epic Games"],
    ["natural-cycles", "help.naturalcycles.com", "24 hours"],
    ["angel-studios-guild", "support.angel.com", "gifted membership"],
    ["nba-league-pass", "support.watch.nba.com", "confirmation email"],
    ["m1-plus", "help.m1.com", "ended in 2024"],
    ["linkedin-learning", "www.linkedin.com", "Teams billing"],
  ])("%s cites the provider, covers its exception and avoids template claims", (slug, host, fact) => {
    const { doc, meta } = guides.find(g => g.slug === slug)!;
    const page = doc.querySelector("main")!;
    expect(page.textContent).toContain(fact);
    expect(page.textContent).not.toMatch(/General steps\.|The usual price|Usually yes/);
    expect(page.querySelector(`a[href^="https://${host}/"]`)).toBeTruthy();
    expect(meta.description).toBe(billingReviews[slug]!.description);
    expect(page.querySelector("h1")!.textContent).toBe(billingReviews[slug]!.title);
    expect(page.querySelector('a[href="/#waitlist"]')).toBeTruthy();
  });
  it("offers working billing routes before provider steps and cites the Songsterr exception", () => {
    for (const { doc, slug } of guides) {
      if (billingReviews[slug]) {
        expect(doc.querySelector('nav[aria-label="Choose your billing provider"]')).toBeNull();
        expect(doc.querySelector("main")!.textContent).toContain(billingReviews[slug]!.lead);
        expect(doc.querySelector("main")!.textContent).toContain(billingReviews[slug]!.checked);
        continue;
      }
      const nav = doc.querySelector('nav[aria-label="Choose your billing provider"]')!;
      expect(doc.querySelector("main")!.innerHTML.indexOf(nav.outerHTML)).toBeLessThan(doc.querySelector("main")!.innerHTML.indexOf("<ol"));
      for (const href of ["#apple", "#google", "#direct"]) {
        expect(nav.querySelector(`a[href="${href}"]`)).toBeTruthy();
        expect(doc.querySelectorAll(href)).toHaveLength(1);
      }
    }
    expect(guides.find(g => g.slug === "songsterr-plus")?.doc.querySelector('a[href="https://www.songsterr.com/help"]')).toBeTruthy();
    for (const slug of ["netflix", "spotify", "spotify-premium", "chatgpt-plus", "youtube-premium", "songsterr-plus"]) {
      const doc = guides.find(g => g.slug === slug)!.doc;
      expect(doc.querySelector("main")!.textContent).toContain("checked 19 December 2026");
      expect(doc.querySelector("main")!.textContent).not.toContain("General steps.");
    }
  });
  it("are built for every service, each slug once", () => {
    const slugs = generateStaticParams().map((p) => p.slug);
    expect(slugs).toEqual(services.map((s) => s.slug));
    expect(new Set(slugs).size).toBe(services.length);
    expect(guides).toHaveLength(services.length);
  });

  it("and only those: any other slug is the prebuilt 404, never rendered and cached on request (F183)", () => {
    expect(dynamicParams).toBe(false);
  });

  it("each: its own title, description and canonical, as an article with a social card", () => {
    for (const { slug, meta } of guides) {
      const name = findServiceBySlug(slug)!.name;
      const title = (billingReviews[slug]?.title ?? `How to cancel ${name}`) + " | Zeno";
      expect(meta.title).toEqual({ absolute: title });
      expect(meta.alternates?.canonical).toBe(`/cancel/${slug}`);
      expect(meta.openGraph).toMatchObject({ title, url: siteUrl(`/cancel/${slug}`), type: "article" });
      expect(String(meta.description)).toContain(name);
    }
  });

  it("each prints the catalog's steps, in order, and states their difficulty", () => {
    for (const { slug, doc } of guides) {
      const service = findServiceBySlug(slug)!;
      // The first list is the catalogue's steps; the store paths below it are
      // Apple's and Google's own steps (lib/guide-content.ts), lists of their own.
      const steps = [...doc.querySelector("main ol")!.querySelectorAll("li")].map((li) => li.textContent);
      expect([slug, steps]).toEqual([slug, service.cancellationGuideSteps]);
      if (billingReviews[slug]) expect(doc.querySelector("main")!.textContent).not.toContain("Difficulty:");
      else expect(doc.querySelector("main")!.textContent).toContain(`Difficulty: ${service.cancellationDifficulty.replace("_", " ")}`);
    }
  });

  it("a general guide says so (F171: 468 carry the same five steps), in the page and in its search description; a researched one doesn't", () => {
    let generalSeen = 0;
    let researchedSeen = 0;
    for (const { slug, doc, meta } of guides) {
      const service = findServiceBySlug(slug)!;
      const text = doc.querySelector("main")!.textContent ?? "";
      if (isGeneralCancelGuide(service.name, service.cancellationGuideSteps)) {
        generalSeen += 1;
        expect([slug, text]).toEqual([slug, expect.stringContaining("General steps.")]);
        expect([slug, text]).toEqual([slug, expect.stringContaining(`We haven't written ${service.name}-specific steps yet`)]);
        expect([slug, String(meta.description)]).toEqual([slug, expect.stringContaining("General steps")]);
      } else {
        researchedSeen += 1;
        expect([slug, text]).toEqual([slug, expect.not.stringContaining("General steps.")]);
        expect([slug, String(meta.description)]).toEqual([slug, expect.stringContaining("Step-by-step guide")]);
      }
    }
    expect(generalSeen).toBeGreaterThan(0);
    expect(researchedSeen).toBeGreaterThan(0);
  });

  it("no guide repeats a step (steps are list keys; a repeat would also be a catalog error)", () => {
    for (const { slug } of services) {
      const steps = findServiceBySlug(slug)!.cancellationGuideSteps;
      expect([slug, new Set(steps).size]).toEqual([slug, steps.length]);
    }
  });

  it("each carries HowTo structured data matching its steps, and a Home > guides > service breadcrumb", () => {
    for (const { slug, doc } of guides) {
      const service = findServiceBySlug(slug)!;
      const blocks = jsonLd(doc);
      const howTo = blocks.find((b) => b["@type"] === "HowTo")!;
      expect(howTo.name).toBe(billingReviews[slug]?.title ?? `How to cancel ${service.name}`);
      expect(howTo.step).toEqual(service.cancellationGuideSteps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })));
      const crumbs = blocks.find((b) => b["@type"] === "BreadcrumbList")!.itemListElement as { name: string; item: string }[];
      expect(crumbs.map((c) => [c.name, c.item])).toEqual([
        ["Home", siteUrl("/")],
        ["Cancellation guides", siteUrl("/cancel")],
        [service.name, siteUrl(`/cancel/${slug}`)]
      ]);
    }
  });

  it("a written cancellation link is used; a guessed '<website>/account' one is replaced by the homepage (F242); both https, both in a new tab", () => {
    let researched = 0;
    let general = 0;
    for (const { slug, doc } of guides) {
      const service = findServiceBySlug(slug)!;
      const guessed = isGuessedCancelUrl(service.website, service.cancellationUrl);
      const text = billingReviews[slug] ? `Read ${service.name} support guidance →`
        : guessed || service.cancellationUrl === service.website ? `Open ${service.name}'s website →` : `Open ${service.name} cancellation page →`;
      const link = [...doc.querySelectorAll("a")].find((a) => a.textContent === text);
      if (guessed) {
        general += 1;
        // Never the guessed "<website>/account": 4 of a 14-link sample were 404s.
        expect([slug, link?.getAttribute("href")]).toEqual([slug, service.website]);
        expect([...doc.querySelectorAll("a")].map((a) => a.getAttribute("href"))).not.toContain(service.cancellationUrl);
      } else {
        researched += 1;
        expect([slug, link?.getAttribute("href")]).toEqual([slug, service.cancellationUrl]);
      }
      expect(link!.getAttribute("href")).toMatch(/^https:\/\//);
      expect(link!.getAttribute("rel")).toBe("noopener noreferrer");
    }
    expect(researched).toBeGreaterThan(0);
    expect(general).toBeGreaterThan(0);
  });

  it("every guide answers the store paths, access after cancelling, confirmation and refunds, with FAQ schema mirroring its visible questions", () => {
    for (const { slug, doc } of guides) {
      const service = findServiceBySlug(slug)!;
      const h2s = [...doc.querySelectorAll("main h2")].map((h) => h.textContent);
      if (billingReviews[slug]) {
        expect(h2s).toContain(`Questions about ${service.name} billing`);
        expect(doc.querySelector("main")!.textContent).not.toContain("You keep " + service.name);
      } else expect([slug, h2s]).toEqual([slug, expect.arrayContaining([
        `Before you cancel: check how you pay ${service.name}`,
        `What happens after you cancel ${service.name}`,
        `How to confirm ${service.name} is cancelled`,
        "Refunds",
        `Questions about cancelling ${service.name}`
      ])]);
      const faq = jsonLd(doc).find((b) => b["@type"] === "FAQPage")!;
      const visible = [...doc.querySelectorAll("main h3")].map((h) => h.textContent);
      const entities = faq.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
      expect(entities).toHaveLength(3);
      for (const entity of entities) {
        expect([slug, visible]).toEqual([slug, expect.arrayContaining([entity.name])]);
        expect([slug, doc.querySelector("main")!.textContent]).toEqual([slug, expect.stringContaining(entity.acceptedAnswer.text)]);
      }
    }
  });

  it("a guide with a catalogue price says what the service usually costs; one without says nothing about price", () => {
    for (const { slug, doc } of guides) {
      const service = findServiceBySlug(slug)!;
      const text = doc.querySelector("main")!.textContent ?? "";
      expect([slug, text.includes(`What ${service.name} costs`)]).toEqual([slug, !billingReviews[slug] && Boolean(service.defaultMonthlyPrice)]);
    }
  });

  it("related guides: up to six others from the same catalog category, never itself", () => {
    for (const { slug, doc } of guides) {
      const own = services.find((s) => s.slug === slug)!;
      const heading = [...doc.querySelectorAll("h2")].find((h) => h.textContent === "Related cancellation guides");
      const related = heading ? [...heading.nextElementSibling!.querySelectorAll("a")].map((a) => a.getAttribute("href")!.replace("/cancel/", "")) : [];
      const expected = services.filter((s) => s.category === own.category && s.slug !== slug).slice(0, 6).map((s) => s.slug);
      expect([slug, related]).toEqual([slug, expected]);
    }
  });

  // D16 the other way: the general guides stay on the site, marked noindex,
  // and leave the sitemap; the researched ones are unchanged.
  it("with INDEX_GENERAL_GUIDES off, a general guide is noindex (follow) and out of the sitemap; a researched one is indexed", async () => {
    vi.resetModules();
    vi.doMock("@/lib/guides", async (original) => ({ ...(await original<typeof import("@/lib/guides")>()), INDEX_GENERAL_GUIDES: false }));
    const { generateMetadata: meta } = await import("./[slug]/page");
    const { default: sitemap } = await import("../sitemap");
    const general = services.find((s) => isGeneralCancelGuide(s.name, s.cancelGuide))!;
    const researched = services.find((s) => !isGeneralCancelGuide(s.name, s.cancelGuide))!;
    expect((await meta(props(general.slug))).robots).toEqual({ index: false, follow: true });
    expect((await meta(props(researched.slug))).robots).toBeUndefined();
    const listed = new Set(sitemap().map((e) => e.url));
    expect(listed.has(siteUrl(`/cancel/${general.slug}`))).toBe(false);
    expect(listed.has(siteUrl(`/cancel/${researched.slug}`))).toBe(true);
    vi.doUnmock("@/lib/guides");
    vi.resetModules();
  });

  it("an unknown slug is a 404, with a 'not found' title rather than a made-up guide", async () => {
    await expect(GuidePage(props("no-such-service"))).rejects.toMatchObject({ digest: expect.stringContaining("404") });
    const meta = await generateMetadata(props("no-such-service"));
    expect(meta.title).toEqual({ absolute: "Cancellation guide not found | Zeno" });
    expect(meta.alternates).toBeUndefined();
  });
});

describe("the cancel hub", () => {
  it("server HTML lists every guide, grouped by category, largest group first, with counts (search narrows, never gates)", () => {
    const doc = parse(renderToStaticMarkup(<CancelHubPage />));
    const links = [...doc.querySelectorAll("main ul a")].map((a) => a.getAttribute("href"));
    expect([...links].sort()).toEqual(services.map((s) => `/cancel/${s.slug}`).sort());
    const counts = [...doc.querySelectorAll("main h2")].map((h) => Number(/\((\d+)\)$/.exec(h.textContent!)![1]));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(services.length);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    expect(doc.querySelector("h1")!.textContent).toBe(`How to cancel ${services.length}+ subscriptions`);
  });

  const hub = [
    { name: "Netflix", slug: "netflix", category: "streaming" },
    { name: "Hulu", slug: "hulu", category: "streaming" },
    { name: "Notion", slug: "notion", category: "productivity" },
    { name: "Odd", slug: "odd", category: "uncharted" }
  ];

  it("search narrows by name (any case, trimmed); categories show their label, an unmapped one its code", () => {
    render(<CancelHubBrowser services={hub} />);
    const box = screen.getByRole("searchbox", { name: "Search cancellation guides" });
    expect(box.getAttribute("placeholder")).toBe("Search 4+ services…");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Streaming & Entertainment (2)", "Productivity (1)", "uncharted (1)"]);
    fireEvent.change(box, { target: { value: "  NOT " } });
    const only = screen.getByRole("heading", { level: 2 });
    expect(only.textContent).toBe("Productivity (1)");
    expect(within(only.parentElement!).getByRole("link", { name: "Notion" }).getAttribute("href")).toBe("/cancel/notion");
  });

  it("nothing matches: says so, quoting the search", () => {
    render(<CancelHubBrowser services={hub} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });
    expect(screen.getByText(/No services match "zzz"/)).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });
});
