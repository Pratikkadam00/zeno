import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app";
import { REVIEW_LOGIN_MIN_PASSWORD, reviewLoginCredentials } from "../review-login";

/**
 * The store-review account (owner's decision, 2026-12-22). Unlike demo login it
 * works in production, so every way it could be wider than "one address, one
 * long password" is pinned here.
 */

const ORIGINAL = { ...process.env };
const PASSWORD = "review-password-0123456789-abcdef"; // 33 characters
let ipCounter = 0;
const nextIp = () => `10.77.${Math.floor(ipCounter / 250)}.${(ipCounter++ % 250) + 1}`;

beforeEach(() => {
  process.env = { ...ORIGINAL };
});

afterEach(() => {
  process.env = { ...ORIGINAL };
});

async function post(payload: Record<string, string>, env: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  const app = await buildApp();
  try {
    return await app.inject({ method: "POST", url: "/api/v1/auth/review-login", remoteAddress: nextIp(), payload });
  } finally {
    await app.close();
  }
}

describe("reviewLoginCredentials", () => {
  it("is off unless both values are set and the password is long enough", () => {
    expect(reviewLoginCredentials({})).toBeNull();
    expect(reviewLoginCredentials({ REVIEW_LOGIN_EMAIL: "review@zenoapp.in" })).toBeNull();
    expect(reviewLoginCredentials({ REVIEW_LOGIN_PASSWORD: PASSWORD })).toBeNull();
    expect(reviewLoginCredentials({ REVIEW_LOGIN_EMAIL: "not-an-address", REVIEW_LOGIN_PASSWORD: PASSWORD })).toBeNull();
    const short = "x".repeat(REVIEW_LOGIN_MIN_PASSWORD - 1);
    expect(reviewLoginCredentials({ REVIEW_LOGIN_EMAIL: "review@zenoapp.in", REVIEW_LOGIN_PASSWORD: short })).toBeNull();
    const exact = "x".repeat(REVIEW_LOGIN_MIN_PASSWORD);
    expect(reviewLoginCredentials({ REVIEW_LOGIN_EMAIL: " Review@ZenoApp.in ", REVIEW_LOGIN_PASSWORD: exact })).toEqual({
      email: "review@zenoapp.in",
      password: exact
    });
  });
});

describe("POST /auth/review-login", () => {
  it("is a 404 when the account is not configured, in production too", async () => {
    const response = await post(
      { email: "review@zenoapp.in", password: PASSWORD },
      { NODE_ENV: "production", REVIEW_LOGIN_EMAIL: undefined, REVIEW_LOGIN_PASSWORD: undefined, AUTH_JWT_PRIVATE_KEY_PEM: process.env.AUTH_JWT_PRIVATE_KEY_PEM ?? "" }
    );
    expect(response.statusCode).toBe(404);
    expect(response.json().data).toBeNull();
  });

  it("is a 404 when the password is configured too short", async () => {
    const response = await post(
      { email: "review-short@zenoapp.in", password: "short-pass-123" },
      { REVIEW_LOGIN_EMAIL: "review-short@zenoapp.in", REVIEW_LOGIN_PASSWORD: "short-pass-123" }
    );
    expect(response.statusCode).toBe(404);
  });

  it("signs the review address in, in production, as its own account", async () => {
    const env = { NODE_ENV: "production", REVIEW_LOGIN_EMAIL: "review-ok@zenoapp.in", REVIEW_LOGIN_PASSWORD: PASSWORD, AUTH_JWT_PRIVATE_KEY_PEM: process.env.AUTH_JWT_PRIVATE_KEY_PEM ?? "" };
    const response = await post({ email: "Review-OK@zenoapp.in", password: PASSWORD }, env);
    expect(response.statusCode).toBe(200);
    const data = response.json().data;
    expect(data.accessToken).toBeTruthy();
    expect(data.refreshToken).toBeTruthy();
    const claims = JSON.parse(Buffer.from(String(data.accessToken).split(".")[1]!, "base64url").toString("utf8"));
    expect(claims.email).toBe("review-ok@zenoapp.in");
    // The same account every time, so Pro granted to it in RevenueCat sticks.
    const again = await post({ email: "review-ok@zenoapp.in", password: PASSWORD }, env);
    const claimsAgain = JSON.parse(Buffer.from(String(again.json().data.accessToken).split(".")[1]!, "base64url").toString("utf8"));
    expect(claimsAgain.sub).toBe(claims.sub);
  });

  it("refuses the right password with any other address", async () => {
    const env = { REVIEW_LOGIN_EMAIL: "review-a@zenoapp.in", REVIEW_LOGIN_PASSWORD: PASSWORD };
    for (const email of ["someone@example.com", "review-a@zenoapp.in.evil.com", "demo@zeno.local"]) {
      const response = await post({ email, password: PASSWORD }, env);
      expect(response.statusCode, email).toBe(401);
      expect(response.json().data, email).toBeNull();
    }
  });

  it("refuses a wrong password, including a prefix and the password plus a character", async () => {
    const env = { REVIEW_LOGIN_EMAIL: "review-b@zenoapp.in", REVIEW_LOGIN_PASSWORD: PASSWORD };
    for (const password of ["wrong-password-0123456789-abcdef", PASSWORD.slice(0, -1), `${PASSWORD}x`, PASSWORD.toUpperCase()]) {
      const response = await post({ email: "review-b@zenoapp.in", password }, env);
      expect(response.statusCode).toBe(401);
    }
  });

  it("after 10 wrong passwords even the right one is refused (per-address budget)", async () => {
    const env = { REVIEW_LOGIN_EMAIL: "review-c@zenoapp.in", REVIEW_LOGIN_PASSWORD: PASSWORD };
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const wrong = await post({ email: "review-c@zenoapp.in", password: `wrong-password-${attempt}-0123456789` }, env);
      expect(wrong.statusCode).toBe(401);
    }
    const right = await post({ email: "review-c@zenoapp.in", password: PASSWORD }, env);
    expect(right.statusCode).toBe(401);
  });

  it("wrong guesses against other addresses do not lock the review account", async () => {
    const env = { REVIEW_LOGIN_EMAIL: "review-d@zenoapp.in", REVIEW_LOGIN_PASSWORD: PASSWORD };
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await post({ email: `other-${attempt}@example.com`, password: PASSWORD }, env);
    }
    const right = await post({ email: "review-d@zenoapp.in", password: PASSWORD }, env);
    expect(right.statusCode).toBe(200);
  });

  it("rejects a malformed body before checking anything", async () => {
    const env = { REVIEW_LOGIN_EMAIL: "review-e@zenoapp.in", REVIEW_LOGIN_PASSWORD: PASSWORD };
    expect((await post({ email: "review-e@zenoapp.in" }, env)).statusCode).toBe(400);
    expect((await post({ email: "not-an-email", password: PASSWORD }, env)).statusCode).toBe(400);
    expect((await post({ email: "review-e@zenoapp.in", password: "x".repeat(257) }, env)).statusCode).toBe(400);
  });
});
