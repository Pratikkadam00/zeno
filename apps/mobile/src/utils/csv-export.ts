import type { Subscription } from "@zeno/shared";

// Subscription names can originate from bank-statement CSVs or billing-email
// text a user never typed themselves. A merchant string like
// `=HYPERLINK("http://evil","x")` survives discovery parsing verbatim and,
// without this guard, would be evaluated as a live formula the moment a CSV
// export is opened in Excel/Sheets — classic CSV/formula injection. Prefixing
// with an apostrophe forces spreadsheet apps to render it as literal text.
export function csvSafeCell(value: string): string {
  const guarded = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${guarded.replace(/"/g, '""')}"`;
}

// One exact client tag per export. Never include private notes or other clients.
export function clientExport(subscriptions: Subscription[], client: string) {
  const rows = subscriptions.filter(s => client && s.project?.client === client);
  const csv = [
    "client,service,amount,currency,billingCycle,nextRenewalDate,status,projectEnd,reimbursable",
    ...rows.map(s => [
      csvSafeCell(client), csvSafeCell(s.name), (s.price.amountMinor / 100).toFixed(2),
      s.price.currency, s.billingCycle, s.nextRenewalDate?.slice(0, 10) ?? "", s.status,
      s.project?.endDate ?? "", s.project?.reimbursable ? "yes" : "no"
    ].join(","))
  ].join("\n");
  return { count: rows.length, csv };
}
