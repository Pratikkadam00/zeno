import type { GuideFaq } from "./guide-content";
// cspell:words Rockstar

type BillingReview = {
  title: string;
  description: string;
  lead: string;
  checked: string;
  faqs: GuideFaq[];
  references: { label: string; url: string }[];
};

// Main source and ordered instructions live in the service catalogue.
// Avoid generic store routes, price estimates and access promises on these pages.
export const billingReviews: Partial<Record<string, BillingReview>> = {
  "obsidian-sync": {
    title: "Protect your vault before cancelling Obsidian Sync",
    description: "Step-by-step guide to checking your Obsidian Sync plan, protecting local notes and asking support to stop renewal. Learn when remote vaults are deleted.",
    lead: "Make a local backup first. Obsidian says cancelling yourself deletes remote data immediately.",
    checked: "21 December 2026",
    faqs: [
      { q: "What happens to my local notes?", a: "Obsidian says local vaults are unaffected. Check that the files you need are on your device." },
      { q: "Is expiry different from cancellation?", a: "Yes. Obsidian keeps remote vaults for one month after expiry. Its privacy policy warns that cancelling yourself deletes server data immediately." },
      { q: "Should I use Get refund to stop renewal?", a: "A refund removes the service and deletes the remote vault. Only request one if you intend that outcome." }
    ],
    references: [
      { label: "Sync dashboard", url: "https://obsidian.md/account/sync" },
      { label: "Data retention", url: "https://obsidian.md/privacy" },
      { label: "Refund policy", url: "https://obsidian.md/help/refunds" }
    ]
  },
  "topaz-video-ai": {
    title: "How to cancel Topaz Video AI",
    description: "Step-by-step guide to cancel Topaz Video AI in your Studio account. Check which plans qualify, confirm the status and see when your access ends.",
    lead: "Check the payment schedule first. Topaz excludes annual plans paid in monthly instalments from this cancellation process.",
    checked: "21 December 2026",
    faqs: [
      { q: "When should I start?", a: "Topaz recommends allowing at least 24 hours before renewal to avoid another charge." },
      { q: "How long can I use the plan?", a: "For these eligible subscriptions, access runs through the current billing period." },
      { q: "Can I restart the same plan?", a: "Topaz says you would need to buy a new plan. Contact support separately if you need a refund." }
    ],
    references: [
      { label: "Cancellation policy and support", url: "https://docs.topazlabs.com/sales-account-licensing/before-you-buy/refund-policy" }
    ]
  },
  "wasabi": {
    title: "How to close a Wasabi storage account",
    description: "Step-by-step guide to closing a Wasabi storage account. Check backup safety, Root access, Object Lock restrictions and how the final usage bill works.",
    lead: "Closing a Wasabi account immediately destroys its buckets, objects and sub-users. Wasabi cannot recover the data.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I get my files back later?", a: "No. Account deletion is immediate and permanent. Contact Wasabi support first if you only want to change billing." },
      { q: "Why is deletion blocked?", a: "A protection setting can block deletion with active Object Lock buckets. A partner Control Account also needs all its sub-accounts removed first. Ask support before changing retention settings." },
      { q: "Can a final charge still appear?", a: "Yes. Wasabi describes a final usage charge within 24 hours for paid accounts, including a prorated share of the monthly minimum." }
    ],
    references: []
  },
  "gta-plus": {
    title: "How to cancel GTA+ by purchase platform",
    description: "Step-by-step guide to cancel GTA+ through PlayStation, Microsoft, Steam or Rockstar. Find the right store for Epic purchases and check when benefits end.",
    lead: "Start with the store on your purchase receipt. Rockstar directs Epic Games customers to its own GTA+ management page.",
    checked: "21 December 2026",
    faqs: [
      { q: "Where do Epic Games purchases go?", a: "Use the Rockstar Games and Epic Games option in Rockstar’s guide." },
      { q: "Do benefits disappear immediately?", a: "Benefits continue until the membership ends under the original store’s terms." },
      { q: "What if I cannot find the membership?", a: "Compare the account and store on the receipt with the account you opened before trying another cancellation route." }
    ],
    references: [
      { label: "Rockstar and Epic membership management", url: "https://store.rockstargames.com/gta-plus/manage" }
    ]
  },
  "natural-cycles": {
    title: "How to cancel Natural Cycles",
    description: "Step-by-step guide to cancel Natural Cycles through Billing or Apple. Check the 24-hour renewal deadline and see when your paid subscription ends.",
    lead: "Natural Cycles asks you to cancel at least 24 hours before renewal. Removing the app leaves billing active.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I just uninstall the app?", a: "No. You must stop renewal with the provider that billed you." },
      { q: "When does access end?", a: "Natural Cycles says the subscription stays active for the remainder of the paid period." },
      { q: "Who handles Apple refunds?", a: "Apple manages refund requests for App Store purchases. Check the Natural Cycles policy for direct purchases." }
    ],
    references: []
  },
  "angel-studios-guild": {
    title: "How to cancel Angel Studios Guild",
    description: "Step-by-step guide to cancel Angel Studios Guild through the original billing platform. Find a missing membership and check gifted memberships separately.",
    lead: "Angel may redirect you to the original billing platform. Finish there to stop renewal.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is my membership missing?", a: "Check the address on the original email and whether you used Apple or Google sign-in." },
      { q: "Is Continue to Apple the last step?", a: "No. That button opens the platform where you must finish cancelling." },
      { q: "Does this stop gifted memberships too?", a: "No. Angel requires separate cancellation for each gift." }
    ],
    references: []
  },
  "nba-league-pass": {
    title: "How to cancel NBA League Pass",
    description: "Step-by-step guide to cancel NBA League Pass on NBA.com, confirm the final step and find the correct provider for an app store or TV purchase.",
    lead: "Choosing a cancellation reason on NBA.com leaves one more confirmation step.",
    checked: "21 December 2026",
    faqs: [
      { q: "When does viewing access stop?", a: "The NBA says access ends at the close of the current paid billing cycle." },
      { q: "What if I subscribed on a TV?", a: "Check the platform on your receipt. The NBA lists separate routes for Roku, Amazon and Samsung purchases." },
      { q: "How can I confirm an NBA.com cancellation?", a: "Check for the email after the final confirmation. If it is missing, review Manage Plan before assuming renewal has stopped." }
    ],
    references: []
  },
  "m1-plus": {
    title: "M1 Plus ended in 2024. What is this charge?",
    description: "Step-by-step guide to checking a charge after M1 Plus ended in 2024. Find Platform Fee in your M1 settings and check whether a waiver applies to you.",
    lead: "M1 discontinued Plus in 2024. There is no Plus membership left to cancel. A platform fee is a separate charge.",
    checked: "21 December 2026",
    faqs: [
      { q: "Where is the Plus cancel button?", a: "M1 ended the membership in 2024 and made the former Plus features available without a membership." },
      { q: "Is a platform fee a Plus renewal?", a: "No. M1 describes a separate platform fee with its own waiver rules." },
      { q: "What if my waiver starts next cycle?", a: "Check the timing in Platform Fee settings. A future waiver does not establish whether an earlier charge was correct." }
    ],
    references: []
  },
  "linkedin-learning": {
    title: "How to cancel LinkedIn Learning",
    description: "Step-by-step guide to cancel LinkedIn Learning from a desktop browser. Find My Premium for personal billing or Purchases for Teams and check course access.",
    lead: "Use a desktop browser. The Learning mobile apps do not provide these billing controls.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I use the Learning app?", a: "LinkedIn directs users to a desktop device for these billing settings." },
      { q: "What happens to completed courses?", a: "You can still add completed courses to your profile. Paid content access ends after the current billing cycle." },
      { q: "How do I confirm a Teams cancellation?", a: "Look for a confirmation message at the lower left after confirming in the pop-up." }
    ],
    references: []
  }
};
