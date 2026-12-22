// The store-review account (owner's decision, 2026-12-22): one fixed account
// for Google Play's and Apple's reviewers, who cannot read an inbox, pay or
// start a trial. Read from the environment (Render secrets) only. Its own
// module so the boot-time config check can read it without loading the auth
// routes and their signing keys.

// Off unless BOTH the address and a password of at least
// REVIEW_LOGIN_MIN_PASSWORD characters are set, in any environment.
export const REVIEW_LOGIN_MIN_PASSWORD = 24;

export function reviewLoginCredentials(env: NodeJS.ProcessEnv = process.env): { email: string; password: string } | null {
  const email = env.REVIEW_LOGIN_EMAIL?.trim().toLowerCase();
  const password = env.REVIEW_LOGIN_PASSWORD;
  if (!email || !email.includes("@") || !password || password.length < REVIEW_LOGIN_MIN_PASSWORD) {
    return null;
  }
  return { email, password };
}
