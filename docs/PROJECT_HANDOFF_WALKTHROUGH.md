# Project handoff: sample walkthrough (C08)

Status, 2026-12-22: **waiting for the pilot.** No interview results exist
(`Zeno-pilot-log.csv` holds its header row only), so nothing new was built for agencies.
This page is a walkthrough with fictional data, plus what the app already does and what is
deliberately not built.

## The sample

- A project for "Client A (sample)" ends on **10 April**.
- "Design tool (sample)", $20.00 a month, renews on **14 April**: four days after handoff.
- "File storage (sample)", ₹1,200.00 a year, also renews on 14 April.
- The design tool is still needed for "Client B (sample)", whose project runs to September.

## What a person can do in the app today

1. Open the plan, choose **Add client details**, and enter the client, the project end date
   and whether the cost is reimbursable.
2. The plan's page then shows **"Next renewal falls after the project ends."** For a renewal
   on the project's last day it says **"Next renewal is on the day the project ends. Check
   whether you still need it."** (new in C08: equal dates no longer go unmentioned, and are
   never called "after").
3. **Reassign:** edit the client details to Client B and its end date. The warning goes,
   because the renewal now falls inside a running project.
4. **Export client CSV** asks first, says how many plans are included, and shares only that
   client's rows. Notes, other clients and personal plans are left out, and a name that
   looks like a spreadsheet formula is exported as text.
5. A paused or cancelled plan is never flagged. A plan with no end date or no renewal date
   is never flagged: an unknown date is not guessed.

## What the rule is (tested with fictional cases)

`apps/mobile/src/utils/project-handoff.ts`, 13 tests: four days after; same day; the day
compared, not the hour; before the end; a changed end date; reassignment; unknown and
impossible dates (30 February); personal plans; paused, cancelled, pending and
still-charging plans; and that a reimbursable flag does not show reimbursement happened.
`clientExport` has 7 tests for isolation, notes, currencies, formula text, exact client
match and the empty client.

## Not built, on purpose

- A handoff list across plans with **Keep, Review later, Reassign, Check reimbursement,
  Open guide** buttons, dismissal, and coming back at the next cycle.
- Anything automatic: no cancellation, invoice or message is ever sent.
- Client names in reminders or on the lock screen. Reminders use the plan's name only, and
  the lock cover hides every screen.

## What the pilot has to show before more is built

Ask people who pay for client tools themselves (see the master plan's interview guide):

1. When a project ended, did a tool for it renew afterwards? What did it cost?
2. How do they track which tool belongs to which client today?
3. Would a list at handoff change what they do, or do they already know?
4. Do they bill tools back, and what do they need to show the client?

Build the handoff list only if several people describe the same problem unprompted and
would use the list at handoff. Record answers as counts in the pilot log, with consent.
