# Revenue protection: what is tested, and with what kind of evidence (C09)

Status, 2026-12-22. Every row below is tested **with fakes only**: a faked store SDK in
the app, a faked RevenueCat and Razorpay on the server. No row has sandbox or live
evidence yet, because no store products exist (owner items P3, P6 and the Razorpay test
keys). Nothing in payments or promotions was configured or changed for this work.

| Evidence | Meaning | Have it? |
|---|---|---|
| Fakes | Unit and screen tests with a faked store | Yes, all rows |
| Sandbox | A test purchase with a store tester account or Razorpay test keys | **No** |
| Live | A real charge in production | **No** |

## Scenarios

| Scenario | What the tests hold | Where |
|---|---|---|
| Free | No entitlement and no product is Free | `revenueCat.test.ts`, `billing.test.ts` |
| Pro, Family, Lifetime | Each is read from the store's record; Family outranks Pro; a one-time Lifetime purchase never expires | `revenueCat.test.ts`, `billing.test.ts` |
| Restore | Restores the plan; a missing store connection cannot downgrade it; works when nothing is for sale | `revenueCat.flows.test.ts`, `paywall.rntest.tsx` |
| Expired access | An ended entitlement is Free on the server, even inside the cache window; the server's answer overrides an app that still claims Pro; the free limit returns before anything more is added | `billing.test.ts`, `revenueCat.flows.test.ts`, `discover.rntest.tsx` |
| Delayed activation | Checkout done but access not here: "Access pending" with Restore, not the buy buttons, also after reopening; a pending Family purchase is not satisfied by Pro | `paywall.rntest.tsx`, `access-pending.test.ts` |
| Duplicate purchase callback | The same store event delivered three times grants one plan; Razorpay's second delivery is acknowledged without a second grant; the buy buttons lock while a purchase runs | `app.test.ts` (C09), `billing-razorpay.route.test.ts`, `paywall.rntest.tsx` |
| Refund | The store's record without the entitlement is Free; a Razorpay refund revokes the grant of that payment only, and an unrecorded refund is not acknowledged | `app.test.ts` (C09), `billing-razorpay.persistence.test.ts`, `billing-razorpay.route-failure.test.ts` |
| Cancellation | Cancelled at the store but paid through keeps access until it ends | `app.test.ts` (C09) |
| A forged upgrade | A webhook claiming Family grants nothing: only the store's record is read | `app.test.ts` (C09, F85) |
| Offline recovery | With the server unreachable the app keeps the store's own view; a failed lookup is never cached as a grant | `revenueCat.flows.test.ts`, `billing.test.ts` |
| No store to buy from | The paywall locks checkout and says nothing can be charged (new, below) | `paywall.rntest.tsx` |
| Prices | Live store prices as the store wrote them, localized ones untouched; the website sells only what is priced and shows no placeholder | `paywall.rntest.tsx`, `billing-razorpay.order.test.ts` |

## The free plan stays as advertised

Ten subscriptions, corrections, reminders and cancellation guides are free. Tested on the
import screen (`discover.rntest.tsx`, C09):

- **12 found, 10 free slots:** all 12 stay listed, nothing is added until the person
  chooses, and exactly the 10 chosen are added, once each.
- **12 found, two slots left:** going to the paywall and coming back still on Free loses
  nothing and adds nothing.
- **Plan changes to Pro on that screen:** the limit goes and all 12 are added once.
- **Access ends on that screen:** the limit returns before anything is added.

## Fixed in C09: an unconfigured build promised checkout

With no store set up (every build so far), the paywall showed the planned prices with
"Subscribe for $29.99/yr" and "Charged today · cancel anytime", and failed only after the
tap. Now, when the store returns no product at all or cannot be reached, the buy and
Family buttons are disabled and read "Not available yet", and the screen says: purchases
are not available, nothing can be charged, the prices shown are planned and not store
prices, Zeno Free keeps working, and Restore is there for anyone who already paid.

## Counting paying customers

Only **verified positive production charges** in the stores' and Razorpay's own records
count toward the first ten paying customers. Refunds are tracked separately. No product
event is used for this (see `docs/MEASUREMENT.md`).

## Decisions that stay with the owner

- Prices, trials and any promotion: none were changed.
- A recurring client report as a paid benefit: compare it in interviews first. Nothing
  unfinished is sold, and no new tier is designed before repeated use and a clear buyer.
- Sandbox evidence needs the Play products and RevenueCat (P6) and the Razorpay test keys.
