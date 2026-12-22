import type { GuideFaq } from "./guide-content";
// cspell:words Rockstar supabase krea
// cspell:words wynk airtel runescape mixcloud domestika krisp oura tradingview
// cspell:words Khanmigo pubg loopcloud
// cspell:words Readdle beatstars boosteroid Bancontact Paysafecard nytimes Wordle carrd ticktick linktree Linktrees crunchyroll liveone
// cspell:words viaplay benzinga beatport smugmug flickr resubscription
// cspell:words incogni coveron surfshark tunnelbear resubscribing
// cspell:words trainerroad udio jottacloud
// cspell:words pluralsight ideogram
// cspell:words goodnotes landr
// cspell:words webull mediafire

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
  "flo-premium": {
    title: "How to cancel Flo Premium bought on the web",
    description: "Step-by-step guide to cancel Flo Premium bought on Flo's website, in the app or a browser. Apple and Google purchases are cancelled in those stores instead.",
    lead: "Flo's web steps apply only if your receipt says Flo Health or Stripe. Plans bought through Apple or Google are cancelled in those stores.",
    checked: "22 December 2026",
    faqs: [
      { q: "How do I know where I bought Flo Premium?", a: "Flo says to look for Flo Health or Stripe on your receipt. That means a website purchase." },
      { q: "Can I cancel without the app?", a: "Yes. Flo says to log in on its website, tap your Profile icon and choose Subscriptions." },
      { q: "What if the steps do not work?", a: "Flo says to use the Contact us button and include the email you subscribed with and your receipt." }
    ],
    references: []
  },
  "mediafire-pro": {
    title: "How to cancel a MediaFire premium subscription",
    description: "Step-by-step guide to cancel MediaFire Pro from Account settings in a web browser. Premium privileges last until the end of the period you last paid for.",
    lead: "MediaFire says premium privileges continue until the end of the period covered by the final payment. The account then becomes a Free account.",
    checked: "22 December 2026",
    faqs: [
      { q: "Does MediaFire stop billing by itself?", a: "No. MediaFire says premium subscriptions continue to bill until they are cancelled." },
      { q: "What happens after I cancel?", a: "MediaFire says the account keeps premium status until the next billing date, then becomes a Free account." },
      { q: "Can I subscribe again later?", a: "Yes. MediaFire says to click your username menu and choose Upgrade." }
    ],
    references: []
  },
  "webull-premium": {
    title: "How to cancel Webull Premium",
    description: "Step-by-step guide to cancel Webull Premium from Subscription Management in the mobile app, desktop app or WebTrade. Access lasts until the cycle ends.",
    lead: "Webull says you keep Premium features until the end of the billing cycle. After that, standard interest rates and regular contract fees apply.",
    checked: "22 December 2026",
    faqs: [
      { q: "When does Webull Premium stop?", a: "Webull says you retain access to Premium features until the end of your current billing cycle." },
      { q: "What changes after it expires?", a: "Webull says standard interest rates and regular contract fees apply once the subscription expires." },
      { q: "Where is the Cancel button on desktop?", a: "Webull says at the bottom left of the Subscription Management section, under Account and the Premium button." }
    ],
    references: []
  },
  "bolt-new": {
    title: "How to cancel a Bolt.new subscription",
    description: "Step-by-step guide to cancel Bolt.new from the Billing & usage page. The plan stays active until the billing period ends, then drops to the Free plan.",
    lead: "Bolt says a cancelled plan stays active until the end of the billing period and unused tokens remain available during that time.",
    checked: "22 December 2026",
    faqs: [
      { q: "Is downgrading to Free different from cancelling?", a: "No. Bolt's billing article says downgrading to the Free plan is the same as cancelling." },
      { q: "Can I undo a cancellation?", a: "Before it takes effect, yes. Bolt says to click Resume subscription under Billing details." },
      { q: "What happens to my tokens?", a: "Bolt says unused tokens stay available until the period ends. After that the limit drops to the Free-tier level." }
    ],
    references: []
  },
  "fathom": {
    title: "How to cancel Fathom Premium",
    description: "Step-by-step guide to cancel Fathom Premium from Settings by downgrading to Free. Team plans are cancelled by email, and charges stop at the billing date.",
    lead: "Fathom says the subscription ends at the end of the billing date and no further charges are attempted. Team plans are cancelled by email.",
    checked: "22 December 2026",
    faqs: [
      { q: "When does Fathom Premium end?", a: "Fathom says at the end of the billing date, after you click Cancel Plan or Downgrade to Free." },
      { q: "Can I cancel immediately?", a: "Fathom says to contact help@fathom.video if you need the plan cancelled at once." },
      { q: "How do I cancel a Team plan?", a: "Not in Settings. Fathom says to reach out to success@fathom.video." }
    ],
    references: []
  },
  "goodnotes-pro": {
    title: "How to cancel Goodnotes on Android, Windows or web",
    description: "Step-by-step guide to cancel Goodnotes Pro in the app you subscribed from. Cancel at least one day before renewal; deleting the account does not cancel it.",
    lead: "Goodnotes says deleting your account or uninstalling the app does not cancel the renewal. Cancel at least one day before the renewal date.",
    checked: "22 December 2026",
    faqs: [
      { q: "Does deleting my Goodnotes account cancel the subscription?", a: "No. Goodnotes says deleting the account or uninstalling the app will not cancel the renewal." },
      { q: "Why is there no Manage Subscription option?", a: "Goodnotes says you may be signed in to a different account, or using the app from a different store than you subscribed in." },
      { q: "How late can I cancel?", a: "Goodnotes says anytime at least one day before each renewal date. You keep access until the subscription expires." }
    ],
    references: []
  },
  "splice-sounds": {
    title: "How to cancel or pause a Splice plan",
    description: "Step-by-step guide to cancel Splice Sounds from the plans page. Unspent credits expire 28 days after the final billing period; a pause keeps them instead.",
    lead: "Splice says unspent credits expire 28 days after the final billing period. Sounds you already purchased stay yours to use and re-download.",
    checked: "22 December 2026",
    faqs: [
      { q: "What happens to my Splice credits?", a: "Splice says unspent credits expire 28 days after the final billing period. Resubscribing within 28 days restores them." },
      { q: "Can I pause instead of cancelling?", a: "Yes. Splice says you can pause for up to two months, with no charge and no credit spending during the pause." },
      { q: "Do I keep the sounds I downloaded?", a: "Splice says you can still use, access and re-download sounds you have already purchased." }
    ],
    references: []
  },
  "landr-studio": {
    title: "How to cancel a LANDR Studio plan",
    description: "Step-by-step guide to cancel LANDR Studio in your account settings under Plans & Credits. Monthly and yearly plans auto-renew until you change them there.",
    lead: "LANDR says Studio plans auto-renew by default. Monthly and yearly plans are cancelled in your account settings under Plans & Credits.",
    checked: "22 December 2026",
    faqs: [
      { q: "Does LANDR Studio renew by itself?", a: "Yes. LANDR says Studio plans are set to auto-renew by default." },
      { q: "Where is the cancel option?", a: "LANDR says in your account settings under Plans & Credits. Click Manage on your plan." },
      { q: "Does this cover yearly plans?", a: "Yes. LANDR's article says both monthly and yearly plans can be cancelled there." }
    ],
    references: []
  },
  "v0-by-vercel": {
    title: "How to cancel a v0 subscription",
    description: "Step-by-step guide to cancel V0 by Vercel from Settings, then Billing. Select the right team or personal scope first; the plan ends with the billing period.",
    lead: "v0 says cancelling moves the account to the free plan at the end of the current billing period. Select the right scope first.",
    checked: "22 December 2026",
    faqs: [
      { q: "Why can't I find my v0 plan?", a: "Check the scope. v0 says to select the team or personal scope whose subscription you want to cancel, top left." },
      { q: "When does the paid plan stop?", a: "v0 says the account moves to the free plan at the end of the current billing period." },
      { q: "Where is Cancel Plan?", a: "In Settings, under Billing, in the Current Plan section." }
    ],
    references: []
  },
  "pluralsight": {
    title: "How to cancel a Pluralsight Skills subscription",
    description: "Step-by-step guide to cancel Pluralsight from the Subscription & Billing tab. Apple and Google purchases are cancelled in those stores, not on the website.",
    lead: "Pluralsight says cancelling stops the next charge and paid access continues until the expiration date. Cancelling a free trial ends access immediately.",
    checked: "22 December 2026",
    faqs: [
      { q: "What can I access after cancelling?", a: "Pluralsight says paid content and features stay available until your subscription's expiration date." },
      { q: "Is cancelling the same as deleting my account?", a: "No. Pluralsight says you can still log in, and your history and certificates of completion stay." },
      { q: "What happens if I cancel a free trial?", a: "Pluralsight says you lose access to paid content and features immediately." }
    ],
    references: []
  },
  "sketch": {
    title: "How to cancel Sketch and keep your documents",
    description: "Step-by-step guide to cancel Sketch as a Workspace Admin from Settings, then Billing. Download documents within 90 days, before the Workspace is deleted.",
    lead: "Sketch says documents become read-only after cancellation and the Workspace is permanently deleted 90 days later. Download what you need first.",
    checked: "22 December 2026",
    faqs: [
      { q: "Who can cancel a Sketch subscription?", a: "A Workspace Admin, from the web app. Sketch says to contact support if you no longer have the Admin email address." },
      { q: "How long do my documents stay?", a: "Sketch says it permanently deletes the Workspace and all documents 90 days after cancellation or expiration." },
      { q: "Can I come back?", a: "Within 90 days, if you have not deleted the Workspace yourself. Sketch says to contact its support team." }
    ],
    references: []
  },
  "lovable": {
    title: "How to cancel Lovable by downgrading to Free",
    description: "Step-by-step guide to cancel Lovable. There is no cancel button: open Plans & credit usage, select Manage, then Downgrade to free. iOS plans go through Apple.",
    lead: "Lovable says there is no cancel button. You cancel by downgrading to Free, and the paid plan stays active until the billing period ends.",
    checked: "22 December 2026",
    faqs: [
      { q: "Where is the cancel button?", a: "There is none. Lovable says you cancel by selecting Manage on your plan card, then Downgrade to free." },
      { q: "What happens to my unused credits?", a: "Lovable says monthly and rollover credits cannot be used on Free. Top-up and bonus credits stay usable until they expire." },
      { q: "I subscribed in the iOS app. How do I cancel?", a: "Through Apple. Lovable says the plan card then shows Managed by App Store, and only the member who subscribed can cancel." }
    ],
    references: []
  },
  "ideogram": {
    title: "How to cancel Ideogram before the next renewal",
    description: "Step-by-step guide to cancel Ideogram from Wallet & Billing. Cancel at least 5 days before the renewal date; iOS app subscriptions are cancelled with Apple.",
    lead: "Ideogram says to cancel at least 5 days before your renewal date, or the next charge may still be processed. It does not offer refunds.",
    checked: "22 December 2026",
    faqs: [
      { q: "How late can I cancel?", a: "Ideogram's terms require cancelling five days before the renewal date. Later than that, the next charge may still go through." },
      { q: "Does Cancel downgrade stop my subscription?", a: "No. Ideogram says that only removes a scheduled move to a lower plan. Use Manage billing to stop renewal." },
      { q: "I subscribed in the iOS app. Can I cancel on the website?", a: "No. Ideogram says cancelling on the website will not stop Apple's charges. Cancel in the App Store." }
    ],
    references: []
  },
  "hey-email": {
    title: "How to cancel HEY email and close the account",
    description: "Step-by-step guide to cancel Hey Email from Billing & Invoices in a desktop browser. Cancelling stops renewal; closing the account is a separate step.",
    lead: "HEY says cancelling stops renewal and keeps the account open until the period ends. Closing the account is a separate step that ends access at once.",
    checked: "22 December 2026",
    faqs: [
      { q: "Is cancelling the same as closing my HEY account?", a: "No. HEY says cancelling stops renewal. Close This Account appears afterwards and ends access right away." },
      { q: "What happens to my email after the account closes?", a: "HEY says it keeps account data for 30 days, then permanently deletes emails, contacts and attachments." },
      { q: "Can I get a refund for a recent renewal?", a: "HEY says only once the account is closed. Cancel, close, then contact support from your backup email address." }
    ],
    references: []
  },
  "trainerroad": {
    title: "How to cancel TrainerRoad on the web or with Apple",
    description: "Step-by-step guide to cancel TrainerRoad from Account, then Membership, on the website. Apple purchases are cancelled with Apple; training history is kept.",
    lead: "TrainerRoad says cancelling stops auto-renewal immediately and you keep access until the end of the paid period. Your training history is kept.",
    checked: "22 December 2026",
    faqs: [
      { q: "Can I cancel in the TrainerRoad mobile app?", a: "No. TrainerRoad says direct subscriptions must be cancelled on its website. Apple purchases are cancelled in iOS Settings." },
      { q: "Do I lose my workout history?", a: "Not by cancelling. TrainerRoad says it saves your login and workout history. Deleting the account removes them." },
      { q: "What about a refund in the first 30 days?", a: "TrainerRoad says new members select Refund Payment on the Membership page instead of Cancel Subscription." }
    ],
    references: []
  },
  "monarch-money": {
    title: "How to cancel Monarch Money on web, Apple or Google",
    description: "Step-by-step guide to cancel Monarch Money from Settings, then Billing, on the web. App store plans are cancelled with Apple or Google; your data is kept.",
    lead: "Monarch says you keep access for the time left on your subscription and your data is not deleted. Financial connections disconnect after 30 days.",
    checked: "22 December 2026",
    faqs: [
      { q: "Why is there no option to cancel?", a: "Monarch says you are likely a household member. Only the household admin can cancel the subscription." },
      { q: "Can I pause Monarch instead?", a: "No. Monarch says subscriptions cannot be paused or frozen." },
      { q: "I pay through the App Store. Can Monarch cancel it?", a: "No. Monarch says it cannot see or manage App Store subscriptions, so cancellations and refunds go through Apple." }
    ],
    references: []
  },
  "udio": {
    title: "How to cancel a Udio subscription",
    description: "Step-by-step guide to cancel Udio from your account page. Cancellation takes effect at the end of the monthly or yearly cycle, and you keep full use till then.",
    lead: "Udio says a cancellation takes effect at the end of your monthly or yearly cycle, and you have full use of the subscription until then.",
    checked: "22 December 2026",
    faqs: [
      { q: "When does a Udio cancellation take effect?", a: "Udio says at the end of your monthly or yearly cycle, depending on which one you signed up for." },
      { q: "Can I move to a cheaper plan instead?", a: "Yes. Udio says a downgrade starts at the beginning of the next cycle, at the new tier's rate." },
      { q: "Where do I change the plan?", a: "Udio says to visit udio.com/account and select Manage subscription." }
    ],
    references: []
  },
  "jottacloud": {
    title: "How to downgrade Jottacloud to the free plan",
    description: "Step-by-step guide to downgrade Jottacloud to the free plan. Get your storage under 5 GB and empty the trash first, then change the plan under Subscriptions.",
    lead: "Jottacloud says your total storage must be below the free limit of 5 GB before you can downgrade. Copy anything you need before deleting it.",
    checked: "22 December 2026",
    faqs: [
      { q: "Why can't I downgrade yet?", a: "Jottacloud says total storage must be under the 5 GB free limit, with the trash emptied." },
      { q: "Where is the downgrade option?", a: "In your account settings under Subscriptions, according to Jottacloud's help article." },
      { q: "Do deleted files still count?", a: "Until you empty the trash. Jottacloud says to do this on its website to fully remove them." }
    ],
    references: []
  },
  "incogni": {
    title: "How to cancel Incogni auto-renewal",
    description: "Step-by-step guide to cancel Incogni auto-renewal from Billing & plans. Check first whether a partner or an app store bills you, and when access ends.",
    lead: "Incogni says cancelling stops renewal and you keep access until the current period ends. It does not refund by itself.",
    checked: "22 December 2026",
    faqs: [
      { q: "Can I still use Incogni after cancelling?", a: "Incogni says yes, until the subscription you paid for expires." },
      { q: "I bought Incogni with NordVPN or Surfshark. Where do I cancel?", a: "Incogni says to contact that company's customer support. The same applies to Coveron." },
      { q: "Does cancelling give me a refund?", a: "No. Incogni's article says cancelling only stops renewal, and points to a separate refund article for recent purchases." }
    ],
    references: []
  },
  "lunch-money": {
    title: "How to cancel or pause Lunch Money",
    description: "Step-by-step guide to cancel Lunch Money from the Billing page. Compare pausing with cancelling, and choose what happens to your data when you leave.",
    lead: "Lunch Money lets you pause instead of cancelling. When you cancel, you choose whether your data is kept until the period ends or deleted at once.",
    checked: "22 December 2026",
    faqs: [
      { q: "Is pausing different from cancelling?", a: "Yes. Lunch Money says a pause stops charges and keeps your data, but you give up your current plan and price." },
      { q: "What happens to my data when I cancel?", a: "You choose: keep it until the end of the current subscription period, or delete it immediately." },
      { q: "Where is the cancel option?", a: "On the Billing page, which Lunch Money says is reached through Settings." }
    ],
    references: []
  },
  "tunnelbear": {
    title: "How to cancel TunnelBear on the web or an app store",
    description: "Step-by-step guide to cancel TunnelBear from the Overview tab of your account. Check where you paid first: app store plans are cancelled with Apple or Google.",
    lead: "TunnelBear says unlimited data continues until the period ends, and that cancelling does not trigger a refund.",
    checked: "22 December 2026",
    faqs: [
      { q: "Do I need to cancel a two-year or three-year plan?", a: "TunnelBear says no. Those plans are non-recurring and do not renew." },
      { q: "I subscribed in the iPhone or Android app. Where do I cancel?", a: "Through Apple or Google Play. TunnelBear's article links the instructions for each." },
      { q: "How do I know it worked?", a: "TunnelBear says you should receive a confirmation email when the cancellation has been processed." }
    ],
    references: []
  },
  "whimsical": {
    title: "How to cancel a Whimsical plan",
    description: "Step-by-step guide to cancel Whimsical from the workspace Billing page. Only admins can cancel, and paid benefits last until the cycle you paid for ends.",
    lead: "Whimsical says your files are not deleted and paid benefits continue until the end of the billing cycle you have already paid for.",
    checked: "22 December 2026",
    faqs: [
      { q: "Why can't I open the billing page?", a: "Whimsical says only workspace admins can. Also check that you have selected the workspace that holds the subscription." },
      { q: "Can I undo the cancellation?", a: "Before the plan ends, Whimsical says to go back to Billing and click Resume plan." },
      { q: "Will there be another invoice?", a: "Possibly. Whimsical says editors added during the current period are billed on a final invoice." }
    ],
    references: []
  },
  "n8n-cloud": {
    title: "How to cancel n8n Cloud and keep your workflows",
    description: "Step-by-step guide to cancel n8n Cloud from the Billing page. Download your workflows first: the instance stops when the period you paid for ends.",
    lead: "n8n says the instance keeps working until the end of the billing period, then stops and is deleted five days later. Download your workflows first.",
    checked: "22 December 2026",
    faqs: [
      { q: "Do my workflows keep running after I cancel?", a: "Until the end of the billing period you paid for. n8n says they stop after that, including scheduled and webhook-triggered ones." },
      { q: "How long are backups kept?", a: "n8n says up to 90 days after the subscription ends. After that they cannot be restored." },
      { q: "Can I come back later?", a: "n8n says resubscribing within 90 days restores the instance from the latest available backup." }
    ],
    references: []
  },
  "motley-fool-stock-advisor": {
    title: "How to cancel Motley Fool Stock Advisor",
    description: "Step-by-step guide to cancel Motley Fool Stock Advisor from account settings. Review the immediate access warning and find Member Services if you need help.",
    lead: "The Motley Fool warns that cancellation ends premium access immediately. Check whether you need access before you confirm.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will I keep access until my renewal date?", a: "The published cancellation article warns of immediate loss of access. Check the terms shown for your membership." },
      { q: "What if I have more than one service?", a: "Check the service name against the purchase confirmation before changing anything." },
      { q: "Who can confirm my status?", a: "Use the Member Services link in the cancellation article and ask for the status of Stock Advisor." }
    ],
    references: []
  },
  "wordpress-com": {
    title: "How to cancel WordPress.com renewal safely",
    description: "Step-by-step guide to cancel WordPress.com renewal from Active Upgrades. Check the expiration notice and understand how immediate removal affects access.",
    lead: "Cancelling renewal lets a purchase run to expiry. Immediate removal ends it sooner. Export important site content before making changes.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is my cancelled plan still listed?", a: "It remains active until expiry. Look for the date on the purchase page." },
      { q: "Should I remove it immediately?", a: "Only consider removal if you intend to end access now. Cancellation alone stops future renewals." },
      { q: "Will this also cancel my domain?", a: "Check every purchase separately. Use the domain instructions linked from WordPress.com support." }
    ],
    references: []
  },
  "criterion-channel": {
    title: "How to cancel Criterion Channel before renewal",
    description: "Step-by-step guide to cancel Criterion Channel on the website or find your TV billing provider. Check when a free trial or paid viewing period ends.",
    lead: "Criterion’s terms say to cancel by the day before the next billing date. Check where you subscribed before opening the website.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will I lose the rest of my trial?", a: "Criterion says access continues through the trial or current paid period." },
      { q: "What if the cancellation option is missing?", a: "Check another account or a receipt from a mobile or TV platform." },
      { q: "Is the first click enough?", a: "No. The official web instructions include a second selection to finish cancellation." }
    ],
    references: [
      { label: "Criterion cancellation terms, section 3.4", url: "https://www.criterion.com/terms" }
    ]
  },
  "viaplay": {
    title: "How to cancel a Viaplay package in Iceland",
    description: "Step-by-step guide to cancel Viaplay in Iceland. Check your package end time, remaining commitment and where to cancel if a TV provider bills you.",
    lead: "These instructions cover Viaplay Iceland. A commitment period can keep payments due after you request cancellation.",
    checked: "21 December 2026",
    faqs: [
      { q: "Does cancellation erase the account?", a: "Viaplay says the account remains available after the package ends." },
      { q: "Why is the end date later than I expected?", a: "A campaign or commitment can change the end date. Remaining fees can still apply through a commitment period." },
      { q: "Where can I check the exact time?", a: "The confirmation shows when viewing ends. Check the spam folder if the email is missing." }
    ],
    references: []
  },
  "benzinga-pro": {
    title: "How to request Benzinga Pro cancellation",
    description: "Step-by-step guide to request Benzinga Pro cancellation through official chat or email. Identify the correct plan and ask for written confirmation.",
    lead: "Benzinga directs Pro customers to its support team. A sent message alone does not establish that billing has stopped.",
    checked: "21 December 2026",
    faqs: [
      { q: "What can I write?", a: "Please cancel my Benzinga Pro subscription and confirm the date my access ends and whether any further payment is due." },
      { q: "Where is the support email?", a: "Use the address in Benzinga’s official article so you have the current contact." },
      { q: "Should I assume I keep access through the month?", a: "The short support article does not specify an access deadline. Ask the team to confirm yours." }
    ],
    references: []
  },
  "parsec-warp": {
    title: "How to check Parsec Warp renewal with support",
    description: "Step-by-step guide to checking Parsec Warp renewal with support. Identify the individual plan and request written confirmation of your final billing date.",
    lead: "Warp is an individual plan. We could verify the support request form, but could not confirm a current self-service cancellation sequence for Warp.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I use a Teams cancellation guide?", a: "Parsec lists Warp separately for individuals. Team billing controls may not apply." },
      { q: "Does submitting the form cancel Warp?", a: "The form sends a request. Wait for an explicit confirmation or complete any further steps support gives you." },
      { q: "What details should I provide?", a: "Start with the plan name and account email. Avoid sending passwords or full payment details." }
    ],
    references: [
      { label: "Parsec plans for individuals and teams", url: "https://parsec.app/pricing" }
    ]
  },
  "beatport": {
    title: "How to cancel a Beatport streaming subscription",
    description: "Step-by-step guide to cancel Beatport streaming in My Subscriptions. Find the annual plan tab, decline a downgrade and check the final billing date.",
    lead: "Beatport recommends leaving 24 to 48 hours before renewal to account for time zones. Annual plans appear on a separate tab.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is my annual plan missing?", a: "Select Yearly in My Subscriptions to see the annual plan and its controls." },
      { q: "Does choosing a downgrade stop the subscription?", a: "Beatport offers a downgrade separately. Use Continue Cancellation to finish ending the subscription." },
      { q: "Can I reverse the change?", a: "Beatport says you can reactivate through My Subscriptions before the billing cycle ends." }
    ],
    references: []
  },
  "smugmug": {
    title: "How to cancel SmugMug and check your closure date",
    description: "Step-by-step guide to cancel SmugMug on a computer or through Apple. Back up your photos, review the closure warning and check the dashboard date.",
    lead: "Cancelling a direct SmugMug subscription schedules account closure. Save and check your photo backups before you confirm.",
    checked: "21 December 2026",
    faqs: [
      { q: "How soon should I back up photos?", a: "Before cancellation. SmugMug warns that recovery time can be short after closure." },
      { q: "Where can I verify the date?", a: "Look for the closure notice in your Dashboard and the cancellation confirmation." },
      { q: "Can I change my mind?", a: "SmugMug describes a resubscription option before closure takes effect. Contact support promptly if the site has closed." }
    ],
    references: [
      { label: "Apple subscriptions", url: "https://support.apple.com/en-us/118428" }
    ]
  },
  "flickr-pro": {
    title: "How to cancel Flickr Pro and protect your photos",
    description: "Step-by-step guide to cancel Flickr Pro on the web or Android. Check free account limits before downgrading and verify the cancellation by email.",
    lead: "Back up your uploads before cancelling. Flickr warns that content above free account limits can be deleted after the downgrade.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will Pro end today?", a: "Flickr says Pro benefits continue until the subscription expires. Then the account becomes free." },
      { q: "Are my photos safe after the switch?", a: "Uploads that exceed the free limits are at risk. Check the current limits and your backups before switching." },
      { q: "What if I cannot find the button?", a: "Use the contact link in Flickr’s cancellation article to request help." }
    ],
    references: []
  },
  "pdf-expert-premium": {
    title: "How to cancel PDF Expert Premium on Mac or iPhone",
    description: "Step-by-step guide to cancel PDF Expert Premium on Mac, iPhone or iPad. Find the right billing account for a website purchase or an App Store subscription.",
    lead: "Check where you bought the plan. Readdle recommends cancelling at least 24 hours before renewal.",
    checked: "21 December 2026",
    faqs: [
      { q: "Where is the renewal date?", a: "Check account details or the billing section for a website plan. Apple lists App Store plans in Subscriptions." },
      { q: "Can Readdle cancel my Apple purchase?", a: "Apple manages App Store billing. Use the Apple Account shown on your receipt." },
      { q: "What if Cancel is missing beside my website plan?", a: "Readdle says this means renewal is already off for that plan. Check that the account matches your receipt." }
    ],
    references: []
  },
  "vercel-pro": {
    title: "How to cancel Vercel Pro and move to Hobby",
    description: "Step-by-step guide to cancel Vercel Pro and downgrade to Hobby. Review project access, team membership, stores and domains before confirming the change.",
    lead: "The owner making the downgrade stays on the team. Vercel removes other members, so check who needs project access before continuing.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will my teammates keep access?", a: "Only the owner performing the downgrade remains on that team." },
      { q: "What if I already have a Hobby team?", a: "Vercel may require a merge or deletion. Stop and review both teams and their projects before making that decision." },
      { q: "Does the downgrade move domains automatically?", a: "No. Vercel instructs you to transfer connected domains and stores before proceeding." }
    ],
    references: []
  },
  "beatstars-pro": {
    title: "How to cancel BeatStars Pro instead of pausing",
    description: "Step-by-step guide to cancel BeatStars Pro from your account or app store. Check the three business day deadline and finish cancellation past the pause offer.",
    lead: "BeatStars asks you to cancel at least three business days before your recurring billing date. A one-month pause is temporary.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is the cancellation option missing?", a: "BeatStars lists mobile billing and an overdue balance as possible explanations. Check the receipt and payment status." },
      { q: "Will my account close?", a: "Cancelling the plan leaves the BeatStars account open." },
      { q: "How long can I use Pro?", a: "Benefits continue through the current billing period." }
    ],
    references: []
  },
  "boosteroid": {
    title: "How to cancel Boosteroid or check if it renews",
    description: "Step-by-step guide to cancel Boosteroid in Plan details. Check which payment methods do not renew and how to confirm cancellation after the survey.",
    lead: "Check how you paid. Boosteroid lists iDEAL, Bancontact and Paysafecard payments as non-recurring.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is the cancel button missing?", a: "Boosteroid hides it for the non-recurring payment methods listed above. Check your receipt before assuming another payment method works the same way." },
      { q: "Can I play after cancelling?", a: "Access remains active for the rest of the paid period." },
      { q: "Is the survey the last step?", a: "After submitting it, check the status in your account to verify cancellation." }
    ],
    references: []
  },
  "nytimes-games": {
    title: "How to cancel NYTimes Games through an app store",
    description: "Step-by-step guide to cancel NYTimes Games through Apple or Google Play. Match the receipt to the right account and check whether renewal is already off.",
    lead: "These steps cover NYT Games subscriptions billed by Apple or Google Play. For direct newspaper billing, use the publisher contact on your receipt.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why does the store say NYT Games?", a: "The mobile app is listed as NYT Games: Wordle & Crossword. Match the listing with your receipt." },
      { q: "What does a red expiry message mean on Apple?", a: "Apple says the subscription is already cancelled." },
      { q: "Can I uninstall the game instead?", a: "Google Play says uninstalling an app leaves the subscription active. Cancel through the billing provider." }
    ],
    references: [
      { label: "Google Play cancellation", url: "https://support.google.com/googleplay/answer/7018481?hl=en" },
      { label: "NYT Games for iOS", url: "https://apps.apple.com/us/app/nyt-games-wordle-crossword/id307569751" },
      { label: "NYT Games for Android", url: "https://play.google.com/store/apps/details?id=com.nytimes.crossword" }
    ]
  },
  "carrd-pro": {
    title: "How to turn off Carrd Pro automatic renewal",
    description: "Step-by-step guide to cancel Carrd Pro automatic renewal in the dashboard. Check the Current Plan controls and learn how to renew manually later.",
    lead: "Automatic renewal is optional on Carrd. Check the setting before changing your payment details.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why does Carrd show Turn On Auto-Renew?", a: "That option enables automatic renewal. Leave it alone if you want renewal to stay off." },
      { q: "Does Carrd use my account balance?", a: "Carrd can use the balance to renew a plan automatically. A saved payment method can also fund that balance." },
      { q: "Can I renew later?", a: "Yes. Carrd offers Renew Now on the account page for manual renewal." }
    ],
    references: []
  },
  "ultimate-guitar-pro": {
    title: "How to cancel Ultimate Guitar Pro on iOS or Android",
    description: "Step-by-step guide to cancel Ultimate Guitar Pro if Apple or Google Play billed you. Find the correct account and check whether renewal has stopped.",
    lead: "Use the store named on the receipt. These steps cover app store subscriptions only. Direct website purchases need the billing provider on the receipt.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why can I still open the app?", a: "Opening the app does not show whether another payment is scheduled. Check the subscription record at the store." },
      { q: "What if Apple shows an expiry date in red?", a: "Apple says a red expiration message means the plan has already been cancelled." },
      { q: "Can I cancel a website payment in Google Play?", a: "These instructions apply to Google Play purchases. Check the merchant on your website receipt for the correct billing contact." }
    ],
    references: [
      { label: "Google Play cancellation", url: "https://support.google.com/googleplay/answer/7018481?hl=en" },
      { label: "Ultimate Guitar for iOS", url: "https://apps.apple.com/us/app/ultimate-guitar-chords-tabs/id357828853" },
      { label: "Ultimate Guitar for Android", url: "https://play.google.com/store/apps/details?id=com.ultimateguitar.ugpro" }
    ]
  },
  "ticktick-premium": {
    title: "How to cancel TickTick Premium on iPhone or Android",
    description: "Step-by-step guide to cancel TickTick Premium through Apple or Google Play. Check the store account and find billing details for a Stripe purchase.",
    lead: "TickTick has separate billing routes. A subscription bought through Stripe may be missing from your mobile store.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can TickTick cancel an Apple plan for me?", a: "TickTick directs iOS customers to manage the subscription through Apple." },
      { q: "Why does Stripe show payment settings?", a: "The billing portal also handles card changes. Check the actual renewal status before leaving." },
      { q: "Will uninstalling TickTick stop Google Play billing?", a: "No. Google requires cancellation in the purchasing account." }
    ],
    references: [
      { label: "Google Play cancellation", url: "https://support.google.com/googleplay/answer/7018481?hl=en" },
      { label: "Apple cancellation", url: "https://support.apple.com/en-us/118428" }
    ]
  },
  "gamma": {
    title: "How to cancel Gamma and check the right workspace",
    description: "Step-by-step guide to cancel Gamma from workspace billing on desktop or mobile. Find a missing subscription and verify cancellation with the Reactivate option.",
    lead: "Check the workspace name first. A Free workspace can sit alongside a paid one under the same login.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is Billing missing?", a: "An upgrade banner in place of Billing usually means this workspace is on Free." },
      { q: "Why is cancellation disabled?", a: "Gamma says you may need the billing administrator to cancel for this workspace." },
      { q: "When does the plan switch to Free?", a: "Paid access lasts through the current billing period." }
    ],
    references: []
  },
  "linktree-pro": {
    title: "How to cancel Linktree Pro and return to Free",
    description: "Step-by-step guide to cancel Linktree Pro from Plans or your app store. Pick the right profile, confirm the change and see when paid features end.",
    lead: "If you have several Linktrees, select the one on the bill before cancelling. Purchases made through a mobile store must be managed there.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will my Linktree disappear?", a: "Linktree says the profile moves to the Free plan when the paid billing cycle ends." },
      { q: "What if I change my mind?", a: "Before the cycle ends, you can return to Plans and select Reactivate." },
      { q: "Why is the plan missing?", a: "Check the selected Linktree and whether a mobile store manages billing." }
    ],
    references: [
      { label: "Apple cancellation", url: "https://support.apple.com/en-us/118428" },
      { label: "Google Play cancellation", url: "https://support.google.com/googleplay/answer/7018481?hl=en" }
    ]
  },
  "dropout": {
    title: "How to cancel Dropout without pausing your plan",
    description: "Step-by-step guide to cancel Dropout on the website, skip the pause offer and confirm by email. Find the right route for Roku, Apple, Google or Amazon.",
    lead: "Dropout website subscribers must finish in a browser. For a TV or mobile purchase, check the original store first.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is the option missing in the app?", a: "A subscription purchased on the Dropout website must be cancelled there." },
      { q: "Does pausing prevent every future charge?", a: "A pause only suspends renewal for the chosen period. Complete cancellation if you want it stopped." },
      { q: "When does viewing access end?", a: "Dropout says you can watch until the next billing cycle." }
    ],
    references: []
  },
  "google-photos-storage": {
    title: "How to cancel Google Photos Storage in Google One",
    description: "Step-by-step guide to cancel Google Photos Storage through Google One on Android. Check your storage limit first to avoid blocked backups and email.",
    lead: "Check your storage before reducing it. If you exceed the new allowance, Photos backups can stop and Gmail can lose the ability to send or receive mail.",
    checked: "21 December 2026",
    faqs: [
      { q: "Do I lose the extra space right away?", a: "Google says the paid storage lasts through the subscription term." },
      { q: "What if I am over the limit?", a: "New photo and video backups can stop. Check your usage and make a separate backup before removing any files." },
      { q: "Can I keep a smaller plan?", a: "Google One also offers storage downgrades. Compare the smaller allowance with your current usage." }
    ],
    references: [
      { label: "Apple cancellation", url: "https://support.apple.com/en-us/118428" }
    ]
  },
  "crunchyroll-premium": {
    title: "How to cancel Crunchyroll Premium by billing provider",
    description: "Step-by-step guide to cancel Crunchyroll Premium. Check Membership Info, finish website cancellation and find the right store for a third-party purchase.",
    lead: "Your billing provider determines where to stop renewal. Signing out or removing the payment method leaves the membership active.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is cancellation missing in the app?", a: "Crunchyroll says the app option depends on how you subscribed. Check Membership Info on the website." },
      { q: "Can I still watch Premium after cancelling?", a: "Direct subscribers keep benefits until the current billing period ends." },
      { q: "What if I cannot sign in with my Amazon account?", a: "Check whether the subscription belongs to Prime Video. Manage that purchase with Amazon." }
    ],
    references: []
  },
  "liveone": {
    title: "How to cancel LiveOne Plus or Premium",
    description: "Step-by-step guide to cancel LiveOne on a computer or through Apple or Google Play. Finish the downgrade to Basic and check the expiration date.",
    lead: "For direct card or PayPal billing, finish the downgrade to Basic. Check the account page for the result.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is there a second downgrade step?", a: "LiveOne lists the move to Basic as the last action for direct billing." },
      { q: "How do I check that cancellation worked?", a: "The account page should show the cancellation status and expiration date." },
      { q: "What changes for Tesla listening?", a: "LiveOne says ad-free music without listening limits in Tesla vehicles requires an active Plus or Premium plan." }
    ],
    references: [
      { label: "Apple cancellation", url: "https://support.apple.com/en-us/118428" },
      { label: "Google Play cancellation", url: "https://support.google.com/googleplay/answer/7018481?hl=en" }
    ]
  },
  "linear": {
    title: "How to cancel Linear and check Free plan limits",
    description: "Step-by-step guide to cancel Linear in workspace billing. Check the issue limit and admin access changes before your team moves to the Free plan.",
    lead: "Review workspace permissions before cancelling. Linear says every member becomes an admin on the Free plan.",
    checked: "21 December 2026",
    faqs: [
      { q: "Does cancellation delete issues?", a: "Linear says cancelling does not delete existing work. Check the issue limit before relying on creating more." },
      { q: "When does an annual subscription end?", a: "The change applies at the end of the billing year. Monthly plans change at the end of the billing month." },
      { q: "Can we get a partial refund?", a: "Linear says it does not offer refunds for cancellations during a subscription period." }
    ],
    references: []
  },
  "khan-academy": {
    title: "Khan Academy donations and Khanmigo cancellation",
    description: "Step-by-step guide to stop a recurring Khan Academy donation or cancel Khanmigo. Check the receipt date, find the right account and confirm the change.",
    lead: "Check whether your receipt is for a donation or a Khanmigo subscription. The two payments have different controls.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is the donation missing?", a: "Check the address used to donate. Khan Academy says most newer recurring gifts use its donation portal." },
      { q: "Does cancelling Khanmigo stop donations?", a: "These payments are managed separately. Check your donation settings if you also make a recurring gift." },
      { q: "How long can I use Khanmigo?", a: "Access continues to the end of your billing period. Cancel before the renewal date to avoid another payment." }
    ],
    references: [
      { label: "Khanmigo cancellation instructions", url: "https://support.khanacademy.org/hc/en-us/articles/21192603565453-How-do-I-cancel-my-Khanmigo-subscription" }
    ]
  },
  "sofi-plus": {
    title: "How to cancel SoFi Plus in the app or online",
    description: "Step-by-step guide to cancel SoFi Plus on the web or in the app. Find Membership & Rewards and check how long your benefits last after cancellation.",
    lead: "Use the Plus membership controls. SoFi provides separate paths for the app and website.",
    checked: "21 December 2026",
    faqs: [
      { q: "Where is the app shortcut?", a: "Look for the Plus icon at the top of Home, then open the gear icon." },
      { q: "When do my benefits stop?", a: "SoFi says benefits continue until the end of the billing cycle if you cancel during it." },
      { q: "Do I need to close an account?", a: "The published Plus instructions use membership settings. You can follow those steps without requesting account closure." }
    ],
    references: []
  },
  "etsy-plus": {
    title: "How to cancel Etsy Plus and return to Standard",
    description: "Step-by-step guide to cancel Etsy Plus in Shop Manager. Check the date your shop returns to Etsy Standard and what happens to unused monthly credits.",
    lead: "Your shop returns to Etsy Standard when the Plus cycle ends. Check your credits before that date.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will my shop close?", a: "Etsy says the shop returns to Standard when the Plus term ends." },
      { q: "Can I use the current benefits until then?", a: "Yes. Your subscription dashboard shows the final day of access." },
      { q: "Do unused credits carry over?", a: "Etsy Plus credits expire each cycle. Review the remaining credits before the cycle ends." }
    ],
    references: []
  },
  "pubg-plus": {
    title: "Is PUBG Plus a recurring charge?",
    description: "Step-by-step guide to checking a PUBG Plus purchase. Identify the BATTLEGROUNDS upgrade, compare it with your receipt and investigate a repeating charge.",
    lead: "PUBG describes BATTLEGROUNDS Plus as a one-time upgrade. There is no monthly renewal to cancel for that purchase.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is there no monthly cancellation button?", a: "The official announcement describes Plus as a single purchase." },
      { q: "Does the original launch price still apply?", a: "Do not rely on the launch price. PUBG later announced changes to the purchase options, including in-game currencies." },
      { q: "What should I check for a second charge?", a: "Compare both receipts and transaction dates. The product name and merchant can help you distinguish separate purchases." }
    ],
    references: [
      { label: "PUBG update on Plus purchase options", url: "https://pubg.com/en/news/10041?category=notice" }
    ]
  },
  "make-com": {
    title: "How to cancel Make.com and protect team access",
    description: "Step-by-step guide to cancel Make.com as an owner or admin. Review which team stays, check the Free plan limits and find the confirmation email.",
    lead: "Free supports one team. Check which team you want to retain and whether you already own another Free organisation before confirming.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can a regular team member cancel?", a: "Make restricts cancellation to owners and admins." },
      { q: "Do unused credits move to Free?", a: "Make says unused credits do not transfer when you move to Free." },
      { q: "What if I have several organisations?", a: "Only one can have the Free plan. Review the warning carefully because scenarios cannot run in an unlicensed organisation." }
    ],
    references: []
  },
  "loopcloud": {
    title: "How to check Loopcloud renewal and save your files",
    description: "Step-by-step guide to reviewing Loopcloud renewal with support. Back up cloud files and check what happens to your points and purchased samples.",
    lead: "Back up your own cloud files before cancelling. Loopcloud says stored files may be deleted after a retention period of up to 90 days.",
    checked: "21 December 2026",
    faqs: [
      { q: "What happens to unused points?", a: "Loopcloud freezes unused points until you subscribe again." },
      { q: "Can I keep the samples I bought?", a: "Yes. The FAQ distinguishes purchased samples from your own uploaded cloud files." },
      { q: "Is there a verified cancel button?", a: "The public FAQ explains retention but does not establish a current button sequence. Ask support to confirm the route for your plan." }
    ],
    references: [
      { label: "Loopcloud account and plan options", url: "https://www.loopcloud.com/cloud/subscriptions/plans" }
    ]
  },
  "raycast-pro": {
    title: "How to cancel Raycast Pro on the web or iOS",
    description: "Step-by-step guide to cancel Raycast Pro from Account Settings or the iOS App Store. Check when you return to Free and what happens to AI credits.",
    lead: "Raycast directs iOS purchases to Apple. For subscriptions started on the website, use Raycast Account Settings.",
    checked: "21 December 2026",
    faqs: [
      { q: "When will I return to Free?", a: "Raycast keeps paid benefits active through the current term, then moves you to Free." },
      { q: "Can I use remaining AI credits on Free?", a: "The manual says you need an active paid subscription to use credits." },
      { q: "Can Raycast cancel my Apple purchase?", a: "Raycast says an iOS subscription must be managed through your iOS device." }
    ],
    references: []
  },
  "melodics": {
    title: "How to cancel Melodics before the next payment",
    description: "Step-by-step guide to cancel Melodics online or with Apple. Find the correct account, check the renewal deadline and see when trial or paid access ends.",
    lead: "Melodics recommends allowing at least 24 hours before renewal. Check whether Apple or Melodics took your payment.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is the cancel option missing?", a: "Check whether you used a different account or paid through the App Store." },
      { q: "Does my trial stop immediately?", a: "Melodics says access continues through the trial or the period already paid for." },
      { q: "How early should I cancel?", a: "Allow at least 24 hours before the next renewal to avoid another charge." }
    ],
    references: []
  },
  "nike-run-club": {
    title: "Is Nike Run Club part of a paid membership?",
    description: "Step-by-step guide to checking a charge you associate with Nike Run Club. Review Nike’s free membership and identify the merchant on your receipt.",
    lead: "Nike lists Run Club among its membership apps and says membership is free. Check what was billed before trying to cancel anything.",
    checked: "21 December 2026",
    faqs: [
      { q: "Is there a standard Nike membership fee?", a: "Nike says membership is free." },
      { q: "Why does the receipt matter?", a: "The merchant and product identify what you paid for. Using Run Club alone cannot explain a recurring charge." },
      { q: "Should I delete my Nike account?", a: "Identify the billed product first. Removing a Nike account cannot verify the status of a separate subscription." }
    ],
    references: [
      { label: "Nike Run Club overview", url: "https://www.nike.com/nrc-app" }
    ]
  },
  "wynk-music": {
    title: "How to check a Wynk Music charge with Airtel",
    description: "Step-by-step guide to checking a Wynk Music charge on your Airtel bill. Identify the active service, request cancellation and confirm whether it will renew.",
    lead: "Start with the latest bill. We could not verify a current Wynk cancellation menu. These steps cover charges billed by Airtel in India.",
    checked: "21 December 2026",
    faqs: [
      { q: "Does a Wynk offer mean I am paying for Apple Music?", a: "Airtel announced Apple Music offers for Wynk Premium users. That announcement alone cannot identify the subscription on your bill." },
      { q: "What if another provider billed me?", a: "Use the provider named on the receipt. Airtel can only clarify its own billing." },
      { q: "How can I check that it stopped?", a: "Ask for the effective date and written confirmation. Compare the next bill with the last charge." }
    ],
    references: [
      { label: "Airtel announcement about Wynk Premium", url: "https://www.airtel.in/press-release/08-2024/airtel-and-apple-enter-into-a-strategic-partnership-to-bring-exclusive-offers" }
    ]
  },
  "wow-presents-plus": {
    title: "How to cancel WOW Presents Plus instead of pausing",
    description: "Step-by-step guide to cancel WOW Presents Plus on the website. Skip the pause offer, complete the final confirmation and find the route for TV payments.",
    lead: "Pausing only delays renewal. If you subscribed on the website, finish cancellation in a browser.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I stop a website plan in the app?", a: "WOW requires web subscribers to cancel on the website." },
      { q: "Will I lose access today?", a: "WOW says viewing continues until the next billing date after cancellation." },
      { q: "What if I only paused?", a: "A pause lasts for the selected period. Return to the billing settings and finish cancellation if you want renewal off." }
    ],
    references: []
  },
  "runescape-membership": {
    title: "How to cancel RuneScape Membership by character",
    description: "Step-by-step guide to cancel RuneScape Membership for the right character. Find Jagex subscriptions, legacy sign-in and the Steam or mobile billing route.",
    lead: "The same Jagex account can list different characters. Check which character has the membership before you change it.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is my character missing?", a: "Check whether you signed in with the original RuneScape login or the Jagex account linked to that character." },
      { q: "Where do Steam payments go?", a: "Jagex directs Steam purchases to Steam subscription management." },
      { q: "What if I cannot sign in?", a: "Use the login help or Talk to us option on the official subscription page before making changes to another account." }
    ],
    references: []
  },
  "educative": {
    title: "How to cancel Educative automatic renewal",
    description: "Step-by-step guide to cancel Educative renewal from the Transactions page. Check how long you keep course access and what happens to your current payment.",
    lead: "Look in Transactions for the renewal control. Ending renewal lets you finish courses during the time you have already paid for.",
    checked: "21 December 2026",
    faqs: [
      { q: "Do I need to finish my course first?", a: "No. Educative says course access continues through the current subscription period." },
      { q: "Will cancelling an annual plan refund the remaining months?", a: "Educative’s subscription FAQ says cancelling during a paid term does not refund that payment." },
      { q: "What date should I record?", a: "Keep the end of the original paid term so you know when subscription access ends." }
    ],
    references: []
  },
  "eight-sleep": {
    title: "How to cancel Eight Sleep Autopilot in the app",
    description: "Step-by-step guide to cancel Eight Sleep Autopilot in the app. Find the plan under Profile and check which Pod controls remain after membership ends.",
    lead: "Manual temperature control remains available. Scheduled adjustments and other Autopilot features depend on membership.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I still change the temperature?", a: "Eight Sleep says the manual dial remains available for each side of the bed." },
      { q: "What happens to my alarms?", a: "Membership features such as vibration and thermal alarms, automatic adjustments and sleep reports become unavailable after the paid term." },
      { q: "When does cancellation take effect?", a: "The current billing cycle remains active. Cancellation applies to the next cycle." }
    ],
    references: []
  },
  "mixcloud-premium": {
    title: "How to cancel Mixcloud Premium in a browser",
    description: "Step-by-step guide to cancel Mixcloud Premium on desktop or in a mobile browser. Find My billing info, choose the right plan and confirm the end date.",
    lead: "Use a browser on your phone or computer. Mixcloud does not offer direct cancellation in its mobile app.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I use my phone?", a: "Yes. Open the Mixcloud website in a mobile browser and use the payment settings." },
      { q: "Why are several plans listed?", a: "The portal lists current subscriptions. Match the plan you want to stop before choosing cancellation." },
      { q: "When will Premium end?", a: "Mixcloud says the change takes effect at the next renewal date. Complete it before the payment is due." }
    ],
    references: []
  },
  "rise-sleep": {
    title: "How to cancel Rise Sleep renewal in the RISE app",
    description: "Step-by-step guide to cancel Rise Sleep through the RISE app, Apple or Google Play. Find a missing web subscription and confirm where to stop renewal.",
    lead: "Web purchases are managed inside the RISE app. They do not appear in your phone’s store subscriptions.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is the plan missing from Apple or Google?", a: "Check whether you bought it on the RISE website. Those plans are managed through the app." },
      { q: "Can I delete my account to stop payment?", a: "RISE says deleting the account or app leaves the subscription active." },
      { q: "Which confirmation should I keep?", a: "Keep the confirmation from the place where you completed cancellation, either RISE or your app store." }
    ],
    references: []
  },
  "domestika-plus": {
    title: "How to stop Domestika Plus renewal",
    description: "Step-by-step guide to cancel Domestika Plus on the web, Android or iPhone. Find the renewal setting and check the date your paid Plus membership ends.",
    lead: "Where you started Plus determines where to finish. An iOS purchase sends you to the App Store.",
    checked: "21 December 2026",
    faqs: [
      { q: "When do Plus benefits end?", a: "You remain a Plus member until the end of the period you paid for." },
      { q: "Can I check the date again?", a: "Domestika shows the date in your account after cancellation." },
      { q: "Can I turn renewal back on?", a: "Domestika lets you reactivate renewal in the same profile section." }
    ],
    references: []
  },
  "sleep-cycle-premium": {
    title: "How to cancel Sleep Cycle Premium by receipt",
    description: "Step-by-step guide to cancel Sleep Cycle Premium with Paddle, FastSpring or your app store. Use your receipt to find the billing provider and stop renewal.",
    lead: "Check the merchant on your receipt. Sleep Cycle web orders can be billed by Paddle or FastSpring, each with its own cancellation route.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why is Premium missing from my app store?", a: "A web reseller may have taken the payment. Check the merchant in the purchase confirmation." },
      { q: "Can I just remove the app?", a: "No. You need to stop the subscription with the provider that billed you." },
      { q: "Who handles app store refunds?", a: "Direct Apple and Google Play refund requests to the store where you purchased Premium." }
    ],
    references: []
  },
  "krisp": {
    title: "How to cancel a Krisp subscription or team plan",
    description: "Step-by-step guide to cancel Krisp using Downgrade in the billing dashboard. Check when paid features end and what happens to other members of your team.",
    lead: "Krisp uses a downgrade to stop the paid plan. On a team account, the change also affects teammates.",
    checked: "21 December 2026",
    faqs: [
      { q: "Why can I still use paid features?", a: "Krisp applies the downgrade at the end of your current cycle." },
      { q: "Does this affect my teammates?", a: "Yes. Team members also move off the paid plan." },
      { q: "Who can restore a paid team plan?", a: "Krisp says a team administrator can subscribe again for the team." }
    ],
    references: []
  },
  "garmin-connect-plus": {
    title: "How to cancel Garmin Connect+ in the account portal",
    description: "Step-by-step guide to cancel Garmin Connect+ in the Garmin Account Management Portal. Find the service plan, choose Cancel Plan and confirm the change.",
    lead: "Garmin separates changing the billing interval from ending a subscription. Use Cancel Plan to stop Connect+.",
    checked: "21 December 2026",
    faqs: [
      { q: "Does switching to monthly stop renewal?", a: "No. Changing the payment interval is a separate action from cancelling." },
      { q: "Which plan should I choose?", a: "Look specifically for Garmin Connect+ before opening Manage." },
      { q: "Is selecting Cancel Plan the final step?", a: "Garmin lists a separate Confirm action after you choose to cancel." }
    ],
    references: []
  },
  "seeking-alpha-premium": {
    title: "How to cancel Seeking Alpha Premium",
    description: "Step-by-step guide to cancel Seeking Alpha Premium in Account Settings. Reveal hidden subscription details and check your next billing date before you cancel.",
    lead: "Use Show Details if you cannot see the subscription controls in your account.",
    checked: "21 December 2026",
    faqs: [
      { q: "Do annual plans end immediately?", a: "Seeking Alpha says both monthly and annual cancellations take effect at the end of the current billing period." },
      { q: "Where can I find past charges?", a: "Account Settings includes previous invoices and subscription history." },
      { q: "Will the plan stop by itself?", a: "Seeking Alpha says subscriptions renew automatically unless you cancel. Check the status before the billing date." }
    ],
    references: []
  },
  "roll20-plus": {
    title: "How to cancel Roll20 Plus by switching to Free",
    description: "Step-by-step guide to cancel Roll20 Plus by selecting Free. Check which game features pause and how the lower storage limit affects your uploaded assets.",
    lead: "Choose Free to stop renewal. Review your storage usage first so you know whether you can upload more assets after the change.",
    checked: "21 December 2026",
    faqs: [
      { q: "When does Plus access end?", a: "You can use Plus until the existing subscription expires." },
      { q: "What happens to my maps?", a: "Roll20 hides subscription features after the downgrade. It says features such as Dynamic Lighting lines return if you subscribe again." },
      { q: "Can I still use files over the new limit?", a: "Existing uploads remain usable. If you exceed the lower quota, you need to free space before adding new assets." }
    ],
    references: []
  },
  "oura-membership": {
    title: "How to cancel Oura Membership and keep your data",
    description: "Step-by-step guide to cancel Oura Membership in Membership Hub. Check whether renewal is off and understand how account deletion affects your saved data.",
    lead: "Choose membership cancellation if you want to keep your data. Deleting the account permanently removes the account and its data.",
    checked: "21 December 2026",
    faqs: [
      { q: "Will I lose my history?", a: "Oura retains your data if you keep the account. Your saved information becomes available again when you rejoin." },
      { q: "Can I stop during the complimentary month?", a: "Oura says you can avoid the charge by cancelling before the complimentary month ends." },
      { q: "When does paid access end?", a: "After the complimentary month, monthly and annual plans continue through the current paid cycle." }
    ],
    references: []
  },
  "tradingview-essential": {
    title: "How to cancel TradingView Essential on the web",
    description: "Step-by-step guide to stop TradingView Essential renewal for a website purchase. Find Subscriptions, check the billing deadline and confirm your paid access.",
    lead: "TradingView advises cancelling at least 24 hours before your next billing date. These instructions cover subscriptions bought on its website.",
    checked: "21 December 2026",
    faqs: [
      { q: "Can I still use my paid features?", a: "TradingView says you can use the plan for the rest of the paid period." },
      { q: "Should I wait until the billing date?", a: "Allow at least 24 hours before the next billing date, as TradingView recommends." },
      { q: "Does this cover a mobile store purchase?", a: "These steps cover website billing only. Check the original receipt for the store that took the payment." }
    ],
    references: []
  },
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
