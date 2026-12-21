// @vitest-environment jsdom
// cspell:words VCALENDAR VEVENT PRODID CALSCALE DTSTAMP DTSTART DTEND (iCalendar, RFC 5545)
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RenewalCheck } from "./RenewalCheck";

// C06: the preview's behaviour. Fixed "today" (21 Dec 2026, local), so the
// sample year is 2027. fetch, sendBeacon and XHR are watched: a calculation
// must send nothing anywhere.

const fetchSpy = vi.fn();
const beaconSpy = vi.fn();
const xhrOpen = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 12));
  vi.stubGlobal("fetch", fetchSpy);
  Object.defineProperty(navigator, "sendBeacon", { value: beaconSpy, configurable: true });
  vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(xhrOpen);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fetchSpy.mockReset();
  beaconSpy.mockReset();
  xhrOpen.mockReset();
});

const choose = (plan: string, route: string) =>
  fireEvent.click(within(screen.getByRole("group", { name: plan })).getByRole("radio", { name: route }));

function nothingSent() {
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(beaconSpy).not.toHaveBeenCalled();
  expect(xhrOpen).not.toHaveBeenCalled();
}

describe("C06 renewal check preview", () => {
  it("says it is sample data, and shows the four-day gap after the project in a future year", () => {
    render(<RenewalCheck />);
    expect(screen.getByRole("note").textContent).toBe(
      "Sample data. The project and both plans are fictional. Nothing you choose here leaves this page."
    );
    const timeline = screen.getByRole("region", { name: "What happens after the project" }).textContent ?? "";
    expect(timeline).toContain("10 April 2027The project ends.");
    expect(screen.getAllByText("4 days after the project ends.")).toHaveLength(2);
  });

  it("cash due is listed per currency with no total; monthly equivalents are labelled as averages", () => {
    render(<RenewalCheck />);
    expect(screen.getByRole("heading", { name: "Due on 14 April 2027" })).toBeTruthy();
    expect(screen.getByText("$20.00", { selector: "li" })).toBeTruthy();
    expect(screen.getByText("₹1,200.00", { selector: "li" })).toBeTruthy();
    expect(screen.getByText(/this preview uses no exchange rate/)).toBeTruthy();
    expect(screen.getByText(/an average of ₹1,200\.00 a year, not a charge/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/total/i);
  });

  it("each route, Unsure included, gives an answer before any waitlist offer; nothing is sent", () => {
    render(<RenewalCheck />);
    expect(screen.queryByRole("link", { name: "Join the waitlist" })).toBeNull();
    choose("Design tool (sample)", "Unsure");
    expect(screen.getByRole("heading", { name: "First find out who bills you" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Join the waitlist" }).getAttribute("href")).toBe("/#waitlist");
    choose("File storage (sample)", "Apple");
    expect(screen.getByRole("heading", { name: "Turn it off in your Apple subscriptions" })).toBeTruthy();
    choose("File storage (sample)", "Google Play");
    expect(screen.getByRole("heading", { name: "Cancel it in Google Play" })).toBeTruthy();
    choose("Design tool (sample)", "The provider");
    expect(screen.getByRole("heading", { name: "Cancel in the provider's own account" })).toBeTruthy();
    nothingSent();
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("");
  });

  it("the calendar reminder is made in the browser, works without choosing anything, and is the neutral one-event file", async () => {
    const blobs: Blob[] = [];
    const created = vi.fn((blob: Blob) => { blobs.push(blob); return "blob:local"; });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() }));
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicks.push(this); });
    render(<RenewalCheck />);
    fireEvent.click(screen.getByRole("button", { name: "Download the calendar reminder" }));
    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.download).toBe("renewal-check.ics");
    expect(clicks[0]!.getAttribute("href")).toBe("blob:local");
    // jsdom's Blob has no text(); read it the way a browser without it would.
    const text = await act(() => new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blobs[0]!);
    }));
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(text).toContain("DTSTART;VALUE=DATE:20270410");
    expect(text).toContain("SUMMARY:Check what renews next");
    expect(text).not.toMatch(/\$|₹|sample|Design tool|File storage/);
    expect(screen.getByText("Saved as renewal-check.ics. Open it to add it to your calendar.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Join the waitlist" })).toBeNull(); // a reminder needs no sign-up
    nothingSent();
  });

  it("every choice is a native radio in a named group, so the keyboard can reach and change it", () => {
    render(<RenewalCheck />);
    for (const plan of ["Design tool (sample)", "File storage (sample)"]) {
      const radios = within(screen.getByRole("group", { name: plan })).getAllByRole("radio");
      expect(radios.map((r) => r.closest("label")?.textContent)).toEqual(["The provider", "Apple", "Google Play", "Unsure"]);
    }
  });
});
