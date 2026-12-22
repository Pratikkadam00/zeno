import { describe, expect, it } from "vitest";
import { alertsOf, annotation, evaluate } from "./zap-gate.mjs";

// The shape of ZAP's traditional-json report (zap-extensions:
// addOns/reports/.../traditional-json/report.json): strings throughout.
const alert = (over: Record<string, unknown> = {}) => ({
  pluginid: "10038",
  alertRef: "10038-1",
  alert: "Content Security Policy (CSP) Header Not Set",
  name: "Content Security Policy (CSP) Header Not Set",
  riskcode: "2",
  confidence: "3",
  riskdesc: "Medium (High)",
  instances: [{ uri: "http://127.0.0.1:3100/", method: "GET" }, { uri: "http://127.0.0.1:3100/", method: "GET" }],
  ...over
});
const report = (alerts: unknown[], extra: Record<string, unknown> = {}) => ({
  "@programName": "ZAP",
  "@version": "2.17.0",
  site: [{ "@name": "http://127.0.0.1:3100", "@host": "127.0.0.1", "@port": "3100", "@ssl": "false", alerts }],
  ...extra
});
const none = { accepted: [] };
const today = new Date("2026-10-03T00:00:00Z");

describe("alertsOf", () => {
  it("flattens each alert with its site, rule, risk, confidence and distinct URIs", () => {
    expect(alertsOf(report([alert()]))).toEqual([
      {
        site: "http://127.0.0.1:3100",
        pluginId: "10038",
        alertRef: "10038-1",
        name: "Content Security Policy (CSP) Header Not Set",
        risk: 2,
        confidence: 3,
        uris: ["http://127.0.0.1:3100/"]
      }
    ]);
  });

  it("an empty or odd report has no alerts", () => {
    expect(alertsOf({})).toEqual([]);
    expect(alertsOf(null)).toEqual([]);
    expect(alertsOf(report([]))).toEqual([]);
  });
});

describe("evaluate", () => {
  it("passes Informational and Low alerts (printed, not blocking)", () => {
    const result = evaluate([{ target: "website", report: report([alert({ riskcode: "0" }), alert({ riskcode: "1", pluginid: "10021" })]) }], none, today);
    expect(result.ok).toBe(true);
    expect(result.alerts.map((a) => a.blocking)).toEqual([false, false]);
  });

  it("fails a Medium and a High alert, naming target, rule and where", () => {
    const result = evaluate([{ target: "website", report: report([alert(), alert({ riskcode: "3", pluginid: "40012", alertRef: "40012", name: "Cross Site Scripting (Reflected)" })]) }], none, today);
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([
      'website: Medium "Content Security Policy (CSP) Header Not Set" (ZAP alert 10038-1) at http://127.0.0.1:3100/',
      'website: High "Cross Site Scripting (Reflected)" (ZAP alert 40012) at http://127.0.0.1:3100/'
    ]);
  });

  it("doesn't block an alert ZAP itself marked a false positive (confidence 0)", () => {
    const result = evaluate([{ target: "website", report: report([alert({ confidence: "0" })]) }], none, today);
    expect(result.ok).toBe(true);
    expect(result.alerts[0]).toMatchObject({ falsePositive: true, blocking: false });
  });

  it("passes an accepted alert only for its own target and alertRef, and only until it expires", () => {
    const accepted = { accepted: [{ target: "website", alertRef: "10038-1", reason: "why", expires: "2026-12-31" }] };
    expect(evaluate([{ target: "website", report: report([alert()]) }], accepted, today).ok).toBe(true);
    expect(evaluate([{ target: "api", report: report([alert()]) }], accepted, today).ok).toBe(false);
    expect(evaluate([{ target: "website", report: report([alert({ alertRef: "10038-2" })]) }], accepted, today).ok).toBe(false);
    const expired = evaluate([{ target: "website", report: report([alert()]) }], accepted, new Date("2027-01-01T00:00:00Z"));
    expect(expired.ok).toBe(false);
    expect(expired.problems[0]).toMatch(/EXPIRED on 2026-12-31/);
  });

  it("accepting one CSP problem (10055-6, style-src) doesn't pass another from the same rule (10055-5, script-src)", () => {
    const accepted = { accepted: [{ target: "website", alertRef: "10055-6", reason: "why", expires: "2026-12-31" }] };
    const csp = (ref: string, name: string) => alert({ pluginid: "10055", alertRef: ref, name });
    expect(evaluate([{ target: "website", report: report([csp("10055-6", "CSP: style-src unsafe-inline")]) }], accepted, today).ok).toBe(true);
    const script = evaluate([{ target: "website", report: report([csp("10055-5", "CSP: script-src unsafe-inline")]) }], accepted, today);
    expect(script.ok).toBe(false);
    expect(script.problems[0]).toMatch(/10055-5/);
  });

  it("an acceptance with paths covers the alert only on those pages (a false positive on one page can't hide the rule elsewhere)", () => {
    const pii = (uris: string[]) => alert({ pluginid: "10062", alertRef: "10062", name: "PII Disclosure", riskcode: "3", instances: uris.map((uri) => ({ uri, method: "GET" })) });
    const accepted = { accepted: [{ target: "website", alertRef: "10062", reason: "x", expires: "2027-01-01", paths: ["/cancel/rise-sleep"] }] };
    const on = (uris: string[]) => evaluate([{ target: "website", report: report([pii(uris)]) }], accepted, today);
    expect(on(["http://127.0.0.1:3100/cancel/rise-sleep"]).ok).toBe(true);
    expect(on(["http://127.0.0.1:3100/cancel/rise-sleep?x=1"]).ok).toBe(true);
    expect(on(["http://127.0.0.1:3100/cancel/rise-sleep", "http://127.0.0.1:3100/cancel/netflix"]).ok).toBe(false);
    expect(on(["http://127.0.0.1:3100/cancel/netflix"]).ok).toBe(false);
    expect(on([]).ok).toBe(false);
  });

  it("fails a scan ZAP stopped early, and a report with nothing scanned", () => {
    const stopped = evaluate([{ target: "api", report: report([], { stoppingInsight: { level: "High", reason: "stop", description: "Too many errors" } }) }], none, today);
    expect(stopped.ok).toBe(false);
    expect(stopped.problems).toEqual(["api: ZAP stopped the scan early (stop)"]);
    const empty = evaluate([{ target: "api", report: { site: [] } }], none, today);
    expect(empty.problems).toEqual(["api: the report has no site in it (nothing was scanned)"]);
  });

  it("judges several reports together", () => {
    const result = evaluate(
      [
        { target: "website", report: report([alert({ riskcode: "1" })]) },
        { target: "api-services", report: report([alert()]) }
      ],
      none,
      today
    );
    expect(result.ok).toBe(false);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatch(/^api-services: Medium/);
  });
});

describe("annotation", () => {
  it("an error for a blocking alert, a warning for Low, a notice for Informational, with escaping", () => {
    const [blocking] = evaluate([{ target: "website", report: report([alert({ name: "50%\nbad" })]) }], none, today).alerts;
    expect(annotation(blocking!)).toBe("::error title=ZAP Medium: 50%25%0Abad::website: alert 10038-1 at http://127.0.0.1:3100/");
    const [low] = evaluate([{ target: "website", report: report([alert({ riskcode: "1" })]) }], none, today).alerts;
    expect(annotation(low!)).toMatch(/^::warning title=ZAP Low/);
    const [info] = evaluate([{ target: "website", report: report([alert({ riskcode: "0", instances: [] })]) }], none, today).alerts;
    expect(annotation(info!)).toBe("::notice title=ZAP Informational: Content Security Policy (CSP) Header Not Set::website: alert 10038-1");
  });

  it("marks false positives and accepted alerts, and counts URIs past three", () => {
    const uris = ["/a", "/b", "/c", "/d", "/e"].map((p) => ({ uri: `http://h${p}` }));
    const [fp] = evaluate([{ target: "website", report: report([alert({ confidence: "0", instances: uris })]) }], none, today).alerts;
    expect(annotation(fp!)).toBe("::warning title=ZAP Medium: Content Security Policy (CSP) Header Not Set::website: alert 10038-1 [ZAP: false positive] at http://h/a, http://h/b, http://h/c (+2 more)");
    const accepted = { accepted: [{ target: "website", alertRef: "10038-1", reason: "r", expires: "2026-12-31" }] };
    const [acc] = evaluate([{ target: "website", report: report([alert()]) }], accepted, today).alerts;
    expect(annotation(acc!)).toMatch(/\[accepted: \.zap-accepted\.json\]/);
  });
});
