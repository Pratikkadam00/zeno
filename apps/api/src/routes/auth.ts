import { fail, ok } from "@zeno/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { createHash, createPublicKey, createSign, createVerify, generateKeyPairSync, randomBytes, randomInt, randomUUID, timingSafeEqual, type JsonWebKey } from "node:crypto";
import { z } from "zod";
import { fetchWithTimeout } from "../http";
import { reviewLoginCredentials } from "../review-login";
import { kvDelete, kvDeleteAwait, kvDeleteByValueField, kvPersist, kvPersistAwait, registerHydrator, type StoredEntry } from "../storage/pg";

const accessTokenTtlSeconds = 15 * 60;
const magicLinkTtlSeconds = 10 * 60;
const refreshTokenTtlSeconds = 30 * 24 * 60 * 60;
const issuer = process.env.JWT_ISSUER ?? "zeno-api";
const audience = process.env.JWT_AUDIENCE ?? "zeno-mobile";
const defaultMagicLinkRedirect = process.env.MAGIC_LINK_REDIRECT_URL ?? "zeno://auth/verify";

// RFC 5321's own limit — every .email() field in this file is bounded by it,
// matching the convention used everywhere else in the schema set (e.g.
// familyCreateSchema.ownerName.max(80)) instead of trusting the 1MB bodyLimit
// alone to keep oversized values out of normalizeEmail/hashToken/Resend calls.
const emailSchema = z.string().email().max(254);

export const magicLinkRequestSchema = z.object({
  email: emailSchema
});

export const magicLinkVerifySchema = z.object({
  token: z.string().min(32).optional(),
  email: emailSchema.optional(),
  code: z.string().min(6).max(12).optional()
}).refine((value) => Boolean(value.token) || Boolean(value.email && value.code), {
  message: "Provide either token or email and code."
});

export const legacyMagicLinkVerifySchema = z.object({
  email: emailSchema,
  code: z.string().min(6).max(12)
});

// OIDC nonce (finding F10): the app generates a random RAW nonce, gives the
// provider only SHA-256(raw) (hex), and sends the raw value here. The identity
// token must carry nonce === SHA-256(raw). Someone who intercepts or leaks the
// identity token cannot replay it: they would also need the raw nonce, which
// never left the app.
const nonceSchema = z.string().min(16).max(256);

// `email` is still ACCEPTED from older clients but never used (finding F23): the
// session email comes only from the verified identity token.
export const appleOAuthSchema = z.object({
  identityToken: z.string().min(10),
  nonce: nonceSchema,
  authorizationCode: z.string().min(4).optional(),
  email: emailSchema.optional(),
  // Never read after parsing (Apple's own name is used instead) — bounded for
  // hygiene, not because it's used downstream.
  fullName: z.string().min(1).max(160).optional()
});

// An ID token and its nonce, always, like Apple's. There used to be a second
// way in, an access token or server code taken as the account's identity when
// no ID token was sent, for development. The app never used it (it sends only
// the ID token and nonce), production refused it, and CodeQL flagged the shape:
// a value the caller chose decided whether verification ran at all
// (js/user-controlled-bypass, 2026-12-02). A client-sent email was never used
// (F23) and is still accepted, so an older client is not refused for it.
export const googleOAuthSchema = z.object({
  idToken: z.string().min(10),
  nonce: nonceSchema,
  email: emailSchema.optional()
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(32)
});

export const demoLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(8).max(128)
});

// The store-review account (owner's decision, 2026-12-22): Google Play's
// reviewers cannot read an inbox, start a trial or pay, and Play refuses to
// accept the "Sign in details" declaration unless the details give full
// access. One fixed account, configured only on the server (Render secrets),
// is the conventional answer. Unlike demo login it works in production, so it
// is deliberately narrow: one address, a long password, the per-IP limit of
// the other sign-in routes, and the per-address wrong-guess budget (F80).
export const reviewLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(256)
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(32).optional()
});

type MagicLinkRecord = {
  accountId: string;
  email: string;
  tokenHash: string;
  code: string;
  expiresAt: number;
  // Optional so a record persisted before this field existed still hydrates
  // safely (treated as 0 wrong attempts so far).
  wrongAttempts?: number;
};

type RefreshRecord = {
  accountId: string;
  email: string;
  provider: AuthProvider;
  expiresAt: number;
  rotatedAt: number | null;
};

type AuthProvider = "magic_link" | "apple" | "google" | "demo" | "review";

type AuthSession = {
  accountId: string;
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  refreshExpiresInSeconds: number;
  tokenType: "Bearer";
};

type MagicLinkResponse = {
  delivered: true;
  channel: "resend" | "dev_log";
  expiresInSeconds: number;
  devCode?: string;
  devLink?: string;
};

type VerifiedIdentity = {
  subject: string;
  email: string | null;
};

type JwtHeader = {
  alg?: string;
  kid?: string;
};

type JwtPayload = {
  aud?: string | string[];
  email?: string;
  exp?: number;
  iat?: number;
  iss?: string;
  nbf?: number;
  nonce?: string;
  sub?: string;
};

type JwksResponse = {
  keys: JsonWebKey[];
};

const magicLinksByHash = new Map<string, MagicLinkRecord>();
const legacyCodesByEmail = new Map<string, MagicLinkRecord>();
const refreshSessionsByHash = new Map<string, RefreshRecord>();
// Account-level revocation cut-off (finding F76). Access tokens are stateless
// RS256 JWTs valid for 15 minutes, so deleting an account used to leave every
// already-issued token working: a deleted account could still push sync data
// and create households, re-creating rows after "deleted". Account deletion
// now records the second it happened; any token for that account issued at or
// before it is rejected, on every instance and across restarts (persisted).
// Keyed by a SHA-256 of the account id, holding only a timestamp, so the record
// is not itself a row of the deleted user. Swept once every older token has
// expired (accessTokenTtlSeconds later).
const accountRevokedAtSeconds = new Map<string, number>();

function revocationKey(accountId: string): string {
  return createHash("sha256").update(accountId).digest("hex");
}

// Finding F80. The 5-guess cap on a code (maxLegacyCodeAttempts) is per CODE,
// and every new request sends a new code with a fresh cap: knowing only an
// address, a caller could request 5 codes per 15 minutes (the per-recipient
// send cap) and guess 25 times, about 2,400 guesses a day from one IP, roughly
// a 0.24% chance a day of signing in as that account. This budget counts wrong
// codes per ADDRESS across every code sent to it; once spent, no code for that
// address is accepted, not even the right one, until its window ends.
// Persisted, so a restart (the free tier spins down when idle) does not refill
// it; keyed by a hash of the address. Links (256-bit tokens) are unaffected,
// and no current client signs in by code.
const CODE_FAILURE_WINDOW_MS = 24 * 60 * 60 * 1000;
const CODE_FAILURE_MAX = 10;
type CodeFailures = { accountId: string; count: number; reset: number };
const codeFailuresByAddress = new Map<string, CodeFailures>();

function codeFailureKey(email: string): string {
  return createHash("sha256").update(email).digest("hex");
}

function codeBudgetSpent(email: string): boolean {
  const entry = codeFailuresByAddress.get(codeFailureKey(email));
  return entry !== undefined && entry.reset > Date.now() && entry.count >= CODE_FAILURE_MAX;
}

function recordWrongCode(email: string, accountId: string): void {
  const key = codeFailureKey(email);
  const now = Date.now();
  const entry = codeFailuresByAddress.get(key);
  const next: CodeFailures = !entry || entry.reset <= now
    ? { accountId, count: 1, reset: now + CODE_FAILURE_WINDOW_MS }
    : { ...entry, count: entry.count + 1 };
  codeFailuresByAddress.set(key, next);
  kvPersist("auth_code_fail", key, next);
}
const jwksCache = new Map<string, { expiresAt: number; keys: JsonWebKey[] }>();
const keyPair = loadSigningKeys();
// Key rotation (P8, docs/RUNBOOKS.md): while JWT_PUBLIC_KEY_PREVIOUS is set, a
// token signed by the previous key still verifies, so swapping the signing key
// doesn't refuse every access token already out (they live 15 minutes). Remove
// it 15 minutes after the swap. Signing always uses the current key.
const previousPublicKey = normalizePem(process.env.JWT_PUBLIC_KEY_PREVIOUS);

// Replay persisted auth state on boot so a deploy/restart doesn't log everyone
// out (refresh sessions) or invalidate a magic link mid-flight. Expired records
// are dropped rather than resurrected, and their rows deleted (finding F81):
// the sweep only walks memory, so a record that expired while the process was
// down (the free tier sleeps when idle) used to stay in Postgres for good,
// holding the address it was sent to. No-op without DATABASE_URL.
registerHydrator("auth_refresh", (entries: StoredEntry[]) => {
  const now = Date.now();
  for (const { key, value } of entries) {
    const record = value as RefreshRecord;
    if (record.expiresAt > now) refreshSessionsByHash.set(key, record);
    else kvDelete("auth_refresh", key);
  }
});
registerHydrator("auth_magic", (entries: StoredEntry[]) => {
  const now = Date.now();
  for (const { key, value } of entries) {
    const record = value as MagicLinkRecord;
    if (record.expiresAt > now) magicLinksByHash.set(key, record);
    else kvDelete("auth_magic", key);
  }
});
registerHydrator("auth_revoked", (entries: StoredEntry[]) => {
  for (const { key, value } of entries) {
    const at = (value as { revokedAtSeconds?: unknown }).revokedAtSeconds;
    if (typeof at === "number") accountRevokedAtSeconds.set(key, at);
  }
});
registerHydrator("auth_legacy", (entries: StoredEntry[]) => {
  const now = Date.now();
  for (const { key, value } of entries) {
    const record = value as MagicLinkRecord;
    if (record.expiresAt > now) legacyCodesByEmail.set(key, record);
    else kvDelete("auth_legacy", key);
  }
});
registerHydrator("auth_code_fail", (entries: StoredEntry[]) => {
  const now = Date.now();
  for (const { key, value } of entries) {
    const entry = value as CodeFailures;
    if (entry.reset > now) codeFailuresByAddress.set(key, entry);
    else kvDelete("auth_code_fail", key);
  }
});

// Periodic GC of expired auth records so the in-memory maps (and their persisted
// rows) don't accumulate indefinitely. Expired entries are already rejected on
// use; this just reclaims them. Driven by an interval in server.ts.
export function sweepExpiredAuth(): void {
  const now = Date.now();
  for (const [hash, record] of magicLinksByHash) {
    if (record.expiresAt <= now) {
      magicLinksByHash.delete(hash);
      kvDelete("auth_magic", hash);
    }
  }
  for (const [email, record] of legacyCodesByEmail) {
    if (record.expiresAt <= now) {
      legacyCodesByEmail.delete(email);
      kvDelete("auth_legacy", email);
    }
  }
  for (const [hash, record] of refreshSessionsByHash) {
    // Reclaim expired sessions AND already-rotated ones: a rotated token is
    // permanently dead (the refresh handler rejects it), so holding it for the
    // full 30-day TTL just bloats the store. A reused rotated token after this
    // sweep is rejected as unknown — same 401 outcome as the rotated check.
    if (record.expiresAt <= now || record.rotatedAt !== null) {
      refreshSessionsByHash.delete(hash);
      kvDelete("auth_refresh", hash);
    }
  }
  for (const [email, entry] of magicLinkEmailHits) {
    if (entry.reset <= now) {
      magicLinkEmailHits.delete(email);
    }
  }
  for (const [key, entry] of codeFailuresByAddress) {
    if (entry.reset <= now) {
      codeFailuresByAddress.delete(key);
      kvDelete("auth_code_fail", key);
    }
  }
  // A revocation cut-off is only needed while a token issued before it could
  // still be unexpired.
  const nowSeconds = Math.floor(now / 1000);
  for (const [key, revokedAt] of accountRevokedAtSeconds) {
    if (revokedAt + accessTokenTtlSeconds < nowSeconds) {
      accountRevokedAtSeconds.delete(key);
      kvDelete("auth_revoked", key);
    }
  }
}

// Account deletion: revoke every session/magic-link record tied to this account
// (in-memory + persisted), across all four maps — each holds accountId on its
// record even though the map key is a token hash/email, not the account id.
// In memory it is immediate: a refresh attempt right after this call is already
// rejected. In Postgres it is DURABLE before this resolves, and driven by the
// database itself: every auth record carries its accountId, so one statement per
// namespace removes them all, including any a previous, partly failed attempt
// left behind after memory had already forgotten them (finding F75). Resolves
// false if the database rejected a delete, so the caller does not claim success.
// Does NOT revoke an already-issued short-lived (15 min) access token — those
// are stateless RS256 JWTs verified by signature only, with no revocation list.
export async function revokeAllSessionsForAccount(accountId: string): Promise<boolean> {
  for (const [hash, record] of magicLinksByHash) {
    if (record.accountId === accountId) magicLinksByHash.delete(hash);
  }
  for (const [email, record] of legacyCodesByEmail) {
    if (record.accountId === accountId) legacyCodesByEmail.delete(email);
  }
  for (const [hash, record] of refreshSessionsByHash) {
    if (record.accountId === accountId) refreshSessionsByHash.delete(hash);
  }
  for (const [key, entry] of codeFailuresByAddress) {
    if (entry.accountId === accountId) codeFailuresByAddress.delete(key);
  }
  const results = await Promise.all(
    ["auth_magic", "auth_legacy", "auth_refresh", "auth_code_fail"].map((namespace) => kvDeleteByValueField(namespace, "accountId", accountId))
  );
  return results.every(Boolean);
}

// The last step of account deletion (finding F76): every access token issued so
// far for this account stops working. Called only once all the account's data
// is durably gone, so a failed deletion leaves the user's token able to retry.
// The cut-off is persisted FIRST and applied in memory only if that landed, for
// the same reason. Resolves false (nothing changed) if the database refused.
export async function revokeAccessTokensForAccount(accountId: string): Promise<boolean> {
  const revokedAtSeconds = Math.floor(Date.now() / 1000);
  const key = revocationKey(accountId);
  if (!(await kvPersistAwait("auth_revoked", key, { revokedAtSeconds }))) {
    return false;
  }
  accountRevokedAtSeconds.set(key, revokedAtSeconds);
  return true;
}

// Auth endpoints get much stricter limits than the global bucket: magic-link
// codes are 6 digits, so verification attempts must be expensive to repeat.
const requestLimit = { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } };
const verifyLimit = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };

// The per-IP requestLimit above stops one IP from spamming many addresses, but
// not the inverse: an attacker rotating source IPs to email-bomb ONE victim's
// inbox sails right through it, since each new IP gets its own bucket. This
// caps sends to the same RECIPIENT regardless of source IP. Swept alongside
// the other auth maps in sweepExpiredAuth() so it can't grow unbounded.
const MAGIC_LINK_EMAIL_WINDOW_MS = 15 * 60 * 1000;
const MAGIC_LINK_EMAIL_MAX = 5;
const magicLinkEmailHits = new Map<string, { count: number; reset: number }>();

function magicLinkEmailRateLimited(email: string): boolean {
  const now = Date.now();
  const entry = magicLinkEmailHits.get(email);
  if (!entry || now > entry.reset) {
    magicLinkEmailHits.set(email, { count: 1, reset: now + MAGIC_LINK_EMAIL_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAGIC_LINK_EMAIL_MAX;
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post("/auth/magic-link", requestLimit, async (request, reply) => {
    const parsed = parseRequest(magicLinkRequestSchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    return requestMagicLink(parsed.data.email, request.id, reply);
  });

  // A POST with the token in the body (ASVS V3.5.3, V14.2.1): using up a
  // sign-in link changes state, and a one-time token doesn't belong in a URL,
  // where proxies and histories keep it. (It was a GET with ?token= until P7.2.)
  app.post("/auth/verify", verifyLimit, async (request, reply) => {
    const parsed = parseRequest(magicLinkVerifySchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    const record = parsed.data.token
      ? consumeMagicToken(parsed.data.token)
      : consumeLegacyCode(parsed.data.email ?? "", parsed.data.code ?? "");

    if (!record) {
      reply.code(401);
      return fail("UNAUTHORIZED", "Invalid or expired magic link.", request.id);
    }

    return ok(await signIn(request, record.accountId, record.email, "magic_link"), request.id);
  });

  app.post("/auth/apple", verifyLimit, async (request, reply) => {
    const parsed = parseRequest(appleOAuthSchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    const verified = await verifyAppleIdentityToken(parsed.data.identityToken, parsed.data.nonce, reply, request.id);
    if (!verified) {
      return fail("UNAUTHORIZED", "Invalid Apple identity token.", request.id);
    }

    const subject = verified.subject;
    // Only the VERIFIED token's email (F23): a client-sent email was signed into
    // our own access token as if Apple had vouched for it.
    const email = normalizeEmail(verified.email ?? `apple-${stableId(subject)}@privaterelay.appleid.com`);
    return ok(await signIn(request, accountIdForSubject("apple", subject), email, "apple"), request.id);
  });

  app.post("/auth/google", verifyLimit, async (request, reply) => {
    const parsed = parseRequest(googleOAuthSchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    // Every request goes through the verifier: there is no path around it.
    const verified = await verifyGoogleIdentityToken(parsed.data.idToken, parsed.data.nonce, reply, request.id);
    if (!verified) {
      return fail("UNAUTHORIZED", "Invalid Google identity token.", request.id);
    }

    const subject = verified.subject;
    // Only the VERIFIED token's email (F23).
    const email = normalizeEmail(verified.email ?? `google-${stableId(subject)}@accounts.google.local`);
    return ok(await signIn(request, accountIdForSubject("google", subject), email, "google"), request.id);
  });

  app.post("/auth/refresh", verifyLimit, async (request, reply) => {
    const parsed = parseRequest(refreshSchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    const session = refreshSessionsByHash.get(hashToken(parsed.data.refreshToken));
    if (!session || session.rotatedAt || session.expiresAt <= Date.now()) {
      reply.code(401);
      return fail("UNAUTHORIZED", "Refresh token is invalid, expired, or already rotated.", request.id);
    }

    session.rotatedAt = Date.now();
    // Await durability: the rotation (old token marked dead) must land before we
    // hand out the new session, or a restart could resurrect the old token.
    await kvPersistAwait("auth_refresh", hashToken(parsed.data.refreshToken), session);
    return ok(await signIn(request, session.accountId, session.email, session.provider), request.id);
  });

  app.post("/auth/demo-login", requestLimit, async (request, reply) => {
    const parsed = parseRequest(demoLoginSchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    const expectedPassword = demoLoginPassword();
    if (expectedPassword === null) {
      reply.code(404);
      return fail("NOT_FOUND", "Demo login is not enabled.", request.id);
    }

    const expectedEmail = getDemoEmail();
    if (normalizeEmail(parsed.data.email) !== expectedEmail || !constantTimeEqual(parsed.data.password, expectedPassword)) {
      reply.code(401);
      return fail("UNAUTHORIZED", "Invalid demo account credentials.", request.id);
    }

    return ok(await signIn(request, accountIdForEmail(expectedEmail), expectedEmail, "demo"), request.id);
  });

  app.post("/auth/review-login", requestLimit, async (request, reply) => {
    const parsed = parseRequest(reviewLoginSchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    const review = reviewLoginCredentials();
    if (review === null) {
      reply.code(404);
      return fail("NOT_FOUND", "Review login is not enabled.", request.id);
    }

    const email = normalizeEmail(parsed.data.email);
    const accountId = accountIdForEmail(review.email);
    // Wrong guesses for the review address spend the same per-address budget as
    // codes (F80): once spent, even the right password is refused until the
    // window ends, so the password cannot be ground down from rotating IPs.
    if (email === review.email && codeBudgetSpent(email)) {
      reply.code(401);
      return fail("UNAUTHORIZED", "Invalid review account credentials.", request.id);
    }
    if (email !== review.email || !constantTimeEqual(parsed.data.password, review.password)) {
      if (email === review.email) recordWrongCode(email, accountId);
      reply.code(401);
      return fail("UNAUTHORIZED", "Invalid review account credentials.", request.id);
    }

    request.log.info({ event: "review_login" }, "store-review account signed in");
    return ok(await signIn(request, accountId, review.email, "review"), request.id);
  });

  app.post("/auth/logout", requestLimit, async (request) => {
    const parsed = logoutSchema.safeParse(request.body ?? {});
    if (parsed.success && parsed.data.refreshToken) {
      const hash = hashToken(parsed.data.refreshToken);
      refreshSessionsByHash.delete(hash);
      // Awaited: a crash between the in-memory delete and this landing could
      // let the "logged out" refresh token get replayed back into memory on
      // the next restart, within its remaining 30-day TTL.
      await kvDeleteAwait("auth_refresh", hash);
    }

    return ok({ loggedOut: true }, request.id);
  });

  app.post("/auth/magic-link/request", requestLimit, async (request, reply) => {
    const parsed = parseRequest(magicLinkRequestSchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    return requestMagicLink(parsed.data.email, request.id, reply);
  });

  app.post("/auth/magic-link/verify", verifyLimit, async (request, reply) => {
    const parsed = parseRequest(legacyMagicLinkVerifySchema, request.body, request.id);
    if (!parsed.ok) {
      reply.code(400);
      return parsed.error;
    }

    const record = consumeLegacyCode(parsed.data.email, parsed.data.code);
    if (!record) {
      reply.code(401);
      return fail("UNAUTHORIZED", "Invalid or expired magic link code.", request.id);
    }

    return ok(await signIn(request, record.accountId, record.email, "magic_link"), request.id);
  });
};

async function requestMagicLink(emailInput: string, requestId: string, reply: FastifyReply) {
  const email = normalizeEmail(emailInput);
  if (magicLinkEmailRateLimited(email)) {
    reply.code(429);
    return fail("RATE_LIMITED", "Too many magic links requested for this address. Try again later.", requestId);
  }
  const token = randomToken();
  const code = randomNumericCode();
  const record: MagicLinkRecord = {
    accountId: accountIdForEmail(email),
    email,
    tokenHash: hashToken(token),
    code,
    expiresAt: Date.now() + magicLinkTtlSeconds * 1000,
    wrongAttempts: 0
  };

  // Only the newest link works (ASVS V6.6.2): a new request retires the
  // address's earlier link, as it already replaces its code. Awaited, so a
  // restart can't bring the old link back from the database.
  const previous = legacyCodesByEmail.get(email);
  if (previous) {
    magicLinksByHash.delete(previous.tokenHash);
    await kvDeleteAwait("auth_magic", previous.tokenHash);
  }
  magicLinksByHash.set(record.tokenHash, record);
  legacyCodesByEmail.set(email, record);
  // Await durability: the link must be persisted before we tell the user it was
  // sent, so a restart before the row lands can't invalidate their link mid-flight.
  await kvPersistAwait("auth_magic", record.tokenHash, record);
  await kvPersistAwait("auth_legacy", email, record);

  const link = `${defaultMagicLinkRedirect}?token=${encodeURIComponent(token)}`;
  try {
    await deliverMagicLink(email, link, code, requestId);
  } catch (error) {
    // Never surface the upstream (Resend) failure detail to the client — log it
    // server-side and return a clean 502. deliverMagicLink already keeps the
    // recipient address and API key out of its own thrown message.
    console.error({ requestId, err: error instanceof Error ? error.message : String(error) }, "Magic-link delivery failed.");
    reply.code(502);
    return fail("UPSTREAM_ERROR", "Could not send the sign-in email right now. Please try again shortly.", requestId);
  }

  const response: MagicLinkResponse = {
    delivered: true,
    channel: isDevMailAdapter() ? "dev_log" : "resend",
    expiresInSeconds: magicLinkTtlSeconds
  };
  if (isDevMailAdapter()) {
    response.devCode = code;
    response.devLink = link;
  }

  return ok(response, requestId);
}

type ParseResult<T extends z.ZodType> =
  | { ok: true; data: z.infer<T> }
  | { ok: false; error: ReturnType<typeof fail> };

function parseRequest<T extends z.ZodType>(schema: T, body: unknown, requestId: string): ParseResult<T> {
  const result = schema.safeParse(body);
  if (result.success) {
    return { ok: true, data: result.data };
  }
  return {
    ok: false,
    error: fail("BAD_REQUEST", "Request validation failed.", requestId, {
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    })
  };
}

function consumeMagicToken(token: string): MagicLinkRecord | null {
  const tokenHash = hashToken(token);
  const record = magicLinksByHash.get(tokenHash);
  if (!record || record.expiresAt <= Date.now()) {
    magicLinksByHash.delete(tokenHash);
    kvDelete("auth_magic", tokenHash);
    return null;
  }

  magicLinksByHash.delete(tokenHash);
  legacyCodesByEmail.delete(record.email);
  kvDelete("auth_magic", tokenHash);
  kvDelete("auth_legacy", record.email);
  return record;
}

// Bounds brute-force guessing of the 6-digit code (1-in-a-million odds per
// guess) without letting a single wrong guess destroy the record outright —
// see the mismatch branch below for why that distinction matters.
const maxLegacyCodeAttempts = 5;

function consumeLegacyCode(email: string, code: string): MagicLinkRecord | null {
  const normalized = normalizeEmail(email);
  const record = legacyCodesByEmail.get(normalized);

  if (!record || record.expiresAt <= Date.now()) {
    legacyCodesByEmail.delete(normalized);
    kvDelete("auth_legacy", normalized);
    return null;
  }

  // F80: once this address has spent its wrong-guess budget, no code is taken,
  // not even the right one; otherwise the guessing would simply go on.
  if (codeBudgetSpent(normalized)) {
    legacyCodesByEmail.delete(normalized);
    kvDelete("auth_legacy", normalized);
    return null;
  }

  // Constant-time code comparison (consistent with the demo-password check) so
  // a 6-digit code can't be narrowed by timing.
  if (!constantTimeEqual(code, record.code)) {
    recordWrongCode(normalized, record.accountId);
    // Cap wrong guesses instead of invalidating on the very first mismatch:
    // this route is unauthenticated and keyed only by EMAIL, so a caller who
    // knows nothing but a victim's address (not their code) could otherwise
    // send one deliberately-wrong guess and destroy the victim's real,
    // still-valid pending code — a zero-knowledge denial-of-service with no
    // rate limiting protecting it (verifyLimit is IP-keyed, not email-keyed).
    // A 5-guess cap still keeps brute force negligible (5-in-a-million).
    const wrongAttempts = (record.wrongAttempts ?? 0) + 1;
    if (wrongAttempts >= maxLegacyCodeAttempts) {
      legacyCodesByEmail.delete(normalized);
      kvDelete("auth_legacy", normalized);
      return null;
    }
    record.wrongAttempts = wrongAttempts;
    kvPersist("auth_legacy", normalized, record);
    return null;
  }

  legacyCodesByEmail.delete(normalized);
  magicLinksByHash.delete(record.tokenHash);
  kvDelete("auth_legacy", normalized);
  kvDelete("auth_magic", record.tokenHash);
  return record;
}

// Issues the session and records which account it is for, so the request's
// security event names it (security-events.ts).
async function signIn(request: FastifyRequest, accountId: string, email: string, provider: AuthProvider): Promise<AuthSession> {
  request.signedInAccount = accountId;
  return issueSession(accountId, email, provider);
}

async function issueSession(accountId: string, email: string, provider: AuthProvider): Promise<AuthSession> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const refreshToken = randomToken();
  const refreshHash = hashToken(refreshToken);
  const refreshRecord: RefreshRecord = {
    accountId,
    email,
    provider,
    expiresAt: Date.now() + refreshTokenTtlSeconds * 1000,
    rotatedAt: null
  };
  refreshSessionsByHash.set(refreshHash, refreshRecord);
  // Await durability: a client that gets this refresh token must not be logged
  // out by a restart that happened before the row landed.
  await kvPersistAwait("auth_refresh", refreshHash, refreshRecord);

  return {
    accountId,
    accessToken: signAccessToken({
      sub: accountId,
      email,
      provider,
      iss: issuer,
      aud: audience,
      iat: nowSeconds,
      exp: nowSeconds + accessTokenTtlSeconds,
      jti: randomUUID()
    }),
    refreshToken,
    expiresInSeconds: accessTokenTtlSeconds,
    refreshExpiresInSeconds: refreshTokenTtlSeconds,
    tokenType: "Bearer"
  };
}

export type VerifiedAccessToken = { sub: string; email: string | null };

// Verifies a Zeno-issued RS256 access token with the SAME key pair that signed it
// (see signAccessToken / loadSigningKeys). Checks signature, alg, issuer,
// audience, and expiry. Returns null on any failure — never throws. This is the
// single verifier the API's auth guard reuses for all protected routes.
export function verifyAccessToken(token: string): VerifiedAccessToken | null {
  try {
    const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
    if (!encodedHeader || !encodedPayload || !encodedSignature) {
      return null;
    }
    const header = decodeJwtPart<JwtHeader>(encodedHeader);
    if (header.alg !== "RS256") {
      return null;
    }
    const signedBy = (publicKey: string) => {
      const verifier = createVerify("RSA-SHA256");
      verifier.update(`${encodedHeader}.${encodedPayload}`);
      verifier.end();
      return verifier.verify(publicKey, Buffer.from(encodedSignature, "base64url"));
    };
    const signatureValid = signedBy(keyPair.publicKey) || (previousPublicKey !== null && signedBy(previousPublicKey));
    // F88: once the signature is checked, every token does the SAME remaining
    // work (decode, claims, the revocation lookup) and is judged only at the
    // end, so whether a token was ever really issued changes no code path. (The
    // ~35 µs CI gap first blamed on the early return was OpenSSL rejecting a
    // signature at or above the modulus before any RSA arithmetic; see
    // token-path.test.ts. That case is visible to the sender from the public key.)
    const payload = decodeJwtPart<JwtPayload>(encodedPayload);
    const nowSeconds = Math.floor(Date.now() / 1000);
    const audiences = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    // nbf: ours carry none, but a token that does is not valid before it (ASVS V9.2.1).
    const claimsValid = Boolean(payload.sub) && Boolean(payload.exp) && (payload.exp ?? 0) > nowSeconds &&
      (payload.nbf === undefined || payload.nbf <= nowSeconds) &&
      payload.iss === issuer && audiences.includes(audience);
    // Issued at or before its account was deleted: revoked (F76). A token with
    // no iat is treated as issued at 0, so it fails closed.
    const revokedAt = accountRevokedAtSeconds.get(revocationKey(String(payload.sub ?? "")));
    const revoked = revokedAt !== undefined && (payload.iat ?? 0) <= revokedAt;
    if (!signatureValid || !claimsValid || revoked) {
      return null;
    }
    return { sub: payload.sub!, email: payload.email ?? null };
  } catch {
    return null;
  }
}

function signAccessToken(payload: Record<string, unknown>): string {
  const header = {
    alg: "RS256",
    typ: "JWT",
    kid: keyPair.kid
  };
  const encodedHeader = encodeJson(header);
  const encodedPayload = encodeJson(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  return `${signingInput}.${signer.sign(keyPair.privateKey, "base64url")}`;
}

function encodeJson(value: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function loadSigningKeys(): { kid: string; privateKey: string; publicKey: string } {
  const privateKey = normalizePem(process.env.JWT_PRIVATE_KEY);
  const publicKey = normalizePem(process.env.JWT_PUBLIC_KEY);
  if (privateKey && publicKey) {
    return {
      kid: process.env.JWT_KEY_ID ?? "zeno-rs256-env",
      privateKey,
      publicKey
    };
  }

  // Mirror the RESEND guard: an ephemeral key in production would log every user
  // out on each restart (Render free tier sleeps/restarts) and break token
  // verification across multiple instances. Fail loudly instead of failing open.
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_PRIVATE_KEY and JWT_PUBLIC_KEY are required in production.");
  }

  const generated = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" }
  });

  return {
    kid: "zeno-rs256-dev",
    privateKey: generated.privateKey,
    publicKey: generated.publicKey
  };
}

function normalizePem(value: string | undefined): string | null {
  return value ? value.replace(/\\n/g, "\n") : null;
}

async function deliverMagicLink(email: string, link: string, code: string, requestId: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("RESEND_API_KEY is required for production magic-link delivery.");
    }
    // The code/link are returned to the dev client in the response body
    // (devCode/devLink); never write credentials or emails to logs.
    console.info({ requestId }, "Dev magic link issued; code returned in response.");
    return;
  }

  const response = await fetchWithTimeout("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: process.env.RESEND_FROM_EMAIL ?? "Zeno <login@zenoapp.in>",
      to: [email],
      subject: "Sign in to Zeno",
      // The code comes first: mail apps (Gmail among them) drop a link that
      // opens an app rather than a website, so the code is what most people
      // can actually use. The app's sign-in screen asks for it.
      text: `Your Zeno sign-in code is ${code}\n\nEnter it in the Zeno app. It expires in 10 minutes.\n\nOr open this link on the phone where you asked for it: ${link}`,
      html: `<p>Your Zeno sign-in code is</p><p style="font-size:28px;letter-spacing:4px"><strong>${code}</strong></p><p>Enter it in the Zeno app. It expires in 10 minutes.</p><p>Or <a href="${escapeHtml(link)}">open Zeno on the phone where you asked for it</a>.</p>`
    })
  });

  if (!response.ok) {
    throw new Error(`Resend failed with HTTP ${response.status}`);
  }
}

async function verifyAppleIdentityToken(token: string, rawNonce: string, reply: { code: (statusCode: number) => unknown }, requestId: string): Promise<VerifiedIdentity | null> {
  const audiences = getAppleAudiences();
  if (audiences.length === 0) {
    if (allowUnverifiedOAuthTokens()) {
      return { subject: token, email: null };
    }
    console.warn({ requestId }, "Apple sign-in rejected: no APPLE_CLIENT_ID/APPLE_BUNDLE_ID configured.");
    reply.code(401);
    return null;
  }

  try {
    return await verifyRemoteJwt(token, {
      audiences,
      issuer: "https://appleid.apple.com",
      jwksUrl: "https://appleid.apple.com/auth/keys",
      rawNonce
    });
  } catch (error) {
    console.warn({ requestId, error: getErrorMessage(error) }, "Apple identity token verification failed.");
    reply.code(401);
    return null;
  }
}

async function verifyGoogleIdentityToken(token: string, rawNonce: string, reply: { code: (statusCode: number) => unknown }, requestId: string): Promise<VerifiedIdentity | null> {
  const audiences = getGoogleAudiences();
  if (audiences.length === 0) {
    if (allowUnverifiedOAuthTokens()) {
      return { subject: token, email: null };
    }
    console.warn({ requestId }, "Google sign-in rejected: no GOOGLE_*_CLIENT_ID configured.");
    reply.code(401);
    return null;
  }

  try {
    return await verifyRemoteJwt(token, {
      audiences,
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      jwksUrl: "https://www.googleapis.com/oauth2/v3/certs",
      rawNonce
    });
  } catch (error) {
    console.warn({ requestId, error: getErrorMessage(error) }, "Google identity token verification failed.");
    reply.code(401);
    return null;
  }
}

/** The value an identity token's `nonce` claim must hold for a given raw nonce:
 *  lowercase hex SHA-256 (what the app passes to Apple/Google). Exported for tests. */
export function nonceHash(rawNonce: string): string {
  return createHash("sha256").update(rawNonce).digest("hex");
}

async function verifyRemoteJwt(token: string, options: { audiences: string[]; issuer: string | string[]; jwksUrl: string; rawNonce: string }): Promise<VerifiedIdentity> {
  const [encodedHeader, encodedPayload, encodedSignature] = token.split(".");
  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new Error("JWT must contain header, payload, and signature.");
  }

  const header = decodeJwtPart<JwtHeader>(encodedHeader);
  const payload = decodeJwtPart<JwtPayload>(encodedPayload);
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("JWT must use RS256 and include a key id.");
  }

  let jwks = await fetchJwks(options.jwksUrl);
  let jwk = jwks.find((candidate) => candidate.kid === header.kid);
  if (!jwk) {
    // The provider may have just rotated signing keys; the cached set can be up to
    // an hour stale. Bypass the cache once before rejecting, so freshly-rotated
    // keys don't cause ~1h of spurious 401s on social login.
    jwks = await fetchJwks(options.jwksUrl, true);
    jwk = jwks.find((candidate) => candidate.kid === header.kid);
  }
  if (!jwk) {
    throw new Error("JWT signing key was not found.");
  }

  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${encodedHeader}.${encodedPayload}`);
  verifier.end();
  const validSignature = verifier.verify(createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(encodedSignature, "base64url"));
  if (!validSignature) {
    throw new Error("JWT signature is invalid.");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!payload.sub || !payload.exp || payload.exp <= nowSeconds) {
    throw new Error("JWT subject or expiry is invalid.");
  }
  // A provider token with a "not before" in the future is not valid yet (ASVS V9.2.1).
  if (payload.nbf !== undefined && payload.nbf > nowSeconds) {
    throw new Error("JWT is not valid yet.");
  }

  const issuers = Array.isArray(options.issuer) ? options.issuer : [options.issuer];
  if (!payload.iss || !issuers.includes(payload.iss)) {
    throw new Error("JWT issuer is invalid.");
  }

  const tokenAudiences = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
  if (!tokenAudiences.some((audience) => options.audiences.includes(audience))) {
    throw new Error("JWT audience is invalid.");
  }

  // Bind the token to THIS sign-in (F10). Fixed-length digests compared in
  // constant time, so neither the value nor its length leaks through timing.
  const expected = createHash("sha256").update(nonceHash(options.rawNonce)).digest();
  const actual = createHash("sha256").update(payload.nonce ?? "").digest();
  if (!payload.nonce || !timingSafeEqual(expected, actual)) {
    throw new Error("JWT nonce is invalid.");
  }

  return {
    subject: payload.sub,
    email: payload.email ?? null
  };
}

// Finding F83. A token with an unknown key id forced a re-fetch of the
// provider's keys (for real key rotation), but with no limit: anyone could send
// a JWT-shaped string with a made-up kid and make the API call Apple or Google
// once per request, enough to get our address throttled there, after which
// every real social sign-in fails once the cache expires. A forced refresh now
// waits 30 s after the last fetch of that URL (as jose's JWKS cooldown does):
// a rotated key is still picked up, at most 30 s late. And a malformed 200 (no
// keys list) is refused instead of cached for an hour.
const JWKS_REFRESH_COOLDOWN_MS = 30_000;
const jwksFetchedAt = new Map<string, number>();

async function fetchJwks(url: string, forceRefresh = false): Promise<JsonWebKey[]> {
  const cached = jwksCache.get(url);
  const lastFetch = jwksFetchedAt.get(url);
  const coolingDown = lastFetch !== undefined && Date.now() - lastFetch < JWKS_REFRESH_COOLDOWN_MS;
  if (cached && cached.expiresAt > Date.now() && (!forceRefresh || coolingDown)) {
    return cached.keys;
  }

  jwksFetchedAt.set(url, Date.now());
  const response = await fetchWithTimeout(url, {}, 5000);
  if (!response.ok) {
    throw new Error(`JWKS request failed with HTTP ${response.status}`);
  }

  const body = await response.json() as Partial<JwksResponse>;
  if (!Array.isArray(body.keys)) {
    throw new Error("JWKS response has no keys list.");
  }
  jwksCache.set(url, {
    expiresAt: Date.now() + 60 * 60 * 1000,
    keys: body.keys
  });
  return body.keys;
}

function decodeJwtPart<T>(value: string): T {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as T;
}

function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

function randomNumericCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function stableId(value: string): string {
  return createHash("sha256").update(value).digest("base64url").slice(0, 18);
}

function accountIdForEmail(email: string): string {
  return `acct_${stableId(normalizeEmail(email))}`;
}

function accountIdForSubject(provider: "apple" | "google", subject: string): string {
  return `acct_${provider}_${stableId(subject)}`;
}

// The demo password when demo login is enabled (never in production, and only
// with a password configured); null when it is off.
function demoLoginPassword(): string | null {
  const password = process.env.DEMO_LOGIN_PASSWORD;
  if (process.env.NODE_ENV === "production" || process.env.DEMO_LOGIN_ENABLED === "false" || !password) {
    return null;
  }
  return password;
}

function allowUnverifiedOAuthTokens(): boolean {
  const flagEnabled = process.env.ALLOW_UNVERIFIED_OAUTH_TOKENS === "true";
  if (process.env.NODE_ENV === "production") {
    // Unverified OAuth subjects must never be accepted in production, even if the
    // env var is set. Refuse the flag and require real JWKS verification.
    if (flagEnabled) {
      console.warn("ALLOW_UNVERIFIED_OAUTH_TOKENS is ignored in production; real token verification is required.");
    }
    return false;
  }
  return flagEnabled;
}

function isDevMailAdapter(): boolean {
  return !process.env.RESEND_API_KEY && process.env.NODE_ENV !== "production";
}

function getDemoEmail(): string {
  return normalizeEmail(process.env.DEMO_LOGIN_EMAIL ?? "demo@zeno.local");
}

function constantTimeEqual(actual: string, expected: string): boolean {
  const actualBuffer = Buffer.from(actual);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

function getAppleAudiences(): string[] {
  return readEnvValues("APPLE_CLIENT_ID", "APPLE_BUNDLE_ID");
}

function getGoogleAudiences(): string[] {
  return readEnvValues(
    "GOOGLE_EXPO_CLIENT_ID",
    "GOOGLE_WEB_CLIENT_ID",
    "GOOGLE_IOS_CLIENT_ID",
    "GOOGLE_ANDROID_CLIENT_ID"
  );
}

function readEnvValues(...names: string[]): string[] {
  return names.flatMap((name) => (process.env[name] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean));
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown verification error.";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
