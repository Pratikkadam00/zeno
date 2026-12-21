// True when a parsed deep link's trailing path segments are `auth/verify`.
//
// Robust across the two ways the magic link is parsed:
//   - standalone custom-scheme build: `zeno://auth/verify` → host "auth", path "verify"
//   - Expo Go dev: `exp://<ip>/--/auth/verify` → host "<ip>", path "auth/verify"
// Matching on the last two segments (not the whole path, and not a substring)
// means both forms match while a lookalike host like "evilauth" does not.
export function isAuthVerifyLink(hostname: string | null | undefined, path: string | null | undefined): boolean {
  const segments = `${hostname ?? ""}/${path ?? ""}`.split("/").filter(Boolean);
  if (segments.length < 2) return false;
  return segments[segments.length - 2] === "auth" && segments[segments.length - 1] === "verify";
}

const SAFE_SEGMENT = /^[A-Za-z0-9._~-]+$/;

// F246: the in-app path a `zeno://` link that STARTED the app points at, or
// null when there is nothing to open: no link, another scheme, the sign-in
// link (the layout verifies that one itself), the onboarding or sign-in
// screens, or anything that is not a plain path. The query string is dropped:
// no screen opened this way needs one, and it is the part a stranger controls.
export function launchLinkTarget(url: string | null | undefined): string | null {
  if (!url || url.length > 2048) return null;
  const match = /^zeno:\/\/([^?#]*)/i.exec(url);
  if (!match) return null;
  const segments = match[1]!.split("/").filter(Boolean);
  if (segments.length === 0 || segments.length > 6) return null;
  if (!segments.every((s) => SAFE_SEGMENT.test(s) && s !== "." && s !== "..")) return null;
  if (segments[0] === "login" || segments[0] === "auth") return null;
  return `/${segments.join("/")}`;
}

// True when the router is already on `target`. `segments` is expo-router's
// view of the current route, where a dynamic part reads "[id]" and groups
// read "(tabs)".
export function isOnRoute(segments: readonly string[], target: string): boolean {
  const current = segments.filter((s) => !(s.startsWith("(") && s.endsWith(")")));
  const wanted = target.split("/").filter(Boolean);
  if (current.length !== wanted.length) return false;
  return current.every((s, i) => s === wanted[i] || (s.startsWith("[") && s.endsWith("]")));
}
