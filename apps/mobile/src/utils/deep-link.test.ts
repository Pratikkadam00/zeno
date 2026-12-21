import { describe, expect, it } from "vitest";
import { isAuthVerifyLink, isOnRoute, launchLinkTarget } from "./deep-link";

describe("isAuthVerifyLink", () => {
  it("matches the standalone custom-scheme parse (host=auth, path=verify)", () => {
    // zeno://auth/verify → new URL → hostname "auth", pathname "/verify"
    expect(isAuthVerifyLink("auth", "verify")).toBe(true);
  });

  it("matches the Expo Go dev parse (host=ip, path=auth/verify)", () => {
    expect(isAuthVerifyLink("192.168.1.5", "auth/verify")).toBe(true);
  });

  it("tolerates a leading slash on the path", () => {
    expect(isAuthVerifyLink("auth", "/verify")).toBe(true);
  });

  it("rejects a lookalike host so it can't be spoofed by suffix", () => {
    expect(isAuthVerifyLink("evilauth", "verify")).toBe(false);
  });

  it("rejects unrelated deep links", () => {
    expect(isAuthVerifyLink("dashboard", null)).toBe(false);
    expect(isAuthVerifyLink(null, "settings")).toBe(false);
    expect(isAuthVerifyLink("auth", "reset")).toBe(false);
    expect(isAuthVerifyLink(null, null)).toBe(false);
  });
});

describe("launchLinkTarget (F246)", () => {
  it("gives the in-app path a zeno link names", () => {
    expect(launchLinkTarget("zeno://subscription/add")).toBe("/subscription/add");
    expect(launchLinkTarget("zeno://settings")).toBe("/settings");
    expect(launchLinkTarget("ZENO://notifications/")).toBe("/notifications");
    expect(launchLinkTarget("zeno://subscription/sub_1-a.b")).toBe("/subscription/sub_1-a.b");
  });

  it("drops the query and the fragment", () => {
    expect(launchLinkTarget("zeno://settings?next=https://evil.example#x")).toBe("/settings");
  });

  it("nothing to open: no link, the root, another scheme", () => {
    for (const url of [null, undefined, "", "zeno://", "zeno:///", "https://zenoapp.in/settings", "exp://192.168.1.5/--/settings", "javascript:alert(1)"]) {
      expect([url, launchLinkTarget(url)]).toEqual([url, null]);
    }
  });

  it("leaves the sign-in link and the public screens to the layout", () => {
    expect(launchLinkTarget("zeno://auth/verify?token=abc")).toBeNull();
    expect(launchLinkTarget("zeno://login")).toBeNull();
  });

  it("refuses anything that is not a plain path", () => {
    for (const url of ["zeno://settings/../login", "zeno://./settings", "zeno://sub scription", "zeno://settings/%2e%2e", "zeno://a/<script>", "zeno://a\\b", "zeno://a/b/c/d/e/f/g", `zeno://${"a".repeat(3000)}`]) {
      expect([url, launchLinkTarget(url)]).toEqual([url, null]);
    }
  });
});

describe("isOnRoute", () => {
  it("matches the same route, ignoring groups, with a dynamic part standing for any value", () => {
    expect(isOnRoute(["subscription", "add"], "/subscription/add")).toBe(true);
    expect(isOnRoute(["subscription", "[id]"], "/subscription/abc")).toBe(true);
    expect(isOnRoute(["(tabs)", "dashboard"], "/dashboard")).toBe(true);
  });

  it("does not match another route or a different depth", () => {
    expect(isOnRoute(["(tabs)", "dashboard"], "/settings")).toBe(false);
    expect(isOnRoute([], "/settings")).toBe(false);
    expect(isOnRoute(["subscription", "add"], "/subscription")).toBe(false);
    expect(isOnRoute(["subscription", "cancel", "[id]"], "/subscription/add")).toBe(false);
  });
});
