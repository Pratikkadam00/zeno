import { describe, expect, it } from "vitest";
import { guideDescription } from "./guides";
import { findServiceBySlug, isGeneralCancelGuide } from "@zeno/service-catalog";

describe("provider-specific search descriptions", () => {
  it.each([
    ["down-dog-yoga", "Auto Renew", "Membership"],
    ["zapier", "switching to Free", "extra task charges"],
    ["geforce-now", "NVIDIA", "Switch to Free"],
    ["notability-plus", "Apple", "expiry date"],
    ["clue-plus", "Paddle", "your data"],
    ["simplifi-by-quicken", "Cancel Renewal", "refund"]
  ])("%s gives the billing route only for a researched guide", (slug, route, outcome) => {
    const service = findServiceBySlug(slug)!;
    const general = isGeneralCancelGuide(service.name, service.cancellationGuideSteps);
    expect(general).toBe(false);
    const text = guideDescription(service.name, "medium", general);
    expect(text).toContain(route);
    expect(text).toContain(outcome);
    expect(text.length).toBeGreaterThanOrEqual(140);
    expect(text.length).toBeLessThanOrEqual(160);
    expect(guideDescription(service.name, "medium", true)).toMatch(/^General steps/);
  });
});
