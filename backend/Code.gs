/* © 2016–2026 Retro Reverb Records. All rights reserved. Proprietary: no copying, reuse or redistribution without written permission. See LICENSE. */
/**
 * RRR AUTOMATION — Google Apps Script
 * ------------------------------------------------------------
 * One small program in your Google account that:
 *  1. Receives sign-ups and bookings from the website  → Google Sheet
 *  2. Receives PayPal payment notifications (IPN)      → Google Sheet + email to you
 *  3. Adds bookings (releases, social posts, YouTube)  → Google Calendar "RRR Releases"
 *  4. Serves each member's dashboard data               → member.html on the website
 *  5. Pulls stats from Songstats (optional, needs API key) and emails you a daily digest
 *  6. Collects newsletter sign-ups and sends the MONTHLY NEWSLETTER automatically
 *     (preview to you on the 28th, sent to subscribers on the 1st)
 *  7. Collects press/review links from artists; you approve them in the sheet
 *  8. RRR Selected Releases: artists submit a release, you approve it in the Releases tab,
 *     it gets a series + catalogue number (e.g. RRSYN-001) and shows on the website
 *
 * Setup: see backend/SETUP.md. Nothing here spends money.
 * Only the newsletter goes to the public, and only to people who opted in.
 */

// ---------- SETTINGS (edit these) ----------
const SETTINGS = {
  ownerEmail: 'retroreverbrecords@gmail.com',       // where alerts go
  // Owner, 4 Nov 2026: no email for every routine payment / booking. They're still saved in the sheet and
  // summed up in the 8am Claude brief. Problems (refunds, failed or cancelled payments, underpaid, unknown
  // booking) and shop orders that need posting still email straight away. Set true to get them all again.
  instantInfoEmails: false,
  // Your upload deadlines (alerts to you): RouteNote this many days before release; Bandcamp on release day.
  streamingUploadDays: 14,
  // Optional phone alerts: install the free ntfy app, subscribe to a secret topic name, put it here (e.g. 'rrr-jobs-x7k2p9').
  ntfyTopic: '',
  // Demo / walkthrough accounts: sign up with retroreverbrecords+anything@gmail.com.
  // They skip payment, bookings confirm without paying and take no real dates or calendar slots.
  // Remove them with the menu: RRR → Remove demo test data.
  demoEmailPrefix: 'retroreverbrecords+',
  paypalEmail: 'retroreverbrecords@gmail.com',      // PayPal account that receives money
  calendarName: 'RRR Releases',
  siteUrl: 'https://retroreverbrecords.com/',
  songstatsBase: 'https://api.songstats.com/enterprise/v1', // confirm in Songstats docs
  songstatsLabelId: 'ywz70gl4',                      // from songstats.com/label/ywz70gl4
  // Deadlines (days before release) — keep in step with assets/config.js
  bandcampAssetsDays: 14,   // owner decision 29 Sep 2026: Bandcamp 2 weeks
  streamingAssetsDays: 21,  // streaming 3 weeks
  termsUrl: 'terms.html',
  spotifyPlaylist: 'https://open.spotify.com/playlist/6NOScmeECIxFvRz9jcinjm',
  // Newsletter: 'auto' = preview to you on the 28th, sent on the 1st.
  //             'preview' = only ever sent to you (you forward it yourself).
  //             'off' = nothing.  Can also be changed in the Settings tab of the sheet.
  newsletterMode: 'auto',
  dailySendLimit: 90,  // free Gmail allows ~100 emails a day; the rest go out the next days
  releaseDecisionEmails: true, // email artists when a Selected Release is approved or not selected
  socialLeadDays: 3,
  bulletinDay: 4,              // weekly Bandcamp bulletin email to you: 0 = Sunday … 4 = Thursday          // social posts: book at least this many days ahead
  memberFreeBandcampPerMonth: 1, // members: Bandcamp releases included per calendar month (owner, 19 Oct 2026). Streaming releases are included without a monthly cap.
  maxReleasesPerWeek: 0,       // release slots per week (Mon–Sun). 0 = no limit. Over the limit, bookings are flagged 'date full' for you
  // Slots per day. A date is only taken once the booking is PAID (first to pay gets it).
  // How many bookings each day can take. Change the numbers any time.
  slotsPerDay: { 'bandcamp-release': 1, 'streaming-release': 3, 'youtube-upload': 2 },
  // Social posts: daily limit per platform and post type (owner, 13 Oct 2026), and free posts per artist per month
  socialChannels: {
    'ig-feed': { label: 'Instagram post', perDay: 2 }, 'ig-reel': { label: 'Instagram Reel', perDay: 1 }, 'ig-story': { label: 'Instagram story', perDay: 3 },
    'fb-feed': { label: 'Facebook post', perDay: 2 }, 'fb-reel': { label: 'Facebook Reel', perDay: 1 }, 'fb-story': { label: 'Facebook story', perDay: 3 },
    'threads': { label: 'Threads post', perDay: 2 }, 'bluesky': { label: 'Bluesky post', perDay: 5 }, 'x': { label: 'X post', perDay: 5 },
    'tiktok': { label: 'TikTok', perDay: 2 }, 'yt-short': { label: 'YouTube Short', perDay: 1 },
    'discord': { label: 'Discord announcement', perDay: 3 }, 'tbh-shoutout': { label: 'Bandcamp Hour on-air shout-out', perDay: 5 } },
  freePostsPerMonth: 2,
  discordInvite: 'https://discord.gg/P2sjDBEtN',   // change when the permanent invite is made
  // BANDCAMP PAYOUTS: fans pay RRR's PayPal, RRR pays each artist their sales minus the standard Bandcamp and PayPal
  // charges (RRR takes nothing and covers the PayPal Payouts fee). Report to the owner on the 30th (last day in February)
  // for all unpaid sales up to the end of the previous month; one approve click sends the money.
  payouts: {
    day: 30, minimum: 25,                       // per currency; smaller amounts carry over to next month
    bandcampShare: { digital: 0.15, physical: 0.10 }, // Bandcamp's standard revenue share – CHECK against your Bandcamp statements
    paypalFeeEstimate: { pct: 0.034, fixed: 0.35 },   // only used when the real fee isn't known from PayPal – CHECK
    excludeUrls: []                             // Bandcamp URLs (or parts) that are NOT paid out, e.g. old-deal releases
  },
  paidKinds: ['bandcamp-release', 'streaming-release', 'youtube-upload', 'merch-listing'],
  // The Bandcamp Hour: the website shows a LIVE banner and player when the RRR YouTube channel is live.
  // Checked every 5 minutes. Menu: RRR → Bandcamp Hour: I'm live now / Show ended (instant, overrides the check).
  liveShow: { name: 'The Bandcamp Hour', youtubeLivePage: 'https://www.youtube.com/@RetroReverbRecords/live', mixcloud: 'https://www.mixcloud.com/spectrumonair/' }
};

// Sheet tabs and their columns. Created automatically on first run.
const TABS = {
  Spam:         ['received','form','email','reason','fields'],
  Contact:      ['received','name','email','member_id','topic','message','status'],
  Shows:        ['show_id','created','status','show_name','promoter','contact_name','email','member_id','repeat','day','date','start','length_min','timezone','stream_url','website','genres','description','clash','notes'],
  Giveaway:     ['received','giveaway','name','email','username','platform','newsletter','status'],
  RefundRequests: ['received','request_id','name','email','member_id','payment_for','payment_date','amount','paypal_txn','reason','description','status'],
  Members:      ['member_id','created','type','name','artist','email','country','address_line1','address_line2','city','postcode','bandcamp','status','plan','paypal_subscr_id','points','rank','songstats_artist_id','public','referred_by','artist_type','bandcamp_linked','bandcamp_pro','admin_notes','link_method','standing','payment_issue_since','payment_chase','role','admin_key','spotify','rank_since','youtube_name','stats_pro','stats_link','paypal_payout','paypal_pending','paypal_token','founder','billing','free_release','instagram','photo','trial_code','trial_ends','artist_profile','artist_profile_digest','artist_profile_expires'],
  Agreements:   ['member_id','signed_at_server','signed_at_client','signature_name','email','type','terms_version','agreed_terms_conduct_privacy','agreed_ai_release_policy','agreed_bandcamp_link','user_agent','page','copy_emailed'],
  Payments:     ['received','txn_type','payment_status','amount','currency','item_name','payer_email','member_id','txn_id','subscr_id','raw','booking_id','booking_outcome'],
  Bookings:     ['created','kind','member_id','artist','email','title','format','date','details','status','calendar_event_id','booking_id','paid_amount','txn_id','uploaded','review_token','check_note','scheduled','preferred_date','release_entitlement','payment_status','expected_amount','release_decision','decision_note','approval_date','calendar_event_ids','calendar_change','calendar_change_date','calendar_sequence'],
  Achievements: ['member_id','achievement','earned_on','points','note','key'],
  Sales:        ['sale_id','date','member_id','artist','item','url','qty','price','currency','type','fan','payout_id'],
  Payouts:      ['payout_id','period','created','member_id','artist','paypal','currency','sales','gross','bandcamp_share','paypal_fees','fee_basis','net','status','sent_at','paypal_batch','statement_sent','note'],
  CardClaims:   ['created','member_id','artist','email','style','photo','instrument','fun_stat','fact','ideas','status','due','card_no','notes'],
  Posts:        ['member_id','platform','date','link','status','caption','likes','views','booking_id','assets'],
  Stats:        ['member_id','updated','spotify_monthly_listeners','spotify_streams','playlists','youtube_views','tiktok_views','source'],
  Subscribers:  ['email','created','source','consent','status','token','member_id'],
  Press:        ['created','artist','email','outlet','title','url','quote','approved'],
  Claims:       ['created','member_id','action','points','proof','note','approved','key'],
  Withdrawals:  ['received','name','email','member_id','contract_date','what','detail','sent_at','acknowledged','refund_by','refund_status'],
  Blocked:      ['email','member_id','standing','since','reason','owner_checklist_sent'],
  Releases:     ['release_id','created','member_id','artist','email','title','bandcamp_url','artwork_url','genre','subgenre','release_date',
                 'description','why_fit','spotify_url','youtube_url','affiliation','series','catalogue_no','featured','status','approved_on','notified','admin_notes',
                 'audio_url','ai_declared','ai_score','ai_result','sound_check','ai_checked','ai_case'],
  Feedback:     ['created','type','rating','message','page','email','member_id','status'],
  ModLog:       ['when','admin_id','admin_name','member_id','member_name','action','reason'],
  Links:        ['created','member_id','artist','email','bandcamp_url','method','temp_password','token','status','ready_at','linked_at','notified'],
  Providers:    ['provider_id','created','status','name','contact_name','email','services','genres','description','prices','website','social','country','notes'],
  ProviderReviews: ['review_id','created','provider_id','reviewer_name','email','stars','comment','token','status'],
  Disputes:     ['case','created','release_id','member_id','artist','email','title','reason','proof_types','proof_links','files','used_ai_tools','status','decision_notes','notified'],
  Newsletter:   ['month','created','subject','sent_to','queued','status'],
  Queue:        ['email','month','sent'],
  Settings:     ['key','value'],
  Codes:        ['code','action','label','points','valid_from','hours','created','note'],
  Notices:      ['created','type','member_id','name','text','action_text','action_url','public','booking_id'],
  Onboarding:   ['member_id','step','sent','email'],
  NotifSeen:    ['member_id','key','seen_at'],
  Log:          ['time','what','detail']
};

// Karate belts, then Dans. Keep in step with assets/levels.js on the website.
const RANKS = [
  { name: 'White belt', min: 0 }, { name: 'Yellow belt', min: 100 }, { name: 'Orange belt', min: 250 },
  { name: 'Green belt', min: 450 }, { name: 'Blue belt', min: 700 }, { name: 'Purple belt', min: 1000 },
  { name: 'Brown belt', min: 1400 }, { name: 'Black belt · 1st Dan', min: 2000 }, { name: '2nd Dan', min: 2700 },
  { name: '3rd Dan', min: 3400 }, { name: '4th Dan', min: 4200 }, { name: '5th Dan', min: 5000 },
  { name: '6th Dan', min: 5900 }, { name: '7th Dan', min: 6900 }, { name: '8th Dan', min: 7900 },
  { name: '9th Dan', min: 9000 }, { name: '10th Dan', min: 10000 }
];
// One-off badges (awarded once). Repeatable points use addPoints_().
const AUTO_ACHIEVEMENTS = {
  joined:        { title: 'Joined the community', points: 10 },
  firstRelease:  { title: 'First release booked', points: 15 },
  firstPost:     { title: 'First social post booked', points: 5 },
  firstVideo:    { title: 'First YouTube upload', points: 5 },
  newsletter:    { title: 'Newsletter subscriber', points: 5 },
  loyal3:        { title: '3 months a member', points: 30 },
  loyal12:       { title: '1 year a member', points: 120 }
};
// Repeatable point values (see the Levels page)
const POINTS = { seriesPick: 50, releaseBooked: 15, postBooked: 5, videoBooked: 5, activeMonth: 10, fanReferral: 20, artistReferral: 40, pressApproved: 20 };

// ============================================================
// WEB ENDPOINTS
// ============================================================
function doPost(e) {
  try {
    const p = (e && e.parameter) || {};
    if (p.txn_type || p.payment_status || p.ipn_track_id) return handlePayPal_(e);
    const kind = p.form || 'unknown';
    if (isSpam_(kind, p)) return text_('ok'); // bot protection: quietly drop, logged in the Spam tab
    if (kind === 'signup') return handleSignup_(p);
    if (/^artist-profile-(link|read|save)$/.test(kind)) return json_(artistProfileAction_(kind, p));
    // Bookings: exact names only (an earlier loose match sent 'rrr-release' Series submissions here by mistake)
    if (/^(bandcamp-release|streaming-release|social-post|youtube-upload|merch-listing)$/.test(kind)) return handleBooking_(kind, p);
    if (kind === 'newsletter') return handleSubscribe_(p);
    if (kind === 'unsubscribe') { const r = findRow_('Subscribers', 'email', String(p.email || '').trim().toLowerCase()); if (r) updateRow_('Subscribers', 'email', r.email, { status: 'unsubscribed' }); return text_('ok'); }
    if (kind === 'press') return handlePress_(p);
    if (kind === 'claim') return handleClaim_(p);
    if (kind === 'rrr-release') return handleReleaseSubmission_(p);
    if (kind === 'withdrawal') return handleWithdrawal_(p);
    if (kind === 'contact') return handleContact_(p);
    if (kind === 'refund-request') return handleRefundRequest_(p);
    if (kind === 'giveaway') return handleGiveaway_(p);
    if (kind === 'show-request') return handleShowRequest_(p);
    if (kind === 'card-claim') return handleCardClaim_(p);
    if (kind === 'notif-seen') return markSeen_(p);
    if (kind === 'payout-approve') return payoutApprove_(p);
    if (kind === 'payout-email') return payoutEmailRequest_(p);
    if (kind === 'ai-result') return handleAiResult_(p);
    if (kind === 'ai-dispute') return handleDispute_(p);
    if (kind === 'feedback') {
      append_('Feedback', { created: new Date(), type: p.type, rating: p.rating || '', message: String(p.message || '').slice(0, 3000), page: String(p.page || '').slice(0, 200), email: p.email || '', member_id: String(p.member_id || '').toUpperCase(), status: 'new' });
      notify_('RRR feedback (' + (p.type || 'other') + (p.rating ? ', ' + p.rating + '/5' : '') + ')', String(p.message || '') + '\n\nPage: ' + (p.page || '-') + '\nReply to: ' + (p.email || 'no email given') + '\n' + sheetUrl_());
      return text_('ok');
    }
    if (kind === 'provider-apply') return handleProviderApply_(p);
    if (kind === 'provider-review') return handleProviderReview_(p);
    if (kind === 'link-request') return handleLinkRequest_(p);
    if (kind === 'mod-action') return handleModAction_(p);
    if (/^submit-/.test(kind) && typeof handleSubmitForm_ === 'function') return handleSubmitForm_(kind, p); // RRR Submit (Submit.gs)
    if (kind === 'payment') return handleCardPayment_(p);
    log_('unknown form', JSON.stringify(p).slice(0, 500));
    return text_('ok');
  } catch (err) {
    log_('error doPost', String(err && err.stack || err));
    return text_('error');
  }
}

// member.html calls: ?member=RRR-XXXX  → public JSON for that member
function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.release_checkout) {
    const id = String(q.release_checkout).toUpperCase();
    const b = /^BK-[A-Z0-9]{12}$/.test(id) && findRow_('Bookings', 'booking_id', id);
    return json_({ ready: !!(b && isReleaseBooking_(b.kind) && b.release_entitlement === 'paid' &&
      b.status === 'awaiting payment' && b.payment_status === 'unpaid' && Number(b.expected_amount) === Number(q.amount)) });
  }
  if (q.press) return json_({ ok: true, press: rows_('Press').filter(r => /^yes/i.test(String(r.approved))).reverse().slice(0, 60)
    .map(r => ({ artist: r.artist, outlet: r.outlet, title: r.title, url: r.url, quote: r.quote, date: r.created })) });
  if (q.unsubscribe) return unsubscribe_(q.unsubscribe);
  if (q.series) return json_({ ok: true, series: SERIES, releases: publicSelectedReleases_() });
  if (q.aiqueue) return aiQueue_(q.key);
  if (q.slot === 'social-post') return json_(channelInfo_(q.ch, q.date));
  if (q.slot) return json_(slotInfo_(q.slot, q.date));
  if (q.slots) return json_(slotsFull_(q.slots));
  if (q.linkready) return linkReady_(q.linkready, q.json);
  if (q.mod) return modList_(q.mod);
  if (q.hq) return ownerStats_(q.hq);
  if (q.live) return json_(liveState_());
  if (q.review) return reviewPost_(q.review, q.d, q.t);
  if (q.payout) return payoutPage_(q.payout, q.t);
  if (q.payoutconfirm) return payoutEmailConfirm_(q.payoutconfirm);
  if (q.isfounder) { const fm = findRow_('Members', 'email', String(q.isfounder).trim()); return json_({ ok: true, memberFree: !!(fm && q.kind && memberReleaseFree_(fm, String(q.kind), String(q.d || ''))), member: !!(fm && /^active/i.test(String(fm.status)) && standing_(fm) !== 'removed'), founder: !!(fm && fm.founder === 'yes'), freeRelease: !!(fm && rewardReleaseAvailable_(fm)) }); }
  if (q.providers) return json_(providersPublic_());
  if (q.provreview) return providerReviewConfirm_(q.provreview);
  if (q.shows) return json_(showsPublic_());
  if (q.notices) return json_({ ok: true, notices: noticesPublic_() });
  if (q.hall) return json_(hallOfFame_());
  if ((q.curators || q.queue) && typeof submitGet_ === 'function') return submitGet_(q); // RRR Submit (Submit.gs)
  if (q.login) return loginLink_(q.login);
  const id = (e && e.parameter && e.parameter.member || '').trim().toUpperCase();
  if (!id) return json_({ ok: false, error: 'missing member id' });
  const m = findRow_('Members', 'member_id', id);
  if (!m || String(m.public).toLowerCase() === 'no' || standing_(m) === 'removed') return json_({ ok: false, error: 'not found' });
  return json_({ ok: true, member: publicProfile_(m) });
}

// Log in: member.html asks for an email; if it belongs to a member we email their personal sign-in link.
// Always answers ok, so nobody can use it to check who is a member. One email per address every 10 minutes.
function loginLink_(email) {
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return json_({ ok: false, error: 'email' });
  const cache = CacheService.getScriptCache(), key = 'login:' + em;
  if (cache.get(key)) return json_({ ok: true });
  cache.put(key, '1', 600);
  const m = findRow_('Members', 'email', em);
  if (!m || standing_(m) === 'removed') { log_('login: no member', em); return json_({ ok: true }); }
  const link = SETTINGS.siteUrl + 'member.html?id=' + encodeURIComponent(m.member_id);
  try {
    MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: 'Your RRR sign-in link',
      body: 'Hi ' + (m.artist || m.name || '') + ',\n\nTap this link to log in to Retro Reverb Records on this device:\n' + link + '\n\nYour member ID is ' + m.member_id + '. Keep it safe: it opens your dashboard.\n\nOnce you\'re logged in, the site remembers you: you can book releases and social posts without signing up again.\n\nDidn\'t ask for this? Just ignore this email.\n\nRetro Reverb Records',
      htmlBody: '<div style="font:16px/1.5 Arial,sans-serif;color:#222;max-width:520px">Hi ' + String(m.artist || m.name || '').replace(/[<>&"]/g, '') + ',<br><br>Tap the button to log in to Retro Reverb Records on this device:<br><br><a href="' + link + '" style="display:inline-block;background:#ff2bd6;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:6px">Log in to RRR</a><br><br>Your member ID is <b>' + m.member_id + '</b>. Keep it safe: it opens your dashboard.<br><br>Once you\'re logged in, the site remembers you: you can book releases and social posts without signing up again.<br><br><span style="color:#888;font-size:13px">Didn\'t ask for this? Just ignore this email.</span><br><br>Retro Reverb Records</div>' });
    log_('login link sent', m.member_id);
  } catch (err) { log_('login link failed', String(err)); }
  return json_({ ok: true });
}

// Artist profile links are a separate email-verified session. Dashboard IDs are public.
const ARTIST_PROFILE_FIELDS_ = {
  artist: 160, contact: 160, location: 160, bio: 2000, photo: 600, social: 800,
  spotify: 600, apple_music: 600, bandcamp: 600, routenote_account: 60,
  publishing_org: 160, publisher: 160
};

function artistProfileMember_(member) {
  return member && member.type === 'artist' && inGoodStanding_(member);
}

function artistProfileDigest_(token) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
}

function artistProfileLink_(email) {
  const address = String(email || '').trim().toLowerCase();
  const generic = { ok: true };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address) || address.length > 254) return generic;
  return withBookingLock_(() => {
    const member = findRow_('Members', 'email', address);
    if (!artistProfileMember_(member) || Number(member.artist_profile_expires) > Date.now() + 20 * 60000) return generic;
    const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    updateRow_('Members', 'member_id', member.member_id, {
      artist_profile_digest: artistProfileDigest_(token),
      artist_profile_expires: Date.now() + 30 * 60000
    });
    SpreadsheetApp.flush();
    try {
      MailApp.sendEmail({ to: member.email, name: 'Retro Reverb Records', subject: 'Your private RRR artist profile link',
        body: 'Open this link to edit your RRR artist profile. It expires in 30 minutes.\n\n' +
          SETTINGS.siteUrl + 'artist-profile.html#' + token + '\n\nIf you did not request this link, you can ignore this email.' });
    } catch (e) {
      updateRow_('Members', 'member_id', member.member_id, { artist_profile_expires: 0 });
      log_('artist profile link delivery failed', member.member_id);
    }
    return generic;
  });
}

function artistProfileData_(member) {
  let saved = {};
  try { saved = JSON.parse(member.artist_profile || '{}') || {}; } catch (e) {}
  const defaults = {
    artist: member.artist || member.name, contact: member.name, location: member.country,
    photo: member.photo, social: member.instagram, bandcamp: member.bandcamp, spotify: member.spotify
  };
  const profile = {};
  Object.keys(ARTIST_PROFILE_FIELDS_).forEach(field => {
    profile[field] = String(Object.prototype.hasOwnProperty.call(saved, field) ? saved[field] : defaults[field] || '');
  });
  return Object.assign(profile, { email: String(member.email || '') });
}

function artistProfileAction_(action, p) {
  if (action === 'artist-profile-link') return artistProfileLink_(p.email);
  const token = String(p.token || '');
  const expired = { ok: false, error: 'This link has expired. Request a new link to continue.' };
  if (!/^[a-f0-9]{64}$/i.test(token)) return expired;
  return withBookingLock_(() => {
    const digest = artistProfileDigest_(token);
    const member = findRow_('Members', 'artist_profile_digest', digest);
    if (!artistProfileMember_(member) || member.artist_profile_digest !== digest ||
        !(Number(member.artist_profile_expires) > Date.now())) return expired;
    if (action === 'artist-profile-read') return { ok: true, profile: artistProfileData_(member) };

    const profile = {};
    for (const [field, limit] of Object.entries(ARTIST_PROFILE_FIELDS_)) {
      const value = String(p[field] || '').trim();
      if (value.length > limit) return { ok: false, error: 'Shorten the ' + field.replace(/_/g, ' ') + ' field.' };
      if (value && ['photo', 'bandcamp', 'spotify', 'apple_music'].includes(field) && !/^https:\/\/[^\s/]+(?:[/][^\s]*)?$/i.test(value)) {
        return { ok: false, error: 'Use an HTTPS link for ' + field.replace(/_/g, ' ') + '.' };
      }
      profile[field] = value;
    }
    if (!profile.artist) return { ok: false, error: 'Enter an artist name.' };
    updateRow_('Members', 'member_id', member.member_id, { artist_profile: JSON.stringify(profile) });
    return { ok: true };
  });
}

// ============================================================
// SIGN-UPS
// ============================================================
function handleSignup_(p) {
  // Removed members can't join again (Code of Conduct: Blocking and removing abusive users)
  const em = String(p.email || '').trim().toLowerCase();
  if (em && rows_('Blocked').some(b => String(b.email).toLowerCase() === em && /removed/i.test(String(b.standing)))) {
    log_('signup refused: blocked email', em);
    notify_('Blocked person tried to sign up: ' + em, 'Their sign-up was not created. If they pay through PayPal anyway, refund them.\n' + sheetUrl_());
    return text_('ok');
  }
  // The website makes the member ID so it can go straight to PayPal with it
  let id = String(p.member_id || '').toUpperCase();
  if (!/^RRR-[A-Z0-9]{5}$/.test(id) || findRow_('Members', 'member_id', id)) id = newMemberId_();
  append_('Members', {
    member_id: id, created: new Date(), type: p.type || 'fan', name: p.name, artist: p.artist,
    email: p.email, country: p.country, address_line1: p.address_line1, address_line2: p.address_line2,
    city: p.city, postcode: p.postcode, bandcamp: p.bandcamp, status: isDemo_(p.email) ? 'active (demo)' : 'pending payment',
    instagram: cleanHandle_(p.instagram),
    plan: p.type === 'artist' ? (String(p.stats_pro) === 'yes' ? 'Artist + Stats Pro' : 'Artist') : 'Fan', points: 0, rank: 'White belt', public: 'yes',
    artist_type: p.type === 'artist' ? 'Member' : '', bandcamp_linked: p.type === 'artist' ? 'no' : '',
    stats_pro: p.type === 'artist' && String(p.stats_pro) === 'yes' ? 'yes' : '', stats_link: String(p.stats_link || '').slice(0, 300),
    founder: p.type === 'artist' && p.founder === 'yes' ? (isFounderEmail_(p.email) ? 'yes' : 'claimed – check') : '',
    billing: p.type === 'artist' && ['yearly', '3 months', '6 months', '9 months'].indexOf(p.billing) >= 0 ? p.billing : 'monthly',
    paypal_payout: p.type === 'artist' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(p.payout_paypal || '').trim()) ? String(p.payout_paypal).trim().toLowerCase() : ''
  });
  // Free-trial code (e.g. EDEN-xxxxx, 3 months): remember it so the trial-ending warning goes out a week before the first payment
  const trialCode = String(p.trial_code || '').toUpperCase().trim(), trialMonths = Math.round(Number(p.trial_months) || 0);
  if (/^[A-Z0-9_-]{3,20}$/.test(trialCode) && trialMonths >= 1 && trialMonths <= 12 && p.founder !== 'yes') {
    const ends = new Date(); ends.setMonth(ends.getMonth() + trialMonths);
    updateRow_('Members', 'member_id', id, { trial_code: trialCode, trial_ends: ends });
  }
  let photoUrl = '';
  try { photoUrl = saveMemberPhoto_(id, p.photo_data); if (photoUrl) updateRow_('Members', 'member_id', id, { photo: photoUrl }); } catch (e) { log_('member photo failed', String(e)); }
  if (p.type === 'artist' && p.founder === 'yes') {
    if (isFounderEmail_(p.email)) { updateRow_('Members', 'member_id', id, { stats_pro: 'yes', plan: 'Founding Artist' + (p.billing === 'yearly' ? ' (yearly)' : /months/.test(String(p.billing)) ? ' (every ' + p.billing + ')' : '') }); notify_('🌟 Founding Artist joined: ' + (p.artist || p.name), id + ' (' + (p.billing === 'yearly' ? 'yearly' : 'monthly') + ', first month free). Stats are included: find them on Songstats and put their artist ID in Members → songstats_artist_id.\n' + sheetUrl_()); }
    else notify_('Founder link used by someone not on the founder list: ' + (p.artist || p.name), (p.email || '') + ' signed up through a founder link but isn\'t in Settings → founder_emails. If they are an original RRR artist, add their email there and set Members → founder to yes; otherwise set it to no. Their first PayPal payment is free for a month either way.\n' + sheetUrl_());
  }
  if (p.type === 'artist' && String(p.stats_pro) === 'yes' && SETTINGS.instantInfoEmails) notify_('📈 Stats Pro sign-up: ' + (p.artist || p.name), 'Nothing to do: Claude handles this.\n\nMember ' + id + ' chose Stats Pro (Spotify link: ' + (p.stats_link || 'none given') + '). Once they have paid, Claude finds them on Songstats and switches their stats on.');
  if (isDemo_(p.email)) award_(id, 'joined'); // real members get their joining points when the first payment arrives
  // Owner alert for every new sign-up (owner request 17 Oct 2026). Payment alerts still come separately.
  else try {
    const who = p.artist || p.name || '(no name)', isA = p.type === 'artist';
    notify_('👉 Action: New ' + (isA ? 'artist' : 'fan') + ' – ' + who + (p.country ? ' (' + p.country + ')' : '') + ' joined',
      'WHAT TO DO: nothing yet. When they pay, you get a payment email and Claude makes their welcome video.\n\n' +
      'Who: ' + who + (p.artist && p.name ? ' (' + p.name + ')' : '') + '\nEmail: ' + (p.email || '-') +
      '\nInstagram: ' + (cleanHandle_(p.instagram) ? '@' + cleanHandle_(p.instagram) : 'not given') +
      '\nPhoto/logo: ' + (photoUrl ? 'yes – ' + photoUrl : 'not sent (the welcome video uses their name)') +
      (p.bandcamp ? '\nBandcamp: ' + p.bandcamp : '') + (p.referred_by ? '\nInvited by: ' + p.referred_by : '') +
      (p.trial_code ? '\nFree-trial code: ' + String(p.trial_code).toUpperCase() + ' (' + (Number(p.trial_months) || 1) + ' months free)' : '') +
      '\n\nOpen the sheet: ' + sheetUrl_());
  } catch (e) { log_('new member alert failed', String(e)); }

  // Signed agreement: stored, and a copy emailed to the member
  const isArtist = p.type === 'artist';
  const version = p.terms_version || '';
  let emailed = 'no';
  try {
    MailApp.sendEmail({ to: p.email, name: 'Retro Reverb Records', subject: 'Welcome to the family, ' + (p.artist || p.name || '') + '! Your RRR member ID ' + id,
      htmlBody: welcomeEmail_(p, id, version, isArtist) });
    emailed = 'yes';
  } catch (err) { log_('agreement email failed', String(err)); }
  append_('Agreements', { member_id: id, signed_at_server: new Date(), signed_at_client: p.signed_at || '', signature_name: p.signature || '', email: p.email, type: p.type,
    terms_version: version, agreed_terms_conduct_privacy: p.agree_terms === 'yes' ? 'yes' : 'NO', agreed_ai_release_policy: isArtist ? (p.agree_ai === 'yes' ? 'yes' : 'NO') : 'n/a',
    agreed_bandcamp_link: isArtist ? (p.agree_link === 'yes' ? 'yes' : 'NO') : 'n/a', user_agent: p.user_agent || '', page: p.signed_on_page || '', copy_emailed: emailed });

  // Referral points for whoever invited them
  if (p.referred_by) {
    const ref = String(p.referred_by).trim();
    const inviter = findRow_('Members', 'member_id', ref) || findRow_('Members', 'artist', ref) || findRow_('Members', 'name', ref);
    // Points go to the inviter once this new member has paid their first month (see referralPoints_)
    updateRow_('Members', 'member_id', id, { referred_by: inviter && inviter.member_id !== id ? inviter.member_id : ref });
  }
  // (The old "New RRR sign-up" owner email was removed 20 Oct 2026: the ⚠️ New RRR member alert above replaces it.)
  return text_('ok');
}

// ============================================================
// BOOKINGS → sheet + calendar
// ============================================================
// "Get the most from your membership" block (welcome email)
function bestOf_(u, dash, isArtist) {
  const a = (href, t) => '<a href="' + href + '" style="color:#E0068A;font-weight:700">' + t + '</a>';
  const tips = [
    '📱 ' + a(dash + '#install', 'Put RRR on your phone') + ': on iPhone tap Share → Add to Home Screen; on Android tap ⋮ → Install app. It opens straight to your dashboard.',
    '🔔 ' + a(dash, 'Check your notifications') + ' at the top of your dashboard: step-by-step guides, plus news like points, belts and your posts going live. Tap "Got it" to clear one.',
    '🥋 ' + a(u + 'levels.html', 'Earn points and belts') + ' by backing other artists: buying, sharing, adding to playlists, helping out.',
    '📻 ' + a(u + 'live.html', 'Tune in to The Bandcamp Hour') + ', live Sundays 3–5pm UK on Spectrum On Air. Catch the code word on air for bonus points.'
  ];
  if (isArtist) tips.push(
    '📣 ' + a(u + 'book.html#social', 'Book your free social posts') + ': ' + SETTINGS.freePostsPerMonth + ' a month on the RRR accounts. Book at least ' + SETTINGS.socialLeadDays + ' days ahead.',
    '🃏 ' + a(u + 'cards.html#claim', 'Claim your Synth Stars card') + ': free, one of a kind, designed for you within 4 weeks.',
    '🎧 ' + a(u + 'submit.html', 'Send a track to curators') + ' with RRR Submit: radio shows, playlists and blogs, with honest feedback.',
    '💿 ' + a(u + 'book.html', 'Book releases') + ' on Bandcamp, streaming or both, and keep 100% of your royalties.');
  else tips.push('🃏 ' + a(u + 'cards.html', 'Collect Synth Stars cards') + ' of your favourite RRR artists.');
  tips.push('💬 Join the family on ' + a(SETTINGS.discordInvite || (u + 'index.html#community'), 'Discord') + ' and follow the label on ' + a('https://retroreverbrecords.bandcamp.com', 'Bandcamp') + ' for release news and listening parties.');
  return '<div style="background:#f7f4ff;border-radius:10px;padding:14px 16px;margin:0 0 18px"><p style="margin:0 0 8px;font-weight:700;color:#07061A">Get the most from your membership</p>' +
    tips.map(t => '<p style="margin:0 0 8px;font:14px/1.5 Arial,sans-serif;color:#222">' + t + '</p>').join('') + '</div>';
}
// Welcome email: friendly first, the signed-agreement record underneath
function welcomeEmail_(p, id, version, isArtist) {
  const u = SETTINGS.siteUrl, dash = u + 'member.html?id=' + id, demo = isDemo_(p.email);
  const when = Utilities.formatDate(new Date(), 'Europe/Rome', "d MMMM yyyy 'at' HH:mm 'Italy time'");
  const yes = v => v === 'yes' ? 'yes' : 'no';
  const btn = (href, text) => '<a href="' + href + '" style="display:inline-block;background:#FF2FA8;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:8px;letter-spacing:.04em">' + text + '</a>';
  const step = (n, html) => '<tr><td style="vertical-align:top;padding:6px 12px 6px 0;font:700 18px Arial,sans-serif;color:#3FD0FF">' + n + '</td><td style="padding:6px 0;font:15px/1.5 Arial,sans-serif;color:#222">' + html + '</td></tr>';
  const steps = [];
  if (!demo) steps.push('<b>Set up your monthly payment</b> if you haven\'t yet: your account goes live when it arrives.');
  steps.push('<b><a href="' + dash + '" style="color:#E0068A">Open your member dashboard</a></b>: your belt, points and releases. Save it to your phone\'s home screen.');
  if (isArtist) {
    steps.push('<b><a href="' + u + 'series.html#linking" style="color:#E0068A">Link your Bandcamp to RRR</a></b>: needed for Bandcamp releases, and it gets you free Bandcamp VIP.');
    steps.push('<b><a href="' + u + 'book.html" style="color:#E0068A">Book your first release</a></b>: 1 Bandcamp release a month is included in your membership. Pick a free date.');
  } else {
    steps.push('<b><a href="' + u + 'cards.html" style="color:#E0068A">Start collecting Synth Stars cards</a></b> and support the artists you love.');
  }
  return '<div style="background:#f4f1fb;padding:24px 12px"><div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e3dcf5">' +
    '<div style="background:#07061A;padding:22px;text-align:center"><img src="' + u + 'assets/rrr-wordmark.png" alt="Retro Reverb Records" width="260" style="max-width:80%;height:auto"><br>' +
    '<img src="' + u + 'assets/welcome-neon.jpg" alt="Welcome to the Family!" width="420" style="max-width:100%;height:auto;margin-top:10px"></div>' +
    '<div style="padding:24px 24px 8px;font:15px/1.55 Arial,sans-serif;color:#222">' +
    '<p style="margin:0 0 12px">Hi ' + (p.name || '') + ',</p>' +
    '<p style="margin:0 0 16px"><b>Welcome to the family!</b> You\'re now part of the RRR Community' + (p.artist ? ' as <b>' + p.artist + '</b>' : '') + '. We\'re really glad you\'re here.</p>' +
    '<div style="border:2px solid #3FD0FF;border-radius:10px;padding:14px 16px;margin:0 0 18px;text-align:center"><div style="font-size:12px;letter-spacing:.14em;color:#666">YOUR MEMBER ID</div><div style="font:700 28px/1.3 Courier New,monospace;letter-spacing:.1em;color:#07061A">' + id + '</div><div style="font-size:13px;color:#666">Keep it safe: it opens your dashboard and forms.</div></div>' +
    (demo ? '<p style="background:#fff3c4;padding:10px 12px;border-radius:8px;margin:0 0 16px"><b>Demo account:</b> payment skipped. This is a test account.</p>' : '') +
    '<p style="margin:0 0 6px;font-weight:700">What next</p><table role="presentation" style="border-collapse:collapse;margin:0 0 18px">' + steps.map((h, i) => step(i + 1, h)).join('') + '</table>' +
    bestOf_(u, dash, isArtist) +
    '<p style="text-align:center;margin:0 0 22px">' + btn(dash, 'OPEN MY DASHBOARD') + '</p>' +
    '<p style="margin:0 0 18px">Questions? Just reply to this email.</p>' +
    '<p style="margin:0 0 4px">See you in the community,<br><b>Retro Reverb Records</b></p></div>' +
    '<div style="margin:12px 24px 24px;padding:14px 16px;background:#f7f7f9;border-radius:10px;font:13px/1.5 Arial,sans-serif;color:#555">' +
    '<b style="color:#333">Your signed agreement (keep this email)</b><br>' +
    'Signed by: ' + (p.signature || '') + ' · ' + when + ' · Member ID ' + id + ' · Version ' + version + '<br>' +
    'Agreed to the RRR Member Agreement (Membership Terms, Code of Conduct, Refund Policy, Privacy Policy): ' + yes(p.agree_terms) +
    (isArtist ? '<br>Agreed to the AI-Generated Music Policy and Release Policy: ' + yes(p.agree_ai) + '<br>Understands Bandcamp linking is needed for Bandcamp sales to be paid straight to them: ' + yes(p.agree_link) : '') +
    '<br><a href="' + u + 'agreement.html" style="color:#555">Member Agreement</a> · <a href="' + u + SETTINGS.termsUrl + '" style="color:#555">Terms</a> · <a href="' + u + 'code-of-conduct.html" style="color:#555">Code of Conduct</a> · <a href="' + u + 'refunds.html" style="color:#555">Refunds</a> · <a href="' + u + 'privacy.html" style="color:#555">Privacy</a>' +
    '<br><b>14 days to change your mind:</b> withdraw within 14 days of joining for a full refund of your membership: <a href="' + u + 'withdraw.html" style="color:#555">Withdraw from contract here</a>, or reply to this email.</div>' +
    '</div><p style="text-align:center;font:12px Arial,sans-serif;color:#888;margin:14px 0 0">© Retro Reverb Records · Welcome to the family</p></div>';
}

function handleBooking_(kind, p) {
  if (isReleaseBooking_(kind)) return withBookingLock_(() => requestReleaseBooking_(kind, p));
  const date = p.release_date || p.preferred_date || p.premiere_date || '';
  const member = p.email ? findRow_('Members', 'email', String(p.email).trim()) : null;
  const memberId = member ? member.member_id : '';
  if (member && !inGoodStanding_(member)) { log_('booking refused: ' + standing_(member), memberId + ' ' + kind); notify_('Booking refused (member ' + standing_(member) + '): ' + memberId, JSON.stringify(p).slice(0, 800)); return text_('refused: bookings are paused while your membership is ' + (/locked|archived/i.test(String(member.status)) ? 'unpaid' : standing_(member))); }
  // Booking is for active members only: unpaid sign-ups can't book yet
  if (member && !/^active/i.test(String(member.status))) { log_('booking refused: membership not active (' + member.status + ')', memberId + ' ' + kind); return text_('refused: booking opens once your membership payment has gone through. If you did not finish paying, reply to your welcome email and we will send you the payment link'); }
  // Social posts: members only, assets required, at least 3 days ahead (time for the content check and your yes/no)
  if (kind === 'social-post') {
    if (!member) return text_('refused: social posts are for artist members. Use the email you joined with');
    if (!/^https?:\/\//i.test(String(p.assets || ''))) return text_('refused: add a link to your image or video (Google Drive, Dropbox…), shared so anyone with the link can view');
    const min = new Date(); min.setHours(0, 0, 0, 0); min.setDate(min.getDate() + SETTINGS.socialLeadDays);
    if (!date || new Date(isoDate_(date) + 'T12:00:00') < min) return text_('refused: book social posts at least ' + SETTINGS.socialLeadDays + ' days ahead, so we can check the content in time');
    if (String(p.content_ok || '') !== 'yes') return text_('refused: please tick the content rules box');
    const chans = [].concat(p.platform || []).map(String).filter(c => SETTINGS.socialChannels[c]);
    if (!chans.length) return text_('refused: pick at least one platform and post type');
    const iso = isoDate_(date), month = iso.slice(0, 7);
    const used = rows_('Bookings').filter(r => r.kind === 'social-post' && r.member_id === memberId && holdsSlot_(r) && isoDate_(r.date).slice(0, 7) === month).length;
    if (used >= SETTINGS.freePostsPerMonth) return text_('refused: you have used your ' + SETTINGS.freePostsPerMonth + ' free social posts for ' + Utilities.formatDate(new Date(iso + 'T12:00:00'), Session.getScriptTimeZone(), 'MMMM') + '. Pick a date next month');
    const fullCh = chans.filter(c => !channelFree_(c, iso));
    if (fullCh.length) return text_('refused: full on that day: ' + fullCh.map(c => SETTINGS.socialChannels[c].label + ' (next free ' + nextFreeChannel_(c, iso) + ')').join(', ') + '. Untick it or pick another date');
  }
  const title = p.title || p.link || '';
  let eventId = '';
  const socialId = kind === 'social-post' ? 'SP-' + Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase() : '';
  if (SETTINGS.paidKinds.indexOf(kind) >= 0 && p.booking_id) {
    append_('Bookings', { created: new Date(), kind: kind, member_id: memberId, artist: p.artist, email: p.email, title: title, format: p.format || '',
      date: date, details: JSON.stringify(p).slice(0, 1500), status: 'awaiting payment', booking_id: String(p.booking_id).toUpperCase() });
    if (isDemo_(p.email)) confirmBooking_(String(p.booking_id).toUpperCase(), 'demo', 'DEMO');
    return text_('ok');
  }
  const dayFull = !!(date && SETTINGS.slotsPerDay[kind] && !slotFree_(kind, isoDate_(date)));
  if (dayFull) { append_('Bookings', { created: new Date(), kind: kind, member_id: memberId, artist: p.artist, email: p.email, title: title, date: date, details: JSON.stringify(p).slice(0, 1500), status: 'date full – suggest another date' });
    notify_('Booking date full: ' + kind + ' – ' + (p.artist || ''), date + ' was already full. Reply with the next free day: ' + nextFreeDate_(kind, isoDate_(date)) + '\n' + sheetUrl_()); return text_('ok'); }
  if (date) eventId = addToCalendar_(kind, p, date);
  const reviewToken = kind === 'social-post' ? Utilities.getUuid().replace(/-/g, '') : '';
  append_('Bookings', { created: new Date(), kind: kind, member_id: memberId, artist: p.artist, email: p.email,
    title: title, format: p.format || '', date: date, details: JSON.stringify(p).slice(0, 1500), status: kind === 'social-post' ? 'awaiting review' : 'requested', calendar_event_id: eventId,
    booking_id: kind === 'social-post' ? socialId : '', review_token: reviewToken });
  if (kind === 'social-post' && p.email) try {
    MailApp.sendEmail({ to: p.email, name: 'Retro Reverb Records', subject: 'Social post booked: we\'re checking it (' + socialId + ')',
      body: 'Thanks! Your social post for ' + isoDate_(date) + ' is booked.\n\nWhat happens next:\n1. We check your link and artwork against the RRR Code of Conduct.\n2. You get an email when it\'s approved, with the time it goes live.\n3. It posts automatically on the day.\n\nYou can follow it on your dashboard: ' + SETTINGS.siteUrl + 'member.html\n\nBooking ' + socialId + '\n\nRetro Reverb Records' });
  } catch (e) { log_('social booked email failed', String(e)); }
  if (memberId) {
    if (kind === 'youtube-upload') addPoints_(memberId, POINTS.videoBooked, 'YouTube upload booked: ' + title, 'videoBooked');
    if (kind === 'social-post') { award_(memberId, 'firstPost'); addPoints_(memberId, POINTS.postBooked, 'Social post booked', 'postBooked'); append_('Posts', { member_id: memberId, platform: [].concat(p.platform || []).join(', '), date: date, link: p.link, status: 'awaiting review', caption: String(p.caption || '').slice(0, 2000), booking_id: socialId, assets: p.assets || '' }); }
    if (kind === 'youtube-upload') award_(memberId, 'firstVideo');
  }
  const day = date ? Utilities.formatDate(new Date(isoDate_(date) + 'T12:00:00'), Session.getScriptTimeZone(), 'EEE d MMM') : '(no date)';
  if (kind === 'social-post') {
    const rv = ScriptApp.getService().getUrl() + '?review=' + socialId + '&t=' + reviewToken + '&d=';
    notify_('👉 Action: Check ' + (p.artist || 'a member') + '\'s post for ' + day,
      'WHAT TO DO: look at the picture/video and the caption, then tap Approve or Refuse.\n\nPicture/video: ' + (p.assets || '-') + '\nLink to promote: ' + (p.link || '-') +
      '\nWhere: ' + [].concat(p.platform || []).join(', ') + '\nCaption idea: ' + (p.caption || '-') +
      '\n\n✅ APPROVE: ' + rv + 'yes\n❌ REFUSE: ' + rv + 'no\n\nSheet: ' + sheetUrl_());
  } else {
    const label = { 'bandcamp-release': '💿 Bandcamp release', 'streaming-release': '🎧 streaming release', 'youtube-upload': '📺 YouTube premiere', 'merch-listing': '👕 merch listing' }[kind] || kind;
    if (SETTINGS.instantInfoEmails || !memberId) notify_('RRR ▸ ' + (p.artist || 'Someone') + ' booked a ' + label + ' – "' + title + '", ' + day,
      'Nothing to do now. If files are late, the reminders tell you.' + (memberId ? '' : '\n\n⚠️ This email address isn\'t a member – check who it is.') + '\n\nSheet: ' + sheetUrl_());
  }
  return text_('ok');
}

function weekKey_(d) {
  const x = new Date(d); if (isNaN(x)) return '';
  const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day);
  return Utilities.formatDate(x, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

// SOCIAL POSTS: owner says yes or no from the review email (links carry a one-off token per booking)
// SYNTH STARS: artist members claim their free card; RRR designs it within 4 weeks
function handleCardClaim_(p) {
  const id = String(p.member_id || '').trim().toUpperCase(), em = String(p.email || '').trim().toLowerCase();
  const m = findRow_('Members', 'member_id', id);
  if (!m || String(m.email).trim().toLowerCase() !== em) return text_('refused: that member ID and email don\'t match. Use the email you joined with');
  if (m.type !== 'artist' || !/^active/i.test(String(m.status))) return text_('refused: cards are for active artist members');
  if (rows_('CardClaims').some(r => r.member_id === id && !/rejected|cancel/i.test(String(r.status)))) return text_('refused: you\'ve already claimed your card. We\'ll be in touch');
  if (String(p.likeness_ok) !== 'yes' || String(p.stats_ok) !== 'yes') return text_('refused: please tick both boxes');
  const due = new Date(); due.setDate(due.getDate() + 28);
  append_('CardClaims', { created: new Date(), member_id: id, artist: String(p.artist || '').slice(0, 30), email: m.email, style: String(p.style || '').slice(0, 24),
    photo: String(p.photo || '').slice(0, 500), instrument: String(p.instrument || '').slice(0, 24), fun_stat: String(p.fun_stat || '').slice(0, 24),
    fact: String(p.fact || '').slice(0, 70), ideas: String(p.ideas || '').slice(0, 400), status: 'new', due: due });
  try { MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: '🃏 Your Synth Stars card is on its way',
    body: 'Thanks ' + (p.artist || '') + '! We\'ve got your photo and details.\n\nWhat happens next:\n1. We design your card (within 4 weeks, by ' + Utilities.formatDate(due, Session.getScriptTimeZone(), 'd MMM yyyy') + ').\n2. We email you a preview. You can ask for one round of changes.\n3. Your card joins Season 1 on ' + SETTINGS.siteUrl + 'cards.html\n\nRetro Reverb Records' }); } catch (e) { log_('card claim email failed', String(e)); }
  notify_('🃏 New card claim: ' + (p.artist || id), 'Member ' + id + '\nStyle: ' + (p.style || '') + '\nInstrument: ' + (p.instrument || '') + '\nFun stat: ' + (p.fun_stat || '') + '\nFact: ' + (p.fact || '') + '\nIdeas: ' + (p.ideas || '-') + '\nPhoto: ' + (p.photo || '') + '\nDue: ' + due.toDateString() + '\n\nCardClaims tab: ' + sheetUrl_());
  return text_('ok');
}

function reviewPost_(id, d, t) {
  const page = (title, msg) => HtmlService.createHtmlOutput('<div style="font:16px/1.5 Arial;max-width:520px;margin:40px auto;padding:24px;border-radius:12px;background:#110E2B;color:#F3EEFF"><h2 style="color:#FF2FA8;margin:0 0 8px">' + title + '</h2><p>' + msg + '</p></div>').setTitle('RRR post review');
  const b = findRow_('Bookings', 'booking_id', String(id || '').toUpperCase());
  if (!b || !t || String(b.review_token) !== String(t)) return page('Link not valid', 'This review link is wrong or has expired.');
  if (!/awaiting review/i.test(String(b.status))) return page('Already decided', 'This post is already <b>' + b.status + '</b>. Nothing changed.');
  const yes = /^y/i.test(String(d || '')), when = isoDate_(b.date);
  updateRow_('Bookings', 'booking_id', b.booking_id, { status: yes ? 'approved' : 'rejected' });
  updateRow_('Posts', 'booking_id', b.booking_id, { status: yes ? 'approved' : 'rejected' });
  if (!yes && b.calendar_event_id) try { const ev = getCalendar_().getEventById(b.calendar_event_id); if (ev) ev.deleteEvent(); } catch (e) {}
  if (b.email) try {
    MailApp.sendEmail({ to: b.email, name: 'Retro Reverb Records',
      subject: yes ? '✅ Your social post is approved (' + when + ')' : 'Your social post wasn\'t approved (' + b.booking_id + ')',
      body: yes ? 'Good news: your post is approved and will go live on ' + when + ' on the RRR accounts you chose. Nothing else to do.\n\nBooking ' + b.booking_id + '\nRetro Reverb Records'
               : 'Thanks for booking. This post didn\'t pass our content check (RRR Code of Conduct: ' + SETTINGS.siteUrl + 'code-of-conduct.html), so it won\'t go out and your slot is free again.\n\nYou\'re welcome to book a new post with different content. Think we got it wrong? Just reply to this email and we\'ll take another look.\n\nBooking ' + b.booking_id + '\nRetro Reverb Records' });
  } catch (e) { log_('review email failed', String(e)); }
  return page(yes ? '✅ Approved' : '❌ Rejected', (b.artist || '') + ' – ' + when + '. ' + (yes ? 'It will be scheduled automatically.' : 'The artist has been told, and the slot is free again.'));
}

function addToCalendar_(kind, p, isoDate, bookingId, eventIds) {
  const cal = getCalendar_();
  const d = new Date(isoDate + 'T12:00:00');
  const label = { 'bandcamp-release': 'Bandcamp release', 'streaming-release': 'Streaming release', 'social-post': 'Social post', 'youtube-upload': 'YouTube premiere' }[kind] || kind;
  const main = releaseCalendarEvent_(cal, bookingId, 'release', d, () => cal.createAllDayEvent('RRR ' + label + ': ' + (p.artist || '') + ' – ' + (p.title || ''), d, { description: 'Booked via website. Email: ' + (p.email || '') + releaseCalendarMarker_(bookingId, 'release') }));
  if (eventIds) eventIds.push(main.getId());
  // Asset deadlines as their own reminders
  const addDeadline = (days, what) => {
    const dd = new Date(d); dd.setDate(dd.getDate() - days);
    const event = releaseCalendarEvent_(cal, bookingId, what, dd, () => cal.createAllDayEvent('DEADLINE ' + what + ': ' + (p.artist || '') + ' – ' + (p.title || ''), dd, { description: releaseCalendarMarker_(bookingId, what) }));
    if (eventIds) eventIds.push(event.getId());
  };
  if (kind === 'bandcamp-release') addDeadline(SETTINGS.bandcampAssetsDays, 'Bandcamp assets');
  if (kind === 'streaming-release' || p.also_streaming) addDeadline(SETTINGS.streamingAssetsDays, 'Streaming assets');
  // YOUR upload jobs, at 9:00 with phone reminders (the day before and at the time)
  const job = (daysBefore, what) => {
    const st = new Date(d); st.setDate(st.getDate() - daysBefore); st.setHours(9, 0, 0, 0);
    const en = new Date(st); en.setMinutes(30);
    try { const ev = releaseCalendarEvent_(cal, bookingId, what, st, () => cal.createEvent('⬆ UPLOAD ' + what + ': ' + (p.artist || '') + ' – ' + (p.title || ''), st, en, { description: 'Mark "uploaded" = yes in the Bookings tab when done.\n' + sheetUrl_() + releaseCalendarMarker_(bookingId, what) })); if (bookingId) ev.removeAllReminders(); ev.addPopupReminder(0); ev.addPopupReminder(24 * 60); if (eventIds) eventIds.push(ev.getId()); } catch (e) { if (bookingId) throw e; log_('job event failed', String(e)); }
  };
  if (kind === 'streaming-release' || p.also_streaming) job(SETTINGS.streamingUploadDays, 'to RouteNote');
  if (kind === 'bandcamp-release' && p.upload_by === 'rrr') job(0, 'to Bandcamp');
  return main.getId();
}

// ============================================================
// PAYPAL (Instant Payment Notification)
// The website sends people to PayPal with notify_url = this script's URL.
// PayPal then tells us about every payment and subscription change.
// ============================================================
function handlePayPal_(e) {
  const raw = e.postData ? e.postData.contents : '';
  // 1. Ask PayPal to confirm this message is genuine
  const check = UrlFetchApp.fetch('https://ipnpb.paypal.com/cgi-bin/webscr', {
    method: 'post', payload: 'cmd=_notify-validate&' + raw,
    contentType: 'application/x-www-form-urlencoded', muteHttpExceptions: true
  }).getContentText();
  const p = e.parameter;
  if (check !== 'VERIFIED') { log_('PayPal not verified', raw.slice(0, 500)); return text_('ok'); }
  if (String(p.receiver_email || p.business || '').toLowerCase() !== SETTINGS.paypalEmail.toLowerCase()) {
    log_('PayPal wrong receiver', p.receiver_email); return text_('ok');
  }
  const bookingId = String(p.custom || '').trim().toUpperCase();
  if (/^BK-/.test(bookingId) && /^(Completed|Pending)$/.test(p.payment_status)) {
    const handled = withBookingLock_(() => {
      const booking = findRow_('Bookings', 'booking_id', bookingId);
      if (booking && isReleaseBooking_(booking.kind)) {
        recordReleasePayment_(booking, p, raw);
      } else if (p.payment_status !== 'Completed') {
        return false;
      } else if (!p.txn_id || !findRow_('Payments', 'txn_id', p.txn_id)) {
        append_('Payments', { received: new Date(), txn_type: p.txn_type, payment_status: p.payment_status,
          amount: p.mc_gross || '', currency: p.mc_currency, item_name: p.item_name, payer_email: p.payer_email,
          txn_id: p.txn_id || '', booking_id: bookingId, raw: raw.slice(0, 2000) });
        confirmBooking_(bookingId, p.mc_gross, p.txn_id);
      }
      return true;
    });
    if (handled) return text_('ok');
  }
  // 2. Ignore repeats. PayPal resends the same message (same ipn_track_id) if it isn't sure we got it,
  // and sign-up messages have no txn_id, so also skip a second sign-up for the same subscription.
  const cache = CacheService.getScriptCache(), trackKey = p.ipn_track_id ? 'ipn_' + p.ipn_track_id : '';
  if (trackKey && cache.get(trackKey)) return text_('ok');
  if (trackKey) cache.put(trackKey, '1', 21600);
  if (p.txn_id && findRow_('Payments', 'txn_id', p.txn_id)) return text_('ok');
  if (p.txn_type === 'subscr_signup' && p.subscr_id && rows_('Payments').some(r => r.txn_type === 'subscr_signup' && String(r.subscr_id) === String(p.subscr_id))) return text_('ok');
  // RRR Submit payment (Submit.gs): custom = submission ID (SUB-XXXXXX)
  if (/^SUB-/i.test(String(p.custom || '')) && /completed/i.test(String(p.payment_status || '')) && typeof confirmSubmissionPayment_ === 'function') {
    append_('Payments', { received: new Date(), txn_type: p.txn_type, payment_status: p.payment_status, amount: p.mc_gross || '', currency: p.mc_currency,
      item_name: p.item_name, payer_email: p.payer_email, member_id: '', txn_id: p.txn_id || '', subscr_id: '', raw: raw.slice(0, 2000) });
    confirmSubmissionPayment_(String(p.custom).toUpperCase(), p.mc_gross, p.txn_id);
    return text_('ok');
  }
  // custom = member ID (subscriptions) or the member's email (one-off fees)
  let memberId = String(p.custom || '').trim();
  if (memberId.indexOf('@') > 0) { const m = findRow_('Members', 'email', memberId); memberId = m ? m.member_id : ''; }
  memberId = memberId.toUpperCase();
  append_('Payments', { received: new Date(), txn_type: p.txn_type, payment_status: p.payment_status, amount: p.mc_gross || p.mc_amount3 || '',
    currency: p.mc_currency, item_name: p.item_name, payer_email: p.payer_email, member_id: memberId, txn_id: p.txn_id || '', subscr_id: p.subscr_id || '', raw: raw.slice(0, 2000) });

  // 3a. Stats Pro add-on bought separately (its own small subscription): only switches stats on or off
  if (memberId && /stats pro add-on/i.test(String(p.item_name || ''))) {
    const tt = p.txn_type;
    if (tt === 'subscr_signup' || tt === 'subscr_payment') { updateRow_('Members', 'member_id', memberId, { stats_pro: 'yes' }); }
    if (tt === 'subscr_cancel' || tt === 'subscr_eot') updateRow_('Members', 'member_id', memberId, { stats_pro: 'cancelled' });
    paymentAlert_(p, memberId);
    return text_('ok');
  }
  // 3. Update the member
  const t = p.txn_type;
  const setStatus = (status) => { if (memberId) updateRow_('Members', 'member_id', memberId, { status: status, paypal_subscr_id: p.subscr_id || '' }); };
  const mem = memberId ? findRow_('Members', 'member_id', memberId) : null;
  if (t === 'subscr_signup' || t === 'subscr_payment') {
    const wasLocked = mem && /locked|archived|payment failed|lapsed/i.test(String(mem.status));
    setStatus('active');
    if (memberId) updateRow_('Members', 'member_id', memberId, { payment_issue_since: ' ', payment_chase: ' ' });
    if (mem) award_(memberId, 'joined'); // once only: award_ skips it if already given
    if (mem && !/^active/i.test(String(mem.status)) && !wasLocked) { referralPoints_(memberId); notice_('joined', memberId, (mem.artist || mem.name) + ' joined the family 🎉', mem.type === 'artist' ? 'Check out their music' : '', mem.type === 'artist' && /^https:/.test(String(mem.bandcamp)) ? mem.bandcamp : ''); }
    if (wasLocked && mem.email) try { MailApp.sendEmail({ to: mem.email, name: 'Retro Reverb Records', subject: 'Welcome back to the family', body: 'Your payment came through and everything is unlocked again: bookings, points and Series. Thanks!\n\n' + SETTINGS.siteUrl + 'member.html?id=' + memberId + '\n\nRetro Reverb Records' }); } catch (e) {}
  }
  if (t === 'subscr_cancel') setStatus('cancelled (active until period ends)');
  if (t === 'subscr_eot' && mem && /^cancelled/i.test(String(mem.status))) setStatus('ended');
  else if (t === 'subscr_failed' || t === 'subscr_eot') startPaymentChase_(mem);

  // 4. Tell the owner straight away: one clear alert for every payment
  paymentAlert_(p, memberId);
  return text_('ok');
}

// ============================================================
// ACHIEVEMENTS, POINTS, RANKS
// ============================================================
function award_(memberId, key, note) {
  const a = AUTO_ACHIEVEMENTS[key]; if (!a) return;
  const existing = rows_('Achievements').some(r => r.member_id === memberId && r.achievement === a.title);
  if (existing) return;
  append_('Achievements', { member_id: memberId, achievement: a.title, earned_on: new Date(), points: a.points, note: note || '' });
  recalcPoints_(memberId);
}
// Adds points, respecting the weekly caps (see POINTS RULES below). Returns how many points were really given.
function addPoints_(memberId, pts, note, key) {
  if (!memberId || !pts) return 0;
  const give = capPoints_(memberId, Number(pts) || 0, key || '');
  if (give <= 0) return 0;
  append_('Achievements', { member_id: memberId, achievement: 'Points', earned_on: new Date(), points: give, note: note || '', key: key || '' });
  recalcPoints_(memberId);
  return give;
}
function recalcPoints_(memberId) {
  const pts = rows_('Achievements').filter(r => r.member_id === memberId).reduce((s, r) => s + (Number(r.points) || 0), 0);
  updateRow_('Members', 'member_id', memberId, { points: pts });
  promote_(memberId, pts);
}
function rankFor_(pts) { let r = RANKS[0]; RANKS.forEach(x => { if (pts >= x.min) r = x; }); return r; }

// Stats only while the membership is active, paid, not paused and not suspended (Songstats bills per artist per month)
function statsAllowed_(m) { return /active/i.test(String(m.status)) && !/pause|supporter|locked|archived|lapsed|cancel/i.test(String(m.status) + ' ' + String(m.plan)) && standing_(m) !== 'suspended' && statsPro_(m); }
function statsPro_(m) { return /^y/i.test(String(m.stats_pro || '')) || /honorary|owner/i.test(String(m.plan) + ' ' + String(m.status)); }
function publicProfile_(m) {
  const id = m.member_id;
  const pts = Number(m.points) || 0;
  const rank = RANKS[rankIndex_(m.rank)] || rankFor_(pts), next = RANKS[RANKS.indexOf(rank) + 1] || null, waiting = beltWaiting_(m);
  const stats = rows_('Stats').filter(r => r.member_id === id).pop() || null;
  return {
    id: id, name: m.artist || m.name, type: m.type, since: m.created, status: m.status,
    points: pts, rank: rank.name, nextRank: next ? next.name : null, nextAt: next ? next.min : null, rankFrom: rank.min,
    belt: rank.name, waiting: waiting, stars: pts > RANKS[RANKS.length - 1].min && /10th/.test(rank.name) ? Math.floor((pts - RANKS[RANKS.length - 1].min) / POINT_RULES.starEvery) : 0,
    youtubeName: m.youtube_name || '',
    statsPro: m.type === 'artist' && statsPro_(m), statsConnected: !!m.songstats_artist_id, statsLocked: m.type === 'artist' && statsPro_(m) && !statsAllowed_(m),
    bandcampSales: m.type === 'artist' ? salesFor_(id) : null,
    founder: m.founder === 'yes',
    payoutPaypal: m.type === 'artist' && m.paypal_payout ? String(m.paypal_payout).replace(/^(.).*(@.*)$/, '$1•••$2') : '',
    membershipActive: /active/i.test(String(m.status)) && standing_(m) !== 'suspended',
    standing: standing_(m),
    artistType: m.type === 'artist' ? (m.artist_type || 'Member') : '',
    bandcampLinked: /^y/i.test(String(m.bandcamp_linked)),
    linkStatus: linkStatus_(m.member_id),
    eligible: isEligible_(m),
    programme: rows_('Releases').filter(r => r.member_id === id).map(r => ({ title: r.title, affiliation: r.affiliation || 'Unspecified', aiCase: r.ai_case || '', aiResult: r.ai_result || '',
      series: r.series, catalogue: r.catalogue_no, date: r.release_date, url: r.bandcamp_url, artwork: r.artwork_url })),
    achievements: rows_('Achievements').filter(r => r.member_id === id && r.achievement !== 'Points').map(r => ({ title: r.achievement, on: r.earned_on, points: r.points })),
    recentPoints: rows_('Achievements').filter(r => r.member_id === id && r.achievement === 'Points').slice(-10).reverse().map(r => ({ note: r.note, on: r.earned_on, points: r.points })),
    releases: rows_('Bookings').filter(r => r.member_id === id && isReleaseBooking_(r.kind)).map(r => ({ title: r.title, kind: r.kind, format: r.format,
      date: /^confirmed/i.test(String(r.status)) || (!r.release_entitlement && !/^awaiting payment/i.test(String(r.status))) ? r.date : '',
      preferredDate: r.preferred_date || (!r.release_entitlement && r.status === 'awaiting payment' ? r.date : ''), status: r.status })),
    posts: rows_('Posts').filter(r => r.member_id === id).map(r => ({ platform: r.platform, date: r.date, link: r.link, status: r.status })),
    links: { bandcamp: /^https:\/\//.test(String(m.bandcamp)) ? m.bandcamp : '', spotify: /^https:\/\/open\.spotify\.com\//.test(String(m.spotify)) ? m.spotify : '' },
    notifications: notifications_(m),
    stats: stats && statsAllowed_(m) ? { updated: stats.updated, spotifyListeners: stats.spotify_monthly_listeners, spotifyStreams: stats.spotify_streams, playlists: stats.playlists, youtubeViews: stats.youtube_views, tiktokViews: stats.tiktok_views, source: stats.source } : null
    // Note: email, address and payment details are never included.
  };
}

// ============================================================
// PERSONAL NOTIFICATIONS (dashboard). How-to guides first, then personal news.
// Each one shows once per thing; "Got it" hides it for good (NotifSeen tab).
// ============================================================
function notifications_(m) {
  const id = m.member_id, u = SETTINGS.siteUrl, artist = m.type === 'artist', out = [];
  const seen = new Set(rows_('NotifSeen').filter(r => r.member_id === id).map(r => String(r.key)));
  const add = (key, kind, text, action, url, at) => { if (!seen.has(key)) out.push({ key: key, kind: kind, text: text, action: action || '', url: url || '', at: at || '' }); };
  const bookings = rows_('Bookings').filter(r => r.member_id === id);
  // How-to guides (shown until they're done or dismissed)
  add('guide:welcome', 'guide', 'Welcome to the family! Here is how RRR works, step by step.', 'How it works', u + 'how-it-works.html');
  add('guide:app', 'guide', 'Put RRR on your phone like an app: open your dashboard on your phone, then on iPhone tap Share → Add to Home Screen, on Android tap ⋮ → Install app (or Add to Home screen). It opens straight to your dashboard.', 'Open my dashboard', u + 'member.html?id=' + id + '#install');
  if (artist) {
    if (!bookings.some(r => /release/.test(r.kind))) add('guide:release', 'guide', 'Want to release with RRR? Pick a date for Bandcamp, streaming or both.', 'Book a release', u + 'book.html');
    if (!bookings.some(r => r.kind === 'social-post')) add('guide:social', 'guide', 'Want a post on the RRR socials? You get ' + SETTINGS.freePostsPerMonth + ' free posts a month. Book at least ' + SETTINGS.socialLeadDays + ' days ahead.', 'Book a post', u + 'book.html#social');
    if (!rows_('CardClaims').some(r => r.member_id === id)) add('guide:card', 'guide', 'Want your own Synth Stars card? Send a photo and a few details and we design it for you.', 'Claim my card', u + 'cards.html#claim');
    add('guide:radio', 'guide', 'Want your track on radio, playlists and blogs? Send it to curators with RRR Submit.', 'Submit a track', u + 'submit.html');
    if (!/^y/i.test(String(m.bandcamp_linked))) add('guide:link', 'guide', 'Link your Bandcamp to RRR: it unlocks Bandcamp releases and free Bandcamp VIP.', 'How linking works', u + 'series.html#linking');
  } else {
    add('guide:cards', 'guide', 'Collect Synth Stars cards of your favourite RRR artists.', 'See the cards', u + 'cards.html');
  }
  add('guide:points', 'guide', 'Earn points and belts by backing artists: buying, sharing, listening live. Here is the full menu.', 'Points and belts', u + 'levels.html');
  add('guide:live', 'guide', 'Listen to The Bandcamp Hour live on Sundays 3–5pm UK and catch the code word for points.', 'Listen live', u + 'live.html');
  // Personal news (last 45 days)
  const since = Date.now() - 45 * 864e5, t = d => { const x = new Date(d).getTime(); return isNaN(x) ? 0 : x; };
  rows_('Achievements').filter(r => r.member_id === id && t(r.earned_on) >= since).forEach(r => {
    const at = t(r.earned_on), key = 'a:' + at + ':' + String(r.achievement).slice(0, 30);
    if (r.achievement === 'Points') add(key, 'points', '+' + r.points + ' points: ' + (r.note || 'well done'), 'My points', '', r.earned_on);
    else add(key, 'achievement', '🏅 Achievement unlocked: ' + r.achievement + (Number(r.points) ? ' (+' + r.points + ' points)' : ''), '', '', r.earned_on);
  });
  if (m.rank && !/^white/i.test(String(m.rank))) add('belt:' + m.rank, 'belt', '🥋 You earned your ' + m.rank + '!', 'See the belts', u + 'levels.html', m.rank_since);
  const postText = { approved: 'Your social post was approved ✓', scheduled: 'Your social post is scheduled', posted: 'Your social post is live 🎉', rejected: "Your social post wasn't approved. Check your email for why." };
  bookings.filter(r => r.kind === 'social-post' && postText[String(r.status).toLowerCase()] && t(r.created) >= since).forEach(r => {
    const st = String(r.status).toLowerCase(); add('p:' + r.booking_id + ':' + st, 'post', postText[st] + ' (' + Utilities.formatDate(new Date(r.date), Session.getScriptTimeZone(), 'd MMM') + ')', '', '', r.date);
  });
  bookings.filter(r => /release/.test(r.kind) && /^confirmed/i.test(String(r.status)) && t(r.created) >= since).forEach(r => add('r:' + r.booking_id, 'release', 'Your release "' + r.title + '" is booked ✓ Check your email for the deadlines.', '', '', r.date));
  rows_('Releases').filter(r => r.member_id === id && /approved/i.test(String(r.status))).forEach(r => add('s:' + r.release_id, 'series', '"' + r.title + '" was picked for the RRR Series' + (r.catalogue_no ? ' (' + r.catalogue_no + ')' : '') + ' 🎉', '', '', r.approved_on));
  rows_('CardClaims').filter(r => r.member_id === id).forEach(r => add('c:' + String(r.status).toLowerCase(), 'card', ({ new: "We've got your card claim. We'll show you the design within 4 weeks.", ready: 'Your Synth Stars card is ready to check! Look in your email.', live: 'Your Synth Stars card is live 🎉' })[String(r.status).toLowerCase()] || 'Card update: ' + r.status, String(r.status).toLowerCase() === 'live' ? 'See it' : '', String(r.status).toLowerCase() === 'live' ? u + 'cards.html' : '', r.created));
  // newest personal news first, guides after
  const news = out.filter(n => n.kind !== 'guide').sort((a, b) => t(b.at) - t(a.at));
  return news.slice(0, 15).concat(out.filter(n => n.kind === 'guide'));
}
function markSeen_(p) {
  const id = String(p.member_id || '').toUpperCase(); if (!findRow_('Members', 'member_id', id)) return text_('refused: unknown member');
  const have = new Set(rows_('NotifSeen').filter(r => r.member_id === id).map(r => String(r.key)));
  String(p.keys || '').split('|').map(k => k.trim()).filter(k => k && k.length < 120 && !have.has(k)).slice(0, 40).forEach(k => append_('NotifSeen', { member_id: id, key: k, seen_at: new Date() }));
  return text_('ok');
}

// ============================================================
// SONGSTATS (optional — needs an Enterprise API key)
// Put the key in Project Settings → Script properties as SONGSTATS_API_KEY
// ============================================================
function updateSongstats() {
  const key = PropertiesService.getScriptProperties().getProperty('SONGSTATS_API_KEY');
  if (!key) { log_('songstats', 'no API key set – skipped'); return; }
  // Only Stats Pro members (and honorary/owner accounts) are requested: Songstats bills per artist per month
  rows_('Members').filter(m => m.songstats_artist_id && statsAllowed_(m)).forEach(m => {
    const get = (source) => {
      const res = UrlFetchApp.fetch(SETTINGS.songstatsBase + '/artists/stats?songstats_artist_id=' + encodeURIComponent(m.songstats_artist_id) + '&source=' + source,
        { headers: { apikey: key, Accept: 'application/json' }, muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) { log_('songstats ' + source, m.member_id + ' ' + res.getResponseCode()); return {}; }
      const body = JSON.parse(res.getContentText());
      const s = (body.stats && body.stats[0] && body.stats[0].data) || {};
      return s;
    };
    const sp = get('spotify'), yt = get('youtube'), tt = get('tiktok');
    append_('Stats', { member_id: m.member_id, updated: new Date(),
      spotify_monthly_listeners: sp.monthly_listeners_current || '', spotify_streams: sp.streams_total || '',
      playlists: sp.playlists_current || '', youtube_views: yt.video_views_total || '', tiktok_views: tt.views_total || '', source: 'Songstats' });
    Utilities.sleep(500);
  });
}

// ============================================================
// DAILY JOBS
// ============================================================
function daily() {
  try { checkMemberReleases_(); } catch (e) { log_('member release check failed', String(e)); }
  // Loyalty achievements
  const now = new Date();
  rows_('Members').filter(m => /active/.test(m.status) && m.created).forEach(m => {
    const months = (now - new Date(m.created)) / (1000 * 60 * 60 * 24 * 30.4);
    if (months >= 3) award_(m.member_id, 'loyal3');
    if (months >= 12) award_(m.member_id, 'loyal12');
    // 10 points for every month as an active member (once per month)
    const tag = 'Active month ' + Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM');
    if (!rows_('Achievements').some(r => r.member_id === m.member_id && r.note === tag)) addPoints_(m.member_id, POINTS.activeMonth, tag, 'activeMonth');
  });
  // Press links you approved (type yes in "approved") earn the artist points once
  const sh = sheet_('Press'), pv = sh.getDataRange().getValues(), ph = pv[0];
  const ai = ph.indexOf('approved'), ei = ph.indexOf('email'), ti = ph.indexOf('title'), oi = ph.indexOf('outlet');
  for (let i = 1; i < pv.length; i++) {
    if (String(pv[i][ai]).toLowerCase() !== 'yes') continue;
    const m = findRow_('Members', 'email', pv[i][ei]);
    if (m) { addPoints_(m.member_id, POINTS.pressApproved, 'Press: ' + (pv[i][ti] || pv[i][oi]), 'press'); if (!rows_('Achievements').some(r => r.member_id === m.member_id && r.achievement === 'In the press')) append_('Achievements', { member_id: m.member_id, achievement: 'In the press', earned_on: new Date(), points: 0, note: 'badge' }); }
    sh.getRange(i + 1, ai + 1).setValue('yes – points given');
  }
  // Belts waiting for time in grade
  rows_('Members').filter(m => /active/.test(m.status)).forEach(m => { try { promote_(m.member_id, Number(m.points) || 0); } catch (e) {} });
  approveClaims();
  processReleaseDecisions();
  processStanding_();
  processDisputes_();
  processLinks_();
  if (typeof submitDaily_ === 'function') submitDaily_(); // RRR Submit (Submit.gs)
  try { announceListings_(); } catch (e) { log_('listing announcements failed', String(e)); }
  try { onboardingEmails_(); } catch (e) { log_('onboarding emails failed', String(e)); }
  try { trialEndingEmails_(); } catch (e) { log_('trial ending emails failed', String(e)); }
  morningJobs_();
  withBookingLock_(expireUnpaidBookings_);
  paymentChase_();
  try { cleanDisputeFiles_(); } catch (e) { log_('dispute cleanup failed', String(e)); }
  try { importBandcampSales_(); } catch (e) { log_('bandcamp sales import failed', String(e)); }
  try { payoutTick_(); } catch (e) { log_('payout run failed', String(e)); }
  try { weeklyBulletin_(); } catch (e) { log_('bulletin failed', String(e)); }
  updateSongstats();
  newsletterTick_();
  digest_();
}

// BANDCAMP SALES: read the "Cha-ching!" sale emails Bandcamp sends the label and store one row per item.
// Matched to members by their Bandcamp page (or artist name). Buyer emails are never stored.
function importBandcampSales_() {
  const have = new Set(rows_('Sales').map(r => String(r.sale_id)));
  const members = rows_('Members').filter(m => m.type === 'artist');
  const host = u => { const m = String(u || '').match(/https?:\/\/([^\/\s]+)/i); return m ? m[1].toLowerCase().replace(/^www\./, '') : ''; };
  const norm = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
  GmailApp.search('from:noreply@bandcamp.com subject:"Cha-ching" newer_than:4d', 0, 100).forEach(th => th.getMessages().forEach(msg => {
    const b = msg.getPlainBody(), pid = (b.match(/Payment id:\s*(\d+)/) || [])[1]; if (!pid) return;
    const fan = ((b.match(/\n([^\n(]+?) \([^)]*@[^)]*\) just paid/) || [])[1] || '').trim().slice(0, 40);
    const shipped = /This shipped item|These shipped items/i.test(b) && !/digital or unshipped/i.test(b);
    for (let i = 1; i <= 20; i++) {
      const art = (b.match(new RegExp('Item' + i + 'Artist:\\s*(.*)')) || [])[1]; if (art === undefined) break;
      const id = pid + '-' + i; if (have.has(id)) continue;
      const url = ((b.match(new RegExp('Item' + i + 'Store URL:\\s*(\\S*)')) || [])[1] || '').trim();
      const qty = Number((b.match(new RegExp('Item' + i + 'Quantity:\\s*(\\d+)')) || [])[1] || 1);
      const pr = ((b.match(new RegExp('Item' + i + 'Price:\\s*(.*)')) || [])[1] || '').trim();
      const cur = /€/.test(pr) ? 'EUR' : /£/.test(pr) ? 'GBP' : /\$/.test(pr) ? 'USD' : (pr.match(/[A-Z]{3}/) || [''])[0];
      const price = Number((pr.match(/[\d.,]+/) || ['0'])[0].replace(',', '.'));
      const title = decodeURIComponent((url.match(/\/(?:album|track|merch)\/([^/?#]+)/) || [, ''])[1]).replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      const m = members.find(x => x.bandcamp && host(x.bandcamp) === host(url)) || members.find(x => norm(x.artist) && norm(x.artist) === norm(art));
      append_('Sales', { sale_id: id, date: msg.getDate(), member_id: m ? m.member_id : '', artist: String(art).normalize('NFKC').trim(), item: title || '(item)', url: url,
        qty: qty, price: price, currency: cur, type: /\/merch\//.test(url) || shipped ? 'physical' : 'digital', fan: fan });
      have.add(id);
    }
  }));
}
function salesFor_(memberId) {
  const all = rows_('Sales').filter(r => r.member_id === memberId);
  const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
  const month = all.filter(r => new Date(r.date) >= start), sum = arr => { const t = {}; arr.forEach(r => { t[r.currency || 'EUR'] = (t[r.currency || 'EUR'] || 0) + (Number(r.price) || 0) * (Number(r.qty) || 1); }); return t; };
  return { total: all.reduce((n, r) => n + (Number(r.qty) || 1), 0), month: month.reduce((n, r) => n + (Number(r.qty) || 1), 0), monthValue: sum(month),
    recent: all.slice(-6).reverse().map(r => ({ on: r.date, item: r.item, type: r.type, fan: r.fan, price: r.price, currency: r.currency })) };
}

// WEEKLY BULLETIN: every Thursday the owner gets a ready-to-paste message for Bandcamp ("Message fans") and socials:
// releases in the next 7 days, listening parties and new physical merch (from the RRR Releases calendar and Bookings).
function weeklyBulletin_() {
  const now = new Date(); if (now.getDay() !== SETTINGS.bulletinDay) return;
  const end = new Date(now.getTime() + 7 * 86400000), fmt = d => Utilities.formatDate(new Date(d), Session.getScriptTimeZone(), 'EEE d MMM');
  const rel = rows_('Bookings').filter(r => /release/.test(r.kind) && /^confirmed/i.test(String(r.status)) && r.date && new Date(r.date) >= now && new Date(r.date) < end);
  const merch = rows_('Bookings').filter(r => r.kind === 'merch-listing' && /^confirmed/i.test(String(r.status)) && new Date(r.created) >= new Date(now.getTime() - 7 * 86400000));
  let parties = [];
  try { parties = getCalendar_().getEvents(now, end).filter(e => /listening party/i.test(e.getTitle())).map(e => ({ t: e.getTitle().replace(/^.*listening party:?\s*/i, ''), d: e.getStartTime() })); } catch (e) {}
  if (!rel.length && !merch.length && !parties.length) return;
  const lines = ['🔊 THIS WEEK ON RETRO REVERB RECORDS', ''];
  if (rel.length) { lines.push('NEW RELEASES'); rel.forEach(r => lines.push('• ' + fmt(r.date) + ' – ' + r.artist + ' – ' + r.title)); lines.push(''); }
  if (parties.length) { lines.push('LISTENING PARTIES (join us on Bandcamp and chat with the artist)'); parties.forEach(p => lines.push('• ' + fmt(p.d) + ' ' + Utilities.formatDate(p.d, 'Europe/London', 'HH:mm') + ' UK – ' + p.t)); lines.push(''); }
  if (merch.length) { lines.push('NEW PHYSICAL MERCH'); merch.forEach(r => lines.push('• ' + r.artist + ' – ' + r.title)); lines.push(''); }
  lines.push('📻 The Bandcamp Hour: Sundays 3–5pm UK on Spectrum On Air', 'Follow the label so you never miss one: https://retroreverbrecords.bandcamp.com', '', 'Welcome to the family 💜');
  notify_('📣 Bandcamp bulletin ready to post (' + fmt(now) + ')', 'Paste this into Bandcamp → Tools → Message fans (and your socials if you like):\n\n' + lines.join('\n'));
}

function digest_() {
  // Turned off 31 Oct 2026 (Cole: one daily email only). The 8am Claude "RRR label brief" now covers members, money, bookings, to-dos and deadlines.
  if (!SETTINGS.sendDailyDigest) return;
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const newM = rows_('Members').filter(r => new Date(r.created) >= since);
  const allPays = rows_('Payments').filter(r => new Date(r.received) >= since);
  // Only real money in counts as a payment; sign-ups/cancellations are listed once each as events.
  const pays = allPays.filter(r => !/^subscr_(signup|cancel|eot|modify|failed)$/.test(r.txn_type));
  const seenEv = {};
  const events = allPays.filter(r => /^subscr_(signup|cancel|eot|modify|failed)$/.test(r.txn_type)).filter(r => {
    const k = r.txn_type + '|' + (r.subscr_id || r.member_id || r.payer_email);
    return seenEv[k] ? false : (seenEv[k] = true);
  });
  const total = pays.reduce((t, r) => t + (Number(r.amount) || 0), 0);
  const evName = { subscr_signup: 'New subscription', subscr_cancel: 'Subscription cancelled', subscr_eot: 'Subscription ended', subscr_modify: 'Subscription changed', subscr_failed: 'Payment failed' };
  const books = rows_('Bookings').filter(r => new Date(r.created) >= since);
  const soon = new Date(Date.now() + 7 * 24 * 3600 * 1000);
  const deadlines = getCalendar_().getEvents(new Date(), soon).filter(ev => /^DEADLINE/.test(ev.getTitle())).map(ev => '• ' + ev.getAllDayStartDate().toDateString() + ' – ' + ev.getTitle());
  const active = rows_('Members').filter(r => /active/.test(r.status) && !/demo/.test(r.status)).length;
  if (!newM.length && !pays.length && !books.length && !deadlines.length) return;
  const todo = rows_('Bookings').filter(r => /awaiting review/i.test(String(r.status))).map(r => '• Check ' + r.artist + '\'s social post (' + isoDate_(r.date) + ')');
  try { if (typeof rows_ === 'function') rows_('Reviews').filter(r => r.status === 'open' && r.curator_id === 'CUR-001').forEach(r => todo.push('• Listen & answer: ' + r.artist + ' – ' + r.title + ' (by ' + isoDate_(r.due) + ')')); } catch (e) {}
  notify_('RRR daily digest – ' + newM.length + ' new members, ' + pays.length + ' payments, ' + books.length + ' bookings',
    '👉 TO DO TODAY:\n' + (todo.join('\n') || 'Nothing waiting for you 🎉') + '\n\n' +
    'Active members: ' + active +
    '\n\nNew members:\n' + (newM.map(r => '• ' + (r.artist || r.name) + ' (' + r.type + ', ' + r.status + ')').join('\n') || '–') +
    '\n\nMoney in: €' + total.toFixed(2) + '\n' + (pays.map(r => '• €' + Number(r.amount).toFixed(2) + ' – ' + (r.item_name || r.txn_type) + ' – ' + (r.member_id || r.payer_email)).join('\n') || '–') +
    (events.length ? '\n\nSubscription updates:\n' + events.map(r => '• ' + (evName[r.txn_type] || r.txn_type) + ' – ' + (r.member_id || r.payer_email)).join('\n') : '') +
    '\n\nBookings:\n' + (books.map(r => '• ' + r.kind + ' – ' + r.artist + ' – ' + r.title + ' – ' + r.date).join('\n') || '–') +
    '\n\nDeadlines in the next 7 days:\n' + (deadlines.join('\n') || '–') +
    '\n\nSheet: ' + sheetUrl_());
}

// Beta testing: run from the editor to email yourself this month's newsletter right now.
function testNewsletter() {
  const n = buildNewsletter_(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1));
  MailApp.sendEmail({ to: SETTINGS.ownerEmail, subject: 'TEST – ' + n.subject, htmlBody: n.html.replace('{{UNSUB}}', '(unsubscribe link goes here)') });
}
// Beta testing: run from the editor to email yourself the daily digest right now.
function testDigest() { digest_(); }

// Run once from the editor: creates tabs, calendar and the daily trigger.
function setup() {
  Object.keys(TABS).forEach(sheet_);
  applyValidations_();
  getCalendar_();
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'daily') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('daily').timeBased().everyDays(1).atHour(8).create();
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'onEditRRR') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onEditRRR').forSpreadsheet(ss_()).onEdit().create();
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'checkLive') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('checkLive').timeBased().everyMinutes(5).create();
  log_('setup', 'done');
}

// Instant actions: when you change a decision cell in the sheet, the follow-up happens straight away
// (emails, points, dashboard updates). No menu clicks needed. Installed by setup().
function onEditRRR(e) {
  try {
    if (!e || !e.range) return;
    const sh = e.range.getSheet(), name = sh.getName(), col = e.range.getColumn(), row = e.range.getRow();
    if (row < 2) return;
    const head = String(sh.getRange(1, col).getValue());
    const jobs = {
      Links: { status: processLinks_ },
      Releases: { affiliation: processReleaseDecisions, series: processReleaseDecisions },
      Claims: { approved: approveClaims },
      Disputes: { status: processDisputes_ },
      Members: { standing: processStanding_ },
      Curators: { status: typeof processCurators_ === 'function' ? processCurators_ : null }
    };
    const job = (jobs[name] || {})[head];
    if (!job) return;
    const lock = LockService.getScriptLock(); if (!lock.tryLock(20000)) return;
    try { job(); } finally { lock.releaseLock(); }
  } catch (err) { log_('onEditRRR error', String(err && err.stack || err)); }
}

// ============================================================
// HELPERS
// ============================================================
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheetUrl_() { return ss_().getUrl(); }
const HEADERS_OK_ = {};
function sheet_(name) {
  let sh = ss_().getSheetByName(name);
  if (!sh) { sh = ss_().insertSheet(name); sh.appendRow(TABS[name]); sh.setFrozenRows(1); sh.getRange(1, 1, 1, TABS[name].length).setFontWeight('bold'); }
  else if (!HEADERS_OK_[name] && TABS[name]) {
    // New columns added to TABS in a code update are added to the end of the existing sheet
    const have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
    const missing = TABS[name].filter(k => have.indexOf(k) < 0);
    if (missing.length) { const c = have.filter(String).length + 1; sh.getRange(1, c, 1, missing.length).setValues([missing]).setFontWeight('bold'); }
  }
  HEADERS_OK_[name] = true;
  return sh;
}
function rows_(name) {
  const v = sheet_(name).getDataRange().getValues(); const h = v.shift() || [];
  return v.map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
function findRow_(name, col, val) {
  const want = String(val).toLowerCase();
  return rows_(name).find(r => String(r[col]).toLowerCase() === want) || null;
}
function append_(name, obj) {
  const sh = sheet_(name), h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(h.map(k => obj[k] !== undefined ? obj[k] : ''));
}
function updateRow_(name, keyCol, keyVal, patch) {
  const sh = sheet_(name), v = sh.getDataRange().getValues(), h = v[0];
  const ki = h.indexOf(keyCol);
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][ki]).toLowerCase() === String(keyVal).toLowerCase()) {
      Object.keys(patch).forEach(k => { const ci = h.indexOf(k); if (ci >= 0 && patch[k] !== '') sh.getRange(i + 1, ci + 1).setValue(patch[k]); });
      return true;
    }
  }
  return false;
}
function newMemberId_() {
  const alph = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let id;
  do { id = 'RRR-' + Array.from({ length: 5 }, () => alph[Math.floor(Math.random() * alph.length)]).join(''); } while (findRow_('Members', 'member_id', id));
  return id;
}
function getCalendar_() { const c = CalendarApp.getCalendarsByName(SETTINGS.calendarName); return c.length ? c[0] : CalendarApp.createCalendar(SETTINGS.calendarName); }
// Payment alert email: what it was, how much, from whom
function paymentAlert_(p, memberId) {
  const t = p.txn_type || '', amt = p.mc_gross || p.mc_amount3 || '', cur = p.mc_currency || '';
  const money = (cur === 'EUR' ? '€' : cur === 'GBP' ? '£' : cur === 'USD' ? '$' : cur + ' ') + amt;
  const who = p.payer_business_name || ((p.first_name || '') + ' ' + (p.last_name || '')).trim() || p.payer_email || 'someone';
  const items = [];
  if (p.item_name) items.push(p.item_name + (p.quantity && p.quantity !== '1' ? ' ×' + p.quantity : ''));
  for (let i = 1; i <= Number(p.num_cart_items || 0); i++) items.push((p['item_name' + i] || 'item') + (p['quantity' + i] && p['quantity' + i] !== '1' ? ' ×' + p['quantity' + i] : '') + (p['mc_gross_' + i] ? ' (' + p['mc_gross_' + i] + ' ' + cur + ')' : ''));
  const bandcamp = /bandcamp/i.test(String(p.payer_email) + ' ' + String(p.payer_business_name));
  const st = String(p.payment_status || '');
  // Name the product, so an alert never just says "Membership ended": e.g. "Stats Pro add-on ended" or "Artist membership ended"
  const allItems = items.join(' ') + ' ' + String(p.item_name || '');
  const statsPro = /stats pro add-on/i.test(allItems);
  const product = statsPro ? 'Stats Pro add-on' : (/artist/i.test(allItems) ? 'Artist membership' : /fan/i.test(allItems) ? 'Fan membership' : 'Membership');
  let kind = { subscr_signup: 'New ' + product, subscr_payment: product + ' payment', subscr_cancel: product + ' cancelled', subscr_eot: product + ' ended', subscr_failed: product + ' payment FAILED' }[t];
  if (kind && product === 'Membership') kind = kind.replace(/^New Membership/, 'New membership');
  if (!kind) kind = bandcamp ? 'Bandcamp sale (your share)' : (t === 'cart' ? 'Shop order' : t === 'web_accept' ? 'Website payment' : t === 'send_money' ? 'Money received' : 'PayPal ' + t);
  const moneyBack = /refunded|reversed|denied/i.test(st);
  const bad = moneyBack || /failed/i.test(st) || /failed|cancel|eot/.test(t);
  // What to do, in plain words, for each case
  let todo = '';
  if (moneyBack) todo = 'WHAT TO DO: check it in PayPal (money went back or was blocked).';
  else if (statsPro && (t === 'subscr_cancel' || t === 'subscr_eot')) todo = 'Nothing to do. Only their Stats Pro add-on (extra Songstats stats) ' + (t === 'subscr_eot' ? 'has stopped' : 'will stop at the end of the paid month') + '. Their main RRR membership is not affected.';
  else if (t === 'subscr_cancel') todo = 'Nothing to do. They cancelled: their membership stays active until the paid period ends.';
  else if (t === 'subscr_eot' || t === 'subscr_failed') {
    const m = memberId ? findRow_('Members', 'member_id', memberId) : null;
    todo = m && /^ended/i.test(String(m.status)) ? 'Nothing to do. Their membership ended as planned (they had cancelled).'
      : 'Nothing to do yet. PayPal didn\'t take the payment, so the member has been emailed to update their card. If it isn\'t paid within 14 days their account locks (nothing is deleted).';
  } else if (/failed/i.test(st)) todo = 'WHAT TO DO: check it in PayPal (the payment failed).';
  else todo = 'Nothing to do.' + (statsPro || /stats pro/i.test(allItems) ? ' (Stats Pro: Claude adds their Songstats ID in the 8am brief.)' : '');
  const what = String(items[0] || kind).replace(/^RRR\s+/, '').replace(/ Membership/, ' membership');
  const needsYou = /^WHAT TO DO/.test(todo);
  const subject = bad ? (needsYou ? '👉 Action: ' : 'RRR ▸ ') + '⚠️ ' + kind + ' – ' + who + (st ? ' (' + st + ')' : '') : 'RRR ▸ 💰 ' + (amt ? money + ' from ' : '') + who + ' – ' + what;
  const addr = [p.address_name, p.address_street, p.address_city, p.address_zip, p.address_country].filter(Boolean).join(', ');
  const needsPosting = !/^subscr_/.test(t) && !bandcamp && (t === 'cart' || (addr && Number(p.mc_shipping || 0) > 0));
  if (!bad && !needsPosting && !SETTINGS.instantInfoEmails) { log_('payment (in 8am brief, no email)', kind + ' ' + money + ' ' + who); return; }
  const body = todo + '\n\n' + kind + (amt ? '\nAmount: ' + money + (p.mc_fee ? ' (PayPal fee ' + p.mc_fee + ')' : '') : '') + (p.mc_shipping && Number(p.mc_shipping) ? '\nShipping paid: ' + p.mc_shipping + ' ' + cur : '') +
    '\nFrom: ' + who + (p.payer_email ? ' <' + p.payer_email + '>' : '') + (memberId ? '\nMember ID: ' + memberId : '') +
    (items.length ? '\n\nItems:\n- ' + items.join('\n- ') : '') + (addr ? '\n\nShip to: ' + addr : '') + (p.memo ? '\n\nNote from buyer: ' + p.memo : '') +
    '\n\nStatus: ' + (st || t) + (p.txn_id ? '\nPayPal transaction: ' + p.txn_id : '') + '\n\nPayments sheet: ' + sheetUrl_();
  notify_(subject, body);
}
// Emails to the owner: "👉 Action:" when something needs you, "RRR ▸" when it's just for your information.
// They all get the Gmail label "RRR Website" (labelRrrMail_ runs every 5 minutes with checkLive).
const ACTION_RX_ = /approve|to check|spot-check|link bandcamp now|invite to send|bulletin ready|withdrawal|dispute|ai flag|underpaid|unknown booking|payouts failed|slot request|clash|card claim|listening party|selected release submitted|refused|week full|date full|checklist|new rrr member|pay-as-you-go release|member release|payout email changed|blocked person|founder link used|services directory|new review/i;
function notify_(subject, body) {
  subject = String(subject || '');
  const m = subject.match(/^\s*(👉 Action:|RRR ▸)\s*/);
  const tag = m ? m[1] + ' ' : ACTION_RX_.test(subject) ? '👉 Action: ' : 'RRR ▸ ';
  subject = subject.replace(/^\s*(👉 Action:|RRR ▸)\s*/, '');
  MailApp.sendEmail(SETTINGS.ownerEmail, tag + subject.replace(/^RRR\s+(?!Live|Submit|Operations)/, ''), body);
}
function labelRrrMail_() {
  try {
    const label = GmailApp.getUserLabelByName('RRR Website') || GmailApp.createLabel('RRR Website');
    GmailApp.search('newer_than:2d -label:"RRR Website" (subject:"👉 Action:" OR subject:"RRR ▸" OR subject:"Listen & answer" OR subject:"New track to review" OR subject:"RRR daily digest")', 0, 50)
      .forEach(th => th.addLabel(label));
  } catch (e) { /* needs Gmail permission: run setup once and click Allow */ }
}
function log_(what, detail) { try { sheet_('Log').appendRow([new Date(), what, detail]); } catch (e) {} }
function text_(s) { return ContentService.createTextOutput(s); }

// ---------- Bot protection ----------
// Public forms carry a hidden "rrr_trap" box (people never see it; bots fill it) and "_t",
// the seconds since the page opened. Junk like "KtshHFuUuUYEAEct" in two or more fields is also refused.
const SPAM_FORMS_ = /^(giveaway|show-request|contact|refund-request|signup|newsletter|press|feedback|provider-apply|provider-review|claim|rrr-release|card-claim|bandcamp-release|streaming-release|social-post|youtube-upload|merch-listing|submit-.*)$/;
function gibberish_(v) {
  v = String(v || '').trim(); if (v.length < 6 || /\s/.test(v) || /^https?:/i.test(v)) return false;
  const inner = (v.slice(1).match(/[A-Z]/g) || []).length, lower = (v.match(/[a-z]/g) || []).length;
  if (v.length >= 10 && inner >= 3 && lower >= 3) return true;          // oOzqsDDIAzKjiUVd
  return /[bcdfghjklmnpqrstvwxz]{6,}/i.test(v);                          // Ntxtxrwtn
}
function isSpam_(kind, p) {
  if (!SPAM_FORMS_.test(kind)) return false;
  let reason = '';
  if (String(p.rrr_trap || '').trim()) reason = 'hidden box filled';
  else if (p._t !== undefined && p._t !== '' && Number(p._t) < 3) reason = 'sent in ' + p._t + 's';
  else {
    const f = ['name','artist','referred_by','city','address_line1','address_line2','country','title','outlet','message','description']
      .filter(k => gibberish_(p[k]));
    if (f.length >= 2) reason = 'junk in ' + f.join(', ');
  }
  if (!reason) return false;
  try { append_('Spam', { received: new Date(), form: kind, email: String(p.email || '').slice(0, 120), reason: reason,
    fields: JSON.stringify(p).slice(0, 1500) }); } catch (e) {}
  return true;
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }


// ============================================================
// NEWSLETTER SIGN-UPS
// ============================================================
function handleSubscribe_(p) {
  const email = String(p.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || p.consent !== 'yes') return text_('ok');
  const existing = findRow_('Subscribers', 'email', email);
  if (existing) { updateRow_('Subscribers', 'email', email, { status: 'subscribed' }); return text_('ok'); }
  append_('Subscribers', { email: email, created: new Date(), source: p.source || 'website', consent: 'yes ' + new Date().toISOString(),
    status: 'subscribed', token: Utilities.getUuid(), member_id: p.member_id || '' });
  const mem = findRow_('Members', 'email', email); if (mem) award_(mem.member_id, 'newsletter');
  return text_('ok');
}
function unsubscribe_(token) {
  const r = findRow_('Subscribers', 'token', token);
  if (r) updateRow_('Subscribers', 'token', token, { status: 'unsubscribed' });
  return HtmlService.createHtmlOutput('<body style="background:#07061A;color:#F3EEFF;font-family:sans-serif;padding:40px"><h2>You\'re unsubscribed</h2><p>You won\'t get the RRR newsletter any more.</p></body>');
}

// ============================================================
// PRESS / REVIEWS (artists share links; you set approved = yes)
// ============================================================
function handlePress_(p) {
  append_('Press', { created: new Date(), artist: p.artist, email: p.email, outlet: p.outlet, title: p.title, url: p.url, quote: String(p.quote || '').slice(0, 300), approved: 'pending' });
  notify_('New RRR press link to approve: ' + (p.artist || '') + ' in ' + (p.outlet || ''),
    (p.url || '') + '\n\nApprove it by typing yes in the "approved" column of the Press tab: ' + sheetUrl_());
  return text_('ok');
}

// ============================================================
// POINTS CLAIMS ("Checked" points on the Levels page)
// Members send proof. You check it, then type yes in "approved".
// Points are added at the next daily run, or straight away with
// the sheet menu RRR → Give approved points now.
// You can change the number in "points" before approving (e.g. missions 10–50).
// Type no to turn a claim down.
// ============================================================
// POINTS RULES (owner decisions 1 Oct 2026, Points Menu). Change numbers here.
const POINT_RULES = { weeklyCap: 60, colourWeeks: 2, danWeeks: 8, codeHours: 48, autoSmall: 5, spotCheck: 0.2, trustedBelt: 'Blue belt', starEvery: 2000 };
// Activity: counts towards the weekly cap. cap = most times a week. how: 'claim' (proof link) or 'code' (code word said at a show/event)
const ACTIVITY = {
  buy:       { pts: 15, cap: 5, how: 'claim', label: 'Bought another member\'s release or merch' },
  playlist:  { pts: 5,  cap: 5, how: 'claim', label: 'Added a member\'s track to a public playlist' },
  share:     { pts: 3,  cap: 5, how: 'claim', label: 'Shared or commented on an official RRR Instagram or TikTok post' },
  preorder:  { pts: 10, cap: 3, how: 'claim', label: 'Pre-ordered or pre-saved a member release' },
  bcComment: { pts: 5,  cap: 3, how: 'claim', label: 'Left a "supported by" comment on Bandcamp' },
  help:      { pts: 10, cap: 2, how: 'claim', label: 'Helped another member (feedback, mixing tips, artwork)' },
  listen:    { pts: 5,  cap: 7, how: 'code',  label: 'Listened to a member release on release day' },
  live:      { pts: 5,  cap: 1, how: 'code',  label: 'Came to The Bandcamp Hour live' },
  party:     { pts: 10, cap: 2, how: 'code',  label: 'Joined a listening party or community event' },
  mission:   { pts: 10, cap: 3, how: 'code',  label: 'Completed a community mission' }
};
// Not counted in the weekly cap, but limited per week
const ITEM_CAPS = { releaseBooked: 1, postBooked: 4, refFan: 2, refArtist: 1 };
// Compatibility with older code and the Claims tab
const CLAIM_POINTS = Object.fromEntries(Object.entries(ACTIVITY).map(([k, v]) => [k, v.pts]));
const CLAIM_LABELS = Object.fromEntries(Object.entries(ACTIVITY).map(([k, v]) => [k, v.label]));

function weekStart_(d) { const x = new Date(d || new Date()); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); }
// How many of these points can really be given this week
function capPoints_(memberId, pts, key) {
  if (!key || (!ACTIVITY[key] && !ITEM_CAPS[key])) return pts;
  const ws = weekStart_(), mine = rows_('Achievements').filter(r => r.member_id === memberId && new Date(r.earned_on).getTime() >= ws);
  const cap = ACTIVITY[key] ? ACTIVITY[key].cap : ITEM_CAPS[key];
  if (mine.filter(r => r.key === key).length >= cap) return 0;
  if (!ACTIVITY[key]) return pts;
  const used = mine.filter(r => ACTIVITY[r.key]).reduce((t, r) => t + (Number(r.points) || 0), 0);
  return Math.max(0, Math.min(pts, POINT_RULES.weeklyCap - used));
}
const rankIndex_ = name => RANKS.findIndex(r => r.name === String(name || '').trim());
// Belts: points earn the next belt, but each belt needs time in grade (2 weeks colour, 8 weeks Dan). One step at a time.
function promote_(memberId, pts) {
  const m = findRow_('Members', 'member_id', memberId); if (!m) return;
  const target = rankIndex_(rankFor_(pts).name);
  let cur = rankIndex_(m.rank); if (cur < 0) cur = 0;
  const honorary = /honorary|owner/i.test(String(m.plan) + ' ' + String(m.status)) || /owner|administrator/i.test(String(m.role));
  if (honorary) { if (target !== cur) updateRow_('Members', 'member_id', memberId, { rank: RANKS[Math.max(cur, target)].name }); return; }
  if (target <= cur) { if (!m.rank) updateRow_('Members', 'member_id', memberId, { rank: RANKS[cur].name, rank_since: new Date() }); return; }
  const since = new Date(m.rank_since || m.created || 0).getTime();
  const weeks = cur < 7 ? POINT_RULES.colourWeeks : POINT_RULES.danWeeks;
  if (Date.now() - since < weeks * 7 * 86400000) return; // waiting: shown on the dashboard as "ready on …"
  const nb = RANKS[cur + 1];
  updateRow_('Members', 'member_id', memberId, { rank: nb.name, rank_since: new Date() });
  if (isDemo_(m.email)) return;
  notice_('belt', memberId, (m.artist || m.name) + ' earned ' + nb.name.replace(' · ', ' ') + ' 🥋', 'Say well done', 'member.html?id=' + memberId);
  const black = /^Black belt/i.test(nb.name);
  if (black) { // Black Belt reward: next release upload free, Discord role, Bandcamp Hour shout-out
    updateRow_('Members', 'member_id', memberId, { free_release: (Number(m.free_release) || 0) + 1 });
    notify_('🥋 Black Belt: ' + (m.artist || m.name), memberId + ' just reached Black Belt.\n\nTheir next release upload is free (automatic when they book).\nYour checklist:\n1. Give them the Black Belt role on Discord.\n2. Give them a shout-out on The Bandcamp Hour.\n' + sheetUrl_());
  }
  if (m.email) try { MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: '🥋 You earned ' + nb.name + '!',
    body: 'Congratulations! You are now ' + nb.name + ' in the RRR community, with ' + pts + ' points.\n\n' + (black ? 'Your Black Belt rewards:\n- your next release upload is free (it shows when you book with this email)\n- the Black Belt role on our Discord\n- a shout-out on The Bandcamp Hour\n\n' : '') + 'See your belt: ' + SETTINGS.siteUrl + 'member.html?id=' + memberId + '\n\nRetro Reverb Records\nWelcome to the family' }); } catch (e) {}
}
function beltWaiting_(m) { // for the dashboard: next belt earned by points but waiting for time in grade
  const pts = Number(m.points) || 0, target = rankIndex_(rankFor_(pts).name), cur = Math.max(0, rankIndex_(m.rank));
  if (target <= cur) return null;
  const weeks = cur < 7 ? POINT_RULES.colourWeeks : POINT_RULES.danWeeks;
  return { belt: RANKS[cur + 1].name, readyOn: new Date(new Date(m.rank_since || m.created || 0).getTime() + weeks * 7 * 86400000) };
}
// Referral points once the invited member has paid their first month (capped per week)
function referralPoints_(newId) {
  const nm = findRow_('Members', 'member_id', newId); if (!nm || !nm.referred_by) return;
  const inviter = findRow_('Members', 'member_id', String(nm.referred_by).toUpperCase()); if (!inviter || inviter.member_id === newId) return;
  if (rows_('Achievements').some(r => r.member_id === inviter.member_id && String(r.note).indexOf('[' + newId + ']') >= 0)) return;
  const artist = nm.type === 'artist';
  const got = addPoints_(inviter.member_id, artist ? POINTS.artistReferral : POINTS.fanReferral, 'Invited ' + (nm.artist || nm.name) + ' [' + newId + ']', artist ? 'refArtist' : 'refFan');
  if (got && !rows_('Achievements').some(r => r.member_id === inviter.member_id && r.achievement === 'Brought a friend')) append_('Achievements', { member_id: inviter.member_id, achievement: 'Brought a friend', earned_on: new Date(), points: 0, note: 'badge' });
}
// Notice Board: public feed of community moments, each with something to do
function notice_(type, memberId, text, actionText, actionUrl, bookingId) {
  if (type === 'joined' && rows_('Notices').some(n => n.type === 'joined' && n.member_id === memberId)) return;
  append_('Notices', { created: new Date(), type: type, member_id: memberId || '', name: '', text: String(text).slice(0, 200), action_text: actionText || '', action_url: actionUrl || '', public: 'yes', booking_id: bookingId || '' });
  try { discordNotice_(type, memberId, text, actionText, actionUrl); } catch (e) { log_('discord post failed', String(e)); }
  if (/^(joined|provider|promoter)$/.test(type)) { try { welcomeEmailToEden_(text, actionUrl); } catch (e) { log_('eden welcome email failed', String(e)); } }
}
// Owner request (29 Nov 2026): every time someone joins (member, service provider or promoter),
// email Eden Future so they can reach out, welcome them and mention them on Discord.
const EDEN_MEMBER_ID = 'RRR-P9K6M';
function welcomeEmailToEden_(text, actionUrl) {
  const eden = findRow_('Members', 'member_id', EDEN_MEMBER_ID);
  if (!eden || !eden.email) return;
  const link = actionUrl ? (/^https?:/.test(actionUrl) ? actionUrl : SETTINGS.siteUrl + actionUrl) : SETTINGS.siteUrl + 'news.html#notices';
  MailApp.sendEmail({ to: eden.email, name: 'Retro Reverb Records', subject: '💜 Someone new joined RRR: ' + String(text).slice(0, 80),
    body: 'Hi Eden,\n\nCole wanted you to know that someone new has just joined:\n\n' + text + '\n\n' + link +
      '\n\nCould you reach out and make them feel welcome, and give them a mention in Discord?\n\nA big heart and thank you from all of us for everything you do 💜\n\nRetro Reverb Records\nWelcome to the family' });
}
// New promoters (RRR Submit curators) and Services providers go on the Notice Board once approved (owner request 17 Oct 2026)
function announceListings_() {
  const done = new Set(rows_('Notices').filter(n => /^(provider|promoter)$/.test(n.type)).map(n => String(n.member_id)));
  rows_('Providers').filter(r => /^approved/i.test(String(r.status)) && r.provider_id && !done.has('prov:' + r.provider_id)).forEach(r =>
    notice_('provider', 'prov:' + r.provider_id, String(r.name || 'A new provider').slice(0, 80) + ' joined the RRR Services directory 🛠' + (r.services ? ' (' + String(r.services).slice(0, 60) + ')' : ''), 'See their services', 'services.html'));
  rows_('Shows').filter(r => /^approved/i.test(String(r.status)) && r.show_id && !done.has('show:' + r.show_id)).forEach(r =>
    notice_('promoter', 'show:' + r.show_id, '📻 New on RRR Live: ' + String(r.show_name || 'a new show').slice(0, 70) + (r.promoter ? ' by ' + String(r.promoter).slice(0, 50) : '') + ', ' + showWhenText_(r), 'See the schedule', 'live.html#schedule'));
  if (!ss_().getSheetByName('Curators')) return;
  rows_('Curators').filter(r => r.status === 'active' && r.curator_id && r.curator_id !== 'CUR-001' && !done.has('cur:' + r.curator_id)).forEach(r =>
    notice_('promoter', 'cur:' + r.curator_id, String(r.name || 'A new promoter').slice(0, 80) + ' is now an RRR Submit promoter 📻' + (r.type ? ' (' + String(r.type).slice(0, 40) + ')' : ''), 'Send them a track', 'submit.html'));
}
function noticesPublic_() {
  return rows_('Notices').filter(n => n.public !== 'no').slice(-20).reverse().map(n => ({ type: n.type, text: n.text, action: n.action_text, url: n.action_url, at: n.created }));
}
// Seasons: one per calendar year. Leaderboard = points earned this season (founders and admins not ranked)
function hallOfFame_() {
  const y = new Date().getFullYear(), ys = new Date(y, 0, 1).getTime();
  const members = rows_('Members').filter(m => !isDemo_(m.email) && !/honorary|owner/i.test(String(m.plan) + String(m.status)) && /^active|^cancelled/i.test(String(m.status)) && m.public !== 'no' && standing_(m) !== 'removed');
  const byId = {}; members.forEach(m => byId[m.member_id] = { id: m.member_id, name: m.artist || m.name, belt: m.rank || 'White belt', season: 0 });
  rows_('Achievements').forEach(r => { if (byId[r.member_id] && new Date(r.earned_on).getTime() >= ys) byId[r.member_id].season += Number(r.points) || 0; });
  return { ok: true, season: y, top: Object.values(byId).filter(x => x.season > 0).sort((a, b) => b.season - a.season).slice(0, 10) };
}
// Code words: say one on The Bandcamp Hour or at an event; members enter it on the Levels page within 48 hours
function newCode_(action, label) {
  const words = ['NEON', 'SYNTH', 'CHROME', 'LASER', 'OUTRUN', 'VHS', 'ARCADE', 'PULSE', 'GRID', 'NOVA', 'RETRO', 'TAPE', 'TURBO', 'DELTA', 'VAPOR'];
  const code = words[Math.floor(Math.random() * words.length)] + (10 + Math.floor(Math.random() * 90));
  append_('Codes', { code: code, action: action, label: label || ACTIVITY[action].label, points: ACTIVITY[action].pts, valid_from: new Date(), hours: POINT_RULES.codeHours, created: new Date() });
  return code;
}
function makeCodeWord() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('New code word', 'What is it for? Type: live (The Bandcamp Hour), party (listening party/event), mission, or listen (a release-day listen)', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const action = String(r.getResponseText()).trim().toLowerCase();
  if (!ACTIVITY[action] || ACTIVITY[action].how !== 'code') { ui.alert('Type one of: live, party, mission, listen'); return; }
  const code = newCode_(action);
  ui.alert('Code word: ' + code + '\n\nSay it (or post it) now. Members enter it on the Levels page within ' + POINT_RULES.codeHours + ' hours for +' + ACTIVITY[action].pts + ' points. It is in the Codes tab.');
}
function redeemCode_(m, codeIn) {
  const code = String(codeIn || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!code) return 'refused: type the code word';
  const c = rows_('Codes').find(x => String(x.code).toUpperCase() === code);
  if (!c) return 'refused: that code word isn\'t right. Check the spelling';
  const from = new Date(c.valid_from || c.created).getTime(), hours = Number(c.hours) || POINT_RULES.codeHours;
  if (Date.now() < from || Date.now() > from + hours * 3600000) return 'refused: that code word has expired';
  if (rows_('Achievements').some(r => r.member_id === m.member_id && String(r.note).indexOf('[' + code + ']') >= 0)) return 'refused: you already used that code word';
  const action = ACTIVITY[c.action] ? c.action : 'mission';
  const got = addPoints_(m.member_id, Number(c.points) || ACTIVITY[action].pts, 'Code word: ' + (c.label || ACTIVITY[action].label) + ' [' + code + ']', action);
  if (!got) return 'refused: you\'ve reached this week\'s points limit for that. It resets on Monday';
  return 'ok: +' + got + ' points';
}

function handleClaim_(p) {
  const id = String(p.member_id || '').trim().toUpperCase();
  const action = String(p.action || '');
  const m = findRow_('Members', 'member_id', id);
  if (!m) { log_('claim rejected', id + ' ' + action); return text_('refused: we can\'t find that member ID'); }
  if (!inGoodStanding_(m)) { log_('claim refused: ' + standing_(m), id); return text_('refused: claims are paused while your membership is ' + (/locked|archived/i.test(String(m.status)) ? 'unpaid' : standing_(m))); }
  if (action === 'code') return text_(redeemCode_(m, p.code));
  const a = ACTIVITY[action];
  if (!a || a.how !== 'claim') { log_('claim rejected', id + ' ' + action); return text_('refused: that action can\'t be claimed'); }
  // Weekly limits first, so nobody waits for a check that can't give points
  if (capPoints_(id, a.pts, action) <= 0) return text_('refused: you\'ve reached this week\'s points limit for that. It resets on Monday');
  const trusted = rankIndex_(m.rank) >= rankIndex_(POINT_RULES.trustedBelt);
  const auto = a.pts <= POINT_RULES.autoSmall || trusted;
  const spot = auto && Math.random() < POINT_RULES.spotCheck;
  append_('Claims', { created: new Date(), member_id: id, action: a.label, points: a.pts, proof: String(p.proof || '').slice(0, 500), note: String(p.note || '').slice(0, 500),
    approved: auto ? (spot ? 'auto – spot-check' : 'auto') : 'pending', key: action });
  if (auto) {
    const got = addPoints_(id, a.pts, 'Claim: ' + a.label, action);
    if (spot) notify_('Spot-check a points claim: ' + (m.artist || m.name || id) + ' – ' + a.label, 'Approved automatically (+' + got + '). Proof: ' + (p.proof || '(none)') + '\nNote: ' + (p.note || '') + '\n\nIf it looks wrong, set its "approved" cell to no and remove the points row in Achievements.\n' + sheetUrl_());
    return text_('ok: +' + got + ' points');
  }
  notify_('RRR points claim to check: ' + (m.artist || m.name || id) + ' – ' + a.label,
    'Proof: ' + (p.proof || '(none)') + '\nNote: ' + (p.note || '') + '\n\nCheck it, then type yes in the "approved" column of the Claims tab: ' + sheetUrl_());
  return text_('ok: pending');
}
function approveClaims() {
  const sh = sheet_('Claims'), v = sh.getDataRange().getValues(), h = v[0];
  const ai = h.indexOf('approved'), mi = h.indexOf('member_id'), pi = h.indexOf('points'), ac = h.indexOf('action'), ki = h.indexOf('key');
  let given = 0;
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][ai]).trim().toLowerCase() !== 'yes') continue;
    const pts = Number(v[i][pi]) || 0, id = v[i][mi];
    const key = (ki >= 0 && v[i][ki]) || Object.keys(ACTIVITY).find(k => ACTIVITY[k].label === v[i][ac]) || '';
    let got = 0;
    if (pts > 0 && id) {
      got = addPoints_(id, pts, 'Claim: ' + v[i][ac], key);
      given++;
      const m = findRow_('Members', 'member_id', id);
      if (m && m.email) try {
        MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: got ? '+' + got + ' points: ' + v[i][ac] : 'Your claim: weekly limit reached',
          body: (got ? 'Nice one! Your claim was approved: +' + got + ' points.\n\nYou now have ' + (m.points || '') + ' points (' + (m.rank || '') + ').\n' : 'Your claim was approved, but you had already reached this week\'s points limit, so no extra points this time.\n') +
            'See your belt: ' + SETTINGS.siteUrl + 'member.html?id=' + encodeURIComponent(id) + '\n\nRetro Reverb Records' }); } catch (e) {}
    }
    sh.getRange(i + 1, ai + 1).setValue(got ? 'yes – points given' : 'yes – weekly limit reached');
  }
  return given;
}





// ============================================================
// FOUNDING MEMBERS — run once: select setupFounders above, click Run.
// Cybertronix: founder, 10th Dan. Eden Future: ambassador, starts at 3rd Dan.
// Safe to run again: it never adds anyone twice.
// ============================================================
const FOUNDERS = [
  { member_id: 'RRR-00001', artist: 'Cybertronix', name: 'Cybertronix', email: SETTINGS.ownerEmail, role: 'Sifu', points: 20000, status: 'active (owner)',
    bandcamp: 'https://cybertronix.bandcamp.com/album/la-leil-the-machine-remembers', spotify: 'https://open.spotify.com/artist/7Mey7ykUYNoMi7LfYxZS8a' }
  // Eden Future signs up himself, then: RRR menu → Make a member an Administrator.
];
function setupFounders() {
  try { applyValidations_(); } catch (e) {}
  FOUNDERS.forEach(f => {
    if (!findRow_('Members', 'member_id', f.member_id))
      append_('Members', { member_id: f.member_id, created: new Date(), type: 'artist', name: f.name, artist: f.artist, email: f.email, status: f.status, plan: 'honorary', public: 'yes' });
    const m = findRow_('Members', 'member_id', f.member_id) || {};
    // Owner: all permissions (moderation page too), 10th Dan, Sifu badge, profile links
    updateRow_('Members', 'member_id', f.member_id, { name: f.name, artist: f.artist, email: f.email, status: f.status, plan: 'honorary', role: 'Owner', standing: 'good',
      admin_key: m.admin_key || Utilities.getUuid().replace(/-/g, ''), bandcamp: f.bandcamp || '', spotify: f.spotify || '', bandcamp_linked: 'yes', artist_type: 'Signed' });
    if (!rows_('Achievements').some(r => r.member_id === f.member_id && r.achievement === f.role)) {
      recalcPoints_(f.member_id);
      const now = Number((findRow_('Members', 'member_id', f.member_id) || {}).points) || 0;
      append_('Achievements', { member_id: f.member_id, achievement: f.role, earned_on: new Date(), points: Math.max(0, f.points - now), note: f.role + ': 10th Dan, owner of RRR' });
    }
    recalcPoints_(f.member_id);
  });
  const o = findRow_('Members', 'member_id', 'RRR-00001') || {};
  try { MailApp.sendEmail(SETTINGS.ownerEmail, 'Your RRR owner account (RRR-00001)', 'Dashboard: ' + SETTINGS.siteUrl + 'member.html?id=RRR-00001\nModeration page (keep private): ' + SETTINGS.siteUrl + 'mod.html?k=' + o.admin_key); } catch (e) {}
  return 'Owner ready: RRR-00001 Cybertronix, 10th Dan Sifu. Links emailed to you.';
}

// ============================================================
// RRR SELECTED RELEASES (genre series)
// Membership and release affiliation are SEPARATE things:
//  - Members tab: artist_type (Member / Signed), bandcamp_linked (yes / no)
//  - Releases tab: one row per release, each with its own affiliation.
// Only releases YOU set to "RRR Genre Release" or "RRR Signed Release" get RRR branding.
// Nothing is ever inferred from membership. Membership is non-exclusive.
//
// To approve: in the Releases tab set affiliation to "RRR Genre Release" and pick a series.
// Then RRR menu → Process release decisions now (or wait for the daily run).
// The catalogue number (e.g. RRSYN-001) is added and the artist is emailed.
// To turn one down: set affiliation to "Rejected".
// To add a series: add a line to SERIES (and to assets/config.js on the website).
// ============================================================
const SERIES = [
  { name: 'RRR SYNTH',       prefix: 'RRSYN'  },
  { name: 'RRR DARK',        prefix: 'RRDRK'  },
  { name: 'RRR ELECTRONIC',  prefix: 'RRELEC' },
  { name: 'RRR AMBIENT',     prefix: 'RRAMB'  },
  { name: 'RRR ALTERNATIVE', prefix: 'RRALT'  }
];
const AFFILIATIONS = ['Pending review', 'RRR Genre Release', 'RRR Signed Release', 'Independent', 'Other Label', 'Unspecified', 'Rejected'];
const RRR_AFFILIATIONS = ['RRR Genre Release', 'RRR Signed Release'];

function isEligible_(m) {
  return !!m && m.type === 'artist' && /active/i.test(String(m.status)) && /^y/i.test(String(m.bandcamp_linked)) && inGoodStanding_(m);
}

function handleReleaseSubmission_(p) {
  const id = String(p.member_id || '').trim().toUpperCase();
  const m = findRow_('Members', 'member_id', id);
  const forRrr = p.intent !== 'log';
  if (!m || m.type !== 'artist') { log_('release submission refused', id + ' not an artist member'); return text_('refused: that member ID is not an artist member'); }
  if (!inGoodStanding_(m)) { log_('release submission refused', id + ' ' + standing_(m)); return text_('refused: your membership is ' + standing_(m)); }
  if (forRrr && !isEligible_(m)) { log_('release submission refused', id + ' not eligible (membership or Bandcamp link)'); return text_('refused: you need an active membership and a linked Bandcamp first'); }
  const affiliation = forRrr ? 'Pending review' : (p.affiliation === 'Other Label' ? 'Other Label' : 'Independent');
  const url = String(p.bandcamp_url || '').trim();
  append_('Releases', {
    release_id: 'REL-' + Date.now().toString(36).toUpperCase(), created: new Date(), member_id: id,
    artist: p.artist || m.artist || m.name, email: m.email, title: p.title, bandcamp_url: url,
    artwork_url: p.artwork_url || bandcampArtwork_(url), genre: p.genre, subgenre: p.subgenre, release_date: p.release_date,
    description: String(p.description || '').slice(0, 600), why_fit: String(p.why_fit || '').slice(0, 800),
    spotify_url: p.spotify_url, youtube_url: p.youtube_url, affiliation: affiliation,
    series: forRrr ? (p.series || '') : '', featured: 'no',
    audio_url: String(p.audio_url || '').trim(), ai_declared: p.ai_use || ''
  });
  if (forRrr) notify_('RRR Selected Release submitted: ' + (p.artist || m.artist) + ' – ' + (p.title || ''),
    'Bandcamp: ' + url + '\nAI declared: ' + (p.ai_use || '-') + '\nSuggested series: ' + (p.series || '-') + '\nWhy it fits: ' + (p.why_fit || '') +
    '\n\nTo approve: in the Releases tab set affiliation to "RRR Genre Release", choose a series, then RRR menu → Process release decisions now.\n' + sheetUrl_());
  return text_('ok');
}

// Cover art from the Bandcamp page (og:image), so artists don't have to upload it
function bandcampArtwork_(url) {
  if (!/^https:\/\/[a-z0-9-]+\.bandcamp\.com\//i.test(url)) return '';
  try {
    const html = UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText();
    const mm = html.match(/<meta property="og:image" content="([^"]+)"/);
    return mm ? mm[1] : '';
  } catch (e) { return ''; }
}

function processReleaseDecisions() {
  const sh = sheet_('Releases'), v = sh.getDataRange().getValues(), h = v[0];
  const col = k => h.indexOf(k);
  const c = { aff: col('affiliation'), ser: col('series'), cat: col('catalogue_no'), app: col('approved_on'), not: col('notified'),
              notes: col('admin_notes'), title: col('title'), email: col('email'), artist: col('artist') };
  const used = {};
  v.slice(1).forEach(r => { const n = String(r[c.cat] || ''); const mm = n.match(/^([A-Z]+)-(\d+)$/); if (mm) used[mm[1]] = Math.max(used[mm[1]] || 0, Number(mm[2])); });
  let done = 0;
  for (let i = 1; i < v.length; i++) {
    const aff = String(v[i][c.aff]).trim(), row = i + 1;
    if (RRR_AFFILIATIONS.indexOf(aff) >= 0 && !v[i][c.cat]) {
      const s = SERIES.find(x => x.name === String(v[i][c.ser]).trim());
      if (!s && aff === 'RRR Genre Release') { sh.getRange(row, c.notes + 1).setValue('Choose a series to finish approving'); continue; }
      const prefix = s ? s.prefix : 'RRSIG';
      used[prefix] = (used[prefix] || 0) + 1;
      const num = prefix + '-' + String(used[prefix]).padStart(3, '0');
      sh.getRange(row, c.cat + 1).setValue(num);
      sh.getRange(row, c.app + 1).setValue(new Date());
      if (v[i][col('member_id')]) addPoints_(v[i][col('member_id')], POINTS.seriesPick, 'Selected for ' + num + ': ' + v[i][c.title], 'seriesPick');
      if (!isDemo_(v[i][c.email])) notice_('release', '', '"' + v[i][c.title] + '" by ' + v[i][c.artist] + ' is now ' + num + (s ? ' in ' + s.name : '') + ' 💿', 'Listen and buy', String(v[i][col('bandcamp_url')] || 'series.html'));
      done++;
      if (SETTINGS.releaseDecisionEmails && v[i][c.email] && !v[i][c.not]) {
        MailApp.sendEmail({ to: v[i][c.email], name: 'Retro Reverb Records', subject: '"' + v[i][c.title] + '" is an RRR Selected Release (' + num + ')',
          body: 'Great news! "' + v[i][c.title] + '" has been approved as ' + (s ? s.name + ' · Selected Release' : 'an RRR Signed Release') +
            ', catalogue number ' + num + '.\n\nOnly this release carries RRR status. Your other music stays exactly as it is, and your Bandcamp payments still go directly to you.\n\n' +
            'See it: ' + SETTINGS.siteUrl + 'series.html\n\nRetro Reverb Records' });
        sh.getRange(row, c.not + 1).setValue('approved ' + new Date().toISOString().slice(0, 10));
      }
    }
    if (aff === 'Rejected' && !v[i][c.not] && v[i][c.email] && SETTINGS.releaseDecisionEmails) {
      MailApp.sendEmail({ to: v[i][c.email], name: 'Retro Reverb Records', subject: 'Your RRR Selected Release submission: "' + v[i][c.title] + '"',
        body: 'Thanks for submitting "' + v[i][c.title] + '". It hasn\'t been selected for an RRR series this time.\n\n' +
          'Nothing changes for this release: it stays yours, on your Bandcamp page, and you\'re welcome to submit future releases.\n\nRetro Reverb Records' });
      sh.getRange(row, c.not + 1).setValue('not selected ' + new Date().toISOString().slice(0, 10));
      done++;
    }
  }
  return done;
}
function processReleasesNow() {
  const n = processReleaseDecisions();
  SpreadsheetApp.getUi().alert(n ? 'Done: ' + n + ' release decision(s) processed.' : 'Nothing new. Set affiliation to "RRR Genre Release" (and pick a series) or "Rejected" first.');
}

function publicSelectedReleases_() {
  const today = new Date();
  const removed = rows_('Members').filter(m => standing_(m) === 'removed').map(m => m.member_id);
  return rows_('Releases').filter(r => RRR_AFFILIATIONS.indexOf(String(r.affiliation)) >= 0 && r.catalogue_no && removed.indexOf(r.member_id) < 0)
    .map(r => ({ artist: r.artist, title: r.title, artwork: r.artwork_url, genre: r.genre, subgenre: r.subgenre, date: r.release_date,
      series: r.series, catalogue: r.catalogue_no, affiliation: r.affiliation, url: r.bandcamp_url, spotify: r.spotify_url, youtube: r.youtube_url,
      description: r.description, featured: /^y|true/i.test(String(r.featured)),
      status: r.status || (r.release_date && new Date(r.release_date) > today ? 'Upcoming' : 'Out now'), added: r.approved_on }))
    .sort((a, b) => (b.featured - a.featured) || (new Date(b.date || 0) - new Date(a.date || 0)));
}

// Dropdowns in the sheet so choices are always spelled right
function applyValidations_() {
  const list = (vals) => SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(false).build();
  // Start clean each time, so a dropdown never sits on the wrong column after new columns are added
  const cleared = {};
  const set = (tab, colName, rule) => { const sh = sheet_(tab);
    if (!cleared[tab]) { cleared[tab] = true; if (sh.getMaxRows() > 1) sh.getRange(2, 1, sh.getMaxRows() - 1, sh.getMaxColumns()).clearDataValidations(); }
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], ci = h.indexOf(colName);
    if (ci >= 0) sh.getRange(2, ci + 1, 999, 1).setDataValidation(rule); };
  set('Releases', 'affiliation', list(AFFILIATIONS));
  set('Releases', 'series', list(SERIES.map(s => s.name)));
  set('Releases', 'featured', list(['yes', 'no']));
  set('Members', 'artist_type', list(['Member', 'Signed']));
  set('Members', 'bandcamp_linked', list(['yes', 'no']));
  set('Members', 'bandcamp_pro', list(['yes', 'no', 'eligible']));
  set('Members', 'link_method', list(['password', 'invite']));
  set('Members', 'standing', list(['good', 'warning', 'suspended', 'removed']));
  set('Disputes', 'status', list(['open', 'cleared', 'not cleared']));
  set('Feedback', 'status', list(['new', 'seen', 'doing it', 'done', 'no']));
  set('Bookings', 'uploaded', list(['yes', 'no']));
  set('Members', 'role', list(['', 'Owner', 'Administrator']));
  set('Links', 'status', list(['requested', 'ready', 'linked', 'cancelled']));
  set('Withdrawals', 'refund_status', list(['to do', 'refunded', 'not due']));
  set('Codes', 'action', list(['live', 'party', 'mission', 'listen']));
  set('Notices', 'public', list(['yes', 'no']));
}

// ============================================================
// SAFETY: warnings, suspensions, removals (Code of Conduct → Blocking and removing abusive users)
// In the Members tab set "standing" to warning / suspended / removed.
//  - suspended: no bookings, claims or submissions; dashboard shows "suspended"
//  - removed: profile hidden, RRR releases unlisted, email blocked from joining again
// You get a checklist email for the things only you can do (PayPal, Discord, Bandcamp).
// Always email the member yourself: what you decided, which rule, why, how to appeal (14 days).
// ============================================================
// ============================================================
// MISSED PAYMENTS: polite, automatic, nothing deleted
// Day 0 friendly email · day 7 reminder · day 14 locked (can see belt/points, can't book or claim)
// · day 90 archived (email first). A payment unlocks everything straight away.
// ============================================================
function startPaymentChase_(m) {
  if (!m) return;
  if (!String(m.payment_issue_since || '').trim()) updateRow_('Members', 'member_id', m.member_id, { status: 'payment failed', payment_issue_since: new Date(), payment_chase: 'day 0' });
  else return;
  chaseEmail_(m, 'day0');
}
function chaseEmail_(m, step) {
  if (!m.email) return;
  const pause = 'Need a break instead? Pausing costs €1 a month for artists (€0.50 for fans) and keeps your belt and points (your stats pause until you\'re back): reply "pause".';
  const texts = {
    day0: ['Quick one about your RRR membership', 'PayPal couldn\'t take your membership payment. It happens: an expired card, a new bank card, low balance.\n\nTo fix it, update your card in PayPal (Settings → Payments → Manage automatic payments), or restart your membership here: ' + SETTINGS.siteUrl + 'index.html#join\n\nPayPal will also try again in a few days.\n\n' + pause],
    day7: ['Reminder: your RRR membership payment', 'Your membership payment still hasn\'t gone through. If it isn\'t sorted within a week, your account will be locked (nothing is deleted: your belt, points and releases stay safe).\n\nUpdate your card in PayPal or restart here: ' + SETTINGS.siteUrl + 'index.html#join\n\n' + pause],
    day14: ['Your RRR account is locked (nothing is deleted)', 'We still haven\'t received your membership payment, so your account is locked: you can see your belt and points, but bookings, claims, Series submissions and your stats are paused.\n\nPay and everything unlocks straight away: ' + SETTINGS.siteUrl + 'index.html#join\n\n' + pause],
    day90: ['Your RRR account has been archived', 'Your membership has been unpaid for 90 days, so we\'ve archived your account. Your points stay on record for 12 months: rejoin any time and pick up where you left off: ' + SETTINGS.siteUrl + 'index.html#join']
  }[step];
  try { MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: texts[0], body: 'Hi ' + (m.artist || m.name || '') + ',\n\n' + texts[1] + '\n\nRetro Reverb Records' }); } catch (e) { log_('chase email failed', String(e)); }
}
function paymentChase_() {
  const now = Date.now();
  rows_('Members').forEach(m => {
    const since = String(m.payment_issue_since || '').trim(); if (!since) return;
    const days = (now - new Date(m.payment_issue_since).getTime()) / 86400000, done = String(m.payment_chase || '');
    if (days >= 90 && done !== 'day 90') { updateRow_('Members', 'member_id', m.member_id, { status: 'archived (unpaid)', payment_chase: 'day 90' }); chaseEmail_(m, 'day90'); }
    else if (days >= 14 && days < 90 && !/day (14|90)/.test(done)) { updateRow_('Members', 'member_id', m.member_id, { status: 'locked (unpaid)', payment_chase: 'day 14' }); chaseEmail_(m, 'day14'); }
    else if (days >= 7 && days < 14 && done === 'day 0') { updateRow_('Members', 'member_id', m.member_id, { payment_chase: 'day 7' }); chaseEmail_(m, 'day7'); }
  });
}

function isDemo_(email) { const e = String(email || '').trim().toLowerCase(); return !!SETTINGS.demoEmailPrefix && e.indexOf(SETTINGS.demoEmailPrefix) === 0 && /@gmail\.com$/.test(e); }

function standing_(m) { return String((m && m.standing) || 'good').trim().toLowerCase() || 'good'; }
function inGoodStanding_(m) { const s = standing_(m); return s !== 'suspended' && s !== 'removed' && !/locked|archived/i.test(String(m && m.status)); }

function processStanding_() {
  const blocked = rows_('Blocked');
  let n = 0;
  rows_('Members').forEach(m => {
    const s = standing_(m);
    if (s !== 'suspended' && s !== 'removed') return;
    if (blocked.some(b => b.member_id === m.member_id && String(b.standing).toLowerCase() === s)) return;
    append_('Blocked', { email: String(m.email || '').toLowerCase(), member_id: m.member_id, standing: s, since: new Date(), reason: m.admin_notes || '', owner_checklist_sent: 'yes' });
    n++;
    const who = (m.artist || m.name || '') + ' (' + m.member_id + ', ' + m.email + ')';
    notify_((s === 'removed' ? 'Removal' : 'Suspension') + ' checklist: ' + who,
      (s === 'removed'
        ? 'Done automatically: profile hidden, RRR releases unlisted from the website, bookings/claims/submissions refused, email blocked from joining again.\n\nYour checklist:\n1. PayPal: cancel their subscription (Activity → subscription → Cancel).\n2. Refund upload fees for releases not uploaded yet (Refund Policy section 5).\n3. Discord: remove or ban them.\n4. Bandcamp: remove them from the RRR label roster and RRR branding from their releases.\n5. Email them: what you decided, which rule, why, and that they can appeal within 14 days by replying.'
        : 'Done automatically: bookings, claims and submissions are refused and their dashboard shows "suspended".\n\nYour checklist:\n1. PayPal: suspend (pause) their subscription for the suspension period.\n2. Discord: mute them or give them a timeout.\n3. Email them: what you decided, which rule, why, how long (max 30 days), and that they can appeal within 14 days by replying.\n4. When it ends: set standing back to good and restart their PayPal subscription.') +
      '\n\n' + sheetUrl_());
  });
  return n;
}
function processStandingNow() {
  const n = processStanding_();
  SpreadsheetApp.getUi().alert(n ? n + ' change(s) applied. Check your email for the checklist.' : 'Nothing new. Set "standing" in the Members tab first.');
}

// ============================================================
// WITHDRAWAL (14 days to change your mind: EU Directive 2023/2673, Codice del Consumo art. 54-bis)
// The website's "Withdraw from contract here" page sends here. The person gets an
// acknowledgement email straight away (required), and you get a refund reminder.
// ============================================================
// ---------- Contact us + Request a refund (contact.html) ----------

// GIVEAWAY: launch show 25 Oct 2026, 1 winner, 6 months free membership. Entries close 25 Oct 17:45 Italy time (owner, 18 Oct 2026).
// Owner pastes the names from the Giveaway tab into wheelofnames.com on air, then emails the winner after the show.
const GIVEAWAY_ = { id: 'Launch 25 Oct 2026', closes: new Date('2026-11-08T17:45:00+01:00') }; // extended to 8 Nov (owner, 2 Nov 2026)
function handleGiveaway_(p) {
  const email = String(p.email || '').trim().toLowerCase().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || p.agree !== 'yes') return text_('ok');
  if (new Date() > GIVEAWAY_.closes) return json_({ ok: false, error: 'closed' });
  const dup = rows_('Giveaway').some(r => String(r.email).toLowerCase() === email && r.giveaway === GIVEAWAY_.id);
  if (!dup) append_('Giveaway', { received: new Date(), giveaway: GIVEAWAY_.id, name: String(p.name || '').slice(0, 100), email: email,
    username: String(p.username || '').slice(0, 60), platform: String(p.platform || '').slice(0, 30), newsletter: p.newsletter === 'yes' ? 'yes' : 'no', status: 'entered' });
  if (p.newsletter === 'yes') try { handleSubscribe_({ email: email, consent: 'yes', source: 'giveaway' }); } catch (e) {}
  if (!dup) try { MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail, subject: "You're in the RRR giveaway 🎉",
    body: 'Hi ' + (p.name || '') + ',\n\nYou\'re entered to win 6 months of free Retro Reverb Records membership.\n\nThe winner is spun live on The Bandcamp Hour on Sunday 8 November (show 16:00 to 18:00 Italy time, 15:00 to 17:00 UK). Entries close at 17:45 Italy time (16:45 UK).\nWatch live: ' + SETTINGS.siteUrl + 'live.html\n\nWe email the winner after the show. Good luck!\n\nRetro Reverb Records' }); } catch (e) { log_('giveaway ack failed', String(e)); }
  return text_('ok');
}
function handleContact_(p) {
  const now = new Date(), email = String(p.email || '').trim().slice(0, 120), msg = String(p.message || '').slice(0, 3000);
  append_('Contact', { received: now, name: String(p.name || '').slice(0, 100), email: email, member_id: String(p.member_id || '').toUpperCase().slice(0, 20),
    topic: String(p.topic || '').slice(0, 60), message: msg, status: 'new' });
  try { MailApp.sendEmail({ to: SETTINGS.ownerEmail, replyTo: email || SETTINGS.ownerEmail,
    subject: '👉 Action: Contact form – ' + (p.topic || 'message') + ' – ' + (p.name || email),
    body: msg + '\n\nFrom: ' + (p.name || '-') + ' <' + email + '>\nMember ID: ' + (p.member_id || '-') + '\n\nJust press Reply to answer them.\n' + sheetUrl_() }); } catch (e) { log_('contact notify failed', String(e)); }
  if (email) try { MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail, subject: 'We got your message',
    body: 'Hi ' + (p.name || '') + ',\n\nThanks for getting in touch. We reply within 7 days, usually much sooner.\n\nYour message:\n' + msg + '\n\nRetro Reverb Records' }); } catch (e) { log_('contact ack failed', String(e)); }
  return text_('ok');
}
function handleRefundRequest_(p) {
  const now = new Date(), email = String(p.email || '').trim().slice(0, 120);
  const id = 'REF-' + Utilities.formatDate(now, 'UTC', 'yyMMdd') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const row = { received: now, request_id: id, name: String(p.name || '').slice(0, 100), email: email, member_id: String(p.member_id || '').toUpperCase().slice(0, 20),
    payment_for: String(p.payment_for || '').slice(0, 60), payment_date: String(p.payment_date || '').slice(0, 20), amount: String(p.amount || '').slice(0, 12),
    paypal_txn: String(p.paypal_txn || '').slice(0, 40), reason: String(p.reason || '').slice(0, 80), description: String(p.description || '').slice(0, 3000), status: 'new' };
  append_('RefundRequests', row);
  try { MailApp.sendEmail({ to: SETTINGS.ownerEmail, replyTo: email || SETTINGS.ownerEmail, subject: '👉 Action: Refund request ' + id + ': €' + row.amount + ' – ' + row.payment_for,
    body: 'Reason: ' + row.reason + '\nPayment: ' + row.payment_for + ', €' + row.amount + ' on ' + row.payment_date + (row.paypal_txn ? ' (PayPal ' + row.paypal_txn + ')' : '') +
      '\nFrom: ' + row.name + ' <' + email + '>, member ' + (row.member_id || '-') + '\n\n' + row.description +
      '\n\nReply within 7 days. If agreed, refund in PayPal within 14 days and set status in the RefundRequests tab.\n' + sheetUrl_() }); } catch (e) { log_('refund notify failed', String(e)); }
  if (email) try { MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail, subject: 'We received your refund request (' + id + ')',
    body: 'Hi ' + (row.name || '') + ',\n\nWe received your refund request on ' + now.toUTCString() + '.\n\nReference: ' + id + '\nPayment: ' + row.payment_for + ', €' + row.amount + ' on ' + row.payment_date +
      '\nReason: ' + row.reason + '\n\nWe reply within 7 days. If the refund is agreed, it goes back to the payment method you used within 14 days.\n' +
      'Our Refund Policy: ' + SETTINGS.siteUrl + 'refunds.html\n\nKeep this email as your receipt.\n\nRetro Reverb Records' }); } catch (e) { log_('refund ack failed', String(e)); }
  return text_('ok');
}

function handleWithdrawal_(p) {
  const now = new Date(), refundBy = new Date(now.getTime() + 14 * 86400000);
  const email = String(p.email || '').trim();
  let ack = 'no';
  if (email) {
    try {
      MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', subject: 'We have received your withdrawal',
        body: 'Hi ' + (p.name || '') + ',\n\nWe received your withdrawal on ' + now.toUTCString() + '.\n\n' +
          'You withdrew from: ' + (p.what || '') + (p.detail ? ' (' + p.detail + ')' : '') + '\nMember ID: ' + (p.member_id || '-') + '\n\n' +
          'If you are within your 14 days, we refund what is due under our Refund Policy within 14 days, to the payment method you used: ' + SETTINGS.siteUrl + 'refunds.html\n\n' +
          'Keep this email as your receipt.\n\nRetro Reverb Records' });
      ack = 'yes ' + now.toISOString();
    } catch (e) { log_('withdrawal ack failed', String(e)); }
  }
  append_('Withdrawals', { received: now, name: p.name, email: email, member_id: String(p.member_id || '').toUpperCase(), contract_date: p.contract_date,
    what: p.what, detail: String(p.detail || '').slice(0, 500), sent_at: p.sent_at, acknowledged: ack, refund_by: refundBy, refund_status: 'to do' });
  notify_('WITHDRAWAL: ' + (p.name || email) + ' – ' + (p.what || ''), 'Refund what is due by ' + refundBy.toDateString() + ' (legal deadline: 14 days).\n' +
    '1. Check the date they joined/booked is within 14 days.\n2. Refund in PayPal (and cancel their subscription if it is the membership).\n3. Set refund_status in the Withdrawals tab.\n\n' + sheetUrl_());
  return text_('ok');
}

// ============================================================
// ROBOT CHECKS (AI flag + sound) — run by GitHub Actions every 30 minutes
// (.github/workflows/release-checks.yml). Set once: Apps Script → Project Settings →
// Script properties → AI_CHECK_KEY = the same secret as the GitHub secret AI_CHECK_KEY.
// The AI score is only a FLAG: a human decides, or the artist declares AI use.
// ============================================================
function aiKeyOk_(k) { const want = PropertiesService.getScriptProperties().getProperty('AI_CHECK_KEY'); return !!want && String(k || '') === want; }

function aiQueue_(key) {
  if (!aiKeyOk_(key)) return json_({ ok: false, error: 'bad key' });
  const items = rows_('Releases').filter(r => !r.ai_checked && (r.audio_url || r.bandcamp_url) && !/^Rejected$/i.test(String(r.affiliation)))
    .slice(0, 10).map(r => ({ sheet: 'Releases', id: r.release_id, url: r.audio_url || r.bandcamp_url }));
  return json_({ ok: true, items: items });
}

function handleAiResult_(p) {
  if (!aiKeyOk_(p.key)) { log_('ai-result refused', 'bad key'); return text_('ok'); }
  const sh = sheet_('Releases'), v = sh.getDataRange().getValues(), h = v[0];
  const col = k => h.indexOf(k) + 1;
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][h.indexOf('release_id')]) !== String(p.id)) continue;
    const row = i + 1;
    sh.getRange(row, col('ai_score')).setValue(p.ai_score);
    sh.getRange(row, col('ai_result')).setValue(p.ai_result);
    sh.getRange(row, col('sound_check')).setValue([p.sound, p.lufs !== '' && p.lufs !== undefined ? p.lufs + ' LUFS' : '', p.true_peak !== '' && p.true_peak !== undefined ? p.true_peak + ' dBTP peak' : ''].filter(String).join(' · '));
    sh.getRange(row, col('ai_checked')).setValue(new Date());
    const declared = String(v[i][h.indexOf('ai_declared')] || 'none');
    const flagged = /AI/.test(String(p.ai_result)) && !/human/.test(String(p.ai_result));
    if (flagged && !/generated|heavy/i.test(declared)) {
      const caseNo = 'AIC-' + String(rows_('Releases').filter(r => r.ai_case).length + 1).padStart(4, '0');
      sh.getRange(row, col('ai_case')).setValue(caseNo);
      sh.getRange(row, col('admin_notes')).setValue(caseNo + ': AI FLAG (' + p.ai_score + ') but declared "' + declared + '". Waiting for the artist to dispute or declare. AI-generated = streaming only.');
      const email = v[i][h.indexOf('email')], title = v[i][h.indexOf('title')];
      if (email) try {
        MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', subject: 'AI check on "' + title + '" · case ' + caseNo,
          body: 'Hi,\n\nOur automatic check flagged "' + title + '" as possibly AI-generated. This is NOT a rejection: a robot can be wrong.\n\n' +
            'Case number: ' + caseNo + '\n\nYou have two options:\n' +
            '1. It is wrong: dispute it here and send proof: ' + SETTINGS.siteUrl + 'dispute.html?case=' + caseNo + '\n' +
            '2. It is AI-generated: reply to this email. AI-generated music can be released on streaming only (Bandcamp bans it).\n\n' +
            'We look at every dispute within 7 days. Your release date may move while we check.\n\nRetro Reverb Records' });
      } catch (e) { log_('ai flag email failed', String(e)); }
      notify_('AI flag: ' + v[i][h.indexOf('artist')] + ' – ' + v[i][h.indexOf('title')],
        'The robot check scored this release ' + p.ai_score + ' (' + p.ai_result + '), but the artist declared "' + declared + '".\n\n' +
        'Case ' + (sh.getRange(row, col('ai_case')).getValue() || '') + '. The artist has been emailed a dispute link. It is only a flag. Listen to it, or wait for their dispute. Heavily AI-generated music can go to streaming only (Bandcamp bans it).\n\n' + sheetUrl_());
    } else if (/sound|clipping|loud|quiet|silence/i.test(String(p.sound)) && String(p.sound) !== 'OK') {
      sh.getRange(row, col('admin_notes')).setValue('Sound check: ' + p.sound);
    }
    return text_('ok');
  }
  log_('ai-result: release not found', String(p.id));
  return text_('ok');
}

// ============================================================
// AI FALSE-DETECTION DISPUTES
// A flagged artist gets a case number (AIC-0001) and a link to dispute.html.
// Their proof (links + small files saved to Drive folder "RRR AI disputes") lands in
// the Disputes tab. You set status to "cleared" or "not cleared" and add a note,
// then RRR menu → Process AI disputes now (or wait for the daily run): the artist is emailed.
// ============================================================
function disputeFolder_() {
  const it = DriveApp.getFoldersByName('RRR AI disputes');
  return it.hasNext() ? it.next() : DriveApp.createFolder('RRR AI disputes');
}

function handleDispute_(p) {
  const caseNo = String(p.case || '').trim().toUpperCase();
  const rel = rows_('Releases').find(r => String(r.ai_case).toUpperCase() === caseNo);
  if (!rel) { log_('dispute refused: unknown case', caseNo); return text_('refused: we can\'t find that case number'); }
  if (String(p.member_id || '').trim().toUpperCase() !== String(rel.member_id).toUpperCase()) { log_('dispute refused: member mismatch', caseNo); return text_('refused: that case number belongs to a different member ID'); }
  const saved = [];
  for (let k = 1; k <= 3; k++) {
    const data = p['file' + k], name = p['file' + k + '_name'];
    if (!data) continue;
    try {
      const m = String(data).match(/^data:([^;]+);base64,(.*)$/);
      if (!m) continue;
      const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], caseNo + '-' + String(name || ('proof' + k)).replace(/[^\w.\- ]/g, '_').slice(0, 80));
      saved.push(disputeFolder_().createFile(blob).getUrl());
    } catch (e) { log_('dispute file failed', caseNo + ' ' + String(e)); }
  }
  append_('Disputes', { case: caseNo, created: new Date(), release_id: rel.release_id, member_id: rel.member_id, artist: rel.artist, email: rel.email,
    title: rel.title, reason: String(p.reason || '').slice(0, 3000), proof_types: [].concat(p.proof_types || []).join(', '),
    proof_links: String(p.proof_links || '').slice(0, 2000), files: saved.join('\n'), used_ai_tools: String(p.used_ai_tools || '').slice(0, 500), status: 'open' });
  notify_('AI dispute ' + caseNo + ': ' + rel.artist + ' – ' + rel.title,
    'Proof types: ' + [].concat(p.proof_types || []).join(', ') + '\nLinks: ' + (p.proof_links || '-') + '\nFiles: ' + (saved.join(', ') || '-') +
    '\nAI tools they say they used: ' + (p.used_ai_tools || '-') + '\n\nWhy they think it is wrong:\n' + (p.reason || '') +
    '\n\nDecide in the Disputes tab: status "cleared" or "not cleared", then RRR menu → Process AI disputes now.\n' + sheetUrl_());
  if (rel.email) try {
    MailApp.sendEmail({ to: rel.email, name: 'Retro Reverb Records', subject: 'We received your dispute · case ' + caseNo,
      body: 'Thanks. We received your dispute for "' + rel.title + '" (case ' + caseNo + ') on ' + new Date().toUTCString() + '.\n\nA person will review your proof within 7 days and email you the decision.\n\nRetro Reverb Records' });
  } catch (e) { log_('dispute ack failed', String(e)); }
  return text_('ok');
}

function processDisputes_() {
  const sh = sheet_('Disputes'), v = sh.getDataRange().getValues(), h = v[0];
  const c = k => h.indexOf(k);
  let n = 0;
  for (let i = 1; i < v.length; i++) {
    const st = String(v[i][c('status')]).trim().toLowerCase();
    if ((st !== 'cleared' && st !== 'not cleared') || v[i][c('notified')]) continue;
    const caseNo = v[i][c('case')], title = v[i][c('title')], email = v[i][c('email')], note = v[i][c('decision_notes')];
    const rsh = sheet_('Releases'), rv = rsh.getDataRange().getValues(), rh = rv[0];
    for (let j = 1; j < rv.length; j++) if (String(rv[j][rh.indexOf('ai_case')]) === String(caseNo)) {
      rsh.getRange(j + 1, rh.indexOf('ai_result') + 1).setValue(st === 'cleared' ? 'cleared by RRR (' + caseNo + ')' : 'AI confirmed (' + caseNo + '): streaming only');
    }
    if (email) MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', subject: 'Decision on case ' + caseNo + ': "' + title + '"',
      body: (st === 'cleared'
        ? 'Good news: we reviewed your proof and cleared "' + title + '". The AI flag is removed and your release carries on as booked.'
        : 'We reviewed your proof for "' + title + '" and could not clear the AI flag.\n\nYour options:\n- Release it on streaming only (the one fully safe route for AI-generated music), or\n- Withdraw the booking: the upload fee is refunded if we have not uploaded it yet.\n\nIf you have new proof, reply to this email within 14 days and we will look again.') +
        (note ? '\n\nNote from RRR: ' + note : '') + '\n\nRetro Reverb Records' });
    sh.getRange(i + 1, c('notified') + 1).setValue(new Date());
    n++;
  }
  return n;
}
// Proof files are deleted after 90 days (promised on the dispute page)
function cleanDisputeFiles_() {
  const it = DriveApp.getFoldersByName('RRR AI disputes'); if (!it.hasNext()) return;
  const files = it.next().getFiles(), cutoff = Date.now() - 90 * 86400000;
  while (files.hasNext()) { const f = files.next(); if (f.getDateCreated().getTime() < cutoff) f.setTrashed(true); }
}
function processDisputesNow() {
  const n = processDisputes_();
  SpreadsheetApp.getUi().alert(n ? n + ' dispute decision(s) sent.' : 'Nothing new. Set status to "cleared" or "not cleared" first.');
}

// ============================================================
// BOOKING SLOTS: releases take a slot when approval begins.
// The booking form asks ?slot=<kind>&date=YYYY-MM-DD for availability.
// ============================================================
// A day is taken by paid bookings once paid, and by free bookings (social posts) once requested
function holdsSlot_(r) {
  const st = String(r.status);
  if (/^confirmed/i.test(st) || (isReleaseBooking_(r.kind) && st === 'scheduling')) return true;
  return SETTINGS.paidKinds.indexOf(r.kind) < 0 && /^(requested|awaiting review|approved|scheduled|posted)/i.test(st);
}
function bookingSlotDates_(r) {
  return [...new Set([isoDate_(r.date), isoDate_(r.calendar_change_date)].filter(Boolean))];
}
function slotsTaken_(kind, iso) {
  return rows_('Bookings').filter(r => r.kind === kind && holdsSlot_(r) && bookingSlotDates_(r).includes(iso)).length;
}
function isoDate_(d) { if (!d) return ''; if (d instanceof Date) return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); return String(d).slice(0, 10); }
// Social posts: each platform + post type has its own daily limit
function channelsOf_(r) { try { return [].concat(JSON.parse(r.details || '{}').platform || []).map(String); } catch (e) { return []; } }
function channelFree_(ch, iso) {
  const cap = (SETTINGS.socialChannels[ch] || {}).perDay; if (!cap) return true;
  return rows_('Bookings').filter(r => r.kind === 'social-post' && holdsSlot_(r) && isoDate_(r.date) === iso && channelsOf_(r).indexOf(ch) >= 0).length < cap;
}
function nextFreeChannel_(ch, iso) { const d = new Date(iso + 'T12:00:00'); for (let i = 0; i < 366; i++) { const t = isoDate_(d); if (channelFree_(ch, t)) return t; d.setDate(d.getDate() + 1); } return ''; }
function channelInfo_(chs, iso) {
  iso = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { ok: false, error: 'bad date' };
  const list = String(chs || '').split(',').filter(c => SETTINGS.socialChannels[c]);
  const full = list.filter(c => !channelFree_(c, iso)).map(c => ({ ch: c, label: SETTINGS.socialChannels[c].label, next: nextFreeChannel_(c, iso) }));
  return { ok: true, free: !full.length, limited: true, full: full };
}
function slotFree_(kind, iso) { const cap = SETTINGS.slotsPerDay[kind]; return !cap || slotsTaken_(kind, iso) < cap; }
function nextFreeDate_(kind, iso) {
  const d = new Date(iso + 'T12:00:00');
  for (let i = 0; i < 366; i++) { const t = isoDate_(d); if (slotFree_(kind, t)) return t; d.setDate(d.getDate() + 1); }
  return '';
}
// Every date that is already full for this kind (for the booking calendar)
function slotsFull_(kind) {
  const cap = SETTINGS.slotsPerDay[kind] || 0, counts = {};
  if (!cap) return { ok: true, kind: kind, cap: 0, full: [] };
  rows_('Bookings').filter(r => r.kind === kind && holdsSlot_(r)).forEach(r => {
    bookingSlotDates_(r).forEach(date => { counts[date] = (counts[date] || 0) + 1; });
  });
  return { ok: true, kind: kind, cap: cap, full: Object.keys(counts).filter(d => counts[d] >= cap) };
}
function slotInfo_(kind, iso) {
  iso = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { ok: false, error: 'bad date' };
  if (!SETTINGS.slotsPerDay[kind]) return { ok: true, free: true, limited: false };
  const free = slotFree_(kind, iso);
  return { ok: true, free: free, limited: true, next: free ? iso : nextFreeDate_(kind, iso) };
}

function isReleaseBooking_(kind) {
  return kind === 'bandcamp-release' || kind === 'streaming-release';
}

function withBookingLock_(work) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try { return work(); }
  finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function releaseInReview_(b) {
  return ['awaiting approval', 'changes requested', 'scheduling'].includes(b.status);
}

function rewardReleaseAvailable_(member, excludeBookingId) {
  const used = rows_('Bookings').filter(b => b.member_id === member.member_id && b.booking_id !== excludeBookingId &&
    b.release_entitlement === 'reward' && (releaseInReview_(b) || b.calendar_event_id ||
      (b.status === 'cancelled' && Number(b.calendar_sequence) > 0))).length;
  return Number(member.free_release) > used;
}

function releasePrice_(format, memberId, founder) {
  if (!['single', 'ep', 'album'].includes(format)) return 0;
  // Keep in step with assets/config.js. Store the amount due when the request is made.
  if (!memberId) return PAYG_FEES_[format];
  return { single: 2, ep: 2.5, album: 3 }[format] - (founder ? 0.5 : 0);
}

function validBookingDate_(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const midnight = new Date(date + 'T00:00:00Z');
  return !isNaN(midnight) && midnight.toISOString().slice(0, 10) === date;
}

function releaseIntakeDetails_(kind, p, format) {
  const destination = p.destination;
  if (!['bandcamp', 'streaming', 'both'].includes(destination) ||
      kind !== (destination === 'streaming' ? 'streaming-release' : 'bandcamp-release')) {
    throw new Error('choose a valid release destination');
  }
  const bandcamp = destination !== 'streaming', streaming = destination !== 'bandcamp';
  if (!String(p.artist || '').trim() || !String(p.genre || '').trim() ||
      !String(p.copyright_owner || '').trim() || !/^\d{4}$/.test(String(p.copyright_year)) ||
      Number(p.copyright_year) < 1000 || !['yes', 'no'].includes(p.previously_released)) {
    throw new Error('complete the release details and copyright information');
  }
  if (!/^https?:\/\/[^\s/]+[^\s]*$/i.test(String(p.assets_link || '').trim())) {
    throw new Error('add a valid private review folder link');
  }
  const aiChoices = p.ai_declaration_version === '2' ? ['none', 'assisted', 'partial', 'heavy'] : ['none', 'partial', 'heavy'];
  if (!aiChoices.includes(p.ai_use) || p.collaborators_agreed !== 'yes' || p.start_now !== 'yes') {
    throw new Error('complete the release declarations');
  }
  if (bandcamp && (!['artist', 'rrr'].includes(p.upload_by) || p.agree !== 'on')) {
    throw new Error('complete the Bandcamp upload details');
  }
  if (streaming && (!['yes', 'no'].includes(p.artwork_logo) || p.streaming_agree !== 'on')) {
    throw new Error('complete the streaming upload details');
  }

  let tracks;
  try { tracks = JSON.parse(p.release_tracks); } catch (e) { throw new Error('enter a valid track list'); }
  if (!Array.isArray(tracks) || !tracks.length || tracks.length > 50) throw new Error('enter 1 to 50 tracks');
  const count = tracks.length;
  if ((format === 'single' && count !== 1) || (format === 'ep' && (count < 2 || count > 5)) ||
      (format === 'album' && count < 6)) throw new Error('choose a format that matches the number of tracks');

  const limits = { title: 160, version: 100, featured_artists: 200, contributors: 300,
    songwriters: 200, lyricists: 200, language: 80, explicit: 3, isrc: 24 };
  const details = Object.assign({}, p, { track_count: count });
  if (p.ai_declaration_version === '2') {
    const aiFields = { ai_tools: 300, ai_elements: 1000, ai_artist_work: 1000 };
    for (const [field, limit] of Object.entries(aiFields)) {
      if (p.ai_use === 'none') delete details[field];
      else {
        const value = String(p[field] || '').trim();
        if (!value || value.length > limit) throw new Error('complete the AI tools, generated elements and artist contribution fields');
        details[field] = value;
      }
    }
    const process = String(p.production_process || '').trim();
    if (process.length > 500) throw new Error('shorten the production process description');
    details.production_process = process;
  }

  details.release_tracks = tracks.map((track, index) => {
    if (!track || typeof track !== 'object' || !['yes', 'no'].includes(track.explicit) ||
        typeof track.title !== 'string' || !track.title.trim() ||
        typeof track.language !== 'string' || !track.language.trim()) {
      throw new Error('complete the title, language and explicit declaration for track ' + (index + 1));
    }
    const clean = { position: index + 1 };
    Object.keys(limits).forEach(key => {
      if (key === 'isrc' && p.previously_released !== 'yes') return;
      const value = track[key];
      if (value === undefined || value === '') return;
      if (typeof value !== 'string' || value.length > limits[key]) throw new Error('check track ' + (index + 1) + ' details');
      clean[key] = value.trim();
    });
    return clean;
  });
  if (p.previously_released !== 'yes') delete details.upc;
  if (destination === 'both') details.also_streaming = 'yes';
  else delete details.also_streaming;
  if (!bandcamp) ['bandcamp', 'bandcamp_tags', 'bandcamp_description', 'upload_by', 'listening_party'].forEach(key => delete details[key]);
  if (!streaming) ['artwork_logo', 'routenote_account', 'streaming_agree'].forEach(key => delete details[key]);
  return details;
}

function requestReleaseBooking_(kind, p) {
  const email = String(p.email || '').trim(), date = String(p.release_date || p.preferred_date || '');
  const format = String(p.format || '').trim().toLowerCase(), title = String(p.title || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !title || !validBookingDate_(date) ||
      date < isoDate_(new Date()) || !releasePrice_(format)) return text_('refused: check your email, title, format and preferred date');
  let intake = p;
  if (p.destination !== undefined || p.release_tracks !== undefined) {
    if (String(p.release_tracks || '').length > 45000) return text_('refused: shorten the track details');
    try { intake = releaseIntakeDetails_(kind, p, format); }
    catch (e) { return text_('refused: ' + e.message); }
  }
  const member = findRow_('Members', 'email', email);
  if (member && (!/^active/i.test(String(member.status)) || !inGoodStanding_(member))) {
    return text_('refused: booking requires an active membership in good standing');
  }
  if (intake !== p && !member && p.payg_terms !== 'yes') return text_('refused: accept the pay-as-you-go terms');
  const memberId = member ? member.member_id : '';
  const paid = !!p.booking_id && p.member_free !== 'yes' && p.free_release !== 'yes';
  const id = String(p.booking_id || ('BK-' + Utilities.getUuid().replace(/-/g, '').slice(0, 12))).toUpperCase();
  if (!/^BK-[A-Z0-9]{6,32}$/.test(id)) return text_('refused: invalid booking reference');
  const existing = findRow_('Bookings', 'booking_id', id);
  if (existing) {
    return text_(existing.kind === kind && existing.email === email && existing.title === title &&
      existing.format === format && isoDate_(existing.preferred_date) === date &&
      existing.release_entitlement === 'paid' && paid && existing.status === 'awaiting payment'
      ? 'ok' : 'refused: booking reference already in use');
  }

  let entitlement = 'paid';
  if (!paid) {
    if (member && p.member_free === 'yes' && memberReleaseFree_(member, kind, date)) entitlement = 'member';
    else if (member && p.free_release === 'yes' && rewardReleaseAvailable_(member)) entitlement = 'reward';
    else return text_('refused: this release is not included for that date. Check your membership allowance or rebook at the upload fee');
  }
  const details = JSON.stringify(intake);
  if (details.length > 45000) return text_('refused: shorten your submission notes');
  const demo = isDemo_(email);
  const booking = {
    created: new Date(), booking_id: id, kind: kind, member_id: memberId, artist: String(p.artist || ''),
    email: email, title: title, format: format, preferred_date: date, release_entitlement: entitlement,
    status: demo ? 'demo (not a real booking)' : paid ? 'awaiting payment' : 'awaiting approval',
    payment_status: demo ? 'demo' : paid ? 'unpaid' : 'included',
    expected_amount: paid ? releasePrice_(format, memberId, member && member.founder === 'yes') : 0,
    details: details
  };
  // Sheets interprets leading equals signs as formulas.
  const sheetText = value => value.startsWith('=') ? "'" + value : value;
  append_('Bookings', Object.assign({}, booking, { artist: sheetText(booking.artist), title: sheetText(title), email: sheetText(email) }));
  SpreadsheetApp.flush();
  if (!demo && !paid) notifyReleaseReceived_(booking);
  return text_('ok');
}

function notifyReleaseReceived_(b) {
  sendReleaseBookingEmail_(b, 'Release awaiting approval', 'We received your release request. Your preferred date is ' +
    isoDate_(b.preferred_date || b.date) + '. We will email you after review.');
  notify_('👉 Action: Review release booking ' + b.booking_id, 'Review the music and assets for "' + b.title +
    '" by ' + b.artist + ' in the Bookings tab.\n' + sheetUrl_());
}

function releaseCalendarAttachment_(booking, date) {
  const start = new Date(date + 'T00:00:00Z');
  const end = new Date(start.getTime() + 86400000);
  const compact = d => d.toISOString().slice(0, 10).replace(/-/g, '');
  const calendarText = value => String(value).replace(/\\/g, '\\\\')
    .replace(/\r?\n|\r/g, '\\n').replace(/[;,]/g, '\\$&');
  // Fold by UTF-8 byte length, keeping each Unicode character intact.
  const fold = line => {
    let bytes = 0, output = '';
    for (const char of line) {
      const value = char.codePointAt(0);
      const length = value < 128 ? 1 : value < 2048 ? 2 : value < 65536 ? 3 : 4;
      if (bytes + length > 75) { output += '\r\n '; bytes = 1; }
      output += char;
      bytes += length;
    }
    return output;
  };
  const stamp = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Retro Reverb Records//Release Booking//EN',
    'BEGIN:VEVENT', 'UID:' + booking.booking_id + '@retroreverbrecords.com', 'DTSTAMP:' + stamp,
    'SEQUENCE:' + (Number(booking.calendar_sequence) || 0),
    'DTSTART;VALUE=DATE:' + compact(start), 'DTEND;VALUE=DATE:' + compact(end),
    'SUMMARY:' + calendarText('RRR release: ' + booking.title), 'END:VEVENT', 'END:VCALENDAR'];
  return Utilities.newBlob(lines.map(fold).join('\r\n') + '\r\n', 'text/calendar', 'rrr-release.ics');
}

function sendReleaseBookingEmail_(b, subject, body, confirmedDate) {
  if (!b.email) return;
  try {
    const message = { to: b.email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail,
      subject: subject + ': "' + b.title + '" (' + b.booking_id + ')',
      body: body + '\n\nRetro Reverb Records' };
    if (confirmedDate) message.attachments = [releaseCalendarAttachment_(b, confirmedDate)];
    MailApp.sendEmail(message);
  } catch (e) { log_('release booking email failed', b.booking_id + ' ' + String(e)); }
}

// Update each transition in a single sheet write, preserving other cells and formulas.
function writeBookingTransition_(bookingId, patch) {
  const sh = sheet_('Bookings'), values = sh.getDataRange().getValues(), h = values.shift();
  const index = values.findIndex(row => String(row[h.indexOf('booking_id')]).toUpperCase() === bookingId);
  if (index < 0) throw new Error('Booking no longer exists');
  const range = sh.getRange(index + 2, 1, 1, h.length);
  const formulas = range.getFormulas()[0];
  const row = values[index].map((value, i) => {
    if (formulas[i] && !Object.prototype.hasOwnProperty.call(patch, h[i])) return formulas[i];
    const next = Object.prototype.hasOwnProperty.call(patch, h[i]) ? patch[h[i]] : value;
    return typeof next === 'string' && next.startsWith('=') ? "'" + next : next;
  });
  range.setValues([row]);
}

function recordReleasePayment_(b, p, raw) {
  const id = String(b.booking_id).toUpperCase(), txn = String(p.txn_id || '').trim();
  if (!/^[A-Za-z0-9_-]+$/.test(txn)) {
    log_('release payment missing valid transaction ID', id);
    return;
  }
  const prior = findRow_('Payments', 'txn_id', txn);
  const legacyPending = prior && !prior.booking_id && prior.payment_status === 'Pending' &&
    String(prior.raw).toUpperCase().split('&').includes('CUSTOM=' + id);
  if (prior && ((!legacyPending && prior.booking_id !== id) ||
      (prior.booking_outcome && prior.booking_outcome !== 'pending'))) return;
  if (prior && p.payment_status === 'Pending') return;
  if (!prior) {
    append_('Payments', { received: new Date(), txn_type: p.txn_type, payment_status: p.payment_status,
      amount: p.mc_gross, currency: p.mc_currency, item_name: p.item_name, payer_email: p.payer_email,
      member_id: b.member_id, txn_id: txn, booking_id: id, raw: raw.slice(0, 2000),
      booking_outcome: p.payment_status === 'Pending' ? 'pending' : '' });
    SpreadsheetApp.flush();
  }

  if (p.payment_status !== 'Completed') return;
  const member = b.member_id && findRow_('Members', 'member_id', b.member_id);
  const expected = Number(b.expected_amount || releasePrice_(String(b.format).toLowerCase(), b.member_id, member && member.founder === 'yes'));
  const amount = Number(p.mc_gross);
  let outcome;
  if (b.txn_id === txn) outcome = 'accepted'; // Resume after a successful booking write.
  else if (b.txn_id) outcome = 'duplicate payment';
  else if (b.status !== 'awaiting payment' || (b.release_entitlement && b.release_entitlement !== 'paid')) outcome = 'payment for inactive booking';
  else if (!(expected > 0) || p.mc_currency !== 'EUR' || !/^\d+(\.\d{1,2})?$/.test(String(p.mc_gross)) || !Number.isFinite(amount)) outcome = 'payment needs verification';
  else if (Math.round(amount * 100) < Math.round(expected * 100)) outcome = 'underpaid';
  else outcome = 'accepted';

  if (outcome === 'accepted' && b.txn_id !== txn) {
    const patch = { status: 'awaiting approval', payment_status: 'paid', paid_amount: amount, txn_id: txn,
      expected_amount: expected, release_entitlement: 'paid', preferred_date: b.preferred_date || isoDate_(b.date), date: '' };
    writeBookingTransition_(id, patch);
    Object.assign(b, patch);
    SpreadsheetApp.flush();
  } else if (b.status === 'awaiting payment' && ['underpaid', 'payment needs verification'].includes(outcome)) {
    writeBookingTransition_(id, { payment_status: outcome });
  }
  updateRow_('Payments', 'txn_id', txn, { payment_status: p.payment_status, amount: p.mc_gross,
    currency: p.mc_currency, raw: raw.slice(0, 2000), booking_id: id, booking_outcome: outcome });
  SpreadsheetApp.flush();
  if (outcome === 'accepted') notifyReleaseReceived_(b);
  else notify_('👉 Action: ' + outcome + ' for ' + id, 'PayPal transaction ' + txn + ' · ' + p.mc_gross + ' ' + p.mc_currency +
    ' · expected EUR ' + expected + '. Check the Payments and Bookings tabs.\n' + sheetUrl_());
}

function releaseCalendarMarker_(bookingId, purpose) {
  return bookingId ? '\nRRR booking ' + bookingId + ' / ' + purpose + '\n' : '';
}

function releaseCalendarEvent_(calendar, bookingId, purpose, date, create) {
  if (bookingId) {
    const marker = releaseCalendarMarker_(bookingId, purpose);
    const existing = calendar.getEventsForDay(date).find(event => event.getDescription().includes(marker));
    if (existing) return existing;
  }
  return create();
}

function processBookedReleaseDecision() {
  const ui = SpreadsheetApp.getUi(), selected = ss_().getActiveRange();
  if (!selected || selected.getSheet().getName() !== 'Bookings' || selected.getRow() < 2 || selected.getNumRows() !== 1) {
    ui.alert('Select one release row in the Bookings tab.');
    return;
  }
  const sh = sheet_('Bookings'), headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const id = String(sh.getRange(selected.getRow(), headers.indexOf('booking_id') + 1).getValue()).toUpperCase();
  if (!id) { ui.alert('This row has no booking reference.'); return; }
  const result = withBookingLock_(() => decideBookedRelease_(id));
  ui.alert(result);
}

function releaseNoticeText_(booking, date) {
  return String(booking.artist || 'A new artist').slice(0, 60) + ' releases "' +
    String(booking.title).slice(0, 80) + '" on Retro Reverb Records on ' + date + ' 🎶';
}

function scheduleBookedRelease_(booking, details, date) {
  const id = booking.booking_id, eventIds = [];
  const main = addToCalendar_(booking.kind, Object.assign({}, details, booking), date, id, eventIds);
  if (booking.member_id && booking.kind === 'bandcamp-release' && String(details.listening_party) === 'yes') {
    const calendar = getCalendar_(), start = new Date(date + 'T19:00:00Z');
    const party = releaseCalendarEvent_(calendar, id, 'listening party', start, () => calendar.createEvent(
      'Listening party: ' + booking.artist + ' – ' + booking.title, start, new Date(start.getTime() + 3600000),
      { description: 'Set it up in Bandcamp and adjust the placeholder time.' + releaseCalendarMarker_(id, 'listening party') }));
    eventIds.push(party.getId());
  }
  return { main, eventIds };
}

function bookingDateAvailable_(booking, date) {
  const others = rows_('Bookings').filter(r => r.booking_id !== booking.booking_id && holdsSlot_(r));
  const cap = SETTINGS.slotsPerDay[booking.kind];
  if (cap && others.filter(r => r.kind === booking.kind && bookingSlotDates_(r).includes(date)).length >= cap) return false;
  const weekly = SETTINGS.maxReleasesPerWeek;
  return !weekly || others.filter(r => isReleaseBooking_(r.kind) &&
    bookingSlotDates_(r).some(day => weekKey_(day) === weekKey_(date))).length < weekly;
}

function changeReleaseCalendar_(booking, action) {
  const id = booking.booking_id, oldDate = isoDate_(booking.date);
  let priorIds, change;
  try {
    priorIds = JSON.parse(booking.calendar_event_ids || '[]');
    change = JSON.parse(booking.calendar_change || 'null');
  } catch (e) { return 'Repair the saved calendar references before making this change.'; }
  if (!Array.isArray(priorIds) || !priorIds.includes(booking.calendar_event_id) || !booking.calendar_event_id) {
    return 'This older booking needs a manual calendar change.';
  }
  if (change && change.action !== action) return 'Finish the saved calendar change first.';
  if (!change) {
    if (oldDate < isoDate_(new Date()) || /^y/i.test(String(booking.uploaded))) {
      return 'Handle past or already uploaded releases manually.';
    }
    const date = action === 'reschedule' ? isoDate_(booking.approval_date) : '';
    if (action === 'reschedule') {
      if (!validBookingDate_(date) || date <= isoDate_(new Date()) || date === oldDate) {
        return 'Enter a different future approval_date.';
      }
      if (!bookingDateAvailable_(booking, date)) return 'That date or week is full.';
      if (booking.release_entitlement === 'member' &&
          !memberReleaseFree_(findRow_('Members', 'member_id', booking.member_id), booking.kind, date, id)) {
        return 'The member allowance is unavailable for that date.';
      }
    }
    change = { action, date };
  }

  // Only remove events recorded by this booking and carrying its exact marker.
  const calendar = getCalendar_(), marker = '\nRRR booking ' + id + ' / ';
  const previous = priorIds.map(eventId => calendar.getEventById(eventId)).filter(Boolean);
  if (previous.some(event => !String(event.getDescription()).includes(marker))) {
    return 'A calendar marker changed. Review those events manually.';
  }
  let next;
  if (action === 'reschedule') {
    let details;
    try { details = JSON.parse(booking.details || '{}'); } catch (e) { return 'Repair the booking details before rescheduling.'; }
    if (!booking.calendar_change) {
      writeBookingTransition_(id, { calendar_change: JSON.stringify(change), calendar_change_date: change.date });
      SpreadsheetApp.flush();
    }
    next = scheduleBookedRelease_(booking, details, change.date);
  } else if (!booking.calendar_change) {
    writeBookingTransition_(id, { calendar_change: JSON.stringify(change) });
    SpreadsheetApp.flush();
  }

  // Matching by ID prevents removing replacement events, including on a retry.
  previous.forEach(event => {
    if (!next || !next.eventIds.includes(event.getId())) event.deleteEvent();
  });
  const sequence = (Number(booking.calendar_sequence) || 0) + 1;
  writeBookingTransition_(id, { calendar_change: '', calendar_change_date: '', calendar_sequence: sequence,
    release_decision: '', date: next ? change.date : '', status: next ? booking.status : 'cancelled',
    calendar_event_id: next ? next.main : '', calendar_event_ids: next ? JSON.stringify(next.eventIds) : '' });
  SpreadsheetApp.flush();
  if (!booking.member_id) {
    const text = next ? releaseNoticeText_(booking, change.date) : 'Release cancelled: "' + String(booking.title).slice(0, 100) + '"';
    updateRow_('Notices', 'booking_id', id, { text, public: next ? 'yes' : 'no' });
    try { discordNotice_('release', '', text, 'See what\'s on', 'news.html'); }
    catch (e) { log_('release calendar notice failed', id); }
  }
  const note = booking.decision_note ? '\n\n' + booking.decision_note : '';
  if (next) {
    sendReleaseBookingEmail_(Object.assign({}, booking, { calendar_sequence: sequence }), 'Release rescheduled',
      'Your release date moved from ' + oldDate + ' to ' + change.date + '. Use the attached calendar file to update your copy.' + note, change.date);
    return 'Release rescheduled for ' + change.date + '.';
  }
  sendReleaseBookingEmail_(booking, 'Release cancelled', 'Your release planned for ' + oldDate +
    ' has been cancelled. Remove it from your personal calendar if you imported it.' + note);
  return booking.payment_status === 'paid' ? 'Release cancelled. Review the payment separately.' : 'Release cancelled.';
}

function decideBookedRelease_(id) {
  const b = findRow_('Bookings', 'booking_id', id);
  if (!b || !isReleaseBooking_(b.kind)) return 'This release is not awaiting a decision.';
  const action = String(b.release_decision).trim().toLowerCase();
  if (/^confirmed/i.test(String(b.status)) && ['reschedule', 'cancel'].includes(action)) return changeReleaseCalendar_(b, action);
  if (!releaseInReview_(b)) return 'This release is not awaiting a decision.';
  if (b.status === 'scheduling' && action !== 'approve') return 'Resume the saved approval before making further changes.';
  if (action === 'decline' || action === 'request changes') {
    const status = action === 'decline' ? 'declined' : 'changes requested';
    if (b.status === status) {
      writeBookingTransition_(id, { release_decision: '' });
      return 'The change request was already recorded.';
    }
    writeBookingTransition_(id, { status: status, release_decision: '' });
    SpreadsheetApp.flush();
    sendReleaseBookingEmail_(b, 'Release ' + status, (action === 'decline' ? 'RRR declined your release request.' :
      'RRR needs changes before it can approve your release. Please reply with your updated material.') +
      (b.decision_note ? '\n\n' + b.decision_note : '') +
      (action === 'decline' && b.payment_status === 'paid' ? '\n\nRRR will follow up about your payment.' : ''));
    return status === 'declined' && b.payment_status === 'paid' ? 'Release declined. Review the payment separately.' : 'Release ' + status + '.';
  }
  if (action !== 'approve') return 'Enter approve, request changes, or decline in release_decision.';
  const date = b.status === 'scheduling' ? isoDate_(b.date) : isoDate_(b.approval_date || b.preferred_date);
  if (b.status !== 'scheduling') {
    if (!validBookingDate_(date) || date < isoDate_(new Date())) return 'Set approval_date to a valid release date.';
    if (!bookingDateAvailable_(b, date)) return 'That date or week is full. Set a different approval_date.';
    const member = b.member_id && findRow_('Members', 'member_id', b.member_id);
    const eligible = b.release_entitlement === 'paid' ? b.payment_status === 'paid' && !!b.txn_id :
      b.release_entitlement === 'member' ? memberReleaseFree_(member, b.kind, date, id) :
      b.release_entitlement === 'reward' && member && /^active/i.test(String(member.status)) &&
        inGoodStanding_(member) && rewardReleaseAvailable_(member, id);
    if (!eligible) return 'Verify payment or membership entitlement before approving.';
  }
  let details;
  try { details = JSON.parse(b.details || '{}'); } catch (e) { return 'Repair the booking details before approving.'; }
  if (b.status !== 'scheduling') {
    writeBookingTransition_(id, { status: 'scheduling', date: date });
    SpreadsheetApp.flush();
  }
  const scheduled = scheduleBookedRelease_(b, details, date);
  writeBookingTransition_(id, { status: b.release_entitlement === 'member' ? 'confirmed (member release)' :
    b.release_entitlement === 'reward' ? 'confirmed (free release – Black Belt)' : 'confirmed',
    calendar_event_id: scheduled.main, calendar_event_ids: JSON.stringify(scheduled.eventIds), release_decision: '' });
  SpreadsheetApp.flush();

  // External notifications have no idempotency key. Finalize first so a retry cannot resend them.
  sendReleaseBookingEmail_(b, 'Release approved', 'Your confirmed release date is ' + date +
    '. Add the attached calendar file if you want to save the date.\n\nChecklist and asset deadlines: ' + SETTINGS.siteUrl + 'release-policy.html', date);
  if (b.member_id) {
    award_(b.member_id, 'firstRelease');
    addPoints_(b.member_id, POINTS.releaseBooked, 'Release booked: ' + b.title, 'releaseBooked');
  } else {
    notice_('release', '', releaseNoticeText_(b, date), 'See what\'s on', 'news.html', id);
    notify_('Pay-as-you-go release approved: ' + b.title, 'Booking ' + id + ' · ' + date +
      '\nArrange label delivery, Spotify pitch where applicable, one label social post and a Discord announcement. Consider it for The Bandcamp Hour.\n' + sheetUrl_());
  }
  return 'Release approved for ' + date + '.';
}

function confirmBooking_(bookingId, amount, txnId) {
  const sh = sheet_('Bookings'), v = sh.getDataRange().getValues(), h = v[0];
  const c = k => h.indexOf(k);
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][c('booking_id')]).toUpperCase() !== bookingId) continue;
    const row = i + 1, status = String(v[i][c('status')]);
    if (/^confirmed/i.test(status)) return;          // already done (PayPal can repeat)
    const kind = v[i][c('kind')];
    if (isReleaseBooking_(kind)) return; // Release payments and approval have their own transitions.
    const p = JSON.parse(v[i][c('details')] || '{}');
    const demo = txnId === 'DEMO';
    let date = isoDate_(v[i][c('date')]), moved = '';
    if (date && !demo && !slotFree_(kind, date)) { const nd = nextFreeDate_(kind, date); moved = date; date = nd; sh.getRange(row, c('date') + 1).setValue(date); }
    const eventId = date && !demo ? addToCalendar_(kind, Object.assign({}, p, { title: v[i][c('title')], artist: v[i][c('artist')] }), date) : '';
    sh.getRange(row, c('status') + 1).setValue(demo ? 'demo (not a real booking)' : moved ? 'confirmed (moved from ' + moved + ')' : 'confirmed');
    sh.getRange(row, c('calendar_event_id') + 1).setValue(eventId);
    sh.getRange(row, c('paid_amount') + 1).setValue(amount || '');
    sh.getRange(row, c('txn_id') + 1).setValue(txnId || '');
    const memberId = v[i][c('member_id')], title = v[i][c('title')];
    if (memberId) {
      if (kind === 'youtube-upload') { award_(memberId, 'firstVideo'); addPoints_(memberId, POINTS.videoBooked, 'YouTube upload booked: ' + title, 'videoBooked'); }
      if (kind === 'youtube-upload' && !demo) notice_('premiere', memberId, v[i][c('artist')] + ' premieres "' + title + '" on the RRR YouTube channel on ' + date + ' 🎬', 'Subscribe so you don\'t miss it', 'https://www.youtube.com/@RetroReverbRecords?sub_confirmation=1');
    }
    const email = v[i][c('email')];
    if (email) try {
      MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', subject: (demo ? '[DEMO] ' : '') + 'Booking confirmed: "' + title + '" on ' + date + ' (' + bookingId + ')',
        body: (demo ? 'DEMO BOOKING: no payment taken and no real date reserved. This is what a member sees after paying.\n\n' : '') + 'Payment received, thank you. Your booking is confirmed.\n\nBooking: ' + bookingId + '\nWhat: ' + kind.replace('-', ' ') + '\nTitle: ' + title + '\nDate: ' + date +
          (moved ? '\n\nSomeone paid for ' + moved + ' just before you, so your booking moved to the next free day, ' + date + '. If that doesn\'t work for you, reply to this email and we\'ll move it or refund you.' : '') +
          '\n\nYour checklist and deadlines: ' + SETTINGS.siteUrl + 'release-policy.html\nBandcamp assets: at least ' + SETTINGS.bandcampAssetsDays + ' days before. Streaming assets: at least ' + SETTINGS.streamingAssetsDays + ' days before.\n\nRetro Reverb Records' });
    } catch (e) { log_('booking confirm email failed', String(e)); }
    if (SETTINGS.instantInfoEmails) notify_('Booking PAID + confirmed: ' + kind + ' – ' + v[i][c('artist')] + ' – ' + title + ' – ' + date + (moved ? ' (moved from ' + moved + ')' : ''), 'Booking ' + bookingId + '\n' + sheetUrl_());
    return;
  }
  log_('payment for unknown booking', bookingId);
  notify_('Payment for an unknown booking: ' + bookingId, 'Check PayPal and the Bookings tab.\n' + sheetUrl_());
}

// Unpaid bookings don't hold anything; they're marked expired after 7 days
function expireUnpaidBookings_() {
  const sh = sheet_('Bookings'), v = sh.getDataRange().getValues(), h = v[0], cutoff = Date.now() - 7 * 86400000;
  for (let i = 1; i < v.length; i++) if (v[i][h.indexOf('status')] === 'awaiting payment' && new Date(v[i][h.indexOf('created')]).getTime() < cutoff)
    sh.getRange(i + 1, h.indexOf('status') + 1).setValue('expired (not paid)');
}

// Sheet menu so you don't have to wait for the daily run
function onOpen() {
  SpreadsheetApp.getUi().createMenu('RRR')
    .addItem('Give approved points now', 'approveClaimsNow')
    .addItem('Process selected booking decision', 'processBookedReleaseDecision')
    .addItem('Process release decisions now', 'processReleasesNow')
    .addItem('Apply suspensions and removals now', 'processStandingNow')
    .addItem('Process AI disputes now', 'processDisputesNow')
    .addItem('Confirm Bandcamp links now', 'processLinksNow')
    .addItem('Make a member an Administrator or Ambassador', 'makeAdmin')
    .addItem('Connect Discord (paste the webhook link)', 'setDiscordWebhook')
    .addItem('Curator payouts list (RRR Submit)', 'curatorPayouts')
    .addSeparator()
    .addItem('🔴 Bandcamp Hour: I\'m live now', 'goLiveNow')
    .addItem('New code word (show, event or mission)', 'makeCodeWord')
    .addItem('Bandcamp Hour: show ended', 'showEndedNow')
    .addSeparator()
    .addItem('Remove demo test data', 'removeDemoData')
    .addToUi();
  try { applyValidations_(); } catch (e) {}
}
function approveClaimsNow() {
  const n = approveClaims();
  SpreadsheetApp.getUi().alert(n ? 'Done: points given for ' + n + ' claim(s). Members were emailed.' : 'No new approved claims. Type yes in the "approved" column first.');
}

// Card / wallet payments made through PayPal checkout on the site (one-off fees)
function handleCardPayment_(p) {
  append_('Payments', { received: new Date(), txn_type: 'checkout', payment_status: p.status || 'COMPLETED', amount: p.amount, currency: 'EUR',
    item_name: p.item, payer_email: p.payer_email || '', member_id: p.custom || '', txn_id: p.order_id || '', subscr_id: '', raw: 'from website – check in PayPal' });
  if (SETTINGS.instantInfoEmails) notify_('RRR one-off payment – ' + (p.amount || '') + ' EUR – ' + (p.item || ''), 'Order ' + (p.order_id || '') + '\nCheck it in PayPal.\n\n' + sheetUrl_());
  return text_('ok');
}

// ============================================================
// MONTHLY NEWSLETTER (fully automatic)
// Content: releases last month, coming next month, top social posts, new members, playlist.
// ============================================================
function setting_(key, fallback) {
  const r = findRow_('Settings', 'key', key);
  return r && r.value !== '' ? r.value : fallback;
}
// 'm2026-09' (the m stops Sheets turning it into a date)
function monthKey_(d) { return 'm' + Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM'); }

function buildNewsletter_(forDate) {
  const start = new Date(forDate.getFullYear(), forDate.getMonth() - 1, 1);
  const end = new Date(forDate.getFullYear(), forDate.getMonth(), 1);
  const nextEnd = new Date(forDate.getFullYear(), forDate.getMonth() + 1, 1);
  const inRange = (d, a, b) => { const x = new Date(d); return x >= a && x < b; };
  const monthName = Utilities.formatDate(start, Session.getScriptTimeZone(), 'MMMM yyyy');
  const releases = rows_('Bookings').filter(r => /release/.test(r.kind) && r.date && inRange(r.date, start, end) && /^confirmed/i.test(String(r.status)));
  const upcoming = rows_('Bookings').filter(r => /release/.test(r.kind) && r.date && inRange(r.date, end, nextEnd) && /^confirmed/i.test(String(r.status)));
  const posts = topPosts_(start, end);
  const newMembers = rows_('Members').filter(r => r.created && inRange(r.created, start, end) && /active/.test(r.status) && !/demo/.test(r.status) && r.type === 'artist');
  const press = rows_('Press').filter(r => String(r.approved).toLowerCase() === 'yes' && inRange(r.created, start, end));
  const li = (arr, f) => arr.length ? '<ul>' + arr.map(x => '<li>' + f(x) + '</li>').join('') + '</ul>' : '<p style="color:#A99FCB">Nothing this month.</p>';
  const h = (t) => '<h2 style="font-family:Arial Black,Arial;color:#FF2FA8;text-transform:uppercase;letter-spacing:1px;font-size:18px;margin:28px 0 8px">' + t + '</h2>';
  const html =
    '<div style="background:#07061A;color:#F3EEFF;font-family:Arial,sans-serif;padding:28px;max-width:620px;margin:auto">' +
    '<p style="color:#3FD0FF;font-size:12px;letter-spacing:2px">RETRO REVERB RECORDS · ' + monthName.toUpperCase() + '</p>' +
    '<h1 style="font-family:Arial Black,Arial;font-size:26px;margin:4px 0 16px">This month in the RRR community</h1>' +
    h('Released last month') + li(releases, r => '<b>' + r.artist + '</b> – ' + r.title + ' <span style="color:#A99FCB">(' + (r.format || '') + ')</span>') +
    h('Top social posts') + li(posts, p => '<a style="color:#3FD0FF" href="' + p.link + '">' + (p.caption || 'Post') + '</a> <span style="color:#A99FCB">' + p.score + ' interactions</span>') +
    h('Coming next month') + li(upcoming, r => '<b>' + r.artist + '</b> – ' + r.title + ' · ' + Utilities.formatDate(new Date(r.date), Session.getScriptTimeZone(), 'd MMM')) +
    (() => { // Artist highlights: most Bandcamp copies sold last month
      const tally = {}; rows_('Sales').filter(r => r.member_id && inRange(r.date, start, end)).forEach(r => { tally[r.artist] = (tally[r.artist] || 0) + (Number(r.qty) || 1); });
      const top = Object.keys(tally).sort((a, b) => tally[b] - tally[a]).slice(0, 3);
      return top.length ? h('Artist highlights') + '<p>🏆 <b>Artist of the month: ' + top[0] + '</b>. Thank you to everyone who picked up their music.</p>' + (top.length > 1 ? li(top.slice(1), a => a + ' – also flying off the shelves on Bandcamp') : '') : '';
    })() +
    (press.length ? h('In the press') + li(press, p => '<a style="color:#3FD0FF" href="' + p.url + '">' + p.artist + ' in ' + p.outlet + '</a>') : '') +
    (newMembers.length ? h('Welcome to the roster') + li(newMembers, m => m.artist || m.name) : '') +
    h('Listen') + '<p><a style="color:#3FD0FF" href="' + SETTINGS.spotifyPlaylist + '">The RRR playlist on Spotify</a> · <a style="color:#3FD0FF" href="https://retroreverbrecords.bandcamp.com/">RRR on Bandcamp</a></p>' +
    '<p style="margin-top:28px"><a href="' + SETTINGS.siteUrl + '" style="background:#FF2FA8;color:#fff;padding:12px 18px;text-decoration:none;font-weight:bold">Visit RRR</a></p>' +
    '<p style="color:#A99FCB;font-size:11px;margin-top:28px">You get this because you signed up on the RRR website. {{UNSUB}}</p></div>';
  return { subject: 'RRR ' + monthName + ': new releases, top posts and what\'s next', html: html, month: monthKey_(start) };
}

// Top posts: from Instagram (if connected) plus any views/likes you type in the Posts tab
function topPosts_(start, end) {
  const out = [];
  const tok = PropertiesService.getScriptProperties().getProperty('IG_ACCESS_TOKEN');
  const igUser = PropertiesService.getScriptProperties().getProperty('IG_USER_ID');
  if (tok && igUser) {
    try {
      const res = UrlFetchApp.fetch('https://graph.facebook.com/v19.0/' + igUser + '/media?fields=caption,permalink,timestamp,like_count,comments_count&limit=50&access_token=' + tok, { muteHttpExceptions: true });
      const data = JSON.parse(res.getContentText()).data || [];
      data.filter(m => { const t = new Date(m.timestamp); return t >= start && t < end; })
        .forEach(m => out.push({ link: m.permalink, caption: String(m.caption || '').split('\n')[0].slice(0, 80), score: (m.like_count || 0) + (m.comments_count || 0) }));
    } catch (err) { log_('instagram', String(err)); }
  }
  rows_('Posts').filter(r => r.link && r.date && new Date(r.date) >= start && new Date(r.date) < end && (Number(r.likes) || Number(r.views)))
    .forEach(r => out.push({ link: r.link, caption: r.caption || r.platform, score: (Number(r.likes) || 0) + (Number(r.views) || 0) }));
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

// Runs every day from daily(): preview on the 28th, queue on the 1st, send in batches
function newsletterTick_() {
  const mode = String(setting_('newsletter_mode', SETTINGS.newsletterMode)).toLowerCase();
  if (mode === 'off') return;
  const today = new Date();
  if (today.getDate() === 28) {
    const nextFirst = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const n = buildNewsletter_(nextFirst);
    MailApp.sendEmail({ to: SETTINGS.ownerEmail, subject: 'PREVIEW – ' + n.subject + (mode === 'auto' ? ' (sends automatically on the 1st)' : ''),
      htmlBody: n.html.replace('{{UNSUB}}', '') + '<p>To stop this month\'s send, set newsletter_mode to "preview" in the Settings tab before the 1st.</p>' });
  }
  if (mode === 'auto' && today.getDate() === 1) {
    const n = buildNewsletter_(today);
    if (!findRow_('Newsletter', 'month', n.month)) {
      const subs = rows_('Subscribers').filter(r => r.status === 'subscribed');
      subs.forEach(r => append_('Queue', { email: r.email, month: n.month, sent: '' }));
      append_('Newsletter', { month: n.month, created: new Date(), subject: n.subject, sent_to: 0, queued: subs.length, status: 'sending' });
    }
  }
  sendQueued_();
}
function sendQueued_() {
  const sh = sheet_('Queue'), v = sh.getDataRange().getValues();
  let budget = Math.min(SETTINGS.dailySendLimit, MailApp.getRemainingDailyQuota() - 5);
  const cache = {};
  for (let i = 1; i < v.length && budget > 0; i++) {
    if (v[i][2]) continue;
    const email = v[i][0], month = v[i][1];
    const sub = findRow_('Subscribers', 'email', email);
    if (!sub || sub.status !== 'subscribed') { sh.getRange(i + 1, 3).setValue('skipped'); continue; }
    if (!cache[month]) { const [y, m] = String(month).slice(1).split('-').map(Number); cache[month] = buildNewsletter_(new Date(y, m, 1)); }
    const n = cache[month];
    const unsub = ScriptApp.getService().getUrl() + '?unsubscribe=' + encodeURIComponent(sub.token);
    MailApp.sendEmail({ to: email, subject: n.subject, name: 'Retro Reverb Records',
      htmlBody: n.html.replace('{{UNSUB}}', '<a style="color:#A99FCB" href="' + unsub + '">Unsubscribe</a>') });
    sh.getRange(i + 1, 3).setValue(new Date());
    budget--;
  }
}


// ============================================================
// DEMO / WALKTHROUGH ACCOUNTS
// Sign up on the site with retroreverbrecords+demo1@gmail.com (any word after +).
// Gmail delivers those emails to you. Remove everything they made with:
// RRR menu → Remove demo test data.
// ============================================================
function removeDemoData() {
  const ids = rows_('Members').filter(m => isDemo_(m.email)).map(m => String(m.member_id).toUpperCase());
  const tabs = ['Members', 'Bookings', 'Releases', 'Claims', 'Achievements', 'Posts', 'Agreements', 'Withdrawals', 'Disputes', 'Feedback', 'Links', 'Submissions', 'Reviews', 'PointsLog'];
  let removed = 0;
  tabs.forEach(name => {
    const sh = ss_().getSheetByName(name); if (!sh) return;
    const v = sh.getDataRange().getValues(), h = v[0], ei = h.indexOf('email'), mi = h.indexOf('member_id');
    for (let i = v.length - 1; i >= 1; i--) {
      const hit = (ei >= 0 && isDemo_(v[i][ei])) || (mi >= 0 && ids.indexOf(String(v[i][mi]).toUpperCase()) >= 0);
      if (hit) { sh.deleteRow(i + 1); removed++; }
    }
  });
  log_('demo data removed', removed + ' rows, members ' + ids.join(', '));
  try { SpreadsheetApp.getUi().alert('Removed ' + removed + ' demo rows (' + (ids.join(', ') || 'no demo members') + ').'); } catch (e) {}
  return removed;
}


// ============================================================
// BANDCAMP LINKING (placeholder password or invite)
// 1. Artist asks on the website (no password ever typed on the site).
// 2. Password linking: we email them a one-off placeholder password to set on Bandcamp,
//    plus a "Done, I've set it" button. Invite: we tell them to watch for Bandcamp's invite.
// 3. When they press Done you get an email with their page and the placeholder password:
//    Bandcamp → Add → Existing Artist → password option.
// 4. Set status to "linked" in the Links tab (or for invites when they accept).
//    Daily, or RRR menu → Confirm Bandcamp links now: Members updated, placeholder deleted,
//    artist emailed "Linked ✓ – change your password now".
// ============================================================
function placeholderPassword_() {
  const a = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const part = n => Array.from({ length: n }, () => a[Math.floor(Math.random() * a.length)]).join('');
  return 'RRR-' + part(5) + '-' + part(5) + '-' + part(4) + '!';
}
function linkStatus_(memberId) {
  const r = rows_('Links').filter(x => String(x.member_id).toUpperCase() === String(memberId).toUpperCase() && x.status !== 'cancelled').pop();
  return r ? { status: r.status, method: r.method } : null;
}
function handleLinkRequest_(p) {
  const id = String(p.member_id || '').trim().toUpperCase();
  const m = findRow_('Members', 'member_id', id);
  if (!m || m.type !== 'artist' || !inGoodStanding_(m)) { log_('link request refused', id); return text_(!m ? 'refused: we can\'t find that member ID' : m.type !== 'artist' ? 'refused: linking is for artist members' : 'refused: linking is paused while your membership is not in good standing'); }
  if (/^y/i.test(String(m.bandcamp_linked))) return text_('ok');
  const method = p.method === 'invite' ? 'invite' : 'password';
  // Owner rule (22 Oct 2026): Bandcamp accounts are linked only once the artist has a confirmed RRR Bandcamp release.
  if (!hasConfirmedBandcampRelease_(id)) {
    const sh0 = sheet_('Links'), v0 = sh0.getDataRange().getValues(), h0 = v0[0];
    for (let i = 1; i < v0.length; i++) if (String(v0[i][h0.indexOf('member_id')]).toUpperCase() === id && /requested|ready|waiting/.test(v0[i][h0.indexOf('status')])) sh0.getRange(i + 1, h0.indexOf('status') + 1).setValue('cancelled');
    append_('Links', { created: new Date(), member_id: id, artist: m.artist || m.name, email: m.email, bandcamp_url: String(p.bandcamp_url || m.bandcamp || '').trim(), method: method, status: 'waiting for release' });
    try { MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: 'Linking your Bandcamp to RRR: we\'ll do it with your first release',
      body: 'Hi ' + (m.name || '') + ',\n\nThanks! We link your Bandcamp to the RRR label when your first RRR Bandcamp release is confirmed, so there\'s nothing to do right now.\n\nBook your release here: ' + SETTINGS.siteUrl + 'book.html\nAs soon as it\'s confirmed, we\'ll send you the next step (' + (method === 'invite' ? 'a Bandcamp invite to accept' : 'a placeholder password') + ').\n\nRetro Reverb Records' }); } catch (e) {}
    return text_('ok');
  }
  return startLink_(m, method, p.bandcamp_url);
}
function hasConfirmedBandcampRelease_(id) {
  return rows_('Bookings').some(b => String(b.member_id).toUpperCase() === String(id).toUpperCase() && b.kind === 'bandcamp-release' && /confirmed/i.test(String(b.status)));
}
// Sends the actual linking step (placeholder password email, or tells the owner to send a Bandcamp invite)
function startLink_(m, method, bandcampUrl) {
  const id = String(m.member_id).toUpperCase(), p = { bandcamp_url: bandcampUrl || m.bandcamp || '' };
  const token = Utilities.getUuid().replace(/-/g, '');
  const pw = method === 'password' ? placeholderPassword_() : '';
  // one open request per member
  const sh = sheet_('Links'), v = sh.getDataRange().getValues(), h = v[0];
  for (let i = 1; i < v.length; i++) if (String(v[i][h.indexOf('member_id')]).toUpperCase() === id && /requested|ready|waiting/.test(v[i][h.indexOf('status')])) {
    sh.getRange(i + 1, h.indexOf('status') + 1).setValue('cancelled'); sh.getRange(i + 1, h.indexOf('temp_password') + 1).setValue('');
  }
  append_('Links', { created: new Date(), member_id: id, artist: m.artist || m.name, email: m.email, bandcamp_url: String(p.bandcamp_url || m.bandcamp || '').trim(),
    method: method, temp_password: pw, token: token, status: 'requested' });
  const u = SETTINGS.siteUrl, done = u + 'linked.html?t=' + token;
  const wrap = inner => '<div style="font:15px/1.55 Arial,sans-serif;color:#222;max-width:560px">' + inner + '<p>Questions? Just reply to this email.</p><p>Retro Reverb Records<br><span style="color:#888">Welcome to the family</span></p></div>';
  const html = method === 'password' ? wrap(
    '<p>Hi ' + (m.name || '') + ',</p><p>Here is your <b>placeholder password</b> for linking your Bandcamp to RRR. It was made just for you and is only used for a few minutes.</p>' +
    '<p style="font:700 20px Courier New,monospace;background:#f4f1fb;border:2px dashed #FF2FA8;padding:12px 14px;border-radius:8px;text-align:center">' + pw + '</p>' +
    '<ol><li>On Bandcamp, go to <b>Settings → Account</b> (bandcamp.com/settings) and change your password to the placeholder above.</li>' +
    '<li>Press this button: <a href="' + done + '" style="display:inline-block;background:#FF2FA8;color:#fff;text-decoration:none;font-weight:700;font-size:13px;padding:6px 12px;border-radius:6px">Done, I\'ve set it</a></li>' +
    '<li>We link your page, usually within a few hours, and email you <b>"Linked ✓"</b>.</li>' +
    '<li>Then <b>change your password straight away</b> to a new private one. Your page stays linked.</li></ol>' +
    '<p style="background:#f7f7f9;padding:10px 12px;border-radius:8px;font-size:13px;color:#555"><b>What linking changes:</b> only your RRR releases. Your other releases, collaborators, other labels and your payment settings stay yours and untouched. Sales of your RRR releases are paid on to you in full every month. We only use this placeholder to link your page. RRR never asks for your real password.</p>')
    : wrap('<p>Hi ' + (m.name || '') + ',</p><p>Thanks! We\'ll send you a <b>Bandcamp invite</b> from the Retro Reverb Records label within a day. Look for an email from Bandcamp and press <b>accept</b>. That\'s it.</p>' +
      '<p style="background:#f7f7f9;padding:10px 12px;border-radius:8px;font-size:13px;color:#555">With an invite RRR can only add releases to your page. If you\'d like full promotion support and stats later, you can switch to password linking from your dashboard.</p>');
  try { MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: method === 'password' ? 'Your placeholder password for linking Bandcamp to RRR' : 'Linking your Bandcamp to RRR: watch for our invite', htmlBody: html }); } catch (e) { log_('link email failed', String(e)); }
  if (method === 'invite') notify_('👉 Action: Send ' + (m.artist || m.name) + ' a Bandcamp invite (their release is confirmed)',
    'WHAT TO DO: on Bandcamp, go to your label → Add artist → Existing artist → Request access, and enter their page:\n' + (p.bandcamp_url || m.bandcamp || '?') +
    '\n\nWhen they accept, open the Links tab and set their status to "linked". That\'s all.\n' + sheetUrl_());
  return text_('ok');
}
function linkReady_(token, asJson) {
  const sh = sheet_('Links'), v = sh.getDataRange().getValues(), h = v[0];
  const page = (title, body) => asJson ? json_({ ok: true, title: title, body: body }) : HtmlService.createHtmlOutput('<div style="font:16px/1.6 Arial,sans-serif;max-width:520px;margin:40px auto;padding:24px;background:#07061A;color:#F3EEFF;border-radius:14px;text-align:center"><h2 style="color:#FF2FA8">' + title + '</h2><p>' + body + '</p><p><a style="color:#3FD0FF" href="' + SETTINGS.siteUrl + '">Back to Retro Reverb Records</a></p></div>').setTitle('RRR · Bandcamp linking');
  for (let i = 1; i < v.length; i++) {
    if (v[i][h.indexOf('token')] !== token) continue;
    const st = v[i][h.indexOf('status')];
    if (st === 'linked') return page('Already linked ✓', 'Your Bandcamp is linked. Remember to change your password.');
    if (st === 'cancelled' || !v[i][h.indexOf('temp_password')]) return page('This link has expired', 'Please request linking again from your dashboard.');
    if (st !== 'ready') {
      sh.getRange(i + 1, h.indexOf('status') + 1).setValue('ready'); sh.getRange(i + 1, h.indexOf('ready_at') + 1).setValue(new Date());
      notify_('🔗 Link Bandcamp NOW: ' + v[i][h.indexOf('artist')] + ' (' + v[i][h.indexOf('member_id')] + ')',
        'They have set the placeholder password.\n\nTheir Bandcamp: ' + v[i][h.indexOf('bandcamp_url')] + '\nPlaceholder password: ' + v[i][h.indexOf('temp_password')] +
        '\n\nBandcamp → Add → Existing Artist → link with password. Then set status to "linked" in the Links tab. That is all: the artist is emailed straight away to change their password, and the placeholder is deleted.\n' + sheetUrl_());
    }
    return page('Thanks! 🎉', 'We\'ve been told you\'ve set the placeholder password. We\'ll link your page soon and email you <b>"Linked ✓"</b>. Then change your password to a new private one.');
  }
  return page('Link not found', 'Please request linking again from your dashboard.');
}
function processLinks_() {
  const sh = sheet_('Links'), v = sh.getDataRange().getValues(), h = v[0], c = k => h.indexOf(k);
  let n = 0;
  for (let i = 1; i < v.length; i++) {
    const row = i + 1, st = v[i][c('status')];
    // placeholders never sit around: expire unused requests after 7 days
    if (/requested|ready/.test(st) && Date.now() - new Date(v[i][c('created')]).getTime() > 7 * 86400000) { sh.getRange(row, c('status') + 1).setValue('cancelled'); sh.getRange(row, c('temp_password') + 1).setValue(''); continue; }
    if (st === 'waiting for release') {
      if (hasConfirmedBandcampRelease_(v[i][c('member_id')])) { const mm = findRow_('Members', 'member_id', String(v[i][c('member_id')])); if (mm) { sh.getRange(row, c('status') + 1).setValue('cancelled'); startLink_(mm, v[i][c('method')] || 'invite', v[i][c('bandcamp_url')]); } }
      continue;
    }
    if (st !== 'linked' || v[i][c('notified')]) continue;
    const id = v[i][c('member_id')], method = v[i][c('method')];
    updateRow_('Members', 'member_id', id, { bandcamp_linked: 'yes', link_method: method });
    sh.getRange(row, c('temp_password') + 1).setValue('');
    sh.getRange(row, c('linked_at') + 1).setValue(new Date());
    sh.getRange(row, c('notified') + 1).setValue(new Date());
    try { MailApp.sendEmail({ to: v[i][c('email')], name: 'Retro Reverb Records', subject: 'Linked ✓ Your Bandcamp is now linked to RRR',
      htmlBody: '<div style="font:15px/1.55 Arial,sans-serif;color:#222;max-width:560px"><p>Great news: your Bandcamp is now linked to the Retro Reverb Records label. 🎉</p>' +
        (method === 'password' ? '<p style="background:#fff3c4;padding:12px;border-radius:8px"><b>Change your Bandcamp password now</b> to a new private one (bandcamp.com/settings). Your page stays linked.</p>' : '') +
        '<p>You now get <b>free Bandcamp VIP</b>, and you can book Bandcamp releases and submit releases for an RRR series.</p><p><a href="' + SETTINGS.siteUrl + 'member.html?id=' + id + '">Open your dashboard</a> · <a href="' + SETTINGS.siteUrl + 'book.html">Book a release</a></p><p>Retro Reverb Records<br><span style="color:#888">Welcome to the family</span></p></div>' }); n++; } catch (e) { log_('linked email failed', String(e)); }
  }
  return n;
}
function processLinksNow() {
  const n = processLinks_();
  try { SpreadsheetApp.getUi().alert(n + ' artist(s) told they are linked.'); } catch (e) {}
}


// ============================================================
// YOUR UPLOAD JOBS: morning alert (email + optional phone push)
// RouteNote must be uploaded SETTINGS.streamingUploadDays before release; Bandcamp (when RRR uploads) on release day.
// Type yes in the Bookings "uploaded" column when done and the alerts stop.
// ============================================================
function uploadJobs_() {
  const today = isoDate_(new Date()), plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDate_(d); };
  const jobs = [];
  rows_('Bookings').forEach(r => {
    if (!/^confirmed/i.test(String(r.status)) || /^y/i.test(String(r.uploaded)) || !r.date) return;
    const rel = isoDate_(r.date); if (rel < today) return;
    let p = {}; try { p = JSON.parse(r.details || '{}'); } catch (e) {}
    const at = (n) => { const d = new Date(rel + 'T12:00:00'); d.setDate(d.getDate() - n); return isoDate_(d); };
    if (r.kind === 'streaming-release' || p.also_streaming) jobs.push({ what: 'RouteNote', due: at(SETTINGS.streamingUploadDays), rel: rel, r: r, assets: p.assets_link || p.assets || '' });
    if (r.kind === 'bandcamp-release' && p.upload_by === 'rrr') jobs.push({ what: 'Bandcamp', due: rel, rel: rel, r: r, assets: p.assets_link || '' });
  });
  const line = j => '• ' + j.what + ': ' + j.r.artist + ' – ' + j.r.title + ' (release ' + j.rel + ')' + (j.assets ? '\n   files: ' + j.assets : '\n   files: not sent yet – chase the artist');
  return {
    overdue: jobs.filter(j => j.due < today),
    today: jobs.filter(j => j.due === today),
    soon: jobs.filter(j => j.due > today && j.due <= plus(3)),
    line: line
  };
}
function phonePush_(title, body) {
  if (!SETTINGS.ntfyTopic) return;
  try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(SETTINGS.ntfyTopic), { method: 'post', payload: body, headers: { Title: title, Priority: 'high', Tags: 'rotating_light' }, muteHttpExceptions: true }); } catch (e) { log_('ntfy failed', String(e)); }
}
function morningJobs_() {
  const j = uploadJobs_();
  if (!j.overdue.length && !j.today.length && !j.soon.length) return;
  const n = j.overdue.length + j.today.length;
  const subject = (n ? '⚠ ' + n + ' upload' + (n > 1 ? 's' : '') + ' due TODAY' : 'Uploads coming up') + ' – RRR jobs';
  const body = (j.overdue.length ? 'OVERDUE (push through today or the streaming date slips):\n' + j.overdue.map(j.line).join('\n') + '\n\n' : '') +
    (j.today.length ? 'DUE TODAY:\n' + j.today.map(j.line).join('\n') + '\n\n' : '') +
    (j.soon.length ? 'Next 3 days:\n' + j.soon.map(x => j.line(x) + ' – due ' + x.due).join('\n') + '\n\n' : '') +
    'When done, type yes in the Bookings "uploaded" column.\n' + sheetUrl_();
  notify_(subject, body);
  if (n) phonePush_(subject, [].concat(j.overdue, j.today).map(x => x.what + ': ' + x.r.artist + ' – ' + x.r.title).join('\n'));
}


// ============================================================
// ADMINISTRATORS (moderators): free black-belt account + moderation page
// They can warn, suspend or remove members (with a reason, logged, you're emailed every time).
// They can't edit the website, prices, money or the sheet. Only you have full access.
// RRR menu → Make a member an Administrator (after they've signed up themselves).
// ============================================================
function makeAdmin() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Make a member an Administrator or Ambassador', 'Their member ID (e.g. RRR-7KX2P). They must have signed up first.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const id = String(r.getResponseText() || '').trim().toUpperCase();
  const m = findRow_('Members', 'member_id', id);
  if (!m) { ui.alert('No member with ID ' + id); return; }
  const t = ui.prompt('Badge on their profile', 'Type Administrator or Ambassador (same moderation rights either way).', ui.ButtonSet.OK_CANCEL);
  if (t.getSelectedButton() !== ui.Button.OK) return;
  const badge = /^amb/i.test(String(t.getResponseText()).trim()) ? 'Ambassador' : 'Administrator';
  const key = Utilities.getUuid().replace(/-/g, '');
  updateRow_('Members', 'member_id', id, { role: 'Administrator', admin_key: key, status: 'active (honorary)', plan: 'honorary', standing: 'good' });
  award_(id, 'joined');
  if (!rows_('Achievements').some(x => x.member_id === id && /^(Administrator|Ambassador)$/.test(x.achievement))) {
    recalcPoints_(id);
    const now = Number((findRow_('Members', 'member_id', id) || {}).points) || 0;
    append_('Achievements', { member_id: id, achievement: badge, earned_on: new Date(), points: Math.max(0, 2000 - now), note: badge + ': black belt starting rank' });
    recalcPoints_(id);
  }
  const u = SETTINGS.siteUrl, mod = u + 'mod.html?k=' + key;
  try { MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: 'You\'re an RRR ' + badge + (badge === 'Ambassador' ? ' 🌟' : ' 🛡'),
    htmlBody: '<div style="font:15px/1.55 Arial,sans-serif;color:#222;max-width:560px"><p>Hi ' + (m.name || '') + ',</p><p>You\'re now an <b>RRR ' + badge + '</b> with moderation rights, a black belt and a free (honorary) membership. Welcome to the team!</p>' +
      '<p><b>Your private moderation page</b> (bookmark it, don\'t share it):<br><a href="' + mod + '">' + mod + '</a></p>' +
      '<p>From there you can give a warning, suspend or remove a member, always with a reason. Every action is logged and Cybertronix is told. Members get an email with the reason and how to appeal.</p>' +
      '<p>Follow the <a href="' + u + 'code-of-conduct.html#enforcement">Code of Conduct steps</a>: friendly word → warning → suspension → removal. Zero-tolerance cases can go straight to removal.</p>' +
      '<p>Your dashboard: <a href="' + u + 'member.html?id=' + id + '">' + u + 'member.html?id=' + id + '</a></p><p>Retro Reverb Records<br><span style="color:#888">Welcome to the family</span></p></div>' }); } catch (e) { log_('admin email failed', String(e)); }
  ui.alert(id + ' is now an RRR ' + badge + ' with moderation rights (black belt, honorary). Their moderation link was emailed to ' + m.email + '.\n\nAlso give them the Moderator role on Discord.');
}
function adminByKey_(key) {
  if (!key || String(key).length < 20) return null;
  return rows_('Members').find(m => m.admin_key && m.admin_key === key && /administrator|owner/i.test(String(m.role)) && inGoodStanding_(m)) || null;
}
function modList_(key) {
  const a = adminByKey_(key); if (!a) return json_({ ok: false, error: 'not allowed' });
  const members = rows_('Members').filter(m => !isDemo_(m.email) || /demo/.test(String(m.status))).map(m => ({ id: m.member_id, name: m.name, artist: m.artist, type: m.type, status: m.status,
    standing: standing_(m), since: m.created, role: m.role || '', protected: m.member_id === 'RRR-00001' || /administrator/i.test(String(m.role)) }));
  const log = rows_('ModLog').slice(-30).reverse();
  return json_({ ok: true, admin: { id: a.member_id, name: a.artist || a.name }, members: members, log: log });
}
function handleModAction_(p) {
  const a = adminByKey_(p.key); if (!a) { log_('mod action refused (bad key)', JSON.stringify(p).slice(0, 300)); return text_('refused: this moderation link is not allowed'); }
  const id = String(p.member_id || '').toUpperCase(), action = String(p.standing || ''), reason = String(p.reason || '').trim().slice(0, 1000);
  if (['good', 'warning', 'suspended', 'removed'].indexOf(action) < 0 || reason.length < 5) return text_('ok');
  const m = findRow_('Members', 'member_id', id);
  if (!m || id === 'RRR-00001' || /administrator/i.test(String(m.role))) { log_('mod action refused (protected)', id); return text_('refused: that member is protected'); }
  updateRow_('Members', 'member_id', id, { standing: action, admin_notes: (m.admin_notes ? m.admin_notes + ' | ' : '') + new Date().toISOString().slice(0, 10) + ' ' + action + ' by ' + (a.artist || a.name) + ': ' + reason });
  append_('ModLog', { when: new Date(), admin_id: a.member_id, admin_name: a.artist || a.name, member_id: id, member_name: m.artist || m.name, action: action, reason: reason });
  if (action === 'suspended' || action === 'removed') processStanding_();
  const words = { good: 'Your RRR membership is back in good standing.', warning: 'This is a formal warning about your behaviour in the RRR community.', suspended: 'Your RRR membership is suspended for up to 30 days. Bookings, claims, submissions and stats are paused, and your membership fee is paused too.', removed: 'Your RRR membership has been ended and you have been removed from the community.' };
  if (m.email) try { MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail, subject: 'About your RRR membership',
    body: 'Hi ' + (m.name || '') + ',\n\n' + words[action] + '\n\nReason: ' + reason + '\n\nOur Code of Conduct: ' + SETTINGS.siteUrl + 'code-of-conduct.html' + (action !== 'good' ? '\n\nIf you think this is wrong, reply to this email within 14 days to appeal. A different person will look at it.' : '') + '\n\nRetro Reverb Records' }); } catch (e) { log_('mod email failed', String(e)); }
  notify_('Moderation: ' + (a.artist || a.name) + ' set ' + (m.artist || m.name) + ' (' + id + ') to ' + action.toUpperCase(), 'Reason: ' + reason + '\n\nUndo: set standing back in the Members tab.\n' + sheetUrl_());
  return text_('ok');
}

// ============================================================
// OWNER HQ: private numbers for the owner only (hq.html?k=<owner key>)
// ============================================================
function ownerStats_(key) {
  const a = adminByKey_(key);
  if (!a || !/owner/i.test(String(a.role)) || a.member_id !== 'RRR-00001') return json_({ ok: false, error: 'not allowed' });
  const now = Date.now(), day = 86400000, t = d => { const x = new Date(d).getTime(); return isNaN(x) ? 0 : x; };
  const all = rows_('Members').filter(m => m.member_id);
  const real = all.filter(m => !isDemo_(m.email) && m.member_id !== 'RRR-00001');
  const st = m => String(m.status || '').toLowerCase(), pl = m => String(m.plan || '').toLowerCase();
  const isActive = m => /^active/.test(st(m)) || /^cancelled/.test(st(m));
  const isPaused = m => /supporter|pause/.test(pl(m)) || /supporter|pause/.test(st(m));
  const active = real.filter(m => isActive(m) && standing_(m) !== 'removed');
  const count = (arr, f) => arr.filter(f).length;
  const fee = m => isPaused(m) ? (m.type === 'artist' ? 1 : 0.5) : (/honorary/.test(pl(m)) ? 0 : (m.type === 'artist' ? 2 : 1));
  const mrr = active.reduce((s, m) => s + fee(m), 0);
  const belts = {}; real.forEach(m => { const r = rankFor_(Number(m.points) || 0).name.replace(/ belt.*| · .*/, '').replace(/^Black$/, '1st Dan'); belts[r] = (belts[r] || 0) + 1; });
  const books = rows_('Bookings').filter(b => b.kind && !isDemo_(b.email));
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const paidThisMonth = books.filter(b => Number(b.paid_amount) > 0 && t(b.created) >= monthStart.getTime());
  const upcoming = books.filter(b => /confirmed|paid|requested|booked/i.test(String(b.status)) && t(b.date) >= now - day && t(b.date) <= now + 30 * day)
    .sort((x, y) => t(x.date) - t(y.date)).slice(0, 12).map(b => ({ date: b.date, kind: b.kind, artist: b.artist, title: b.title, status: b.status, uploaded: b.uploaded }));
  const pay = rows_('Payments').filter(p => t(p.received) >= monthStart.getTime() && /completed/i.test(String(p.payment_status)));
  const pend = (tab, f) => { try { return rows_(tab).filter(f).length; } catch (e) { return 0; } };
  const out = {
    ok: true, updated: new Date(),
    members: { total: real.length, active: active.length, artists: count(active, m => m.type === 'artist'), fans: count(active, m => m.type !== 'artist'),
      paused: count(active, isPaused), pendingPayment: count(real, m => /pending|awaiting/.test(st(m))),
      paymentProblems: count(real, m => /locked|failed|archived/.test(st(m))), cancelled: count(real, m => /^cancelled|^ended/.test(st(m))),
      new7: count(real, m => t(m.created) > now - 7 * day), new30: count(real, m => t(m.created) > now - 30 * day),
      linked: count(real, m => m.type === 'artist' && /^yes/i.test(String(m.bandcamp_linked))),
      warned: count(real, m => standing_(m) === 'warning'), suspended: count(real, m => standing_(m) === 'suspended'), removed: count(real, m => standing_(m) === 'removed'),
      demo: count(all, m => isDemo_(m.email)) },
    money: { monthlyMembership: Math.round(mrr * 100) / 100, paymentsThisMonth: pay.length,
      receivedThisMonth: Math.round(pay.reduce((s, p) => s + (Number(p.amount) || 0), 0) * 100) / 100,
      bookingsPaidThisMonth: paidThisMonth.length },
    belts: belts,
    todo: { releasesToReview: pend('Releases', r => /pending review/i.test(String(r.affiliation))), claimsToCheck: pend('Claims', r => !String(r.approved).trim()),
      linksWaiting: pend('Links', r => /requested|ready/.test(String(r.status))), disputesOpen: pend('Disputes', r => /open|new/i.test(String(r.status))),
      feedbackNew: pend('Feedback', r => /new/i.test(String(r.status))), pressToApprove: pend('Press', r => !String(r.approved).trim()),
      withdrawals: pend('Withdrawals', r => !String(r.refund_status).trim()), awaitingPayment: count(books, b => /awaiting payment/i.test(String(b.status))) },
    newsletter: pend('Subscribers', r => /subscribed/i.test(String(r.status)) && !/unsub/i.test(String(r.status))),
    upcoming: upcoming,
    latest: real.slice().sort((x, y) => t(y.created) - t(x.created)).slice(0, 8).map(m => ({ id: m.member_id, name: m.artist || m.name, type: m.type, status: m.status, since: m.created, points: Number(m.points) || 0 }))
  };
  try { out.submit = { submissions30: rows_('Submissions').filter(r => t(r.created) > now - 30 * day && !isDemo_(r.email)).length, curators: rows_('Curators').filter(r => /active|approved/i.test(String(r.status))).length }; } catch (e) {}
  return json_(out);
}

// ============================================================
// THE BANDCAMP HOUR: live on the website
// The website asks ?live=1. Every 5 minutes checkLive() looks at the RRR YouTube "live" page.
// No OBS changes needed: going live on YouTube is enough.
// ============================================================
function liveState_() {
  let st = {}; try { st = JSON.parse(PropertiesService.getScriptProperties().getProperty('LIVE_STATE') || '{}'); } catch (e) {}
  // A manual "I'm live" lasts at most 4 hours if you forget to end it
  if (st.live && st.manual && Date.now() - new Date(st.since).getTime() > 4 * 3600000) st = { live: false };
  return { ok: true, live: !!st.live, videoId: st.videoId || '', title: st.title || SETTINGS.liveShow.name, since: st.since || '',
    youtube: st.videoId ? 'https://www.youtube.com/watch?v=' + st.videoId : SETTINGS.liveShow.youtubeLivePage, mixcloud: SETTINGS.liveShow.mixcloud,
    onair: showsOnAir_() };
}
function saveLive_(st) { PropertiesService.getScriptProperties().setProperty('LIVE_STATE', JSON.stringify(st)); }
// ---------- TEAM WELCOME ALERTS (Cole, 3 Nov 2026) ----------
// Every time a new member is active (paid) or a new promoter is approved, the welcome team
// (Settings tab key "welcome_team_emails", comma separated; default Eden) gets a short email
// so they can say hello. Only public info is sent: no email addresses or postal addresses.
// Runs every 5 minutes from checkLive. The first run only remembers who is already there.
function teamJoinAlerts_() {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty('TEAM_ALERTED');
  const seen = raw ? JSON.parse(raw) : null;
  const known = {}; (seen || []).forEach(k => known[k] = 1);
  const fresh = [];
  rows_('Members').forEach(m => {
    const st = String(m.status || '');
    if (!/^active/i.test(st) || /owner|honorary|demo/i.test(st) || !m.member_id) return;
    const k = 'M:' + m.member_id; if (!known[k]) fresh.push({ k: k, kind: 'member', r: m });
  });
  try { rows_('Curators').forEach(c => {
    if (String(c.status) !== 'active' || !c.curator_id || c.curator_id === 'CUR-001') return;
    const k = 'C:' + c.curator_id; if (!known[k]) fresh.push({ k: k, kind: 'promoter', r: c });
  }); } catch (e) {}
  if (!seen) { props.setProperty('TEAM_ALERTED', JSON.stringify(fresh.map(f => f.k))); return; } // first run: no emails
  if (!fresh.length) return;
  const to = String(setting_('welcome_team_emails', 'edenfuture@outlook.com')).split(/[,;\s]+/).filter(x => /@/.test(x));
  fresh.forEach(f => {
    const r = f.r; let subject, body;
    if (f.kind === 'member') {
      const isA = String(r.type) === 'artist', who = r.artist || r.name || 'A new member';
      const ig = cleanHandle_(r.instagram);
      subject = '👋 New RRR ' + (isA ? 'artist' : 'fan') + ': ' + who;
      body = 'Hi,\n\n' + who + ' just joined Retro Reverb Records as ' + (isA ? 'an artist' : 'a fan') + '. Please give them a warm welcome!\n\n' +
        'Name: ' + who + (r.country ? '\nCountry: ' + r.country : '') + '\nInstagram: ' + (ig ? '@' + ig + ' (https://instagram.com/' + ig + ')' : 'not given') +
        (r.bandcamp ? '\nBandcamp: ' + r.bandcamp : '') + '\n\nThanks,\nRetro Reverb Records\n\n(You get this every time someone joins. Cole set this up.)';
    } else {
      subject = '👋 New RRR promoter: ' + (r.name || 'new promoter');
      body = 'Hi,\n\n' + (r.name || 'A new promoter') + ' just joined RRR Submit as a promoter (' + (r.type || '') + '). Please give them a warm welcome!\n\n' +
        'Name: ' + (r.name || '') + (r.genres ? '\nGenres: ' + r.genres : '') + (r.link ? '\nLink: ' + r.link : '') +
        '\n\nThanks,\nRetro Reverb Records\n\n(You get this every time a promoter joins. Cole set this up.)';
    }
    let ok = true;
    to.forEach(addr => { try { MailApp.sendEmail({ to: addr, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail, subject: subject, body: body }); } catch (e) { ok = false; log_('team join alert email failed', addr + ' ' + String(e)); } });
    if (ok) known[f.k] = 1;
  });
  props.setProperty('TEAM_ALERTED', JSON.stringify(Object.keys(known)));
}

function checkLive() {
  try { teamJoinAlerts_(); } catch (e) { log_('team join alert failed', String(e)); }
  labelRrrMail_();
  let old = {}; try { old = JSON.parse(PropertiesService.getScriptProperties().getProperty('LIVE_STATE') || '{}'); } catch (e) {}
  if (old.manual && old.live && Date.now() - new Date(old.since).getTime() < 4 * 3600000) return; // you said you're live: trust that
  let live = false, videoId = '', title = '';
  try {
    const res = UrlFetchApp.fetch(SETTINGS.liveShow.youtubeLivePage, { muteHttpExceptions: true, followRedirects: true,
      headers: { 'Accept-Language': 'en-GB,en;q=0.9', 'Cookie': 'CONSENT=YES+1; SOCS=CAI' } });
    const html = res.getContentText();
    // Live = the /live page opens a video (not the channel page) and YouTube marks it as live now
    const v = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/);
    videoId = v ? v[1] : '';
    live = !!videoId && (/"isLiveNow":\s*true/.test(html) || /"isLive":\s*true/.test(html));
    const t = html.match(/<meta (?:property|name)="og:title" content="([^"]*)"/); title = t ? t[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"') : '';
  } catch (e) { log_('live check failed', String(e)); return; }
  if (live && !old.live) {
    saveLive_({ live: true, videoId: videoId, title: title || SETTINGS.liveShow.name, since: new Date().toISOString(), manual: false });
    log_('live', 'The Bandcamp Hour went live: ' + videoId);
    showStarted_();
  } else if (!live && old.live && !old.manual) {
    saveLive_({ live: false, lastVideoId: old.videoId || '', endedAt: new Date().toISOString() });
    log_('live', 'The Bandcamp Hour ended');
  } else if (live && videoId && old.videoId !== videoId) {
    old.videoId = videoId; saveLive_(old);
  }
}
function goLiveNow() {
  saveLive_({ live: true, videoId: '', title: SETTINGS.liveShow.name, since: new Date().toISOString(), manual: true });
  checkLiveVideo_();
  showStarted_();
  try { SpreadsheetApp.getUi().alert('The website now shows "LIVE" with links to YouTube and Mixcloud. It switches off by itself after 4 hours, or use RRR → Bandcamp Hour: show ended.'); } catch (e) {}
}
function checkLiveVideo_() { // fill in the video for a manual "I'm live", if YouTube already shows it
  try { const html = UrlFetchApp.fetch(SETTINGS.liveShow.youtubeLivePage, { muteHttpExceptions: true, headers: { 'Cookie': 'CONSENT=YES+1; SOCS=CAI' } }).getContentText();
    const v = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/);
    if (v && /"isLiveNow":\s*true/.test(html)) { const st = JSON.parse(PropertiesService.getScriptProperties().getProperty('LIVE_STATE') || '{}'); st.videoId = v[1]; saveLive_(st); } } catch (e) {}
}
function showEndedNow() {
  saveLive_({ live: false, endedAt: new Date().toISOString() });
  try { SpreadsheetApp.getUi().alert('The LIVE banner is off.'); } catch (e) {}
}

// When the show starts: a fresh code word for the live chat, a Notice Board post, and the code sent to you (email + phone push)
function showStarted_() {
  const today = new Date().toDateString();
  if (rows_('Codes').some(c => c.action === 'live' && new Date(c.created).toDateString() === today)) return;
  const code = newCode_('live', 'Came to ' + SETTINGS.liveShow.name + ' live');
  notice_('live', '', SETTINGS.liveShow.name + ' is LIVE now 🔴', 'Watch, chat and catch the code word', 'live.html');
  const msg = 'Tonight\'s code word: ' + code + '\n\nSay it on air or pin it in the chat. Members enter it on the Levels page within ' + POINT_RULES.codeHours + ' hours for +' + ACTIVITY.live.pts + ' points.';
  notify_('🔴 You\'re live. Code word: ' + code, msg);
  phonePush_('Code word: ' + code, msg);
}


// ============================================================
// BANDCAMP PAYOUTS
// Fans pay RRR's PayPal. On the 30th (last day of February) the owner gets a report of every member's unpaid
// Bandcamp sales up to the end of the previous month (the month's wait lets refunds and reversals show up first).
// Each artist gets their sales minus Bandcamp's standard share and PayPal's payment fee; RRR takes nothing and
// covers the PayPal Payouts fee. Amounts under the minimum carry over. One approve click sends the money
// (PayPal Payouts API if Script Properties PAYPAL_CLIENT_ID / PAYPAL_SECRET are set, otherwise a pay-by-hand list).
// ============================================================
function setSetting_(key, value) {
  if (findRow_('Settings', 'key', key)) updateRow_('Settings', 'key', key, { value: value });
  else append_('Settings', { key: key, value: value });
}
function moneyFmt_(n, c) { const s = { EUR: '€', GBP: '£', USD: '$' }[c] || ((c || '') + ' '); return s + (Math.round(n * 100) / 100).toFixed(2); }
function periodName_(period) { const [y, m] = String(period).replace(/^m/, '').split('-').map(Number); return Utilities.formatDate(new Date(y, m - 1, 1), Session.getScriptTimeZone(), 'MMMM yyyy'); }
function payoutDayToday_(now) {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return now.getDate() === Math.min(SETTINGS.payouts.day, last);
}
function payoutTick_(force) {
  const now = new Date();
  if (!force && !payoutDayToday_(now)) return;
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const period = Utilities.formatDate(prev, Session.getScriptTimeZone(), 'yyyy-MM');
  if (!force && setting_('payout_run_' + period, '')) return;
  buildPayouts_(period, new Date(now.getFullYear(), now.getMonth(), 1));
}
// Run from the editor to build this month's report now (testing, or if the 30th was missed)
function runPayoutReportNow() { payoutTick_(true); }

// Real PayPal fee rate on Bandcamp sales, per currency, from the PayPal messages RRR received (fee ÷ amount)
function bandcampFeeRates_() {
  const since = new Date(Date.now() - 100 * 86400000), acc = {};
  rows_('Payments').filter(r => new Date(r.received) >= since && /bandcamp/i.test(String(r.payer_email) + ' ' + String(r.raw))).forEach(r => {
    const raw = String(r.raw || ''), get = k => { const m = raw.match(new RegExp('(?:^|&)' + k + '=([^&]*)')); return m ? Number(decodeURIComponent(m[1].replace(/\+/g, ' '))) : NaN; };
    const gross = get('mc_gross'), fee = get('mc_fee'), cur = r.currency || '';
    if (!(gross > 0) || !(fee >= 0)) return;
    acc[cur] = acc[cur] || { gross: 0, fee: 0 }; acc[cur].gross += gross; acc[cur].fee += fee;
  });
  const out = {}; Object.keys(acc).forEach(c => { if (acc[c].gross > 0) out[c] = acc[c].fee / acc[c].gross; });
  return out;
}

// One line per sale: what the fan paid, the charges, and what the artist gets
function saleBreakdown_(s, rates) {
  const P = SETTINGS.payouts, gross = (Number(s.price) || 0) * (Number(s.qty) || 1);
  const share = gross * (s.type === 'physical' ? P.bandcampShare.physical : P.bandcampShare.digital);
  const rate = rates[s.currency];
  const pp = rate !== undefined ? (gross - share) * rate : gross * P.paypalFeeEstimate.pct + P.paypalFeeEstimate.fixed;
  const r2 = n => Math.round(n * 100) / 100;
  return { gross: r2(gross), share: r2(share), paypal: r2(pp), net: r2(Math.max(0, gross - share - pp)), basis: rate !== undefined ? 'actual' : 'estimate' };
}

function buildPayouts_(period, cutoff) {
  const P = SETTINGS.payouts, rates = bandcampFeeRates_();
  const members = {}; rows_('Members').forEach(m => members[m.member_id] = m);
  const excluded = s => P.excludeUrls.some(u => u && String(s.url).indexOf(u) >= 0);
  const sales = rows_('Sales').filter(s => s.member_id && !s.payout_id && new Date(s.date) < cutoff && !excluded(s));
  const groups = {};
  sales.forEach(s => { const k = s.member_id + '|' + (s.currency || 'EUR'); (groups[k] = groups[k] || []).push(s); });
  const out = []; let n = 0;
  // Replace any earlier unsent report for this period
  const sh = sheet_('Payouts'), v = sh.getDataRange().getValues(), h = v[0], pi = h.indexOf('period'), si = h.indexOf('status');
  for (let i = v.length - 1; i >= 1; i--) if (String(v[i][pi]) === period && !/^sent|^paid/i.test(String(v[i][si]))) sh.deleteRow(i + 1);
  Object.keys(groups).forEach(k => {
    const [mid, cur] = k.split('|'), m = members[mid] || {}, list = groups[k];
    const t = { gross: 0, share: 0, paypal: 0, net: 0 }; let basis = 'actual';
    list.forEach(s => { const b = saleBreakdown_(s, rates); t.gross += b.gross; t.share += b.share; t.paypal += b.paypal; t.net += b.net; if (b.basis === 'estimate') basis = 'estimate'; });
    const r2 = x => Math.round(x * 100) / 100, net = r2(t.net);
    const status = net < P.minimum ? 'carry over (under minimum)' : !m.paypal_payout ? 'held – no PayPal email' : /removed|suspended/i.test(String(m.standing)) ? 'held – member standing' : 'ready';
    const row = { payout_id: 'PO-' + period + '-' + (++n), period: period, created: new Date(), member_id: mid, artist: m.artist || m.name || list[0].artist, paypal: m.paypal_payout || '',
      currency: cur, sales: list.length, gross: r2(t.gross), bandcamp_share: r2(t.share), paypal_fees: r2(t.paypal), fee_basis: basis, net: net, status: status,
      note: list.map(s => s.sale_id).join(',') };
    append_('Payouts', row); out.push(row);
  });
  const token = Utilities.getUuid().replace(/-/g, '');
  setSetting_('payout_run_' + period, new Date().toISOString());
  setSetting_('payout_token_' + period, token);
  payoutReportEmail_(period, out, token, rates, sales.filter(s => !s.member_id).length);
  return out;
}

function payoutReportEmail_(period, rows, token, rates, unmatched) {
  const url = ScriptApp.getService().getUrl() + '?payout=' + period + '&t=' + token;
  const ready = rows.filter(r => r.status === 'ready');
  const tot = {}; ready.forEach(r => tot[r.currency] = (tot[r.currency] || 0) + r.net);
  const cell = 'padding:6px 8px;border-bottom:1px solid #2a2550';
  const table = rows.length ? '<table style="border-collapse:collapse;font-size:14px"><tr>' + ['Artist', 'Sales', 'Fans paid', 'Bandcamp share', 'PayPal fees', 'Artist gets', 'PayPal', 'Status']
    .map(x => '<th style="' + cell + ';text-align:left">' + x + '</th>').join('') + '</tr>' + rows.map(r => '<tr>' + [r.artist, r.sales, moneyFmt_(r.gross, r.currency), moneyFmt_(r.bandcamp_share, r.currency),
    moneyFmt_(r.paypal_fees, r.currency) + (r.fee_basis === 'estimate' ? ' (est.)' : ''), '<b>' + moneyFmt_(r.net, r.currency) + '</b>', r.paypal || '<i>missing</i>', r.status]
    .map(x => '<td style="' + cell + '">' + x + '</td>').join('') + '</tr>').join('') + '</table>' : '<p>No unpaid member sales this time.</p>';
  const est = rows.some(r => r.fee_basis === 'estimate');
  const html = '<div style="font:15px/1.5 Arial;background:#07061A;color:#F3EEFF;padding:24px"><h2 style="color:#FF2FA8">Bandcamp payouts – ' + periodName_(period) + '</h2>' +
    '<p>Unpaid member sales up to the end of ' + periodName_(period) + '. Each artist gets what fans paid, minus Bandcamp\'s share and PayPal\'s payment fee. RRR covers the payout fee.</p>' + table +
    '<p><b>To send now:</b> ' + (Object.keys(tot).map(c => moneyFmt_(tot[c], c)).join(' + ') || 'nothing') + ' to ' + ready.length + ' artist' + (ready.length === 1 ? '' : 's') + '.</p>' +
    (ready.length ? '<p><a href="' + url + '" style="display:inline-block;background:#FF2FA8;color:#fff;padding:12px 22px;border-radius:24px;text-decoration:none;font-weight:bold">Review and approve payouts</a></p>' : '') +
    '<p style="color:#b9b3d9;font-size:13px">Under ' + moneyFmt_(SETTINGS.payouts.minimum, 'EUR') + ' carries over to next month. Held = the artist hasn\'t given a PayPal email yet (they\'re emailed when you approve).' +
    (est ? ' <b>(est.)</b> = no PayPal fee data from Bandcamp sales yet, so the fee is an estimate (SETTINGS.payouts.paypalFeeEstimate) – check one Bandcamp PayPal receipt.' : '') +
    (unmatched ? '<br>' + unmatched + ' sale(s) weren\'t matched to a member and are not paid out (label releases, old-deal artists or unknown names – see the Sales tab).' : '') +
    '<br>Details: ' + sheetUrl_() + ' (Payouts tab)</p></div>';
  MailApp.sendEmail({ to: SETTINGS.ownerEmail, subject: '👉 Action: 💸 Payouts ready to approve – ' + periodName_(period) + (ready.length ? ' (' + ready.length + (ready.length === 1 ? ' artist)' : ' artists)') : ''), htmlBody: html,
    body: 'Bandcamp payouts for ' + periodName_(period) + '. Open in HTML to see the table, or the Payouts tab: ' + sheetUrl_() + (ready.length ? '\nApprove: ' + url : '') });
}

function payoutHtml_(title, body) {
  return HtmlService.createHtmlOutput('<div style="font:16px/1.5 Arial;max-width:640px;margin:30px auto;padding:24px;border-radius:12px;background:#110E2B;color:#F3EEFF"><h2 style="color:#FF2FA8;margin:0 0 10px">' + title + '</h2>' + body + '</div>').setTitle('RRR payouts');
}
function payoutRows_(period) { return rows_('Payouts').filter(r => String(r.period) === String(period)); }
function payoutTokenOk_(period, t) { const want = setting_('payout_token_' + period, ''); return want && t && String(t) === String(want); }

// The approve link opens this page (a page, not an action, so email link-checkers can't trigger payments)
function payoutPage_(period, t) {
  if (!payoutTokenOk_(period, t)) return payoutHtml_('Link not valid', '<p>This payout link is wrong or out of date. Use the newest payout email.</p>');
  const rows = payoutRows_(period), ready = rows.filter(r => r.status === 'ready'), manual = rows.filter(r => /^approved/.test(String(r.status)));
  const list = arr => '<ul>' + arr.map(r => '<li>' + r.artist + ': <b>' + moneyFmt_(Number(r.net), r.currency) + '</b> → ' + r.paypal + '</li>').join('') + '</ul>';
  const action = ScriptApp.getService().getUrl();
  const button = (label, extra) => '<form method="post" action="' + action + '" target="_top"><input type="hidden" name="form" value="payout-approve"><input type="hidden" name="period" value="' + period + '"><input type="hidden" name="t" value="' + t + '">' + (extra || '') +
    '<button style="background:#FF2FA8;color:#fff;border:0;padding:12px 22px;border-radius:24px;font-weight:bold;font-size:16px;cursor:pointer">' + label + '</button></form>';
  if (manual.length) return payoutHtml_('Send these by hand', '<p>Send each amount from the RRR PayPal (Send money, to the email shown). When they\'re all sent, press the button so each artist gets their statement.</p>' + list(manual) + button('I\'ve sent them all', '<input type="hidden" name="manual" value="done">'));
  if (!ready.length) return payoutHtml_('Nothing to send', '<p>All payouts for ' + periodName_(period) + ' are done or waiting. Check the Payouts tab: <a style="color:#3FD0FF" href="' + sheetUrl_() + '">sheet</a></p>');
  const api = PropertiesService.getScriptProperties().getProperty('PAYPAL_CLIENT_ID');
  return payoutHtml_('Approve payouts – ' + periodName_(period), '<p>These artists will be paid:</p>' + list(ready) +
    '<p>' + (api ? 'PayPal sends the money straight away. RRR pays PayPal\'s payout fee.' : 'PayPal Payouts isn\'t connected yet, so next you\'ll get the list to send by hand.') + '</p>' + button('Approve and pay'));
}

function payoutApprove_(p) {
  const period = String(p.period || ''), t = p.t;
  if (!payoutTokenOk_(period, t)) return payoutHtml_('Link not valid', '<p>Nothing was paid.</p>');
  const rows = payoutRows_(period);
  if (p.manual === 'done') {
    const sent = rows.filter(r => /^approved/.test(String(r.status)));
    sent.forEach(r => payoutMarkSent_(r, 'sent by hand', ''));
    payoutHeldNotices_(rows);
    return payoutHtml_('Done', '<p>' + sent.length + ' payout(s) marked as sent. Each artist has been emailed their statement.</p>');
  }
  const ready = rows.filter(r => r.status === 'ready');
  if (!ready.length) return payoutHtml_('Nothing to send', '<p>These payouts were already approved.</p>');
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('PAYPAL_CLIENT_ID'), secret = props.getProperty('PAYPAL_SECRET');
  if (!id || !secret) {
    ready.forEach(r => updateRow_('Payouts', 'payout_id', r.payout_id, { status: 'approved – send by hand' }));
    return payoutPage_(period, t);
  }
  try {
    const tok = JSON.parse(UrlFetchApp.fetch('https://api-m.paypal.com/v1/oauth2/token', { method: 'post', payload: 'grant_type=client_credentials',
      headers: { Authorization: 'Basic ' + Utilities.base64Encode(id + ':' + secret) } }).getContentText()).access_token;
    const byCur = {}; ready.forEach(r => (byCur[r.currency] = byCur[r.currency] || []).push(r));
    Object.keys(byCur).forEach(cur => {
      const body = { sender_batch_header: { sender_batch_id: 'RRR-' + period + '-' + cur + '-' + Date.now(), email_subject: 'Your Retro Reverb Records Bandcamp payout', email_message: 'Your Bandcamp sales for ' + periodName_(period) + '. Your statement is on its way by email.' },
        items: byCur[cur].map(r => ({ recipient_type: 'EMAIL', receiver: r.paypal, sender_item_id: r.payout_id, note: 'RRR Bandcamp payout ' + periodName_(period), amount: { value: Number(r.net).toFixed(2), currency: cur } })) };
      const res = UrlFetchApp.fetch('https://api-m.paypal.com/v1/payments/payouts', { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
      const j = JSON.parse(res.getContentText() || '{}');
      if (res.getResponseCode() >= 300) throw new Error('PayPal ' + res.getResponseCode() + ': ' + (j.message || res.getContentText()).slice(0, 300));
      byCur[cur].forEach(r => payoutMarkSent_(r, 'sent', j.batch_header && j.batch_header.payout_batch_id || ''));
    });
    payoutHeldNotices_(rows);
    return payoutHtml_('Paid', '<p>' + ready.length + ' payout(s) sent through PayPal. Artists get the money and their statement by email.</p>');
  } catch (e) {
    log_('payout API failed', String(e));
    notify_('⚠️ RRR payouts failed', 'PayPal refused the payout: ' + String(e) + '\nNothing was marked as paid. You can try the approve link again, or remove PAYPAL_CLIENT_ID from Script Properties to pay by hand.');
    return payoutHtml_('PayPal said no', '<p>' + String(e).slice(0, 400) + '</p><p>Nothing was marked as paid.</p>');
  }
}

function payoutMarkSent_(r, how, batch) {
  updateRow_('Payouts', 'payout_id', r.payout_id, { status: how, sent_at: new Date(), paypal_batch: batch || '-' });
  const ids = new Set(String(r.note || '').split(',').filter(String));
  const sh = sheet_('Sales'), v = sh.getDataRange().getValues(), h = v[0], ii = h.indexOf('sale_id'), pi = h.indexOf('payout_id');
  const sales = [];
  for (let i = 1; i < v.length; i++) if (ids.has(String(v[i][ii]))) { sh.getRange(i + 1, pi + 1).setValue(r.payout_id); sales.push(Object.fromEntries(h.map((k, c) => [k, v[i][c]]))); }
  try { payoutStatement_(r, sales); updateRow_('Payouts', 'payout_id', r.payout_id, { statement_sent: new Date() }); } catch (e) { log_('payout statement failed', r.payout_id + ' ' + e); }
}

function payoutStatement_(r, sales) {
  const m = findRow_('Members', 'member_id', r.member_id); if (!m || !m.email) return;
  const rates = bandcampFeeRates_(), cur = r.currency, f = n => moneyFmt_(n, cur), tz = Session.getScriptTimeZone();
  const lines = sales.map(s => { const b = saleBreakdown_(s, rates); return Utilities.formatDate(new Date(s.date), tz, 'd MMM') + '  ' + s.item + (Number(s.qty) > 1 ? ' ×' + s.qty : '') + (s.type === 'physical' ? ' (merch)' : '') +
    '\n   fan paid ' + f(b.gross) + ' · Bandcamp ' + f(b.share) + ' · PayPal ' + f(b.paypal) + ' · you get ' + f(b.net); });
  MailApp.sendEmail({ to: m.email, subject: 'Your RRR Bandcamp payout – ' + periodName_(r.period) + ': ' + f(Number(r.net)),
    body: 'Hi ' + (m.artist || m.name || '') + ',\n\nYour Bandcamp sales for ' + periodName_(r.period) + (sales.length && new Date(sales[0].date) < new Date(String(r.period) + '-01') ? ' (and earlier sales carried over)' : '') + ' have been paid to your PayPal (' + r.paypal + ').\n\n' +
      lines.join('\n') + '\n\nFans paid: ' + f(Number(r.gross)) + '\nBandcamp\'s share: −' + f(Number(r.bandcamp_share)) + '\nPayPal payment fees: −' + f(Number(r.paypal_fees)) + '\nPaid to you: ' + f(Number(r.net)) +
      '\n\nYou keep 100% of your royalties. The only deductions are the standard Bandcamp and PayPal charges every Bandcamp artist pays. RRR takes nothing and covers the cost of sending your payout.' +
      '\n\nPayouts go out on the 30th of each month for the previous month\'s sales, once you\'re owed ' + moneyFmt_(SETTINGS.payouts.minimum, 'EUR') + ' or more (smaller amounts carry over).' +
      '\n\nQuestions? Just reply to this email.\n\nRetro Reverb Records' });
}

// Artists who are owed money but haven't given a PayPal email: remind them (once per period)
function payoutHeldNotices_(rows) {
  rows.filter(r => /no PayPal/.test(String(r.status)) && !r.statement_sent).forEach(r => {
    const m = findRow_('Members', 'member_id', r.member_id); if (!m || !m.email) return;
    MailApp.sendEmail({ to: m.email, subject: 'You have Bandcamp sales waiting to be paid – add your PayPal', body: 'Hi ' + (m.artist || m.name || '') + ',\n\nYou\'re owed ' + moneyFmt_(Number(r.net), r.currency) + ' from your Bandcamp sales, but we don\'t have a PayPal email to pay you.\n\nAdd it on your dashboard (Payouts → PayPal email): ' + SETTINGS.siteUrl + 'member.html\n\nIt will be paid on the next payout day (the 30th).\n\nRetro Reverb Records' });
    updateRow_('Payouts', 'payout_id', r.payout_id, { statement_sent: 'PayPal reminder ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd MMM') });
  });
}

// Members set or change their payout PayPal from the dashboard. For safety the change only happens after they
// confirm it from the email address on their account.
function payoutEmailRequest_(p) {
  const m = findRow_('Members', 'member_id', String(p.member_id || '').toUpperCase());
  const pp = String(p.paypal || '').trim().toLowerCase();
  if (!m || m.type !== 'artist' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(pp)) return json_({ ok: false, error: 'Check your member ID and PayPal email.' });
  const token = Utilities.getUuid().replace(/-/g, '');
  updateRow_('Members', 'member_id', m.member_id, { paypal_pending: pp, paypal_token: token });
  MailApp.sendEmail({ to: m.email, subject: 'Confirm your PayPal for RRR payouts', body: 'Hi ' + (m.artist || m.name || '') + ',\n\nSomeone (hopefully you) asked for your RRR Bandcamp payouts to go to this PayPal:\n\n   ' + pp +
    '\n\nTo confirm, open this link:\n' + ScriptApp.getService().getUrl() + '?payoutconfirm=' + token + '\n\nIf this wasn\'t you, ignore this email and nothing changes.\n\nRetro Reverb Records' });
  return json_({ ok: true });
}
function payoutEmailConfirm_(token) {
  const m = token && rows_('Members').find(r => String(r.paypal_token) === String(token));
  if (!m || !m.paypal_pending) return payoutHtml_('Link not valid', '<p>This link is wrong or has already been used.</p>');
  updateRow_('Members', 'member_id', m.member_id, { paypal_payout: m.paypal_pending, paypal_pending: '-', paypal_token: 'used ' + new Date().toISOString() });
  notify_('PayPal payout email changed: ' + (m.artist || m.name), m.member_id + ' now gets payouts at ' + m.paypal_pending + (m.paypal_payout ? ' (was ' + m.paypal_payout + ')' : '') + '.');
  return payoutHtml_('PayPal confirmed', '<p>Your Bandcamp payouts will go to <b>' + m.paypal_pending + '</b>.</p><p><a style="color:#3FD0FF" href="' + SETTINGS.siteUrl + 'member.html">Back to your dashboard</a></p>');
}

// Founding Artists: original RRR artists invited by email (Settings → founder_emails, comma separated)
function isFounderEmail_(email) {
  const e = String(email || '').trim().toLowerCase(); if (!e) return false;
  return String(setting_('founder_emails', '')).toLowerCase().split(/[\s,;]+/).indexOf(e) >= 0;
}


// ============================================================
// SERVICES DIRECTORY (mixing, mastering, production, artwork, video & visuals)
// Free listing. Providers apply → Providers tab (status "pending") → owner sets status to "approved" to publish.
// Reviews: one per email per provider, confirmed by an emailed link, 1–5 stars + short comment.
// RRR doesn't check or guarantee any provider: the page says so.
// ============================================================
const PROVIDER_SERVICES = ['Mixing', 'Mastering', 'Production', 'Artwork', 'Video & visuals', 'Marketing & promotion', 'Free submissions'];
function clean_(v, n) { return String(v || '').replace(/[<>]/g, '').trim().slice(0, n || 200); }
function handleProviderApply_(p) {
  const email = clean_(p.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !clean_(p.name)) return text_('error');
  const services = String(p.services || '').split(',').map(x => x.trim()).filter(x => PROVIDER_SERVICES.indexOf(x) >= 0);
  if (!services.length) return text_('error');
  const existing = rows_('Providers').find(r => String(r.email).toLowerCase() === email && !/removed/i.test(String(r.status)));
  const id = existing ? existing.provider_id : 'PRO-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const row = { name: clean_(p.name, 80), contact_name: clean_(p.contact_name, 80), email: email, services: services.join(', '),
    genres: clean_(p.genres, 160), description: clean_(p.description, 600), prices: clean_(p.prices, 300),
    website: clean_(p.website, 200), social: clean_(p.social, 200), country: clean_(p.country, 60), status: 'pending' };
  if (existing) updateRow_('Providers', 'provider_id', id, row);
  else append_('Providers', Object.assign({ provider_id: id, created: new Date() }, row));
  notify_('Services directory: ' + (existing ? 'updated' : 'new') + ' listing from ' + row.name,
    row.name + ' (' + row.services + ')\n' + row.description + '\nPrices: ' + (row.prices || '-') + '\nWebsite: ' + (row.website || '-') + '\nEmail: ' + email +
    '\n\nTo publish it: in the Providers tab set status to "approved" for ' + id + '.\n' + sheetUrl_());
  try { MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', subject: 'Your RRR Services listing is being checked',
    body: 'Hi ' + (row.contact_name || row.name) + ',\n\nThanks for listing with Retro Reverb Records. We check every listing by hand and you\'ll see it on ' + SETTINGS.siteUrl + 'services.html once it\'s approved.\n\nYou\'re also welcome in the RRR Discord, where you\'ll get the Service Provider badge: https://discord.gg/P2sjDBEtN (say hi and tag Cole). Points, belts and member rewards come with RRR membership, if you\'d like to join as an artist or fan.\n\nTo change your listing later, just fill in the form again with the same email.\n\nRetro Reverb Records' }); } catch (e) {}
  return text_('ok');
}
function handleProviderReview_(p) {
  const pid = clean_(p.provider_id, 20).toUpperCase(), email = clean_(p.email, 120).toLowerCase();
  const stars = Math.round(Number(p.stars)), comment = clean_(p.comment, 300);
  const prov = rows_('Providers').find(r => String(r.provider_id).toUpperCase() === pid && /^approved/i.test(String(r.status)));
  if (!prov || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !(stars >= 1 && stars <= 5)) return text_('error');
  if (String(prov.email).toLowerCase() === email) return text_('own');
  const already = rows_('ProviderReviews').find(r => String(r.provider_id).toUpperCase() === pid && String(r.email).toLowerCase() === email && !/removed/i.test(String(r.status)));
  if (already) return text_('already');
  const token = Utilities.getUuid().replace(/-/g, '');
  append_('ProviderReviews', { review_id: 'REV-' + Math.random().toString(36).slice(2, 8).toUpperCase(), created: new Date(), provider_id: pid,
    reviewer_name: clean_(p.reviewer_name, 60) || 'Anonymous', email: email, stars: stars, comment: comment, token: token, status: 'unconfirmed' });
  try { MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', subject: 'Confirm your review of ' + prov.name,
    body: 'Thanks for reviewing ' + prov.name + ' (' + stars + '/5).\n\nTo publish it, open this link:\n' + ScriptApp.getService().getUrl() + '?provreview=' + token +
      '\n\nOne review per person per provider. If this wasn\'t you, ignore this email and nothing is published.\n\nRetro Reverb Records' }); } catch (e) {}
  return text_('ok');
}
function providerReviewConfirm_(token) {
  const page = (t, m) => HtmlService.createHtmlOutput('<div style="font:16px/1.6 Arial,sans-serif;max-width:520px;margin:40px auto;padding:24px;background:#07061A;color:#F3EEFF;border-radius:14px;text-align:center"><h2 style="color:#FF2FA8">' + t + '</h2><p>' + m + '</p><p><a style="color:#3FD0FF" href="' + SETTINGS.siteUrl + 'services.html">Back to the Services directory</a></p></div>').setTitle('RRR review');
  const r = token && rows_('ProviderReviews').find(x => String(x.token) === String(token));
  if (!r) return page('Link not valid', 'This link is wrong or has expired.');
  if (/^live/i.test(String(r.status))) return page('Already published', 'Your review is already live. Thank you!');
  updateRow_('ProviderReviews', 'review_id', r.review_id, { status: 'live' });
  notify_('New review: ' + r.stars + '/5 for ' + r.provider_id, (r.reviewer_name || '') + ': ' + (r.comment || '(no comment)') + '\n\nTo hide it, set status to "removed" in the ProviderReviews tab.\n' + sheetUrl_());
  return page('Review published', 'Thanks! Your review is now live.');
}
function providersPublic_() {
  const reviews = rows_('ProviderReviews').filter(r => /^live/i.test(String(r.status)));
  const list = rows_('Providers').filter(r => /^approved/i.test(String(r.status))).map(r => {
    const rv = reviews.filter(x => String(x.provider_id).toUpperCase() === String(r.provider_id).toUpperCase());
    const avg = rv.length ? Math.round(rv.reduce((a, x) => a + Number(x.stars || 0), 0) / rv.length * 10) / 10 : 0;
    return { id: r.provider_id, name: r.name, services: String(r.services || '').split(/\s*,\s*/).filter(String), genres: r.genres, description: r.description,
      prices: r.prices, website: r.website, social: r.social, country: r.country, rating: avg, count: rv.length,
      reviews: rv.slice(-20).reverse().map(x => ({ name: x.reviewer_name, stars: Number(x.stars), comment: x.comment, date: x.created })) };
  });
  return { ok: true, services: PROVIDER_SERVICES, providers: list };
}


// ============================================================
// RRR LIVE: promoters' shows on the platform (owner request 18 Oct 2026)
// Promoters request a slot on live.html#request. Cole approves in the Shows tab (status "approved").
// Clashes are flagged to Cole by email; he decides what plays. The Bandcamp Hour (2 hours) is always on the schedule.
// ============================================================
const TBH_SHOW_ = { show_id: 'TBH', status: 'approved', show_name: 'The Bandcamp Hour', promoter: 'Retro Reverb Records', repeat: 'weekly', day: 'Sun',
  start: '16:00', length_min: 120, timezone: 'Europe/Rome', stream_url: 'https://retroreverbrecords.com/live.html', website: 'https://retroreverbrecords.com/live.html', genres: 'Synthwave, electronic' };
const PAYG_FEES_ = { single: 4.5, ep: 5.5, album: 6.5 }; // keep in step with assets/config.js prices.payg*
const DAYS_ = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function hm_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, ss_().getSpreadsheetTimeZone(), 'HH:mm');
  const m = String(v || '').match(/(\d{1,2})[:.](\d{2})/); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}
function ymd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, ss_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : '';
}
function validTz_(tz) {
  if (!/^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+)+$|^UTC$/.test(String(tz || ''))) return false;
  try { Utilities.formatDate(new Date(), String(tz), 'HH'); return true; } catch (e) { return false; }
}
// The moment a wall-clock time happens in a time zone (handles summer time)
function wallToUtc_(ymd, hhmm, tz) {
  const a = ymd.split('-').map(Number), b = hhmm.split(':').map(Number);
  const want = Date.UTC(a[0], a[1] - 1, a[2], b[0], b[1]);
  let t = want;
  for (let i = 0; i < 3; i++) {
    const seen = Utilities.formatDate(new Date(t), tz, 'yyyy-MM-dd HH:mm').split(/[- :]/).map(Number);
    const diff = want - Date.UTC(seen[0], seen[1] - 1, seen[2], seen[3], seen[4]);
    if (!diff) break; t += diff;
  }
  return new Date(t);
}
// Every time a show is on between two moments: [{start, end}]
function occurrences_(r, from, to) {
  const tz = validTz_(r.timezone) ? String(r.timezone) : 'Europe/Rome', start = hm_(r.start), len = Math.max(15, Math.min(720, Number(r.length_min) || 60)) * 60000;
  if (!start) return [];
  const out = [], add = ymd => { const s = wallToUtc_(ymd, start, tz); if (s.getTime() + len > from.getTime() && s < to) out.push({ start: s, end: new Date(s.getTime() + len) }); };
  if (/one/i.test(String(r.repeat))) { const d = ymd_(r.date); if (d) add(d); return out; }
  const day = String(r.day || '').slice(0, 3), seen = {};
  for (let t = from.getTime() - 86400000; t <= to.getTime() + 86400000; t += 6 * 3600000) {
    const d = new Date(t), ymd = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    if (seen[ymd]) continue; seen[ymd] = 1;
    if (Utilities.formatDate(d, tz, 'EEE') === day) add(ymd);
  }
  return out;
}
function showWhenText_(r) {
  const it = occurrences_(r, new Date(), new Date(Date.now() + 60 * 86400000))[0];
  if (!it) return '';
  const f = x => Utilities.formatDate(x, 'Europe/Rome', 'HH:mm');
  return (/one/i.test(String(r.repeat)) ? Utilities.formatDate(it.start, 'Europe/Rome', 'EEE d MMM') : Utilities.formatDate(it.start, 'Europe/Rome', 'EEEE') + 's') + ' ' + f(it.start) + ' to ' + f(it.end) + ' Italy time';
}
function approvedShows_() { return [TBH_SHOW_].concat(rows_('Shows').filter(r => /^approved/i.test(String(r.status)))); }
function showPublic_(r, o) {
  return { id: r.show_id, name: r.show_name, promoter: r.promoter, genres: r.genres, description: r.description, stream: r.stream_url, website: r.website,
    repeat: /one/i.test(String(r.repeat)) ? 'one-off' : 'weekly', start: o.start.toISOString(), end: o.end.toISOString(), rrr: r.show_id === 'TBH' };
}
function showsOnAir_() {
  try {
    const now = new Date(), soon = new Date(now.getTime() + 60000);
    return approvedShows_().filter(r => r.show_id !== 'TBH').map(r => { const o = occurrences_(r, now, soon).find(x => x.start <= now); return o ? showPublic_(r, o) : null; }).filter(Boolean);
  } catch (e) { log_('shows on air failed', String(e)); return []; }
}
function showsPublic_() {
  const now = new Date(), to = new Date(now.getTime() + 8 * 86400000), list = [];
  approvedShows_().forEach(r => occurrences_(r, now, to).forEach(o => list.push(showPublic_(r, o))));
  list.sort((a, b) => a.start < b.start ? -1 : 1);
  return { ok: true, shows: list.slice(0, 40) };
}
// Shows (approved or waiting) that overlap a show in the next 8 weeks
function showClashes_(r, ignoreId) {
  const from = new Date(), to = new Date(from.getTime() + 56 * 86400000), mine = occurrences_(r, from, to), out = [];
  [TBH_SHOW_].concat(rows_('Shows').filter(x => /^(approved|pending)/i.test(String(x.status)))).forEach(x => {
    if (x.show_id === ignoreId) return;
    const hit = occurrences_(x, from, to).find(o => mine.some(m => m.start < o.end && o.start < m.end));
    if (hit) out.push(x.show_name + ' (' + (x.status || 'approved') + ', ' + x.show_id + ') on ' + Utilities.formatDate(hit.start, 'Europe/Rome', 'EEE d MMM HH:mm') + ' Italy time');
  });
  return out;
}
function handleShowRequest_(p) {
  const email = clean_(p.email, 120).toLowerCase(), name = clean_(p.show_name, 80);
  const repeat = p.repeat === 'one-off' ? 'one-off' : 'weekly', day = DAYS_.indexOf(String(p.day)) >= 0 ? String(p.day) : '';
  const tz = validTz_(p.timezone) ? String(p.timezone) : '', start = hm_(p.start), len = Math.round(Number(p.length_min));
  const stream = /^https:\/\/\S+$/i.test(String(p.stream_url || '').trim()) ? String(p.stream_url).trim().slice(0, 300) : '';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name || !tz || !start || !stream || !(len >= 15 && len <= 720) || (repeat === 'weekly' ? !day : !ymd_(p.date))) return text_('error');
  const id = 'SHOW-' + Math.random().toString(36).slice(2, 7).toUpperCase();
  const row = { show_id: id, created: new Date(), status: 'pending', show_name: name, promoter: clean_(p.promoter, 80), contact_name: clean_(p.contact_name, 80), email: email,
    member_id: clean_(p.member_id, 20).toUpperCase(), repeat: repeat, day: repeat === 'weekly' ? day : '', date: repeat === 'one-off' ? "'" + ymd_(p.date) : '', start: "'" + start,
    length_min: len, timezone: tz, stream_url: stream, website: clean_(p.website, 200), genres: clean_(p.genres, 160), description: clean_(p.description, 600) };
  const check = Object.assign({}, row, { date: ymd_(p.date), start: start });
  const clashes = showClashes_(check, id);
  row.clash = clashes.length ? clashes.join(' | ').slice(0, 500) : 'none';
  append_('Shows', row);
  try { notify_((clashes.length ? '⚠️ CLASH · ' : '') + 'RRR Live slot request: ' + name,
    name + (row.promoter ? ' by ' + row.promoter : '') + '\nWhen: ' + showWhenText_(check) + ' (' + repeat + '; they gave ' + (repeat === 'weekly' ? day : ymd_(p.date)) + ' ' + start + ' ' + tz + ', ' + len + ' min)' +
    '\nStream: ' + stream + '\nWebsite: ' + (row.website || '-') + '\nGenres: ' + (row.genres || '-') + '\nAbout: ' + (row.description || '-') + '\nContact: ' + (row.contact_name || '-') + ' <' + email + '>' +
    (clashes.length ? '\n\n⚠️ CLASHES WITH:\n- ' + clashes.join('\n- ') + '\nYou decide what plays: approve one, decline or move the other.' : '\n\nNo clashes.') +
    '\n\nTo put it on the site: Shows tab, set status to "approved" for ' + id + ' (or "declined").\n' + sheetUrl_()); } catch (e) { log_('show request notify failed', String(e)); }
  try { MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail, subject: 'Your RRR Live slot request: ' + name,
    body: 'Hi ' + (row.contact_name || row.promoter || '') + ',\n\nThanks for asking to put ' + name + ' on RRR Live. We check every request by hand and will reply soon. Once it\'s approved, your show appears on ' + SETTINGS.siteUrl + 'live.html#schedule and a LIVE NOW bar points people to it while you\'re on air.\n\nRetro Reverb Records' }); } catch (e) {}
  return text_('ok');
}


// ============================================================
// MEMBER RELEASES INCLUDED (owner decision 19 Oct 2026)
// Streaming: included for active members. Bandcamp: SETTINGS.memberFreeBandcampPerMonth per calendar month (the label calendar takes one Bandcamp release a day).
// The membership must still be active on the release day; if it has ended, the artist is asked to rejoin or pay the pay-as-you-go price.
// ============================================================
function memberReleaseFree_(m, kind, date, excludeBookingId) {
  if (!m || !/^active/i.test(String(m.status)) || !inGoodStanding_(m)) return false;
  if (kind === 'streaming-release') return true;
  if (kind !== 'bandcamp-release') return false;
  const month = isoDate_(date || new Date()).slice(0, 7);
  const used = rows_('Bookings').filter(r => (!excludeBookingId || r.booking_id !== excludeBookingId) &&
    r.member_id === m.member_id && r.kind === 'bandcamp-release' &&
    (/^confirmed \(member release\)/i.test(String(r.status)) || (r.release_entitlement === 'member' && releaseInReview_(r))) &&
    (isoDate_(r.date || r.preferred_date).slice(0, 7) === month ||
      (r.status === 'scheduling' && isoDate_(r.preferred_date).slice(0, 7) === month) ||
      isoDate_(r.calendar_change_date).slice(0, 7) === month)).length;
  return used < (SETTINGS.memberFreeBandcampPerMonth || 0);
}
function checkMemberReleases_() {
  const sh = sheet_('Bookings'), v = sh.getDataRange().getValues(), h = v[0], c = k => h.indexOf(k);
  const soon = new Date(Date.now() + 3 * 86400000), today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = 1; i < v.length; i++) {
    if (!/^confirmed \(member release\)/i.test(String(v[i][c('status')]))) continue;
    const d = v[i][c('date')] ? new Date(isoDate_(v[i][c('date')]) + 'T12:00:00') : null;
    if (!d || d < today || d > soon) continue;
    const m = findRow_('Members', 'member_id', v[i][c('member_id')]);
    if (m && /^active/i.test(String(m.status))) continue;
    sh.getRange(i + 1, c('status') + 1).setValue('membership ended – needs payment');
    const title = v[i][c('title')], email = v[i][c('email')], fmt = String(v[i][c('format')] || '').toLowerCase(), price = PAYG_FEES_[fmt];
    try { if (email) MailApp.sendEmail({ to: email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail, subject: 'Your release "' + title + '": membership needed',
      body: 'Hi ' + (v[i][c('artist')] || '') + ',\n\nYour release "' + title + '" is due on ' + isoDate_(v[i][c('date')]) + '. Releases are included in RRR membership while it is active on the release day, and your membership has ended.\n\nTo keep the date, either rejoin here: ' + SETTINGS.siteUrl + 'index.html#join\nor reply to this email and we\'ll send a pay-as-you-go payment link' + (price ? ' (€' + price + ')' : '') + '.\n\nIf we don\'t hear from you, the release is cancelled.\n\nRetro Reverb Records' }); } catch (e) {}
    notify_('⚠️ Member release, membership ended: ' + v[i][c('artist')] + ' – ' + title, 'Release day ' + isoDate_(v[i][c('date')]) + '. The artist was emailed to rejoin or pay pay-as-you-go' + (price ? ' (€' + price + ')' : '') + '. Hold the upload until one happens.\n' + sheetUrl_());
  }
}


// ============================================================
// WELCOME SERIES (owner request 20 Oct 2026)
// Short follow-up emails after joining, sent by daily() to paid (active) members only.
// Artists: day 2, 5, 9. Fans: day 2, 7. Each step is sent once (logged in the Onboarding tab).
// Only members who joined on or after ONBOARD_FROM_ get them, and a step is skipped if it is more than 3 days late.
// ============================================================
const ONBOARD_FROM_ = '2026-10-20';
function onboardingSteps_(isArtist) {
  const u = SETTINGS.siteUrl, a = (href, t) => '<a href="' + href + '" style="color:#E0068A;font-weight:700">' + t + '</a>';
  if (isArtist) return [
    { day: 2, key: 'artist-release', subject: 'Your first release with RRR',
      html: (dash, m) => '<p>Your membership includes your releases: <b>unlimited streaming releases</b> (Spotify, Apple Music and the rest) and <b>1 Bandcamp label release a month</b>. Your membership needs to be active on the release day.</p>' +
        '<p><b>Pick your date and work backwards:</b></p><ul>' +
        '<li>Streaming: send your files at least 3 weeks before release day.</li>' +
        '<li>Bandcamp editorial: if you want Bandcamp\'s editors to consider it, plan for about 9 weeks.</li>' +
        '<li>Spotify editorial: add RRR as a team member in Spotify for Artists and we can pitch it for you.</li></ul>' +
        '<p>' + a(u + 'book.html', 'Book a release') + ' · ' + a(u + 'guide-release-synthwave.html', 'Read the release guide') + ' · ' + a(dash, 'Your dashboard') + '</p>' },
    { day: 5, key: 'artist-promo', subject: 'Get your music heard',
      html: (dash, m) => '<p>A few ways RRR helps you get heard:</p><ul>' +
        '<li>' + a(u + 'book.html#social', 'Book your free social posts') + ': ' + SETTINGS.freePostsPerMonth + ' a month on the RRR accounts. Book at least ' + SETTINGS.socialLeadDays + ' days ahead.</li>' +
        '<li>' + a(u + 'live.html', 'The Bandcamp Hour') + ': our live radio show every Sunday, 16:00–18:00 Italy time (15:00–17:00 UK). Members\' music gets played.</li>' +
        '<li>' + a(u + 'submit.html', 'RRR Submit') + ': send a track to synth radio shows, playlists and blogs, with an honest written answer from each.</li>' +
        '<li>' + a(u + 'cards.html#claim', 'Claim your Synth Stars card') + ': free, one of a kind, designed for you.</li></ul>' +
        '<p>' + a(u + 'guide-radio-playlists.html', 'Guide: getting on radio and playlists') + '</p>' },
    { day: 9, key: 'artist-community', subject: 'Meet the RRR community',
      html: (dash, m) => '<p>RRR works best when artists back each other. Here\'s how to get involved:</p><ul>' +
        '<li>' + a(SETTINGS.discordInvite, 'Join the RRR Discord') + ' and say hi.</li>' +
        '<li>' + a(u + 'levels.html', 'Earn points and belts') + ' by supporting other artists: buying, sharing, adding to playlists, helping out.</li>' +
        '<li>' + a(u + 'services.html', 'Find a pro') + ' in the Services directory for mixing, mastering, artwork or video.</li>' +
        '<li>Invite artist friends: ask them to put your artist name or member ID (' + m.member_id + ') in "Who invited you?" when they sign up. You earn points once they\'ve paid their first month.</li></ul>' +
        '<p>' + a(dash, 'Your dashboard') + '</p>' }
  ];
  return [
    { day: 2, key: 'fan-points', subject: 'Earn points and belts at RRR',
      html: (dash, m) => '<p>As a fan member you can ' + a(u + 'levels.html', 'earn points and belts') + ' for backing the artists: buying their music, sharing, adding them to playlists.</p>' +
        '<p>Tune in to ' + a(u + 'live.html', 'The Bandcamp Hour') + ' every Sunday, 16:00–18:00 Italy time (15:00–17:00 UK), and catch the code word on air for bonus points.</p>' +
        '<p>' + a(dash, 'Your dashboard') + '</p>' },
    { day: 7, key: 'fan-community', subject: 'Discover the RRR artists',
      html: (dash, m) => '<ul><li>' + a(u + 'artists.html', 'Meet the RRR artists') + ' and find your next favourite.</li>' +
        '<li>' + a('https://retroreverbrecords.bandcamp.com', 'Follow the label on Bandcamp') + ' so you never miss a release.</li>' +
        '<li>' + a(SETTINGS.discordInvite, 'Join the RRR Discord') + ' and chat with the artists.</li>' +
        '<li>Invite friends: ask them to put your member ID (' + m.member_id + ') in "Who invited you?" when they sign up. You earn points once they\'ve paid.</li></ul>' +
        '<p>' + a(dash, 'Your dashboard') + '</p>' }
  ];
}
function onboardingEmails_() {
  const from = new Date(ONBOARD_FROM_ + 'T00:00:00').getTime(), now = Date.now(), day = 86400000;
  const done = new Set(rows_('Onboarding').map(r => r.member_id + '|' + r.step));
  rows_('Members').forEach(m => {
    if (!m.member_id || !m.email || isDemo_(m.email) || !/^active/i.test(String(m.status))) return;
    if (standing_(m) === 'removed' || /admin|moderator/i.test(String(m.role || ''))) return;
    const created = new Date(m.created).getTime();
    if (!created || created < from) return;
    const age = (now - created) / day, isArtist = m.type === 'artist';
    onboardingSteps_(isArtist).forEach(st => {
      if (age < st.day || age > st.day + 3 || done.has(m.member_id + '|' + st.key)) return;
      const dash = SETTINGS.siteUrl + 'member.html?id=' + m.member_id;
      try {
        MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', subject: st.subject,
          htmlBody: '<div style="font:15px/1.55 Arial,sans-serif;color:#222;max-width:560px"><p>Hi ' + (m.artist || m.name || '') + ',</p>' + st.html(dash, m) +
            '<p>Questions? Just reply to this email.</p><p>Retro Reverb Records<br><span style="color:#888">Welcome to the family</span></p></div>' });
        append_('Onboarding', { member_id: m.member_id, step: st.key, sent: new Date(), email: m.email });
        done.add(m.member_id + '|' + st.key);
      } catch (e) { log_('onboarding email failed', m.member_id + ' ' + st.key + ' ' + String(e)); }
    });
  });
}

// FREE-TRIAL ENDING WARNING (owner request 16 Nov 2026): about a week before a trial code's free months end,
// the member gets a ⚠️ email saying when payments start, how to cancel, and asking what to improve. Sent once.
// Prices: keep in step with assets/config.js prices.artist / prices.fan.
const TRIAL_PRICES_ = { artist: 2, fan: 1 };
function trialEndingEmails_() {
  const now = Date.now(), day = 86400000, tz = Session.getScriptTimeZone();
  const done = new Set(rows_('Onboarding').filter(r => r.step === 'trial-warning').map(r => r.member_id));
  rows_('Members').forEach(m => {
    if (!m.member_id || !m.email || !m.trial_ends || isDemo_(m.email) || done.has(m.member_id)) return;
    if (!/^active/i.test(String(m.status)) || standing_(m) === 'removed') return; // cancelled during the trial: nothing to warn about
    const ends = new Date(m.trial_ends), left = (ends.getTime() - now) / day;
    if (!(left > 0 && left <= 8)) return;
    const when = Utilities.formatDate(ends, tz, 'd MMMM yyyy'), isA = m.type === 'artist', base = isA ? TRIAL_PRICES_.artist : TRIAL_PRICES_.fan;
    const b = String(m.billing || 'monthly'), n = Number((b.match(/^(\d+) months/) || [])[1]) || 0;
    const price = b === 'yearly' ? '€' + (base * 12) + ' a year' : n ? '€' + (base * n) + ' every ' + n + ' months' : '€' + base.toFixed(2) + ' a month';
    const dash = SETTINGS.siteUrl + 'member.html?id=' + m.member_id;
    try {
      MailApp.sendEmail({ to: m.email, name: 'Retro Reverb Records', replyTo: SETTINGS.ownerEmail,
        subject: '⚠️ Your free RRR trial ends on ' + when,
        htmlBody: '<div style="font:15px/1.55 Arial,sans-serif;color:#222;max-width:560px"><p>Hi ' + (m.artist || m.name || '') + ',</p>' +
          '<p><b>⚠️ Your free months with RRR end on ' + when + '.</b> We hope you\'ve enjoyed being part of the family.</p>' +
          '<p><b>Enjoyed it and want to stay?</b> You don\'t need to do anything. PayPal starts your membership at <b>' + price + '</b> on ' + when + ', and you keep your points, belt and everything you\'ve built up.' +
          (isA ? ' Releases and Stats Pro are still paid separately, as before.' : '') + '</p>' +
          '<p><b>Not for you?</b> Cancel before ' + when + ' and you pay nothing: in PayPal go to Settings → Payments → <a href="https://www.paypal.com/myaccount/autopay/">Manage automatic payments</a> → Retro Reverb Records → Cancel.</p>' +
          '<p><b>Help us make RRR better</b> (whether you stay or not). Just reply to this email:</p><ol>' +
          '<li>What did you enjoy most?</li><li>What would you change, or what\'s missing?</li><li>How likely are you to recommend RRR to another artist, from 0 to 10?</li></ol>' +
          '<p>Your dashboard: <a href="' + dash + '">' + dash + '</a></p>' +
          '<p>Thank you for giving us a try.<br>Retro Reverb Records<br><span style="color:#888">Welcome to the family</span></p></div>' });
      append_('Onboarding', { member_id: m.member_id, step: 'trial-warning', sent: new Date(), email: m.email });
    } catch (e) { log_('trial warning email failed', m.member_id + ' ' + String(e)); }
  });
}


// ============================================================
// MEMBER PHOTOS + INSTAGRAM (owner request 21 Oct 2026)
// Optional at sign-up: a profile picture or logo (resized to 400px in the browser) and an Instagram handle.
// Used for the welcome post on our socials, the Discord welcome and the artist page.
// Saved in the Drive folder "RRR member photos", viewable by link.
// ============================================================
function cleanHandle_(h) {
  const v = String(h || '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[\/?#].*$/, '').replace(/^@+/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(v) ? '@' + v : '';
}
function saveMemberPhoto_(id, dataUrl) {
  const m = String(dataUrl || '').match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) return '';
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 400000) return '';
  const it = DriveApp.getFoldersByName('RRR member photos');
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder('RRR member photos');
  const old = folder.getFilesByName(id + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])); while (old.hasNext()) old.next().setTrashed(true);
  const file = folder.createFile(Utilities.newBlob(bytes, 'image/' + m[1], id + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1])));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/uc?export=view&id=' + file.getId();
}

// ============================================================
// DISCORD: every Notice Board post (new members, releases, belts, new promoters/providers/shows)
// is also posted to a Discord channel through a webhook (owner request 21 Oct 2026).
// Setup: Discord channel → Edit channel → Integrations → Webhooks → New webhook → Copy URL,
// then RRR menu → Connect Discord. The link is kept in Script Properties, never in the code.
// ============================================================
function setDiscordWebhook() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Connect Discord', 'Paste the webhook link (starts with https://discord.com/api/webhooks/). Leave empty to disconnect.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const v = String(r.getResponseText() || '').trim();
  const props = PropertiesService.getScriptProperties();
  if (!v) { props.deleteProperty('DISCORD_WEBHOOK'); ui.alert('Discord disconnected.'); return; }
  if (!/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(v)) { ui.alert('That doesn\'t look like a Discord webhook link.'); return; }
  props.setProperty('DISCORD_WEBHOOK', v);
  const ok = discordSend_({ content: '👋 Retro Reverb Records is now connected. New members and Notice Board news will appear here.' });
  ui.alert(ok ? 'Connected ✓ A test message was posted in Discord.' : 'Saved, but the test message failed. Check the link.');
}
// Run this from the Apps Script editor (Run list → testDiscord) to post a test message in Discord.
function testDiscord() {
  const ok = discordSend_({ content: '👋 Retro Reverb Records is connected. New members and Notice Board news will appear here.' });
  Logger.log(ok ? 'Posted ✓ – check Discord' : 'Not posted – check the DISCORD_WEBHOOK script property');
}
function discordSend_(payload, which) {
  // which = 'news': use the announcements channel if DISCORD_NEWS_WEBHOOK is set (owner request 2 Dec 2026), else #general
  const props = PropertiesService.getScriptProperties();
  const hook = (which === 'news' && props.getProperty('DISCORD_NEWS_WEBHOOK')) || props.getProperty('DISCORD_WEBHOOK');
  if (!hook) return false;
  const res = UrlFetchApp.fetch(hook, { method: 'post', contentType: 'application/json', payload: JSON.stringify(Object.assign({ username: 'Retro Reverb Records', allowed_mentions: { parse: [] } }, payload)), muteHttpExceptions: true });
  return res.getResponseCode() < 300;
}
function discordNotice_(type, memberId, text, actionText, actionUrl) {
  const u = SETTINGS.siteUrl;
  const link = actionUrl ? (/^https?:/.test(actionUrl) ? actionUrl : u + actionUrl) : '';
  if (type === 'joined') {
    const m = findRow_('Members', 'member_id', memberId) || {};
    const who = m.artist || m.name || 'a new member';
    const embed = { title: '🎉 Welcome to the family, ' + who + '!', color: 0xFF2FA8,
      description: (m.type === 'artist' ? 'Our latest artist member' : 'Our latest fan member') + (m.country ? ' from ' + m.country : '') + '. Say hi and make them feel at home! 💜' +
        (m.instagram ? '\nInstagram: ' + m.instagram : '') + (link ? '\n' + (actionText || 'Check them out') + ': ' + link : ''),
      footer: { text: 'Retro Reverb Records · Welcome to the family' } };
    if (m.photo) embed.thumbnail = { url: m.photo };
    discordSend_({ embeds: [embed] });
    return;
  }
  discordSend_({ content: String(text).slice(0, 300) + (link ? '\n' + (actionText ? actionText + ': ' : '') + link : '') }, 'news');
}
