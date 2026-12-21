import { expect, test, type Page } from "@playwright/test";

// C06: the unpublished renewal-check preview. Two modes, decided by how the
// site was BUILT (the pages are static):
// - a normal build (no ZENO_PREVIEW): both preview URLs are 404s;
// - a build with ZENO_PREVIEW=1: the acceptance checks from the brief run.

const PREVIEW = process.env.ZENO_PREVIEW === "1";
const PATHS = ["/preview/renewal-check/a", "/preview/renewal-check/b"] as const;
const HEADINGS = ["See what renews next and who bills you.", "The project ended. What’s still renewing?"];

test.describe("without the preview flag", () => {
  test.skip(PREVIEW, "this build serves the preview");
  for (const path of PATHS) {
    test(`${path} is not published`, async ({ request }) => {
      expect((await request.get(path)).status()).toBe(404);
    });
  }
});

type Seen = { method: string; url: URL; body: string | null };

/** Every request the page makes after load, to any host. */
function watchRequests(page: Page): Seen[] {
  const seen: Seen[] = [];
  page.on("request", (r) => seen.push({ method: r.method(), url: new URL(r.url()), body: r.postData() }));
  return seen;
}

/**
 * What may happen while someone works through the preview: Next.js fetching
 * its own files and prefetching pages the nav links to (Firefox does this
 * later than Chrome). Each is a GET to this site with no body and no query
 * beyond Next's "_rsc" marker, so nothing chosen or computed can be in it.
 */
function carriesData(r: Seen, origin: string): boolean {
  const query = [...r.url.searchParams.keys()];
  return r.method !== "GET" || r.url.origin !== origin || r.body !== null || query.some((key) => key !== "_rsc");
}

test.describe("with the preview flag", () => {
  test.skip(!PREVIEW, "a build without ZENO_PREVIEW=1 serves no preview");

  PATHS.forEach((path, i) => {
    test(`${path}: a direct link opens heading ${"AB"[i]}, noindex, with the sample notice`, async ({ page }) => {
      const response = await page.goto(path, { waitUntil: "load" });
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(HEADINGS[i]!);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
      await expect(page.getByRole("note")).toContainText("Sample data.");
      await expect(page.getByText("4 days after the project ends.").first()).toBeVisible();
    });
  });

  test("the same layout and CTA under both headings", async ({ page }) => {
    const outline = async (path: string) => {
      await page.goto(path, { waitUntil: "load" });
      await page.getByRole("radio", { name: "Unsure" }).first().check();
      return page.locator("main h2, main h3, main button, main a").allInnerTexts();
    };
    expect(await outline(PATHS[0])).toEqual(await outline(PATHS[1]));
  });

  test("keyboard only: choose a route, read the answer, reach the reminder and the waitlist; nothing is sent", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", "WebKit moves focus to links with Tab only with an OS option; the other engines cover this");
    await page.goto(PATHS[0], { waitUntil: "networkidle" });
    const sent = watchRequests(page);
    const radio = page.getByRole("group", { name: "Design tool (sample)" }).getByRole("radio", { name: "The provider" });
    await radio.focus();
    await page.keyboard.press("ArrowRight"); // Apple
    await page.keyboard.press("ArrowRight"); // Google Play
    await page.keyboard.press("ArrowRight"); // Unsure
    await expect(page.getByRole("heading", { name: "First find out who bills you" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Design tool (sample)" }).getByRole("radio", { name: "Unsure" })).toBeChecked();
    const reminder = page.getByRole("button", { name: "Download the calendar reminder" });
    for (let i = 0; i < 12 && !(await reminder.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(reminder).toBeFocused();
    const download = page.waitForEvent("download");
    await page.keyboard.press("Enter");
    const file = await download;
    expect(file.suggestedFilename()).toBe("renewal-check.ics");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("main").getByRole("link", { name: "Join the waitlist" })).toBeFocused();
    // No calculation, choice or download made a request, and the address bar holds nothing.
    const origin = new URL(page.url()).origin;
    expect(sent.filter((r) => carriesData(r, origin)).map((r) => `${r.method} ${r.url.href}`)).toEqual([]);
    expect(new URL(page.url()).search).toBe("");
    expect(new URL(page.url()).hash).toBe("");
  });

  test("a reminder without joining anything: one event, neutral, no amounts or names", async ({ page }) => {
    await page.goto(PATHS[1], { waitUntil: "load" });
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download the calendar reminder" }).click();
    const file = await download;
    const path = await file.path();
    const text = (await import("node:fs")).readFileSync(path, "utf8");
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(text).toContain("SUMMARY:Check what renews next");
    expect(text).not.toMatch(/\$|₹|sample|Design tool|File storage|Client website/);
    // The site's nav and footer always offer the waitlist; the preview's own offer waits for an answer.
    await expect(page.getByRole("main").getByRole("link", { name: "Join the waitlist" })).toHaveCount(0);
  });

  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]] as const) {
    test(`${width}px wide: nothing wider than the screen, with an answer open`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto(PATHS[1], { waitUntil: "load" });
      await page.getByRole("group", { name: "File storage (sample)" }).getByRole("radio", { name: "Google Play" }).check();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
