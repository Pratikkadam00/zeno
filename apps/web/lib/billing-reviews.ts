import type { GuideFaq } from "./guide-content";
// cspell:words Rockstar supabase krea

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
  "magnific-ai": {
    title: "How to cancel Magnific AI and check your credits",
    description: "Step-by-step guide to cancel Magnific AI in Plan & billing or through your app store. Check when credits expire and what happens to your saved creations.",
    lead: "Your generated files stay available for download, but unused plan and extra credits are lost when the paid period ends.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I still download my images?", a: "Yes. Magnific says existing creations remain in your account for download." },
      { q: "When do I lose the credits?", a: "Plan credits expire at the end of the paid period. You also lose any extra credits then." },
      { q: "Will I get my last payment back?", a: "Turning off renewal does not start a refund. Follow the refund instructions for the company that took the payment." }
    ],
    references: []
  },
  "supabase-pro": {
    title: "How to cancel Supabase Pro and switch to Free",
    description: "Step-by-step guide to cancel Supabase Pro in organisation billing. Check when Free takes effect, where unused fees go and why a usage invoice may still arrive.",
    lead: "Switching to Free takes effect immediately. Check which organisation owns your projects before you confirm.",
    checked: "21 December 2026",
    faqs: [
      { q: "Must I delete the organisation?", a: "No. You can keep the organisation on Free after ending Pro." },
      { q: "Where does the unused subscription fee go?", a: "Supabase applies the unused prepaid amount as credit towards future invoices for that organisation." },
      { q: "Why was I charged after switching?", a: "Usage above the included allowance can still be billed. Check the invoice details for the period before you switched." }
    ],
    references: []
  },
  "render": {
    title: "How to cancel a Render plan and check service costs",
    description: "Step-by-step guide to downgrade a Render workspace to Hobby. Check the plan change and find paid services, storage or previews that can still generate charges.",
    lead: "The Hobby workspace has no monthly plan fee. Paid services and storage can still cost money after a downgrade.",
    checked: "21 December 2026",
    faqs: [
      { q: "When does the new plan start?", a: "The change takes effect as soon as you confirm it." },
      { q: "Does Hobby make every service free?", a: "No. Render charges separately for paid compute and storage. Check each resource in the workspace." },
      { q: "Can a preview generate charges?", a: "Yes. A paid instance in a preview environment can contribute to your bill. Review active previews as well as production services." }
    ],
    references: [
      { label: "Render billing FAQ", url: "https://render.com/docs/faq" }
    ]
  },
  "topaz-photo-ai": {
    title: "How to cancel a Topaz Photo AI subscription",
    description: "Step-by-step guide to cancel Topaz Photo AI in a Studio account. Check the billing schedule, find the confirmation and see when the paid period ends.",
    lead: "Check whether your receipt shows a recurring plan. The Studio cancellation steps cover monthly plans and annual plans paid in full.",
    checked: "21 December 2026",
    faqs: [
      { q: "Is a monthly payment enough to identify the plan?", a: "No. An annual commitment can also be billed monthly. Topaz excludes that arrangement from this cancellation process." },
      { q: "Can I still use the subscription?", a: "For eligible plans, access continues through the end of the billing period." },
      { q: "Should I wait until renewal day?", a: "Topaz recommends starting at least 24 hours before renewal. Contact support separately about any refund request." }
    ],
    references: [
      { label: "Topaz cancellation and refund policy", url: "https://docs.topazlabs.com/sales-account-licensing/before-you-buy/refund-policy" }
    ]
  },
  "krea-ai": {
    title: "How to cancel Krea AI renewal in account settings",
    description: "Step-by-step guide to stop Krea AI renewal in account settings. Check when paid access ends and what the terms say about refunds for unused subscription time.",
    lead: "Krea lets you stop renewal through account settings. Do this before the current subscription term ends.",
    checked: "21 December 2026",
    faqs: [
      { q: "Do I have to delete my account?", a: "No. Krea’s terms describe an option to stop automatic renewal in account settings." },
      { q: "When does my current access end?", a: "You can use the paid service through the term you already paid for." },
      { q: "Does Krea refund the unused days?", a: "The renewal terms say that ending the subscription does not provide a prorated refund for the current term." }
    ],
    references: []
  },
  "simply-piano": {
    title: "How to cancel Simply Piano by payment method",
    description: "Step-by-step guide to cancel Simply Piano through Apple Pay, the App Store, Google Play, card or PayPal. Find your plan if Apple Subscriptions is empty.",
    lead: "Paid with Apple Pay but cannot find Simply Piano in Apple Subscriptions? Simply Piano processes Apple Pay through Stripe. Choose the route on your receipt.",
    checked: "21 December 2026",
    faqs: [
      { q: "When should I cancel a free trial?", a: "Simply Piano advises stopping renewal at least 24 hours before the trial ends." },
      { q: "Does uninstalling stop the charge?", a: "No. Use the billing method that appears on your receipt." },
      { q: "Do lessons stop immediately?", a: "Simply Piano says a paid subscription continues through the period you already paid for." }
    ],
    references: []
  },
  "railway": {
    title: "How to cancel Railway without surprise downtime",
    description: "Step-by-step guide to cancel Railway in workspace billing. Check what happens to deployments and why a final usage invoice can arrive after cancellation.",
    lead: "Railway stops deployments in the workspace when you cancel. Prepare for downtime even if your plan still has time left.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will my deployments keep running until the plan ends?", a: "No. Railway stops deployments on cancellation even though the plan remains active through the billing cycle." },
      { q: "Why did another invoice arrive?", a: "Railway can bill for resources already consumed before cancellation. Compare the usage period with the cancellation date." },
      { q: "When can I remove my payment method?", a: "Railway says you can remove it once the subscription is cancelled and no invoices are pending." }
    ],
    references: []
  },
  "chess-com-premium": {
    title: "How to cancel Chess.com Premium on the website",
    description: "Step-by-step guide to cancel Chess.com Premium on the web. Find Membership in All Settings and follow the remaining prompts after the first cancellation button.",
    lead: "The first cancellation button opens more prompts. Follow them through before assuming renewal has stopped.",
    checked: "21 December 2026",
    faqs: [
      { q: "Where do I find the membership page?", a: "Use the Membership link in the official Chess.com instructions or open it through All Settings." },
      { q: "Is the first click enough?", a: "No. Chess.com describes additional screens where you continue the cancellation process." },
      { q: "What if I only want a different tier?", a: "The same help article covers changing membership levels. Review those choices before you complete cancellation." }
    ],
    references: []
  },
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
