import { afterEach, describe, expect, it, vi } from "vitest";

// C06: the preview page is gated, noindex, and absent from the sitemap.
const flag = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/preview-flag", () => ({ isPreviewEnabled: () => flag.on }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  }
}));

const page = await import("./page");
const params = (variant: string) => ({ params: Promise.resolve({ variant }) });

afterEach(() => {
  flag.on = false;
});

describe("/preview/renewal-check/[variant]", () => {
  it("is a 404 unless the preview flag is on", async () => {
    await expect(page.default(params("a"))).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("serves the two headings, same lead and content, and nothing else", async () => {
    flag.on = true;
    const a = await page.default(params("a"));
    const b = await page.default(params("b"));
    expect(a.props.title).toBe("See what renews next and who bills you.");
    expect(b.props.title).toBe("The project ended. What’s still renewing?");
    expect(a.props.lead).toBe(b.props.lead);
    expect(a.props.eyebrow).toBe("Preview · sample data");
    await expect(page.default(params("c"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(page.generateStaticParams()).toEqual([{ variant: "a" }, { variant: "b" }]);
    expect(page.dynamicParams).toBe(false);
  });

  it("is never indexed or followed", () => {
    expect(page.metadata.robots).toEqual({ index: false, follow: false });
  });

  it("is not in the sitemap", async () => {
    const { default: sitemap } = await import("../../../sitemap");
    const urls = (await sitemap()).map((entry) => entry.url);
    expect(urls.length).toBeGreaterThan(10);
    expect(urls.some((url) => url.includes("/preview"))).toBe(false);
  });
});
