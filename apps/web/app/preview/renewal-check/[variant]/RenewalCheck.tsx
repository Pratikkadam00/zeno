"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  ROUTE_ANSWERS,
  ROUTE_LABELS,
  buildReminderIcs,
  buildRenewalCheck,
  formatDay,
  formatMoney,
  monthlyEquivalentMinor,
  reminderDay,
  type BillingRoute,
  type RenewalCheck as Check
} from "@/lib/renewal-check";
import styles from "./renewal-check.module.css";

const ROUTES: BillingRoute[] = ["provider", "apple", "google_play", "unsure"];

// The visitor's local day, as a stable string: read in the browser only (null
// while rendering on the server, so the static HTML and hydration agree).
const noSubscription = () => () => {};
const localDayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const serverDayKey = () => null;

/**
 * C06: the worked example. Everything is computed here, in the browser, from
 * fictional sample data; nothing is fetched or sent. The dates depend on the
 * visitor's today, so they are computed after mount (the static HTML shows the
 * sample notice only, and hydration cannot disagree about "today").
 */
export function RenewalCheck() {
  const dayKey = useSyncExternalStore(noSubscription, localDayKey, serverDayKey);
  const check: Check | null = useMemo(() => (dayKey ? buildRenewalCheck(new Date()) : null), [dayKey]);
  const [routes, setRoutes] = useState<Partial<Record<string, BillingRoute>>>({});
  const [saved, setSaved] = useState(false);

  const answered = Object.keys(routes).length > 0;

  /** Made in the browser and saved by it: never uploaded or put in a URL. */
  function downloadReminder(current: Check) {
    const ics = buildReminderIcs(reminderDay(current), new Date(), `${crypto.randomUUID()}@renewal-check.zeno`);
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "renewal-check.ics";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setSaved(true);
  }

  return (
    <div className={styles.check}>
      <p className={styles.sample} role="note">
        <strong>Sample data.</strong> The project and both plans are fictional. Nothing you choose here leaves this page.
      </p>

      {check ? (
        <>
          <section aria-labelledby="timeline-heading">
            <h2 id="timeline-heading" className={styles.h2}>What happens after the project</h2>
            <ol className={styles.timeline}>
              <li>
                <span className={styles.when}>{formatDay(check.projectEnd)}</span>
                <span>The project ends.</span>
              </li>
              {check.renewals.map(({ tool, on, daysAfterProjectEnd }) => (
                <li key={tool.id}>
                  <span className={styles.when}>{formatDay(on)}</span>
                  <span>
                    {tool.name} renews: {formatMoney(tool.amountMinor, tool.currency)}, {tool.cycle === "monthly" ? "charged monthly" : "charged once a year"}.{" "}
                    <strong>{daysAfterProjectEnd} days after the project ends.</strong>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="due-heading">
            <h2 id="due-heading" className={styles.h2}>Cash due and monthly equivalents</h2>
            <div className={styles.columns}>
              <div>
                <h3 className={styles.h3}>Due on {formatDay(check.renewals[0]!.on)}</h3>
                <ul className={styles.figures}>
                  {check.dueByCurrency.map(({ currency, amountMinor }) => (
                    <li key={currency}>{formatMoney(amountMinor, currency)}</li>
                  ))}
                </ul>
                <p className={styles.note}>Shown separately: they are in different currencies, and this preview uses no exchange rate.</p>
              </div>
              <div>
                <h3 className={styles.h3}>Monthly equivalent</h3>
                <ul className={styles.figures}>
                  {check.renewals.map(({ tool }) => (
                    <li key={tool.id}>
                      {formatMoney(monthlyEquivalentMinor(tool), tool.currency)} a month
                      <span className={styles.note}>
                        {tool.cycle === "monthly" ? " (the charge itself)" : ` (an average of ${formatMoney(tool.amountMinor, tool.currency)} a year, not a charge)`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section aria-labelledby="routes-heading">
            <h2 id="routes-heading" className={styles.h2}>Who bills you for each plan?</h2>
            {check.renewals.map(({ tool }) => {
              const chosen = routes[tool.id];
              return (
                <fieldset key={tool.id} className={styles.fieldset}>
                  <legend className={styles.legend}>{tool.name}</legend>
                  <div className={styles.options}>
                    {ROUTES.map((route) => (
                      <label key={route} className={styles.option}>
                        <input
                          type="radio"
                          name={`route-${tool.id}`}
                          value={route}
                          checked={chosen === route}
                          onChange={() => setRoutes((current) => ({ ...current, [tool.id]: route }))}
                        />
                        {ROUTE_LABELS[route]}
                      </label>
                    ))}
                  </div>
                  <div aria-live="polite">
                    {chosen ? (
                      <div className={styles.answer}>
                        <h3 className={styles.h3}>{ROUTE_ANSWERS[chosen].title}</h3>
                        <ol>
                          {ROUTE_ANSWERS[chosen].steps.map((step) => <li key={step}>{step}</li>)}
                        </ol>
                      </div>
                    ) : null}
                  </div>
                </fieldset>
              );
            })}
          </section>

          <section aria-labelledby="reminder-heading">
            <h2 id="reminder-heading" className={styles.h2}>A reminder, without signing up</h2>
            <p>
              One all-day event, “Check what renews next”, on {formatDay(reminderDay(check))}: the day the project ends, before
              anything renews. It holds no amounts and no plan names.
            </p>
            <button type="button" className={styles.button} onClick={() => downloadReminder(check)}>
              Download the calendar reminder
            </button>
            <p aria-live="polite" className={styles.note}>
              {saved ? "Saved as renewal-check.ics. Open it to add it to your calendar." : ""}
            </p>
          </section>

          {answered ? (
            <section aria-labelledby="waitlist-heading" className={styles.cta}>
              <h2 id="waitlist-heading" className={styles.h2}>Want this for your real plans?</h2>
              <p>Zeno keeps your renewal dates and who bills you in one ledger, and can remind you before renewals.</p>
              <Link className={styles.button} href="/#waitlist">Join the waitlist</Link>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
