/* © 2018–2026 Retro Reverb Records. All rights reserved. Proprietary: no copying, reuse or redistribution without written permission. See LICENSE. */
/* ============================================================
   RRR SITE SETTINGS
   Everything the owner may need to switch on lives here.
   Nothing goes live until these are changed on purpose.
   ============================================================ */
window.RRR_CONFIG = {
  // Sign-up form on the home page (#join). Keep false until launch.
  signupOpen: true,

  // Beta testing: open the site with ?beta=rrr-beta to use the forms before launch.
  // Open with ?beta=off to leave beta mode. Change or empty this at launch.
  betaKey: "rrr-beta",
  // Walkthrough/demo accounts: emails starting with this skip payment (the backend has the same rule).
  demoEmailPrefix: "retroreverbrecords+",

  // Booking forms on book.html. Opened 17 Oct 2026.
  bookingOpen: true,

  // Older setting, kept for compatibility. Use automationUrl instead.
  formEndpoint: "",

  // AUTOMATION: paste the Google Apps Script web app URL here (see backend/SETUP.md).
  // Sign-ups, bookings and PayPal notifications all go to it.
  // PayPal payment messages go through the Cloudflare relay (answers PayPal "OK", then passes them on)
  ipnUrl: "https://rrr-paypal.retroreverbrecords.workers.dev",
  automationUrl: "https://script.google.com/macros/s/AKfycbxuMic9BC8cBEvKvUcND7f5n364jceS0Ev2WUmDBmsshuorqFIcYokUsigfns0S2WHP/exec",

  // Public address of this site (used for PayPal "return to site" links).
  siteUrl: "https://retroreverbrecords.github.io/",

  // HOW PEOPLE PAY
  // membershipVia: "paypal"   = monthly PayPal subscription to paypalEmail (automated)
  //                "bandcamp" = RRR Bandcamp subscription (not automated: Bandcamp has no notifications for us)
  payments: {
    membershipVia: "paypal",
    paypalEmail: "retroreverbrecords@gmail.com",
    bandcampSubscribeUrl: "https://retroreverbrecords.bandcamp.com/subscribe"
  },

  // ============================================================
  // PRICES — THE ONLY PLACE PRICES ARE SET. Every page reads them from here.
  // Owner decision, 29 Sep 2026.
  // ============================================================
  prices: {
    artist: 2.00,            // Artist membership, per month
    fan: 1.00,               // Fan membership, per month
    supporterArtist: 1.00,   // Pause (Community Supporter Status), artist, per month
    supporterFan: 0.50,      // Pause (Community Supporter Status), fan, per month
    single: 2.00,            // Upload fee: single. Same price for Bandcamp, streaming or both
    ep: 2.50,                // Upload fee: EP, 2–5 tracks. Same price for Bandcamp, streaming or both
    album: 3.00,             // Upload fee: album, 6+ tracks. Same price for Bandcamp, streaming or both
    youtube: 1.00,           // YouTube upload, per video
    statsPro: 1.00,          // Stats Pro add-on for artists, per month (on top of Artist membership)
    merch: 2.00,             // Merch listing, per item (one-off). Sales are paid to the artist directly
    // PAY AS YOU GO (owner decision 19 Oct 2026): label release with no membership.
    // Includes RRR label release, Spotify pitch (team access), 1 label social post, Notice Board + Discord announcement.
    paygSingle: 4.50,
    paygEp: 5.50,
    paygAlbum: 6.50
  },
  // Yearly artist membership (same price as 12 months, one payment = far lower PayPal fees for RRR)
  yearly: { artist: 24.00 },
  // FOUNDING ARTISTS (original RRR artists invited by email with a link ending ?founder=1):
  // €2/month or €24/year for life with stats included, first month free, and these upload prices for life.
  // FREE TRIAL LINKS: retroreverbrecords.com/?trial=CODE#join gives the first month(s) free (PayPal trial, cancel any time, pay nothing).
  // EDEN-xxxxx: 30 codes handed out by Eden to artists, 3 months free, membership only (16 Nov 2026).
  // PANDA: Playlist Panda partner link, 3 months free (20 Nov 2026, live 21 Nov).
  // BLACKFRIDAY: Black Friday 2026 offer, 3 months free, 21–30 Nov 2026 (remove after 30 Nov).
  trialCodes: { SYNTHTALK: 1, PANDA: 3, BLACKFRIDAY: 3, "LLUVA-XS64P": 6, "ALEXV-BB12": 12,
    "EDEN-2BGH6": 3, "EDEN-3GNGV": 3, "EDEN-5P73J": 3, "EDEN-62VJG": 3, "EDEN-6A3KE": 3, "EDEN-762ZF": 3,
    "EDEN-7ZV5R": 3, "EDEN-82F97": 3, "EDEN-89P5N": 3, "EDEN-8BQAZ": 3, "EDEN-9MZ67": 3, "EDEN-AE8AF": 3,
    "EDEN-BA2VY": 3, "EDEN-CEW45": 3, "EDEN-EQ4NQ": 3, "EDEN-EQSDM": 3, "EDEN-JTDAF": 3, "EDEN-KKZMP": 3,
    "EDEN-NNUTB": 3, "EDEN-NQTEJ": 3, "EDEN-P6PN7": 3, "EDEN-PNVGV": 3, "EDEN-R43CQ": 3, "EDEN-SCMGN": 3,
    "EDEN-T7J7G": 3, "EDEN-TF48Q": 3, "EDEN-VNDEQ": 3, "EDEN-XRGF4": 3, "EDEN-YP5CU": 3, "EDEN-ZJ5TS": 3 },
  founder: { trialMonths: 1, fees: { single: 1.50, ep: 2.00, album: 2.50 } },

  // SELL YOUR MERCH WITH US
  // Merch is sold from the artist's own linked Bandcamp page and paid to the artist.
  // RRR charges a flat listing fee (prices.merch). commissionPercent is no longer used.
  merch: {
    commissionPercent: null,
    fulfilment: [
      { name: "Printful", what: "Print-on-demand shirts, hoodies, posters; ships worldwide", url: "https://www.printful.com/" },
      { name: "Printify", what: "Print-on-demand apparel and accessories, many print partners", url: "https://printify.com/" },
      { name: "Gelato", what: "Print-on-demand, prints locally in many countries", url: "https://www.gelato.com/" },
      { name: "elasticStage", what: "Vinyl on demand: pressed and shipped per order", url: "https://elasticstage.com/" },
      { name: "Qrates", what: "Vinyl crowdfunding, pressing and fulfilment", url: "https://qrates.com/" }
    ]
  },

  // Current version of the Terms. Change the date when the Terms change;
  // new sign-ups then sign the new version.
  termsVersion: "2026-10-15-beta10",

  // DISCORD. Paste a permanent invite (discord.gg/...) into invite to replace
  // the Disboard page. Members-only channels unlock once they link their ID.
  discord: {
    invite: "https://discord.gg/P2sjDBEtN",
    linkChannel: "#link-your-account"
  },

  // THE BANDCAMP HOUR: the site shows a LIVE banner when the RRR YouTube channel is live (checked by the automation).
  // schedule: when the show usually airs, shown on the Live page (e.g. "Fridays at 21:00 Italian time"). Leave "" to hide.
  liveShow: {
    name: "The Bandcamp Hour",
    host: "Cybertronix and Eden Future",
    schedule: "Live on Sundays 3–5pm UK (4–6pm Italy), with repeats on Tuesdays 10pm and Wednesdays 2am UK, on Spectrum On Air",
    mixcloud: "https://www.mixcloud.com/spectrumonair/"
  },

  // YouTube community
  youtube: {
    channel: "https://www.youtube.com/@RetroReverbRecords",
    live: "https://www.youtube.com/@RetroReverbRecords/streams",
    community: "https://www.youtube.com/@RetroReverbRecords/posts",
    subscribe: "https://www.youtube.com/@RetroReverbRecords?sub_confirmation=1"
  },

  // MARKETING PIXELS. Paste IDs to switch on. They only load after a visitor
  // clicks "Accept" on the cookie banner (required in the EU).
  pixels: {
    metaPixelId: "1771881454036034",     // Meta (Facebook/Instagram) Pixel ID, e.g. "123456789012345"
    googleTagId: "",     // Google Analytics 4 / Google Ads tag, e.g. "G-XXXXXXX"
    tiktokPixelId: "",   // TikTok Pixel ID
    metricoolHash: "d2f746eef2d418f0a8379364d97d28bb"  // Metricool website visits tracker
  },

  // PLAYLISTS AND SUBMISSIONS
  spotifyPlaylistId: "6NOScmeECIxFvRz9jcinjm",
  playlistPandaUrl: "https://playlistpanda.com/curator/profile",   // check: should be RRR's public curator page
  grooverWidgetUrl: "https://groover.co/influencer/widget/0.retroreverbrecords?color=pink-yellow&ratio=rectangle&format=responsive&size=480&customText=Send%20us%20your%20track%20through%20Groover%2C%20get%20listened%20to%20and%20feedback%20guaranteed!&picture=true",

  // RRR's Bandcamp label ID. Release links carry it so they open through the RRR label.
  bandcampLabelId: "2880365093",

  // PayPal checkout with MORE WAYS TO PAY (card, Apple Pay/Google Pay where available,
  // Pay Later, MyBank, SEPA, iDEAL, Bancontact...). All money lands in the RRR PayPal.
  // Needs a free PayPal developer app: paste its Live Client ID here (see backend/SETUP.md).
  // Empty = simple PayPal buttons using paypalEmail (PayPal or card as guest).
  paypal: {
    clientId: "",            // Live client ID from developer.paypal.com
    currency: "EUR",
    plans: {                 // Subscription plan IDs, one per monthly tier
      artist: "",            // plan for prices.artist
      fan: "",               // plan for prices.fan
      supporterArtist: "",   // plan for prices.supporterArtist
      supporterFan: ""       // plan for prices.supporterFan
    }
  },

  // Asset deadlines in days before release day (owner decision, 29 Sep 2026):
  // streaming 3 weeks, Bandcamp 2 weeks.
  // Editorial pitching is NOT an RRR service; shown as guidelines only:
  // Bandcamp editorial 8–9 weeks (Bandcamp says 8 weeks is ideal), Spotify at least 7 days (official minimum).
  deadlines: { bandcampAssetsDays: 14, streamingAssetsDays: 21, editorialEarliestDays: 63, editorialLatestDays: 56, spotifyPitchDays: 7 },

  // Groover link for The Bandcamp Hour submissions.
  grooverUrl: "https://groover.co/band/signup/referral/influencer/16806/",

  // GENRES RRR RELEASES (owner picks, 30 Sep 2026). Shown in booking and submission forms.
  genres: ["Synthwave", "Retrowave", "Outrun", "Darksynth", "Cyberpunk", "Dreamwave", "Chillwave", "Vaporwave", "Spacesynth", "Italo Disco", "Synthpop", "New Wave", "Future Funk", "Darkwave", "Coldwave", "Industrial", "Post-punk (electronic)", "Electronica", "Electro", "Drum & Bass", "Nu-Disco", "Electropop", "Ambient", "Downtempo", "Chillout", "Lo-fi", "Experimental", "Chiptune", "Video game music", "Soundtrack / Cinematic", "Synth-rock", "Synth-metal", "Alternative / Indie", "Pop"],

  // RRR SELECTED RELEASE SERIES. Add a line to add a series.
  // Keep names and prefixes in step with SERIES in backend/Code.gs.
  // "about" is shown on the Series page: edit freely.
  series: [
    { name: "RRR SYNTH",       prefix: "RRSYN",  about: "Synthwave, retrowave, outrun",          color: "#FF2FA8" },
    { name: "RRR DARK",        prefix: "RRDRK",  about: "Darksynth, cyberpunk, darkwave",        color: "#FF2A5A" },
    { name: "RRR ELECTRONIC",  prefix: "RRELEC", about: "Electronic, electro, techno, dance",    color: "#3FD0FF" },
    { name: "RRR AMBIENT",     prefix: "RRAMB",  about: "Ambient, downtempo, chill",             color: "#2ED47A" },
    { name: "RRR ALTERNATIVE", prefix: "RRALT",  about: "Alternative, indie, rock, experimental", color: "#9B5CFF" }
  ],

  email: "retroreverbrecords@gmail.com",
  // Contact page extras. Leave "" to hide. WhatsApp in international format, e.g. "+39 379 ...".
  whatsapp: "+39 379 151 7235",
  // Discord DM: your Discord user ID (Discord: Settings > Advanced > Developer Mode, then right-click your name > Copy User ID).
  discordUserId: ""
};

// Older names some code still reads — kept in step automatically. Don't edit these.
window.RRR_CONFIG.membershipPrices = { artist: window.RRR_CONFIG.prices.artist, fan: window.RRR_CONFIG.prices.fan };
window.RRR_CONFIG.uploadFees = { single: window.RRR_CONFIG.prices.single, ep: window.RRR_CONFIG.prices.ep, album: window.RRR_CONFIG.prices.album, youtube: window.RRR_CONFIG.prices.youtube, merch: window.RRR_CONFIG.prices.merch };
