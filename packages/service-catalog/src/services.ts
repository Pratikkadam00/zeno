import type { CancellationDifficulty, Money, ServiceRecord, SubscriptionCategory } from "@zeno/shared";

export type ServiceCategory =
  | "streaming"
  | "ai_tools"
  | "productivity"
  | "gaming"
  | "health"
  | "finance"
  | "education"
  | "music"
  | "cloud"
  | "security"
  | "other";

export interface Service {
  id: string;
  name: string;
  slug: string;
  logoColor: string;
  website: string;
  cancelUrl: string;
  cancelDifficulty: CancellationDifficulty;
  category: ServiceCategory;
  defaultMonthlyPrice: number | null;
  defaultAnnualPrice: number | null;
  freeTrialDays: number | null;
  cancelGuide: string[];
  supportEmail: string | null;
  supportPhone: string | null;
}

export type ServiceInput = {
  id?: string;
  name: string;
  slug?: string;
  logoColor?: string;
  website: string;
  cancelUrl: string;
  cancelDifficulty: CancellationDifficulty;
  category: ServiceCategory;
  defaultMonthlyPrice?: number | null;
  defaultAnnualPrice?: number | null;
  freeTrialDays?: number | null;
  cancelGuide?: string[];
  supportEmail?: string | null;
  supportPhone?: string | null;
};

const now = "2026-05-24T00:00:00.000Z";
const logoColors = ["#2563EB", "#7C3AED", "#0D9488", "#F59E0B", "#EF4444", "#15803D", "#F43F5E", "#64748B"];

// Expansion rows synthesize /account. Send users to the known site instead.
export function isGuessedCancelUrl(website: string, cancellationUrl: string | undefined): boolean {
  return cancellationUrl === `${website.replace(/\/$/, "")}/account`;
}

const spotifySteps = [
  "Sign in to the Spotify account used for Premium",
  "Open Manage your plan",
  "If a partner manages the plan, follow the partner link instead",
  "Choose Cancel subscription and complete the prompts",
  "Check when Premium ends on your account page"
];

const cancellationHelp: Record<string, string> = {
  "flo-premium": "https://help.flo.health/hc/en-us/articles/360057837892-How-do-I-cancel-a-web-subscription",
  "mediafire-pro": "https://mediafire.zendesk.com/hc/en-us/articles/206396458-Canceling-a-Subscription",
  "webull-premium": "https://www.webull.com/help/faq/11064-Subscription-and-Fees",
  "bolt-new": "https://support.bolt.new/account-and-subscription/billing",
  "fathom": "https://help.fathom.video/en/articles/5290753",
  "goodnotes-pro": "https://support.goodnotes.com/hc/en-us/articles/7942745861775-Cancel-Trial-or-Subscription-on-Android-Windows-or-Web",
  "splice-sounds": "https://support.splice.com/en/articles/8652611-how-do-i-cancel-my-splice-plan",
  "landr-studio": "https://support.landr.com/hc/en-us/articles/6578740378007-How-do-I-cancel-my-LANDR-Studio-subscription",
  "v0-by-vercel": "https://v0.app/docs/account",
  "pluralsight": "https://help.pluralsight.com/hc/en-us/articles/24357203231508-Canceling-an-individual-subscription",
  "sketch": "https://www.sketch.com/support/subscriptions/manage/cancel-trial-or-subscription/",
  "lovable": "https://docs.lovable.dev/introduction/manage-subscription",
  "ideogram": "https://docs.ideogram.ai/plans-and-billing/billing-and-subscriptions/cancelling-your-subscription",
  "hey-email": "https://help.hey.com/article/749-how-do-i-cancel-my-hey-account",
  "trainerroad": "https://support.trainerroad.com/hc/en-us/articles/115002725763-How-to-Cancel-Your-Subscription-or-Delete-Your-Account",
  "monarch-money": "https://help.monarch.com/hc/en-us/articles/22342836013204-Canceling-Your-Subscription",
  "udio": "https://help.udio.com/en/articles/10739199-changing-or-canceling-your-subscription",
  "jottacloud": "https://docs.jottacloud.com/en/articles/1292921-how-do-i-downgrade-my-jottacloud-account",
  "incogni": "https://support.incogni.com/hc/en-us/articles/4904006901522-How-to-cancel-the-automatic-renewal-of-my-Incogni-subscription",
  "lunch-money": "https://support.lunchmoney.app/settings/payment-methods",
  "tunnelbear": "https://help.tunnelbear.com/hc/en-us/articles/360007372431-How-do-I-cancel-my-subscription",
  "whimsical": "https://help.whimsical.com/billing/cancel",
  "n8n-cloud": "https://support.n8n.io/article/i-want-to-cancel-my-subscription",
  "motley-fool-stock-advisor": "https://support.fool.com/hc/en-us/articles/360000237587-How-do-I-cancel-my-subscription",
  "wordpress-com": "https://wordpress.com/support/manage-purchases/cancel-a-purchase/",
  "criterion-channel": "https://criterionchannel.zendesk.com/hc/en-us/articles/29448929126940-How-do-I-cancel-my-subscription",
  "viaplay": "https://help.viaplay.com/is/cancel-package/",
  "benzinga-pro": "https://help.benzinga.com/en/articles/2180657-how-do-i-cancel-benzinga-pro",
  "parsec-warp": "https://support.parsec.app/hc/en-us/requests/new",
  "beatport": "https://support.beatport.com/hc/en-us/articles/4412624512020-How-can-I-cancel-my-subscription",
  "smugmug": "https://www.smugmughelp.com/hc/en-us/articles/18212207203604-Cancel-your-subscription",
  "flickr-pro": "https://www.flickrhelp.com/hc/en-us/articles/4404058166548-Cancel-your-Flickr-Pro-subscription",
  "pdf-expert-premium": "https://support.readdle.com/pdfexpert/en_US/billing-subscription/check-your-subscription-status",
  "vercel-pro": "https://vercel.com/docs/plans/pro-plan",
  "beatstars-pro": "https://help.beatstars.com/hc/en-us/articles/360000499654-How-Do-I-Cancel-My-Paid-Subscription",
  "boosteroid": "https://help.boosteroid.com/en/content/how-to-cancel-my-subscription-AY4Hp",
  "nytimes-games": "https://support.apple.com/en-us/118428",
  "carrd-pro": "https://carrd.com/docs/pro/auto-renewing",
  "ultimate-guitar-pro": "https://support.apple.com/en-us/118428",
  "ticktick-premium": "https://help.ticktick.com/articles/7055792921664028672",
  "gamma": "https://help.gamma.app/en/articles/8568920-how-do-i-manage-or-cancel-my-gamma-subscription",
  "linktree-pro": "https://linktr.ee/help/articles/5434081-cancel-linktree-plan",
  "dropout": "https://watch.dropout.tv/help/articles/how-do-i-cancel-my-subscription",
  "google-photos-storage": "https://support.google.com/googleone/answer/9056360?hl=en",
  "crunchyroll-premium": "https://help.crunchyroll.com/hc/en-us/articles/17931128982164-How-do-I-cancel-my-membership",
  "liveone": "https://support.liveone.com/hc/en-us/articles/29678909248539-Can-I-cancel-my-LiveOne-subscription",
  "linear": "https://linear.app/docs/billing-and-plans",
  "khan-academy": "https://support.khanacademy.org/hc/en-us/articles/202483820-How-can-I-manage-or-cancel-my-recurring-donation",
  "sofi-plus": "https://support.sofi.com/hc/en-us/articles/33190212205965-How-do-I-cancel-SoFi-Plus",
  "etsy-plus": "https://help.etsy.com/hc/en-us/articles/360001589928-What-is-Etsy-Plus?segment=selling",
  "pubg-plus": "https://pubg.com/en-asia/news/383",
  "make-com": "https://help.make.com/cancel-your-subscription",
  "loopcloud": "https://www.loopcloud.com/cloud/faq",
  "raycast-pro": "https://manual.raycast.com/billing",
  "melodics": "https://support.melodics.com/en/articles/6880119-how-to-manage-your-melodics-plan-and-payments",
  "nike-run-club": "https://www.nike.com/membership/",
  "wynk-music": "https://www.airtel.in/contact-us/",
  "wow-presents-plus": "https://www.wowpresentsplus.com/help/articles/how-do-i-cancel-my-subscription",
  "runescape-membership": "https://support.runescape.com/hc/en-gb/articles/43699154194705-Managing-Subscriptions",
  "educative": "https://www.educative.io/faq/subscription-faq",
  "eight-sleep": "https://help.eightsleep.com/en_us/can-i-cancel-my-autopilot-membership-Bkbr7s9rn",
  "mixcloud-premium": "https://help.mixcloud.com/hc/en-us/articles/360004030660-How-do-I-cancel-my-subscription",
  "rise-sleep": "https://help.risescience.com/hc/en-us/articles/4405170267287-How-do-I-cancel-my-RISE-subscription",
  "domestika-plus": "https://support.domestika.org/hc/en-us/articles/4417474796817-I-don-t-want-to-renew-my-Domestika-Plus-how-can-I-do-this",
  "sleep-cycle-premium": "https://support.sleepcycle.com/hc/en-us/articles/207392945-How-To-Cancel-a-Premium-Subscription",
  "krisp": "https://help.krisp.ai/hc/en-us/articles/4404752755730-Cancel-the-subscription-for-your-Krisp-account",
  "garmin-connect-plus": "https://support.garmin.com/en-AU/?faq=6c11hgZZ2I3ynVwjJ9JQD9",
  "seeking-alpha-premium": "https://help.seekingalpha.com/premium/how-can-i-manage-my-subscription",
  "roll20-plus": "https://help.roll20.net/hc/en-us/articles/28498997049879-Cancelling-and-Refunding-Subscriptions",
  "oura-membership": "https://support.ouraring.com/hc/en-us/articles/4409086524819-Oura-Membership",
  "tradingview-essential": "https://www.tradingview.com/support/solutions/43000471719-i-d-like-to-cancel-the-automatic-renewal-of-my-subscription-that-was-purchased-through-the-website/",
  "magnific-ai": "https://www.magnific.com/ai/docs/subscriptions-and-refunds",
  "supabase-pro": "https://supabase.com/docs/guides/platform/manage-your-subscription",
  "render": "https://render.com/docs/team-members",
  "topaz-photo-ai": "https://docs.topazlabs.com/sales-account-licensing/your-account/managing-your-subscriptions2.20",
  "krea-ai": "https://www.krea.ai/terms",
  "simply-piano": "https://piano-help.hellosimply.com/en/articles/2636337-turn-off-the-subscription-renewal-for-simply-piano",
  "railway": "https://docs.railway.com/pricing/faqs",
  "chess-com-premium": "https://support.chess.com/en/articles/8609289-how-can-i-update-my-membership",
  "obsidian-sync": "https://obsidian.md/help/Help+and+support",
  "topaz-video-ai": "https://docs.topazlabs.com/sales-account-licensing/your-account/managing-your-subscriptions2.20",
  "wasabi": "https://docs.wasabi.com/docs/deleting-an-account",
  "gta-plus": "https://support.rockstargames.com/articles/6Rxf9J6yBYRq0ePEOP2el4/how-to-cancel-gta",
  "natural-cycles": "https://help.naturalcycles.com/hc/en-us/articles/360003315113-Subscription-renewal-cancellation-and-refund-policy",
  "angel-studios-guild": "https://support.angel.com/hc/en-us/articles/41498182511639-How-Do-I-Cancel-My-Guild-Membership",
  "nba-league-pass": "https://support.watch.nba.com/hc/en-us/articles/115000590674-Cancelling-your-NBA-League-Pass",
  "m1-plus": "https://help.m1.com/en/articles/9331935-historical-m1-plus-billing",
  "linkedin-learning": "https://www.linkedin.com/help/learning/answer/a703768",
  "down-dog-yoga": "https://www.downdogapp.com/contact-us/",
  "notability-plus": "https://support.gingerlabs.com/en-us/articles/16636498-troubleshooting-payment-issues-apple-app-store",
  "clue-plus": "https://support.helloclue.com/hc/en-us/articles/115005209523-How-can-I-cancel-my-subscription",
  "simplifi-by-quicken": "https://support.simplifi.quicken.com/en/articles/3412542-how-to-cancel-and-get-a-refund-for-quicken-simplifi"
};

const guideOverrides: Record<string, string[]> = {
  "flo-premium": [
    "Check your receipt. Flo Health or Stripe on it means a website purchase. An Apple or Google purchase is cancelled in that store; Flo has an article for each.",
    "In the Flo app, tap your Profile icon at the top left. Tap See your Premium benefits to open the Subscription Hub.",
    "Tap Manage Subscription and follow the prompts to cancel your plan.",
    "Without the app, log in on Flo's website, tap your Profile icon and choose Subscriptions. If neither works, use the Contact us button with your receipt."
  ],
  "mediafire-pro": [
    "Log in to MediaFire using a web browser. Click the down arrow next to your user name in the upper left corner and select Account settings.",
    "In the Account Details section, click Edit. On the Account and Billing Information screen, click Cancel Subscription.",
    "Review the cancellation page and click Continue Cancellation. Select a reason and click Cancel My Subscription.",
    "Note your next billing date. MediaFire says premium features are removed then. Its article is undated, so contact support if the screens differ."
  ],
  "webull-premium": [
    "On the mobile app, go to Menu and select Webull Premium. Tap Subscription Management and cancel there.",
    "On the desktop app or WebTrade, go to Account and select the Premium button.",
    "Click the Cancel button in the bottom left of the Subscription Management section.",
    "Check Subscription Management for the end of your billing cycle. Webull says standard interest rates and regular contract fees apply after that."
  ],
  "bolt-new": [
    "Log in to Bolt. In the sidebar on the homepage, click your account or workspace name, then click Subscription.",
    "On the Billing & usage page, under Billing details, click Cancel subscription. Click Yes, cancel.",
    "Select a reason and click Continue cancelling. In the Before you go dialog, click Cancel subscription.",
    "Check Billing & usage for the end date. Until then, Resume subscription under Billing details undoes the cancellation."
  ],
  "fathom": [
    "Check your plan type. Fathom says a Team plan is cancelled by emailing success@fathom.video.",
    "For an individual plan, log in to your Fathom account and head to Settings. Scroll down to Premium Features.",
    "Click Downgrade to Free. Then click Cancel Plan to complete the downgrade.",
    "Note your billing date. Fathom says the subscription ends then and no further charges are attempted."
  ],
  "goodnotes-pro": [
    "Use the Goodnotes app from the store where you first subscribed: Galaxy Store, Google Play, Microsoft Store or the web. Sign in with the same account and sign-in method.",
    "Open the Goodnotes menu on the upper right. Tap your name to open Manage Account, then Subscription.",
    "Tap Manage Subscription, then Cancel Subscription. A Google Play plan can also be cancelled in the Google Play app under Payments and Subscriptions.",
    "Do this at least one day before the renewal date. An App Store plan is cancelled on your iPhone or iPad; Goodnotes has a separate article for it."
  ],
  "splice-sounds": [
    "Decide whether a pause is enough. Splice says you can pause a plan for up to two months without being charged.",
    "Spend the credits you want to use. Splice says unspent credits expire 28 days after the final billing period.",
    "Sign in and visit the plans page. Select the cancel button for your subscription.",
    "Go through the cancellation survey to the end. The plan stays active until the current billing period ends."
  ],
  "landr-studio": [
    "Sign in to LANDR and open your account settings.",
    "Go to Plans & Credits and find your LANDR Studio plan.",
    "Click Manage on the plan and choose to cancel it. LANDR's article does not list the screens after this, so follow what is shown.",
    "Return to Plans & Credits and check the plan no longer shows a renewal. Contact LANDR support through its help centre if it does."
  ],
  "v0-by-vercel": [
    "Select the scope whose subscription you want to cancel, using the dropdown at the top left of the page.",
    "Open the user menu in the bottom-left corner and click Settings.",
    "Click Billing in the sidebar. In the Current Plan section, click Cancel Plan.",
    "Check the Current Plan section afterwards. v0 says the account moves to the free plan at the end of the current billing period."
  ],
  "pluralsight": [
    "Check where you subscribed. A plan bought through Apple or Google is managed on that platform, not on Pluralsight's website.",
    "Sign in to your Skills account. Click your avatar in the navigation menu and click Account settings, then the Subscription & Billing tab.",
    "Click Cancel, then Yes, cancel my plan, then Confirm cancellation. The steps shown are Pluralsight's for the United States; other regions have their own tab in the article.",
    "Check the expiration date on the same tab. If it says you have the Free limited library, there is no subscription to cancel."
  ],
  "sketch": [
    "Log in to Sketch on the web as an Admin. Click the Switch Workspace icon in the top left corner and check the right Workspace name is showing.",
    "Click the Settings icon at the top of the left sidebar, then click Billing.",
    "Click Cancel Subscription and confirm. The confirmation prompt gives the exact date your access ends.",
    "Download the documents you need. Sketch says they are read-only after cancellation and the Workspace is deleted after 90 days."
  ],
  "lovable": [
    "On the web, go to Workspace settings, then Plans & credit usage. Workspace owners and admins can do this. On a phone, use the browser, not the Lovable app.",
    "Select Manage on your plan card. If the card says Managed by App Store, cancel through Apple instead.",
    "Select Downgrade to free and complete the downgrade flow. The credits dropdown cannot be used for this.",
    "Check the plan card for the pending change. Until the period ends, the dialog shows Cancel downgrade if you change your mind."
  ],
  "ideogram": [
    "Check where you subscribed. An iOS app subscription is cancelled in the App Store. For a team, switch to the team's workspace; only the team owner can cancel.",
    "Click your avatar at the bottom of the sidebar and select Wallet & Billing. Note the Renews on date and cancel at least 5 days before it.",
    "Click Manage billing on the plan card. In the billing portal, open your plan under Active plans and click Cancel plan, then Cancel plan again to confirm.",
    "Wait for the Plan canceled page, which shows the date your access ends. The cancellation is done once you see it."
  ],
  "hey-email": [
    "In a desktop browser, go to app.hey.com/accounts and click your HEY email address. Click Export Your Data first to save your emails and contacts.",
    "Click Billing & Invoices, then Close your account. Click OK, cancel my subscription.",
    "Read the confirmation, which shows your subscription's last day. You keep access until that date.",
    "To leave sooner, return to Billing & Invoices and click Close This Account. HEY deletes emails, contacts and attachments 30 days after closure."
  ],
  "trainerroad": [
    "Check how you pay. A subscription bought through Apple is cancelled in iOS Settings: tap your name, then Subscriptions, TrainerRoad and Cancel Subscription.",
    "For a direct subscription, log in to the TrainerRoad website, not the mobile app. Click Account in the left-hand navigation, then Membership.",
    "Select Cancel Subscription. A new member in the first 30 days selects Refund Payment instead.",
    "Leave Delete Account alone unless you want your rides and plan progress removed. On a legacy rate, cancelling gives that rate up."
  ],
  "monarch-money": [
    "Check who bills you. An Apple plan is cancelled in the Settings app under your name, then Subscriptions. A Google Play plan is cancelled in the Play Store under Payments & subscriptions.",
    "For direct billing, open Monarch on the web and go to Settings, then Billing. Select Manage subscription.",
    "Select Cancel subscription at the bottom of the window. Choose a reason, pass any offer, and select Cancel subscription again to confirm.",
    "If there is no cancel option, ask your household admin. Monarch keeps your data, but financial connections disconnect after 30 days."
  ],
  "udio": [
    "Sign in and visit udio.com/account.",
    "To pay less without leaving, select Manage subscription. Udio says a downgrade starts at the beginning of your next cycle.",
    "To stop renewal, select Cancel subscription and complete the prompts.",
    "Check the end date on your account page. Udio says you have full use of the subscription until the cycle ends."
  ],
  "jottacloud": [
    "Copy the files you want to keep to another place and check the copies open.",
    "Delete files in Jottacloud until your total storage is below the 5 GB free limit.",
    "Log in to the Jottacloud website and empty the trash, so deleted files stop counting.",
    "Open your account settings and go to Subscriptions. Downgrade the account there. A plan bought in a phone app is cancelled in the App Store or Google Play."
  ],
  "incogni": [
    "Check where you bought Incogni. A plan bought through NordVPN, Coveron or Surfshark is cancelled with that company's support. An app store purchase is cancelled in Google Play or the App Store.",
    "For a direct purchase, log in to Incogni. Open the menu under your email address and choose Billing & plans, then the Subscription & billing tab.",
    "Click Manage billing next to your plan name. Select Cancel subscription and follow the steps on screen.",
    "Check the date your plan ends. If the option is missing, use the Contact Us button in Incogni's article."
  ],
  "lunch-money": [
    "Sign in to Lunch Money on the web. Open Settings and go to the Billing page.",
    "Decide between pausing and cancelling. Lunch Money says a pause stops charges and keeps your data, but gives up your current plan and price.",
    "To leave, choose the option to cancel your subscription. Pick whether to keep your data until the current period ends or delete it immediately.",
    "Make your own copy of anything you need before choosing deletion. Then check the subscription details shown on the Billing page."
  ],
  "tunnelbear": [
    "Check where you paid. A plan bought in the iPhone or Android app is cancelled through Apple or Google Play. A two-year or three-year plan does not renew, so there is nothing to cancel.",
    "For a card purchase on the website, log in to your TunnelBear account and select the Overview tab.",
    "Click Cancel, choose a reason and click Cancel Subscription. Wait for the downgrade to finish.",
    "Look for the confirmation email. A TunnelBear for Teams account is cancelled by its administrator from the Teams account page."
  ],
  "whimsical": [
    "Select the workspace that has the paid plan. Only workspace admins can open billing.",
    "Open Billing, found under the workspace name in the top left corner.",
    "Next to your plan, click Manage plan and select Cancel plan. Review the Free plan limits and the date your plan ends, then click Downgrade.",
    "Return to Billing to check the end date. If you added editors this period, expect one final invoice."
  ],
  "n8n-cloud": [
    "Download a copy of your workflows first. n8n says a workflow is in a backup only after it has been saved.",
    "Open the Billing page in the n8n Cloud console and click Cancel plan.",
    "Confirm in the prompt. When it is done, the Cancel plan button is replaced by a Resubscribe button.",
    "Note when your billing period ends. n8n says workflows stop then and the instance is deleted five days later."
  ],
  "motley-fool-stock-advisor": [
    "Sign in with the email associated with your Stock Advisor purchase.",
    "Follow the account settings link in the official cancellation article. Identify Stock Advisor before changing your membership.",
    "Review the cancellation terms, especially when access stops. Continue only when ready to lose premium access.",
    "Keep the confirmation. If the subscription is missing or the terms are unclear, contact Member Services through the same article."
  ],
  "wordpress-com": [
    "Open Billing in WordPress.com and select Active Upgrades. Choose the specific plan or add-on. Domains have separate instructions.",
    "On the purchase page, find the cancellation section at the bottom. Click Cancel.",
    "Read what will change, tick the confirmation box and choose Cancel subscription. Complete the survey to finish.",
    "Return to the purchase page and look for the expiry notice. The purchase can still appear in Active Upgrades until then."
  ],
  "criterion-channel": [
    "For a direct purchase, sign in at CriterionChannel.com and select the round profile icon at the top right.",
    "Open Subscription and find Current plan. Choose Cancel Subscription.",
    "Select the cancellation option again to complete the request. Save the date your trial or paid period ends.",
    "For Apple, Google Play, Roku or Amazon billing, use the matching link in Criterion’s article and cancel with that provider."
  ],
  "viaplay": [
    "For direct billing, sign in through a browser and open My account. Look under Package information.",
    "Choose Cancel package for the active package and complete the prompts.",
    "Check the confirmation screen and email. Record the exact date and time your package ends.",
    "If Apple or a TV provider bills you, request cancellation from that provider. If no plan appears, also check your sign-in email."
  ],
  "benzinga-pro": [
    "Open the official Benzinga Pro cancellation article. Check that your receipt names Benzinga Pro.",
    "Use the blue chat bubble at the lower right or the email link in the article.",
    "Ask to cancel the Pro subscription. Include the account email and ask for the effective date and whether another charge is due.",
    "Keep the reply that confirms cancellation. Follow up if you receive only an automated acknowledgement."
  ],
  "parsec-warp": [
    "Check the plan on your receipt. Confirm it is Warp before following instructions intended for a Teams or Enterprise account.",
    "Open the official Parsec request form. Select the request type that best matches your billing question.",
    "Ask support how to stop Warp renewal for your account. Request the effective date and written confirmation when it has been stopped.",
    "Follow the instructions in the reply. Keep the confirmation and check the renewal status before assuming the request is complete."
  ],
  "beatport": [
    "Sign in and hover over your avatar. Open My Subscriptions.",
    "For an annual plan, select Yearly so the cancellation option appears. Choose Cancel Plan for the right subscription.",
    "Review which features will end. To stop the plan, choose Continue Cancellation and complete the confirmation.",
    "Record the next billing date. Beatport says access continues until that date after cancellation."
  ],
  "smugmug": [
    "If you signed up through the iOS app, use Apple subscriptions. For a direct plan, sign in on a computer and open Site Settings.",
    "Under Site, choose Manage Subscription and Add-Ons. Select Cancel My Subscription and then Proceed.",
    "Read the account closure warning. Only confirm closure if you are ready for the site to close when the term ends.",
    "Keep the confirmation and check the final closure date on your Dashboard. If you made a mistake, contact support immediately."
  ],
  "flickr-pro": [
    "Review the free account limits linked in the official article. Make a separate copy of important uploads and check it opens.",
    "At least one day before billing, open your profile photo and choose Settings. Find Membership status.",
    "Open Manage your Pro subscription. Choose Cancel your subscription or Cancel Plan on Android. Finish the prompts.",
    "Look for a confirmation email. Web users should also see a confirmation page. Contact Flickr if the cancellation option is missing."
  ],
  "pdf-expert-premium": [
    "For an App Store purchase, open your iPhone or iPad settings. Tap your name and open Subscriptions. Choose PDF Expert and cancel there.",
    "For a website purchase on Mac, sign in to PDF Expert. Open the PDF Expert menu and choose View My Account.",
    "On iPhone or iPad, a website plan appears under Account in the PDF Expert app settings. Choose Cancel beside the plan.",
    "If you are using the web version, open your name or email at the bottom left. Use Billing settings to cancel on the billing page."
  ],
  "vercel-pro": [
    "Identify the team in the dashboard switcher. Check whether you already have a Hobby team. Vercel limits each account to one.",
    "Plan the move before downgrading. Vercel requires connected stores and domains to be transferred first. Confirm they work at the destination.",
    "Open team Settings and select Billing. Under the Pro plan, choose Cancel Pro. Select a reason and submit it.",
    "Review the changes with the team owner. Choose Cancel Pro Now only if you are ready for the change in access."
  ],
  "beatstars-pro": [
    "Check whether you paid through Apple or Google Play. If so, use that store to cancel the subscription.",
    "For desktop billing, sign in and open Subscription in Account Settings. Choose Manage Subscription.",
    "Scroll down to request cancellation. On the next page select Cancel Subscription.",
    "If offered a pause, decline it and continue with cancellation. Save the final status before leaving the page."
  ],
  "boosteroid": [
    "Open My Account and locate My Subscription. Choose Plan details.",
    "For a recurring plan, choose Cancel subscription and then Proceed.",
    "Complete the short survey and look for the confirmation message.",
    "Refresh the page if needed. Look for Canceled as the subscription status."
  ],
  "nytimes-games": [
    "Find the receipt for NYT Games and check which company collected the payment. Match the account email before opening a store.",
    "For Apple billing, open Settings on your iPhone or iPad. Tap your name, open Subscriptions and select NYT Games. Choose Cancel Subscription.",
    "For Google Play, open Subscriptions in the purchasing account. Select the games subscription, choose cancellation and follow the prompts.",
    "Verify the end date with the store. If the plan is missing, check another account or a direct publisher receipt."
  ],
  "carrd-pro": [
    "Sign in to Carrd and open the Dashboard. Choose the account avatar in the corner.",
    "Locate Current Plan and check which renewal option is offered.",
    "If automatic renewal is enabled, select Turn Off Auto-Renew. Confirm the choice by selecting it again.",
    "Check the plan controls again. Keep the end date if you might renew manually."
  ],
  "ultimate-guitar-pro": [
    "Check for an Apple or Google Play receipt for Ultimate Guitar. Sign in to the store account that paid for Pro.",
    "On iPhone or iPad, tap your name in Settings and open Subscriptions. Select Ultimate Guitar and choose Cancel Subscription.",
    "For Android billing, open your subscriptions in Google Play. Choose Ultimate Guitar and follow the cancellation prompts.",
    "Check the status before removing the app. Retain the confirmation from the store that processed your payment."
  ],
  "ticktick-premium": [
    "For an iPhone purchase, open your App Store profile and choose Subscriptions. Select TickTick and cancel the subscription.",
    "If Google Play billed you, select TickTick in Google Play subscriptions and complete the cancellation prompts.",
    "For a Stripe purchase, open the TickTick web app and choose your avatar. Use Settings, Premium and Manage Subscription to check the plan.",
    "If the web cancellation control is unclear, ask TickTick to confirm the renewal status. Changing the card alone does not confirm cancellation."
  ],
  "gamma": [
    "Open Settings in the sidebar. On a phone, use the menu at the top left in your browser.",
    "Check the workspace and plan at the top. If you see Free, use the profile menu to look for another workspace or check your sign-in email.",
    "In the paid workspace, open Billing and choose Cancel subscription at the bottom. Complete the prompts.",
    "Return to Billing. Look for Reactivate subscription or Resubscribe. If cancellation is still offered, finish the process."
  ],
  "linktree-pro": [
    "For web billing, open Settings from My Linktree and choose Plans. On the mobile site, use More and then Billing.",
    "Find the Linktree whose plan you want to stop. Open Manage and choose Cancel plan.",
    "Confirm the change. Check the billing period end date and save the result.",
    "If you bought the plan in the Linktree app, cancel through Apple or Google Play using the account that paid."
  ],
  "dropout": [
    "For Apple, Google Play, Roku or Amazon billing, use the matching link in the official help article.",
    "For web billing, sign in and use your avatar to open settings. Find Manage Subscription under Billing and Subscription.",
    "Start cancellation. Decline the temporary pause offer and continue. The survey is optional.",
    "Choose Confirm Cancellation. Check for the confirmation email or look for Canceled in the settings."
  ],
  "google-photos-storage": [
    "Check the Google Account used for your Photos backups. Compare its usage with the allowance available after cancellation.",
    "For a Google One plan on Android, open the Google One app and choose Settings from its menu.",
    "Choose Cancel membership and confirm. Wait for the cancellation message before leaving.",
    "If Apple manages the subscription, open your Apple Account subscriptions and cancel there. Check the storage allowance shared with family members."
  ],
  "crunchyroll-premium": [
    "Sign in to Crunchyroll in a browser and choose your profile. Open Settings and check Membership Info.",
    "For direct credit card or PayPal billing, choose Cancel Subscription and then the option to finish cancellation.",
    "Complete the feedback screen by submitting a response or choosing Skip and exit. Save your membership end date.",
    "If a partner took payment, use that partner. Standalone Prime Video or Roku Channel subscriptions are managed on those platforms."
  ],
  "liveone": [
    "On a computer, use the billing link in LiveOne’s help article and sign in.",
    "For a direct plan, open Manage Subscription and select Cancel Subscription.",
    "Choose Downgrade to Basic. Look on the account page for the cancelled status and expiry date.",
    "For an Apple or Google Play purchase, use the matching store subscription settings instead."
  ],
  "linear": [
    "Confirm you are a workspace admin and have selected the workspace on the bill.",
    "Review member permissions and count existing issues. Linear warns that workspaces over 250 issues cannot create new ones on Free.",
    "Open Settings, then Administration and Billing. Use the subscription cancellation option and complete the prompts.",
    "Save the end date and tell members when the change will happen. Recheck admin access when the workspace changes plans."
  ],
  "khan-academy": [
    "For a recurring donation started in September 2022 or later, use the donation portal linked in Khan Academy’s article. Sign in with the donor email.",
    "Look under Recurring Donation for Khan Academy and open Manage Donation. Complete cancellation and save the confirmation.",
    "For donations started before September 2022, contact the donation team using the email in the official guide.",
    "For Khanmigo instead, open the Khanmigo tab in Settings. Select Cancel Khanmigo Subscription, confirm in the prompt and refresh to see the end date."
  ],
  "sofi-plus": [
    "Sign in to the SoFi account with the Plus membership.",
    "In the app, tap Plus at the top of Home and open the gear icon. You can also reach it through your profile under Membership & Rewards.",
    "On the website, open your profile and choose Membership & Rewards. Select Manage your Membership on the left.",
    "Follow the membership cancellation prompts on your chosen device. Save the result and check the current billing cycle end date."
  ],
  "etsy-plus": [
    "Sign in to the seller account and open Shop Manager on Etsy.com.",
    "Choose Settings and open Your subscription.",
    "Select the cancellation option for Etsy Plus and finish the prompts.",
    "Read the last day of Plus access in the subscription dashboard. Check your payment account after that date for the subscription fee."
  ],
  "pubg-plus": [
    "Open the purchase receipt and check the exact product title and platform.",
    "Compare the title with BATTLEGROUNDS Plus in the official product announcement. Check the purchase date against the transaction history.",
    "If you see a recurring charge, check its merchant and product separately. A Plus upgrade receipt alone does not explain repeated charges.",
    "Ask the billing platform to identify any charge you cannot match. Keep the transaction reference for that enquiry."
  ],
  "make-com": [
    "Sign in as the organisation owner or an admin. Choose Org in the sidebar and open Subscription under My Plan.",
    "In Manage, choose Cancel subscription. Give a reason, review the features you will lose and continue.",
    "If asked, select the team to retain. Check the warning about other Free organisations and the effect on running scenarios.",
    "Acknowledge the changes and confirm cancellation. Look for the email from Make and check your billing cycle end date."
  ],
  "loopcloud": [
    "Save a local copy of the content you placed in Cloud Storage. Verify that the files open before changing your plan.",
    "Open My Account and check which Loopcloud plan is active. Record the account email and renewal details.",
    "Use the Support link on the official FAQ to request help stopping renewal if the account controls are unclear. Ask for the effective date.",
    "Check for written confirmation. Treat the plan as active until you can verify that renewal has stopped."
  ],
  "raycast-pro": [
    "Check where the plan began. In Raycast, Settings under Account also identifies a team that manages your plan.",
    "For a website purchase, follow the Account Settings link in the billing manual and choose the option to cancel your subscription.",
    "For iOS billing, open Raycast settings and tap Subscription. Choose Manage Subscription and finish cancellation in the App Store.",
    "Check the next renewal date and save the cancellation result. If a team manages billing, ask the person with billing permission to review the plan."
  ],
  "melodics": [
    "For a direct purchase, open the subscription link in the Melodics support article and sign in with the account that holds your plan.",
    "Choose Cancel subscription and follow the prompts on the subscription page.",
    "For an Apple purchase, open Settings on your iPhone or iPad. Tap your name, then Subscriptions. Choose Melodics and cancel there.",
    "Review the end date of your trial or paid period and save the confirmation."
  ],
  "nike-run-club": [
    "Find the transaction date, amount and merchant on your receipt. Look for the exact product or service name.",
    "Compare the description with Nike’s official membership page. Standard Nike membership has no recurring fee.",
    "If the receipt identifies another paid service, review that service with the billing provider listed on the receipt.",
    "If the charge is still unclear, ask the merchant to identify the purchase. Keep the transaction reference and avoid sharing full payment details."
  ],
  "wynk-music": [
    "Find the date, description and amount on the Airtel bill. Check whether the item is a separate recurring charge or part of a bundle.",
    "Use Help & Support in the Airtel app or call 121 from your Airtel number. Airtel lists a charge for advisor access.",
    "Ask which service is active and whether it renews. If it is a separate paid add-on, ask to stop that renewal and confirm any effect on the rest of the plan.",
    "Keep the request reference and check the next bill. For a complaint about an Airtel mobile charge, Airtel lists 198."
  ],
  "wow-presents-plus": [
    "Check who billed you. For Apple, Google Play, Roku or Amazon purchases, open the matching store link in the WOW help article.",
    "For web billing, sign in and open your avatar menu. Under Billing and Subscription, choose Manage Subscription and start cancellation.",
    "Decline the pause offer and continue with cancellation. You can skip the optional survey.",
    "Choose Confirm Cancellation. Look for the confirmation window and email, or check that settings show Canceled."
  ],
  "runescape-membership": [
    "Find the original payment provider. For Steam, Apple, Google or BoaCompra purchases, use the matching provider link in the RuneScape support article.",
    "For a linked character, open Jagex Account Management. Choose Subscriptions and use Manage beside the character you pay for.",
    "For an older account, use Account Settings and choose the RuneScape username option below the main login. Enter the original login name or email.",
    "Follow the cancellation prompts for that membership. Save the renewal status and check the character name again."
  ],
  "educative": [
    "Sign in to the Educative account used for the subscription.",
    "Open the account’s Transactions page. Match the subscription to the payment on your receipt.",
    "Use the option to stop automatic renewal for that subscription and complete any prompts.",
    "Check the end date and save confirmation that another billing period is no longer scheduled."
  ],
  "eight-sleep": [
    "In the Eight Sleep app, open the gear icon and choose Profile.",
    "Scroll to Manage Autopilot plan. Open Autopilot plan and select Cancel plan.",
    "Continue through all the prompts. Leaving after the first selection can leave the process unfinished.",
    "Save the confirmation and current cycle end date. Review any alarms or schedules you rely on before that date."
  ],
  "mixcloud-premium": [
    "Sign in on the Mixcloud website. On desktop, open your profile picture, choose Settings and select Payments.",
    "Open My billing info to enter the payment portal.",
    "Check which plan is Premium and choose Cancel plan beside that entry.",
    "Read the effective date, then choose Cancel plan again to confirm. Keep a copy of the result."
  ],
  "rise-sleep": [
    "Open RISE and tap your profile icon in the upper right.",
    "Open Subscription and select Cancel Subscription Renewal.",
    "For a website purchase, confirm inside RISE. If the app opens Apple or Google Play, finish cancellation with that store.",
    "Check that renewal is off before removing the app or deleting the account."
  ],
  "domestika-plus": [
    "Sign in to the profile that holds your Plus membership.",
    "On the website, open Subscriptions in your account. Choose the cancellation option for Plus and follow the prompts.",
    "On Android, use Manage subscription under Domestika Plus. If you purchased on iOS, finish the process in the App Store when redirected.",
    "Look for confirmation and check the end of your paid period in the account."
  ],
  "sleep-cycle-premium": [
    "For Paddle, open the purchase confirmation email and follow its subscription cancellation link. Complete the prompts in the Paddle portal.",
    "For FastSpring, use its cancellation service or open Profile in Sleep Cycle. Choose More, Account, Manage account, then Subscription and Cancel.",
    "For Apple or Google Play, select Sleep Cycle in the purchasing store account’s subscriptions and cancel there.",
    "For Huawei AppGallery, open Account centre and find subscription payments under Payment and purchases. Select Sleep Cycle and stop renewal."
  ],
  "krisp": [
    "Sign in to the Krisp dashboard and check that you have the correct account or team.",
    "Open Settings and go to Billing. Find Plan Details.",
    "Open Manage Subscription and choose Downgrade beneath your current plan. Complete the prompts.",
    "Check when the current cycle ends and let teammates know when their paid access will change."
  ],
  "garmin-connect-plus": [
    "Sign in to the Garmin Account Management Portal through the official help page.",
    "Open Subscription & Service Plans. Find Garmin Connect+ and choose Manage.",
    "Select Cancel Plan. Choose Confirm to complete the request.",
    "Review the updated plan status and keep the confirmation for your records."
  ],
  "seeking-alpha-premium": [
    "Sign in to Seeking Alpha and choose Account Settings from the profile menu.",
    "Open Show Details if the subscription information is collapsed. Check the Premium plan and its next billing date.",
    "Use the cancellation option for Premium and finish the prompts.",
    "Review the updated subscription status. If it is unclear, use the subscription support address in Seeking Alpha’s help article."
  ],
  "roll20-plus": [
    "Sign in to the Roll20 account that owns the Plus subscription.",
    "Follow the subscription link in Roll20’s cancellation article and choose the Free tier.",
    "Finish the change and check the expiry date. Keep the confirmation that Plus will no longer renew.",
    "If you need a refund, review the separate support form and eligibility period in the same article."
  ],
  "oura-membership": [
    "Open the menu on the Today screen of the Oura app. Choose Settings.",
    "Scroll to Account and choose Manage membership to open Membership Hub.",
    "Choose Cancel membership and complete the confirmation process. Avoid the separate option to delete the account and data.",
    "Return to the hub. Check for a cancelled status and the option to reactivate."
  ],
  "tradingview-essential": [
    "Sign in to the TradingView account that purchased Essential on the website.",
    "Open Settings and billing and choose Subscriptions.",
    "Find Essential and choose Cancel subscription. Complete the prompts before the renewal deadline.",
    "Check that automatic renewal is off and save the date the current paid period ends."
  ],
  "magnific-ai": [
    "Check the receipt. If Apple or Google billed you, select Magnific in that store’s subscriptions and complete cancellation there.",
    "For a web plan, sign in and open your profile picture. Choose Plan & billing.",
    "Find the Danger zone and choose the option to cancel a subscription. Select Cancel subscription and complete the confirmation prompts.",
    "Check the renewal status and record the last day of paid access. Review your remaining credits before that date."
  ],
  "supabase-pro": [
    "Sign in and select the organisation paying for Pro. Open its billing settings.",
    "Choose Change subscription plan and select the Free Plan.",
    "Read the effects shown in the downgrade window. Check your projects against the new limits before you confirm.",
    "Check that billing now shows Free. Review the organisation’s credits and invoices for the previous cycle."
  ],
  "render": [
    "Open the Render dashboard and select the workspace on the invoice. Under Workspace, open Billing.",
    "Find Plan and choose Update Plan. If Hobby is available, use its Choose button.",
    "Review the features the workspace will lose. If the change is safe for your services, click Confirm.",
    "Check the current plan in Billing. Review paid instances, databases, storage and previews separately before assuming your bill is zero."
  ],
  "topaz-photo-ai": [
    "Sign in to the Studio account that paid for the subscription. Locate the photo plan in Billing & Licenses.",
    "Check the term before proceeding. If it is an annual plan paid in monthly instalments, contact Topaz support instead.",
    "Choose Cancel Subscription and repeat that choice in the panel. Review the warning, then choose Cancel anyway.",
    "Select a reason and continue until confirmation appears. Click Done and check that the status reads Cancelled."
  ],
  "krea-ai": [
    "Sign in to the Krea account associated with the payment. Check which paid service is renewing.",
    "Open account settings. Krea links to these settings in the automatic renewal section of its terms.",
    "Turn off automatic renewal for the paid service you want to end. Complete any confirmation prompts.",
    "Check that renewal is off and save a record of the term end date. If the status is unclear, ask Krea to confirm it."
  ],
  "simply-piano": [
    "For an App Store or Google Play purchase, open subscriptions in the store account you paid with. Select Simply Piano and complete cancellation.",
    "For Apple Pay or a direct card payment on iPhone, open the Simply Piano menu, then Settings and My Account. Tap Manage and cancel the subscription on the Stripe page.",
    "For a direct card payment on Android, open My Account through the app settings. Choose Manage Subscription, then Cancel Renewal and confirm.",
    "For PayPal, open Payments in settings and find Automatic Payments. Select JoyTunes or Simply by JoyTunes and complete cancellation."
  ],
  "railway": [
    "Identify the workspace on your bill. Check which live services and databases depend on its deployments.",
    "Before cancelling, back up important data and move any workloads that must stay online. Test the replacement first.",
    "Open Billing for that workspace. Under Active Plan, choose Cancel Plan only when it is safe to stop deployments.",
    "Check the plan status and review invoices for charges from resources you used earlier in the cycle."
  ],
  "chess-com-premium": [
    "Sign in on the Chess.com website using the account with the paid membership.",
    "Open the settings gear at the lower left. Choose All Settings and open Membership.",
    "Scroll to Cancel Premium Membership and use the button in that section.",
    "Continue with Cancel My Membership on the following screens. Check the membership status and save the confirmation."
  ],
  "obsidian-sync": [
    "Open the local vault on your device. Check recent notes and attachments and save a separate copy before changing the plan.",
    "Sign in to your Obsidian account and check the plan on the Sync dashboard.",
    "If you want to stop renewal without losing remote data early, use the email link under Contact Obsidian support. Ask which action preserves access until expiry.",
    "Wait for confirmation of the end date and renewal status. A support request alone does not confirm cancellation."
  ],
  "topaz-video-ai": [
    "Use these steps for month-to-month or prepaid annual subscriptions. For an annual commitment billed monthly, contact Topaz support about your plan.",
    "Sign in to the Studio account and find Billing & Licenses. Check that you have selected the right plan.",
    "Choose Cancel Subscription, then select it again in the panel. Review the details and choose Cancel anyway.",
    "Give a reason and continue. Once confirmed, select Done and check for the Cancelled status."
  ],
  "wasabi": [
    "Stop if you need to retain data. Copy it elsewhere, test that you can restore it and check with everyone who uses the account.",
    "For a trial or a paid account you control as Root, open Settings in the Wasabi Management Console. Select Delete Account only if you intend permanent closure.",
    "Review the warning. The confirmation panel asks for the 12-digit account ID, password, reason and a code if multi-factor authentication is enabled.",
    "Only confirm Delete Account once your backups are safe. Wasabi returns you to sign-in after deletion."
  ],
  "gta-plus": [
    "Find the purchase receipt and identify the store that sold the membership.",
    "For PlayStation, Microsoft or Steam, follow the matching account link in Rockstar’s cancellation guide. For Epic Games or Rockstar purchases, use its shared management link.",
    "Sign in with the purchasing account and turn off automatic renewal for GTA+. Complete the store prompts.",
    "Save the store confirmation and check when the membership ends under that store’s terms."
  ],
  "natural-cycles": [
    "Check the receipt. For App Store purchases, open your Apple Account subscriptions and cancel Natural Cycles there.",
    "For direct billing, use the Manage Account link in the Natural Cycles policy and sign in.",
    "Open Billing and choose Cancel current subscription. Complete the prompts.",
    "Review the subscription status and save the date your paid period ends."
  ],
  "angel-studios-guild": [
    "Sign in at angel.com/account using the email from the Guild confirmation.",
    "Open Membership & Payments. Find your Guild plan and choose Manage Membership.",
    "Choose Cancel Membership and repeat the selection at the bottom. Use the next button to reach the original purchase platform.",
    "Finish cancellation on that platform and save its confirmation. Review each gifted membership separately."
  ],
  "nba-league-pass": [
    "Check who charged you. For a TV provider or app store purchase, use the matching platform in the NBA help link.",
    "For NBA.com billing, sign in with your NBA ID. Open My Account and find Manage Plan beside Subscription.",
    "Select Cancel Subscription and then Continue. Pick a reason and follow the prompts.",
    "Choose Cancel Subscription again to finish. Look for a confirmation email from the NBA."
  ],
  "m1-plus": [
    "Compare the charge description and date with your M1 statement.",
    "Sign in to M1 and select the profile icon. Open Settings.",
    "Choose Platform Fee and check the waiver status for the relevant billing cycle.",
    "If the charge is still unclear, ask M1 support to identify it. Avoid closing an investment account just to look for a Plus cancellation option."
  ],
  "linkedin-learning": [
    "Sign in on the Learning homepage and open your profile photo menu. Check whether this is an individual or Teams purchase.",
    "For an individual Learning account, open Settings and choose Manage under the Learning account type.",
    "On My Premium, open Manage Premium account. Choose Cancel subscription and complete the remaining prompts.",
    "For Teams billing instead, open Purchases & Payments, then Purchases. Use Cancel Subscription under Actions and confirm in the pop-up."
  ],
  "down-dog-yoga": [
    "Check your receipt to find who billed you. Use the email address that bought the Down Dog membership.",
    "For a web purchase, open Account in Down Dog and tap the subscription at the top to open Membership.",
    "Switch off Auto Renew and check the membership details for the end date.",
    "For mobile store purchases, use Subscriptions in your Apple Account or Google Play instead. Pick Down Dog and follow the cancellation prompts.",
    "Keep the confirmation. If you cannot find the membership, compare the email on your receipt with the one you used to sign in."
  ],
  zapier: [
    "Sign in to the Zapier account that holds the paid plan. Open Billing and usage.",
    "Choose Manage and select Free. Zapier uses this plan change instead of a separate Cancel button.",
    "Check that the switch is scheduled for the end of your current billing cycle. Paid features remain available until then.",
    "Check your task usage before closing the billing page. Extra tasks already used can still appear on a later bill."
  ],
  "geforce-now": [
    "Check your receipt. These steps cover a recurring US plan billed by NVIDIA. For a partner purchase, use the billing provider on the receipt.",
    "Sign in at account.nvidia.com and open your GeForce NOW membership plan.",
    "Change the recurring paid membership to Free at least 24 hours before the next billing cycle begins.",
    "Check that the plan change appears in your account. NVIDIA says updates can take up to 24 hours. Paid benefits continue until this billing cycle ends."
  ],
  "notability-plus": [
    "Check your receipt for an Apple purchase. If another company billed you, use that provider’s billing support instead.",
    "Before changing your plan, check that you can open your important notes and keep a separate copy of anything essential.",
    "On your iPhone or iPad, open Settings and tap the name of the Apple Account used for your purchase.",
    "Open Subscriptions, select Notability and choose Cancel Subscription. Confirm the change.",
    "Check for an expiry date in Subscriptions. If Notability is missing, check which Apple Account received the original receipt."
  ],
  "clue-plus": [
    "Check your Clue receipt and follow only the route for the original payment provider, even if you changed phones. Deleting the app or account leaves renewal active.",
    "For Apple billing, open Settings on your iPhone, tap your name, then Subscriptions. Choose Clue and confirm cancellation.",
    "For Google Play billing, open your profile, then Payments & subscriptions and Subscriptions. Select Clue and cancel. If it’s missing, check the Google account on your receipt.",
    "For purchases on the Clue website, contact Paddle through the chatbot linked in Clue’s official instructions. This includes standard purchases in a mobile browser.",
    "For the dedicated HSA/FSA checkout, follow the HSA/FSA section of Clue’s official instructions to contact the payment provider.",
    "Check the expiry date or save the provider’s confirmation. Clue says your data stays when you switch to the free plan."
  ],
  "simplifi-by-quicken": [
    "Find the receipt for Quicken Simplifi. Turning off renewal keeps access until the current period ends. A refund ends access immediately once issued.",
    "For a US website purchase, sign in at quicken.com/my-account. Under Subscriptions, select Manage and find Simplifi.",
    "Choose Manage Subscription, then Cancel Renewal. Confirm and look for “Renewal Canceled”.",
    "If Cancel Renewal is missing, check the app store on your receipt. For Apple, open Settings, tap your name, then Subscriptions and cancel Simplifi.",
    "For Google Play, open your profile, then Payments & subscriptions and Subscriptions. Choose Simplifi, cancel and confirm.",
    "Save the confirmation. For a refund, check Quicken’s official instructions for your purchase method before requesting one."
  ],
  netflix: [
    "Sign in to the Netflix account you pay for",
    "Open Manage your membership",
    "If Cancel is missing, check Membership for your payment partner’s instructions",
    "Choose Cancel, then Finish Cancellation",
    "Check Payment History for the date your access ends"
  ],
  spotify: spotifySteps,
  "spotify-premium": spotifySteps,
  "songsterr-plus": [
    "Sign in to the Songsterr account used to buy Plus",
    "Open Account and choose Cancel subscription",
    "Confirm the cancellation and save the end date"
  ],
  "amazon-prime": [
    "Go to amazon.com/mc/pipelines/cancellation",
    "Click End Trial or Cancel Membership",
    "Amazon will show retention offers: click Continue to Cancel each time",
    "Select a cancellation reason",
    "Click Cancel Prime: ignore any final offers",
    "You will receive a confirmation email"
  ],
  "chatgpt-plus": [
    "Sign in at chatgpt.com using the account that bought Plus",
    "Open Settings from your account menu",
    "Choose Billing",
    "Find Cancel plan and select Cancel",
    "Save the cancellation confirmation"
  ],
  "claude-pro": [
    "Go to claude.ai/settings/billing",
    "Click Cancel subscription",
    "Confirm cancellation"
  ],
  midjourney: [
    "Go to midjourney.com/account",
    "Click Manage Subscription",
    "Select Cancel Plan",
    "Choose end of billing period or immediately",
    "Confirm"
  ],
  "adobe-creative-cloud": [
    "Go to account.adobe.com/plans",
    "Click Manage Plan next to Creative Cloud",
    "Click Cancel Plan: Adobe will offer discounts, decline them all",
    "Choose a cancellation reason in the dropdown",
    "WARNING: If in first year, Adobe charges an early termination fee of 50% of remaining contract",
    "Click Continue to confirm: check your email for confirmation"
  ],
  "xbox-game-pass-ultimate": [
    "Go to account.microsoft.com/services",
    "Find Xbox Game Pass Ultimate",
    "Click Manage",
    "Select Cancel subscription",
    "Choose to cancel at end of period"
  ],
  "disney-plus": [
    "Go to disneyplus.com and log in",
    "Click your profile icon, then Account",
    "Under Subscription, select your Disney+ plan",
    "Click Cancel Subscription and complete the short survey",
    "Confirm: access continues until the end of the billing period"
  ],
  hulu: [
    "Go to secure.hulu.com/account",
    "Scroll to Your Subscription and click Cancel",
    "Hulu offers to pause instead: choose Continue to Cancel",
    "Pick a reason and click Cancel",
    "You keep access until the current period ends"
  ],
  max: [
    "Go to max.com and sign in",
    "Click your profile, then Settings then Subscription",
    "If you subscribed via Apple/Amazon/Roku, cancel there instead",
    "Click Manage Subscription then Cancel Subscription",
    "Confirm cancellation"
  ],
  "youtube-premium": [
    "Sign in to YouTube and open Paid memberships",
    "Select the Premium membership you want to end",
    "Choose Continue to cancel",
    "Choose a reason and select Next",
    "Confirm cancellation and check the status in Paid memberships"
  ],
  "apple-tv-plus": [
    "On iPhone/iPad open Settings and tap your name",
    "Tap Subscriptions, then Apple TV+",
    "Tap Cancel Subscription and confirm",
    "On the web: tv.apple.com, account icon, Manage Subscriptions"
  ],
  peacock: [
    "Go to peacocktv.com and sign in",
    "Click your account, then Plans & Payment",
    "Click Change or Cancel Plan, then Cancel Plan",
    "Confirm: access continues until the renewal date"
  ],
  "paramount-plus": [
    "Go to paramountplus.com and sign in",
    "Click your account icon, then Account",
    "Under Subscription & Billing, click Cancel Subscription",
    "Decline the retention offer and confirm",
    "If billed via Apple/Amazon/Roku, cancel through that provider"
  ],
  crunchyroll: [
    "Go to crunchyroll.com and sign in",
    "Open your profile menu, then Settings, then Membership",
    "Click Cancel Membership and confirm",
    "Premium continues until the period ends",
    "If you subscribed in the app store, cancel there instead"
  ],
  "perplexity-pro": [
    "Go to perplexity.ai and sign in",
    "Open Settings (gear icon), then the Account section",
    "Click Manage Subscription, then Cancel",
    "Confirm cancellation"
  ],
  "github-copilot": [
    "Go to github.com/settings/copilot",
    "Under your Copilot plan, click Cancel Copilot",
    "Confirm: access continues until the end of the billing cycle"
  ],
  "cursor-pro": [
    "Go to cursor.com and sign in",
    "Open Settings, then Billing / Manage Subscription",
    "Click Cancel Subscription in the Stripe billing portal",
    "Confirm"
  ],
  "grammarly-premium": [
    "Go to account.grammarly.com and sign in",
    "Open the Subscription tab",
    "Click Cancel Subscription and decline the offers",
    "Select a reason and confirm: Premium stays active until the period ends"
  ],
  notion: [
    "Go to notion.so and open Settings",
    "Click Plans (or Billing) in the sidebar",
    "Click Change Plan, then Downgrade to Free / Cancel",
    "Confirm: paid features remain until the cycle ends"
  ],
  figma: [
    "Open figma.com, click your account, then Settings",
    "Go to the Billing tab for your team",
    "Lower the seats to zero or click Cancel Plan",
    "Confirm: note Figma bills annually by default"
  ],
  "canva-pro": [
    "Go to canva.com, click your account, then Settings",
    "Open Billing & plans",
    "Click your plan, then Cancel subscription",
    "Decline the discount offer and confirm: Pro continues until renewal"
  ],
  "dropbox-plus": [
    "Go to dropbox.com/account/billing",
    "Click Cancel plan under your plan",
    "Dropbox offers a discount: choose Continue to cancel",
    "Pick a reason and confirm: access continues until the period ends"
  ],
  "microsoft-365": [
    "Go to account.microsoft.com/services",
    "Find Microsoft 365 and click Manage",
    "Turn off Recurring billing, or click Cancel subscription",
    "Turning off recurring billing keeps access until the period ends"
  ],
  "google-workspace": [
    "Go to admin.google.com, then Billing, then Subscriptions",
    "Select your Workspace subscription",
    "Click Cancel Subscription",
    "Confirm: note any commitment terms on annual plans"
  ],
  "1password": [
    "Go to your account at start.1password.com",
    "Open the Billing section",
    "Click Cancel / change plan",
    "Confirm"
  ],
  nordvpn: [
    "Go to my.nordaccount.com and sign in",
    "Open Billing, then Subscriptions",
    "Turn off Auto-renewal (there is no instant cancel: disabling auto-renew stops future charges)",
    "If within 30 days, request a refund via live chat",
    "Confirm"
  ],
  expressvpn: [
    "Go to expressvpn.com and sign in to your account",
    "Open Subscription, then Manage Settings",
    "Turn off automatic renewal",
    "For a refund within 30 days, contact 24/7 live chat",
    "Confirm"
  ],
  "slack-pro": [
    "Go to your workspace, then Settings & administration, then Billing",
    "Open the plan settings and choose to cancel / downgrade",
    "Switch the workspace to the Free plan",
    "Confirm: Slack credits unused time on annual plans"
  ],
  "zoom-pro": [
    "Go to zoom.us/billing and sign in",
    "Under Current Plans, click Cancel Subscription",
    "Choose to cancel at the end of the term",
    "Confirm"
  ],
  audible: [
    "Go to audible.com and hover your name, then Account Details",
    "Click Cancel membership (use desktop web: the app hides this)",
    "Audible offers to pause or take 3 free months: decline and Continue to cancel",
    "Select a reason and confirm: you keep books you already own"
  ],
  "apple-music": [
    "On iPhone open Settings and tap your name, then Subscriptions",
    "Tap Apple Music, then Cancel Subscription",
    "Confirm",
    "On Android: open the Apple Music app, account icon, Manage Subscription"
  ],
  "youtube-music": [
    "Go to music.youtube.com (or myaccount.google.com)",
    "Click your profile, then Paid memberships",
    "Click Manage membership, then Cancel",
    "Continue past any offers and confirm"
  ],
  peloton: [
    "Go to onepeloton.com and sign in (use the web, not the app)",
    "Open your account, then Subscriptions / Membership",
    "Click Manage, then Cancel Membership",
    "Confirm: separate App and All-Access memberships are cancelled separately"
  ],
  headspace: [
    "Go to headspace.com and log in (web, not the app store)",
    "Open your account / Subscription settings",
    "Click Turn off auto-renew / Cancel subscription",
    "Confirm: access continues until the period ends"
  ],
  calm: [
    "Cancel where you subscribed: iPhone Settings then Subscriptions, or Google Play",
    "If you signed up on calm.com, open Account then Manage Subscription",
    "Click Cancel / Turn off auto-renew",
    "Confirm"
  ],
  masterclass: [
    "Go to masterclass.com and sign in",
    "Open Settings, then the Account / Subscription tab",
    "Click Cancel Subscription (annual plans bill yearly)",
    "Confirm: access continues until the term ends"
  ],
  skillshare: [
    "Go to skillshare.com and sign in",
    "Open Account Settings, then the Membership / Payments tab",
    "Click Cancel Membership",
    "Confirm: Premium stays active until the period ends"
  ]
};

const requestedRows = `
Netflix|netflix|https://www.netflix.com|https://www.netflix.com/cancelplan|dark_pattern|streaming|15.49|
Spotify|spotify|https://www.spotify.com|https://www.spotify.com/account/subscription/manage/|medium|streaming|10|
Disney+|disney-plus|https://www.disneyplus.com|https://www.disneyplus.com/account|medium|streaming|9.99|
Hulu|hulu|https://www.hulu.com|https://secure.hulu.com/account/cancel|medium|streaming|9.99|
HBO Max / Max|max|https://www.max.com|https://www.max.com/account/subscription|medium|streaming|9.99|
Apple TV+|apple-tv-plus|https://tv.apple.com|https://support.apple.com/en-us/118428|easy|streaming|9.99|
Peacock|peacock|https://www.peacocktv.com|https://www.peacocktv.com/account/cancel-subscription|easy|streaming|7.99|
Paramount+|paramount-plus|https://www.paramountplus.com|https://www.paramountplus.com/account/cancel|easy|streaming|7.99|
YouTube Premium|youtube-premium|https://www.youtube.com/premium|https://www.youtube.com/paid_memberships?noapp=1|easy|streaming|13.99|
Amazon Prime|amazon-prime|https://www.amazon.com/amazonprime|https://www.amazon.com/mc/pipelines/cancellation|dark_pattern|streaming|14.99|
Crunchyroll|crunchyroll|https://www.crunchyroll.com|https://www.crunchyroll.com/account/membership|easy|streaming|7.99|
Twitch|twitch|https://www.twitch.tv|https://www.twitch.tv/settings/subscriptions|easy|streaming|5.99|
Mubi|mubi|https://mubi.com|https://mubi.com/account|easy|streaming|14.99|
Discovery+|discovery-plus|https://www.discoveryplus.com|https://www.discoveryplus.com/account|easy|streaming|8.99|
Fubo TV|fubo-tv|https://www.fubo.tv|https://www.fubo.tv/account|medium|streaming|79.99|
Sling TV|sling-tv|https://watch.sling.com|https://watch.sling.com/account|medium|streaming|40|
Philo|philo|https://www.philo.com|https://www.philo.com/account|easy|streaming|25|
AMC+|amc-plus|https://www.amcplus.com|https://www.amcplus.com/account|easy|streaming|8.99|
BritBox|britbox|https://www.britbox.com|https://www.britbox.com/account|easy|streaming|8.99|
Criterion Channel|criterion-channel|https://www.criterionchannel.com|https://www.criterionchannel.com/account|easy|streaming|10.99|
ChatGPT Plus|chatgpt-plus|https://chatgpt.com|https://chatgpt.com|medium|ai_tools|20|
Claude Pro|claude-pro|https://claude.ai|https://claude.ai/settings/billing|easy|ai_tools|20|
Midjourney|midjourney|https://www.midjourney.com|https://www.midjourney.com/account|medium|ai_tools|10|
Perplexity Pro|perplexity-pro|https://www.perplexity.ai|https://www.perplexity.ai/settings/account|easy|ai_tools|20|
Grok Premium|grok-premium|https://x.com|https://x.com/i/premium_sign_up|easy|ai_tools|16|
GitHub Copilot|github-copilot|https://github.com/features/copilot|https://github.com/settings/copilot|easy|ai_tools|10|
Cursor Pro|cursor-pro|https://cursor.com|https://cursor.com/settings|easy|ai_tools|20|
Runway Gen|runway-gen|https://app.runwayml.com|https://app.runwayml.com/settings/billing|medium|ai_tools|15|
ElevenLabs|elevenlabs|https://elevenlabs.io|https://elevenlabs.io/subscription|easy|ai_tools|5|
Suno AI|suno-ai|https://suno.com|https://suno.com/account|easy|ai_tools|10|
Udio|udio|https://www.udio.com|https://www.udio.com/account|easy|ai_tools|10|
HeyGen|heygen|https://app.heygen.com|https://app.heygen.com/settings/billing|medium|ai_tools|29|
Synthesia|synthesia|https://www.synthesia.io|https://www.synthesia.io/account/billing|medium|ai_tools|30|
Jasper AI|jasper-ai|https://app.jasper.ai|https://app.jasper.ai/settings/billing|medium|ai_tools|39|
Copy.ai|copy-ai|https://app.copy.ai|https://app.copy.ai/account/billing|easy|ai_tools|36|
Writesonic|writesonic|https://app.writesonic.com|https://app.writesonic.com/settings/billing|easy|ai_tools|16|
Bolt.new|bolt-new|https://bolt.new|https://bolt.new/settings|easy|ai_tools|20|
Lovable|lovable|https://lovable.dev|https://lovable.dev/settings|easy|ai_tools|20|
Replit|replit|https://replit.com|https://replit.com/account|easy|ai_tools|25|
V0 by Vercel|v0-by-vercel|https://v0.dev|https://v0.dev/settings|easy|ai_tools|20|
Pika Labs|pika-labs|https://pika.art|https://pika.art/account|easy|ai_tools|8|
Kling AI|kling-ai|https://klingai.com|https://klingai.com/account|easy|ai_tools|10|
Leonardo AI|leonardo-ai|https://app.leonardo.ai|https://app.leonardo.ai/settings|easy|ai_tools|12|
Adobe Firefly|adobe-firefly|https://firefly.adobe.com|https://account.adobe.com/plans|dark_pattern|ai_tools|10|
Descript|descript|https://www.descript.com|https://www.descript.com/account/billing|medium|ai_tools|24|
Otter.ai|otter-ai|https://otter.ai|https://otter.ai/settings/subscription|easy|ai_tools|17|
Notion AI|notion-ai|https://www.notion.so|https://www.notion.so/profile/billing|medium|ai_tools|10|
Grammarly Premium|grammarly-premium|https://www.grammarly.com|https://account.grammarly.com/subscription|medium|ai_tools|30|
Loom|loom|https://www.loom.com|https://www.loom.com/looms/settings/account|easy|ai_tools|15|
Superhuman|superhuman|https://mail.superhuman.com|https://mail.superhuman.com/settings|medium|ai_tools|30|
Mem.ai|mem-ai|https://get.mem.ai|https://get.mem.ai/settings|easy|ai_tools|14|
Readwise|readwise|https://readwise.io|https://readwise.io/accounts/settings|easy|ai_tools|8|
Speechify|speechify|https://speechify.com|https://speechify.com/account|medium|ai_tools||139
Beehiiv|beehiiv|https://app.beehiiv.com|https://app.beehiiv.com/settings/billing|easy|ai_tools|39|
Substack|substack|https://substack.com|https://substack.com/account/billing|easy|ai_tools||
Cal.com|cal-com|https://app.cal.com|https://app.cal.com/settings/billing|easy|ai_tools|15|
Zapier|zapier|https://zapier.com|https://zapier.com/app/settings/billing|medium|ai_tools|20|
Make.com|make-com|https://www.make.com|https://www.make.com/en/billing|easy|ai_tools|9|
n8n Cloud|n8n-cloud|https://app.n8n.cloud|https://app.n8n.cloud/settings/plan|easy|ai_tools|20|
Adobe Creative Cloud|adobe-creative-cloud|https://www.adobe.com/creativecloud.html|https://account.adobe.com/plans|dark_pattern|productivity|55|
Notion|notion|https://www.notion.so|https://www.notion.so/profile/billing|medium|productivity|10|
Linear|linear|https://linear.app|https://linear.app/settings/billing|easy|productivity|8|
Figma|figma|https://www.figma.com|https://www.figma.com/settings/billing|medium|productivity|15|
Asana|asana|https://app.asana.com|https://app.asana.com/admin/billing|medium|productivity|11|
Monday.com|monday-com|https://monday.com|https://auth.monday.com/users/sign_in|hard|productivity|9|
Jira|jira|https://www.atlassian.com/software/jira|https://admin.atlassian.com/billing|medium|productivity|8|
Confluence|confluence|https://www.atlassian.com/software/confluence|https://admin.atlassian.com/billing|medium|productivity|6|
Trello Premium|trello-premium|https://trello.com|https://trello.com/billing|easy|productivity|5|
ClickUp|clickup|https://app.clickup.com|https://app.clickup.com/settings/billing|medium|productivity|7|
Airtable|airtable|https://airtable.com|https://airtable.com/account|medium|productivity|20|
Coda|coda|https://coda.io|https://coda.io/account|easy|productivity|10|
Miro|miro|https://miro.com|https://miro.com/app/settings/billing|medium|productivity|10|
Slack Pro|slack-pro|https://slack.com|https://slack.com/intl/en-us/help/articles/billing-cancel|medium|productivity|8|
Zoom Pro|zoom-pro|https://zoom.us|https://zoom.us/billing|medium|productivity|15|
Microsoft 365|microsoft-365|https://www.microsoft.com/microsoft-365|https://account.microsoft.com/services|medium|productivity|10|
Google Workspace|google-workspace|https://workspace.google.com|https://admin.google.com/ac/billing|medium|productivity|6|
Dropbox Plus|dropbox-plus|https://www.dropbox.com|https://www.dropbox.com/account/billing|medium|productivity|10|
Box|box|https://account.box.com|https://account.box.com/settings/billing|medium|productivity|15|
1Password|1password|https://my.1password.com|https://my.1password.com/profile/billing|easy|productivity|3|
LastPass|lastpass|https://lastpass.com|https://lastpass.com/my.php|medium|productivity|3|
Bitwarden|bitwarden|https://vault.bitwarden.com|https://vault.bitwarden.com/#/settings/subscription|easy|productivity|1|
NordVPN|nordvpn|https://my.nordaccount.com|https://my.nordaccount.com/dashboard/nordvpn/subscription|medium|productivity|13|
ExpressVPN|expressvpn|https://www.expressvpn.com|https://www.expressvpn.com/subscriptions|medium|productivity|13|
Surfshark|surfshark|https://my.surfshark.com|https://my.surfshark.com/account/subscription|easy|productivity|13|
Canva Pro|canva-pro|https://www.canva.com|https://www.canva.com/settings/purchase-history|medium|productivity|15|
Sketch|sketch|https://www.sketch.com|https://www.sketch.com/profile/billing|easy|productivity|9|
Framer|framer|https://framer.com|https://framer.com/account/billing|easy|productivity|15|
Webflow|webflow|https://webflow.com|https://webflow.com/dashboard/account/billing|medium|productivity|16|
GitHub Pro|github-pro|https://github.com|https://github.com/settings/billing|easy|productivity|4|
GitLab Premium|gitlab-premium|https://gitlab.com|https://gitlab.com/profile/billings|easy|productivity|29|
Vercel Pro|vercel-pro|https://vercel.com|https://vercel.com/account/billing|easy|productivity|20|
Railway|railway|https://railway.app|https://railway.app/account/billing|easy|productivity|5|
Render|render|https://dashboard.render.com|https://dashboard.render.com/billing|easy|productivity|7|
Cloudflare Pro|cloudflare-pro|https://dash.cloudflare.com|https://dash.cloudflare.com/profile/billing|easy|productivity|20|
Supabase Pro|supabase-pro|https://app.supabase.com|https://app.supabase.com/account/billing|easy|productivity|25|
PlanetScale|planetscale|https://app.planetscale.com|https://app.planetscale.com/settings/billing|easy|productivity|39|
Sentry|sentry|https://sentry.io|https://sentry.io/settings/billing/overview|easy|productivity|26|
Postman|postman|https://web.postman.co|https://web.postman.co/billing|easy|productivity|14|
Insomnia|insomnia|https://insomnia.rest|https://insomnia.rest/pricing|easy|productivity|8|
Xbox Game Pass Ultimate|xbox-game-pass-ultimate|https://www.xbox.com/xbox-game-pass|https://account.microsoft.com/services|medium|gaming|17|
PlayStation Plus|playstation-plus|https://www.playstation.com/en-us/playstation-plus|https://www.playstation.com/en-us/playstation-plus/manage|medium|gaming|18|
Nintendo Switch Online|nintendo-switch-online|https://www.nintendo.com/switch/online|https://accounts.nintendo.com/subscription|easy|gaming|4|
EA Play Pro|ea-play-pro|https://www.ea.com/ea-play|https://www.ea.com/ea-play/cancel|easy|gaming|15|
Ubisoft Plus|ubisoft-plus|https://store.ubisoft.com/us/ubisoftplus|https://store.ubisoft.com/us/ubisoftplus|easy|gaming|18|
Apple Arcade|apple-arcade|https://www.apple.com/apple-arcade|https://support.apple.com/en-us/118428|easy|gaming|7|
Google Play Pass|google-play-pass|https://play.google.com/store/pass|https://play.google.com/store/account/subscriptions|easy|gaming|5|
Steam|steam|https://store.steampowered.com|https://store.steampowered.com/account/subscriptions|easy|gaming||
Humble Bundle|humble-bundle|https://www.humblebundle.com|https://www.humblebundle.com/membership|easy|gaming|12|
Discord Nitro|discord-nitro|https://discord.com|https://discord.com/settings/subscriptions|easy|gaming|10|
Twitch Prime|twitch-prime|https://gaming.amazon.com|https://gaming.amazon.com/settings/prime-gaming|easy|gaming||
Roblox Premium|roblox-premium|https://www.roblox.com|https://www.roblox.com/settings|easy|gaming|6|
GeForce NOW|geforce-now|https://www.nvidia.com/en-us/geforce-now|https://www.nvidia.com/en-us/geforce-now/my-account|easy|gaming|10|
Xbox Live Gold|xbox-live-gold|https://www.xbox.com/live/gold|https://account.microsoft.com/services|medium|gaming|10|
Crunchyroll Premium|crunchyroll-premium|https://www.crunchyroll.com|https://www.crunchyroll.com/account/membership|easy|gaming|8|
Peloton|peloton|https://members.onepeloton.com|https://members.onepeloton.com/profile/billing|medium|health|44|
Headspace|headspace|https://www.headspace.com|https://www.headspace.com/account|medium|health|13|
Calm|calm|https://www.calm.com|https://www.calm.com/account|medium|health|15|
Noom|noom|https://web.noom.com|https://web.noom.com/settings/account|hard|health|60|
MyFitnessPal Premium|myfitnesspal-premium|https://www.myfitnesspal.com|https://www.myfitnesspal.com/account/manage_subscription|medium|health|20|
Whoop|whoop|https://www.whoop.com|https://www.whoop.com/account|medium|health|30|
Eight Sleep|eight-sleep|https://eightsleep.com|https://eightsleep.com/account|hard|health|19|
Fitbit Premium|fitbit-premium|https://www.fitbit.com|https://www.fitbit.com/settings/premium|easy|health|10|
Nike Training Club|nike-training-club|https://www.nike.com|https://www.nike.com/membership/cancel|easy|health|15|
Strava Premium|strava-premium|https://www.strava.com|https://www.strava.com/settings/subscription|easy|health|11|
AllTrails Pro|alltrails-pro|https://www.alltrails.com|https://www.alltrails.com/account|easy|health||36
Zwift|zwift|https://my.zwift.com|https://my.zwift.com/profile/subscription|easy|health|15|
Hinge Preferred|hinge-preferred|https://hinge.co|https://hinge.co/settings|medium|health|33|
Tinder Gold|tinder-gold|https://tinder.com|https://tinder.com/account/manage-billing|dark_pattern|health|30|
Bumble Boost|bumble-boost|https://bumble.com|https://bumble.com/en/subscription|medium|health|25|
Weight Watchers|weight-watchers|https://www.weightwatchers.com|https://www.weightwatchers.com/us/account|hard|health|23|
Beachbody|beachbody|https://www.beachbodyondemand.com|https://www.beachbodyondemand.com/account|hard|health|39|
ClassPass|classpass|https://classpass.com|https://classpass.com/account|medium|health|30|
Equinox+|equinox-plus|https://equinoxplus.com|https://equinoxplus.com/account|hard|health|40|
Future Fitness|future-fitness|https://www.future.co|https://www.future.co/account|medium|health|150|
YNAB|ynab|https://app.ynab.com|https://app.ynab.com/settings|easy|finance|15|
Monarch Money|monarch-money|https://app.monarchmoney.com|https://app.monarchmoney.com/settings/subscription|easy|finance|15|
Copilot|copilot-money|https://copilot.money|https://copilot.money/settings|easy|finance|13|
Personal Capital Premium|personal-capital-premium|https://home.personalcapital.com|https://home.personalcapital.com/app/settings|medium|finance||
Quicken|quicken|https://www.quicken.com|https://www.quicken.com/support/cancel|medium|finance|6|
TurboTax|turbotax|https://turbotax.intuit.com|https://myturbotax.intuit.com|easy|finance||
Credit Karma|credit-karma|https://www.creditkarma.com|https://www.creditkarma.com/settings|easy|finance||
Experian Boost|experian-boost|https://www.experian.com|https://www.experian.com/membership|easy|finance|25|
LifeLock|lifelock|https://www.lifelock.com|https://www.lifelock.com/my-account|hard|finance|9|
Identity Guard|identity-guard|https://www.identityguard.com|https://www.identityguard.com/account|medium|finance|9|
Robinhood Gold|robinhood-gold|https://robinhood.com|https://robinhood.com/account/gold|easy|finance|5|
Webull Premium|webull-premium|https://www.webull.com|https://www.webull.com/account|easy|finance|10|
Acorns|acorns|https://app.acorns.com|https://app.acorns.com/settings|easy|finance|3|
Betterment|betterment|https://www.betterment.com|https://www.betterment.com/app/settings/billing|easy|finance||
Wealthfront|wealthfront|https://www.wealthfront.com|https://www.wealthfront.com/dashboard/settings|easy|finance||
Duolingo Plus|duolingo-plus|https://www.duolingo.com|https://www.duolingo.com/settings/subscription|easy|education|7|
Coursera Plus|coursera-plus|https://www.coursera.org|https://www.coursera.org/account-settings/subscriptions|medium|education|59|
LinkedIn Learning|linkedin-learning|https://www.linkedin.com/learning|https://www.linkedin.com/learning/settings|medium|education|40|
Skillshare|skillshare|https://www.skillshare.com|https://www.skillshare.com/settings/membership|easy|education|32|
Masterclass|masterclass|https://www.masterclass.com|https://www.masterclass.com/account/settings|medium|education||120
Audible|audible|https://www.audible.com|https://www.audible.com/account/memberships|medium|education|15|
Kindle Unlimited|kindle-unlimited|https://www.amazon.com/kindle-dbs/hz/subscribe/ku|https://www.amazon.com/kindle-dbs/submanager|easy|education|12|
Blinkist|blinkist|https://www.blinkist.com|https://www.blinkist.com/en/app/settings|medium|education|16|
Brilliant|brilliant|https://brilliant.org|https://brilliant.org/settings/billing|easy|education|15|
Khan Academy|khan-academy|https://www.khanacademy.org|https://www.khanacademy.org/profile/me|easy|education||
Udemy|udemy|https://www.udemy.com|https://www.udemy.com/user/edit-account|easy|education||
Pluralsight|pluralsight|https://app.pluralsight.com|https://app.pluralsight.com/id/settings/billing|medium|education|29|
Codecademy Pro|codecademy-pro|https://www.codecademy.com|https://www.codecademy.com/account/billing|easy|education|18|
DataCamp|datacamp|https://www.datacamp.com|https://www.datacamp.com/settings/subscription|easy|education|25|
O'Reilly Learning|oreilly-learning|https://learning.oreilly.com|https://learning.oreilly.com/accounts/settings|medium|education|50|
Pimsleur|pimsleur|https://www.pimsleur.com|https://www.pimsleur.com/account|easy|education|15|
Babbel|babbel|https://my.babbel.com|https://my.babbel.com/subscription|easy|education|14|
Rosetta Stone|rosetta-stone|https://www.rosettastone.com|https://www.rosettastone.com/account|medium|education|12|
Chegg|chegg|https://www.chegg.com|https://www.chegg.com/settings|medium|education|16|
Quizlet Plus|quizlet-plus|https://quizlet.com|https://quizlet.com/settings/subscriptions|easy|education|8|
Spotify Premium|spotify-premium|https://www.spotify.com|https://www.spotify.com/account/subscription/manage/|medium|music|10|
Apple Music|apple-music|https://music.apple.com|https://support.apple.com/en-us/118428|easy|music|11|
YouTube Music|youtube-music|https://music.youtube.com|https://myaccount.google.com/payments-and-subscriptions|easy|music|11|
Tidal|tidal|https://tidal.com|https://account.tidal.com/subscription|easy|music|11|
Amazon Music Unlimited|amazon-music-unlimited|https://music.amazon.com|https://www.amazon.com/settings/musicsubscriptions|easy|music|9|
Deezer Premium|deezer-premium|https://www.deezer.com|https://www.deezer.com/account|easy|music|11|
Pandora Plus|pandora-plus|https://www.pandora.com|https://www.pandora.com/account/settings|easy|music|5|
SoundCloud Go|soundcloud-go|https://soundcloud.com|https://soundcloud.com/settings/subscription|easy|music|10|
Bandcamp|bandcamp|https://bandcamp.com|https://bandcamp.com/account_settings|easy|music||
Beatport|beatport|https://www.beatport.com|https://www.beatport.com/my-beatport/settings|easy|music|10|
iHeartRadio All Access|iheartradio-all-access|https://www.iheart.com|https://www.iheart.com/account|easy|music|10|
LiveOne|liveone|https://liveone.com|https://liveone.com/account|easy|music|5|
Qobuz|qobuz|https://www.qobuz.com|https://www.qobuz.com/account|easy|music|11|
Napster|napster|https://account.napster.com|https://account.napster.com/settings|easy|music|10|
Zing MP3|zing-mp3|https://zingmp3.vn|https://zingmp3.vn/account|easy|music|2|
iCloud+|icloud-plus|https://www.icloud.com|https://support.apple.com/en-us/108353|easy|cloud|1|
Google One|google-one|https://one.google.com|https://one.google.com/storage|easy|cloud|2|
Microsoft OneDrive|microsoft-onedrive|https://www.microsoft.com/microsoft-365/onedrive|https://account.microsoft.com/services|medium|cloud|2|
Backblaze|backblaze|https://www.backblaze.com|https://www.backblaze.com/user_signin.htm|easy|cloud|9|
Carbonite|carbonite|https://www.carbonite.com|https://www.carbonite.com/account|medium|cloud|6|
IDrive|idrive|https://www.idrive.com|https://www.idrive.com/account|easy|cloud|4|
NordPass|nordpass|https://my.nordaccount.com|https://my.nordaccount.com|easy|security|2|
Dashlane|dashlane|https://app.dashlane.com|https://app.dashlane.com/settings/subscription|medium|security|5|
Keeper Security|keeper-security|https://keepersecurity.com|https://keepersecurity.com/vault#account|easy|security|3|
McAfee Total Protection|mcafee-total-protection|https://www.mcafee.com|https://account.mcafee.com/en-us/account/subscriptions|hard|security||40
Norton 360|norton-360|https://my.norton.com|https://my.norton.com/extspa/index#/subscriptions|hard|security||40
Malwarebytes Premium|malwarebytes-premium|https://my.malwarebytes.com|https://my.malwarebytes.com/subscriptions|easy|security|4|
Avast Premium|avast-premium|https://www.avast.com|https://www.avast.com/en-us/store|medium|security|4|
ProtonMail Plus|protonmail-plus|https://account.proton.me|https://account.proton.me/dashboard|easy|security|4|
Tutanota Premium|tutanota-premium|https://mail.tutanota.com|https://mail.tutanota.com/settings/subscription|easy|security|3|
Mullvad VPN|mullvad-vpn|https://mullvad.net|https://mullvad.net/en/account|easy|security|5|
ProtonVPN Plus|protonvpn-plus|https://account.proton.me|https://account.proton.me/dashboard|easy|security|8|
Fastmail|fastmail|https://www.fastmail.com|https://www.fastmail.com/settings/billing|easy|cloud|5|
Hey Email|hey-email|https://app.hey.com|https://app.hey.com/account/billing|easy|cloud|10|
SimpleLogin|simplelogin|https://app.simplelogin.io|https://app.simplelogin.io/dashboard/setting|easy|security|4|
`;

const expansionRows = `
Starz|streaming|https://www.starz.com|9.99
Showtime|streaming|https://www.showtime.com|10.99
MGM+|streaming|https://www.mgmplus.com|6.99
Acorn TV|streaming|https://acorn.tv|7.99
Shudder|streaming|https://www.shudder.com|6.99
BET+|streaming|https://www.bet.plus|10.99
Hallmark Movies Now|streaming|https://www.hmnow.com|5.99
Lifetime Movie Club|streaming|https://www.lifetimemovieclub.com|4.99
PBS Passport|streaming|https://www.pbs.org/passport|5
Curiosity Stream|streaming|https://curiositystream.com|4.99
Nebula|streaming|https://nebula.tv|5
Viki Pass|streaming|https://www.viki.com|4.99
Rakuten Viki|streaming|https://www.viki.com|4.99
Viaplay|streaming|https://viaplay.com|5.99
DAZN|streaming|https://www.dazn.com|19.99
ESPN+|streaming|https://www.espn.com/espnplus|10.99
NFL+|streaming|https://www.nfl.com/plus|6.99
NBA League Pass|streaming|https://www.nba.com/watch/league-pass-stream|14.99
MLB.TV|streaming|https://www.mlb.com/live-stream-games/subscribe|24.99
NHL.TV|streaming|https://www.nhl.com/tv|14.99
Bally Sports+|streaming|https://www.ballysports.com/packages|19.99
FloSports|streaming|https://www.flosports.tv|29.99
Gaia|streaming|https://www.gaia.com|11.99
Kanopy|streaming|https://www.kanopy.com|
Plex Pass|streaming|https://www.plex.tv/plex-pass|4.99
Dropout|streaming|https://www.dropout.tv|5.99
WOW Presents Plus|streaming|https://www.wowpresentsplus.com|4.99
Wondrium|streaming|https://www.wondrium.com|20
Angel Studios Guild|streaming|https://www.angel.com/guild|12
Pure Flix|streaming|https://www.pureflix.com|7.99
Gemini Advanced|ai_tools|https://gemini.google.com|19.99
Microsoft Copilot Pro|ai_tools|https://copilot.microsoft.com|20
Poe|ai_tools|https://poe.com|19.99
Phind Pro|ai_tools|https://www.phind.com|20
You.com Pro|ai_tools|https://you.com|15
Kagi Assistant|ai_tools|https://kagi.com|10
Tabnine|ai_tools|https://www.tabnine.com|12
Codeium Pro|ai_tools|https://codeium.com|10
Sourcegraph Cody Pro|ai_tools|https://sourcegraph.com/cody|9
Mutable AI|ai_tools|https://mutable.ai|25
Blackbox AI|ai_tools|https://www.blackbox.ai|10
Gamma|ai_tools|https://gamma.app|10
Beautiful.ai|ai_tools|https://www.beautiful.ai|12
Tome|ai_tools|https://tome.app|20
Krea AI|ai_tools|https://www.krea.ai|10
Ideogram|ai_tools|https://ideogram.ai|8
Magnific AI|ai_tools|https://magnific.ai|39
Topaz Photo AI|ai_tools|https://www.topazlabs.com|17
Topaz Video AI|ai_tools|https://www.topazlabs.com|25
Kaiber|ai_tools|https://kaiber.ai|10
Luma Dream Machine|ai_tools|https://lumalabs.ai|10
Scenario|ai_tools|https://www.scenario.com|15
Civitai Supporter|ai_tools|https://civitai.com|5
PlayHT|ai_tools|https://play.ht|31.2
Murf AI|ai_tools|https://murf.ai|23
Resemble AI|ai_tools|https://www.resemble.ai|29
Rask AI|ai_tools|https://www.rask.ai|60
Krisp|ai_tools|https://krisp.ai|8
Fireflies.ai|ai_tools|https://fireflies.ai|18
Fathom|ai_tools|https://fathom.video|19
tl;dv|ai_tools|https://tldv.io|20
SaneBox|ai_tools|https://www.sanebox.com|7
TextCortex|ai_tools|https://textcortex.com|7
Rytr|ai_tools|https://rytr.me|9
QuillBot|ai_tools|https://quillbot.com|9.95
Wordtune|ai_tools|https://www.wordtune.com|13.99
Frase|ai_tools|https://www.frase.io|15
Surfer SEO|ai_tools|https://surferseo.com|89
NeuronWriter|ai_tools|https://neuronwriter.com|23
Todoist Pro|productivity|https://todoist.com|5
Things Cloud|productivity|https://culturedcode.com/things|
TickTick Premium|productivity|https://ticktick.com|3
Evernote|productivity|https://evernote.com|14.99
Obsidian Sync|productivity|https://obsidian.md|5
Roam Research|productivity|https://roamresearch.com|15
Craft Docs|productivity|https://www.craft.do|10
Bear Pro|productivity|https://bear.app|2.99
Ulysses|productivity|https://ulysses.app|5.99
Scrivener|productivity|https://www.literatureandlatte.com/scrivener|
Basecamp|productivity|https://basecamp.com|15
Height|productivity|https://height.app|8.5
Shortcut|productivity|https://shortcut.com|8.5
Wrike|productivity|https://www.wrike.com|9.8
Smartsheet|productivity|https://www.smartsheet.com|9
Teamwork|productivity|https://www.teamwork.com|8.99
Hive|productivity|https://hive.com|5
ProofHub|productivity|https://www.proofhub.com|45
Lucidchart|productivity|https://www.lucidchart.com|7.95
FigJam|productivity|https://www.figma.com/figjam|5
Whimsical|productivity|https://whimsical.com|10
Balsamiq Cloud|productivity|https://balsamiq.cloud|9
Typeform|productivity|https://www.typeform.com|29
Jotform|productivity|https://www.jotform.com|39
Calendly|productivity|https://calendly.com|12
Acuity Scheduling|productivity|https://acuityscheduling.com|20
Calendars by Readdle|productivity|https://readdle.com/calendars|2.99
Spark Mail Premium|productivity|https://sparkmailapp.com|4.99
CleanMyMac|productivity|https://macpaw.com/cleanmymac|3.33
Setapp|productivity|https://setapp.com|9.99
Mimestream|productivity|https://mimestream.com|4.99
Raycast Pro|productivity|https://www.raycast.com|8
TextExpander|productivity|https://textexpander.com|3.33
Alfred Powerpack|productivity|https://www.alfredapp.com|
Paste|productivity|https://pasteapp.io|2.99
Notability Plus|productivity|https://notability.com|2.99
Goodnotes Pro|productivity|https://www.goodnotes.com|2.99
PDF Expert Premium|productivity|https://pdfexpert.com|6.67
Smallpdf Pro|productivity|https://smallpdf.com|12
DocuSign|productivity|https://www.docusign.com|10
Minecraft Realms|gaming|https://www.minecraft.net/realms|7.99
World of Warcraft|gaming|https://worldofwarcraft.blizzard.com|14.99
Final Fantasy XIV|gaming|https://www.finalfantasyxiv.com|12.99
Elder Scrolls Online Plus|gaming|https://www.elderscrollsonline.com|14.99
RuneScape Membership|gaming|https://www.runescape.com|12.49
Old School RuneScape|gaming|https://oldschool.runescape.com|12.49
Fortnite Crew|gaming|https://www.fortnite.com/fortnite-crew|11.99
GTA+|gaming|https://www.rockstargames.com/gta-plus|7.99
PUBG Plus|gaming|https://pubg.com|
Meta Quest+|gaming|https://www.meta.com/quest/meta-quest-plus|7.99
Shadow PC|gaming|https://shadow.tech|29.99
Boosteroid|gaming|https://boosteroid.com|9.89
Antstream Arcade|gaming|https://www.antstream.com|4.99
GameClub|gaming|https://gameclub.io|4.99
Parsec Warp|gaming|https://parsec.app|9.99
Roll20 Plus|gaming|https://roll20.net|5.99
D&D Beyond Master Tier|gaming|https://www.dndbeyond.com|5.99
Foundry VTT Forge|gaming|https://forge-vtt.com|4.49
Chess.com Premium|gaming|https://www.chess.com|5
Lichess Patron|gaming|https://lichess.org|5
Pokemon HOME Premium|gaming|https://home.pokemon.com|2.99
iRacing|gaming|https://www.iracing.com|13
Zwift Play|gaming|https://www.zwift.com|15
GameFly|gaming|https://www.gamefly.com|15.95
Aaptiv|health|https://aaptiv.com|14.99
Centr|health|https://centr.com|29.99
Fitbod|health|https://fitbod.me|12.99
Freeletics|health|https://www.freeletics.com|9.99
Nike Run Club|health|https://www.nike.com/nrc-app|
MapMyRun MVP|health|https://www.mapmyrun.com|5.99
Runna|health|https://runna.com|17.99
TrainerRoad|health|https://www.trainerroad.com|19.95
Garmin Connect+|health|https://www.garmin.com|6.99
Oura Membership|health|https://ouraring.com|5.99
Sleep Cycle Premium|health|https://www.sleepcycle.com|3.33
Rise Sleep|health|https://www.risescience.com|5.99
MySwimPro|health|https://myswimpro.com|19.99
Alo Moves|health|https://www.alomoves.com|12.99
YogaGlo|health|https://www.glo.com|30
Down Dog Yoga|health|https://www.downdogapp.com|9.99
Cronometer Gold|health|https://cronometer.com|8.99
Lose It Premium|health|https://www.loseit.com|3.33
Lifesum Premium|health|https://lifesum.com|8.33
Fastic Plus|health|https://fastic.com|12.99
Zero Plus|health|https://www.zerolongevity.com|9.99
Flo Premium|health|https://flo.health|7.99
Clue Plus|health|https://helloclue.com|3.99
Natural Cycles|health|https://www.naturalcycles.com|14.99
Talkspace|health|https://www.talkspace.com|69
Rocket Money Premium|finance|https://www.rocketmoney.com|6
Simplifi by Quicken|finance|https://www.quicken.com/products/simplifi|5.99
PocketGuard Plus|finance|https://pocketguard.com|7.99
EveryDollar Premium|finance|https://www.ramseysolutions.com/ramseyplus/everydollar|17.99
Tiller Money|finance|https://www.tillerhq.com|6.58
Kubera|finance|https://www.kubera.com|19
Lunch Money|finance|https://lunchmoney.app|10
Empower Personal Dashboard|finance|https://www.empower.com|
Stash|finance|https://www.stash.com|3
SoFi Plus|finance|https://www.sofi.com|
M1 Plus|finance|https://m1.com|10
TradingView Essential|finance|https://www.tradingview.com|14.95
Seeking Alpha Premium|finance|https://seekingalpha.com|19.99
Morningstar Investor|finance|https://www.morningstar.com|34.95
Motley Fool Stock Advisor|finance|https://www.fool.com|16.58
Benzinga Pro|finance|https://www.benzinga.com/pro|37
Koyfin Plus|finance|https://www.koyfin.com|39
Finimize|finance|https://www.finimize.com|10
WallStreetZen Premium|finance|https://www.wallstreetzen.com|19
Delta Investment Tracker|finance|https://delta.app|8.99
CoinTracker|finance|https://www.cointracker.io|4.99
Koinly|finance|https://koinly.io|4.08
TaxAct|finance|https://www.taxact.com|
H&R Block Online|finance|https://www.hrblock.com|
QuickBooks Self-Employed|finance|https://quickbooks.intuit.com|20
EdX|education|https://www.edx.org|
FutureLearn|education|https://www.futurelearn.com|39.99
CreativeLive|education|https://www.creativelive.com|12.42
Domestika Plus|education|https://www.domestika.org|9.99
Maven|education|https://maven.com|
Treehouse|education|https://teamtreehouse.com|25
Frontend Masters|education|https://frontendmasters.com|39
Educative|education|https://www.educative.io|16.66
AlgoExpert|education|https://www.algoexpert.io|12
LeetCode Premium|education|https://leetcode.com|35
Brilliant Premium|education|https://brilliant.org|15
Mimo Pro|education|https://mimo.org|9.99
Sololearn Pro|education|https://www.sololearn.com|12.99
Busuu Premium|education|https://www.busuu.com|13.95
Memrise|education|https://www.memrise.com|8.49
Lingoda|education|https://www.lingoda.com|69
italki|education|https://www.italki.com|
Cambly|education|https://www.cambly.com|49
Preply|education|https://preply.com|
The Economist Education|education|https://www.economist.com|19.99
NYTimes Games|education|https://www.nytimes.com/games|4.99
NYTimes Cooking|education|https://cooking.nytimes.com|5
Washington Post|education|https://www.washingtonpost.com|4
Financial Times|education|https://www.ft.com|39
SiriusXM|music|https://www.siriusxm.com|10.99
Nugs.net|music|https://www.nugs.net|12.99
Mixcloud Premium|music|https://www.mixcloud.com|7.99
TuneIn Premium|music|https://tunein.com|9.99
Audacy|music|https://www.audacy.com|
Anghami Plus|music|https://www.anghami.com|4.99
Boomplay Premium|music|https://www.boomplay.com|2.99
JioSaavn Pro|music|https://www.jiosaavn.com|3.99
Gaana Plus|music|https://gaana.com|3.99
Wynk Music|music|https://wynk.in/music|1.99
Resso Premium|music|https://www.resso.com|2.99
Audiomack Premium|music|https://audiomack.com|4.99
Idagio|music|https://www.idagio.com|9.99
Ultimate Guitar Pro|music|https://www.ultimate-guitar.com|9.99
Songsterr Plus|music|https://www.songsterr.com|9.99
Yousician|music|https://yousician.com|19.99
Simply Piano|music|https://www.hellosimply.com|19.99
Melodics|music|https://melodics.com|9.99
Splice Sounds|music|https://splice.com|12.99
Loopcloud|music|https://www.loopcloud.com|7.99
LANDR Studio|music|https://www.landr.com|12.5
DistroKid|music|https://distrokid.com|1.92
TuneCore|music|https://www.tunecore.com|
BeatStars Pro|music|https://www.beatstars.com|9.99
MEGA Pro|cloud|https://mega.io|10.99
pCloud Premium|cloud|https://www.pcloud.com|4.99
Sync.com|cloud|https://www.sync.com|8
Tresorit|cloud|https://tresorit.com|11.99
Koofr|cloud|https://koofr.eu|2
Jottacloud|cloud|https://www.jottacloud.com|9.9
Wasabi|cloud|https://wasabi.com|6.99
Dropbox Professional|cloud|https://www.dropbox.com|19.99
Box Personal Pro|cloud|https://www.box.com|10
Egnyte|cloud|https://www.egnyte.com|20
Nextcloud Enterprise|cloud|https://nextcloud.com|
Proton Drive|cloud|https://drive.proton.me|4.99
Zoho WorkDrive|cloud|https://www.zoho.com/workdrive|3
Adobe Creative Cloud Storage|cloud|https://account.adobe.com|9.99
SmugMug|cloud|https://www.smugmug.com|13
Flickr Pro|cloud|https://www.flickr.com|8.25
Google Photos Storage|cloud|https://one.google.com|2
Amazon Photos|cloud|https://www.amazon.com/photos|
Synology C2|cloud|https://c2.synology.com|6.99
Acronis Cyber Protect|cloud|https://www.acronis.com|9.99
Arq Premium|cloud|https://www.arqbackup.com|5.99
SpiderOak One|cloud|https://spideroak.com|6
CrashPlan|cloud|https://www.crashplan.com|10
OpenDrive|cloud|https://www.opendrive.com|9.95
MediaFire Pro|cloud|https://www.mediafire.com|5
Proton Unlimited|security|https://account.proton.me|12.99
IVPN|security|https://www.ivpn.net|6
Private Internet Access|security|https://www.privateinternetaccess.com|11.95
CyberGhost VPN|security|https://www.cyberghostvpn.com|12.99
TunnelBear|security|https://www.tunnelbear.com|9.99
Windscribe Pro|security|https://windscribe.com|9
1Password Families|security|https://my.1password.com|4.99
Bitwarden Families|security|https://vault.bitwarden.com|3.33
Dashlane Friends & Family|security|https://app.dashlane.com|7.49
RoboForm Everywhere|security|https://www.roboform.com|1.99
Enpass Premium|security|https://www.enpass.io|2.99
ESET Home Security|security|https://www.eset.com|4.99
Bitdefender Total Security|security|https://www.bitdefender.com|4.17
Kaspersky Premium|security|https://usa.kaspersky.com|4.99
TotalAV|security|https://www.totalav.com|8.99
Aura|security|https://www.aura.com|12
DeleteMe|security|https://joindeleteme.com|10.75
Incogni|security|https://incogni.com|12.99
Privacy Bee|security|https://privacybee.com|16.67
IronVest|security|https://ironvest.com|5
AnonAddy|security|https://addy.io|1
Firefox Relay Premium|security|https://relay.firefox.com|0.99
Mailfence|security|https://mailfence.com|3.5
StartMail|security|https://www.startmail.com|5
Hushmail|security|https://www.hushmail.com|9.99
Patreon|other|https://www.patreon.com|5
Ko-fi Gold|other|https://ko-fi.com|6
OnlyFans|other|https://onlyfans.com|
Medium Membership|other|https://medium.com|5
WordPress.com|other|https://wordpress.com|4
Squarespace|other|https://www.squarespace.com|16
Wix Premium|other|https://www.wix.com|17
Ghost Pro|other|https://ghost.org|9
Carrd Pro|other|https://carrd.co|1.58
Linktree Pro|other|https://linktr.ee|5
Beacons|other|https://beacons.ai|10
Shopify Basic|other|https://www.shopify.com|39
Etsy Plus|other|https://www.etsy.com|10
eBay Store|other|https://www.ebay.com|4.95
Amazon Seller|other|https://sellercentral.amazon.com|39.99
Instacart+|other|https://www.instacart.com|9.99
Walmart+|other|https://www.walmart.com/plus|12.95
DoorDash DashPass|other|https://www.doordash.com/dashpass|9.99
Uber One|other|https://www.uber.com/uber-one|9.99
Lyft Pink|other|https://www.lyft.com/memberships/lyft-pink|9.99
Grubhub+|other|https://www.grubhub.com/plus|9.99
Costco Membership|other|https://www.costco.com|5
Sam's Club|other|https://www.samsclub.com|4.17
AAA Membership|other|https://www.aaa.com|5
`;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function colorForSlug(slug: string): string {
  const sum = [...slug].reduce((total, char) => total + char.charCodeAt(0), 0);
  // A modulo index is always in range; no fallback needed.
  return logoColors[sum % logoColors.length]!;
}

function defaultCancelGuide(name: string): string[] {
  return [
    `Go to ${name} and sign in`,
    "Open Account, Profile, or Settings",
    "Choose Billing, Plan, Membership, or Subscription",
    "Select Cancel, Manage subscription, or Turn off auto-renew",
    "Confirm cancellation and save the confirmation email or screen"
  ];
}

/**
 * Whether a guide is the general five steps above with the name filled in,
 * rather than steps written for that service (39 of 509 are, F171). The site
 * says which it is showing, and the sitemap ranks the two differently.
 */
export function isGeneralCancelGuide(name: string, steps: readonly string[]): boolean {
  const general = defaultCancelGuide(name);
  return steps.length === general.length && steps.every((step, i) => step === general[i]);
}

function parsePrice(value: string | undefined): number | null {
  if (!value || value.toLowerCase() === "null") {
    return null;
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/** @internal Exported only so the malformed-row guard can be tested. */
export function parseRequestedRows(rows: string): ServiceInput[] {
  return rows
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((row) => {
      const [name, slug, website, cancelUrl, cancelDifficulty, category, monthly, annual] = row.split("|").map((part) => part.trim());
      if (!name || !slug || !website || !cancelUrl || !cancelDifficulty || !category) {
        throw new Error(`Invalid service catalog row: ${row}`);
      }
      const input: ServiceInput = {
        name,
        slug,
        website,
        cancelUrl,
        cancelDifficulty: cancelDifficulty as CancellationDifficulty,
        category: category as ServiceCategory,
        defaultMonthlyPrice: parsePrice(monthly),
        defaultAnnualPrice: parsePrice(annual)
      };
      const guide = guideOverrides[slug];
      if (guide) {
        input.cancelGuide = guide;
      }
      return input;
    });
}

/** @internal Exported only so the malformed-row guard can be tested. */
export function parseExpansionRows(rows: string): ServiceInput[] {
  return rows
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((row) => {
      const [name, category, website, monthly] = row.split("|").map((part) => part.trim());
      if (!name || !category || !website) {
        throw new Error(`Invalid service catalog expansion row: ${row}`);
      }
      return {
        name,
        website,
        cancelUrl: `${website.replace(/\/$/, "")}/account`,
        cancelDifficulty: "medium",
        category: category as ServiceCategory,
        defaultMonthlyPrice: parsePrice(monthly),
        defaultAnnualPrice: null
      };
    });
}

function defineServices(inputs: readonly ServiceInput[]): Service[] {
  return inputs.map((input) => {
    const slug = input.slug ?? slugify(input.name);
    return {
      id: input.id ?? slug,
      name: input.name,
      slug,
      logoColor: input.logoColor ?? colorForSlug(slug),
      website: input.website,
      cancelUrl: cancellationHelp[slug] ?? input.cancelUrl,
      cancelDifficulty: input.cancelDifficulty,
      category: input.category,
      defaultMonthlyPrice: input.defaultMonthlyPrice ?? null,
      defaultAnnualPrice: input.defaultAnnualPrice ?? null,
      freeTrialDays: input.freeTrialDays ?? null,
      cancelGuide: input.cancelGuide ?? guideOverrides[slug] ?? defaultCancelGuide(input.name),
      supportEmail: input.supportEmail ?? null,
      supportPhone: input.supportPhone ?? null
    };
  });
}

/** @internal Exported only so the first-wins de-duplication can be tested. */
export function uniqueBySlug(items: readonly Service[]): Service[] {
  const seen = new Set<string>();
  const unique: Service[] = [];
  for (const item of items) {
    if (!seen.has(item.slug)) {
      seen.add(item.slug);
      unique.push(item);
    }
  }
  return unique;
}

export const services: Service[] = uniqueBySlug([
  ...defineServices(parseRequestedRows(requestedRows)),
  ...defineServices(parseExpansionRows(expansionRows))
]);

const categoryMap: Record<ServiceCategory, SubscriptionCategory> = {
  streaming: "entertainment",
  ai_tools: "ai_tools",
  productivity: "productivity",
  gaming: "entertainment",
  health: "health",
  finance: "finance",
  education: "education",
  music: "entertainment",
  cloud: "productivity",
  security: "productivity",
  other: "other"
};

export function toSubscriptionCategory(category: ServiceCategory): SubscriptionCategory {
  return categoryMap[category];
}

export function parsePriceToMinorUnits(value: number | string): number {
  const text = String(value).trim();
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  // split always yields at least one part, so the whole part needs no default.
  const [wholeText, fractionText = ""] = unsigned.split(".") as [string, string?];
  const whole = Number.parseInt(wholeText === "" ? "0" : wholeText, 10);
  const cents = Number.parseInt(`${fractionText}00`.slice(0, 2), 10);
  const amountMinor = whole * 100 + cents;
  return negative ? -amountMinor : amountMinor;
}

function toMoney(value: number | null): Money | undefined {
  return value === null ? undefined : { amountMinor: parsePriceToMinorUnits(value), currency: "USD" };
}

export function toServiceRecord(service: Service): ServiceRecord {
  let supportContact: ServiceRecord["supportContact"];
  if (service.supportEmail || service.supportPhone) {
    supportContact = {};
    if (service.supportEmail) {
      supportContact.email = service.supportEmail;
    }
    if (service.supportPhone) {
      supportContact.phone = service.supportPhone;
    }
  }

  const record: ServiceRecord = {
    id: `svc_${service.slug}`,
    createdAt: now,
    updatedAt: now,
    version: 1,
    slug: service.slug,
    name: service.name,
    website: service.website,
    category: toSubscriptionCategory(service.category),
    cancellationUrl: service.cancelUrl,
    cancellationDifficulty: service.cancelDifficulty,
    cancellationGuideSteps: service.cancelGuide
  };
  const defaultMonthlyPrice = toMoney(service.defaultMonthlyPrice);
  const defaultAnnualPrice = toMoney(service.defaultAnnualPrice);
  if (defaultMonthlyPrice) {
    record.defaultMonthlyPrice = defaultMonthlyPrice;
  }
  if (defaultAnnualPrice) {
    record.defaultAnnualPrice = defaultAnnualPrice;
  }
  if (service.freeTrialDays !== null) {
    record.freeTrialDays = service.freeTrialDays;
  }
  if (supportContact) {
    record.supportContact = supportContact;
  }
  return record;
}

export const serviceRecords: ServiceRecord[] = services.map(toServiceRecord);

export function getServiceById(id: string): Service | undefined {
  return services.find((service) => service.id === id);
}

export function getServiceBySlug(slug: string): Service | undefined {
  return services.find((service) => service.slug === slug);
}

export function searchServices(query: string, limit?: number): Service[] {
  const resultLimit = limit ?? 15;
  if (!query) {
    return services.slice(0, limit ?? 20);
  }
  const q = query.toLowerCase();
  return services
    .map((service) => ({ service, score: scoreService(service, q) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.service.name.localeCompare(b.service.name))
    .slice(0, resultLimit)
    .map((result) => result.service);
}

function scoreService(service: Service, query: string): number {
  const haystack = `${service.name} ${service.slug} ${service.category}`.toLowerCase();
  if (service.slug === query || service.name.toLowerCase() === query) {
    return 100;
  }
  if (service.name.toLowerCase().startsWith(query)) {
    return 75;
  }
  if (haystack.includes(query)) {
    return 50;
  }
  return fuzzyIncludes(service.name.toLowerCase(), query) ? 25 : 0;
}

function fuzzyIncludes(value: string, query: string): boolean {
  let cursor = 0;
  for (const char of query) {
    cursor = value.indexOf(char, cursor);
    if (cursor === -1) {
      return false;
    }
    cursor += 1;
  }
  return true;
}

export function getServicesByCategory(category: Service["category"]): Service[] {
  return services.filter((service) => service.category === category);
}

export function getPopularServices(): Service[] {
  const popularIds = [
    "netflix",
    "spotify",
    "chatgpt-plus",
    "midjourney",
    "adobe-creative-cloud",
    "notion",
    "github-copilot",
    "figma",
    "claude-pro",
    "cursor-pro",
    "discord-nitro",
    "youtube-premium"
  ];
  return popularIds.map((id) => services.find((service) => service.id === id)).filter(Boolean) as Service[];
}

export function findServiceBySlug(slug: string): ServiceRecord | undefined {
  const service = getServiceBySlug(slug);
  return service ? toServiceRecord(service) : undefined;
}

export function searchServiceRecords(query: string, limit = 10): ServiceRecord[] {
  return searchServices(query, limit).map(toServiceRecord);
}
