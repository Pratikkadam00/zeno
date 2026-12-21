// Whether unpublished experiments under /preview are served (C06). Off in any
// production build unless ZENO_PREVIEW=1 is set where the site is BUILT (the
// pages are static). Always on for the dev server. Mirrors analytics-flag.ts:
// keyed on "development", not "not production", because `next build` keeps a
// pre-set NODE_ENV such as "test", and a server started that way serves real
// visitors. The pages are also noindex and never in the sitemap or any link.
export function isPreviewEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.ZENO_PREVIEW === "1";
}
