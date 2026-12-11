/* © 2018–2026 Retro Reverb Records. All rights reserved. Proprietary: no copying, reuse or redistribution without written permission. See LICENSE. */

// Send a form to the RRR automation. Answers fast (after 0.35 s) so the page feels instant, but keeps listening:
// if the automation then says the form was refused or failed, a clear message pops up so nobody is told
// "sent" for something that never arrived.
window.rrrProblem = function(why){
  let t = document.getElementById('rrr-problem');
  if (!t) { t = document.createElement('div'); t.id = 'rrr-problem'; t.className = 'rrr-problem'; t.setAttribute('role', 'alert'); document.body.appendChild(t); }
  const e = s => String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mail = (window.RRR_CONFIG || {}).email || 'retroreverbrecords@gmail.com';
  t.innerHTML = '<b>That didn’t go through.</b> <span>' + (why ? e(why.charAt(0).toUpperCase() + why.slice(1)) + '. ' : 'Something went wrong on our side. ') + 'Nothing was saved. Questions: ' + e(mail) + '</span><button type="button" aria-label="Close">×</button>';
  t.querySelector('button').onclick = () => t.remove();
};
/* Bot protection: every form gets a hidden "rrr_trap" box that people never see (bots fill it in),
   and each send says how many seconds the page was open. The backend quietly drops obvious bots. */
window.rrrOpenedAt = window.rrrOpenedAt || Date.now();
(function(){
  const add = () => document.querySelectorAll('form').forEach(f => {
    if (f.querySelector('input[name="rrr_trap"]')) return;
    const w = document.createElement('div');
    w.setAttribute('aria-hidden', 'true');
    w.style.cssText = 'position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden';
    w.innerHTML = '<label>Leave this empty<input type="text" name="rrr_trap" tabindex="-1" autocomplete="off"></label>';
    f.appendChild(w);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  setTimeout(add, 2000);
})();
window.rrrSend = function(url, data, onProblem){
  const body = data instanceof URLSearchParams ? data : new URLSearchParams(data);
  try {
    if (!body.has('rrr_trap')) body.set('rrr_trap', [...document.querySelectorAll('input[name="rrr_trap"]')].map(i => i.value).join(''));
    if (!body.has('_t')) body.set('_t', String(Math.round((Date.now() - window.rrrOpenedAt) / 1000)));
  } catch (e) {}
  const req = fetch(url, { method: 'POST', body, keepalive: body.toString().length < 60000 })
    .then(r => r.text()).then(t => { t = String(t || '').trim();
      if (/^(refused|error)/i.test(t)) (onProblem || window.rrrProblem)(/^refused/i.test(t) ? t.replace(/^refused:?\s*/i, '') : '');
      return t; })
    .catch(() => 'unconfirmed'); // the answer couldn't be read: it most likely arrived
  return Promise.race([req, new Promise(r => setTimeout(() => r('pending'), 350))]);
};

/* RRR site behaviour. Settings live in config.js, releases in releases.js. */
(function(){
  const C = window.RRR_CONFIG || {};
  const R = window.RRR_RELEASES || {upcoming:[],latest:[],merch:[]};
  const $ = (s, el=document) => el.querySelector(s);
  const $$ = (s, el=document) => Array.from(el.querySelectorAll(s));
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  /* ---------- copy buttons ---------- */
  $$('[data-copy]').forEach(btn => btn.addEventListener('click', () => {
    const target = document.getElementById(btn.dataset.copy);
    const text = target ? target.textContent.trim() : '';
    const done = () => { btn.textContent = 'Copied'; setTimeout(() => btn.textContent = 'Copy', 1600); };
    const fallback = () => { const r = document.createRange(); r.selectNodeContents(target); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = 'Selected'; };
    try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
  }));

  /* ---------- sleeve art: real cover when we have it, neon placeholder otherwise ---------- */
  const hues = [['#FF2FA8','#9B5CFF'],['#9B5CFF','#3FD0FF'],['#3FD0FF','#FF2FA8'],['#E0068A','#3A2A7C'],['#7C5CFF','#FF6FD0']];
  function sleeve(title, img){
    let h = 0; for (const ch of String(title)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const [a, b] = hues[h % hues.length];
    const initials = String(title).replace(/[^\p{L}\p{N} ]/gu,'').split(/\s+/).filter(Boolean).slice(0,2).map(w => w[0]).join('').toUpperCase();
    return `<div class="sleeve${img ? ' has-img' : ''}" style="--a:${a};--b:${b};--ang:${h % 360}deg" aria-hidden="true"><span>${esc(initials)}</span>${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.remove();this.parentNode&&this.parentNode.classList.remove('has-img')">` : ''}</div>`;
  }

  /* ---------- catalogue: live data from Bandcamp (assets/catalogue.json, refreshed daily
     by the GitHub updater), falling back to releases.js ---------- */
  const fmtDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
  const viaLabel = u => {
    if (!u || !C.bandcampLabelId || !/bandcamp\.com\/(album|track)\//.test(u) || u.includes('label=')) return u;
    return u + (u.includes('?') ? '&' : '?') + 'label=' + C.bandcampLabelId + '&tab=music';
  };
  function drawCatalogue(latest, merch){
    const up = $('#upcoming-list');
    if (up) {
      const today = new Date().toISOString().slice(0,10);
      const list = (R.upcoming || []).filter(r => r.date > today).sort((a,b) => a.date.localeCompare(b.date));
      up.innerHTML = list.length ? list.map(r => `
        <a class="rcard" ${r.url ? `href="${esc(r.url)}" target="_blank" rel="noopener"` : ''}>
          ${sleeve(r.title, r.image)}
          <div class="rmeta"><span class="rdate">${esc(fmtDate(r.date))}</span><b>${esc(r.title)}</b><span>${esc(r.artist)}</span><small>${esc([r.format, r.where].filter(Boolean).join(' · '))}</small></div>
        </a>`).join('')
        : `<div class="empty panel"><b>No releases announced yet.</b><span>Booked releases appear here with their release date. Artists can <a href="book.html#bandcamp">book a release</a> once booking opens.</span></div>`;
    }
    const bcp = $('#bc-pages');
    if (bcp) bcp.innerHTML = (R.bandcampPages || []).map(b => `
      <a class="mcard panel" href="${esc(b.url)}" target="_blank" rel="noopener">
        <span class="mtype">Bandcamp</span><b>${esc(b.name)}</b><span class="small">${esc(b.genre || '')}</span>
      </a>`).join('') + `<div class="mcard panel ghost-card"><span class="mtype">Coming soon</span><b>Genre pages</b><span class="small">Dedicated Bandcamp pages for specific styles and release types.</span></div>`;
    // Booked releases move from "Coming up" to the latest list on release day and stay at the front for 30 days.
    const todayIso = new Date().toISOString().slice(0,10), monthAgo = new Date(Date.now() - 30*86400000).toISOString().slice(0,10);
    const fresh = (R.upcoming || []).filter(r => r.url && r.date <= todayIso && r.date >= monthAgo).sort((a,b) => b.date.localeCompare(a.date));
    const seen = new Set(fresh.map(r => String(r.title).toLowerCase()));
    latest = fresh.concat(latest.filter(r => !seen.has(String(r.title).toLowerCase())));
    const lat = $('#latest-list');
    if (lat) lat.innerHTML = latest.slice(0, 8).map(r => `
      <a class="rcard" href="${esc(viaLabel(r.url))}" target="_blank" rel="noopener" title="Open ${esc(r.title)} on Bandcamp">
        ${sleeve(r.title, r.image)}
        <div class="rmeta"><b>${esc(r.title)}</b><span>${esc(r.artist)}</span><small class="bc-go">Listen on Bandcamp ↗</small></div>
      </a>`).join('');
    const hist = $('#history-releases');
    if (hist) hist.innerHTML = latest.slice(0, 12).map(r => `<a class="rcard" href="${esc(viaLabel(r.url))}" target="_blank" rel="noopener">${sleeve(r.title, r.image)}<div class="rmeta"><b>${esc(r.title)}</b><span>${esc(r.artist)}</span></div></a>`).join('');
    const legacy = ['Alex Vecchietti','The Subtheory','Honey Beard','Dark Smoke Signal','Eden Future','Alenis','Soapnote','Cybertronix','O.a.G.','Future Analog','MTTM','Le Groupe Fantastique','Dream Invaders','Tenodi Boris','Arkavoid','Ness Daniels','Inner Terror','Lonely Loop','Of What Remains','Kal White','Ashpool','Rain','FM Stranger','nuvolino','LLUVA','Ettore Bandel','KMX VII','Vihana','Tin Gun','Prince Alucard','Delta Wave 82','Daniel Hugh','Le Groupe Fantastique','Your Friend Esteves'];
    const names = [...new Set(latest.map(r => String(r.artist).normalize('NFKC')).concat(legacy).filter(Boolean))];
    const roster = $('#history-artists');
    if (roster) roster.innerHTML = names.map(n => `<span>${esc(n)}</span>`).join('');
    const mq = $('#marquee');
    if (mq) { const row = names.map(n => `<span>${esc(n)}</span>`).join('<i>✦</i>'); mq.innerHTML = row + '<i>✦</i>' + row; }
    const mer = $('#merch-list');
    if (mer) mer.innerHTML = merch.slice(0, 12).map(m => `
      <a class="mcard panel${m.image ? ' has-photo' : ''}" href="${esc(m.url)}" target="_blank" rel="noopener" title="Buy ${esc(m.title)} on Bandcamp">
        ${m.image ? `<div class="mphoto"><img src="${esc(m.image)}" alt="" loading="lazy" onerror="this.parentNode.remove()"></div>` : ''}
        <span class="mtype">${esc(m.type || 'Merch')}</span>
        <b>${esc(m.title)}</b>
        <span class="mprice num">${m.price ? esc(m.price) : 'See Bandcamp'}</span>
        <small class="bc-go">Buy on Bandcamp ↗</small>
      </a>`).join('');
  }
  drawCatalogue(R.latest || [], R.merch || []);
  fetch('assets/catalogue.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(d => {
    if (d && ((d.releases || []).length || (d.merch || []).length)) drawCatalogue((d.releases || []).length ? d.releases : (R.latest || []), (d.merch || []).length ? d.merch : (R.merch || []));
  }).catch(() => {});

  /* ---------- prices: every [data-price] reads from config.prices ---------- */
  const PR = C.prices || {};
  const euro = v => '€' + Number(v).toFixed(2);
  $$('[data-price]').forEach(el => { const v = PR[el.dataset.price]; if (v != null) el.textContent = euro(v); });
  // Compare-the-value calculator: membership for a year + 4 singles
  const cy = $('#calc-year'), cm = $('#calc-month');
  if (cy && PR.artist != null) { const y = PR.artist * 12; cy.textContent = euro(y); if (cm) cm.textContent = euro(y / 12); }
  // Genre dropdowns from config.genres
  $$('select[data-genres]').forEach(sel => { if (sel.options.length) return; sel.innerHTML = '<option value="">Choose a genre…</option>' + (C.genres || []).map(g => `<option>${esc(g)}</option>`).join(''); });
  $$('option[data-price-label]').forEach(o => { const v = PR[o.dataset.priceLabel]; if (v != null) o.textContent = o.textContent.replace(/€[\d.,]+/, euro(v)); });

  /* ---------- beta mode: ?beta=rrr-beta turns forms on for the tester only ---------- */
  const betaStore = { get(){ try { return localStorage.getItem('rrr-beta'); } catch (e) { return null; } }, set(v){ try { v ? localStorage.setItem('rrr-beta', v) : localStorage.removeItem('rrr-beta'); } catch (e) {} } };
  const qp = new URLSearchParams(location.search);
  if (qp.has('beta')) betaStore.set(qp.get('beta') === C.betaKey ? C.betaKey : '');
  const BETA = !!C.betaKey && betaStore.get() === C.betaKey;
  if (BETA) { const tag = document.createElement('div'); tag.className = 'betatag'; tag.textContent = 'BETA MODE · forms are live for you only'; document.body.appendChild(tag); }
  const signupOn = !!(C.signupOpen || BETA), bookingOn = !!(C.bookingOpen || BETA);

  /* ---------- form helpers ---------- */
  const endpoint = C.automationUrl || C.formEndpoint || '';
  const P = C.payments || {};
  function setStatus(el, open, openText, closedText){
    if (!el) return;
    el.classList.toggle('open', open);
    el.innerHTML = `<span class="dot"></span><span>${open ? openText : closedText}</span>`;
  }
  function newMemberId(){
    const alph = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', a = new Uint32Array(5); crypto.getRandomValues(a);
    return 'RRR-' + Array.from(a, x => alph[x % alph.length]).join('');
  }
  // PayPal Payments Standard links: work with just the PayPal email address.
  function paypalUrl(o){
    const q = new URLSearchParams(Object.assign({ business: P.paypalEmail, currency_code: 'EUR', no_shipping: '1', charset: 'utf-8' }, o));
    if (endpoint) q.set('notify_url', C.ipnUrl || endpoint);
    return 'https://www.paypal.com/cgi-bin/webscr?' + q.toString();
  }
  // PayPal checkout with extra ways to pay when a client ID is set, simple link otherwise.
  const PP = C.paypal || {};
  let sdkPromise = null;
  function loadSdk(subscription){
    if (sdkPromise) return sdkPromise;
    const q = new URLSearchParams({ 'client-id': PP.clientId, currency: 'EUR', components: 'buttons' });
    if (subscription) { q.set('vault', 'true'); q.set('intent', 'subscription'); }
    else q.set('enable-funding', 'card,paylater,mybank,sepa,bancontact,ideal,giropay,eps,blik,p24');
    sdkPromise = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://www.paypal.com/sdk/js?' + q; sc.onload = () => res(window.paypal); sc.onerror = rej; document.head.appendChild(sc); });
    return sdkPromise;
  }
  // o: { kind: 'one-off' | 'sub', amount, item, custom, plan, linkParams, note }
  window.rrrPay = (box, o) => payButtons(box, o); // used by other pages (RRR Submit)
  function payButtons(box, o){
    const fallback = () => {
      const params = o.kind === 'sub'
        ? Object.assign({ cmd: '_xclick-subscriptions', item_name: o.item, a3: o.amount.toFixed(2), p3: String(o.period === 'Y' ? 1 : (o.months || 1)), t3: o.period === 'Y' ? 'Y' : 'M', src: '1', custom: o.custom, return: o.returnUrl || '' },
            o.trialMonths ? { a1: '0', p1: String(o.trialMonths), t1: 'M' } : {})
        : { cmd: '_xclick', item_name: o.item.slice(0, 120), amount: o.amount.toFixed(2), custom: o.custom };
      box.innerHTML = `<a class="btn primary" href="${esc(paypalUrl(params))}" target="_blank" rel="noopener">${o.trialMonths ? 'Start your free ' + (o.trialMonths > 1 ? o.trialMonths + ' months' : 'month') + ', then ' : 'Pay '}€${o.amount.toFixed(2)}${o.kind === 'sub' ? (o.period === 'Y' ? '/year' : (o.months || 1) > 1 ? ' every ' + o.months + ' months' : '/month') : ''} with PayPal or card</a> ${o.note ? `<span class="small">${o.note}</span>` : ''}`;
    };
    const useSdk = PP.clientId && (o.kind === 'one-off' || (o.plan && !o.trialMonths && o.period !== 'Y' && (o.months || 1) === 1));
    if (!useSdk) { if (P.paypalEmail) fallback(); return; }
    box.innerHTML = `<div class="pp-sdk"></div>${o.note ? `<p class="small">${o.note}</p>` : ''}`;
    loadSdk(o.kind === 'sub').then(paypal => {
      const cfg = o.kind === 'sub'
        ? { style: { layout: 'vertical', color: 'blue', label: 'subscribe' },
            createSubscription: (d, a) => a.subscription.create({ plan_id: o.plan, custom_id: o.custom }),
            onApprove: d => { box.innerHTML = `<p class="paid"><strong>Membership payment set up.</strong> Welcome to the family.</p>`; } }
        : { style: { layout: 'vertical', color: 'blue' },
            createOrder: (d, a) => a.order.create({ purchase_units: [{ amount: { value: o.amount.toFixed(2), currency_code: 'EUR' }, description: o.item.slice(0, 120), custom_id: String(o.custom || '').slice(0, 120) }] }),
            onApprove: (d, a) => a.order.capture().then(det => {
              box.innerHTML = `<p class="paid"><strong>Paid, thank you.</strong> We'll confirm by email.</p>`;
              if (endpoint) fetch(endpoint, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ form: 'payment', order_id: det.id, status: det.status, amount: o.amount.toFixed(2), item: o.item, custom: o.custom || '', payer_email: (det.payer && det.payer.email_address) || '' }) }).catch(() => {});
              track('Purchase', { value: o.amount, currency: 'EUR' });
            }) };
      paypal.Buttons(cfg).render(box.querySelector('.pp-sdk'));
    }).catch(fallback);
  }

  // Tron-style sounds, made in the browser (no sound files). Off with Aa → "Button sounds".
  const AC = window.AudioContext || window.webkitAudioContext;
  let actx = null;
  const muted = () => { try { return !!JSON.parse(localStorage.getItem('rrr-a11y') || '{}').mute; } catch (e) { return false; } };
  function audio(){ if (!AC || muted()) return null; if (!actx) actx = new AC(); if (actx.state === 'suspended') actx.resume(); return actx; }
  function echoBus(ctx, time, fbk, level){
    const out = ctx.createGain(); out.gain.value = level; out.connect(ctx.destination);
    const d = ctx.createDelay(); d.delayTime.value = time; const fb = ctx.createGain(); fb.gain.value = fbk;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
    d.connect(hp).connect(fb).connect(d); d.connect(out);
    return { out, send: d };
  }
  // Button click: a short digital "zip" with a grid echo
  function blip(){
    try {
      const ctx = audio(); if (!ctx) return; const t = ctx.currentTime + 0.005;
      const bus = echoBus(ctx, 0.07, 0.28, 0.5);
      const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(2100, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.07);
      bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 3;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(bp).connect(g); g.connect(ctx.destination); g.connect(bus.send); o.start(t); o.stop(t + 0.1);
      const s = ctx.createOscillator(), sg = ctx.createGain(); s.type = 'sine';
      s.frequency.setValueAtTime(180, t); s.frequency.exponentialRampToValueAtTime(90, t + 0.08);
      sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.07, t + 0.004); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      s.connect(sg).connect(ctx.destination); s.start(t); s.stop(t + 0.12);
    } catch (e) {}
  }
  // Success: light-cycle power-up sweep, then two bright confirm tones over a sub thump
  function chime(){
    try {
      const ctx = audio(); if (!ctx) return; const t = ctx.currentTime + 0.02;
      const bus = echoBus(ctx, 0.16, 0.4, 0.45);
      const sw = ctx.createOscillator(), sw2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), sg = ctx.createGain();
      sw.type = 'sawtooth'; sw2.type = 'sawtooth'; sw2.detune.value = 14;
      [sw, sw2].forEach(o => { o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.38); o.connect(lp); o.start(t); o.stop(t + 0.45); });
      lp.type = 'lowpass'; lp.Q.value = 12; lp.frequency.setValueAtTime(250, t); lp.frequency.exponentialRampToValueAtTime(7000, t + 0.38);
      sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.12, t + 0.05); sg.gain.setValueAtTime(0.12, t + 0.3); sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.44);
      lp.connect(sg); sg.connect(ctx.destination); sg.connect(bus.send);
      [[659.25, 0.42], [987.77, 0.56]].forEach(([f, at]) => {
        const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), bp = ctx.createBiquadFilter();
        o.type = 'square'; o2.type = 'square'; o2.frequency.value = f * 2; o.frequency.value = f; o2.detune.value = 6;
        bp.type = 'lowpass'; bp.frequency.value = 3800;
        g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(0.1, t + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + at + (at > 0.5 ? 0.7 : 0.16));
        [o, o2].forEach(x => { x.connect(bp); x.start(t + at); x.stop(t + at + 0.75); }); bp.connect(g); g.connect(ctx.destination); g.connect(bus.send);
      });
      const k = ctx.createOscillator(), kg = ctx.createGain(); k.type = 'sine';
      k.frequency.setValueAtTime(110, t + 0.42); k.frequency.exponentialRampToValueAtTime(42, t + 0.7);
      kg.gain.setValueAtTime(0.0001, t + 0.42); kg.gain.exponentialRampToValueAtTime(0.35, t + 0.43); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      k.connect(kg).connect(ctx.destination); k.start(t + 0.42); k.stop(t + 0.85);
    } catch (e) {}
  }
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('.btn, button, [role=tab], .copy');
    if (b && !b.disabled && !b.closest('fieldset[disabled]') && b.type !== 'submit') blip();
  }, true);
  document.addEventListener('submit', () => blip(), true);
  window.rrrChime = chime;
  async function send(form, statusEl, kind, extra, checkSaved){
    const data = new URLSearchParams();
    new FormData(form).forEach((v, k) => data.append(k, v));
    data.append('form', kind);
    Object.entries(extra || {}).forEach(([k, v]) => data.append(k, v));
    try {
      if (/script\.google(usercontent)?\.com/.test(endpoint)) {
        // Google Apps Script: the response can't be read cross-site and the script takes a few seconds
        // (it writes the sheet and sends emails). Show the confirmation as soon as the request is on its way;
        // keepalive lets it finish even if the person leaves the page. Only a network failure is reported.
        const btn = form.querySelector('[type=submit]'); if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = 'Sending…'; }
        try {
          const response = await window.rrrSend(endpoint, data);
          if (checkSaved && (/^(refused|error)/i.test(response) || !await checkSaved())) throw new Error('Booking not verified');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label || btn.textContent; }
        }
      } else {
        const res = await fetch(endpoint, { method: 'POST', body: data, headers: { 'Accept': 'application/json' } });
        if (!res.ok) throw new Error(res.status);
        if (checkSaved && !await checkSaved()) throw new Error('Booking not verified');
      }
      statusEl.classList.add('open');
      statusEl.innerHTML = `<span class="dot"></span><span><strong>Sent ✓</strong> Check your email: we confirm everything there.</span>`;
      form.reset();
      chime();
      try { statusEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      return true;
    } catch (e) {
      statusEl.classList.remove('open');
      statusEl.innerHTML = checkSaved
        ? `<span class="dot"></span><span><strong>Payment is unavailable for this request.</strong> Check your booking details or email ${esc(C.email)}.</span>`
        : `<span class="dot"></span><span><strong>That didn't send.</strong> Check your connection and try again, or email ${esc(C.email)}.</span>`;
      return false;
    }
  }


  /* ---------- reading and accessibility options (saved on this device only) ---------- */
  (function(){
    const root = document.documentElement, btn = $('#a11y-btn'), panel = $('#a11y-panel');
    const mainEl = document.querySelector('main'); if (mainEl && !document.getElementById('content')) mainEl.id = mainEl.id || 'content';
    const skip = $('.skip'); if (skip && mainEl) skip.href = '#' + mainEl.id;
    const load = () => { try { return JSON.parse(localStorage.getItem('rrr-a11y') || '{}'); } catch (e) { return {}; } };
    const save = o => { try { localStorage.setItem('rrr-a11y', JSON.stringify(o)); } catch (e) {} };
    const font = () => { if (!$('#a11y-font')) { const l = document.createElement('link'); l.id = 'a11y-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap'; document.head.appendChild(l); } };
    const apply = o => {
      ['easy', 'big', 'contrast', 'still', 'mute'].forEach(k => root.classList.toggle('a11y-' + k, !!o[k]));
      if (o.easy) font();
      $$('video').forEach(v => { try { o.still ? v.pause() : (v.autoplay && v.play().catch(() => {})); } catch (e) {} });
    };
    let st = load(); apply(st);
    if (!btn || !panel) return;
    $$('[data-a11y]', panel).forEach(c => { c.checked = !!st[c.dataset.a11y]; c.addEventListener('change', () => { st[c.dataset.a11y] = c.checked; save(st); apply(st); }); });
    const close = () => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    const place = () => { const r = btn.getBoundingClientRect(), w = panel.offsetWidth || 300; panel.style.top = Math.round(r.bottom + 8) + 'px'; panel.style.left = Math.round(Math.max(16, Math.min(innerWidth - w - 16, r.right - w))) + 'px'; };
    btn.addEventListener('click', e => { e.stopPropagation(); const open = panel.hidden; panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) { place(); const f = panel.querySelector('input'); if (f) f.focus(); } });
    addEventListener('resize', () => { if (!panel.hidden) place(); }); addEventListener('scroll', () => { if (!panel.hidden) close(); }, { passive: true });
    document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target)) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { close(); btn.focus(); } });
    // Read aloud with the browser's own voice (selected text, or the main page text)
    const rd = $('#a11y-read'), synth = window.speechSynthesis;
    if (!rd) return;
    if (!synth) { rd.hidden = true; return; }
    rd.addEventListener('click', () => {
      if (synth.speaking) { synth.cancel(); rd.textContent = '🔊 Read this page aloud'; return; }
      const sel = String(window.getSelection ? window.getSelection() : '').trim();
      const txt = (sel || (mainEl ? mainEl.innerText : document.body.innerText)).replace(/\s+/g, ' ').slice(0, 30000);
      const lang = (document.documentElement.lang || 'en').slice(0, 2);
      const chunks = txt.match(/[^.!?]+[.!?]*/g) || [txt];
      chunks.forEach((c, i) => { const u = new SpeechSynthesisUtterance(c.trim()); u.lang = lang; u.rate = 0.95; if (i === chunks.length - 1) u.onend = () => { rd.textContent = '🔊 Read this page aloud'; }; synth.speak(u); });
      rd.textContent = '⏹ Stop reading';
    });
  })();
  /* ---------- sign-up → member ID → PayPal subscription ---------- */
  const signup = $('#signup');
  const isDemoEmail = e => { const x = String(e || '').trim().toLowerCase(); return !!C.demoEmailPrefix && x.indexOf(C.demoEmailPrefix) === 0 && /@gmail\.com$/.test(x); };
  const isFan = () => !!($('#type-fan') && $('#type-fan').checked);
  const statsPro = () => !isFan() && !!($('#f-statspro') && $('#f-statspro').checked);
  // Founding artists arrive from their invite email with ?founder=1 (remembered for this visit)
  // Free-trial links (?trial=CODE, codes listed in config.trialCodes): first month(s) free, no obligation
  const trialCode = (() => { const T = C.trialCodes || {}; let c = (location.search.match(/[?&]trial=([A-Za-z0-9_-]+)/) || [])[1]; c = c ? c.toUpperCase() : ''; try { if (c && T[c]) sessionStorage.setItem('rrr-trial', c); else c = sessionStorage.getItem('rrr-trial') || ''; } catch (e) {} return T[c] ? c : ''; })();
  const trialMonthsFor = () => trialCode ? Number((C.trialCodes || {})[trialCode]) || 1 : 0;
  const founderMode = (() => { let f = /[?&]founder=1\b/.test(location.search); try { if (f) sessionStorage.setItem('rrr-founder', '1'); else f = sessionStorage.getItem('rrr-founder') === '1'; } catch (e) {} return f; })();
  const billMonths = () => { if (isFan()) return 1; const r = $('input[name=billing]:checked'); return r ? (Number(r.dataset.months) || 1) : 1; };
  const yearly = () => billMonths() === 12;
  const monthly = () => ((C.membershipPrices || {})[isFan() ? 'fan' : 'artist'] || 0);
  const addOn = () => statsPro() && !founderMode ? ((C.prices || {}).statsPro || 0) : 0;
  const price = () => { const m = billMonths(); return (m === 12 ? ((C.yearly || {}).artist || monthly() * 12) : monthly() * m) + addOn() * m; };
  (function(){
    const fb = $('#founder-box'); if (fb) fb.hidden = !founderMode;
    // Founders get stats included; free-trial codes cover membership only (Stats Pro can be added later from the dashboard)
    if (founderMode || trialCode) { const sp = $('#f-statspro'); if (sp) { sp.checked = false; const l = sp.closest('label'); if (l) l.hidden = true; } }
    const a = Number((C.membershipPrices || {}).artist || 2), yr = Number((C.yearly || {}).artist || a * 12);
    $$('[data-billing]').forEach(el => { const m = Number(el.dataset.billing) || 1; const v = m === 12 ? yr : a * m;
      el.textContent = (m === 1 ? '€' + v.toFixed(2) + ' a month' : m === 12 ? '€' + v.toFixed(0) + ' a year' : '€' + v.toFixed(0) + ' every ' + m + ' months') + (founderMode ? ', first month free' : trialCode ? ', first ' + (trialMonthsFor() > 1 ? trialMonthsFor() + ' months' : 'month') + ' free' : ''); });
  })();
  (function(){ const cb = $('#f-statspro'), ln = $('.statslink'); if (cb && ln) cb.addEventListener('change', () => { ln.hidden = !cb.checked; }); })();
  if (signup) {
    // Optional profile picture: shrunk in the browser to a 400px square JPEG so it fits in the sign-up message
    const ph = $('#f-photo'), phData = $('#f-photo-data'), phPrev = $('#f-photo-prev');
    if (ph && phData) ph.addEventListener('change', () => {
      const f = ph.files && ph.files[0]; phData.value = ''; if (phPrev) phPrev.hidden = true;
      if (!f || !/^image\//.test(f.type)) return;
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 400;
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 400, 400);
        let q = 0.85, d = c.toDataURL('image/jpeg', q);
        while (d.length > 45000 && q > 0.4) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
        phData.value = d; if (phPrev) { phPrev.src = d; phPrev.hidden = false; } URL.revokeObjectURL(url);
      };
      img.src = url;
    });
    const open = !!(signupOn && endpoint);
    $('#signup-fields').disabled = !open;
    setStatus($('#signup-status'), open, '<strong>Sign-up is open.</strong> Fill in the form, then set up your monthly payment.',
      '<strong>Coming soon.</strong> Sign-up isn\'t open yet. Follow us below to hear when it opens.');
    const setArtistReq = () => { ['#f-ai', '#f-link'].forEach(q => { const el = $(q); if (el) el.required = !isFan(); }); };
    $$('input[name=type]', signup).forEach(r => r.addEventListener('change', () => { signup.classList.toggle('fan', isFan()); setArtistReq(); renderPay(); }));
    setArtistReq();
    const sd = $('#f-sign-date'); if (sd) sd.textContent = new Date().toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
    const tv = $('#f-terms-v'); if (tv) tv.textContent = C.termsVersion || '';
    signup.addEventListener('submit', async e => {
      e.preventDefault();
      if (!open) return;
      if (!signup.checkValidity()) { signup.reportValidity(); return; }
      const id = newMemberId(), fan = isFan(), amt = price(), sp = statsPro() || (founderMode && !fan), bm = fan ? 1 : billMonths();
      const em = ((signup.querySelector('[name=email]') || {}).value || '').trim();
      const who = ((signup.querySelector('[name=artist]') || {}).value || (signup.querySelector('[name=name]') || {}).value || '').trim();
      const ok = await send(signup, $('#signup-status'), 'signup', { member_id: id, type: fan ? 'fan' : 'artist', founder: founderMode && !fan ? 'yes' : '', ...(trialCode && !((signup.querySelector('[name=referred_by]') || {}).value || '').trim() ? { referred_by: 'trial:' + trialCode } : {}), ...(trialCode && !founderMode ? { trial_code: trialCode, trial_months: trialMonthsFor() } : {}), billing: ({1: 'monthly', 3: '3 months', 6: '6 months', 9: '9 months', 12: 'yearly'})[bm] || 'monthly',
        terms_version: C.termsVersion || '', signed_at: new Date().toISOString(), user_agent: navigator.userAgent.slice(0, 250), signed_on_page: location.href.split('?')[0] });
      if (!ok) return;
      try { localStorage.setItem('rrr-member-id', id); } catch (e) {}
      const demo = isDemoEmail(em), dash = `member.html?id=${encodeURIComponent(id)}`;
      const done = document.createElement('div'); done.className = 'signup-done'; done.setAttribute('role', 'status');
      done.innerHTML = `
        <div class="neonmotto"><video src="assets/welcome-neon.mp4" poster="assets/welcome-neon.jpg" autoplay muted loop playsinline aria-hidden="true"></video><span class="sr">Welcome to the family.</span></div>
        <h3>You're in${who ? ', ' + esc(who) : ''}! 🎉</h3>
        <div class="idbox"><span class="small">Your member ID</span><b class="num" id="new-id">${esc(id)}</b><button type="button" class="copy" data-copy="new-id">Copy</button></div>
        <p>We've emailed <b>${esc(em)}</b> your welcome email and a copy of your signed agreement. Not there in a few minutes? Check spam.</p>
        ${demo ? '<p class="paid"><strong>Demo account: payment skipped.</strong> Your account is active straight away.</p>' : '<div class="done-pay"></div>'}
        <p class="label" style="margin-top:14px">What next</p>
        <ol class="nextsteps">
          ${demo ? '' : '<li><b>Set up your payment</b> with the button above. Your account goes live when it arrives.</li>'}
          <li><a href="${esc(dash)}"><b>Open your member dashboard</b></a>: your belt, points and releases. Save it to your home screen.</li>
          ${fan ? '<li><a href="cards.html"><b>Start collecting Synth Stars cards</b></a></li>' : '<li><a href="series.html#linking"><b>Link your Bandcamp to RRR</b></a>: recommended for Bandcamp releases. Linked artists get free RRR VIP, plus Bandcamp Pro with password linking.</li><li><a href="book.html"><b>Book your first release</b></a></li>'}
        </ol>
        <div class="ctas-left"><a class="btn primary" href="${esc(dash)}">Open my dashboard</a></div>`;
      const fields = $('#signup-fields'); fields.hidden = true;
      fields.insertAdjacentElement('beforebegin', done);
      $('#signup-status').innerHTML = '';
      const cp = done.querySelector('.copy'); if (cp) cp.addEventListener('click', () => { try { navigator.clipboard.writeText(id); cp.textContent = 'Copied ✓'; } catch (e) {} });
      if (!demo) { const pay = $('.pay', signup); if (pay) done.querySelector('.done-pay').appendChild(pay); renderPay(id, fan, amt, sp, { months: bm, founder: founderMode && !fan }); }
      try { done.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
      track('CompleteRegistration', { content_name: fan ? 'fan' : 'artist' });
    });
  }
  function renderPay(memberId, fan, amt, sp, opt){
    opt = opt || {};
    const months = opt.months || (opt.yearly ? 12 : 1), per = months === 12 ? 'year' : months > 1 ? months + ' months' : 'month', trial = opt.founder ? (((C.founder || {}).trialMonths) || 1) : trialMonthsFor();
    const box = $('#paypal-buttons'); if (!box) return;
    $('#pay-note').hidden = !!memberId;
    if (!memberId) { box.innerHTML = ''; return; }
    const dash = `member.html?id=${encodeURIComponent(memberId)}`;
    let btn = '';
    if (P.membershipVia === 'bandcamp' && P.bandcampSubscribeUrl) {
      btn = `<a class="btn primary" href="${esc(P.bandcampSubscribeUrl)}" target="_blank" rel="noopener">Subscribe on Bandcamp</a>`;
    }
    box.innerHTML = `<div class="welcome"><p><strong>${trial ? 'Start your free ' + (trial > 1 ? trial + ' months' : 'month') : 'Set up your payment'}${amt ? ': ' + (trial ? 'then ' : '') + '€' + Number(amt).toFixed(2) + (months > 1 && months < 12 ? ' every ' + per : '/' + per) : ''}.</strong></p>${trial ? '<p class="small">PayPal takes nothing today. Your first payment is in ' + (trial > 1 ? trial + ' months' : 'a month') + '.' + (opt.founder ? '' : ' We email you a week before it starts.') + ' Cancel any time before then and you pay nothing.</p>' : ''}<p class="small">On a phone, open PayPal in Safari or Chrome, not inside WhatsApp or Instagram.</p><div class="paybox">${btn}</div>
      <p class="small">Your member ID is <b class="num">${esc(memberId)}</b>. Keep it: it opens your <a href="${esc(dash)}">member dashboard</a>.</p></div>`;
    if (!btn && amt) payButtons(box.querySelector('.paybox'), { kind: 'sub', amount: amt, item: `RRR ${fan ? 'Fan' : opt.founder ? 'Founding Artist' : 'Artist'} Membership${months === 12 ? ' (yearly)' : months > 1 ? ' (every ' + months + ' months)' : ''}${sp && !opt.founder ? ' + Stats Pro' : ''}`, custom: memberId,
      plan: ((PP.plans || {})[fan ? 'fan' : 'artist']) || '', returnUrl: (C.siteUrl || '') + dash, period: months === 12 ? 'Y' : 'M', months: months === 12 ? 1 : months, trialMonths: trial });
  }
  renderPay();

  /* ---------- booking page ---------- */
  const tabs = $$('.tabs [role=tab]');
  if (tabs.length) {
    const show = id => {
      tabs.forEach(t => { const on = t.dataset.panel === id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
      $$('.tabpanel').forEach(p => p.hidden = p.id !== 'panel-' + id);
    };
    tabs.forEach(t => t.addEventListener('click', () => { show(t.dataset.panel); history.replaceState(null, '', '#' + t.dataset.panel); }));
    const start = (location.hash || '').slice(1);
    const legacyDestination = ['bandcamp', 'streaming'].includes(start) ? start : '';
    show(legacyDestination ? 'release' : tabs.some(t => t.dataset.panel === start) ? start : tabs[0].dataset.panel);

    const open = !!(bookingOn && endpoint);
    const fees0 = C.uploadFees || {};
    $$('.booking-form').forEach(f => {
      $('fieldset', f).disabled = !open;
      const st = $('.status', f);
      setStatus(st, open, '<strong>Booking is open.</strong> We confirm every booking by email.',
        '<strong>Coming soon.</strong> Booking opens when RRR membership launches. You can still use the deadline planner.');
      const pl = $('.paylink', f), sel = $('select[name=format]', f);
      const destination = $('[name=destination]', f);
      const tracks = $('[data-release-tracks]', f);
      const trackRows = () => Array.from(tracks.children);
      const previous = $('[name=previously_released]', f);
      const toggleFields = (selector, enabled) => {
        const section = $(selector, f);
        section.hidden = !enabled;
        section.disabled = !enabled;
      };
      const updateTracks = () => {
        const rows = trackRows(), showIds = previous.value === 'yes';
        toggleFields('[data-previous-release]', showIds);
        rows.forEach((row, i) => {
          $('[data-track-heading]', row).textContent = 'Track ' + (i + 1);
          $('[data-track-action=up]', row).disabled = i === 0;
          $('[data-track-action=down]', row).disabled = i === rows.length - 1;
          $('[data-track-action=remove]', row).disabled = rows.length === 1;
          $('[data-track-isrc]', row).hidden = !showIds;
          $('[data-track-field=isrc]', row).disabled = !showIds;
        });
        $('[data-add-track]', f).disabled = rows.length >= 50;
      };
      const addTrack = () => {
        const row = $('#release-track').content.firstElementChild.cloneNode(true);
        tracks.appendChild(row);
        updateTracks();
        return row;
      };
      if (destination) {
        if (legacyDestination) destination.value = legacyDestination;
        const updateDestination = () => {
          const bandcamp = destination.value !== 'streaming';
          f.dataset.kind = bandcamp ? 'bandcamp-release' : 'streaming-release';
          toggleFields('[data-bandcamp-fields]', bandcamp);
          toggleFields('[data-streaming-fields]', destination.value !== 'bandcamp');
          $('[data-bandcamp-prices]', f).hidden = !bandcamp;
          $('[data-streaming-prices]', f).hidden = bandcamp;
        };
        updateDestination();
        const aiOptions = $$('[name=ai_use]', f);
        const updateAiDetails = () => toggleFields('[data-ai-details]', aiOptions.some(
          option => option.checked && option.value !== 'none'));
        aiOptions.forEach(option => option.addEventListener('change', updateAiDetails));
        updateAiDetails();
        addTrack();
        destination.addEventListener('change', updateDestination);
        previous.addEventListener('change', updateTracks);
        $('[data-add-track]', f).addEventListener('click', () => $('[data-track-field=title]', addTrack()).focus());
        tracks.addEventListener('click', event => {
          const action = event.target.closest('[data-track-action]');
          if (!action || action.disabled) return;
          const row = action.closest('.release-track');
          if (action.dataset.trackAction === 'up') tracks.insertBefore(row, row.previousElementSibling);
          if (action.dataset.trackAction === 'down') tracks.insertBefore(row.nextElementSibling, row);
          if (action.dataset.trackAction === 'remove') {
            const next = row.nextElementSibling || row.previousElementSibling;
            row.remove();
            $('[data-track-field=title]', next).focus();
          } else {
            $('[data-track-field=title]', row).focus();
          }
          updateTracks();
        });
        f.addEventListener('reset', () => setTimeout(() => {
          if (legacyDestination) destination.value = legacyDestination;
          updateDestination();
          tracks.replaceChildren();
          addTrack();
          updateAiDetails();
          destination.dispatchEvent(new Event('change'));
        }, 0));
      }
      $$('[data-year]', f).forEach(x => { x.textContent = new Date().getFullYear(); });
      const an = f.querySelector('[name=artist]'); if (an) an.addEventListener('input', () => $$('[data-artistname]', f).forEach(x => { x.textContent = an.value.trim() || 'your artist name'; }));
      // Bandcamp: show upload steps or "what we need", depending on who uploads
      const ub = $$('input[name=upload_by]', f);
      if (ub.length) { const showUb = () => { const v = (ub.find(r => r.checked) || {}).value; $$('[data-upload]', f).forEach(d => { d.hidden = !!v && d.dataset.upload !== v; if (v && d.dataset.upload === v) d.open = true; }); const al = $('#bc-assets', f); if (al) al.required = v === 'rrr'; }; ub.forEach(r => r.addEventListener('change', showUb)); showUb(); }
      // Check availability for the preferred date.
      const slotField = { 'bandcamp-release': 'release_date', 'streaming-release': 'release_date', 'youtube-upload': 'premiere_date', 'social-post': 'preferred_date' }[f.dataset.kind];
      const dateIn = slotField ? f.querySelector(`input[name=${slotField}]`) : null;
      let slotOk = true;
      if (dateIn && endpoint) {
        const msg = document.createElement('span'); msg.className = 'slotmsg small'; msg.setAttribute('aria-live', 'polite'); dateIn.insertAdjacentElement('afterend', msg);
        const check = () => {
          const d = dateIn.value, kind = f.dataset.kind;
          if (!d) { msg.textContent = ''; dateIn.setCustomValidity(''); return; }
          msg.textContent = 'Checking…'; slotOk = false;
          const chs = f.dataset.kind === 'social-post' ? $$('input[name=platform]:checked', f).map(x => x.value).join(',') : '';
          if (f.dataset.kind === 'social-post' && !chs) { msg.textContent = 'Pick where it should go to check the date.'; slotOk = true; dateIn.setCustomValidity(''); return; }
          fetch(endpoint + (endpoint.includes('?') ? '&' : '?') + 'slot=' + encodeURIComponent(f.dataset.kind) + '&date=' + d + (chs ? '&ch=' + encodeURIComponent(chs) : '')).then(r => r.json()).then(j => {
            if (dateIn.value !== d || f.dataset.kind !== kind) return;
            if (j.ok && !j.free && j.full) { slotOk = false; dateIn.setCustomValidity('Some of your picks are full that day.'); msg.innerHTML = '<b class="no">Full that day:</b> ' + j.full.map(x => esc(x.label) + (x.next ? ' (next free ' + esc(x.next) + ')' : '')).join(', ') + '. Untick it or pick another date.'; return; }
            if (!j.ok || j.free) { slotOk = true; dateIn.setCustomValidity(''); msg.innerHTML = '<b class="ok">✓ ' + esc(new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' })) + ' is free.</b>' + (destination ? ' RRR confirms it after approval.' : " It's yours when you pay."); return; }
            slotOk = false; dateIn.setCustomValidity('That date is taken. Pick another date.');
            msg.innerHTML = '<b class="no">Taken.</b> ' + (j.next ? 'Next free day: <button type="button" class="copy">Use ' + esc(j.next) + '</button>' : 'Pick another date.');
            const b = msg.querySelector('button'); if (b) b.addEventListener('click', () => { dateIn.value = j.next; check(); });
          }).catch(() => { slotOk = true; dateIn.setCustomValidity(''); msg.textContent = destination ? 'Availability could not be checked. RRR confirms the date after review.' : 'Couldn\'t check the date right now. We\'ll confirm it when you pay.'; });
        };
        dateIn.addEventListener('change', check);
        if (f.dataset.kind === 'social-post') $$('input[name=platform]', f).forEach(x => x.addEventListener('change', () => { if (dateIn.value) check(); }));
        // Availability calendar: free days in green, taken in red, too soon in grey. Click a free day to pick it.
        const DL = C.deadlines || {};
        const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const earliest = () => {
          const lead = destination && destination.value !== 'bandcamp' ? DL.streamingAssetsDays ?? 21 :
            { 'bandcamp-release': DL.bandcampAssetsDays ?? 14, 'youtube-upload': 3, 'social-post': 3 }[f.dataset.kind] ?? 3;
          const day = new Date();
          day.setHours(12, 0, 0, 0);
          day.setDate(day.getDate() + lead);
          return day;
        };
        let first = earliest();
        dateIn.min = isoOf(first);
        const cal = document.createElement('div'); cal.className = 'slotcal'; msg.insertAdjacentElement('afterend', cal);
        let full = new Set(), loaded = false, month = new Date(first.getFullYear(), first.getMonth(), 1);
        let minMonth = month;
        const draw = () => {
          const y = month.getFullYear(), m = month.getMonth(), days = new Date(y, m + 1, 0).getDate(), off = (new Date(y, m, 1).getDay() + 6) % 7;
          let h = `<div class="calhead"><button type="button" data-nav="-1" aria-label="Previous month"${month <= minMonth ? ' disabled' : ''}>‹</button><b>${month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b><button type="button" data-nav="1" aria-label="Next month">›</button></div>`;
          h += '<div class="calgrid">' + ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(x => `<span class="dow">${x}</span>`).join('') + '<span></span>'.repeat(off);
          for (let d = 1; d <= days; d++) {
            const dt = new Date(y, m, d, 12), k = isoOf(dt), soon = dt < first, taken = full.has(k), sel = dateIn.value === k;
            const state = soon ? 'too soon' : taken ? 'taken' : 'free';
            h += `<button type="button" class="day ${soon ? 'soon' : taken ? 'taken' : 'free'}${sel ? ' sel' : ''}" data-d="${k}"${soon || taken ? ' disabled' : ''} aria-label="${dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}: ${state}">${d}</button>`;
          }
          h += `</div><div class="callegend"><span class="free">Free</span><span class="taken">Taken</span><span class="soon">Too soon</span>${loaded ? '' : '<em>checking dates…</em>'}</div>`;
          cal.innerHTML = h;
          cal.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => { const n = new Date(month); n.setMonth(n.getMonth() + Number(b.dataset.nav)); if (n < minMonth) return; month = n; draw(); }));
          cal.querySelectorAll('.day.free').forEach(b => b.addEventListener('click', () => { dateIn.value = b.dataset.d; dateIn.dispatchEvent(new Event('change')); }));
        };
        let calendarRequest = 0;
        const loadSlots = () => {
          const request = ++calendarRequest;
          full = new Set();
          loaded = false;
          draw();
          fetch(endpoint + (endpoint.includes('?') ? '&' : '?') + 'slots=' + encodeURIComponent(f.dataset.kind))
            .then(r => r.json()).then(j => { if (request === calendarRequest) full = new Set(j.full || []); })
            .catch(() => {}).finally(() => { if (request === calendarRequest) { loaded = true; draw(); } });
        };
        loadSlots();
        if (destination) destination.addEventListener('change', () => {
          first = earliest();
          dateIn.min = isoOf(first);
          minMonth = new Date(first.getFullYear(), first.getMonth(), 1);
          if (month < minMonth) month = minMonth;
          loadSlots();
          check();
        });
        dateIn.addEventListener('change', () => { if (dateIn.value) { const d = new Date(dateIn.value + 'T12:00:00'); month = new Date(d.getFullYear(), d.getMonth(), 1); } draw(); });
      }
      // Founding artists pay founder upload prices: we look up the member ID they type
      let isFounder = false, freeRelease = false, isMember = null, memberFree = false, founderRequest = 0;
      const ff = ((C.founder || {}).fees) || {};
      const PRc = C.prices || {}, payg = { single: PRc.paygSingle, ep: PRc.paygEp, album: PRc.paygAlbum };
      const emIn = f.querySelector('[name=email]');
      const showMembership = () => {
        const note = $('.payg-note', f), agreement = $('.payg-agree', f);
        if (note) note.hidden = isMember !== false;
        if (agreement) { agreement.hidden = isMember !== false; $('input', agreement).required = isMember === false; }
        const included = $('.member-free-note', f), founder = $('.founder-note', f);
        if (included) included.hidden = !memberFree;
        if (founder) founder.hidden = !isFounder;
        let reward = $('.free-note', f);
        if (!reward && freeRelease && emIn) {
          reward = document.createElement('p');
          reward.className = 'small free-note';
          reward.textContent = 'Black Belt reward: this release upload is free.';
          emIn.closest('label').insertAdjacentElement('afterend', reward);
        }
        if (reward) reward.hidden = !freeRelease || memberFree;
      };
      const checkFounder = async () => {
        const request = ++founderRequest;
        const email = (emIn?.value || '').trim().toLowerCase();
        const d = $('[name=release_date]', f)?.value || '';
        const kind = f.dataset.kind;
        if (!endpoint || !email.includes('@')) {
          isMember = null;
          isFounder = freeRelease = memberFree = false;
          showMembership();
          return;
        }
        try {
          const url = new URL(endpoint, location.href);
          url.searchParams.set('isfounder', email);
          url.searchParams.set('kind', kind);
          url.searchParams.set('d', d);
          const response = await fetch(url);
          if (!response.ok) throw new Error('Membership lookup failed');
          const info = await response.json();
          if (request !== founderRequest) return;
          isMember = !!info.member;
          memberFree = !!info.memberFree && !!destination;
          isFounder = !!info.founder;
          freeRelease = !!info.freeRelease && !!destination;
        } catch {
          if (request !== founderRequest) return;
          isMember = null;
          isFounder = freeRelease = memberFree = false;
        }
        showMembership();
      };
      if (emIn) emIn.addEventListener('change', checkFounder);
      if (destination) {
        destination.addEventListener('change', checkFounder);
        $('[name=release_date]', f).addEventListener('change', checkFounder);
      }
      const amount = () => { const key = (pl && pl.dataset.amount) ? pl.dataset.amount : (sel ? sel.value : null); if (key == null) return null; if (memberFree && /^(single|ep|album)$/.test(key)) return 0; if (freeRelease && /^(single|ep|album)$/.test(key)) return 0; if (isMember === false && /release/.test(f.dataset.kind) && payg[key] != null) return payg[key]; return isFounder && ff[key] != null ? ff[key] : fees0[key]; };
      f.addEventListener('submit', async e => {
        e.preventDefault();
        if (!open) return;
        if (!destination && !f.reportValidity()) return;
        const val = n => ((f.querySelector(`[name=${n}]`) || {}).value || '').trim();
        const title = val('title'), email = val('email');
        const date = val('release_date') || val('premiere_date') || val('preferred_date') || val('date');
        if (destination) {
          const count = trackRows().length;
          const format = sel.value;
          if ((format === 'single' && count !== 1) || (format === 'ep' && (count < 2 || count > 5)) ||
              (format === 'album' && count < 6)) {
            sel.setCustomValidity('Choose a format that matches the number of tracks.');
            sel.reportValidity();
            sel.setCustomValidity('');
            return;
          }
          const choice = destination.value;
          await checkFounder();
          if (choice !== destination.value || email !== val('email') || date !== val('release_date')) {
            st.classList.add('open');
            st.textContent = 'Your booking details changed. Please submit again.';
            return;
          }
          if (isMember === null) {
            st.classList.add('open');
            st.textContent = 'Membership and pricing could not be checked. Please try again.';
            return;
          }
          if (!f.reportValidity()) return;
        }
        const destinationValue = destination?.value;
        const release = /release/.test(f.dataset.kind), demo = isDemoEmail(email), amt = amount();
        const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        const bookingId = 'BK-' + Array.from(crypto.getRandomValues(new Uint8Array(release && amt ? 12 : 6)), x => alphabet[x % alphabet.length]).join('');
        const checkoutReady = async () => {
          const url = new URL(endpoint, location.href);
          url.searchParams.set('release_checkout', bookingId);
          url.searchParams.set('amount', amt);
          for (let attempt = 0; attempt < 5; attempt++) {
            try {
              const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(4000) });
              if (response.ok && (await response.json()).ready === true) return true;
            } catch (e) { /* Apps Script can take a few seconds to save the request. */ }
            if (attempt < 4) await new Promise(resolve => setTimeout(resolve, 800));
          }
          return false;
        };
        const extra = amt ? { booking_id: bookingId } : memberFree ? { member_free: 'yes' } : freeRelease ? { free_release: 'yes' } : {};
        if (destination) {
          extra.release_tracks = JSON.stringify(trackRows().map(row => Object.fromEntries(
            $$('[data-track-field]:enabled', row).map(field => [field.dataset.trackField, field.value.trim()]))));
          if (destinationValue === 'both') extra.also_streaming = 'yes';
          if (JSON.stringify(Object.fromEntries(new FormData(f))).length + extra.release_tracks.length > 40000) {
            st.classList.add('open');
            st.textContent = 'This release has too much text for one booking. Shorten the track or release notes and try again.';
            return;
          }
        }
        const ok = await send(f, st, f.dataset.kind, extra,
          release && amt && !demo ? checkoutReady : null);
        if (!ok) return;
        track('Schedule', { content_name: f.dataset.kind });
        const kindName = destination ? { bandcamp: 'Bandcamp release', streaming: 'Streaming release', both: 'Bandcamp and streaming release' }[destinationValue] : (($('[role=tab][aria-selected=true]') || {}).textContent || f.dataset.kind.replace('-', ' ')).trim();
        const nice = d => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
        const steps = [];
        if (amt && !demo) steps.push(release ? 'Pay below to send your release for review.' : '<b>Pay below to confirm your date.</b> First to pay gets it.');
        if (release) steps.push('RRR will review your release and email you the decision. Wait for approval before scheduling your release.');
        else steps.push('Watch your email: we confirm everything there.');
        const done = document.createElement('div'); done.className = 'signup-done'; done.setAttribute('role', 'status');
        done.innerHTML = `<h3>${release ? 'Release request sent' : demo || !amt ? 'Booked! 🎉' : 'Almost there! 🎉'}</h3>
          <div class="idbox"><span class="small">Booking</span><b class="num">${esc(amt ? bookingId : kindName)}</b></div>
          <p><b>${esc(kindName)}</b>${title ? ': ' + esc(title) : ''}${date ? (release ? ' · Preferred date ' : ' · ') + esc(nice(new Date(date + 'T12:00:00'))) : ''}</p>
          ${demo && release ? '<p class="paid"><strong>Demo request:</strong> no payment or date reservation.</p>' : demo && amt ? '<p class="paid"><strong>Demo booking:</strong> no payment needed. It confirms automatically and you get a [DEMO] confirmation email.</p>' : ''}
          <div class="done-pay"></div>
          <p class="label" style="margin-top:6px">What next</p>
          <ol class="nextsteps">${steps.map(x => '<li>' + x + '</li>').join('')}</ol>
          <div class="ctas-left"><button type="button" class="btn ghost" data-again>Book something else</button> ${/release/.test(f.dataset.kind) ? '<a class="btn ghost" href="release-policy.html">Release checklist</a>' : '<a class="btn ghost" href="member.html">My dashboard</a>'}</div>`;
        const fs = $('fieldset', f); fs.hidden = true; fs.insertAdjacentElement('beforebegin', done); st.innerHTML = ''; st.classList.remove('open');
        if (pl && amt && !demo) { done.querySelector('.done-pay').appendChild(pl); pl.hidden = false;
          payButtons(pl, { kind: 'one-off', amount: amt, item: `RRR ${f.dataset.kind.replace('-', ' ')}: ${title} (${bookingId})`, custom: bookingId, note: release ? `Booking ${bookingId}. Payment sends your release for review. RRR confirms the date by email after approval.` : `Booking ${bookingId}. Your date is only confirmed when payment arrives: first to pay gets the date. You'll get a confirmation email.` }); }
        done.querySelector('[data-again]').addEventListener('click', () => { if (pl && pl.parentNode !== f) { pl.hidden = true; pl.innerHTML = ''; fs.appendChild(pl); } done.remove(); fs.hidden = false; f.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
        try { done.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
      });
    });

    // Fee display from config
    const fees = C.uploadFees || {};

  }

  /* ---------- deadline planner (always active) ---------- */
  const plan = $('#planner');
  if (plan) {
    const D = C.deadlines || {};
    const dateIn = $('#pl-date'), out = $('#pl-out');
    const d0 = new Date(); d0.setDate(d0.getDate() + 70);
    dateIn.value = d0.toISOString().slice(0,10);
    const minus = (iso, days) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - days); return d; };
    const fmt = d => d.toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short', year:'numeric'});
    const today = new Date(); today.setHours(0,0,0,0);
    function calc(){
      const iso = dateIn.value; if (!iso) { out.innerHTML = ''; return; }
      const bc = $('#pl-bandcamp').checked, st = $('#pl-streaming').checked, ed = $('#pl-editorial').checked;
      const rows = [];
      if (bc) rows.push(['Bandcamp assets in the Drive folder', minus(iso, D.bandcampAssetsDays ?? 21)]);
      if (st) rows.push(['Streaming (RouteNote) assets in', minus(iso, D.streamingAssetsDays ?? 14)]);
      if (ed && bc) { rows.push(['Bandcamp editorial pitch, aim for 9 weeks (you do this)', minus(iso, D.editorialEarliestDays ?? 63)]); rows.push(['Bandcamp editorial pitch, 8 weeks at the latest', minus(iso, D.editorialLatestDays ?? 56)]); }
      if (ed && st) rows.push(['Spotify editorial pitch, 7 days at the latest (you do this)', minus(iso, D.spotifyPitchDays ?? 7)]);
      rows.sort((a,b) => a[1] - b[1]);
      rows.push(['Release day', new Date(iso + 'T12:00:00')]);
      out.innerHTML = rows.length > 1 ? rows.map(([label, d]) => {
        const late = d < today && label !== 'Release day';
        return `<li class="${late ? 'late' : ''}"><span>${esc(label)}</span><b class="num">${esc(fmt(d))}</b>${late ? '<em>Too late for this date</em>' : ''}</li>`;
      }).join('') : '<li><span>Pick Bandcamp, streaming or both.</span></li>';
    }
    $$('input', plan).forEach(i => i.addEventListener('input', calc));
    calc();
  }

  /* ---------- cookie consent + marketing pixels ---------- */
  const PX = C.pixels || {};
  const anyPixel = PX.metaPixelId || PX.googleTagId || PX.tiktokPixelId || PX.metricoolHash;
  const store = { get(k){ try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch (e) {} } };
  let pixelsOn = false;
  function track(evt, data){
    if (!pixelsOn) return;
    try { if (window.fbq) fbq('track', evt, data || {}); } catch (e) {}
    try { if (window.gtag) gtag('event', evt === 'Lead' ? 'generate_lead' : evt === 'CompleteRegistration' ? 'sign_up' : evt === 'Purchase' ? 'purchase' : evt, data || {}); } catch (e) {}
    try { if (window.ttq) ttq.track(evt === 'Lead' ? 'SubmitForm' : evt === 'Purchase' ? 'CompletePayment' : evt, data || {}); } catch (e) {}
  }
  function loadPixels(){
    if (pixelsOn) return; pixelsOn = true;
    if (PX.metaPixelId) {
      !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', PX.metaPixelId); fbq('track', 'PageView');
    }
    if (PX.googleTagId) {
      const g = document.createElement('script'); g.async = true; g.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(PX.googleTagId); document.head.appendChild(g);
      window.dataLayer = window.dataLayer || []; window.gtag = function(){ dataLayer.push(arguments); }; gtag('js', new Date()); gtag('config', PX.googleTagId);
    }
    if (PX.metricoolHash) {
      const m = document.createElement('script'); m.async = true; m.src = 'https://tracker.metricool.com/resources/be.js';
      m.onload = function(){ try { beTracker.t({ hash: PX.metricoolHash }); } catch (e) {} }; document.head.appendChild(m);
    }
    if (PX.tiktokPixelId) {
      !function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._u=i;var o=d.createElement("script");o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(PX.tiktokPixelId);ttq.page();}(window,document,'ttq');
    }
  }
  if (anyPixel) {
    const choice = store.get('rrr-consent');
    if (choice === 'yes') loadPixels();
    else if (choice !== 'no') {
      const bar = document.createElement('div');
      bar.className = 'consent'; bar.setAttribute('role', 'dialog'); bar.setAttribute('aria-label', 'Cookies');
      bar.innerHTML = `<p>We use cookies to count visits and measure our ads, so we can reach more music fans. OK?</p><div><button type="button" class="btn primary" data-c="yes">Accept</button><button type="button" class="btn ghost" data-c="no">No thanks</button></div>`;
      document.body.appendChild(bar);
      bar.addEventListener('click', e => { const c = e.target.dataset && e.target.dataset.c; if (!c) return; store.set('rrr-consent', c); if (c === 'yes') loadPixels(); bar.remove(); });
    }
  }

  /* ---------- newsletter sign-up ---------- */
  $$('.newsletter-form').forEach(f => {
    const st = $('.nl-status', f);
    const open = !!endpoint;
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (!f.checkValidity()) { f.reportValidity(); return; }
      if (!open) { st.textContent = 'Newsletter sign-up opens soon.'; return; }
      const data = new URLSearchParams({ form: 'newsletter', email: $('input[type=email]', f).value, consent: $('input[type=checkbox]', f).checked ? 'yes' : 'no', source: location.pathname.split('/').pop() || 'index' });
      try { await window.rrrSend(endpoint, data); st.textContent = 'You\'re on the list. See you on the 1st.'; f.reset(); track('Lead', { content_name: 'newsletter' }); }
      catch (err) { st.textContent = 'That didn\'t work. Check your connection and try again.'; }
    });
  });

  /* ---------- share buttons ---------- */
  $$('[data-share-url]').forEach(box => {
    const url = box.dataset.shareUrl, text = box.dataset.shareText || '';
    const u = encodeURIComponent(url), t = encodeURIComponent(text);
    box.innerHTML = `<button type="button" class="copy" data-copylink>Copy link</button>
      <a class="sharebtn" href="https://wa.me/?text=${t}%20${u}" target="_blank" rel="noopener">WhatsApp</a>
      <a class="sharebtn" href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener">Facebook</a>
      <a class="sharebtn" href="https://twitter.com/intent/tweet?text=${t}&url=${u}" target="_blank" rel="noopener">X</a>
      <a class="sharebtn" href="https://bsky.app/intent/compose?text=${t}%20${u}" target="_blank" rel="noopener">Bluesky</a>
      <a class="sharebtn" href="https://t.me/share/url?url=${u}&text=${t}" target="_blank" rel="noopener">Telegram</a>`;
    const b = $('[data-copylink]', box);
    b.addEventListener('click', () => { try { navigator.clipboard.writeText(url).then(() => { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy link', 1500); }, () => { b.textContent = url; }); } catch (e) { b.textContent = url; } });
  });

  /* ---------- Spotify / Groover players: tap to load (faster, no third-party cookies until
     the visitor chooses, and no broken box where players are blocked) ---------- */
  function clickToLoad(box, label, iframeHtml, openUrl){
    box.innerHTML = `<div class="c2l"><button type="button" class="btn primary">${label}</button>${openUrl ? `<a class="sp-open" href="${esc(openUrl)}" target="_blank" rel="noopener">Or open it in a new tab ↗</a>` : ''}<p class="small">Loading this player lets the service set its own cookies.${label.includes('playlist') ? ' Log in to Spotify in this browser to pick tracks and hear full songs; logged out, Spotify only plays previews.' : ''}</p></div>`;
    box.querySelector('button').addEventListener('click', () => { box.innerHTML = iframeHtml + (openUrl ? `<a class="sp-open" href="${esc(openUrl)}" target="_blank" rel="noopener">Not playing? Open it in a new tab ↗</a>` : ''); });
  }
  const sp = $('#spotify-embed');
  if (sp && C.spotifyPlaylistId) clickToLoad(sp, '▶ Play #Synthfam here',
    `<iframe title="RRR playlist on Spotify" src="https://open.spotify.com/embed/playlist/${esc(C.spotifyPlaylistId)}?utm_source=generator&theme=0" width="100%" height="380" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`,
    'https://open.spotify.com/playlist/' + C.spotifyPlaylistId);
  const gw = $('#groover-embed');
  if (gw && C.grooverWidgetUrl) clickToLoad(gw, 'Show the Groover submission box',
    `<iframe title="Send your track to RRR on Groover" src="${esc(C.grooverWidgetUrl)}" width="100%" height="130" frameborder="0" credentialless></iframe>`,
    C.grooverUrl);
  // YouTube links from config
  $$('[data-yt]').forEach(a => { const u = (C.youtube || {})[a.dataset.yt]; if (u) a.href = u; });
  $$('[data-playlistpanda]').forEach(a => { if (C.playlistPandaUrl) a.href = C.playlistPandaUrl; });

  /* ---------- press wall + submit ---------- */
  const wall = $('#press-wall');
  if (wall) {
    const seed = [
      { artist: 'Alex Vecchietti', outlet: 'PugliaNews', title: '"Blessed" di Alex Vecchietti', url: 'https://www.puglianews.org/magazine/8900-blessed-di-alex-vecchietti.html' },
      { artist: 'Alex Vecchietti', outlet: 'Switch On', title: 'Blessed, il nuovo album di Alex Vecchietti', url: 'https://www.switchonmusic.it/blessed-il-nuovo-album-di-alex-vecchietti/' },
      { artist: 'Alenis', outlet: 'System Failure Webzine', title: 'Intervista a Alenis', url: 'https://www.systemfailurewebzine.com/intervista-a-alenis/' },
      { artist: 'Soapnote', outlet: 'Antenna Radio Esse', title: 'Music My Life – Intervista a Soapnote', url: 'https://www.antennaradioesse.it/music-my-life-a-cura-di-graziella-ventrone-intervista-a-soapnote-un-viaggio-tra-interferenze-e-melodie/' },
      { artist: 'Dark Smoke Signal', outlet: 'Blogger Sander', title: 'Interview met Dark Smoke Signal', url: 'https://www.bloggersander.nl/2020/04/interview-met-dark-smoke-signal.html' },
      { artist: 'Retro Reverb Records', outlet: 'Nightride FM', title: "Kaarin's EP94 with guests Retro Reverb Records", url: 'https://nightride.fm/blog/podcast/kaarin/kaarins-ep94-with-guests-retro-reverb-records/' }
    ];
    const draw = list => { wall.innerHTML = list.map(p => `<a class="panel presscard" href="${esc(p.url)}" target="_blank" rel="noopener"><span class="mtype">${esc(p.outlet)}</span><b>${esc(p.title || p.outlet)}</b>${p.quote ? `<q>${esc(p.quote)}</q>` : ''}<span class="small">${esc(p.artist)}</span></a>`).join(''); };
    draw(seed);
    if (endpoint) fetch(endpoint + (endpoint.includes('?') ? '&' : '?') + 'press=1').then(r => r.json()).then(d => { if (d.ok && d.press.length) draw(d.press.concat(seed)); }).catch(() => {});
  }
  const pf = $('#press-form');
  if (pf) {
    const st = $('.status', pf), open = !!endpoint;
    $('fieldset', pf).disabled = !open;
    setStatus(st, open, '<strong>Share your review.</strong> We check every link before it goes on the wall.', '<strong>Coming soon.</strong> Review sharing opens when the RRR automation is switched on.');
    pf.addEventListener('submit', e => { e.preventDefault(); if (!open) return; if (!pf.checkValidity()) { pf.reportValidity(); return; } send(pf, st, 'press'); });
  }

  /* ---------- installable phone app ---------- */
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude\.ai|claudeusercontent/.test(location.host)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  const inst = $('#install');
  if (inst) {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!standalone) {
      if (ios) { inst.hidden = false; $('#install-ios').hidden = false; }
      window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault(); inst.hidden = false; const b = $('#install-btn'); b.hidden = false;
        b.onclick = () => { e.prompt(); e.userChoice.finally(() => { inst.hidden = true; }); };
      });
    }
  }

  /* ---------- sell your merch ---------- */
  const MC = C.merch || {};
  $$('[data-merch-pct]').forEach(el => { if (MC.commissionPercent != null) el.textContent = MC.commissionPercent + '%'; });
  const fl = $('#fulfilment-list');
  if (fl) fl.innerHTML = (MC.fulfilment || []).map(f => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)} ↗</a><span>${esc(f.what)}</span></li>`).join('');

  /* ---------- terms version on pages ---------- */
  $$('[data-terms-version]').forEach(el => { if (C.termsVersion) el.textContent = C.termsVersion; });

  /* ---------- unsubscribe ---------- */
  const uf = $('#unsub-form');
  if (uf) uf.addEventListener('submit', async e => {
    e.preventDefault();
    const st = $('#unsub-status');
    if (!uf.checkValidity()) { uf.reportValidity(); return; }
    if (!endpoint) { st.textContent = 'Unsubscribing opens with the newsletter. For now, email ' + (C.email || '') + '.'; return; }
    try { await fetch(endpoint, { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ form: 'unsubscribe', email: $('#u-email').value }) }); st.textContent = 'Done. You won\'t get the newsletter any more.'; uf.reset(); }
    catch (err) { st.textContent = 'That didn\'t work. Try again, or email ' + (C.email || '') + '.'; }
  });

  function toast(msg){ const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3500); }
  /* ---------- language switcher (Google Translate's free page translation) ---------- */
  const ls = $('#lang-select');
  if (ls) {
    const onTg = /\.translate\.goog$/.test(location.hostname);
    const cur = new URLSearchParams(location.search).get('_x_tr_tl') || 'en';
    ls.value = [...ls.options].some(o => o.value === cur) ? cur : 'en';
    ls.addEventListener('change', () => {
      const lang = ls.value;
      if (onTg) {
        const orig = location.hostname.replace(/\.translate\.goog$/, '').replace(/-/g, '.').replace(/\.\./g, '-');
        location.href = lang === 'en' ? `https://${orig}${location.pathname}` : `${location.origin}${location.pathname}?_x_tr_sl=en&_x_tr_tl=${lang}&_x_tr_hl=${lang}`;
        return;
      }
      if (lang === 'en') return;
      if (!/\./.test(location.hostname) || /claude|localhost/.test(location.hostname)) { ls.value = 'en'; toast('Translation works on the live site, not in this preview.'); return; }
      const host = location.hostname.replace(/-/g, '--').replace(/\./g, '-') + '.translate.goog';
      location.href = `https://${host}${location.pathname}?_x_tr_sl=en&_x_tr_tl=${lang}&_x_tr_hl=${lang}`;
    });
  }
})();

// Discord links follow RRR_CONFIG.discord.invite (one place to change it)
document.querySelectorAll('[data-discord]').forEach(a => { const c = window.RRR_CONFIG && RRR_CONFIG.discord; if (c && c.invite) a.href = c.invite; });

// THE BANDCAMP HOUR: live banner on every page while the RRR YouTube channel is live
(function(){
  const C = window.RRR_CONFIG || {}, url = C.automationUrl || '';
  if (!url) return;
  const show = (C.liveShow && C.liveShow.name) || 'The Bandcamp Hour';
  function paint(d){
    let bar = document.getElementById('livebar');
    window.rrrLive = d;
    document.dispatchEvent(new CustomEvent('rrr-live', { detail: d }));
    const other = d && !d.live && Array.isArray(d.onair) && d.onair[0];
    if (!d || (!d.live && !other)) { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('a'); bar.id = 'livebar'; bar.className = 'livebar'; document.body.prepend(bar); }
    if (other) { const x = s => String(s || '').replace(/[<>&]/g, ''); bar.href = 'live.html#schedule'; bar.innerHTML = '<span class="livedot"></span><b>LIVE NOW</b><span>' + x(other.name) + (other.promoter ? ' with ' + x(other.promoter) : '') + '</span><em>Tune in →</em>'; return; }
    bar.href = 'live.html';
    bar.innerHTML = '<span class="livedot"></span><b>LIVE NOW</b><span>' + show.replace(/[<>&]/g, '') + ' with ' + ((C.liveShow && C.liveShow.host) || 'Cybertronix').replace(/[<>&]/g, '') + '</span><em>Watch &amp; chat →</em>';
  }
  function check(){
    let cached = null;
    try { cached = JSON.parse(sessionStorage.getItem('rrr-live') || 'null'); } catch (e) {}
    if (cached && Date.now() - cached.at < 90000) { paint(cached.d); return; }
    fetch(url + (url.includes('?') ? '&' : '?') + 'live=1').then(r => r.json()).then(d => {
      try { sessionStorage.setItem('rrr-live', JSON.stringify({ at: Date.now(), d })); } catch (e) {}
      paint(d);
    }).catch(() => {});
  }
  check(); setInterval(check, 180000);
})();

// NOTICE BOARD: community moments (new members, belts, releases, premieres, live shows), each with something to do
(function(){
  const boards = document.querySelectorAll('[data-noticeboard]'); if (!boards.length) return;
  const C = window.RRR_CONFIG || {}, url = C.automationUrl || '';
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ago = d => { const s = (Date.now() - new Date(d).getTime()) / 1000; if (!(s >= 0)) return ''; if (s < 3600) return Math.max(1, Math.round(s / 60)) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago'; const n = Math.round(s / 86400); return n === 1 ? 'yesterday' : n + ' days ago'; };
  const safe = u => /^(https:\/\/|[a-z-]+\.html)/i.test(String(u || ''));
  const paint = list => boards.forEach(b => { b.querySelector('.notices').innerHTML = list.length ? list.slice(0, Number(b.dataset.limit) || 8).map(n => `<li><span class="nb-dot nb-${e(n.type)}"></span><div><p>${e(n.text)}</p><span class="small">${e(ago(n.at))}</span></div>${n.action && safe(n.url) ? `<a class="btn ghost small-btn" href="${e(n.url)}"${/^https/.test(n.url) ? ' target="_blank" rel="noopener"' : ''}>${e(n.action)}</a>` : ''}</li>`).join('')
    : '<li class="small">Nothing here yet. New members, releases, premieres, belts, live shows, promoters and service providers appear here as they happen.</li>'; });
  if (!url) return paint([]);
  fetch(url + (url.includes('?') ? '&' : '?') + 'notices=1').then(r => r.json()).then(d => paint((d && d.notices) || [])).catch(() => paint([]));
})();


/* Links typed without https:// (e.g. "name.bandcamp.com") are fixed automatically, so phones don't reject them */
(function(){
  const fix = el => {
    if (!el || el.type !== 'url') return;
    const v = el.value.trim();
    if (v && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v) && /^[^\s]+\.[^\s]+$/.test(v)) el.value = 'https://' + v.replace(/^\/+/, '');
  };
  ['blur', 'change'].forEach(t => document.addEventListener(t, e => fix(e.target), true));
  document.addEventListener('submit', e => { e.target.querySelectorAll && e.target.querySelectorAll('input[type=url]').forEach(fix); }, true);
})();

// Invite codes: a link like /?ref=RRR-XXXXX#join fills "Who invited you?" (kept for this visit)
(function(){
  let ref = '';
  try { ref = new URLSearchParams(location.search).get('ref') || ''; } catch (e) {}
  ref = ref.trim().slice(0, 40);
  try { if (ref) sessionStorage.setItem('rrrRef', ref); else ref = sessionStorage.getItem('rrrRef') || ''; } catch (e) {}
  if (!ref) return;
  const fill = () => { const el = document.getElementById('f-ref'); if (el && !el.value) el.value = ref; };
  fill(); document.addEventListener('DOMContentLoaded', fill); setTimeout(fill, 1500);
})();

/* Logged-in members: the site remembers who you are (set by the dashboard after it loads your ID).
   Members see "Hi, name" instead of "Create account", join buttons become booking buttons,
   and booking forms fill in your name and email. Everyone else gets a "Log in" link. */
(function(){
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  let me = null; try { me = JSON.parse(get('rrr-me') || 'null'); } catch (e) {}
  if (me && (!me.id || me.id !== (get('rrr-member-id') || '').toUpperCase())) me = null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // The separate 'My dashboard' nav link is folded into the account buttons
  const dashLinks = () => document.querySelectorAll('nav a[href="member.html"]:not(.small-btn)').forEach(a => a.remove());
  const run = () => {
    const navBtns = Array.prototype.slice.call(document.querySelectorAll('nav a.small-btn[href$="#join"]'));
    if (!me) {
      navBtns.forEach(b => { if (b.parentNode.classList.contains('auth')) return; const g = document.createElement('span'); g.className = 'auth'; b.insertAdjacentElement('beforebegin', g); const a = document.createElement('a'); a.href = 'member.html#login'; a.className = 'btn ghost small-btn'; a.textContent = 'Log in'; g.appendChild(a); g.appendChild(b); });
      dashLinks();
      return;
    }
    document.body.classList.add('is-member');
    const nm = String(me.name || '').trim(), first = (nm.length <= 14 ? nm : nm.split(/\s+/)[0]) || 'member';
    navBtns.forEach(b => { if (b.parentNode.classList.contains('auth')) return; const g = document.createElement('span'); g.className = 'auth'; b.insertAdjacentElement('beforebegin', g); b.href = 'member.html'; b.innerHTML = '👋 ' + esc(first); b.title = 'My dashboard · logged in as ' + (me.name || me.id); const o = document.createElement('button'); o.type = 'button'; o.className = 'btn ghost small-btn'; o.dataset.logout = '1'; o.textContent = 'Log out'; g.appendChild(b); g.appendChild(o); });
    dashLinks();
    // Join buttons elsewhere become "Book now" for members
    document.querySelectorAll('a[href$="#join"]:not(.small-btn)').forEach(a => { if (/join|sign up|create account|become/i.test(a.textContent)) { a.href = 'book.html'; a.textContent = 'Book now'; } });
    // Home page sign-up: show a welcome-back panel instead of the form
    const join = document.getElementById('join'), form = document.getElementById('signup');
    if (join && form && !document.getElementById('member-back')) {
      const box = document.createElement('div'); box.id = 'member-back'; box.className = 'panel member-back';
      box.innerHTML = `<h3>You're already a member, ${esc(first)} 🎉</h3><p>No need to sign up again. Book your next release or social post, or check your progress.</p>
        <p class="ctas-left"><a class="btn primary" href="book.html">Book a release or post</a> <a class="btn ghost" href="member.html">My dashboard</a></p>
        <p class="small">Not ${esc(me.name || me.id)}? <button type="button" class="linkbtn" data-logout>Log out</button> · <button type="button" class="linkbtn" data-other>Sign up someone else</button></p>`;
      form.insertAdjacentElement('beforebegin', box); form.hidden = true;
      box.querySelector('[data-other]').addEventListener('click', () => { form.hidden = false; box.remove(); });
    }
    // Booking forms: fill in name and email
    const email = get('rrr-me-email') || '';
    document.querySelectorAll('form.booking-form').forEach(f => {
      const a = f.querySelector('input[name=artist]'), e = f.querySelector('input[name=email]');
      if (a && !a.value && me.type !== 'fan') a.value = me.name || '';
      if (e && !e.value && email) { e.value = email; e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new Event('blur', { bubbles: true })); }
    });
    document.querySelectorAll('[data-logout]').forEach(b => b.addEventListener('click', () => { try { ['rrr-me', 'rrr-member-id', 'rrr-me-email'].forEach(k => localStorage.removeItem(k)); } catch (x) {} location.reload(); }));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
