import { describe, expect, it } from "vitest";
import { projectHandoffReview } from "./project-handoff";

// Fictional cases only (C08): no interview results exist yet.
const plan = (over: Partial<Parameters<typeof projectHandoffReview>[0]> = {}) => ({
  status: "active" as const,
  nextRenewalDate: "2027-04-14T00:00:00.000Z",
  project: { client: "Client A (sample)", endDate: "2027-04-10", reimbursable: true },
  ...over
});

describe("projectHandoffReview", () => {
  it("a tool that renews four days after handoff is flagged, with the gap", () => {
    expect(projectHandoffReview(plan())).toEqual({ kind: "after", days: 4, message: "Next renewal falls after the project ends." });
  });

  it("equal dates get review wording, never 'after'", () => {
    const review = projectHandoffReview(plan({ nextRenewalDate: "2027-04-10T23:30:00.000Z" }));
    expect(review).toMatchObject({ kind: "same_day" });
    expect(review!.message).not.toMatch(/after/);
    expect(review!.message).toMatch(/on the day the project ends/);
  });

  it("the day is compared, not the hour: late on the last day is still the same day", () => {
    expect(projectHandoffReview(plan({ nextRenewalDate: "2027-04-10T00:00:00.000Z" }))?.kind).toBe("same_day");
    expect(projectHandoffReview(plan({ nextRenewalDate: "2027-04-11T00:00:00.000Z" }))).toMatchObject({ kind: "after", days: 1 });
  });

  it("a renewal before the project ends needs no review", () => {
    expect(projectHandoffReview(plan({ nextRenewalDate: "2027-04-09T00:00:00.000Z" }))).toBeNull();
  });

  it("a changed end date changes the answer", () => {
    const moved = { client: "Client A (sample)", endDate: "2027-05-01", reimbursable: true };
    expect(projectHandoffReview(plan({ project: moved }))).toBeNull();
  });

  it("reassigning the tool to a project that is still running removes the stale warning", () => {
    const clientB = { client: "Client B (sample)", endDate: "2027-09-30", reimbursable: false };
    expect(projectHandoffReview(plan({ project: clientB }))).toBeNull();
  });

  it("unknown dates are not guessed: no end date, no renewal date, or an unreadable one", () => {
    expect(projectHandoffReview(plan({ project: { client: "Client A (sample)", reimbursable: false } }))).toBeNull();
    expect(projectHandoffReview(plan({ nextRenewalDate: undefined }))).toBeNull();
    expect(projectHandoffReview(plan({ nextRenewalDate: "soon" }))).toBeNull();
    expect(projectHandoffReview(plan({ project: { client: "Client A (sample)", endDate: "10/04/2027", reimbursable: false } }))).toBeNull();
    expect(projectHandoffReview(plan({ project: { client: "Client A (sample)", endDate: "2027-02-30x", reimbursable: false } }))).toBeNull();
  });

  it("a personal plan (no client) and shared overhead are never candidates", () => {
    expect(projectHandoffReview(plan({ project: undefined }))).toBeNull();
  });

  it.each(["paused", "cancelled", "pending", "attention"] as const)("a %s plan is not flagged", (status) => {
    expect(projectHandoffReview(plan({ status }))).toBeNull();
  });

  it("a reimbursable flag changes nothing here: it does not show that reimbursement happened", () => {
    const a = projectHandoffReview(plan());
    const b = projectHandoffReview(plan({ project: { client: "Client A (sample)", endDate: "2027-04-10", reimbursable: false } }));
    expect(a).toEqual(b);
  });
});
