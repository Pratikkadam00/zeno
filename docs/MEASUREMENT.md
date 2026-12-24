# Measurement: what Zeno counts, and what the counts mean

Status: C07, 2026-12-22. This page is the readable form of
`packages/shared/src/measurement/event-dictionary.ts`. A test fails if an event or
label is in one and not the other.

**Nothing new is collected by this change.** The four events below were already sent.
The "proposed" events are defined so their meaning is agreed first; the code refuses to
send them until the owner has reviewed the privacy disclosure and scope (see the end).

## The rules

1. An event is a name and, where listed, one label from a fixed list. There is no
   free-text field, so no service name, price, billing date, email, receipt, client
   detail, note or URL can be sent.
2. No device, install, session or account id, and no fingerprint to stand in for one.
   The app sends no sign-in header with an event, even when signed in.
3. So the counts are **events, not people**. They cannot say how many people did
   something, whether someone came back, or who paid.
4. Questions about the same person over time (retention, repeat use, a customer's
   path to paying) are answered from **consented pilot records**, until a
   privacy-reviewed alternative exists.
5. A failed or blocked count never stops a save, a reminder, a deletion or a
   purchase. With product events switched off for a build
   (`EXPO_PUBLIC_PRODUCT_EVENTS=off`), nothing is sent.

## Collected today

| Event | Labels | What one count means | What it does not establish |
|---|---|---|---|
| `import_completed` | `csv`, `email` | An import finished and at least one plan was added, by source. | How many people imported, how many plans were added, or that the plans are correct. |
| `share_card_generated` | `found_money`, `wrapped_summary`, `wrapped_total`, `wrapped_most_expensive`, `wrapped_top_category`, `wrapped_busiest_month`, `budget_streak` | A share card was made on the device (the share sheet was opened). | That anything was sent, seen by anyone, or brought a new person. A share preview is not a referral. |
| `free_cap_hit` | none | The free plan's limit stopped an add or an import. | Intent to pay, or how many people reached the limit (one person can reach it many times). |
| `paywall_access_activated` | `zeno_pro_monthly`, `zeno_pro_annual`, `zeno_pro_lifetime_v2`, `zeno_family_monthly` | The store reported paid access as active on a device, by product. | That money was collected or kept. Sandbox purchases, trials, restores on a second device and later refunds all appear here. Paid reconciliation uses the stores' own records, separately. |

Accepted from old app builds only, and never added to the row above:

| Event | Labels | What one count means | What it does not establish |
|---|---|---|---|
| `paywall_purchase_completed` | `zeno_pro_monthly`, `zeno_pro_annual`, `zeno_pro_lifetime_v2`, `zeno_family_monthly` | An older build reported a finished checkout, by product. | Active access or collected money. Never summed with paywall_access_activated. |

## Proposed, not collected

| Event | Labels | What one count means | What it does not establish |
|---|---|---|---|
| `reminders_choice` | `turned_on`, `declined` | A person answered the reminder question after saving a plan, by answer. | That a reminder was delivered. "declined" is a deliberate choice, not a failed setup. |
| `reminder_setup_failed` | `os_permission_denied`, `os_permission_blocked`, `schedule_error` | Reminders were wanted but could not be set up, by cause. | A choice to go without reminders (that is reminders_choice: declined). |
| `reminder_scheduled` | none | The device accepted a reminder into its schedule. | That the reminder was shown, seen or acted on. A reminder scheduled is not a delivered reminder. |
| `manual_entry_saved` | `catalogue`, `custom` | A plan was saved from the add screen, by how its service was chosen. | Which service, what it costs, or when it renews. |
| `cancellation_marked` | none | A person told Zeno they cancelled a plan. | That the provider cancelled it or that charges stopped. |

Proposed context fields, also not sent: `platform` (`android`, `ios`, `web`), `channel`
(`organic_search`, `direct`, `community`, `referral`, `unknown`) and `release` (a plain
version number such as `1.0.0`).

## Four distinctions the counts are easy to misread across

- **Turned off is not failed.** Choosing "Continue without reminders" is
  `reminders_choice: declined`. A refused or blocked phone permission is
  `reminder_setup_failed`. They are never added together.
- **Scheduled is not delivered.** `reminder_scheduled` means the phone accepted the
  reminder. Whether it was shown or seen is not known from a count.
- **A share preview is not a referral.** `share_card_generated` means the share sheet
  opened. It does not show that anything was sent or that anyone joined.
- **Paid access is not collected money.** `paywall_access_activated` includes sandbox
  purchases, trials, restores and purchases later refunded.

## Money is reconciled separately

The first ten paying customers are counted from **verified positive production charges**
in the stores' and Razorpay's own records, with refunds tracked separately. No product
event is used for revenue, and no event is added to a revenue figure.

## Duplicates

The server cannot remove duplicates, because it is given nothing to match on. The app
can: an event may carry a local occurrence key (for example one import), which is never
sent, and the same occurrence is counted once per app session.

## Before any proposed event is switched on (owner)

1. Decide which proposed events are worth having, one at a time.
2. Update the privacy policy's list of product events (it says four today) and have the
   wording reviewed.
3. Move the event from `proposed` to `collected` in the dictionary and add it to the
   server's list. The tests then require the policy, the server and the app to agree.
