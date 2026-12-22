import { CONTACT_EMAIL } from "@/lib/site";
import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import styles from "../legal.module.css";

// The web link Google Play's Data safety form requires for account deletion
// (owner's decision, 2026-12-22). Every statement matches the code: the app's
// "Cancel my Zeno account" (apps/mobile/app/settings.tsx) deletes the account on
// the server first (DELETE /api/v1/account) and then erases the phone; what the
// deletion removes and what others keep is the privacy policy's section 6.
export const metadata: Metadata = pageMetadata({
  title: "Delete your Zeno account",
  description:
    "How to delete your Zeno account and its data: in the app in a few taps, or by email if you no longer have the app. What is erased, what others keep, how fast.",
  path: "/legal/delete-account"
});

export default function DeleteAccountPage() {
  return (
    <>
      <p className={styles.eyebrow}>Legal</p>
      <h1 className={styles.title}>Delete your Zeno account</h1>
      <p className={styles.updated}>Last updated: December 22, 2026</p>
      <hr className={styles.rule} />

      <p className={styles.lede}>
        You can delete your Zeno account and the data we hold for it at any time, for free. If you never created an account, there is
        nothing on our side to delete: your subscriptions live only on your phone.
      </p>

      <h2 id="in-app">In the app (fastest)</h2>
      <ol>
        <li>Open Zeno and go to <strong>Settings</strong>.</li>
        <li>Tap <strong>Cancel my Zeno account</strong>.</li>
        <li>Confirm. Your account is deleted on our servers first, then everything is erased from the phone and you are signed out.</li>
      </ol>
      <p>
        If the app cannot reach our servers, it tells you and changes nothing, so you never see &ldquo;deleted&rdquo; while data still
        exists.
      </p>

      <h2 id="by-email">By email (if you no longer have the app)</h2>
      <p>
        Email <a href={`mailto:${CONTACT_EMAIL.support}?subject=Delete%20my%20Zeno%20account`}>{CONTACT_EMAIL.support}</a> from the
        address you sign in to Zeno with, with the subject &ldquo;Delete my Zeno account&rdquo;. Writing from that address is how we know
        the request is yours. We delete the account within 30 days, usually much sooner, and reply to confirm.
      </p>

      <h2 id="some-data">Delete some data and keep your account</h2>
      <ul>
        <li><strong>Household:</strong> in the app, open Family and tap <strong>Leave household</strong>. Your display name and
          monthly total are removed from our server at once; a household is deleted when its last member leaves.</li>
        <li><strong>AI coach:</strong> turn the coach off in the app and nothing more is sent. Its answers are kept only in our
          server&rsquo;s memory for up to 24 hours, never written to disk.</li>
        <li><strong>Anything else we hold:</strong> email <a href={`mailto:${CONTACT_EMAIL.support}?subject=Delete%20some%20of%20my%20Zeno%20data`}>{CONTACT_EMAIL.support}</a> from
          your account&rsquo;s address and say what to delete. We do it within 30 days and reply to confirm.</li>
        <li><strong>On your phone:</strong> Settings &rarr; <strong>Delete all my data</strong> erases the subscriptions, budgets
          and history stored on the device. We never held those.</li>
      </ul>

      <h2 id="what">What is deleted, and what is kept</h2>
      <ul>
        <li><strong>Deleted:</strong> your account, its sign-in tokens, your encrypted backup, your household membership, and the link
          between your account and your purchase.</li>
        <li><strong>Kept by others:</strong> Apple, Google and RevenueCat keep purchase records under their own policies. Deleting your
          Zeno account does not cancel a subscription bought through a store: cancel that in the store first.</li>
        <li><strong>Server logs</strong> age out within 30 days.</li>
      </ul>
      <p>
        The full detail is in the <Link href="/legal/privacy#retention">privacy policy</Link>.
      </p>
    </>
  );
}
