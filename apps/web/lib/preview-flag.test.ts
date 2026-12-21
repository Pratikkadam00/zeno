import { afterEach, describe, expect, it, vi } from "vitest";
import { isPreviewEnabled } from "./preview-flag";

// C06: /preview pages are served only by the dev server, or a build made with
// ZENO_PREVIEW=1. A production build without it returns 404 for them.
function flagUnder(nodeEnv: string, value?: string): boolean {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.stubEnv("ZENO_PREVIEW", value);
  return isPreviewEnabled();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("isPreviewEnabled", () => {
  it("is off in a production build by default, and under any other NODE_ENV but development", () => {
    expect(flagUnder("production")).toBe(false);
    expect(flagUnder("test")).toBe(false);
  });

  it("is on only with exactly ZENO_PREVIEW=1", () => {
    expect(flagUnder("production", "1")).toBe(true);
    for (const value of ["", "0", "true", "yes", " 1", "01"]) expect(flagUnder("production", value)).toBe(false);
  });

  it("is on for the dev server", () => {
    expect(flagUnder("development")).toBe(true);
  });
});
