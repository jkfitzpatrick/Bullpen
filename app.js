/* The Bullpen — local-first PWA for LimeOwl Training Technologies.
   All data and files live in this device's IndexedDB. Claude API is optional. */
(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => { u = String(u || '').trim(); if (u && !/^[a-z]+:/i.test(u) && /^[\w-]+(\.[\w-]+)+/i.test(u)) u = 'https://' + u; return /^https?:\/\//i.test(u) ? u : ''; };
const link = (u, t) => { const s = safeUrl(u); return s ? `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(t || s.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : esc(t || u || ''); };
const now = () => new Date().toISOString();
const uid = s => (String(s || 'x').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'x') + '-' + Math.random().toString(36).slice(2, 7);
const APP_VERSION = '49 (Dec 5, 2026)';
const norm = s => String(s || '').toLowerCase().replace(/[,.]|\b(inc|llc|ltd|corp|corporation|co|company|technologies|technology)\b/g, '').replace(/\s+/g, ' ').trim();
const fmt = d => { if (/^\d{4}-\d\d$/.test(String(d))) return new Date(d + '-15T12:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' }); const t = /^\d{4}-\d\d-\d\d$/.test(String(d)) ? new Date(d + 'T12:00:00') : new Date(d); return isNaN(t) ? '' : t.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
const days = d => (Date.now() - new Date(d).getTime()) / 864e5;
const splitTags = t => [...new Set(String(t || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean))].slice(0, 16);
const KIND = { contract: 'Contract', government: 'Government', regulation: 'Regulation', leadership: 'Leadership', product: 'New product', funding: 'Funding', partnership: 'Partnership', event: 'Event', hiring: 'Hiring', news: 'News' };
const KW = { contract: 5, government: 5, regulation: 5, leadership: 4, product: 4, funding: 3, partnership: 3, event: 2, hiring: 1, news: 1 };
const TW = { key: 3, active: 1.5, watching: 0 };
const CADENCE = { key: 0.9, active: 2.9, watching: 6.9 };
const PRICE = { 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5], 'claude-opus-5-5': [4, 20] };
const SEARCH_PRICE = 0.01;
const DEFAULTS = {
  apiKey: '', cadence: 3, autoDossier: true, dossierModel: 'claude-sonnet-5-5', model: 'claude-sonnet-5-5', scanModel: 'claude-sonnet-5-5', budget: 30, searchTool: 'web_search_20250305',
  tech: 'VR / XR training and simulation\nAR work instructions\nLearning management systems (LMS)\nSimulation-based military training',
  regs: 'OSHA rules and enforcement (general industry 1910, construction 1926)\nOSHA heat illness prevention rule\nWorkplace safety training requirements',
  gov: 'DoD training and simulation contract awards\nSAM.gov solicitations for training, simulation, VR\nState workforce training grants'
};

/* ---------- storage ---------- */
const STORES = ['companies', 'people', 'news', 'changes', 'files', 'meta', 'briefings', 'projects'];
const DB = {
  db: null,
  open() { return new Promise((res, rej) => { const r = indexedDB.open('bullpen', 3); r.onupgradeneeded = () => { const d = r.result; for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); }; r.onsuccess = () => { this.db = r.result; res(); }; r.onerror = () => rej(r.error); }); },
  all(s) { return new Promise((res, rej) => { const q = this.db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  get(s, id) { return new Promise((res, rej) => { const q = this.db.transaction(s).objectStore(s).get(id); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  put(s, o) { return new Promise((res, rej) => { const t = this.db.transaction(s, 'readwrite'); t.objectStore(s).put(o); t.oncomplete = () => res(o); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); },
  del(s, id) { return new Promise((res, rej) => { const t = this.db.transaction(s, 'readwrite'); t.objectStore(s).delete(id); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); },
  clear(s) { return new Promise((res, rej) => { const t = this.db.transaction(s, 'readwrite'); t.objectStore(s).clear(); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
};
const S = { sel: [], selMode: false, bk: false, projects: [], projOpen: null, projq: '', briefings: [], briefOpen: null, kind: '', dossRunning: false, fq: '', ftype: '', companies: [], people: [], news: [], changes: [], files: [], settings: { ...DEFAULTS }, meta: {}, view: 'brief', bf: 'brief', sq: '', q: '', tag: '', tier: '', pq: '', open: null, openP: null, editC: false, editP: false, confirm: false, chat: [], drafts: [], running: false };
const byId = id => S.companies.find(c => c.id === id);
const peopleOf = id => S.people.filter(p => p.companyId === id);
const newsOf = id => S.news.filter(n => n.companyId === id || (n.related || []).includes(id));
const filesOf = id => S.files.filter(f => f.companyId === id);
async function put(store, o) { await DB.put(store, o); const arr = S[store]; const i = arr.findIndex(x => x.id === o.id); if (i >= 0) arr[i] = o; else arr.push(o); return o; }
async function del(store, id) { await DB.del(store, id); S[store] = S[store].filter(x => x.id !== id); }
async function setMeta(k, v) { S.meta[k] = v; await DB.put('meta', { id: k, v }); }

let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 3400); }
const hasKey = () => !!S.settings.apiKey;

/* ---------- Claude API ---------- */
function monthKey() { return new Date().toISOString().slice(0, 7); }
function spent() { const m = S.meta.spend || {}; return m.month === monthKey() ? m.usd : 0; }
async function addSpend(model, u) {
  const [pi, po] = PRICE[model] || PRICE['claude-sonnet-5-5'];
  const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
  const usd = inTok * pi / 1e6 + (u.output_tokens || 0) * po / 1e6 + (u.server_tool_use?.web_search_requests || 0) * SEARCH_PRICE;
  const m = S.meta.spend?.month === monthKey() ? S.meta.spend : { month: monthKey(), usd: 0 };
  await setMeta('spend', { month: m.month, usd: m.usd + usd });
}
async function claude({ model, system, messages, tools, max_tokens = 4000, signal, beta }) {
  if (!hasKey()) throw new Error('Add your Claude API key in Settings first.');
  if (S.settings.budget > 0 && spent() >= S.settings.budget) throw new Error(`This month’s cap of $${S.settings.budget} is reached. Raise it in Settings.`);
  const body = { model: model || S.settings.model, max_tokens, messages };
  if (system) body.system = system;
  if (tools) body.tools = tools;
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': S.settings.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', ...(beta ? { 'anthropic-beta': beta } : {}) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const m = j?.error?.message || ('HTTP ' + r.status); throw new Error(r.status === 401 ? 'Claude rejected the API key. Check it in Settings.' : r.status === 429 ? 'Claude is rate-limiting; wait a minute and try again.' : m); }
  if (j.usage) await addSpend(body.model, j.usage);
  return j;
}
/* Runs a server-side web-search conversation to completion (handles pause_turn). */
async function claudeSearch({ model, system, prompt, maxUses = 6, max_tokens = 6000, signal, fetchPages = false }) {
  const useFetch = fetchPages && !S.noFetch;
  const tools = [{ type: S.settings.searchTool || DEFAULTS.searchTool, name: 'web_search', max_uses: maxUses }];
  if (useFetch) tools.push({ type: S.settings.fetchTool || 'web_fetch_20250910', name: 'web_fetch', max_uses: 6 });
  const messages = [{ role: 'user', content: prompt }];
  let j;
  for (let i = 0; i < 4; i++) {
    try { j = await claude({ model, system, messages, tools, max_tokens, signal, beta: useFetch ? 'web-fetch-2025-09-10' : undefined }); }
    catch (e) { if (useFetch && /fetch|beta|tool/i.test(e.message)) { S.noFetch = true; return claudeSearch({ model, system, prompt, maxUses, max_tokens, signal }); } throw e; }
    if (j.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: j.content });
  }
  return textOf(j);
}
const textOf = j => (j?.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
function parseJSON(t) {
  t = String(t || '');
  const f = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (f) t = f[1];
  try { return JSON.parse(t); } catch {}
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  return null;
}

/* ---------- scoring & routing ---------- */
function score(n) {
  const c = byId(n.companyId);
  let s = (KW[n.kind] || 1) + (Number(n.urgency) || 0) * 1.5;
  const age = days(n.publishedAt || n.createdAt); if (age <= 2) s += 1; else if (age > 14) s -= 1;
  if (n.deadline && days(n.deadline) < 0 && days(n.deadline) > -45) s += 1.5;
  return s;
}
const VIEWS = ['brief', 'osha', 'directory', 'people', 'match', 'briefs', 'projects', 'files', 'add', 'changes', 'settings'];
function route() {
  const h = location.hash.slice(1); S.view = VIEWS.includes(h) ? h : 'brief';
  for (const v of VIEWS) $('#v-' + v).hidden = v !== S.view;
  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('on', a.dataset.v === S.view));
  $('#topask').hidden = S.view === 'match';
  if (S.open || S.openP) closeAll();
  if (S.view === 'settings') fillSettings();
  if (S.view === 'add') addModeNote();
  if (S.view === 'osha') { renderOsha(); renderOshaReports(); }
  render(); scrollTo(0, 0);
}
addEventListener('hashchange', route);
function brief() {
  const un = S.news.filter(n => !n.read && !n.starred).map(n => ({ n, s: score(n) })).sort((a, b) => b.s - a.s);
  return { must: un.slice(0, 5).map(x => x.n), worth: un.slice(5, 25).map(x => x.n), rest: un.slice(25).map(x => x.n) };
}
function render() {
  const b = brief(); $('#nmust').textContent = b.must.length ? String(b.must.length) : '';
  { const sv = S.news.filter(n => n.starred).length, sb = document.querySelector('#bfilter [data-f=starred]'); if (sb) sb.textContent = sv ? `Saved (${sv})` : 'Saved'; }
  const pend = S.changes.filter(c => c.status === 'pending').length; $('#nchg').textContent = pend ? String(pend) : '';
  if (S.meta.lastRun) $('#lastrun').textContent = 'Last brief ' + new Date(S.meta.lastRun).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  try { if ('setAppBadge' in navigator && S.meta.badge) b.must.length ? navigator.setAppBadge(b.must.length) : navigator.clearAppBadge(); } catch {}
  if (S.view === 'brief') renderBrief(b);
  if (S.view === 'directory') renderDir();
  if (S.view === 'people') renderPeople();
  if (S.view === 'changes') renderChanges();
  if (S.view === 'files') renderFiles();
  if (S.view === 'briefs' && !document.activeElement?.closest?.('#bform')) briefsView();
  if (S.view === 'projects' && !document.activeElement?.closest?.('#projform')) projectsView();
  if (!S.editC) renderDrawer();
  if (!S.editP) renderPerson();
}

/* ---------- brief view ---------- */
const label = n => byId(n.companyId)?.name || n.topic || n.companyName || '';
function relChips(n) { const ids = [n.companyId, ...(n.related || [])].filter((x, i, a) => x && a.indexOf(x) === i && byId(x)); return ids.length ? `<div class="chips" style="margin-top:8px">${ids.map(id => `<button class="chip on" data-act="open" data-id="${esc(id)}">${esc(byId(id).name)}</button>`).join('')}</div>` : ''; }
function storyCard(n, big) {
  return `<article class="story ${n.read ? 'read' : ''}"><div class="kick"><span class="pri">${esc(KIND[n.kind] || 'News')}</span><span>${esc(label(n))}</span>${n.deadline ? `<span class="due">Due ${esc(fmt(n.deadline))}</span>` : ''}</div>
  <h3>${esc(n.headline)}</h3><p>${esc(n.summary)}</p>
  ${n.angle || n.action ? `<div class="why">${n.angle ? `<b>Why it matters:</b> ${esc(n.angle)}` : ''}${n.action ? `<br><b>Next step:</b> ${esc(n.action)}` : ''}</div>` : ''}
  <div class="byline">${esc(n.source || '')}${n.source ? ' · ' : ''}${esc(fmt(n.publishedAt || n.createdAt))}</div>${relChips(n)}
  <div class="sacts">${safeUrl(n.url) ? link(n.url, 'Read the source') : ''}<button class="btn ${big ? '' : 'ghost'} sm" data-act="done" data-id="${esc(n.id)}">${n.read ? 'Mark unread' : 'Done'}</button><button class="btn ghost sm" data-act="star" data-id="${esc(n.id)}">${n.starred ? '★ Saved' : '☆ Save'}</button><button class="btn ghost sm" data-act="askn" data-id="${esc(n.id)}">Ask the Bullpen</button></div></article>`;
}
function renderBrief(b) {
  document.querySelectorAll('#bfilter button').forEach(x => x.classList.toggle('on', x.dataset.f === S.bf));
  $('#sq').hidden = S.bf === 'brief';
  const due = dueCompanies().length;
  $('#runinfo').textContent = !hasKey() ? 'Add your Claude API key in Settings to run the brief.' : S.running ? 'Working… you can keep using the app.' :
    `${due} of ${S.companies.length} companies are due, plus ${topicLines().length} watch topics. About $${estimate(due).toFixed(2)}. ${spent() ? `$${spent().toFixed(2)} spent this month.` : ''}`;
  $('#runbtn').disabled = S.running || !hasKey();
  const pend = S.changes.filter(c => c.status === 'pending').length;
  $('#chgnote').innerHTML = pend ? `<div class="changes-note"><span><b>${pend} update${pend > 1 ? 's' : ''}</b> to your records found in the news.</span><a class="btn sm" href="#changes">Review</a></div>` : '';
  const el = $('#briefbody');
  if (S.bf !== 'brief') {
    const q = S.sq.toLowerCase().trim();
    let list = S.news.slice().sort((a, b) => String(b.publishedAt || b.createdAt).localeCompare(String(a.publishedAt || a.createdAt)));
    list = S.bf === 'starred' ? list.filter(n => n.starred).sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || ''))) : list.filter(n => !n.starred);
    if (q) list = list.filter(n => [n.headline, n.summary, label(n), n.source, KIND[n.kind]].join(' ').toLowerCase().includes(q));
    el.innerHTML = list.length ? `<ul class="lines">${list.slice(0, 300).map(lineItem).join('')}</ul>` : `<div class="empty"><h3>${S.bf === 'starred' ? 'No saved stories yet.' : 'Nothing here.'}</h3>${S.bf === 'starred' ? '<p>Tap ☆ Save on any story to keep it here. Saved stories leave the brief.</p>' : ''}</div>`;
    return;
  }
  if (!b.must.length) {
    el.innerHTML = S.companies.length ? `<div class="empty"><h3>You’re caught up.</h3><p>Run the brief to check for news since ${S.meta.lastRun ? esc(fmt(S.meta.lastRun)) : 'your last look'}.</p></div>` :
      `<div class="empty"><h3>Your Bullpen is empty.</h3><p>Add the cards and brochures from your last show, and the brief has something to watch.</p><a class="btn" href="#add">Add &amp; scan</a></div>`;
    return;
  }
  const mins = Math.round(b.must.length * 3 + b.worth.length * 0.75);
  el.innerHTML = `<h3 class="h-sec">Must-read <span>about ${mins} min for today’s brief</span></h3><div class="must">${b.must.map((n, i) => storyCard(n, i === 0)).join('')}</div>
   ${b.worth.length ? `<h3 class="h-sec">Worth knowing <span>${b.worth.length} items</span></h3><ul class="lines">${b.worth.map(lineItem).join('')}</ul>` : ''}
   ${b.rest.length ? `<p class="hint" style="margin-top:16px">${b.rest.length} lower-priority stories are under All stories.</p>` : ''}`;
}
function lineItem(n) {
  return `<li class="${n.read ? 'read' : ''}"><details><summary><span class="kick"><span>${esc(KIND[n.kind] || 'News')}</span><span>${esc(label(n))}</span><span class="byline">${esc(fmt(n.publishedAt || n.createdAt))}</span></span><b>${esc(n.headline)}</b></summary>
  <p>${esc(n.summary)}</p>${n.angle ? `<div class="why"><b>Why it matters:</b> ${esc(n.angle)}${n.action ? `<br><b>Next step:</b> ${esc(n.action)}` : ''}</div>` : ''}${relChips(n)}
  <div class="sacts">${safeUrl(n.url) ? link(n.url, 'Source') : ''}<button class="btn ghost sm" data-act="star" data-id="${esc(n.id)}" aria-label="${n.starred ? 'Remove from saved' : 'Save'}">${n.starred ? '★ Saved' : '☆ Save'}</button><button class="btn ghost sm" data-act="askn" data-id="${esc(n.id)}">Ask</button></div></details>
  <button class="btn ghost sm" data-act="done" data-id="${esc(n.id)}">${n.read ? 'Unread' : 'Done'}</button></li>`;
}

/* ---------- running the brief ---------- */
const topicLines = () => ['tech', 'regs', 'gov'].flatMap(k => String(S.settings[k] || '').split('\n').map(x => x.trim()).filter(Boolean).map(t => ({ group: k, text: t })));
function dueCompanies() { const every = Number(S.settings.cadence) || 3; return S.companies.filter(c => c.watch !== false && (!c.lastScannedAt || days(c.lastScannedAt) >= every - 0.1)); }
function estimate(n) { const per = S.settings.scanModel === 'claude-haiku-5-5' ? 0.07 : 0.16; return Math.ceil(n / 4) * per + (topicLines().length ? Math.ceil(topicLines().length / 3) * per : 0); }
const SYS_DESK = `You are the news desk for The Bullpen, the partner and vendor directory of LimeOwl Training Technologies, LLC: a one-person broker that connects customers (government, defense, industrial safety and workforce training) with training-technology vendors. Your job is to find what changed and why it matters to LimeOwl.
Only report items you actually found in search results, each with its source URL. Never invent a story, a person or a date. Prefer primary sources: company press releases and websites, government sites (sam.gov, defense.gov contract announcements, federalregister.gov, osha.gov), public LinkedIn company pages and posts (search with site:linkedin.com), and trade press. Write every summary in your own words. Skip anything older than the "since" date given.`;
const STORY_SHAPE = `{"headline":"short, your own words","summary":"2-3 sentences","angle":"one sentence: why it matters to LimeOwl or its customers","action":"a concrete next step for LimeOwl, or empty","url":"https://…","source":"site or publication","publishedAt":"YYYY-MM-DD","kind":"contract|government|regulation|leadership|product|funding|partnership|event|hiring|news","urgency":0,"deadline":"YYYY-MM-DD or empty","agency":"for contracts: the buying agency or customer, else empty","amount":"for contracts and funding: the dollar value as stated, e.g. $14.2M, else empty"}`;
let runCtl = null;
async function runBrief() {
  if (S.running) return;
  if (!hasKey()) { location.hash = 'settings'; toast('Add your Claude API key first.'); return; }
  S.running = true; runCtl = new AbortController(); $('#stopbtn').hidden = false; $('#prog').hidden = false; render();
  const due = dueCompanies().sort((a, b) => String(a.lastScannedAt || '').localeCompare(String(b.lastScannedAt || '')));
  const groups = []; for (let i = 0; i < due.length; i += 4) groups.push({ type: 'co', items: due.slice(i, i + 4) });
  const tl = topicLines(); for (let i = 0; i < tl.length; i += 3) groups.push({ type: 'topic', items: tl.slice(i, i + 3) });
  let done = 0, found = 0, chg = 0, errors = 0, lastErr = '';
  const prog = () => { $('#progbar').style.width = (groups.length ? done / groups.length * 100 : 100) + '%'; $('#progtext').textContent = `Checked ${done} of ${groups.length} batches · ${found} new stories · ${chg} record updates${errors ? ` · ${errors} failed` : ''}`; };
  prog();
  const queue = groups.slice();
  const worker = async () => {
    while (queue.length && !runCtl.signal.aborted) {
      const g = queue.shift();
      try { const r = g.type === 'co' ? await scanCompanies(g.items, runCtl.signal) : await scanTopics(g.items, runCtl.signal); found += r.found; chg += r.chg; }
      catch (e) { if (runCtl.signal.aborted) break; errors++; lastErr = e.message; if (/cap|API key/.test(e.message)) { queue.length = 0; } }
      done++; prog(); render();
    }
  };
  await Promise.all([worker(), worker()]);
  const stopped = runCtl.signal.aborted;
  S.running = false; $('#stopbtn').hidden = true;
  if (!stopped && groups.length) await setMeta('lastRun', now());
  $('#progtext').textContent = stopped ? `Stopped. ${found} new stories saved.` : `Done: ${found} new stories, ${chg} record updates.${errors ? ` ${errors} batch(es) failed: ${lastErr}` : ''}`;
  render();
  try { if (document.hidden && S.meta.badge && Notification.permission === 'granted') { const reg = await navigator.serviceWorker?.ready; reg?.showNotification('Your brief is ready', { body: `${brief().must.length} must-reads · ${found} new stories`, icon: 'icon-192.png', tag: 'brief' }); } } catch {}
}
function knownUrl(u) { const s = String(u || '').replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase(); return s && S.news.some(n => String(n.url || '').replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase() === s); }
async function saveStory(s, base) {
  if (!s || !s.headline || !safeUrl(s.url) || knownUrl(s.url)) return false;
  if (S.news.some(n => norm(n.headline) === norm(s.headline))) return false;
  const kind = KIND[s.kind] ? s.kind : 'news';
  await put('news', { id: uid(s.headline), headline: String(s.headline), summary: String(s.summary || ''), angle: String(s.angle || ''), action: String(s.action || ''), url: safeUrl(s.url), source: String(s.source || ''), publishedAt: String(s.publishedAt || ''), kind, urgency: Math.max(0, Math.min(3, Number(s.urgency) || 0)), deadline: /^\d{4}-\d\d-\d\d/.test(s.deadline || '') ? s.deadline : '', agency: String(s.agency || ''), amount: String(s.amount || ''), read: false, starred: false, createdAt: now(), ...base });
  return true;
}
async function scanCompanies(items, signal) {
  const list = items.map(c => ({ companyId: c.id, type: c.kind === 'agency' ? 'government agency' : 'company', name: c.name, website: c.website, industry: c.industry, hq: c.hq, products: String(c.capabilities || '').slice(0, 300), leaders: peopleOf(c.id).slice(0, 8).map(p => `${p.name} — ${p.title || ''}`), since: (c.lastScannedAt || new Date(Date.now() - 30 * 864e5).toISOString()).slice(0, 10) }));
  const prompt = `Today is ${new Date().toISOString().slice(0, 10)}. Check each company below for anything new since its "since" date: contract awards, government work, leadership changes, new products, funding or acquisitions, partnerships, events and conference news, notable public LinkedIn posts. For government agencies (type "government agency") look instead for: new solicitations, RFIs and industry days (with due dates), contract awards the agency made, budget and program changes, reorganizations, and leadership changes. Use the website to make sure you have the right organization. Also spot facts that make the directory record out of date (a leader who left, a new executive, a new product line, a new HQ or website).
COMPANIES: ${JSON.stringify(list)}
Reply with only JSON:
{"stories":[{"companyId":"from the list", ...story}], "changes":[{"companyId":"…","type":"field_update|person_add|person_update","field":"website|hq|industry|summary|capabilities (field_update only)","value":"new value (field_update only)","person":{"name":"","title":"for a departure use: Left company"},"reason":"what the source says, one sentence","url":"https://…"}]}
where each story has these fields: ${STORY_SHAPE}
urgency: 0 to 3, where 3 means a deadline or effective date within 30 days, or a direct opening for LimeOwl. Return empty arrays when nothing new was found; most companies most days have nothing new.`;
  const out = parseJSON(await claudeSearch({ model: S.settings.scanModel, system: SYS_DESK, prompt, maxUses: Math.min(10, items.length * 2 + 1), signal }));
  let found = 0, chg = 0;
  const ids = new Set(items.map(c => c.id));
  for (const s of out?.stories || []) if (ids.has(s.companyId) && await saveStory(s, { companyId: s.companyId, companyName: byId(s.companyId)?.name || '' })) found++;
  for (const c of out?.changes || []) {
    if (!ids.has(c.companyId) || !['field_update', 'person_add', 'person_update'].includes(c.type)) continue;
    if (c.type === 'field_update' && (!['website', 'hq', 'industry', 'summary', 'capabilities'].includes(c.field) || !c.value)) continue;
    if (c.type !== 'field_update' && !c.person?.name) continue;
    await put('changes', { id: uid('chg'), companyId: c.companyId, type: c.type, field: c.field || '', value: String(c.value || ''), person: c.person ? { name: String(c.person.name || ''), title: String(c.person.title || '') } : null, reason: String(c.reason || ''), url: safeUrl(c.url), status: 'pending', createdAt: now() }); chg++;
  }
  if (out) for (const c of items) { const cur = byId(c.id); if (cur) await put('companies', { ...cur, lastScannedAt: now() }); }
  else throw new Error('Claude’s answer could not be read.');
  return { found, chg };
}
async function scanTopics(items, signal) {
  const since = (S.meta.lastRun || new Date(Date.now() - 14 * 864e5).toISOString()).slice(0, 10);
  const dir = S.companies.map(c => ({ id: c.id, name: c.name, does: String(c.capabilities || c.summary || '').slice(0, 120) })).slice(0, 300);
  const prompt = `Today is ${new Date().toISOString().slice(0, 10)}. Find what is new since ${since} on each of these watch topics:
${items.map((t, i) => `${i + 1}. ${t.text}`).join('\n')}
Focus on what a training-technology broker must act on: final and proposed rules (with comment deadlines and effective dates), enforcement trends, contract awards and open solicitations (with due dates), grants, and major product launches.
For each story, list in "related" the ids of Bullpen companies whose offerings fit it (could help a customer respond), from this directory: ${JSON.stringify(dir)}
Reply with only JSON: {"stories":[{"topic":"the watch topic, short", "related":["company ids"], ...story}]}
where each story has these fields: ${STORY_SHAPE}
urgency 0 to 3 as described. Return {"stories":[]} if nothing new.`;
  const out = parseJSON(await claudeSearch({ model: S.settings.scanModel, system: SYS_DESK, prompt, maxUses: items.length * 3, signal }));
  if (!out) throw new Error('Claude’s answer could not be read.');
  let found = 0;
  for (const s of out.stories || []) if (await saveStory(s, { companyId: '', topic: String(s.topic || '').slice(0, 60), related: (Array.isArray(s.related) ? s.related : []).map(String).filter(id => byId(id)) })) found++;
  return { found, chg: 0 };
}
$('#runbtn').addEventListener('click', runBrief);
$('#stopbtn').addEventListener('click', () => runCtl?.abort());
$('#bfilter').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.bf = b.dataset.f; render(); } });
$('#sq').addEventListener('input', e => { S.sq = e.target.value; render(); });

/* ---------- review changes ---------- */
function describeChange(c) {
  const co = byId(c.companyId)?.name || 'Unknown company';
  if (c.type === 'field_update') return `${co}: ${c.field} → “${c.value}”`;
  if (c.type === 'person_add') return `${co}: add ${c.person.name}${c.person.title ? ', ' + c.person.title : ''}`;
  return `${co}: ${c.person.name} is now “${c.person.title}”`;
}
function renderChanges() {
  const list = S.changes.filter(c => c.status === 'pending').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  $('#chglist').innerHTML = list.map(c => `<div class="change"><b>${esc(describeChange(c))}</b><div class="hint">${esc(c.reason)} ${safeUrl(c.url) ? link(c.url, 'Source') : ''} · ${esc(fmt(c.createdAt))}</div>
   <div class="sacts"><button class="btn sm" data-act="chgok" data-id="${esc(c.id)}">Accept</button><button class="btn ghost sm" data-act="chgno" data-id="${esc(c.id)}">Skip</button><button class="btn ghost sm" data-act="open" data-id="${esc(c.companyId)}">Open company</button></div></div>`).join('') || `<div class="empty"><h3>No changes waiting.</h3><p>When the brief finds that a record is out of date, the fix shows up here.</p></div>`;
}
async function applyChange(c) {
  const co = byId(c.companyId);
  if (co) {
    const note = { at: now(), text: `Updated from news: ${describeChange(c)}${c.url ? ' (' + c.url + ')' : ''}` };
    if (c.type === 'field_update') {
      const v = c.field === 'capabilities' && co.capabilities && !co.capabilities.includes(c.value) ? co.capabilities + '; ' + c.value : c.value;
      await put('companies', { ...co, [c.field]: v, notes: [...(co.notes || []), note], updatedAt: now() });
    } else {
      const ex = S.people.find(p => p.companyId === co.id && norm(p.name) === norm(c.person.name));
      if (ex) await put('people', { ...ex, title: c.person.title || ex.title, notes: [ex.notes, `${fmt(now())}: ${c.reason}`].filter(Boolean).join('\n') });
      else await put('people', { id: uid(c.person.name), name: c.person.name, title: c.person.title, email: '', phone: '', linkedin: '', bio: '', notes: c.reason, companyId: co.id, source: 'News', addedAt: now() });
      await put('companies', { ...byId(co.id), notes: [...(co.notes || []), note], updatedAt: now() });
    }
  }
  await put('changes', { ...c, status: 'accepted' });
}
$('#acceptall').addEventListener('click', async () => { const l = S.changes.filter(c => c.status === 'pending'); for (const c of l) await applyChange(c); toast(`Applied ${l.length} update(s)`); render(); });
$('#skipall').addEventListener('click', async () => { for (const c of S.changes.filter(c => c.status === 'pending')) await put('changes', { ...c, status: 'skipped' }); render(); });

/* ---------- directory & people ---------- */
const hay = c => [c.name, c.kind === 'agency' ? 'agency government' : '', c.dossier?.overview, (c.dossier?.offerings || []).join(' '), c.industry, c.hq, c.summary, c.capabilities, (c.tags || []).join(' '), (c.technologies || []).join(' '), c.source, (c.notes || []).map(n => n.text).join(' '), peopleOf(c.id).map(p => p.name + ' ' + p.title).join(' ')].join(' ').toLowerCase();
function renderDir() {
  document.querySelectorAll('#dkind button').forEach(b => b.classList.toggle('on', b.dataset.k === S.kind));
  const miss = dossierQueue().length; $('#dossbtn').textContent = miss ? `Build ${miss} dossier${miss > 1 ? 's' : ''}` : 'Dossiers up to date'; $('#dossbtn').disabled = !miss || S.dossRunning || !hasKey();
  const cnt = {}; S.companies.forEach(c => [...(c.tags || []), ...(c.technologies || [])].forEach(t => cnt[t] = (cnt[t] || 0) + 1));
  $('#dtags').innerHTML = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([t]) => `<button class="chip ${S.tag === t ? 'on' : ''}" data-act="tag" data-id="${esc(t)}">${esc(t)}</button>`).join('');
  const q = S.q.toLowerCase().trim();
  const list = S.companies.filter(c => (!S.kind || (c.kind || 'company') === S.kind) && (!S.tag || [...(c.tags || []), ...(c.technologies || [])].includes(S.tag)) && (!q || q.split(/\s+/).every(w => hay(c).includes(w)))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  $('#dcount').textContent = `${list.length} of ${S.companies.length} members`; renderSel();
  $('#dgrid').innerHTML = list.map(c => { const n = newsOf(c.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0]; const t = c.tier || 'active';
    const on = S.sel.includes(c.id); return `<button class="ccard${on ? ' sel' : ''}" data-act="open" data-id="${esc(c.id)}"><span class="chips">${on ? '<span class="tier key">✓ Selected</span>' : ''}${c.kind === 'agency' ? '<span class="tier agency">Agency</span>' : ''}${c.dossier ? '<span class="tier watching">Dossier</span>' : ''}</span><h3>${esc(c.name)}</h3><span class="hint">${esc([c.industry, c.hq].filter(Boolean).join(' · '))}</span><span style="font-size:14px">${esc(String(c.summary || '').slice(0, 140))}</span>${n ? `<span class="hint" style="border-top:1px solid var(--rule);padding-top:8px;margin-top:auto"><b>Latest:</b> ${esc(n.headline)}</span>` : ''}</button>`; }).join('') || `<div class="empty" style="grid-column:1/-1"><h3>No matches.</h3><p>Try another word, or add the company from Add &amp; scan.</p></div>`;
}
function renderPeople() {
  const q = S.pq.toLowerCase().trim();
  const list = S.people.filter(p => !q || [p.name, p.title, byId(p.companyId)?.name, p.email].join(' ').toLowerCase().includes(q)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  $('#pcount').textContent = `${list.length} people`;
  $('#ptable').innerHTML = list.map(p => `<tr class="click" data-act="openp" data-id="${esc(p.id)}"><td><b>${esc(p.name)}</b></td><td>${esc(p.title)}</td><td>${esc(byId(p.companyId)?.name || '')}</td><td>${esc(p.email || p.phone || '')}</td></tr>`).join('') || `<tr><td colspan="4" class="hint">No people yet. They’re added from scanned cards and company profiles.</td></tr>`;
}
$('#dq').addEventListener('input', e => { S.q = e.target.value; renderDir(); });
document.addEventListener('input', e => { if (e.target.id === 'bkq') bkResults(); });
document.addEventListener('keydown', e => { if (e.target.id === 'bkq' && e.key === 'Enter') { e.preventDefault(); $('#bkres [data-act=bkadd]')?.click(); } });
$('#pq').addEventListener('input', e => { S.pq = e.target.value; renderPeople(); });
$('#dkind').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.kind = b.dataset.k; renderDir(); } });
$('#dossbtn').addEventListener('click', () => runDossiers(true));

/* ---------- company & person sheets ---------- */
function openCompany(id) { S.open = id; S.editC = false; S.confirm = false; S.openP = null; S.editP = false; renderPerson(); renderDrawer(); $('#drawer').scrollTop = 0; }
function closeAll() { S.open = null; S.openP = null; S.editC = S.editP = false; renderDrawer(); renderPerson(); }
function scrim() { $('#scrim').hidden = !(S.open || S.openP); }
const kb = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
function renderDrawer() {
  const d = $('#drawer'), c = S.open && byId(S.open);
  if (!c) { d.hidden = true; S.open = null; scrim(); return; }
  d.hidden = false; scrim();
  if (S.editC) {
    d.innerHTML = `<div class="shead"><b>Edit ${c.kind === 'agency' ? 'agency' : 'company'}</b><div class="sacts" style="margin:0"><button class="btn ghost sm" data-act="canc">Cancel</button><button class="btn sm" data-act="savec">Save</button></div></div>
    <form id="cform">${[['name', 'Name'], ['website', 'Website'], ['industry', 'Industry'], ['hq', 'Headquarters'], ['phone', 'Phone'], ['email', 'Email'], ['linkedin', 'LinkedIn page']].map(([k, l]) => `<label class="l">${l}</label><input class="f" name="${k}" value="${esc(c[k])}">`).join('')}
    <label class="l">Type</label><select class="f" name="kind"><option value="company">Company</option><option value="agency" ${c.kind === 'agency' ? 'selected' : ''}>Government agency</option></select>
    <label class="l">Tags (comma separated)</label><input class="f" name="tags" value="${esc((c.tags || []).join(', '))}">
    <label class="l">Technologies (comma separated)</label><input class="f" name="technologies" value="${esc((c.technologies || []).join(', '))}">
    <label class="l">What they do</label><textarea class="f" name="summary">${esc(c.summary)}</textarea>
    <label class="l">Capabilities: problems they solve</label><textarea class="f" name="capabilities">${esc(c.capabilities)}</textarea>
    <label class="l">Where you met them</label><input class="f" name="source" value="${esc(c.source)}">
    <label class="l"><input type="checkbox" name="watch" ${c.watch === false ? '' : 'checked'}> Include in the brief</label></form>`; return;
  }
  const ppl = peopleOf(c.id), news = newsOf(c.id).sort((a, b) => String(b.publishedAt || b.createdAt).localeCompare(String(a.publishedAt || a.createdAt))), files = filesOf(c.id), notes = (c.notes || []).slice().reverse(), t = c.tier || 'active';
  d.innerHTML = `<div class="shead"><button class="btn ghost sm" data-act="close">Close</button><div class="sacts" style="margin:0"><button class="btn ghost sm" data-act="doss" data-id="${esc(c.id)}" ${S.dossRunning || !hasKey() ? 'disabled' : ''}>${c.dossier ? 'Refresh dossier' : 'Build dossier'}</button><button class="btn ghost sm" data-act="fit" data-id="${esc(c.id)}">Find client fits</button><label class="btn ghost sm">${c.logoId ? 'Change logo' : 'Set logo'}<input type="file" id="logoup" accept="image/*" hidden></label><button class="btn sm" data-act="editc">Edit</button></div></div>
  <div style="margin:4px 0 8px">${logoHtml(c, 56)}</div>
  <div class="kick">${c.kind === 'agency' ? '<span class="tier agency">Agency</span>' : ''}<span>${esc(c.industry || (c.kind === 'agency' ? 'Government' : 'Company'))}</span></div><h2>${esc(c.name)}</h2>
  ${glance(c, ppl, news)}
  <p style="font-family:Newsreader,Georgia,serif;font-size:19px">${esc(c.summary || 'No description yet. Tap Edit to add one.')}</p>
  <div class="chips">${[...(c.technologies || []), ...(c.tags || [])].map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div>
  ${carouselHtml(c)}
  <dl class="kv">${c.website ? `<dt>Website</dt><dd>${link(c.website)}</dd>` : ''}${c.hq ? `<dt>HQ</dt><dd>${esc(c.hq)}</dd>` : ''}${c.phone ? `<dt>Phone</dt><dd>${esc(c.phone)}</dd>` : ''}${c.email ? `<dt>Email</dt><dd>${esc(c.email)}</dd>` : ''}${c.linkedin ? `<dt>LinkedIn</dt><dd>${link(c.linkedin, 'Company page')}</dd>` : ''}${c.source ? `<dt>Met at</dt><dd>${esc(c.source)}</dd>` : ''}<dt>Added</dt><dd>${esc(fmt(c.addedAt))}</dd>${c.lastScannedAt ? `<dt>Checked</dt><dd>${esc(fmt(c.lastScannedAt))}</dd>` : ''}</dl>
  ${c.capabilities ? `<h4>Capabilities</h4><p>${esc(c.capabilities)}</p>` : ''}
  ${dossierHtml(c)}
  <h4>Leadership &amp; contacts</h4>${ppl.map(p => `<div class="person" data-act="openp" data-id="${esc(p.id)}"><span><b>${esc(p.name)}</b><br><span class="hint">${esc(p.title || '')}</span></span><span class="hint">${esc(p.email || p.phone || '')}</span></div>`).join('') || '<p class="hint">No contacts yet.</p>'}
  <div class="sacts"><button class="btn ghost sm" data-act="addp" data-id="${esc(c.id)}">Add a person</button></div>
  <h4>Files</h4>${files.map(f => `<div class="item" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span><b>${esc(f.name)}</b><br><span class="hint">${esc(kb(f.size || 0))} · ${esc(fmt(f.at))}</span></span><span class="sacts" style="margin:0"><button class="btn ghost sm" data-act="view" data-id="${esc(f.id)}">Open</button><button class="btn ghost sm" data-act="share" data-id="${esc(f.id)}">Share</button><button class="btn ghost sm" data-act="delf" data-id="${esc(f.id)}" aria-label="Delete file">✕</button></span></div>`).join('') || '<p class="hint">No files yet.</p>'}
  <label class="drop" style="padding:14px">Attach a brochure, card photo or document<input type="file" id="mupload" multiple></label>
  ${(() => { const ls = lessonsFor(c.id), ps = projectsOf(c.id); return ls.length || ps.length ? `<h4>Lessons from past projects</h4>${ls.map(l => `<div class="item"><div class="kick"><span>${esc(l.category)}</span><span class="byline">${esc(l.project.name || 'Project')}${l.project.period ? ' · ' + esc(l.project.period) : ''}</span></div>${esc(l.text)}</div>`).join('')}${ps.length ? `<div class="sacts"><span class="hint">Projects:</span>${ps.map(pp => `<button class="chip" data-act="projjump" data-id="${esc(pp.id)}">${esc(pp.name || 'Untitled')}</button>`).join('')}</div>` : ''}` : ''; })()}
  <h4>Contracts</h4>${news.filter(n => n.kind === 'contract').map(n => `<div class="item"><div class="kick"><span>${esc(fmt(n.publishedAt || n.createdAt))}</span>${n.amount ? `<span class="pri">${esc(n.amount)}</span>` : ''}${n.agency ? `<span>${esc(n.agency)}</span>` : ''}</div><b>${esc(n.headline)}</b>${safeUrl(n.url) ? ` · ${link(n.url, 'Source')}` : ''}</div>`).join('') || '<p class="hint">No contracts on record yet.</p>'}
  <h4>News</h4>${news.slice(0, 15).map(n => `<div class="item"><div class="kick"><span>${esc(KIND[n.kind] || 'News')}</span><span class="byline">${esc(fmt(n.publishedAt || n.createdAt))}</span></div><b>${esc(n.headline)}</b><div style="font-size:15px">${esc(n.summary)}</div>${safeUrl(n.url) ? `<div class="sacts">${link(n.url, 'Source')}</div>` : ''}</div>`).join('') || '<p class="hint">No stories yet. The brief will look.</p>'}
  <h4>Notes</h4><textarea class="f" id="nnote" placeholder="Conversation notes, pricing, who referred you, next step…"></textarea><div class="sacts"><button class="btn sm" data-act="addnote">Add note</button></div>
  ${notes.map(n => `<div class="item"><div class="hint">${esc(fmt(n.at))}</div><div style="white-space:pre-wrap">${esc(n.text)}</div></div>`).join('')}
  <h4>Remove</h4>${S.confirm ? `<p>Delete ${esc(c.name)}, its ${ppl.length} contacts and ${files.length} files? This can’t be undone.</p><div class="sacts"><button class="btn warn sm" data-act="delyes">Delete</button><button class="btn ghost sm" data-act="delno">Keep</button></div>` : `<button class="btn ghost sm" data-act="delc">Delete ${c.kind === 'agency' ? 'agency' : 'company'}</button>`}`;
}
function glance(c, ppl, news) {
  const d = c.dossier || {}, lastC = news.find(n => n.kind === 'contract');
  const cells = [['Founded', d.founded], ['HQ', d.headquarters || c.hq], ['Size', d.size], [c.kind === 'agency' ? 'Parent' : 'Ownership', d.ownership],
    ['Leads', ppl.slice(0, 2).map(p => `${p.name}${p.title ? ', ' + p.title : ''}`).join('; ') || (d.leadership || []).slice(0, 2).map(l => `${l.name}, ${l.title}`).join('; ')],
    ['Latest contract', lastC ? `${fmt(lastC.publishedAt || lastC.createdAt)}${lastC.amount ? ' · ' + lastC.amount : ''} · ${lastC.headline}` : ''],
    ['Contacts', `${ppl.length} people · ${filesOf(c.id).length} files · ${news.length} stories`],
    ['Dossier', c.dossier ? `Built ${fmt(c.dossier.builtAt)}` : S.dossRunning && S.dossCurrent === c.id ? 'Building now…' : 'Not built yet']].filter(x => x[1]);
  return `<div class="glance">${cells.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`;
}
/* ---------- pictures for dossiers ---------- */
const probe = url => new Promise(res => { const im = new Image(); const t = setTimeout(() => res(null), 9000); im.onload = () => { clearTimeout(t); res(im.naturalWidth >= 48 && im.naturalHeight >= 32 ? { w: im.naturalWidth, h: im.naturalHeight } : null); }; im.onerror = () => { clearTimeout(t); res(null); }; im.referrerPolicy = 'no-referrer'; im.src = url; });
// Can this picture actually be shown? (works for SVG too, unlike createImageBitmap on iPad)
function imgDecodes(blob) { return new Promise(res => { const u = URL.createObjectURL(blob), im = new Image(); const done = ok => { URL.revokeObjectURL(u); res(ok && im.naturalWidth > 0); }; im.onload = () => done(true); im.onerror = () => done(false); setTimeout(() => done(false), 8000); im.src = u; }); }
async function cacheImage(url, cid, name) {
  try { const r = await fetch(url, { mode: 'cors', referrerPolicy: 'no-referrer' }); if (!r.ok) return null; const b = await r.blob(); if (!/^image\//.test(b.type) || b.size > 6e6 || !(await imgDecodes(b))) return null; return (await storeFile(new File([b], name, { type: b.type }), cid, name)).id; } catch { return null; }
}
async function processMedia(cid) {
  const c = byId(cid); const m = c?.dossier?.media; if (!m) return;
  if (m.logo && !m.logo.fileId) { if (await probe(m.logo.url)) { m.logo.fileId = await cacheImage(m.logo.url, cid, 'Web logo - ' + c.name); } else m.logo = null; }
  const imgs = [];
  for (const im of m.images || []) { if (im.fileId) { imgs.push(im); continue; } const ok = await probe(im.url); if (!ok) continue; im.w = ok.w; im.h = ok.h; im.fileId = await cacheImage(im.url, cid, 'Web image - ' + (im.caption || c.name)); imgs.push(im); }
  m.images = imgs;
  const cur = byId(cid); const up = { ...cur, dossier: { ...cur.dossier, media: m } };
  if (!cur.logoId && m.logo?.fileId) up.logoId = m.logo.fileId;
  await put('companies', up);
}
const blobUrls = new Map();
function imgSrc(item) { if (item?.fileId) { const f = S.files.find(x => x.id === item.fileId); if (f) { if (!blobUrls.has(f.id)) blobUrls.set(f.id, URL.createObjectURL(f.blob)); return blobUrls.get(f.id); } } return item?.url || ''; }
const PAL = ['#1f4e79', '#b3261e', '#e08a00', '#14532d', '#5b3f9e', '#00737f', '#8c4d1a', '#333333'];
function monogram(c, size = 64) { let h = 0; for (const ch of c.name || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0; const ini = String(c.name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(w => w && !/^(inc|llc|ltd|the|of|and|co|corp)$/i.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
  return `<span class="mono" style="width:${size}px;height:${size}px;background:${PAL[h % PAL.length]};font-size:${Math.round(size * 0.36)}px" role="img" aria-label="${esc(c.name)}">${esc(ini)}</span>`; }
function logoHtml(c, size = 64) { const lf = c.logoId && S.files.find(f => f.id === c.logoId); const src = lf ? imgSrc({ fileId: lf.id }) : c.dossier?.media?.logo ? imgSrc(c.dossier.media.logo) : ''; return src ? `<img class="logoimg" src="${esc(src)}" alt="${esc(c.name)} logo" referrerpolicy="no-referrer" style="max-height:${size}px;max-width:${size * 2.6}px" onerror="this.replaceWith(document.createRange().createContextualFragment(this.dataset.fb))" data-fb="${esc(monogram(c, size))}">` : monogram(c, size); }
const iconSvg = (name, size = 22) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name] || ICONS.box}"/></svg>`;
function contractsChart(c) {
  const ks = newsOf(c.id).filter(n => n.kind === 'contract'); if (ks.length < 2) return '';
  const by = {}; for (const k of ks) { const y = String(k.publishedAt || k.createdAt).slice(0, 4); if (/^\d{4}$/.test(y)) by[y] = (by[y] || 0) + 1; }
  const ys = Object.keys(by).sort().slice(-6); if (ys.length < 1) return ''; const mx = Math.max(...ys.map(y => by[y]));
  return `<h5>Contract activity</h5><div class="kchart">${ys.map(y => `<div><span>${esc(y)}</span><i style="width:${Math.max(6, by[y] / mx * 100)}%"></i><b>${by[y]}</b></div>`).join('')}</div>`;
}
function directPeople(c) {
  const d = c.dossier || {}, rx = /sales|business dev|\bbd\b|account|partner|customer|growth|commercial|capture/i, lead = /\b(ceo|president|founder|managing director|general manager)\b/i;
  const pool = [...(d.salesPeople || []), ...peopleOf(c.id).map(p => ({ name: p.name, title: p.title || '' })), ...(d.leadership || []).map(l => ({ name: l.name, title: l.title }))];
  const seen = new Set(), out = []; for (const p of pool) { const k = norm(p.name); if (!p.name || seen.has(k) || /left company/i.test(p.title)) continue; seen.add(k); out.push(p); }
  return [...out.filter(p => rx.test(p.title)), ...out.filter(p => !rx.test(p.title) && lead.test(p.title)), ...out.filter(p => !rx.test(p.title) && !lead.test(p.title))].slice(0, 3);
}
function directRoutesHtml(c) {
  const d = c.dossier || {}, web = d.website || c.website, ppl = directPeople(c);
  if (!web && !d.contactUrl && !d.team && !ppl.length) return '';
  return `<h5>Reach them directly</h5><div class="why" style="background:var(--card);border:1px solid var(--rule)">${web ? `<div><b>Website:</b> ${link(web)}</div>` : ''}${d.contactUrl ? `<div><b>Contact page:</b> ${link(d.contactUrl)}</div>` : ''}${d.team ? `<p style="margin:6px 0">${esc(d.team)}</p>` : ''}${ppl.length ? `<div><b>People to know:</b> ${ppl.map(p => `${esc(p.name)}${p.title ? ' (' + esc(p.title) + ')' : ''}`).join(' · ')}</div>` : ''}</div>`;
}
function dossierHtml(c) {
  const d = c.dossier;
  const mailBtn = `<button class="btn lime sm" data-act="mailprof" data-id="${esc(c.id)}">Email to a customer</button>`;
  const form = S.mailFor === c.id ? `<div class="why" style="margin:10px 0"><b>Email a profile of ${esc(c.name)}</b><div class="hint">A one-page profile with your branding. LimeOwl is the contact: the vendor’s contact details and your private notes are left out.</div>
    <label class="l">Customer (optional)</label><input class="f" id="mpclient" placeholder="e.g. Ridgeway Aviation Academy">
    <label class="l">A line from you (optional)</label><textarea class="f" id="mpnote" style="min-height:60px" placeholder="You asked about VR headsets for pilot training: here’s one we rate."></textarea>
    <label class="l">What the customer needs (optional)</label>${S.briefings.length ? `<select class="f" id="mpbrief"><option value="">Use the requirement from a client brief…</option>${S.briefings.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(b => `<option value="${esc(b.id)}">${esc([b.client, b.data?.title].filter(Boolean).join(': ') || 'Untitled brief')}</option>`).join('')}</select>` : ''}
    <textarea class="f" id="mpreq" style="min-height:60px" placeholder="e.g. FAA-qualifiable helicopter FTD for a Part 141 school, delivery within 12 months"></textarea>
    <label class="l">Why they fit (goes on the profile; leave blank to skip)</label><textarea class="f" id="mpwhy" style="min-height:70px" placeholder="Claude can draft this from the requirement and the dossier. Edit freely."></textarea>
    <div class="sacts" style="margin-top:4px"><button class="btn ghost sm" data-act="mpwhy" data-id="${esc(c.id)}">Draft with Claude</button></div>
    <label class="l">LimeOwl’s experience with them (optional)</label><textarea class="f" id="mpexp" style="min-height:60px" placeholder="Work you’ve done with them that you’d tell any customer, e.g. “We integrated a Veris VR trainer for a Part 141 school in 2026; delivered on schedule.” Not private opinions.">${esc(c.experience || '')}</textarea>
    <div class="hint">Saved with ${esc(c.name)} for next time.</div>
    <label class="l"><input type="checkbox" id="mpdirect" checked> Include ways to contact them directly (website, contact page, team and names: no personal emails or phones)</label>
    <div class="sacts"><button class="btn sm" data-act="mailgo" data-id="${esc(c.id)}">Create profile &amp; email</button><button class="btn ghost sm" data-act="mailno">Cancel</button></div></div>` : '';
  const h4 = (extra) => `<h4 style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>Dossier ${extra}</span>${mailBtn}</h4>${form}`;
  if (!d) return `${h4('')}<p class="hint">No dossier yet. It builds automatically when the app is online, or tap Build dossier.</p>`;
  const imgs = (d.media?.images || []);
  const gallery = imgs.length ? `<div class="gallery">${imgs.map(im => `<figure><img src="${esc(imgSrc(im))}" alt="${esc(im.caption || c.name)}" referrerpolicy="no-referrer" loading="lazy" data-act="viewimg" data-id="${esc(im.id)}" onerror="this.closest('figure').remove()"><figcaption>${esc(im.caption)}${im.source ? ' · ' + link(im.source, 'source') : ''}</figcaption>
    <div class="sacts" style="margin:4px 0 0"><label class="hint" style="display:flex;gap:4px;align-items:center"><input type="checkbox" data-act="medok" data-id="${esc(im.id)}" ${im.client ? 'checked' : ''}> OK for customers</label><button class="btn ghost sm" style="min-height:28px" data-act="medrm" data-id="${esc(im.id)}" aria-label="Remove picture">✕</button></div></figure>`).join('')}</div>` : '';
  const offers = d.offerings?.length ? `<h5>${c.kind === 'agency' ? 'Programs &amp; mission areas' : 'Products &amp; services'}</h5><div class="offers">${d.offerings.map(o => `<div>${iconSvg(iconFor(o))}<span>${esc(o)}</span></div>`).join('')}</div>` : '';
  const list = (t, a) => a?.length ? `<h5>${t}</h5><div class="chips">${a.map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div>` : '';
  return `${h4(`<span class="hint" style="font-family:Inter,sans-serif;font-size:13px">built ${esc(fmt(d.builtAt))}${imgs.length ? '' : ' · no usable pictures found online'}</span>`)}<div class="dossier">
  ${gallery}
  ${d.overview && !String(c.summary || '').startsWith(d.overview.slice(0, 40)) ? `<p>${esc(d.overview)}</p>` : ''}
  ${d.fit ? `<div class="why"><b>How LimeOwl fits:</b> ${esc(d.fit)}</div>` : ''}
  ${c.experience ? `<div class="why" style="background:var(--card);border:1px solid var(--rule)"><b>LimeOwl’s experience (shown to customers):</b> ${esc(c.experience)}</div>` : ''}
  ${directRoutesHtml(c)}
  ${d.buying ? `<div class="why"><b>How they buy:</b> ${esc(d.buying)}</div>` : ''}
  ${offers}
  ${d.history?.length ? `<h5>History</h5><ol class="tl2">${d.history.map(h => `<li><b>${esc(h.year)}</b><span>${esc(h.event)}</span></li>`).join('')}</ol>` : ''}
  ${contractsChart(c)}
  ${d.leadership?.length ? `<h5>Leadership</h5><div class="leaders">${d.leadership.map(l => `<div><span class="mono" style="width:36px;height:36px;font-size:13px;background:var(--ink);color:var(--bg)">${esc(l.name.split(/\s+/).map(w => w[0]).slice(0, 2).join(''))}</span><span><b>${esc(l.name)}</b><br><span class="hint">${esc(l.title)}</span>${l.background ? `<br><span style="font-size:13px">${esc(l.background)}</span>` : ''}</span></div>`).join('')}</div>` : ''}
  ${list(c.kind === 'agency' ? 'Who they serve' : 'Customers', d.customers)}
  ${list('Partners', d.partners)}${list(c.kind === 'agency' ? 'Key vendors and primes' : 'Competitors', d.competitors)}
  ${d.locations?.length ? `<h5>Locations</h5><p>${esc(d.locations.join(' · '))}</p>` : ''}
  ${d.watch ? `<h5>What to watch</h5><p>${esc(d.watch)}</p>` : ''}
  ${d.sources?.length ? `<details><summary class="hint">${d.sources.length} sources</summary><ul>${d.sources.map(x => `<li>${link(x.url, x.title || x.url)}</li>`).join('')}</ul></details>` : ''}</div>`;
}

/* ---------- dossiers ---------- */
const DOSSIER_SHAPE = `{"overview":"3-5 sentences: who they are and what they do now","founded":"year","headquarters":"city, state","locations":["other sites"],"size":"employees, revenue or budget as the source states","ownership":"private / public (ticker) / subsidiary of X; for agencies the parent department or command","history":[{"year":"","event":"one line","url":"page that reports it, if any"}],"leadership":[{"name":"","title":"","background":"one line","url":""}],"offerings":["for companies: products and services; for agencies: programs and mission areas"],"customers":["notable customers; for agencies: who they serve"],"contracts":[{"date":"YYYY-MM-DD","title":"","counterparty":"buying agency, or for agencies the awardee","amount":"as stated","url":"https://…"}],"partners":[],"competitors":["for agencies: key vendors and primes"],"buying":"agencies and big buyers only: contract vehicles, primes, budget lines, upcoming solicitations or industry days; else empty","fit":"2-3 sentences: concrete ways LimeOwl could partner with, sell through, or sell into them","watch":"what to watch next","website":"official homepage URL","contactUrl":"URL of their contact / contact-sales page","team":"1-2 sentences about the team a customer would deal with, especially sales or business development","salesPeople":[{"name":"","title":"","url":"public profile or team page"}],"logo":{"url":"direct image URL of the organization's logo","source":"page it was on"},"images":[{"url":"direct image URL","caption":"what it shows, a few words","source":"page it was on"}],"sources":[{"title":"","url":"https://…"}]}`;
function dossierQueue() { return S.companies.filter(c => c.watch !== false && (!c.dossier || days(c.dossier.builtAt) > 120)); }
async function buildDossier(c, signal) {
  const kind = c.kind === 'agency' ? 'government agency' : 'company';
  const prompt = `Build a business-intelligence dossier on this ${kind} for LimeOwl's partner directory (the Bullpen). Today is ${new Date().toISOString().slice(0, 10)}.
${JSON.stringify({ name: c.name, website: c.website, industry: c.industry, hq: c.hq, whatWeKnow: c.summary, capabilities: c.capabilities, notes: (c.notes || []).slice(-5).map(n => n.text), knownPeople: peopleOf(c.id).map(p => `${p.name}, ${p.title || ''}`) })}
Research it thoroughly: official website and About/leadership pages, press releases, government contract records (usaspending.gov, sam.gov, defense.gov announcements), public LinkedIn company page, trade press, Wikipedia or Crunchbase-style summaries. Make sure every fact is about this exact organization (check the website). Contracts: up to 12 most recent and significant, with amounts as stated. Only include facts you found; leave a field empty or a list [] rather than guess.
Contact routes: give the official homepage and the contact or contact-sales page, and the names and titles of up to 3 people in sales, business development or partnerships named publicly on their site, press releases or public LinkedIn (titles as stated; no personal emails or phone numbers).
Pictures: look for the organization's logo and up to 6 official images of its products, simulators, equipment or facilities, from its own website, press or media kit, or reputable news coverage. Give direct image file URLs you actually saw in page content (jpg, png, webp, gif or svg); never build or guess a URL. Leave logo empty and images [] if you found none; that is fine.
Reply with only JSON in this shape: ${DOSSIER_SHAPE}`;
  const out = parseJSON(await claudeSearch({ model: S.settings.dossierModel || S.settings.model, system: SYS_DESK, prompt, maxUses: 12, max_tokens: 10000, signal, fetchPages: true }));
  if (!out || typeof out !== 'object') throw new Error('Claude’s dossier could not be read.');
  const arr = (x, n = 30) => (Array.isArray(x) ? x : []).slice(0, n);
  const str = x => typeof x === 'string' ? x : '';
  const d = { builtAt: now(), overview: str(out.overview), founded: String(out.founded || ''), headquarters: str(out.headquarters), locations: arr(out.locations).map(String), size: str(out.size), ownership: str(out.ownership),
    history: arr(out.history).filter(h => h?.event).map(h => ({ year: String(h.year || ''), event: String(h.event), url: safeUrl(h.url) })), leadership: arr(out.leadership, 20).filter(l => l?.name).map(l => ({ name: String(l.name), title: String(l.title || ''), background: String(l.background || ''), url: safeUrl(l.url) })),
    offerings: arr(out.offerings).map(String), customers: arr(out.customers).map(String), partners: arr(out.partners).map(String), competitors: arr(out.competitors).map(String),
    buying: str(out.buying), fit: str(out.fit), watch: str(out.watch),
    website: safeUrl(out.website), contactUrl: safeUrl(out.contactUrl), team: str(out.team), salesPeople: arr(out.salesPeople, 5).filter(x => x?.name).map(x => ({ name: String(x.name), title: String(x.title || ''), url: safeUrl(x.url) })),
    media: { logo: safeUrl(out.logo?.url) ? { url: safeUrl(out.logo.url), source: safeUrl(out.logo.source), client: true } : null, images: arr(out.images, 8).filter(x => safeUrl(x?.url)).map(x => ({ id: uid('img'), url: safeUrl(x.url), caption: String(x.caption || ''), source: safeUrl(x.source), client: false })) },
    sources: arr(out.sources, 40).filter(x => safeUrl(x?.url)).map(x => ({ title: String(x.title || ''), url: safeUrl(x.url) })) };
  const cur = byId(c.id); if (!cur) return;
  const up = { ...cur, dossier: d, updatedAt: now() };
  if (!up.summary && d.overview) up.summary = d.overview.split(/(?<=\.)\s/).slice(0, 2).join(' ');
  if (!up.hq && d.headquarters) up.hq = d.headquarters;
  if (!up.website && d.website) up.website = d.website;
  const keep = cur.dossier?.media; if (keep) { d.media.images = [...(keep.images || []).filter(i => i.fileId), ...d.media.images.filter(i => !(keep.images || []).some(k => k.url === i.url))].slice(0, 10); if (!d.media.logo && keep.logo) d.media.logo = keep.logo; }
  await put('companies', up);
  await processMedia(c.id);
  for (const k of arr(out.contracts, 12)) if (k?.title && safeUrl(k.url)) await saveStory({ headline: k.title, summary: [k.counterparty, k.amount].filter(Boolean).join(' · '), kind: 'contract', url: k.url, source: 'Dossier research', publishedAt: k.date, agency: c.kind === 'agency' ? '' : k.counterparty, amount: k.amount }, { companyId: c.id, companyName: c.name, read: true });
  for (const l of d.leadership) {
    const ex = S.people.find(p => p.companyId === c.id && norm(p.name) === norm(l.name));
    if (!ex) await put('people', { id: uid(l.name), name: l.name, title: l.title, email: '', phone: '', linkedin: l.url && /linkedin\.com/.test(l.url) ? l.url : '', bio: l.background, notes: '', companyId: c.id, source: 'Dossier research', addedAt: now() });
    else if (l.title && norm(ex.title) !== norm(l.title) && !S.changes.some(x => x.companyId === c.id && x.person && norm(x.person.name) === norm(l.name) && norm(x.person.title) === norm(l.title)))
      await put('changes', { id: uid('chg'), companyId: c.id, type: 'person_update', field: '', value: '', person: { name: ex.name, title: l.title }, reason: `Dossier research lists ${ex.name} as ${l.title} (you have “${ex.title || 'no title'}”).`, url: l.url || '', status: 'pending', createdAt: now() });
  }
}
/* ---------- brochures & cards: auto-attach by name, carousel with page-1 thumbnails ---------- */
const matBase = n => String(n || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s+-\s+(vendor )?materials.*$/i, '').trim();
const noParen = t => String(t || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
function companyForFile(name) {
  const b = matBase(name), b1 = norm(b), b2 = norm(noParen(b)); if (!b2) return null;
  const cs = S.companies.map(c => ({ c, a: norm(c.name), p: norm(noParen(c.name)) }));
  const hit = cs.find(x => x.a === b1 || x.p === b2 || x.a === b2 || x.p === b1)
    || cs.filter(x => x.p.length >= 4 && b2.length >= 4 && (b2.startsWith(x.p + ' ') || x.p.startsWith(b2 + ' '))).sort((m, n) => n.p.length - m.p.length)[0];
  return hit?.c || null;
}
const looseFile = f => !f.companyId && !String(f.id).startsWith('pdf-') && !/^(Requirements|Customer logo) - /.test(f.name);
async function autoAttach(onlyC) {
  let n = 0;
  for (const f of S.files) {
    const misfiled = f.companyId && /vendor materials/i.test(f.name);
    if (!looseFile(f) && !misfiled) continue;
    const c = companyForFile(f.name); if (!c || c.id === f.companyId || (onlyC && c.id !== onlyC.id)) continue;
    const up = { companyId: c.id, event: f.event || (c.events || [])[0] || '' }; Object.assign(f, up); await DB.put('files', f); n++;
  }
  return n;
}
const thumbUrls = new Map();
function materialsOf(c) {
  const media = new Set([c.logoId, c.dossier?.media?.logo?.fileId, ...(c.dossier?.media?.images || []).map(i => i.fileId)].filter(Boolean));
  return filesOf(c.id).filter(f => !media.has(f.id) && !String(f.id).startsWith('pdf-') && (/^image\//.test(f.type) || /pdf/.test(f.type))).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function thumbSrc(f) { const b = f.thumb || (/^image\//.test(f.type) ? f.blob : null); if (!b) return ''; if (!thumbUrls.has(f.id)) thumbUrls.set(f.id, URL.createObjectURL(b)); return thumbUrls.get(f.id); }
function carouselHtml(c) {
  const ms = materialsOf(c); if (!ms.length) return '';
  setTimeout(fillThumbs, 60);
  ms.sort((a, b) => (b.card ? 1 : 0) - (a.card ? 1 : 0));
  return `<h4>Brochures &amp; cards <span class="hint" style="font-weight:400">${ms.length} · tap one to show a client</span></h4><div class="mcar">${ms.map(f => { const src = thumbSrc(f), r = f.ratio || 0.77, w = f.card ? 300 : Math.round(Math.max(130, Math.min(320, 190 * r))); return `<button class="mtile${f.card ? ' card' : ''}" style="width:${w}px" data-act="view" data-id="${esc(f.id)}" data-thumb="${esc(f.id)}">${src ? `<img src="${src}" alt="">` : `<span class="mph">${/pdf/.test(f.type) ? 'PDF' : 'IMG'}</span>`}<span class="mcap">${f.card ? '<b>Card</b> · ' : ''}${esc(matBase(f.name))}${f.event ? ' · ' + esc(f.event) : ''}</span></button>`; }).join('')}</div>`;
}
// Render page 1 (or the photo), trim the white space around it, and recognise business cards by shape
async function makeThumb(f) {
  let cv;
  if (/pdf/.test(f.type)) {
    await ensurePdfjs();
    const doc = await openPdf(f.blob), pg = await doc.getPage(1);
    const b0 = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: Math.min(3, 1600 / b0.width, Math.sqrt(4.5e6 / (b0.width * b0.height))) }); cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); await pg.render({ canvasContext: cx, viewport: vp }).promise;
  } else {
    const bmp = await createImageBitmap(f.blob), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)); cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
  }
  // find the content box on a small copy
  const sw = 240, sh = Math.max(1, Math.round(cv.height * sw / cv.width)), sm = document.createElement('canvas'); sm.width = sw; sm.height = sh; const sx = sm.getContext('2d'); sx.drawImage(cv, 0, 0, sw, sh);
  const px = sx.getImageData(0, 0, sw, sh).data; let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const i = (y * sw + x) * 4; if (Math.min(px[i], px[i + 1], px[i + 2]) < 228) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  let out = cv, frac = 1;
  if (x1 > x0 && y1 > y0) {
    const m = 0.015, X0 = Math.max(0, (x0 / sw - m)) * cv.width, Y0 = Math.max(0, (y0 / sh - m)) * cv.height, X1 = Math.min(1, ((x1 + 1) / sw + m)) * cv.width, Y1 = Math.min(1, ((y1 + 1) / sh + m)) * cv.height;
    frac = (X1 - X0) * (Y1 - Y0) / (cv.width * cv.height);
    if (frac < 0.92) { out = document.createElement('canvas'); out.width = Math.round(X1 - X0); out.height = Math.round(Y1 - Y0); out.getContext('2d').drawImage(cv, X0, Y0, out.width, out.height, 0, 0, out.width, out.height); }
  }
  const ratio = out.width / out.height, cardShape = ratio > 1.4 && ratio < 2.1;
  const card = cardShape && (/card/i.test(f.name) || (/pdf/.test(f.type) ? frac < 0.6 : true));
  const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', 0.86));
  return { blob, ratio, card };
}
let thumbBusy = false;
async function fillThumbs() {
  if (thumbBusy) return; thumbBusy = true; let changed = false;
  try { for (const el of [...document.querySelectorAll('[data-thumb]')]) { const f = S.files.find(x => x.id === el.dataset.thumb); if (!f || f.thumbV === 2 || f.thumbFailed) continue;
      try { const t = await makeThumb(f); Object.assign(f, { thumb: t.blob, ratio: t.ratio, card: t.card, thumbV: 2 }); await DB.put('files', f); thumbUrls.delete(f.id); changed = true; } catch { f.thumbFailed = true; } } }
  finally { thumbBusy = false; }
  if (changed && S.open) renderDrawer();
}
let dossCtl = null;
async function runDossiers(manual, onlyId) {
  if (S.dossRunning || !hasKey()) return;
  if (!manual && (!S.settings.autoDossier || !navigator.onLine)) return;
  const q = onlyId ? [byId(onlyId)].filter(Boolean) : dossierQueue().sort((a, b) => String(a.addedAt || '').localeCompare(String(b.addedAt || '')));
  if (!q.length) return;
  S.dossRunning = true; dossCtl = new AbortController(); let done = 0, failed = 0, lastErr = '';
  const st = $('#dstatus');
  for (const c of q) {
    if (dossCtl.signal.aborted || !navigator.onLine) break;
    S.dossCurrent = c.id; st.textContent = `Building dossiers ${done + 1}/${q.length}: ${c.name}…`; render();
    try { await buildDossier(c, dossCtl.signal); done++; await autoAttach(byId(c.id) || c); }
    catch (e) { if (dossCtl.signal.aborted) break; failed++; lastErr = e.message; if (/cap|API key|rate/.test(e.message)) break; }
  }
  S.dossRunning = false; S.dossCurrent = null;
  st.textContent = done || failed ? `Dossiers: ${done} built${failed ? `, ${failed} failed (${lastErr})` : ''}${!navigator.onLine ? '. Paused: offline' : ''}.` : '';
  setTimeout(() => { if (!S.dossRunning) st.textContent = ''; }, 15000);
  render();
}
addEventListener('online', () => setTimeout(() => runDossiers(false), 3000));

function renderPerson() {
  const m = $('#pmodal'), p = S.openP && (S.openP === 'new' ? { id: 'new', companyId: S.newPCompany } : S.people.find(x => x.id === S.openP));
  if (!p) { m.hidden = true; S.openP = null; scrim(); return; }
  m.hidden = false; scrim();
  const c = byId(p.companyId);
  if (S.editP || p.id === 'new') {
    m.innerHTML = `<div class="shead"><b>${p.id === 'new' ? 'New person' : 'Edit person'}</b><div class="sacts" style="margin:0"><button class="btn ghost sm" data-act="cancp">Cancel</button><button class="btn sm" data-act="savep">Save</button></div></div>
    <form id="pform">${[['name', 'Name'], ['title', 'Title'], ['email', 'Email'], ['phone', 'Phone'], ['linkedin', 'LinkedIn URL']].map(([k, l]) => `<label class="l">${l}</label><input class="f" name="${k}" value="${esc(p[k])}">`).join('')}
    <label class="l">Company</label><select class="f" name="companyId">${S.companies.slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => `<option value="${esc(x.id)}" ${x.id === p.companyId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
    <label class="l">Background</label><textarea class="f" name="bio">${esc(p.bio)}</textarea>
    <label class="l">Your notes</label><textarea class="f" name="notes">${esc(p.notes)}</textarea></form>`; return;
  }
  m.innerHTML = `<div class="shead"><button class="btn ghost sm" data-act="closep">Back</button><div class="sacts" style="margin:0"><button class="btn ghost sm" data-act="askp">Ask about them</button><button class="btn sm" data-act="editp">Edit</button></div></div>
  <div class="kick">${esc(p.title || 'Contact')}</div><h2>${esc(p.name)}</h2>
  ${c ? `<p><button class="chip on" data-act="open" data-id="${esc(c.id)}">${esc(c.name)}</button></p>` : ''}
  <dl class="kv">${p.email ? `<dt>Email</dt><dd>${esc(p.email)}</dd>` : ''}${p.phone ? `<dt>Phone</dt><dd>${esc(p.phone)}</dd>` : ''}${p.linkedin ? `<dt>LinkedIn</dt><dd>${link(p.linkedin, 'Profile')}</dd>` : ''}${p.source ? `<dt>Met at</dt><dd>${esc(p.source)}</dd>` : ''}</dl>
  ${p.bio ? `<h4>Background</h4><p>${esc(p.bio)}</p>` : ''}${p.notes ? `<h4>Notes</h4><p style="white-space:pre-wrap">${esc(p.notes)}</p>` : ''}
  <h4>Remove</h4><button class="btn ghost sm" data-act="delp">Delete this contact</button>`;
}
const formObj = f => Object.fromEntries([...new FormData(f).entries()].map(([k, v]) => [k, String(v).trim()]));

/* ---------- files ---------- */
// Copy the bytes: a File picked from Google Drive/Files is only a link to a temporary copy that iPadOS later deletes
async function ownBlob(file) { return new Blob([await file.arrayBuffer()], { type: file.type || 'application/octet-stream' }); }
async function blobOk(b) { try { await b.slice(0, 16).arrayBuffer(); return true; } catch { return false; } }
async function storeFile(file, companyId, name, extra = {}) {
  file = await ownBlob(file).then(b => Object.assign(b, { name: file.name })).catch(() => file);
  const f = { id: uid(name || file.name || 'file'), companyId, name: name || file.name || 'file', type: file.type || 'application/octet-stream', size: file.size || 0, at: now(), blob: file, ...(extra.event ? { event: extra.event } : {}), ...(extra.advertised ? { advertised: extra.advertised } : {}), ...(extra.tags?.length ? { tags: extra.tags } : {}) };
  await put('files', f); return f;
}
let viewUrl = null;
function viewFile(id, full) {
  const f = S.files.find(x => x.id === id); if (!f) return;
  if (f.card && f.thumb && !full) { const src = thumbSrc(f); const v = $('#viewer'); v.hidden = false;
    v.innerHTML = `<header><b>${esc(matBase(f.name))} · business card</b><span class="sacts" style="margin:0"><button class="btn ghost sm" data-act="fullscan" data-id="${esc(f.id)}">Show the full scan</button><button class="btn ghost sm" data-act="share" data-id="${esc(f.id)}">Share / Save</button><button class="btn sm" data-act="closeview">Close</button></span></header><div class="body" style="background:#3a3d42;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box"><img src="${src}" alt="Business card" style="display:block;width:min(92vw,900px);max-width:none;height:auto;max-height:78vh;object-fit:contain;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.5);background:#fff"></div>`; return; }
  if (viewUrl) URL.revokeObjectURL(viewUrl); viewUrl = URL.createObjectURL(f.blob);
  const v = $('#viewer'); v.hidden = false;
  const isImg = /^image\//.test(f.type), isPdf = f.type === 'application/pdf';
  v.innerHTML = `<header><b>${esc(f.name)}</b><span class="sacts" style="margin:0">${isPdf ? `<button class="btn ghost sm" data-act="pz" data-id="out" aria-label="Zoom out">−</button><button class="btn ghost sm" data-act="pz" data-id="in" aria-label="Zoom in">+</button><button class="btn ghost sm" data-act="pz" data-id="fit">Fit width</button><button class="btn ghost sm" data-act="pz" data-id="page">Whole page</button>` : ''}<button class="btn ghost sm" data-act="share" data-id="${esc(f.id)}">Share / Save</button><button class="btn sm" data-act="closeview">Close</button></span></header><div class="body">${isImg ? `<img src="${viewUrl}" alt="">` : isPdf ? `<div class="pdfpages" id="pdfpages"><p class="hint" style="color:#ddd">Opening…</p></div>` : `<p class="hint" style="padding:30px">This file type can’t be previewed. Use Share / Save to open it in another app.</p>`}</div>`;
  if (isPdf) renderPdfPages(f, viewUrl);
}
// PDF viewer: lays out every page, but only draws the pages near the screen and frees the rest,
// so a 100-page catalog stays within the iPad's memory. A page that fails retries at lower detail.
let pdfViewTok = 0, PV = null;
async function renderPdfPages(f, url) {
  const tok = ++pdfViewTok, box = $('#pdfpages');
  try {
    await ensurePdfjs();
    const doc = await openPdf(f.blob); if (tok !== pdfViewTok) return;
    box.innerHTML = ''; const n = doc.numPages, fitW = Math.min((box.clientWidth || 800) - 24, 1100);
    const lab = document.createElement('div'); lab.className = 'hint'; lab.style.cssText = 'color:#ddd;text-align:center;margin-bottom:8px'; lab.textContent = `${n} page${n === 1 ? '' : 's'} · pinch or use − + to zoom`; box.append(lab);
    PV = { tok, doc, z: 1, fitW, pages: [], fid: f.id };
    const first = await doc.getPage(1), b1 = first.getViewport({ scale: 1 });
    for (let i = 1; i <= n; i++) { const slot = document.createElement('div'); slot.className = 'pslot'; box.append(slot); PV.pages.push({ i, slot, bw: b1.width, bh: b1.height, pg: i === 1 ? first : null, drawn: 0, busy: false }); }
    layoutPdf(); box.onscroll = () => schedulePdfDraw(); schedulePdfDraw(0);
  } catch (e) { const lost = !(await blobOk(f.blob)); if (tok === pdfViewTok && box) box.innerHTML = `<div style="color:#eee;padding:30px;text-align:center"><p>${lost ? 'This file’s contents were lost from the iPad. Add it again from Google Drive (Files → Add brochures &amp; cards) and it will be repaired in place.' : `This file couldn’t be opened here (${esc(e?.message || 'unknown error')}).`}</p><p><button class="btn sm" data-act="share" data-id="${esc(f.id)}">Open it in another app</button></p></div>`; }
}
function layoutPdf() { for (const P of PV.pages) { const w = PV.fitW * PV.z; P.slot.style.width = w + 'px'; P.slot.style.height = (w * P.bh / P.bw) + 'px'; } }
let pdfDrawT = 0;
function schedulePdfDraw(ms = 120) { clearTimeout(pdfDrawT); pdfDrawT = setTimeout(drawVisiblePdf, ms); }
async function drawVisiblePdf() {
  if (!PV) return; const box = $('#pdfpages'); if (!box || $('#viewer').hidden) return; const tok = PV.tok;
  const top = box.scrollTop - box.clientHeight, bot = box.scrollTop + box.clientHeight * 2;
  for (const P of PV.pages) {
    const y0 = P.slot.offsetTop, y1 = y0 + P.slot.offsetHeight, near = y1 > top && y0 < bot;
    if (!near) { if (P.drawn) { P.slot.innerHTML = ''; P.drawn = 0; } continue; }
    if (P.busy) continue; await drawPdfPage(P); if (!PV || PV.tok !== tok) return;
  }
}
async function drawPdfPage(P) {
  const cssW = PV.fitW * PV.z, dpr = Math.min(window.devicePixelRatio || 1, 2);
  let scale = cssW / P.bw * dpr; const maxPx = 4.5e6; if (P.bw * P.bh * scale * scale > maxPx) scale = Math.sqrt(maxPx / (P.bw * P.bh));
  if (P.drawn && Math.abs(P.drawn - scale) / scale < 0.15) return;
  P.busy = true;
  try {
    if (!P.pg) { P.pg = await PV.doc.getPage(P.i); const v = P.pg.getViewport({ scale: 1 }); if (Math.abs(v.width - P.bw) > 1 || Math.abs(v.height - P.bh) > 1) { P.bw = v.width; P.bh = v.height; layoutPdf(); } }
    for (const s of [scale, scale * 0.6, scale * 0.35]) {
      const vp = P.pg.getViewport({ scale: s }), cv = document.createElement('canvas'); cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
      const cx = cv.getContext('2d'); if (!cx) { cv.width = cv.height = 0; continue; }
      try { cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); await P.pg.render({ canvasContext: cx, viewport: vp }).promise; P.slot.innerHTML = ''; P.slot.append(cv); P.drawn = scale; return; }
      catch { cv.width = cv.height = 0; }
    }
    P.slot.innerHTML = `<div class="hint" style="padding:20px;text-align:center">Page ${P.i} couldn’t be drawn. <button class="btn ghost sm" data-act="share" data-id="${esc(PV.fid)}">Open the file in another app</button></div>`;
  } finally { P.busy = false; }
}
let pzTimer = 0;
function setPdfZoom(z, live) {
  if (!PV) return; const box = $('#pdfpages'); if (!box) return;
  const old = PV.z; PV.z = Math.max(0.25, Math.min(5, z));
  const cx = box.scrollLeft + box.clientWidth / 2, cy = box.scrollTop + box.clientHeight / 2, k = PV.z / old;
  layoutPdf(); box.scrollLeft = cx * k - box.clientWidth / 2; box.scrollTop = cy * k - box.clientHeight / 2;
  schedulePdfDraw(live ? 250 : 0);
}
function pdfZoomAction(kind) {
  if (!PV) return; const box = $('#pdfpages');
  if (kind === 'in') setPdfZoom(PV.z * 1.35); else if (kind === 'out') setPdfZoom(PV.z / 1.35); else if (kind === 'fit') setPdfZoom(1);
  else if (kind === 'page') { const P = PV.pages[0]; if (!P) return; const mid = box.scrollTop + box.clientHeight / 2, cur = PV.pages.findIndex(x => x.slot.offsetTop + x.slot.offsetHeight > mid);
    setPdfZoom((box.clientHeight - 24) / (P.bh * PV.fitW / P.bw)); const t = PV.pages[Math.max(0, cur)]?.slot; if (t) { box.scrollTop = t.offsetTop - 12; box.scrollLeft = 0; } schedulePdfDraw(0); }
}
document.addEventListener('gesturestart', e => { if (!e.target.closest?.('#pdfpages') || !PV) return; e.preventDefault(); PV.g0 = PV.z; }, { passive: false });
document.addEventListener('gesturechange', e => { if (!e.target.closest?.('#pdfpages') || !PV || PV.g0 == null) return; e.preventDefault(); setPdfZoom(PV.g0 * e.scale, true); }, { passive: false });
document.addEventListener('gestureend', e => { if (PV) PV.g0 = null; });
// two-finger pinch for browsers without gesture events
let pinch0 = null;
document.addEventListener('touchstart', e => { if (e.touches.length === 2 && e.target.closest?.('#pdfpages') && PV && !('ongesturestart' in window)) { const [a, b] = e.touches; pinch0 = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: PV.z }; } }, { passive: true });
document.addEventListener('touchmove', e => { if (pinch0 && e.touches.length === 2) { e.preventDefault(); const [a, b] = e.touches; setPdfZoom(pinch0.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch0.d, true); } }, { passive: false });
document.addEventListener('touchend', () => { pinch0 = null; });
async function shareFile(id) {
  const f = S.files.find(x => x.id === id); if (!f) return;
  const file = new File([f.blob], f.name, { type: f.type });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: f.name }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = f.name; document.body.append(a); a.click(); a.remove();
}

function renderFiles() {
  fillEvList(); const evs = allEvents(); $('#fevents').innerHTML = evs.length ? `<button class="chip ${S.fev ? '' : 'on'}" data-act="fev" data-id="">All events</button>` + evs.map(e => `<button class="chip ${S.fev === e ? 'on' : ''}" data-act="fev" data-id="${esc(e)}">${esc(e)}</button>`).join('') : '';
  document.querySelectorAll('#ftype button').forEach(b => b.classList.toggle('on', b.dataset.t === S.ftype));
  const words = String(S.fq || '').toLowerCase().split(/\s+/).filter(Boolean);
  const list = S.files.filter(f => (!S.fev || f.event === S.fev) && (!S.ftype || (S.ftype === 'pdf' ? /pdf/.test(f.type) : /^image\//.test(f.type))) && words.every(w => (f.name + ' ' + (byId(f.companyId)?.name || '') + ' ' + (f.event || '') + ' ' + (f.advertised || '') + ' ' + (f.tags || []).join(' ')).toLowerCase().includes(w))); S.fshown = list.map(f => f.id);
  $('#fbulkn').textContent = list.length; $('#fbulkbtn').hidden = !list.length;
  const loose = list.filter(looseFile), opts = S.companies.slice().sort((a, b) => String(a.name).localeCompare(String(b.name))).map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  const looseHtml = loose.length ? `<div class="fgroup"><h3>Not matched to a company (${loose.length})</h3><p class="hint">Pick the company for each one.</p>${loose.map(f => `<div class="item" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><span><b>${esc(f.name)}</b></span><select class="f" style="max-width:300px" data-assign="${esc(f.id)}"><option value="">Attach to…</option>${opts}</select></div>`).join('')}</div>` : '';
  const groups = {}; for (const f of list.filter(f => !looseFile(f))) (groups[f.companyId] = groups[f.companyId] || []).push(f);
  const ids = Object.keys(groups).sort((a, b) => String(byId(a)?.name || '').localeCompare(String(byId(b)?.name || '')));
  $('#fcount').textContent = `${list.length} files · ${ids.length} companies`;
  $('#flist').innerHTML = looseHtml + ids.map(id => `<div class="fgroup"><h3>${esc(byId(id)?.name || 'Client briefs & requirements')}<button class="btn ghost sm" data-act="open" data-id="${esc(id)}">Profile</button></h3>${fileCards(groups[id].sort((a, b) => String(b.at).localeCompare(String(a.at))).map(f => f.id))}</div>`).join('') || `<div class="empty"><h3>No files${words.length ? ' match' : ' yet'}.</h3><p>Brochures, PDFs and card photos you scan are kept here, by company.</p></div>`;
}
$('#fq').addEventListener('input', e => { S.fq = e.target.value; renderFiles(); });
document.addEventListener('change', async e => {
  if (e.target.dataset?.assign) { const f = S.files.find(x => x.id === e.target.dataset.assign), c = byId(e.target.value); if (f && c) { Object.assign(f, { companyId: c.id, event: f.event || (c.events || [])[0] || '' }); await DB.put('files', f); toast(`Attached to ${c.name}`); renderFiles(); } return; }
  if (e.target.id !== 'fmatch') return; const fs = [...e.target.files]; let ok = 0, dup = 0; const miss = [];
  const have = new Set(S.files.map(x => `${String(x.name).toLowerCase()}|${x.size || 0}`)); let fixed = 0;
  for (const f of fs) {
    if (have.has(`${f.name.toLowerCase()}|${f.size}`)) {
      const old = S.files.find(x => `${String(x.name).toLowerCase()}|${x.size || 0}` === `${f.name.toLowerCase()}|${f.size}`);
      if (old && !(await blobOk(old.blob))) { try { old.blob = await ownBlob(f); delete old.thumbV; delete old.thumbFailed; await DB.put('files', old); fixed++; } catch {} } else dup++;
      continue; }
    const c = companyForFile(f.name); if (!c) { miss.push(f); continue; }
    await storeFile(f, c.id, undefined, { event: (c.events || [])[0] || '' }); have.add(`${f.name.toLowerCase()}|${f.size}`); ok++;
  }
  S.files = await DB.all('files'); e.target.value = '';
  $('#fmatchst').innerHTML = `<b>${ok} attached to their companies.</b>${fixed ? ` <b>${fixed} damaged copies repaired.</b>` : ''}${dup ? ` ${dup} already in the Bullpen, skipped.` : ''}${miss.length ? `<div class="panel" style="margin-top:10px"><b>${miss.length} from companies not in the Bullpen yet</b><div class="hint">Claude can read these and add the companies (about 3–15¢ each). Untick anything that isn’t a brochure or card.</div>${miss.map((f, i) => `<label class="l" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-newf="${i}" checked> ${esc(f.name)}</label>`).join('')}<div class="sacts"><button class="btn lime sm" data-act="fnew">Read these and add the companies</button></div></div>` : ''}`;
  S.unmatched = miss;
  renderFiles();
});
$('#ftype').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.ftype = b.dataset.t; renderFiles(); } });
$('#topask').addEventListener('submit', e => { e.preventDefault(); const v = $('#topq').value; $('#topq').value = ''; $('#topq').blur(); ask(v); });

/* ---------- writing companies ---------- */
async function upsertCompany(d, { event, note, advertised } = {}) {
  const ex = S.companies.find(c => norm(c.name) === norm(d.name) || (d.website && c.website && safeUrl(c.website).replace(/^https?:\/\/(www\.)?/, '').split('/')[0] === safeUrl(d.website).replace(/^https?:\/\/(www\.)?/, '').split('/')[0]));
  const notes = []; if (event) notes.push({ at: now(), text: 'Collected at ' + event }); if (advertised) notes.push({ at: now(), text: `${event ? 'At ' + event + ', they' : 'They'} advertised: ${advertised}` }); if (note) notes.push({ at: now(), text: note });
  const tech = Array.isArray(d.technologies) ? d.technologies.map(String) : splitTags(d.technologies);
  if (ex) {
    const up = { ...ex, updatedAt: now() };
    for (const k of ['website', 'industry', 'hq', 'phone', 'email', 'summary', 'linkedin']) if (!ex[k] && d[k]) up[k] = d[k];
    if (d.capabilities && !String(ex.capabilities || '').includes(d.capabilities)) up.capabilities = [ex.capabilities, d.capabilities].filter(Boolean).join('; ');
    up.tags = [...new Set([...(ex.tags || []), ...(d.tags || [])])].slice(0, 20);
    up.technologies = [...new Set([...(ex.technologies || []), ...tech])].slice(0, 20);
    up.notes = [...(ex.notes || []), ...notes]; if (event) up.events = [...new Set([...(ex.events || []), event])];
    await put('companies', up); return ex.id;
  }
  const id = uid(d.name);
  await put('companies', { id, events: event ? [event] : [], name: d.name, website: d.website || '', industry: d.industry || '', hq: d.hq || '', phone: d.phone || '', email: d.email || '', linkedin: d.linkedin || '', summary: d.summary || '', capabilities: d.capabilities || '', tags: d.tags || [], technologies: tech, kind: d.kind === 'agency' ? 'agency' : 'company', tier: d.tier || 'active', source: event || d.source || '', notes, watch: true, addedAt: now(), updatedAt: now() });
  return id;
}
async function addPerson(cid, p, event) {
  if (!p?.name) return null;
  const ex = S.people.find(x => x.companyId === cid && norm(x.name) === norm(p.name));
  if (ex) { const up = { ...ex }; for (const k of ['title', 'email', 'phone', 'linkedin']) if (!ex[k] && p[k]) up[k] = p[k]; await put('people', up); return ex.id; }
  const id = uid(p.name);
  await put('people', { id, name: p.name, title: p.title || '', email: p.email || '', phone: p.phone || '', linkedin: p.linkedin || '', bio: '', notes: '', companyId: cid, source: event || '', addedAt: now() });
  return id;
}

/* ---------- intake ---------- */
function addModeNote() { $('#addmode').textContent = hasKey() ? 'Business cards, flyers, brochures, booth photos and PDFs. Claude reads them and drafts entries for you to check.' : 'Without an API key, PDF text is pulled out on this device and pre-filled for you to finish. Photos are attached as files. Add a key in Settings to have Claude read everything.'; }
let pdfReady = null;
const loadScript = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
// PDF reader bundled with the app (works offline)
async function ensurePdfjs() {
  if (!pdfReady) pdfReady = (async () => { const m = await import(new URL('pdfjs.min.mjs', location.href).href); m.GlobalWorkerOptions.workerSrc = new URL('pdfjs.worker.min.mjs', location.href).href; window.pdfjsLib = m; })();
  try { await pdfReady; } catch (e) { pdfReady = null; throw e; }
}
const PDF_OPTS = () => { const u = p => new URL(p, location.href).href; return { wasmUrl: u('pdfjs/wasm/'), standardFontDataUrl: u('pdfjs/standard_fonts/'), cMapUrl: u('pdfjs/cmaps/'), cMapPacked: true, iccUrl: u('pdfjs/iccs/'), isEvalSupported: false, stopAtErrors: false }; };
async function openPdf(blob) { await ensurePdfjs(); return window.pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), ...PDF_OPTS() }).promise; }
// Test-open every file so problems show up here, not in front of a customer
async function checkAllFiles() {
  const st = $('#fcheckst'), list = S.files.filter(f => /pdf/.test(f.type) || /^image\//.test(f.type)); const bad = []; let i = 0;
  for (const f of list) {
    i++; st.textContent = `Checking ${i} of ${list.length}: ${f.name}`;
    try {
      if (/pdf/.test(f.type)) { const doc = await openPdf(f.blob); for (let p = 1; p <= doc.numPages; p++) { const pg = await doc.getPage(p); if (p === 1 || p === doc.numPages) { const vp = pg.getViewport({ scale: 0.3 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise; cv.width = cv.height = 0; } } await doc.destroy?.(); }
      else if (!(await imgDecodes(f.blob))) throw new Error('picture can’t be decoded');
    } catch (e) { const lost = !(await blobOk(f.blob)); bad.push({ f, lost, why: lost ? 'Its contents were lost from the iPad. Fix: add it again (Files → Add brochures & cards).' : (e?.message || String(e)) }); }
  }
  let cleaned = 0;
  for (const x of bad.filter(x => /^Web (logo|image) - /.test(x.f.name))) {
    const c = byId(x.f.companyId), m = c?.dossier?.media;
    if (m) { if (m.logo?.fileId === x.f.id) m.logo = null; m.images = (m.images || []).filter(i => i.fileId !== x.f.id); await put('companies', { ...c, dossier: { ...c.dossier, media: m } }); }
    if (c?.logoId === x.f.id) await put('companies', { ...byId(c.id), logoId: '' });
    await del('files', x.f.id); cleaned++;
  }
  bad.splice(0, bad.length, ...bad.filter(x => !/^Web (logo|image) - /.test(x.f.name)));
  if (cleaned) S.files = await DB.all('files');
  const cleanNote = cleaned ? `<div class="hint">${cleaned} broken picture${cleaned === 1 ? '' : 's'} downloaded from company websites ${cleaned === 1 ? 'was' : 'were'} removed; the next dossier refresh looks for better ones.</div>` : '';
  st.innerHTML = cleanNote + (bad.length ? `<b>${bad.length} of ${list.length} files didn’t open:</b>${bad.map(x => `<div class="item"><b>${esc(x.f.name)}</b> · ${esc(byId(x.f.companyId)?.name || 'no company')}<br><span class="hint">${esc(x.why)}</span></div>`).join('')}${bad.some(x => x.lost) ? `<div class="hint"><b>To repair:</b> Files → Add brochures &amp; cards → pick the same files again from Google Drive. They replace the damaged copies, staying on the same companies.</div>` : ''}${bad.some(x => !x.lost) ? '<div class="hint">For any other reason, send me a screenshot.</div>' : ''}` : `<b>All ${list.length - cleaned} files open.</b>`);
}
/* ---------- OSHA fines over $150,000 (last 90 days) ---------- */
const OSHA_MIN = 150000, OSHA_DAYS = 90;
const ymd = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
function oshaItems() {
  const since = ymd(new Date(Date.now() - OSHA_DAYS * 864e5));
  let xs = ((S.meta.osha || {}).items || []).filter(x => x.amount >= OSHA_MIN && String(x.date) >= since);
  const k = S.oshaSort || 'date';
  xs.sort((a, b) => k === 'amount' ? b.amount - a.amount : k === 'training' ? (b.training ? 1 : 0) - (a.training ? 1 : 0) || String(b.date).localeCompare(String(a.date)) : String(b.date).localeCompare(String(a.date)));
  return xs;
}
const money = n => '$' + Math.round(n).toLocaleString('en-US');
function renderOsha() {
  const o = S.meta.osha || {}, xs = oshaItems(), el = $('#oshalist');
  $('#oshaupd').textContent = o.fetchedAt ? `Updated ${fmt(o.fetchedAt)}` : 'Not checked yet';
  document.querySelectorAll('[data-osort]').forEach(b => b.classList.toggle('on', b.dataset.osort === (S.oshaSort || 'date')));
  if (!xs.length) { el.innerHTML = `<div class="empty"><h3>${o.fetchedAt ? 'No fines over $150,000 found in the last 90 days.' : 'Tap Refresh to find recent OSHA fines.'}</h3><p class="hint">${hasKey() ? '' : 'Add your Claude API key in Settings first.'}</p></div>`; return; }
  const total = xs.reduce((t, x) => t + x.amount, 0), tr = xs.filter(x => x.training).length;
  el.innerHTML = `<p><b>${xs.length} employer${xs.length === 1 ? '' : 's'} · ${money(total)} in penalties</b>${tr ? ` · inadequate training cited in ${tr}` : ''}</p>` + xs.map(x => `<div class="orow"><div><div class="amt">${money(x.amount)}</div><div class="hint">${esc(fmt(x.date))}${x.status ? ' · ' + esc(x.status) : ''}</div></div>
    <div><b>${esc(x.employer)}</b>${x.training ? '<span class="tag">Training cited</span>' : ''}<div class="hint">${esc([x.location, x.industry].filter(Boolean).join(' · '))}</div>
    <div style="margin-top:4px">${esc(x.what || '')}</div>${x.training && x.trainingNote ? `<div class="hint" style="margin-top:4px"><b>Training:</b> ${esc(x.trainingNote)}</div>` : ''}${safeUrl(x.url) ? `<div style="margin-top:4px">${link(x.url, 'Source: ' + (x.source || 'U.S. Department of Labor'))}</div>` : ''}</div></div>`).join('');
}
async function refreshOsha(btn) {
  if (!hasKey()) { toast('Add your Claude API key in Settings first.'); return; }
  const since = ymd(new Date(Date.now() - OSHA_DAYS * 864e5)), today = ymd(new Date());
  btn.disabled = true; btn.textContent = 'Searching…';
  try {
    const prompt = `Find every Occupational Safety and Health Administration (OSHA) enforcement case announced between ${since} and ${today} where the total penalties are more than $${OSHA_MIN.toLocaleString('en-US')}.
Look first at U.S. Department of Labor news releases (dol.gov/newsroom/releases/osha and the OSHA regional news release pages), then reputable news coverage of them. Search several times (by month and region) so the list is complete.
For each case reply with: employer (as named), location (city, state), industry, amount (total penalties in US dollars, a number), date (YYYY-MM-DD the release was issued), status ("proposed" unless the release says the penalty is final or settled), what (one or two sentences on the hazards and violations), training (true only if the release cites inadequate or missing employee training), trainingNote (one sentence on the training failure, or ""), url (the Department of Labor release if there is one), source (site or publication name).
Only include cases you found in a source with the dollar amount stated; never estimate. Reply with only JSON: {"items":[...]}`;
    const out = parseJSON(await claudeSearch({ model: S.settings.model, system: 'You are a careful research assistant. Report only facts found in sources.', prompt, maxUses: 14, max_tokens: 8000, fetchPages: true }));
    const found = (out?.items || []).map(x => ({ employer: String(x.employer || '').trim(), location: String(x.location || ''), industry: String(x.industry || ''), amount: Number(String(x.amount).replace(/[^0-9.]/g, '')) || 0, date: String(x.date || '').slice(0, 10), status: String(x.status || 'proposed'), what: String(x.what || ''), training: x.training === true, trainingNote: String(x.trainingNote || ''), url: safeUrl(x.url) || '', source: String(x.source || '') })).filter(x => x.employer && x.amount && /^\d{4}-\d\d-\d\d$/.test(x.date));
    const keyOf = x => x.url || `${norm(x.employer)}|${x.amount}`, all = new Map();
    for (const x of [...((S.meta.osha || {}).items || []), ...found]) all.set(keyOf(x), x);
    await setMeta('osha', { fetchedAt: now(), items: [...all.values()].filter(x => x.date >= since) });
    renderOsha(); toast(`${oshaItems().length} fines over $150,000 in the last 90 days`);
  } catch (e) { toast('Couldn’t refresh: ' + e.message); }
  finally { btn.disabled = false; btn.textContent = 'Refresh'; }
}
$('#oshabtn').addEventListener('click', e => refreshOsha(e.currentTarget));
// Minimize / expand the top banner (remembered on this device)
function setMini(on) { $('#mast').classList.toggle('mini', on); const t = $('#masttog'); t.textContent = on ? '▾ Expand' : '▴ Minimize'; t.setAttribute('aria-label', on ? 'Expand the banner' : 'Minimize the banner'); t.title = t.getAttribute('aria-label'); try { localStorage.setItem('bpMini', on ? '1' : ''); } catch {} }
$('#masttog').addEventListener('click', () => setMini(!$('#mast').classList.contains('mini')));
try { if (localStorage.getItem('bpMini')) setMini(true); } catch {}
$('#oshasort').addEventListener('click', e => { const b = e.target.closest('[data-osort]'); if (!b) return; S.oshaSort = b.dataset.osort; renderOsha(); });

/* ---------- OSHA impact report: an industry's record, the cost of one incident by category, cost of inaction ---------- */
const TILE_US = { AK: [0, 0], ME: [11, 0], VT: [10, 1], NH: [11, 1], WA: [1, 2], ID: [2, 2], MT: [3, 2], ND: [4, 2], MN: [5, 2], IL: [6, 2], WI: [7, 2], MI: [8, 2], NY: [9, 2], RI: [10, 2], MA: [11, 2], OR: [1, 3], NV: [2, 3], WY: [3, 3], SD: [4, 3], IA: [5, 3], IN: [6, 3], OH: [7, 3], PA: [8, 3], NJ: [9, 3], CT: [10, 3], CA: [1, 4], UT: [2, 4], CO: [3, 4], NE: [4, 4], MO: [5, 4], KY: [6, 4], WV: [7, 4], VA: [8, 4], MD: [9, 4], DE: [10, 4], AZ: [2, 5], NM: [3, 5], KS: [4, 5], AR: [5, 5], TN: [6, 5], NC: [7, 5], SC: [8, 5], DC: [9, 5], OK: [4, 6], LA: [5, 6], MS: [6, 6], AL: [7, 6], GA: [8, 6], HI: [0, 7], TX: [4, 7], FL: [9, 7] };
const OSHA_CATS = ['OSHA penalties', 'Medical care and workers’ compensation', 'Lost productivity and downtime', 'Rehiring (recruiting and onboarding)', 'Retraining', 'Investigation, legal and administration', 'Equipment and property damage', 'Insurance premium increases'];
function oshaReports() { return (S.meta.oshaReports || []).slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))); }
function oshaModel(r) {
  const d = r.data || {}, cats = (d.costs?.categories || []).filter(c => Number(c.perIncident) > 0);
  const perInc = cats.reduce((t, c) => t + Number(c.perIncident), 0);
  const rate = Number(d.metrics?.recordableRate) || 0, n = Number(r.workforce) || 0;
  const incPerYear = n && rate ? rate * n / 100 : 0;
  return { cats, perInc, rate, n, incPerYear, annual: incPerYear * perInc, years: Number(r.years) || 5 };
}
async function researchOshaReport(industry, years) {
  const to = new Date().getFullYear() - 1, from = to - years + 1;
  const prompt = `Research workplace safety in the ${industry} industry in the United States for ${from} through ${to}, for a client-facing "cost of inaction" report on training.
Use official sources first: the Occupational Safety and Health Administration (OSHA) enforcement data and news releases, the Bureau of Labor Statistics (BLS) Survey of Occupational Injuries and Illnesses and Census of Fatal Occupational Injuries, OSHA's "Safety Pays" estimator, the National Safety Council, and reputable industry studies. Search as many times as you need.
Reply with only JSON in this shape (numbers as plain numbers, no $ or commas; leave out anything you could not source):
{"industry":"name as you'd title it","naics":"NAICS code(s) you used, e.g. 2382 / 238210","period":"${from}–${to}",
"summary":"3-4 sentences for a business reader on the safety record and what it costs",
"metrics":{"inspections":n,"violations":n,"totalPenalties":n,"avgPenaltyPerInspection":n,"avgPenaltyPerViolation":n,"fatalities":n,"recordableRate":n,"dartRate":n,"metricsNote":"which years and sources each figure covers"},
"largest":[{"employer":"","amount":n,"year":n,"what":"one line","url":""}],
"topStandards":[{"standard":"e.g. 1926.501","name":"plain-English name","why":"one line"}],
"costs":{"basis":"2-3 sentences on how the per-incident costs were estimated","categories":[{"name":"one of: ${OSHA_CATS.join(' | ')}","perIncident":n,"basis":"one line: how this number was derived","source":"publication","url":""}]},
"states":{"metric":"what the map shows, e.g. fatal injuries in this industry ${from}–${to} (BLS)","values":{"TX":n,"CA":n}},
"sources":[{"title":"","url":""}]}
Rules: every number must come from a source or be a clearly derived estimate (say how in "basis"). Per-incident costs are averages for one recordable injury in this industry: include all eight categories where you can support them. recordableRate is total recordable cases per 100 full-time workers per year. Give state values for as many states as the source covers. Spell out every abbreviation the first time it appears in any text field, followed by the abbreviation in brackets.`;
  return parseJSON(await claudeSearch({ model: S.settings.model, system: 'You are a careful occupational safety research analyst. Report only figures found in sources, and label estimates as estimates.', prompt, maxUses: 20, max_tokens: 12000, fetchPages: true }));
}
function renderOshaReports() {
  const el = $('#orlist'); if (!el) return; const rs = oshaReports();
  el.innerHTML = rs.length ? rs.map(r => { const m = oshaModel(r), d = r.data || {}; return `<div class="item" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap"><div><b>${esc(d.industry || r.industry)}</b> · ${esc(d.period || '')}${r.client ? ' · for ' + esc(r.client) : ''}<div class="hint">${m.perInc ? `About ${money(m.perInc)} per recordable incident` : ''}${m.annual ? ` · about ${money(m.annual)} a year for ${m.n.toLocaleString('en-US')} workers` : ''} · made ${esc(fmt(r.createdAt))}</div></div><div class="sacts" style="margin:0"><button class="btn sm" data-act="orpdf" data-id="${esc(r.id)}">Create PDF</button><button class="btn ghost sm" data-act="ordel" data-id="${esc(r.id)}">Delete</button></div></div>`; }).join('') : '<p class="hint">No reports yet.</p>';
}
async function buildOshaReportPdf(r, BR = null) {
  await needPdfLib(); const { PDFDocument, StandardFonts, rgb, PDFString } = window.PDFLib;
  const d = r.data || {}, m = oshaModel(r), doc = await PDFDocument.create();
  doc.setTitle(`Cost of inaction: ${d.industry || r.industry}`); doc.setAuthor(BR ? (BR.org || '') : 'LimeOwl Training Technologies, LLC'); doc.setProducer('LimeOwl Training Technologies, LLC (The Bullpen)');
  const R = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo = null; const blf = BR?.logoId && S.files.find(x => x.id === BR.logoId);
  if (blf) { try { logo = await doc.embedPng(await imgToPng(blf.blob, 700)); } catch {} } else if (!BR) logo = await doc.embedJpg(new Uint8Array(await (await fetch('limeowl-logo.jpg')).arrayBuffer()));
  const W = 612, H = 792, M = 44, CW = W - 2 * M, col = a => rgb(a[0], a[1], a[2]);
  const ok = new Map(); const safe = (t, f = R) => [...String(t ?? '')].map(ch => { const k = ch + (f === B ? 'b' : 'r'); if (!ok.has(k)) { try { f.widthOfTextAtSize(ch, 10); ok.set(k, 1); } catch { ok.set(k, 0); } } return ok.get(k) ? ch : ''; }).join('');
  const wrapL = (t, f, size, maxW) => { const out = []; let line = ''; for (const w of safe(t, f).split(/\s+/)) { const tt = line ? line + ' ' + w : w; if (f.widthOfTextAtSize(tt, size) > maxW && line) { out.push(line); line = w; } else line = tt; } if (line) out.push(line); return out; };
  let page, y; const pages = [];
  const T = (t, x, top, size, f = R, c = C.ink) => page.drawText(safe(t, f), { x, y: H - top - size * 0.8, size, font: f, color: col(c) });
  const P = (t, x, top, size, maxW, lh, f = R, c = C.ink) => { const ls = wrapL(t, f, size, maxW); ls.forEach((l, i) => page.drawText(l, { x, y: H - top - i * lh - size * 0.8, size, font: f, color: col(c) })); return top + ls.length * lh; };
  const box = (x, top, w, h, c) => page.drawRectangle({ x, y: H - top - h, width: w, height: h, color: col(c) });
  const addLink = (x, top, w, h, url) => { const a = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, H - top - h, x + w, H - top], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) } })); page.node.addAnnot(a); };
  const newPage = () => { page = doc.addPage([W, H]); pages.push(page); box(0, 0, W, 8, C.lime); y = 34; };
  const ensure = h => { if (y + h > H - 50) newPage(); };
  const head = t => { ensure(40); T(t, M, y, 13, B); y += 22; };
  // cover band
  page = doc.addPage([W, H]); pages.push(page);
  box(0, 0, W, 150, C.char); box(0, 150, W, 4, C.lime);
  if (logo) { const s = Math.min(130 / logo.width, 100 / logo.height), w = logo.width * s, h = logo.height * s; if (BR) box(W - M - w - 8, 25 - 8 + (100 - h) / 2, w + 16, h + 16, C.white); page.drawImage(logo, { x: W - M - w, y: H - 25 - (100 - h) / 2 - h, width: w, height: h }); }
  T('COST OF INACTION · OSHA IMPACT REPORT', M, 26, 8, B, C.lime);
  T([r.client ? `Prepared for ${r.client}` : '', d.period, new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })].filter(Boolean).join(' · '), M, 42, 9, R, C.light);
  P(`Workplace incidents in the ${d.industry || r.industry} industry: what they cost`, M, 62, 21, CW - 150, 24, B, C.white);
  y = 172;
  if (d.summary) { y = P(d.summary, M, y, 10.5, CW, 14.5) + 12; }
  // key numbers
  const mt = d.metrics || {}, nums = [[mt.totalPenalties, 'in OSHA penalties', 1], [mt.avgPenaltyPerInspection, 'average penalty per inspection', 1], [mt.inspections, 'OSHA inspections', 0], [mt.fatalities, 'workers killed', 0], [mt.recordableRate, 'recordable injuries per 100 workers a year', 2]].filter(x => Number(x[0]) > 0);
  if (nums.length) { ensure(64); const bw = CW / nums.length; nums.forEach(([v, l, kind], i) => { const x = M + i * bw; if (i) box(x, y, 0.7, 48, C.rule); T(kind === 1 ? money(v) : kind === 2 ? String(v) : Number(v).toLocaleString('en-US'), x + (i ? 10 : 0), y + 4, 17, B, i === 0 ? C.green : C.ink); P(l, x + (i ? 10 : 0), y + 26, 7.5, bw - 16, 9.5, R, C.mute); }); y += 58; if (mt.metricsNote) { y = P(mt.metricsNote, M, y, 7, CW, 9, R, C.mute) + 8; } }
  // one incident by category
  if (m.cats.length) {
    head(`What one recordable incident costs: about ${money(m.perInc)}`);
    const maxV = Math.max(...m.cats.map(c => +c.perIncident)), labW = 190, barW = CW - labW - 80;
    for (const c of m.cats.slice().sort((a, b) => b.perIncident - a.perIncident)) { const bl = wrapL(c.basis || '', R, 7, barW + 70); ensure(20 + bl.length * 8.5); P(c.name, M, y, 9, labW - 8, 11, B); const w = Math.max(2, barW * c.perIncident / maxV); box(M + labW, y, w, 11, C.lime); T(money(c.perIncident), M + labW + w + 6, y + 1, 9, B); y += 14; bl.forEach(l => { T(l, M + labW, y, 7, R, C.mute); y += 8.5; }); y += 6; }
    if (d.costs?.basis) { ensure(30); y = P(d.costs.basis, M, y, 7.5, CW, 9.5, R, C.mute) + 10; }
  }
  // the client's cost of inaction
  if (m.annual) {
    ensure(110 + m.cats.length * 13 + 30); const yy = y; box(M, yy, CW, 4, C.lime); y += 14;
    T(`For ${r.client || 'your organization'}: ${m.n.toLocaleString('en-US')} workers`, M, y, 13, B); y += 20;
    y = P(`At the industry rate of ${m.rate} recordable injuries per 100 workers a year, expect about ${m.incPerYear.toFixed(1)} incidents a year. Without action, that is about ${money(m.annual)} a year, or ${money(m.annual * m.years)} over ${m.years} years.`, M, y, 10, CW, 13.5) + 8;
    const c1 = M + 270, c2 = M + 380; T('Category', M, y, 8, B, C.mute); T('Per year', c1, y, 8, B, C.mute); T(`Over ${m.years} years`, c2, y, 8, B, C.mute); y += 13;
    for (const c of m.cats) { ensure(14); T(c.name, M, y, 9); T(money(c.perIncident * m.incPerYear), c1, y, 9); T(money(c.perIncident * m.incPerYear * m.years), c2, y, 9); y += 13; }
    box(M, y, CW, 0.7, C.rule); y += 5; T('Total', M, y, 9.5, B); T(money(m.annual), c1, y, 9.5, B); T(money(m.annual * m.years), c2, y, 9.5, B); y += 22;
  }
  // heat map
  const vals = d.states?.values || {}, ks = Object.keys(vals).filter(k => TILE_US[k] && Number(vals[k]) >= 0);
  if (ks.length >= 5) {
    head('Where incidents happen'); if (d.states.metric) { y = P(d.states.metric, M, y - 6, 8, CW, 10, R, C.mute) + 6; }
    const ts = 30, gap = 3, mapW = 12 * (ts + gap), x0 = M + (CW - mapW) / 2; ensure(8 * (ts + gap) + 40);
    const max = Math.max(...ks.map(k => +vals[k])) || 1, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    for (const [st, [cx, cy]] of Object.entries(TILE_US)) { const v = vals[st], has = v !== undefined && v !== null && v !== ''; const t = has ? Math.sqrt(+v / max) : 0; const fill = has ? mix(C.pale, C.green, t) : [0.92, 0.92, 0.92]; const x = x0 + cx * (ts + gap), top = y + cy * (ts + gap); box(x, top, ts, ts, fill); const dark = has && t > 0.55; T(st, x + 3, top + 3, 7.5, B, dark ? C.white : C.ink); if (has) T(Number(v).toLocaleString('en-US'), x + 3, top + 16, 7, R, dark ? C.white : C.mute); }
    y += 8 * (ts + gap) + 6; T('Lighter = fewer, darker = more. Grey = no data.', x0, y, 7, R, C.mute); y += 16;
  }
  // largest penalties and most-cited standards
  const lg = (d.largest || []).filter(x => x.employer && x.amount).slice(0, 6);
  if (lg.length) { head('Largest OSHA penalties in the period'); for (const x of lg) { const ls = wrapL(`${x.employer}${x.year ? ' (' + x.year + ')' : ''}: ${x.what || ''}`, R, 9, CW - 100); ensure(ls.length * 11.5 + 6); T(money(x.amount), M, y, 10, B, C.green); const u = safeUrl(x.url); ls.forEach((l, i) => page.drawText(l, { x: M + 100, y: H - y - i * 11.5 - 7.2, size: 9, font: R, color: col(C.ink) })); if (u) addLink(M + 100, y - 1, CW - 100, ls.length * 11.5, u); y += ls.length * 11.5 + 6; } y += 6; }
  const ts2 = (d.topStandards || []).slice(0, 6);
  if (ts2.length) { head('Most-cited OSHA standards'); for (const x of ts2) { const ls = wrapL(`${x.name || ''}${x.why ? ': ' + x.why : ''}`, R, 9, CW - 100); ensure(ls.length * 11.5 + 6); T(x.standard || '', M, y, 9.5, B); ls.forEach((l, i) => page.drawText(l, { x: M + 100, y: H - y - i * 11.5 - 7.2, size: 9, font: R, color: col(C.ink) })); y += ls.length * 11.5 + 6; } y += 6; }
  // method and sources
  const src = []; const seen = new Set(); for (const s2 of [...(d.sources || []), ...(d.costs?.categories || []).map(c => ({ title: c.source, url: c.url }))]) { const u = safeUrl(s2.url); if (!u || seen.has(u)) continue; seen.add(u); src.push({ t: String(s2.title || u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]).slice(0, 90), u }); }
  head('Method and sources'); y = P(`Figures come from the sources below for ${d.period || 'the period shown'}${d.naics ? ` (industry codes ${d.naics})` : ''}. Per-incident costs are averages and estimates, not quotes; a specific employer's costs depend on the injury, wages, insurance and location. OSHA penalties are often proposed amounts, which employers can contest.`, M, y, 8, CW, 10.5, R, C.mute) + 6;
  for (const s2 of src.slice(0, 18)) { ensure(12); const ls = wrapL(s2.t, R, 7.5, CW); T(ls[0], M, y, 7.5, R, C.green); addLink(M, y - 1, Math.min(CW, R.widthOfTextAtSize(ls[0], 7.5)), 10, s2.u); y += 10.5; }
  pages.forEach((p2, i) => { p2.drawRectangle({ x: M, y: 34, width: CW, height: 0.6, color: col(C.rule) }); p2.drawText(safe(BR ? `${BR.org || ''} · Prepared with public data` : 'LimeOwl Training Technologies, LLC · Prepared with public data. Green links open the sources.'), { x: M, y: 22, size: 7, font: R, color: col(C.mute) }); });
  return await doc.save();
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]'); if (!t) return; const a = t.dataset.act, id = t.dataset.id;
  if (a === 'orgo') { const ind = $('#orind').value.trim(); if (!ind) { toast('Type an industry first.'); return; } if (!hasKey()) { toast('Add your Claude API key in Settings first.'); return; }
    t.disabled = true; const st = $('#orst'); st.textContent = 'Researching… this takes 2–4 minutes. Keep the app open.';
    try { const years = +$('#oryears').value || 5, data = await researchOshaReport(ind, years); if (!data || !data.industry) throw new Error('no usable answer came back');
      const r = { id: uid('osha'), industry: ind, years, workforce: Number(String($('#orwork').value).replace(/[^0-9]/g, '')) || 0, client: $('#orclient').value.trim(), createdAt: now(), data };
      await setMeta('oshaReports', [r, ...(S.meta.oshaReports || [])]); st.textContent = 'Done. Create the PDF below, or attach it to a client brief.'; renderOshaReports(); }
    catch (err) { st.textContent = 'Couldn’t finish: ' + err.message; } finally { t.disabled = false; } }
  if (a === 'orpdf') { const r = (S.meta.oshaReports || []).find(x => x.id === id); if (!r) return; t.disabled = true; try { const bytes = await buildOshaReportPdf(r); const name = `OSHA impact report - ${r.data?.industry || r.industry}${r.client ? ' - ' + r.client : ''}.pdf`.replace(/[^\w\- .&]+/g, ''); const file = new File([bytes], name, { type: 'application/pdf' }); const fid = 'pdf-osha-' + Date.now(); S.files.push({ id: fid, name, type: 'application/pdf', size: bytes.length, at: now(), blob: file, companyId: '' }); viewFile(fid); } finally { t.disabled = false; } }
  if (a === 'ordel') { if (!confirm('Delete this report?')) return; await setMeta('oshaReports', (S.meta.oshaReports || []).filter(x => x.id !== id)); renderOshaReports(); }
});

async function pdfText(file) {
  await ensurePdfjs();
  const doc = await openPdf(file); let text = '';
  for (let i = 1; i <= Math.min(doc.numPages, 20); i++) { const tc = await (await doc.getPage(i)).getTextContent(); text += tc.items.map(x => x.str).join(' ') + '\n'; }
  return text;
}
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
async function shrinkImage(file) {
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
  } catch { return file; }
}
function guessFromText(text, fileName) {
  const email = (text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [''])[0];
  const site = (text.match(/\b(?:https?:\/\/)?(?:www\.)?[\w-]+\.(?:com|net|org|io|ai|us|gov|co|tech)\b[^\s]*/i) || [''])[0];
  const phone = (text.match(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [''])[0];
  const name = (email ? email.split('@')[1].split('.')[0] : site ? site.replace(/^https?:\/\/(www\.)?/, '').split('.')[0] : String(fileName || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')).replace(/\b\w/g, c => c.toUpperCase());
  return { name, website: site, email, phone, summary: text.replace(/\s+/g, ' ').trim().slice(0, 400), capabilities: '', tags: [], people: [{}] };
}
const INTAKE = `You are reading material collected by LimeOwl Training Technologies, LLC, a one-person broker of training technology (VR/XR, simulation, LMS, safety training) to government, defense and industrial customers. The material is for "the Bullpen", its partner and vendor directory: business cards, flyers, brochures, booth photos, PDFs, email signatures or web pages.
Extract every distinct company or government organization, and every person tied to one. Reply with only JSON:
{"companies":[{"name":"","kind":"company or agency (government agency, military command, program office)","website":"","industry":"","hq":"","phone":"","email":"","linkedin":"","summary":"1-2 sentences: what they do","capabilities":"concrete products, services and customer problems they solve, comma separated","technologies":["short technology labels, e.g. vr training, haptics, lms"],"tags":["3-6 short lowercase tags, e.g. defense, osha, welding"],"people":[{"name":"","title":"","email":"","phone":"","linkedin":""}],"advertised":"1-3 sentences: what this material promotes, as printed: products, new releases, demos, offers, contract vehicles. Empty for a plain business card","handwritten":"every handwritten note on this company's material, transcribed exactly (mark unclear words [?]), or empty","sourceFiles":[file numbers this company came from]}]}
Use "" when something isn't shown. Copy contact details exactly; never invent them. Merge duplicates of the same company.
Handwriting matters: owners often write notes on cards and brochures (a name, a mobile number, "follow up in Jan", "good fit for X"). Transcribe all handwriting into "handwritten", separately from the printed text, and do not mix it into the summary. If a handwritten phone number or email belongs to a person, also put it on that person.`;
$('#aevent').addEventListener('change', e => setMeta('lastEvent', e.target.value.trim()));
$('#abtags').addEventListener('change', e => setMeta('lastBatchTags', e.target.value.trim()));
const batchTags = () => splitTags($('#abtags').value);
function allEvents() { return [...new Set([...S.files.map(f => f.event), ...S.companies.flatMap(c => c.events || [])].filter(Boolean))].sort(); }
function fillEvList() { const d = $('#evlist'); if (d) d.innerHTML = allEvents().map(e => `<option value="${esc(e)}">`).join(''); }
$('#afiles').addEventListener('change', e => { $('#afilelist').textContent = [...e.target.files].map(f => f.name).join(', '); });
$('#aread').addEventListener('click', async () => {
  const st = $('#astatus'), files = S.handoff?.length ? S.handoff : [...$('#afiles').files]; S.handoff = null; const _u = 0, pasted = $('#atext').value.trim(), event = $('#aevent').value.trim(), note = $('#anote').value.trim();
  if (!files.length && !pasted) { st.textContent = 'Choose a PDF or photo, or paste some text first.'; return; }
  const btn = $('#aread'); btn.disabled = true;
  try {
    const found = [];
    if (!hasKey()) {
      for (const f of files) {
        if (f.type === 'application/pdf') { st.textContent = 'Reading ' + f.name + '…'; let t = ''; try { t = await pdfText(f); } catch { t = ''; } found.push({ ...guessFromText(t, f.name), files: [f] }); }
        else found.push({ ...guessFromText('', f.name), files: [f] });
      }
      if (pasted) found.push({ ...guessFromText(pasted, ''), files: [] });
    } else {
      for (let i = 0; i < Math.max(files.length, 1); i += 5) {
        const chunk = files.slice(i, i + 5), content = [];
        st.textContent = `Claude is reading${files.length > 5 ? ` files ${i + 1}–${Math.min(i + 5, files.length)} of ${files.length}` : ''}… this can take a minute.`;
        for (const [k, f] of chunk.entries()) {
          content.push({ type: 'text', text: `File ${k + 1}: ${f.name}` });
          if (f.type === 'application/pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: await b64(f) } });
          else if (/^image\//.test(f.type)) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await b64(await shrinkImage(f)) } });
        }
        content.push({ type: 'text', text: `${INTAKE}\nCompanies already in the Bullpen (reuse the exact spelling if it is the same company): ${JSON.stringify(S.companies.map(c => c.name).slice(0, 500))}\nWhere it was collected: ${event || 'not given'}\nOwner's notes: ${note || 'none'}${i === 0 && pasted ? '\nPASTED TEXT:\n' + pasted.slice(0, 40000) : ''}` });
        const out = parseJSON(textOf(await claude({ model: S.settings.model, messages: [{ role: 'user', content: content }], max_tokens: 8000 })));
        for (const c of out?.companies || []) if (c?.name) found.push({ ...c, files: (Array.isArray(c.sourceFiles) && c.sourceFiles.length ? c.sourceFiles.map(n => chunk[Number(n) - 1]).filter(Boolean) : chunk.length === 1 ? chunk : []) });
        // files Claude didn't assign stay with the first company from this chunk
        const used = new Set(found.flatMap(x => x.files)); const orphans = chunk.filter(f => !used.has(f));
        if (orphans.length) { const first = found.find(x => chunk.includes(x.files[0])) || found[found.length - 1]; if (first) first.files.push(...orphans); }
      }
    }
    if (!found.length) { st.textContent = 'No company found in that. Try a clearer photo, or Add manually.'; return; }
    S.drafts.push(...found.map(c => ({ ...c, handwritten: Array.isArray(c.handwritten) ? c.handwritten.join('\n') : String(c.handwritten || '').trim(), tags: [...new Set([...(Array.isArray(c.tags) ? c.tags : splitTags(c.tags)), ...batchTags()])], batchTags: batchTags(), people: Array.isArray(c.people) && c.people.length ? c.people : [{}], event, note })));
    renderDrafts(); st.textContent = `Found ${found.length} ${found.length === 1 ? 'company' : 'companies'}. Review them under Drafts.`;
    $('#afiles').value = ''; $('#afilelist').textContent = ''; $('#atext').value = ''; $('#anote').value = '';
  } catch (e) { st.textContent = e.message || 'Reading failed. Try again or Add manually.'; }
  finally { btn.disabled = false; }
});
$('#amanual').addEventListener('click', () => { S.drafts.unshift({ name: '', people: [{}], tags: batchTags(), batchTags: batchTags(), files: [...$('#afiles').files], event: $('#aevent').value.trim(), note: $('#anote').value.trim() }); $('#afiles').value = ''; $('#afilelist').textContent = ''; renderDrafts(); });
function renderDrafts() {
  const el = $('#drafts');
  if (!S.drafts.length) { el.innerHTML = '<p class="hint">Nothing waiting.</p>'; return; }
  el.innerHTML = (S.drafts.length > 1 ? `<div class="sacts" style="margin:0 0 12px"><button class="btn lime" data-act="saveall">Save all ${S.drafts.length}</button><span class="hint">Saves every draft that has a name, with its event, tags and files.</span></div>` : '') + S.drafts.map((d, i) => { const ex = S.companies.find(c => norm(c.name) === norm(d.name));
    return `<form class="draft" data-i="${i}">${ex ? `<span class="merge">Already in the Bullpen: will merge into ${esc(ex.name)}</span>` : ''}
    <div class="g">${[['name', 'Company'], ['website', 'Website'], ['industry', 'Industry'], ['hq', 'HQ'], ['phone', 'Phone'], ['email', 'Email']].map(([k, l]) => `<div><label class="l">${l}</label><input class="f" name="${k}" value="${esc(d[k])}"></div>`).join('')}</div>
    <div class="g"><div><label class="l">Type</label><select class="f" name="kind"><option value="company">Company</option><option value="agency" ${d.kind === 'agency' ? 'selected' : ''}>Government agency</option></select></div><div></div></div>
    <div class="cols2"><div><label class="l">Event</label><input class="f" name="event" list="evlist" value="${esc(d.event || '')}" placeholder="e.g. I/ITSEC 2026"></div><div><label class="l">What they advertised</label><textarea class="f" name="advertised" style="min-height:44px">${esc(d.advertised || '')}</textarea></div></div>
    ${d.handwritten ? `<label class="l">Handwritten notes found (saved as a note on the company; fix any [?] words)</label><textarea class="f" name="handwritten" style="min-height:60px;border-color:var(--gold)">${esc(d.handwritten)}</textarea>` : ''}
    <label class="l">What they do</label><textarea class="f" name="summary">${esc(d.summary)}</textarea>
    <label class="l">Capabilities</label><textarea class="f" name="capabilities">${esc(d.capabilities)}</textarea>
    <label class="l">Technologies</label><input class="f" name="technologies" value="${esc((d.technologies || []).join(', '))}">
    <label class="l">Tags</label><input class="f" name="tags" value="${esc((d.tags || []).join(', '))}">
    <label class="l">People</label>${(d.people || []).map((p, j) => `<div class="prow">${['name', 'title', 'email', 'phone'].map(k => `<input class="f" data-pk="${k}" placeholder="${k}" value="${esc(p[k])}">`).join('')}<input type="hidden" data-pk="linkedin" value="${esc(p.linkedin)}"><button class="btn ghost sm" type="button" data-act="rmp" data-id="${i}:${j}" aria-label="Remove person">✕</button></div>`).join('')}
    <div class="sacts"><button class="btn ghost sm" type="button" data-act="morep" data-id="${i}">+ person</button></div>
    ${d.files?.length ? `<p class="hint">Files to attach: ${esc(d.files.map(f => f.name).join(', '))}</p>` : ''}
    <div class="sacts" style="margin-top:12px"><button class="btn" type="button" data-act="savedraft" data-id="${i}">Add to Bullpen</button><button class="btn ghost" type="button" data-act="dropdraft" data-id="${i}">Discard</button></div></form>`; }).join('');
}
async function saveDraftData(d) {
  const ev = String(d.event || '').trim(), adv = String(d.advertised || '').trim();
  const cid = await upsertCompany(d, { event: ev, advertised: adv, note: [d.note, d.handwritten ? 'Handwritten on the material: ' + d.handwritten : ''].filter(Boolean).join('\n') });
  for (const p of d.people) await addPerson(cid, p, ev);
  for (const f of d.files || []) await storeFile(f, cid, undefined, { event: ev, advertised: adv, tags: d.batchTags });
  return cid;
}
function readDraft(i) { const f = document.querySelector(`.draft[data-i="${i}"]`), o = formObj(f), d = S.drafts[i];
  return { ...d, ...o, tags: splitTags(o.tags), technologies: splitTags(o.technologies), people: [...f.querySelectorAll('.prow')].map(r => Object.fromEntries([...r.querySelectorAll('[data-pk]')].map(x => [x.dataset.pk, x.value.trim()]))) }; }

/* ---------- match ---------- */
function directoryJson() {
  const rows = S.companies.map(c => ({ id: c.id, name: c.name, type: c.kind === 'agency' ? 'agency' : 'company', overview: String(c.dossier?.overview || '').slice(0, 300), founded: c.dossier?.founded, size: c.dossier?.size, industry: c.industry, hq: c.hq, technologies: c.technologies, tags: c.tags, summary: c.summary, capabilities: c.capabilities, met: c.source, files: filesOf(c.id).map(f => f.name),
    people: peopleOf(c.id).map(p => [p.name, p.title, p.email || p.phone].filter(Boolean).join(', ')), news: newsOf(c.id).slice(0, 3).map(n => fmt(n.publishedAt || n.createdAt) + ': ' + n.headline), notes: (c.notes || []).slice(-3).map(n => n.text) }));
  let s = JSON.stringify(rows); if (s.length > 300000) s = JSON.stringify(rows.map(r => ({ ...r, summary: String(r.summary || '').slice(0, 160), notes: [], news: r.news.slice(0, 1), files: [] })));
  return s.slice(0, 400000);
}
const MATCH_SYS = () => `You are the Bullpen: the research and partner-matching desk for LimeOwl Training Technologies, LLC, a one-person broker of training technology. The owner asks questions in plain English, e.g. "What's new with X? Show me their marketing materials and any new contracts in the last 6 months", or "Who can solve this customer's problem?".
How to answer:
- Bullpen members are companies and government agencies. Start from the BULLPEN DIRECTORY below (records, notes, stored stories, file names). Use get_company for a member's full record, including its dossier (background, history, leadership, offerings, contracts, how they buy, how LimeOwl fits) and every stored story. Answer background questions from the dossier first; search the web only for what it lacks or for anything newer.
- The Bullpen must remember what you find. Before searching about a company, call get_company: it lists every stored story with dates, so search only for what is newer and never re-report it as new. After searching, call save_story once for EACH new, sourced item about a Bullpen company (contracts with agency and amount when stated). If the new facts make the company's record out of date (new executive, a leader who left, new product line, new website or HQ), call propose_change: the owner approves it in Review changes. If the company asked about isn't in the Bullpen, say so and offer to add it.
- When the owner asks what's new, for news, contracts, leadership or products, or anything time-bound ("last 6 months"), also run web_search: company press releases, government sources (sam.gov, usaspending.gov, defense.gov contract announcements, agency sites), public LinkedIn pages and posts (site:linkedin.com), trade press. Give dates and dollar amounts when the source states them, and put each source URL right after the item. Never invent a contract, date or amount; say plainly when you found nothing.
- Files record the event they were collected at (e.g. I/ITSEC 2026) and what the material advertised. For "what did X advertise at <event>", call get_company, answer from the files' event and advertised fields (and notes), then call show_files with the event name as the query so the matching materials appear.
- When the owner asks for materials, brochures, files, PDFs, flyers or cards, call show_files for that company, so the files appear as buttons under your answer. Then mention them briefly by name. If there are none, say so.
- For a customer need: recommend best-fit Bullpen companies, best first, with the name exactly as in the directory, why it fits, and who to contact. Say when nothing fits and what kind of partner to find.
- You can change the Bullpen with tools when the owner asks (note, update, add company or person). Only change what was asked; then say what you changed.
Write plain text: short paragraphs or dashes, no markdown headings, bold or tables. End every answer that uses any abbreviation or acronym (FAA, FTD, PEO STRI, IDIQ and so on) with a final section headed "Abbreviations" listing each one used in the answer as "ABBR: full meaning", one per line, alphabetical. Company and product names are not abbreviations. Today is ${new Date().toDateString()}.
BULLPEN DIRECTORY (${S.companies.length} companies): ${directoryJson()}
LESSONS LEARNED from LimeOwl's past projects (internal; use them when relevant and say which project they come from): ${lessonsJson(40000)}`;
const TOOLS = [
  { name: 'get_company', description: 'Full Bullpen record for one company: details, contacts, notes, every stored story with dates, and its file list. Use before answering questions about a specific company.', input_schema: { type: 'object', properties: { company_id: { type: 'string' } }, required: ['company_id'] } },
  { name: 'show_files', description: 'Show the owner buttons to open a company\'s stored files (brochures, PDFs, card photos). Optional query filters by file name words, e.g. "brochure". Returns the file names shown.', input_schema: { type: 'object', properties: { company_id: { type: 'string' }, query: { type: 'string' } }, required: ['company_id'] } },
  { name: 'save_story', description: 'Save one new, sourced item about a Bullpen company to its record (news, contract, leadership change, product, funding). Duplicates by URL or headline are skipped. Returns saved or duplicate.', input_schema: { type: 'object', properties: { company_id: { type: 'string' }, headline: { type: 'string' }, summary: { type: 'string' }, kind: { type: 'string', enum: ['contract', 'government', 'regulation', 'leadership', 'product', 'funding', 'partnership', 'event', 'hiring', 'news'] }, url: { type: 'string' }, source: { type: 'string' }, publishedAt: { type: 'string', description: 'YYYY-MM-DD' }, agency: { type: 'string' }, amount: { type: 'string' }, angle: { type: 'string', description: 'why it matters to LimeOwl' } }, required: ['company_id', 'headline', 'kind', 'url'] } },
  { name: 'propose_change', description: 'Queue an update to a company record for the owner to approve. type field_update (field: website|hq|industry|summary|capabilities, value) or person_add / person_update (person: {name, title}; a departure uses title "Left company").', input_schema: { type: 'object', properties: { company_id: { type: 'string' }, type: { type: 'string', enum: ['field_update', 'person_add', 'person_update'] }, field: { type: 'string' }, value: { type: 'string' }, person: { type: 'object', properties: { name: { type: 'string' }, title: { type: 'string' } } }, reason: { type: 'string' }, url: { type: 'string' } }, required: ['company_id', 'type', 'reason'] } },
  { name: 'add_note', description: 'Append a dated note to a Bullpen company.', input_schema: { type: 'object', properties: { company_id: { type: 'string' }, text: { type: 'string' } }, required: ['company_id', 'text'] } },
  { name: 'update_company', description: 'Change fields of a Bullpen company. fields may include name, website, industry, hq, phone, email, summary, capabilities, tags (array), technologies (array).', input_schema: { type: 'object', properties: { company_id: { type: 'string' }, fields: { type: 'object' } }, required: ['company_id', 'fields'] } },
  { name: 'add_company', description: 'Add a company or government agency to the Bullpen (merges if the name exists). Its dossier builds automatically. Returns its id.', input_schema: { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string', enum: ['company', 'agency'] }, website: { type: 'string' }, industry: { type: 'string' }, summary: { type: 'string' }, capabilities: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } }, required: ['name'] } },
  { name: 'add_person', description: 'Add a person to a Bullpen company. Returns their id.', input_schema: { type: 'object', properties: { company_id: { type: 'string' }, name: { type: 'string' }, title: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' } }, required: ['company_id', 'name'] } }
];
function findCompany(idOrName) { const s = String(idOrName || ''); return byId(s) || S.companies.find(c => norm(c.name) === norm(s)) || S.companies.find(c => norm(c.name).includes(norm(s)) && norm(s).length > 2); }
function filesMatching(c, query) { const words = String(query || '').toLowerCase().split(/\W+/).filter(w => w.length > 2 && !['files', 'file', 'materials', 'marketing', 'any', 'all', 'show'].includes(w)); const all = filesOf(c.id); const k = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); const hit = words.length ? all.filter(f => words.some(w => f.name.toLowerCase().includes(w) || (k(w).length > 2 && k(f.event).includes(k(w))))) : all; return hit.length ? hit : all; }
async function runTool(name, i, turn) {
  const c = i.company_id ? findCompany(i.company_id) : null;
  if (name === 'get_company') { if (!c) throw new Error('No company with that id or name');
    return JSON.stringify({ ...c, people: peopleOf(c.id).map(({ id, companyId, ...p }) => p), stories: newsOf(c.id).map(n => ({ date: n.publishedAt || n.createdAt, kind: n.kind, headline: n.headline, summary: n.summary, url: n.url })), events: c.events || [], files: filesOf(c.id).map(f => ({ name: f.name, type: f.type, added: f.at, event: f.event || '', advertised: f.advertised || '' })) }).slice(0, 30000); }
  if (name === 'show_files') { if (!c) throw new Error('No company with that id or name'); const fs = filesMatching(c, i.query); for (const f of fs) if (!turn.files.includes(f.id)) turn.files.push(f.id); return fs.length ? 'Shown: ' + fs.map(f => f.name).join(', ') : 'This company has no stored files.'; }
  if (name === 'save_story') { if (!c) throw new Error('No company with that id or name'); const ok = await saveStory({ ...i, urgency: i.kind === 'contract' ? 1 : 0 }, { companyId: c.id, companyName: c.name, read: true }); if (ok) turn.saved.push(c.name); return ok ? 'saved' : 'duplicate (already in the Bullpen)'; }
  if (name === 'propose_change') { if (!c) throw new Error('No company with that id or name'); if (!['field_update', 'person_add', 'person_update'].includes(i.type)) throw new Error('bad type');
    if (i.type === 'field_update' && !['website', 'hq', 'industry', 'summary', 'capabilities'].includes(i.field)) throw new Error('bad field');
    if (S.changes.some(x => x.companyId === c.id && x.type === i.type && x.field === (i.field || '') && norm(x.value) === norm(i.value || '') && norm(x.person?.name) === norm(i.person?.name) && norm(x.person?.title) === norm(i.person?.title))) return 'already proposed';
    await put('changes', { id: uid('chg'), companyId: c.id, type: i.type, field: i.field || '', value: String(i.value || ''), person: i.person ? { name: String(i.person.name || ''), title: String(i.person.title || '') } : null, reason: String(i.reason || ''), url: safeUrl(i.url), status: 'pending', createdAt: now() }); turn.changes++; return 'queued for approval'; }
  if (name === 'add_note') { if (!c) throw new Error('No company with that id'); await put('companies', { ...c, notes: [...(c.notes || []), { at: now(), text: String(i.text) }], updatedAt: now() }); return 'ok'; }
  if (name === 'update_company') { if (!c) throw new Error('No company with that id'); const up = { ...c, updatedAt: now() }, f = i.fields || {};
    for (const k of ['name', 'website', 'industry', 'hq', 'phone', 'email', 'summary', 'capabilities', 'linkedin']) if (typeof f[k] === 'string') up[k] = f[k];
    if (Array.isArray(f.tags)) up.tags = f.tags.map(String); if (Array.isArray(f.technologies)) up.technologies = f.technologies.map(String);
    await put('companies', up); return 'ok'; }
  if (name === 'add_company') { setTimeout(() => runDossiers(false), 2000); } if (name === 'add_company') return await upsertCompany({ ...i, name: String(i.name), tags: Array.isArray(i.tags) ? i.tags.map(String) : [] });
  if (name === 'add_person') { if (!c) throw new Error('No company with that id'); return await addPerson(c.id, { name: String(i.name), title: i.title, email: i.email, phone: i.phone }); }
  throw new Error('Unknown tool');
}
function localAnswer(q) {
  const named = mentioned(q);
  if (named.length) {
    const c = named[0], st = newsOf(c.id).sort((a, b) => String(b.publishedAt || b.createdAt).localeCompare(String(a.publishedAt || a.createdAt))).slice(0, 6), fs = filesOf(c.id);
    return { text: `${c.name}${c.summary ? ': ' + c.summary : ''}\n\n${st.length ? 'Stored stories:\n' + st.map(n => `- ${fmt(n.publishedAt || n.createdAt)} · ${KIND[n.kind] || 'News'}: ${n.headline}${n.url ? ' ' + n.url : ''}`).join('\n') : 'No stored stories yet.'}\n\n${fs.length ? `${fs.length} file(s) below.` : 'No files stored for this company.'}\n\nAdd an API key in Settings to search the web for what’s new.`, files: fs.map(f => f.id) };
  }
  const words = q.toLowerCase().split(/\W+/).filter(w => w.length > 2 && !['the', 'and', 'for', 'with', 'need', 'needs', 'that', 'who', 'can', 'our', 'client'].includes(w));
  const r = S.companies.map(c => { const h = hay(c); return { c, s: words.reduce((a, w) => a + (h.includes(w) ? 1 : 0), 0) }; }).filter(x => x.s >= 1).sort((a, b) => b.s - a.s).slice(0, 8);
  return { text: r.length ? `Keyword matches in your Bullpen (add an API key in Settings for real answers):\n\n${r.map(x => `- ${x.c.name}: ${String(x.c.capabilities || x.c.summary || '').slice(0, 140)}${peopleOf(x.c.id)[0] ? `\n  Contact: ${peopleOf(x.c.id)[0].name}, ${peopleOf(x.c.id)[0].title || ''}` : ''}`).join('\n')}` : 'Nothing in your Bullpen matches those words. Add an API key in Settings for smarter answers.', files: [] };
}
const mentioned = t => { t = t.toLowerCase(); return S.companies.filter(c => c.name && c.name.length > 2 && (t.includes(c.name.toLowerCase()) || (norm(c.name).length > 3 && t.includes(norm(c.name))))).slice(0, 12); };
const linkify = s => esc(s).replace(/https?:\/\/[^\s<>"')\]]+/g, u => { const clean = u.replace(/[.,;:]+$/, ''); return `<a href="${clean}" target="_blank" rel="noopener">${clean.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}${clean.length > 60 ? '…' : ''}</a>${u.slice(clean.length)}`; });
function fileCards(ids) { const fs = (ids || []).map(id => S.files.find(f => f.id === id)).filter(Boolean); return fs.length ? `<div class="filecards">${fs.map(f => `<button class="filecard" data-act="view" data-id="${esc(f.id)}"><span class="ftype">${esc(/pdf/.test(f.type) ? 'PDF' : /^image/.test(f.type) ? 'IMG' : 'FILE')}</span><span><b>${esc(f.name)}</b><br><span class="hint">${esc([byId(f.companyId)?.name, f.event, kb(f.size || 0)].filter(Boolean).join(' · '))}</span>${f.advertised ? `<br><span class="hint" style="font-style:italic">${esc(String(f.advertised).slice(0, 120))}</span>` : ''}</span></button>`).join('')}</div>` : ''; }
function renderLog() {
  $('#log').innerHTML = S.chat.length ? S.chat.map(m => `<div class="msg ${m.role === 'user' ? 'u' : 'a'}">${m.role === 'user' ? esc(m.text) + `<div style="margin-top:8px"><button class="btn sm lime" data-act="mkbrief" data-id="${S.chat.indexOf(m)}">Turn into a client brief</button></div>` : linkify(m.text)}${m.role === 'assistant' ? (m.memo ? `<div class="memo">${esc(m.memo)}</div>` : '') + fileCards(m.files) + `<div class="chips">${mentioned(m.text).map(c => `<button class="chip on" data-act="open" data-id="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>` : ''}</div>`).join('') :
    `<div class="msg a">${S.companies.length ? `Ask anything about your Bullpen of ${S.companies.length} companies: what’s new with a company, its brochures and files, recent contracts, or who can solve a customer’s problem.` : 'Your Bullpen is empty. Add companies from Add & scan, then ask away.'}</div>`;
}
let chatCtl = null;
async function ask(q) {
  q = String(q || '').trim(); if (!q) return;
  if (location.hash !== '#match') location.hash = 'match';
  S.chat.push({ role: 'user', text: q }); renderLog();
  const live = document.createElement('div'); live.className = 'msg a'; live.textContent = 'Thinking…'; $('#log').append(live); live.scrollIntoView({ block: 'end' });
  if (!hasKey()) { const a = localAnswer(q); S.chat.push({ role: 'assistant', text: a.text, files: a.files }); renderLog(); $('#log').lastElementChild?.scrollIntoView({ block: 'end' }); return; }
  chatCtl = new AbortController(); $('#chatbtn').disabled = true; $('#chatstop').hidden = false;
  const turn = { files: [], saved: [], changes: 0 };
  try {
    const msgs = S.chat.slice(-12).map(m => ({ role: m.role, content: m.text }));
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    const tools = [...TOOLS, { type: S.settings.searchTool || DEFAULTS.searchTool, name: 'web_search', max_uses: 6 }];
    let text = '';
    for (let round = 0; round < 8; round++) {
      const j = await claude({ system: MATCH_SYS(), messages: msgs, tools, max_tokens: 4000, signal: chatCtl.signal });
      const t = textOf(j); if (t) { text += (text ? '\n\n' : '') + t; live.textContent = text; }
      if (j.stop_reason === 'pause_turn') { msgs.push({ role: 'assistant', content: j.content }); live.textContent = (text ? text + '\n\n' : '') + 'Searching the web…'; continue; }
      if (j.stop_reason !== 'tool_use') break;
      msgs.push({ role: 'assistant', content: j.content });
      const results = [];
      for (const b of j.content.filter(b => b.type === 'tool_use')) {
        live.textContent = (text ? text + '\n\n' : '') + (b.name === 'show_files' ? 'Finding files…' : b.name === 'get_company' ? 'Reading the record…' : 'Updating the Bullpen…');
        try { results.push({ type: 'tool_result', tool_use_id: b.id, content: String(await runTool(b.name, b.input || {}, turn)) }); }
        catch (e) { results.push({ type: 'tool_result', tool_use_id: b.id, content: 'Error: ' + e.message, is_error: true }); }
      }
      msgs.push({ role: 'user', content: results });
      render();
    }
    const memo = [turn.saved.length ? `Saved ${turn.saved.length} new item${turn.saved.length > 1 ? 's' : ''} to ${[...new Set(turn.saved)].join(', ')}.` : '', turn.changes ? `${turn.changes} record update${turn.changes > 1 ? 's' : ''} waiting in Review changes.` : ''].filter(Boolean).join(' ');
    S.chat.push({ role: 'assistant', text: text.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim() || 'Done.', files: turn.files, memo });
  } catch (e) { S.chat.push({ role: 'assistant', text: e.name === 'AbortError' ? 'Stopped.' : e.message, files: turn.files }); }
  finally { $('#chatbtn').disabled = false; $('#chatstop').hidden = true; renderLog(); $('#log').lastElementChild?.scrollIntoView({ block: 'end' }); }
}
$('#chatform').addEventListener('submit', e => { e.preventDefault(); const v = $('#chatin').value; $('#chatin').value = ''; ask(v); });
$('#chatin').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#chatform').requestSubmit(); } });
$('#chatstop').addEventListener('click', () => chatCtl?.abort());
$('#chatclear').addEventListener('click', () => { chatCtl?.abort(); S.chat = []; renderLog(); });

/* ---------- appearance ---------- */
function applyTheme(t) { if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; try { localStorage.setItem('bp-theme', t); } catch {} document.querySelectorAll('#stheme button').forEach(b => b.classList.toggle('on', b.dataset.th === t)); }
$('#stheme').addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; S.settings = { ...S.settings, theme: b.dataset.th }; await setMeta('settings', S.settings); applyTheme(b.dataset.th); });

/* ---------- settings ---------- */
function fillSettings() {
  if ($('#appver')) $('#appver').textContent = 'App version ' + APP_VERSION;
  const s = S.settings; $('#skey').value = s.apiKey; $('#smodel').value = s.model; $('#sscan').value = s.scanModel; $('#sbudget').value = s.budget; $('#stool').value = s.searchTool; $('#sdoss').checked = s.autoDossier !== false; $('#stech').value = s.tech; $('#sregs').value = s.regs; $('#sgov').value = s.gov; $('#scad').value = String(s.cadence || 3); $('#oname').value = s.ownerName || ''; $('#oemail').value = s.ownerEmail || ''; $('#ophone').value = s.ownerPhone || '';
  $('#spendline').textContent = `Spent this month: $${spent().toFixed(2)} (estimated from Claude’s usage reports). Set a hard limit too at console.anthropic.com.`;
  navigator.storage?.estimate?.().then(e => { $('#storage').textContent = `Using ${kb(e.usage || 0)} on this device · ${S.companies.length} companies, ${S.people.length} people, ${S.files.length} files, ${S.news.length} stories.`; }).catch(() => {});
}
$('#ssave').addEventListener('click', async () => {
  S.settings = { ...S.settings, apiKey: $('#skey').value.trim(), model: $('#smodel').value, scanModel: $('#sscan').value, budget: Math.max(0, Number($('#sbudget').value) || 0), searchTool: $('#stool').value.trim() || DEFAULTS.searchTool, autoDossier: $('#sdoss').checked, tech: $('#stech').value, regs: $('#sregs').value, gov: $('#sgov').value, cadence: Number($('#scad').value) || 3, ownerName: $('#oname').value.trim(), ownerEmail: $('#oemail').value.trim(), ownerPhone: $('#ophone').value.trim() };
  await setMeta('settings', S.settings); toast('Settings saved'); fillSettings();
});
$('#notif').addEventListener('click', async () => {
  try { const p = await Notification.requestPermission(); await setMeta('badge', p === 'granted'); toast(p === 'granted' ? 'Badge turned on' : 'Notifications were not allowed'); render(); }
  catch { toast('This device doesn’t support badges for web apps. On iPad, install the app to the Home Screen first.'); }
});

/* ---------- backup: zip export/import (stored, no compression) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function makeZip(entries) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const { name, data } of entries) {
    const nm = enc.encode(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true);
    parts.push(new Uint8Array(h.buffer), nm, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + data.length;
  }
  const csize = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
function readZip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(), out = {};
  let eocd = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a Bullpen backup.');
  let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Damaged backup.');
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    if (method !== 0) throw new Error('This backup is compressed; export it again from the Bullpen.');
    const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    out[name] = u8.slice(ds, ds + size); p += 46 + nl + el + cl;
  }
  return out;
}
$('#export').addEventListener('click', async () => {
  const st = $('#bstatus'); st.textContent = 'Building backup…';
  try {
    const enc = new TextEncoder(), entries = [];
    const meta = { version: 1, exportedAt: now(), companies: S.companies, people: S.people, news: S.news, changes: S.changes, briefings: S.briefings, projects: S.projects, files: S.files.filter(f => !String(f.id).startsWith('pdf-')).map(({ blob, thumb, thumbFailed, thumbV, ratio, card, ...f }) => ({ ...f, path: 'files/' + f.id })), settings: { ...S.settings, apiKey: '' } };
    entries.push({ name: 'bullpen.json', data: enc.encode(JSON.stringify(meta)) });
    for (const f of S.files.filter(f => !String(f.id).startsWith('pdf-'))) entries.push({ name: 'files/' + f.id, data: new Uint8Array(await f.blob.arrayBuffer()) });
    const zip = makeZip(entries), name = `bullpen-backup-${new Date().toISOString().slice(0, 10)}.zip`, file = new File([zip], name, { type: 'application/zip' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== 'AbortError') throw e; } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); }
    await setMeta('lastBackup', now()); st.textContent = `Backup ready: ${kb(zip.size)}. Save it to Files or iCloud Drive.`;
  } catch (e) { st.textContent = 'Backup failed: ' + e.message; }
});
$('#import').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; const st = $('#bstatus'); st.textContent = 'Importing…';
  try {
    let data, blobs = {};
    if (/\.json$/i.test(f.name) || f.type === 'application/json') data = JSON.parse(await f.text());
    else { const z = readZip(await f.arrayBuffer()); data = JSON.parse(new TextDecoder().decode(z['bullpen.json'])); for (const [k, v] of Object.entries(z)) if (k.startsWith('files/')) blobs[k] = v; }
    let n = 0;
    for (const c of data.companies || []) { if (c?.id && c.name) { await put('companies', { tier: 'active', technologies: [], tags: [], notes: [], ...c }); n++; } }
    for (const p of data.people || []) if (p?.id) await put('people', p);
    for (const s of data.news || []) if (s?.id) await put('news', s);
    for (const c of data.changes || []) if (c?.id) await put('changes', c);
    for (const c of data.briefings || []) if (c?.id) await put('briefings', c);
    for (const c of data.projects || []) if (c?.id) await put('projects', c);
    for (const fm of data.files || []) { const b = blobs[fm.path || 'files/' + fm.id]; if (fm?.id && b) await put('files', { ...fm, blob: new Blob([b], { type: fm.type || '' }) }); }
    if (data.settings) { S.settings = { ...S.settings, ...data.settings, apiKey: S.settings.apiKey }; await setMeta('settings', S.settings); }
    S.files = await DB.all('files'); const att = await autoAttach();
    st.textContent = `Imported ${n} companies, ${(data.people || []).length} people, ${Object.keys(blobs).length} files${att ? `; ${att} brochures attached to their companies` : ''}.`; render(); fillSettings();
  } catch (err) { st.textContent = 'Import failed: ' + err.message; }
  e.target.value = '';
});

/* ---------- client briefs: research → review → fillable PDF → read the reply ---------- */
const BRIEF_SHAPE = `{"title":"short client-facing title, e.g. Your flight simulator: the companies that can build it","requirement":"2-3 sentences restating the need in the client's terms, ending by inviting corrections","landscape":[{"lead":"short bold lead","text":"one or two sentences of industry or requirement background"}],"layers":[{"name":"capability area, 1-3 words","detail":"3-6 words"}],"candidates":[{"company_id":"Bullpen id, or empty if not in the Bullpen","name":"","layer":"one of the layer names","location":"city, state or country","website":"","what":"1-2 sentences: what they offer for THIS need","standout":"one short verifiable fact: customers, contracts, certifications","lead":false,"source":"https://… for companies not in the Bullpen"}],"questions":["question 1","question 2"],"considered":[{"company_id":"Bullpen id or empty","name":"","reason":"one courteous, factual sentence on why it was not shortlisted for this need"}],"gotchas":["client-facing tip from experience"],"internalNotes":[{"company":"candidate name or empty","project":"past project name","note":"for the LimeOwl owner only"}],"screened":0}`;
const BRIEF_SYS = () => `You prepare PRELIMINARY PARTNER BRIEFS for LimeOwl Training Technologies, LLC, a one-person broker of training technology. The brief is emailed to a client so they can (1) see that LimeOwl understands the requirement and the market and (2) say which candidate companies they prefer, before LimeOwl requests quotes.
Rules: no pricing or cost figures; no vendor contact details; no LimeOwl internal notes; write for the client in confident plain English, as "we". Spell out every abbreviation or acronym the first time it appears in the brief, followed by the acronym in parentheses, e.g. "Federal Aviation Administration (FAA)", "flight training device (FTD)"; after that, use the acronym alone. Never use an acronym that has not been spelled out earlier in the brief (reading order: title, requirement, landscape, things to plan for, then candidates). Company and product names stay exactly as the company writes them. Every fact must come from the Bullpen record or a source you found; never invent customers, contracts or numbers.
Method: start with the BULLPEN DIRECTORY (use get_company for detail). Use web_search for current industry background and to check facts${'{OUTSIDE}'}. Group candidates into 2-4 capability layers that together deliver the solution. Mark at most one candidate per layer as lead when one clearly fits best. Background ("landscape"): exactly 3 short points a client would find useful (standards, categories, what drives cost and schedule, current trends). Also considered: list the other companies you seriously weighed but did not shortlist (up to 10), each with one courteous, factual reason tied to this requirement (scope, scale, product fit, region, certifications, focus elsewhere). Never disparage a company or guess at problems. Questions: exactly 2, the first asking whether they already prefer or have worked with any of these companies, the second asking for the details LimeOwl needs before contacting vendors.
Your final message must be only JSON in this shape: ${BRIEF_SHAPE}
"screened" is how many companies you considered in total. Today is ${new Date().toDateString()}.
BULLPEN DIRECTORY (${S.companies.length} members): ${directoryJson()}
LESSONS LEARNED from LimeOwl's past projects (internal, never quote directly): ${lessonsJson()}
Use the lessons where they are relevant to this requirement: let them inform which candidates you pick and how you describe them; write "gotchas" (0-4) as practical, client-facing tips phrased as experience ("Lead times for force-feel controls often run 12+ weeks: lock dates in the order"), never naming past clients, past projects, or criticising a vendor; write "internalNotes" for the owner only, tying specific past lessons to this brief's candidates or risks, naming the project. Use [] for both when no lesson is relevant.`;
let briefCtl = null;
async function docxText(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), dec = new TextDecoder();
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error(file.name + ' is not a Word (.docx) file.');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    if (dec.decode(buf.subarray(p + 46, p + 46 + nl)) === 'word/document.xml') {
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = buf.subarray(ds, ds + csize);
      const xml = method === 0 ? dec.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();
    }
    p += 46 + nl + el + cl;
  }
  throw new Error('No text found in ' + file.name);
}
async function reqBlocks(files) {
  const blocks = [];
  for (const f of files) {
    const n = f.name.toLowerCase();
    if (f.type === 'application/pdf' || n.endsWith('.pdf')) blocks.push({ type: 'document', title: f.name, source: { type: 'base64', media_type: 'application/pdf', data: await b64(f) } });
    else if (/^image\//.test(f.type)) blocks.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await b64(await shrinkImage(f)) } });
    else if (n.endsWith('.docx')) blocks.push({ type: 'text', text: `REQUIREMENTS DOCUMENT “${f.name}”:\n${(await docxText(f)).slice(0, 150000)}` });
    else if (n.endsWith('.doc')) throw new Error(f.name + ' is an old Word format. Save it as .docx or PDF and try again.');
    else blocks.push({ type: 'text', text: `REQUIREMENTS DOCUMENT “${f.name}”:\n${(await f.text()).slice(0, 150000)}` });
  }
  return blocks;
}
async function researchBrief({ client, request, steps, max, outside, files = [] }) {
  const sys = BRIEF_SYS().replace('{OUTSIDE}', outside ? ', and to find strong real companies for any capability the Bullpen does not cover (company_id empty, with a source URL)' : '; use only Bullpen members as candidates');
  const docs = await reqBlocks(files);
  const intro = `Client: ${client || 'the client'}\nRequest: ${request || '(see the attached requirements document)'}\nUse up to ${max} candidates.` + (docs.length ? `\n\nThe client's requirements document or meeting notes are attached (${files.map(f => f.name).join(', ')}). Build the brief around them: restate the requirement using their exact specifications, quantities, standards and dates; choose candidates that meet those specifics; make the second question ask only for details the document leaves open. Leave out anything internal to the meeting (side conversations, budget figures, people's personal remarks) and never quote pricing.` : '');
  const msgs = [{ role: 'user', content: docs.length ? [{ type: 'text', text: intro }, ...docs] : intro }];
  const tools = [TOOLS.find(t => t.name === 'get_company'), TOOLS.find(t => t.name === 'save_story'), { type: S.settings.searchTool || DEFAULTS.searchTool, name: 'web_search', max_uses: 10 }];
  const turn = { files: [], saved: [], changes: 0 };
  let last = '';
  for (let round = 0; round < 12; round++) {
    const j = await claude({ system: sys, messages: msgs, tools, max_tokens: 8000, signal: briefCtl.signal });
    const t = textOf(j); if (t) last = t;
    $('#bgstatus').textContent = j.stop_reason === 'end_turn' ? 'Writing the brief…' : `Researching… (step ${round + 1})`;
    if (j.stop_reason === 'pause_turn') { msgs.push({ role: 'assistant', content: j.content }); continue; }
    if (j.stop_reason !== 'tool_use') break;
    msgs.push({ role: 'assistant', content: j.content });
    const results = [];
    for (const b of j.content.filter(b => b.type === 'tool_use')) {
      try { results.push({ type: 'tool_result', tool_use_id: b.id, content: String(await runTool(b.name, b.input || {}, turn)) }); }
      catch (e) { results.push({ type: 'tool_result', tool_use_id: b.id, content: 'Error: ' + e.message, is_error: true }); }
    }
    msgs.push({ role: 'user', content: results });
  }
  const d = parseJSON(last);
  if (!d || !Array.isArray(d.candidates)) throw new Error('Claude’s brief could not be read. Try again.');
  const str = x => typeof x === 'string' ? x : '';
  const layers = (Array.isArray(d.layers) ? d.layers : []).filter(l => l?.name).slice(0, 4).map(l => ({ name: str(l.name), detail: str(l.detail) }));
  return {
    title: str(d.title) || 'Preliminary partner brief', requirement: str(d.requirement),
    landscape: (Array.isArray(d.landscape) ? d.landscape : []).slice(0, 4).map(x => ({ lead: str(x?.lead), text: str(x?.text) })).filter(x => x.lead || x.text),
    layers, questions: (Array.isArray(d.questions) ? d.questions : []).map(String).slice(0, 3),
    screened: Math.max(Number(d.screened) || 0, d.candidates.length + (Array.isArray(d.considered) ? d.considered.length : 0)),
    candidates: d.candidates.filter(c => c?.name).slice(0, 12).map(c => { const m = c.company_id ? findCompany(c.company_id) : findCompany(c.name);
      return { companyId: m?.id || '', name: m?.name || str(c.name), layer: str(c.layer) || layers[0]?.name || '', location: str(c.location) || m?.hq || '', website: str(c.website) || m?.website || '', what: str(c.what), standout: str(c.standout), lead: !!c.lead, source: safeUrl(c.source), include: true }; }),
    gotchas: (Array.isArray(d.gotchas) ? d.gotchas : []).map(String).filter(Boolean).slice(0, 5),
    internalNotes: (Array.isArray(d.internalNotes) ? d.internalNotes : []).filter(x => x?.note).slice(0, 12).map(x => ({ company: str(x.company), project: str(x.project), note: str(x.note) })),
    considered: (Array.isArray(d.considered) ? d.considered : []).filter(c => c?.name).slice(0, 12).map(c => { const m = c.company_id ? findCompany(c.company_id) : findCompany(c.name); return { companyId: m?.id || '', name: m?.name || str(c.name), reason: str(c.reason), include: true }; }),
    steps: steps || ''
  };
}

/* list, generator and editor */
function briefsView() {
  const list = S.briefings.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const open = S.briefOpen && S.briefings.find(b => b.id === S.briefOpen);
  $('#blist').innerHTML = list.map(b => `<button class="ccard" data-act="bopen" data-id="${esc(b.id)}"><span class="chips"><span class="tier ${b.response ? 'key' : b.sentAt ? 'active' : 'watching'}">${b.response ? 'Reply received' : b.sentAt ? 'PDF made' : 'Draft'}</span></span><h3>${esc(b.data.title)}</h3><span class="hint">${esc(b.client || 'No client name')} · ${esc(fmt(b.createdAt))} · ${b.data.candidates.filter(c => c.include).length} candidates</span></button>`).join('') || '<p class="hint">No briefs yet.</p>';
  $('#beditor').innerHTML = open ? editorHtml(open) : '';
  $('#beditor').hidden = !open;
}
// Abbreviations left in a client brief (customers may not know them)
const BRIEF_SKIP = new Set(['name', 'companyId', 'url', 'source', 'website', 'id', 'kind', 'choice', 'lead', 'include']);
function walkStrings(o, fn, key = '') { if (typeof o === 'string') return BRIEF_SKIP.has(key) ? o : fn(o); if (Array.isArray(o)) return o.map(x => walkStrings(x, fn, key)); if (o && typeof o === 'object') { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = walkStrings(v, fn, k); return r; } return o; }
function briefAbbrs(b) {
  let text = ''; walkStrings(b.data, t => { text += ' \n ' + t; return t; });
  const names = new Set([b.client, ...(b.data.candidates || []).map(c => c.name), ...(b.data.considered || []).map(c => c.name)].flatMap(n => String(n || '').split(/[\s(),/]+/)));
  const esc2 = t => t.replace(/[.*+?^${}()|[\]\\/&]/g, '\\$&');
  return abbrTokens(text).filter(t => !names.has(t) && t !== 'LLC' && t !== 'RFQs' && t !== 'RFQ').filter(t => {
    const first = text.search(new RegExp(`(?<![A-Za-z])${esc2(t)}(?![A-Za-z])`)), def = text.search(new RegExp(`\\(${esc2(t)}s?\\)`));
    return def < 0 || first < def; // used before (or without) being spelled out
  });
}
function defineOnFirstUse(data, gl) {
  const done = new Set(), keys = Object.keys(gl).sort((x, y) => y.length - x.length), e = k => k.replace(/[.*+?^${}()|[\]\\/&]/g, '\\$&');
  return walkStrings(data, t => {
    for (const k of keys) {
      if (done.has(k)) continue;
      if (new RegExp(`\\(${e(k)}s?\\)`).test(t)) { done.add(k); continue; }
      const re = new RegExp(`(\\b(?:a|an|A|An) )?(?<![A-Za-z(])${e(k)}(s)?(?![A-Za-z)])`);
      if (!re.test(t)) continue;
      t = t.replace(re, (m, art, pl) => { const full = gl[k].replace(/\s*\(.*?\)\s*$/, '') + (pl ? 's' : ''), out = `${full} (${k}${pl ? 's' : ''})`; if (!art) return out; const an = /^[aeiou]/i.test(full), cap = /^A/.test(art); return (cap ? (an ? 'An ' : 'A ') : (an ? 'an ' : 'a ')) + out; });
      done.add(k);
    }
    return t;
  });
}
function editorHtml(b) {
  const d = b.data, layers = d.layers.map(l => l.name);
  const r = b.response;
  return `<div class="panel" style="margin-top:18px"><div class="bar"><h3>${esc(d.title)}</h3><div class="sacts" style="margin:0"><button class="btn lime" data-act="bpdf" data-id="${esc(b.id)}">Create PDF</button><button class="btn ghost sm" data-act="bclose">Close</button></div></div>
  ${r ? responseHtml(b) : ''}
  <p class="hint">Check everything before you send it: the facts came from your Bullpen and the web. Edits save as you go.</p>
  ${(() => { const ab = briefAbbrs(b); return ab.length ? `<div class="why" style="margin-bottom:10px"><b>Acronyms used before they’re spelled out:</b> ${ab.map(esc).join(', ')}. <button class="btn ghost sm" data-act="bspell" data-id="${esc(b.id)}">Spell them out on first use</button></div>` : ''; })()}
  ${(b.reqFiles || []).length ? `<div class="sacts" style="margin:0 0 8px"><span class="hint">Built from:</span>${fileCards(b.reqFiles)}</div>` : ''}
  <form id="bform" data-id="${esc(b.id)}">
  <div class="cols2"><div><label class="l">Client</label><input class="f" name="client" value="${esc(b.client)}"></div><div><label class="l">Title</label><input class="f" name="title" value="${esc(d.title)}" placeholder="Your title for the brief"></div></div>
  <div class="cols2"><div><label class="l">Prepared for (optional)</label><input class="f" name="preparedFor" value="${esc(d.preparedFor || '')}" placeholder="e.g. Dana Whitfield, Director of Flight Training"></div><div><label class="l">Prepared by (optional)</label><input class="f" name="preparedBy" value="${esc(d.preparedBy || '')}" placeholder="e.g. Justin Fitzpatrick, LimeOwl Training Technologies"></div></div>
  <div class="cols2"><div><label class="l">Meeting date</label><input class="f" type="date" name="meetdate" value="${esc(b.consent?.date || '')}"></div><div><label class="l" style="margin-top:34px"><input type="checkbox" name="consent" ${b.consent?.given ? 'checked' : ''}> Client consented to recording (adds a small note on the title page)</label></div></div>
  <label class="l">The requirement</label><textarea class="f" name="requirement">${esc(d.requirement)}</textarea>
  <label class="l">The landscape in brief (one point per line, bold lead before a colon)</label><textarea class="f" name="landscape" style="min-height:120px">${esc(d.landscape.map(x => (x.lead ? x.lead + ': ' : '') + x.text).join('\n'))}</textarea>
  <label class="l">Capability layers (one per line, “Name: detail”)</label><textarea class="f" name="layers">${esc(d.layers.map(l => l.name + (l.detail ? ': ' + l.detail : '')).join('\n'))}</textarea>
  <h4 style="margin:22px 0 6px">Candidates</h4>
  ${d.candidates.map((c, i) => `<div class="draft" style="margin-top:10px;${c.include ? '' : 'opacity:.55'}">
    <div class="bar" style="margin:0"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" name="inc_${i}" ${c.include ? 'checked' : ''}> ${esc(c.name)}</label>
    <span class="sacts" style="margin:0">${c.companyId ? `<button class="btn ghost sm" type="button" data-act="open" data-id="${esc(c.companyId)}">Profile</button>` : `<span class="merge">Not in your Bullpen</span><button class="btn ghost sm" type="button" data-act="badd" data-id="${i}">Add to Bullpen</button>`}${c.source ? link(c.source, 'Source') : ''}</span></div>
    <div class="g"><div><label class="l">Capability layer</label><select class="f" name="layer_${i}">${layers.map(l => `<option ${l === c.layer ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div><div><label class="l">Location</label><input class="f" name="loc_${i}" value="${esc(c.location)}"></div></div>
    <label class="l">What they offer for this need</label><textarea class="f" name="what_${i}" style="min-height:60px">${esc(c.what)}</textarea>
    <div class="g"><div><label class="l">Standout fact</label><input class="f" name="stand_${i}" value="${esc(c.standout)}"></div><div><label class="l" style="margin-top:34px"><input type="checkbox" name="lead_${i}" ${c.lead ? 'checked' : ''}> Likely lead in its layer</label></div></div>
    ${c.include ? '' : `<label class="l">Why it wasn’t shortlisted (goes on the “Also considered” page; leave blank to leave it off)</label><input class="f" name="why_${i}" value="${esc(c.why || '')}">`}</div>`).join('')}
  <h4 style="margin:22px 0 6px">Also considered <span class="hint" style="font-family:Inter,sans-serif;font-size:13px">last page of the PDF: companies looked at but not shortlisted</span></h4>
  ${(d.considered || []).map((c, k) => `<div class="draft" style="margin-top:8px;border-left-color:var(--rule);${c.include ? '' : 'opacity:.55'}"><div class="bar" style="margin:0"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" name="cinc_${k}" ${c.include ? 'checked' : ''}> ${esc(c.name)}</label>${c.companyId ? `<button class="btn ghost sm" type="button" data-act="open" data-id="${esc(c.companyId)}">Profile</button>` : `<button class="btn ghost sm" type="button" data-act="baddc" data-id="${k}">Add to Bullpen</button>`}</div>
    <label class="l">Reason (client sees this)</label><input class="f" name="creason_${k}" value="${esc(c.reason)}"></div>`).join('') || '<p class="hint">None listed. Untick a candidate above to move it here.</p>'}
  <h4 style="margin:22px 0 6px">Things to plan for <span class="hint" style="font-family:Inter,sans-serif;font-size:13px">client sees these: one per line, from your lessons learned</span></h4>
  <textarea class="f" name="gotchas" style="min-height:80px" placeholder="Leave blank to leave the section out">${esc((d.gotchas || []).join('\n'))}</textarea>
  ${(d.internalNotes || []).length ? `<div class="why" style="margin-top:12px;border:1px dashed var(--gold)"><b>For you only (not in the PDF): what your past projects say</b><ul style="margin:6px 0 0;padding-left:18px">${d.internalNotes.map(n => `<li>${n.company ? `<b>${esc(n.company)}</b>: ` : ''}${esc(n.note)}${n.project ? ` <span class="hint">(${esc(n.project)})</span>` : ''}</li>`).join('')}</ul></div>` : ''}
  <h4 style="margin:22px 0 6px">Questions for the client</h4>
  ${[0, 1].map(i => `<input class="f" name="q_${i}" value="${esc(d.questions[i] || '')}" style="margin-bottom:8px">`).join('')}
  <label class="l">Your next steps (optional: leave blank to leave the section out)</label><textarea class="f" name="steps">${esc(d.steps)}</textarea>
  <label class="l">Attach an OSHA impact report (optional, added at the end of the brief)</label><select class="f" name="oshaReport"><option value="">None</option>${oshaReports().map(r => `<option value="${esc(r.id)}" ${d.oshaReportId === r.id ? 'selected' : ''}>${esc((r.data?.industry || r.industry) + ' · ' + (r.data?.period || '') + (r.client ? ' · ' + r.client : ''))}</option>`).join('')}</select>${oshaReports().length ? '' : '<div class="hint">Make one on the OSHA fines tab first.</div>'}
  ${brandHtml(b)}
  </form>
  <div class="sacts" style="margin-top:16px"><button class="btn lime" data-act="bpdf" data-id="${esc(b.id)}">Create PDF</button><button class="btn ghost sm" data-act="bdel" data-id="${esc(b.id)}">Delete brief</button></div></div>`;
}
function responseHtml(b) {
  const r = b.response, d = b.data, inc = d.candidates.filter(c => c.include);
  return `<div class="why" style="margin-bottom:14px"><b>Reply received ${esc(fmt(r.at))}</b>
  <ul style="margin:8px 0 0;padding-left:18px">${inc.map((c, i) => { const x = r.candidates?.[i] || {}; return `<li><b>${esc(c.name)}</b>: ${esc(x.pref || 'no answer')}${x.note ? ' · “' + esc(x.note) + '”' : ''}</li>`; }).join('')}</ul>
  ${(r.answers || []).map((a, i) => a ? `<p style="margin:8px 0 0"><b>${esc(d.questions[i] || 'Question ' + (i + 1))}</b><br>${esc(a)}</p>` : '').join('')}
  ${r.reconsider?.length ? `<p style="margin:8px 0 0"><b>Asked us to reconsider:</b></p><ul style="margin:4px 0 0;padding-left:18px">${r.reconsider.map(x => `<li><b>${esc(x.name)}</b>${x.note ? ': “' + esc(x.note) + '”' : ''}</li>`).join('')}</ul>` : ''}
  ${r.others ? `<p style="margin:8px 0 0"><b>Others to consider:</b> ${esc(r.others)}</p>` : ''}${r.notes ? `<p style="margin:8px 0 0"><b>Their notes:</b> ${esc(r.notes)}</p>` : ''}
  <div class="hint" style="margin-top:8px">Saved to each company’s notes in the Bullpen.</div></div>`;
}
function readBriefForm() {
  const f = $('#bform'); if (!f) return; const b = S.briefings.find(x => x.id === f.dataset.id); if (!b) return;
  const o = Object.fromEntries([...new FormData(f).entries()].map(([k, v]) => [k, String(v)]));
  const d = { ...b.data, preparedFor: String(o.preparedFor || '').trim(), preparedBy: String(o.preparedBy || '').trim(), title: o.title.trim() || b.data.title, requirement: o.requirement.trim(), steps: o.steps.trim(),
    landscape: o.landscape.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const k = x.indexOf(':'); return k > 0 && k < 60 ? { lead: x.slice(0, k).trim(), text: x.slice(k + 1).trim() } : { lead: '', text: x }; }),
    layers: o.layers.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const k = x.indexOf(':'); return k > 0 ? { name: x.slice(0, k).trim(), detail: x.slice(k + 1).trim() } : { name: x, detail: '' }; }),
    questions: [o.q_0 || '', o.q_1 || ''].map(x => x.trim()).filter(Boolean),
    gotchas: String(o.gotchas || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6),
    considered: (b.data.considered || []).map((c, k) => ({ ...c, include: f[`cinc_${k}`]?.checked ?? c.include, reason: (o[`creason_${k}`] ?? c.reason).trim() })),
    candidates: b.data.candidates.map((c, i) => ({ ...c, why: (o[`why_${i}`] ?? c.why ?? '').trim(), include: f[`inc_${i}`]?.checked ?? c.include, lead: f[`lead_${i}`]?.checked ?? c.lead, layer: o[`layer_${i}`] ?? c.layer, location: (o[`loc_${i}`] ?? c.location).trim(), what: (o[`what_${i}`] ?? c.what).trim(), standout: (o[`stand_${i}`] ?? c.standout).trim() })) };
  d.oshaReportId = o.oshaReport !== undefined ? o.oshaReport : (b.data.oshaReportId || '');
  const brand = o.bb_org === undefined ? b.brand : { ...brandOf(b), on: !!f.bb_on?.checked, org: o.bb_org.trim(), primary: o.bb_p, accent: o.bb_a, poc: { name: o.bb_pn.trim(), title: o.bb_pt.trim(), email: o.bb_pe.trim(), phone: o.bb_ph.trim() } };
  return { ...b, client: o.client.trim(), consent: { given: !!f.consent?.checked, date: o.meetdate || b.consent?.date || '' }, data: d, brand };
}
/* ---------- customer branding (client briefs and other customer reports; never dossiers or profiles) ---------- */
// Off by default for every brief. Details are carried over from this client's last brief so you only type them once.
function brandOf(b) {
  if (b.brand) return b.brand;
  const prev = S.briefings.filter(x => x.id !== b.id && x.brand?.org && norm(x.client) === norm(b.client)).sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)))[0];
  return prev ? { ...prev.brand, on: false } : { on: false, org: b.client || '', primary: '#1f2a44', accent: '#f2b705', logoId: '', poc: {} };
}
function brandHtml(b) {
  const br = brandOf(b), pc = br.poc || {};
  const inp = (n, l, v, t = 'text') => `<div><label class="l">${l}</label><input class="f" type="${t}" name="${n}" value="${esc(v || '')}"></div>`;
  return `<h4 style="margin:22px 0 6px">Branding</h4>
  <label class="l" style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="bb_on" id="bbon" ${br.on ? 'checked' : ''}> Use the customer’s branding instead of LimeOwl’s</label>
  <div class="hint">For a final report your contact hands up the chain. LimeOwl’s logo, colors and contact details come off, and any mention of LimeOwl in the text becomes “our team”. Always off until you tick it.</div>
  <div id="bbbox" ${br.on ? '' : 'hidden'} style="margin-top:8px">
  <div class="cols2">${inp('bb_org', 'Organization name', br.org)}<div><label class="l">Their logo</label><input class="f" type="file" id="bblogo" accept="image/*">${br.logoId ? '<span class="hint">Logo saved. Add another to replace it.</span>' : '<span class="hint">Colors are picked from it automatically.</span>'}</div></div>
  <div class="cols2">${inp('bb_p', 'Main color (header band)', br.primary, 'color')}${inp('bb_a', 'Accent color', br.accent, 'color')}</div>
  <h5 style="margin:14px 0 4px">Their point of contact for questions and further discussion</h5>
  <div class="cols2">${inp('bb_pn', 'Name', pc.name)}${inp('bb_pt', 'Title', pc.title)}</div>
  <div class="cols2">${inp('bb_pe', 'Email', pc.email, 'email')}${inp('bb_ph', 'Phone', pc.phone, 'tel')}</div>
  <div class="hint">Shown at the top and bottom of every page. The button at the end sends answers to this email (to yours if it’s blank).</div></div>`;
}
async function logoColors(blob) {
  const bmp = await createImageBitmap(blob); const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, 48, 48);
  const px = x.getImageData(0, 0, 48, 48).data, bins = new Map();
  for (let i = 0; i < px.length; i += 4) { if (px[i + 3] < 128) continue; const r = px[i], g = px[i + 1], b = px[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mn > 225) continue; const k = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4); const e = bins.get(k) || { n: 0, r: 0, g: 0, b: 0, sat: mx ? (mx - mn) / mx : 0, lum: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 }; e.n++; e.r += r; e.g += g; e.b += b; bins.set(k, e); }
  const all = [...bins.values()].map(e => ({ ...e, hex: '#' + [e.r, e.g, e.b].map(v => Math.round(v / e.n).toString(16).padStart(2, '0')).join('') })).sort((a, b) => b.n - a.n);
  const dark = all.find(e => e.lum < 0.35), acc = all.find(e => e.sat > 0.35 && e.lum > 0.2 && e !== dark) || all.find(e => e !== dark);
  return { primary: dark?.hex || '#1f2a44', accent: acc?.hex || '#f2b705' };
}
document.addEventListener('change', async e => {
  if (e.target.id === 'bbon') { $('#bbbox').hidden = !e.target.checked; return; }
  if (e.target.id !== 'bblogo') return; const f = e.target.files[0], b = readBriefForm(); if (!f || !b) return;
  const st = await storeFile(f, '', `Customer logo - ${b.brand?.org || b.client || 'client'} - ${f.name}`);
  let cols = {}; try { cols = await logoColors(f); } catch {}
  await put('briefings', { ...b, brand: { ...b.brand, logoId: st.id, ...cols } }); briefsView(); toast('Logo saved and colors picked from it: adjust them if needed');
});
const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return null; const n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), lumC = a => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
function applyBrandColors(br) { // keeps text readable whatever colors are chosen
  let p = hexRgb(br.primary) || [0.12, 0.16, 0.27], a = hexRgb(br.accent) || [0.95, 0.72, 0.02]; const K = [0, 0, 0], Wt = [1, 1, 1];
  if (lumC(p) > 0.3) p = mixC(p, K, 0.55); if (lumC(a) < 0.3) a = mixC(a, Wt, 0.4);
  Object.assign(C, { char: p, dark2: mixC(p, Wt, 0.12), light: mixC(p, Wt, 0.72), lime: a, green: lumC(a) > 0.3 ? mixC(a, K, 0.5) : a, pale: mixC(a, Wt, 0.9) });
}
let bsaveT; document.addEventListener('input', e => { if (!e.target.closest('#bform')) return; clearTimeout(bsaveT); bsaveT = setTimeout(async () => { const b = readBriefForm(); if (b) await put('briefings', b); }, 600); });
document.addEventListener('change', async e => { if (!e.target.closest('#bform')) return; const b = readBriefForm(); if (b) { await put('briefings', b); if (/^c?inc_/.test(e.target.name)) briefsView(); } });

$('#bgo').addEventListener('click', async () => {
  const request = $('#bgreq').value.trim(), client = $('#bgclient').value.trim(), st = $('#bgstatus');
  const rfiles = [...$('#bgfiles').files];
  if (!request && !rfiles.length) { st.textContent = 'Describe what the client needs, or add a requirements document.'; return; }
  if (!hasKey()) { st.textContent = 'Add your Claude API key in Settings to research a brief.'; return; }
  briefCtl = new AbortController(); $('#bgo').disabled = true; $('#bgstop').hidden = false; st.textContent = 'Researching your Bullpen and the market… this takes 1–3 minutes.';
  try {
    const data = await researchBrief({ client, request, steps: $('#bgsteps').value.trim(), max: Number($('#bgmax').value) || 6, outside: $('#bgout').checked, files: rfiles });
    const myTitle = $('#bgtitle').value.trim(); if (myTitle) data.title = myTitle; data.preparedFor = $('#bgfor').value.trim(); data.preparedBy = $('#bgby').value.trim();
    const b = await put('briefings', { id: uid('brief'), client, request, data, consent: { given: $('#bgconsent').checked, date: $('#bgmeet').value || new Date().toISOString().slice(0, 10) }, createdAt: now() });
    $('#bgconsent').checked = false; $('#bgmeet').value = ''; $('#bgtitle').value = ''; $('#bgfor').value = ''; $('#bgby').value = '';
    for (const f of rfiles) { const sf = await storeFile(f, '', `Requirements - ${client || 'client'} - ${f.name}`); b.reqFiles = [...(b.reqFiles || []), sf.id]; } if (rfiles.length) await put('briefings', b);
    $('#bgfiles').value = ''; $('#bgfilelist').textContent = '';
    S.briefOpen = b.id; $('#bgreq').value = ''; $('#bgsteps').value = ''; st.textContent = 'Draft ready below. Check it, then Create PDF.'; briefsView(); $('#beditor').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { st.textContent = e.name === 'AbortError' ? 'Stopped.' : e.message; }
  finally { $('#bgo').disabled = false; $('#bgstop').hidden = true; }
});
$('#bgstop').addEventListener('click', () => briefCtl?.abort());
$('#bgfiles').addEventListener('change', e => { $('#bgfilelist').textContent = [...e.target.files].map(f => f.name).join(', '); });
function newBriefFrom(q) { location.hash = 'briefs'; $('#bgreq').value = q; $('#bgclient').focus(); }

/* ---------- PDF ---------- */
let pdfLibReady = null;
const needPdfLib = () => pdfLibReady || (pdfLibReady = loadScript('pdf-lib.min.js'));
const C = { char: [0.227, 0.235, 0.247], lime: [0.651, 0.886, 0.180], ink: [0.114, 0.129, 0.141], mute: [0.373, 0.404, 0.361], rule: [0.851, 0.871, 0.827], pale: [0.957, 0.973, 0.925], green: [0.247, 0.424, 0.047], light: [0.765, 0.792, 0.745], white: [1, 1, 1], dark2: [0.29, 0.306, 0.325] };
const TILE = [[0.122, 0.306, 0.475], [0.702, 0.149, 0.118], [0.878, 0.541, 0], [0.078, 0.325, 0.176], [0.357, 0.247, 0.620], [0.0, 0.45, 0.55], [0.55, 0.30, 0.10], [0.20, 0.20, 0.20]];
const ICONS = { // 24-unit stroke icons
  plane: 'M2 16 L22 10 L19 8 L12 10 L7 4 L5 4 L8 11 L4 12 L2 10 L1 10 L2 14 Z M3 21 L21 21',
  controls: 'M12 3 L12 14 M6 21 L18 21 L16.5 16 L7.5 16 Z M9 16 L9 14 L15 14 L15 16',
  screen: 'M3 4 L21 4 L21 16 L3 16 Z M8 20 L16 20 M12 16 L12 20 M6 12 L9 9 L12 11 L17 7',
  cog: 'M12 8 A4 4 0 1 0 12.01 8 M12 2 L12 5 M12 19 L12 22 M2 12 L5 12 M19 12 L22 12 M5 5 L7 7 M17 17 L19 19 M19 5 L17 7 M7 17 L5 19',
  people: 'M8 11 A3 3 0 1 0 8.01 11 M2 20 C2 15 14 15 14 20 M16 11 A3 3 0 1 0 16.01 11 M15 15 C19 15 22 16 22 20',
  box: 'M3 7 L12 3 L21 7 L21 17 L12 21 L3 17 Z M3 7 L12 11 L21 7 M12 11 L12 21'
};
const iconFor = n => { n = n.toLowerCase(); return /control|haptic|motion|hardware|input|pedal|yoke/.test(n) ? 'controls' : /flight|air|aviation|integrat|cockpit/.test(n) ? 'plane' : /comput|visual|display|pc|graphic|image|screen|vr|xr/.test(n) ? 'screen' : /software|lms|content|engine|platform|data/.test(n) ? 'cog' : /service|train|instruct|support|people/.test(n) ? 'people' : 'box'; };
async function imgToPng(blob, size = 160) {
  const bmp = await createImageBitmap(blob); const k = Math.min(1, size / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/png'))).arrayBuffer());
}
async function buildBriefPdf(b) {
  const keep = JSON.parse(JSON.stringify(C)); const BR = b.brand?.on ? b.brand : null;
  try { if (BR) applyBrandColors(BR); return await buildBriefPdfInner(b, BR); } finally { Object.assign(C, keep); }
}
async function buildBriefPdfInner(b, BR) {
  await needPdfLib();
  const { PDFDocument, StandardFonts, rgb, PDFName, PDFString } = window.PDFLib;
  const d = b.data, cands = d.candidates.filter(c => c.include);
  const doc = await PDFDocument.create();
  doc.setTitle(d.title); doc.setAuthor(BR ? (BR.org || b.client || '') : 'LimeOwl Training Technologies, LLC'); doc.setProducer('LimeOwl Training Technologies, LLC (The Bullpen)'); doc.setSubject('Preliminary partner brief'); doc.setKeywords(['bullpen-brief:' + b.id, 'research: LimeOwl Training Technologies, LLC']); doc.setCreator('The Bullpen');
  const R = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
  const form = doc.getForm();
  const blogo = BR?.logoId && S.files.find(x => x.id === BR.logoId);
  let logo = null; if (blogo) { try { logo = await doc.embedPng(await imgToPng(blogo.blob, 700)); } catch {} }
  if (!logo && !BR) logo = await doc.embedJpg(new Uint8Array(await (await fetch('limeowl-logo.jpg')).arrayBuffer()));
  const W = 612, H = 792, M = 40, CW = W - 2 * M;
  let raw = false; const scrub = t => BR && !raw ? String(t ?? '').replace(/LimeOwl Training Technologies,? LLC/g, BR.org || 'our team').replace(/LimeOwl[’']s/g, 'our').replace(/LimeOwl/g, 'our team') : t;
  const poc = BR ? [[BR.poc?.name, BR.poc?.title].filter(Boolean).join(', '), BR.poc?.email, BR.poc?.phone].filter(Boolean).join(' · ') : '';
  const brandLogo = (p, x, top, mw, mh, right) => { if (!logo) return; const s = Math.min(mw / logo.width, mh / logo.height), w = logo.width * s, h = logo.height * s, lx = right ? x - w : x; p.drawRectangle({ x: lx - 7, y: H - top - h - 7, width: w + 14, height: h + 14, color: rgb(1, 1, 1) }); p.drawImage(logo, { x: lx, y: H - top - h, width: w, height: h }); };
  const col = a => rgb(a[0], a[1], a[2]);
  const okCache = new Map();
  const safe = (s, f = R) => [...String(scrub(s) || '')].map(ch => { const k = ch + (f === B ? 'b' : 'r'); if (!okCache.has(k)) { try { f.widthOfTextAtSize(ch, 10); okCache.set(k, true); } catch { okCache.set(k, false); } } return okCache.get(k) ? ch : ch === '\u2192' ? '->' : ch === '\u2264' ? '<=' : ch === '\u2265' ? '>=' : ''; }).join('');
  // rich wrap: segments [{t, f}] → lines of [{t, f, w}]
  function wrap(segs, size, maxW) {
    const words = []; for (const s of segs) for (const [i, w] of safe(s.t, s.f).split(/(\s+)/).entries()) if (w) words.push({ t: w, f: s.f });
    const lines = [[]]; let x = 0;
    for (const w of words) { const ww = w.f.widthOfTextAtSize(w.t, size); if (/^\s+$/.test(w.t)) { if (x > 0) { lines.at(-1).push({ ...w, t: ' ', w: w.f.widthOfTextAtSize(' ', size) }); x += w.f.widthOfTextAtSize(' ', size); } continue; }
      if (x + ww > maxW && x > 0) { const l = lines.at(-1); while (l.length && l.at(-1).t === ' ') { l.pop(); } lines.push([]); x = 0; }
      lines.at(-1).push({ ...w, w: ww }); x += ww; }
    return lines.filter(l => l.length);
  }
  let page, y, pages = [];
  const T = (p, s, x, top, size, f = R, c = C.ink) => p.drawText(safe(s, f), { x, y: H - top - size * 0.8, size, font: f, color: col(c) });
  const para = (p, segs, x, top, size, maxW, lh, c = C.ink) => { const ls = wrap(Array.isArray(segs) ? segs : [{ t: segs, f: R }], size, maxW); ls.forEach((l, i) => { let xx = x; for (const w of l) { p.drawText(w.t, { x: xx, y: H - top - i * lh - size * 0.8, size, font: w.f, color: col(c) }); xx += w.w; } }); return top + ls.length * lh; };
  const paraH = (segs, size, maxW, lh) => wrap(Array.isArray(segs) ? segs : [{ t: segs, f: R }], size, maxW).length * lh;
  const rect = (p, x, top, w, h, fill, opts = {}) => p.drawRectangle({ x, y: H - top - h, width: w, height: h, color: fill ? col(fill) : undefined, borderColor: opts.border ? col(opts.border) : undefined, borderWidth: opts.bw || 0, opacity: opts.op });
  const round = (p, x, top, w, h, r, fill, border, bw = 0.8) => { const path = `M${r} 0 H${w - r} A${r} ${r} 0 0 1 ${w} ${r} V${h - r} A${r} ${r} 0 0 1 ${w - r} ${h} H${r} A${r} ${r} 0 0 1 0 ${h - r} V${r} A${r} ${r} 0 0 1 ${r} 0 Z`; p.drawSvgPath(path, { x, y: H - top, color: fill ? col(fill) : undefined, borderColor: border ? col(border) : undefined, borderWidth: border ? bw : 0 }); };
  const icon = (p, name, x, top, s, c) => p.drawSvgPath(ICONS[name], { x, y: H - top, scale: s / 24, borderColor: col(c), borderWidth: 1.6 * 24 / s * (s / 24), color: undefined });
  const field = (p, name, x, top, w, h, multi) => { const tf = form.createTextField(name); if (multi) tf.enableMultiline(); tf.addToPage(p, { x, y: H - top - h, width: w, height: h, borderColor: col(C.rule), borderWidth: 1, backgroundColor: col(C.white), font: R }); tf.setFontSize(multi ? 9.5 : 10); return tf; };
  const tiles = new Map();
  async function tile(p, c, x, top, s) {
    const ci = cands.indexOf(c);
    const m = c.companyId && byId(c.companyId), lf = m?.logoId && S.files.find(f => f.id === m.logoId);
    if (lf) { try { if (!tiles.has(lf.id)) tiles.set(lf.id, await doc.embedPng(await imgToPng(lf.blob))); const im = tiles.get(lf.id); round(p, x, top, s, s, s * 0.2, C.white, C.rule); const k = Math.min((s - 4) / im.width, (s - 4) / im.height); p.drawImage(im, { x: x + (s - im.width * k) / 2, y: H - top - s + (s - im.height * k) / 2, width: im.width * k, height: im.height * k }); return; } catch {} }
    const tc = TILE[(ci >= 0 ? ci : c.name.length) % TILE.length];
    round(p, x, top, s, s, s * 0.2, tc); const ini = c.name.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(w => w && !/^(inc|llc|ltd|the|of|and|co|corp)$/i.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
    const fs = s * 0.36, tw = B.widthOfTextAtSize(ini, fs); T(p, ini, x + (s - tw) / 2, top + (s - fs) / 2 + fs * 0.06, fs, B, C.white);
  }
  const owner = [S.settings.ownerName, S.settings.ownerEmail, S.settings.ownerPhone].filter(Boolean).join(' · ');
  function slimPage() {
    page = doc.addPage([W, H]); pages.push(page);
    rect(page, 0, 0, W, 62, C.char); if (BR) brandLogo(page, M + 7, 14, 120, 34, false); else page.drawImage(logo, { x: M, y: H - 58, width: 58, height: 58 * logo.height / logo.width });
    const t = safe(d.title, R); const tw = Math.min(R.widthOfTextAtSize(t, 8.5), 330); para(page, [{ t: d.title + ' · preliminary partner brief', f: R }], W - M - 330, 27, 8.5, 330, 11, C.light);
    rect(page, 0, 62, W, 4, C.lime); y = 86;
  }
  const bottom = H - 50;
  function ensure(h) { if (y + h > bottom) slimPage(); }

  /* page 1 */
  page = doc.addPage([W, H]); pages.push(page);
  const titleH = paraH([{ t: d.title, f: B }], 24, CW - 175, 26.5);
  const pLines = [d.preparedFor ? `Prepared for ${d.preparedFor}` : `Prepared for ${b.client || 'you'}`, d.preparedBy ? `Prepared by ${d.preparedBy}` : ''].filter(Boolean), tOff = (pLines.length - 1) * 13;
  const headH = Math.max(168, 92 + tOff + titleH + 22) + (poc ? 16 : 0);
  rect(page, 0, 0, W, headH, C.char);
  if (BR) { if (logo) { const s = Math.min(150 / logo.width, (headH - 70) / logo.height); brandLogo(page, W - M - 7, (headH - logo.height * s) / 2, 150, headH - 70, true); } if (poc) T(page, 'Point of contact: ' + poc, M, headH - 22, 8, R, C.light); }
  else { const lw = 150, lh = lw * logo.height / logo.width; page.drawImage(logo, { x: W - M - lw, y: H - (headH - lh) / 2 - lh, width: lw, height: lh }); }
  const pill = 'PRELIMINARY PARTNER BRIEF', pw = B.widthOfTextAtSize(pill, 7.5) + 18; round(page, M, 30, pw, 17, 8.5, null, C.lime, 1.1); T(page, pill, M + 9, 35, 7.5, B, C.lime);
  const pDate = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const fitW = (t, size, w) => { t = String(t); while (t.length > 8 && R.widthOfTextAtSize(safe(t, R), size) > w) t = t.slice(0, -2); return t; };
  pLines.forEach((l, i) => T(page, fitW(i === pLines.length - 1 ? `${l} · ${pDate}` : l, 9, CW - 175), M, 58 + i * 13, 9, R, C.light));
  para(page, [{ t: d.title, f: B }], M, 80 + tOff, 24, CW - 175, 26.5, C.white);
  if (b.consent?.given) { const md = b.consent.date ? new Date(b.consent.date + 'T12:00:00') : new Date(); T(page, `Based on our meeting of ${md.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}, recorded with your consent.`, M, 80 + tOff + titleH + 8, 7.5, R, C.light); }
  rect(page, 0, headH, W, 4.5, C.lime); y = headH + 4.5;
  const stats = [[String(d.screened), 'companies screened', C.ink], [String(cands.length), 'on the shortlist', C.green], [String(d.layers.length || 1), 'capability areas', C.ink], ['RFQs next', 'pricing follows your input', C.ink]];
  stats.forEach(([n, l, c], i) => { const x = i * W / 4; if (i) rect(page, x, y, 0.8, 48, C.rule); T(page, n, (i ? x + 14 : M), y + 10, i === 3 ? 15 : 21, B, c); T(page, l, (i ? x + 14 : M), y + 34, 8, R, C.mute); });
  y += 48; rect(page, 0, y, W, 0.8, C.rule); y += 18;
  // background
  const lcw = 200, rcx = M + lcw + 22, rcw = CW - lcw - 22;
  T(page, 'The requirement', M, y, 12, B); let ly = para(page, d.requirement, M, y + 18, 9, lcw, 12.5);
  T(page, 'The landscape in brief', rcx + 12, y, 12, B); let ry = y + 18;
  for (const x of d.landscape) { T(page, '\u2022', rcx + 12, ry, 9, B); ry = para(page, [{ t: x.lead ? x.lead + (/^[a-z]/.test(x.text) ? ': ' : '. ') : '', f: B }, { t: x.text, f: R }], rcx + 22, ry, 9, rcw - 22, 12.5) + 4; }
  rect(page, rcx, y, 2.5, Math.max(ry, ly) - y, C.lime);
  y = Math.max(ly, ry) + 16;
  // solution map
  T(page, 'How the solution comes together', M, y, 14, B); y += 24;
  const fills = [C.char, C.dark2, C.lime, C.green];
  for (const [i, L] of d.layers.entries()) {
    const inL = cands.filter(c => c.layer === L.name);
    const chips = inL.map(c => ({ c, w: Math.min(B.widthOfTextAtSize(safe(c.name, B), 8.5) + 38, CW - 140 - 24) }));
    let cx = 0, rows = 1; for (const ch of chips) { if (cx + ch.w > CW - 140 - 20 && cx > 0) { rows++; cx = 0; } cx += ch.w + 8; }
    const lbH = paraH(L.detail, 8, 84, 10) + 16;
    const rh = Math.max(42, rows * 32 + 10, lbH + 12);
    ensure(rh + 6);
    round(page, M, y, CW, rh, 7, C.white, C.rule);
    const fc = fills[i % fills.length], dark = fc !== C.lime;
    page.drawSvgPath(`M7 0 H140 V${rh} H7 A7 7 0 0 1 0 ${rh - 7} V7 A7 7 0 0 1 7 0 Z`, { x: M, y: H - y, color: col(fc) });
    icon(page, iconFor(L.name), M + 10, y + (rh - 20) / 2, 20, dark ? C.lime : C.ink);
    const ny = y + (rh - lbH) / 2 + 2; T(page, L.name, M + 38, ny, 9.5, B, dark ? C.white : C.ink); para(page, L.detail, M + 38, ny + 13, 8, 96, 10, dark ? C.light : C.char);
    cx = 0; let cy = y + (rh - (rows * 32 - 8)) / 2;
    if (!chips.length) { const pt = 'Partner selection pending', pw2 = B.widthOfTextAtSize(pt, 8.5) + 30; round(page, M + 152, cy, pw2, 24, 6, C.pale, C.rule); page.drawCircle({ x: M + 152 + 12, y: H - cy - 12, size: 4, borderColor: col(C.mute), borderWidth: 1.2 }); page.drawLine({ start: { x: M + 164, y: H - cy - 12 }, end: { x: M + 164, y: H - cy - 9.5 }, thickness: 1, color: col(C.mute) }); T(page, pt, M + 152 + 22, cy + 8, 8.5, B, C.mute); }
    for (const ch of chips) { if (cx + ch.w > CW - 140 - 20 && cx > 0) { cx = 0; cy += 32; } const x0 = M + 152 + cx; round(page, x0, cy, ch.w, 24, 6, C.white, C.rule); await tile(page, ch.c, x0 + 3, cy + 3, 18); T(page, ch.c.name, x0 + 27, cy + 8, 8.5, B); cx += ch.w + 8; }
    y += rh + 6;
  }
  y += 10;
  // things to plan for (lessons learned)
  if ((d.gotchas || []).length) {
    const gh = 40 + d.gotchas.reduce((a, g) => a + paraH(g, 9.5, CW - 56, 12.5) + 6, 0);
    ensure(gh + 10);
    round(page, M, y, CW, gh, 9, C.char);
    T(page, 'Things to plan for', M + 16, y + 13, 13, B, C.white); T(page, 'From our experience on similar projects', M + 150, y + 16, 8.5, R, C.light);
    let gy = y + 36;
    for (const g of d.gotchas) { page.drawSvgPath('M1 6 L5 10 L13 2', { x: M + 18, y: H - gy - 1, borderColor: col(C.lime), borderWidth: 2 }); gy = para(page, g, M + 40, gy, 9.5, CW - 56, 12.5, C.white) + 6; }
    y += gh + 12;
  }
  // questions with answer boxes
  const qs = d.questions.length ? d.questions : ['Do you already prefer, or have experience with, any of these companies?', 'Anything we should know before we contact vendors?'];
  const qh = 34 + qs.reduce((a, q) => a + paraH([{ t: q, f: B }], 9.5, CW - 60, 12.5) + 44, 0);
  ensure(qh);
  round(page, M, y, CW, qh, 9, C.pale); T(page, qs.length === 2 ? 'Two quick questions for you' : 'Quick questions for you', M + 16, y + 14, 13, B);
  let qy = y + 36;
  for (const [i, q] of qs.entries()) {
    page.drawCircle({ x: M + 26, y: H - qy - 8, size: 9, color: col(C.char) }); const n = String(i + 1); T(page, n, M + 26 - B.widthOfTextAtSize(n, 9.5) / 2, qy + 3.5, 9.5, B, C.lime);
    qy = para(page, [{ t: q, f: B }], M + 44, qy + 2, 9.5, CW - 60, 12.5) + 4;
    field(page, `answer_${i + 1}`, M + 44, qy, CW - 60, 30, true); qy += 38;
  }
  y += qh + 14;

  /* candidates */
  slimPage();
  T(page, 'The candidates', M, y, 17, B); const hint = 'Choose one answer per company and add any notes'; T(page, hint, W - M - R.widthOfTextAtSize(hint, 8.5), y + 6, 8.5, R, C.mute); y += 28;
  const opts = [['prefer', 'We prefer them'], ['worked', 'Worked with them'], ['new', 'New to us'], ['skip', 'Not for us']];
  for (const [i, c] of cands.entries()) {
    const tx = M + 54, tw = CW - 54 - 122;
    const head = [{ t: c.name, f: B }];
    const wh = paraH(c.what, 9, tw, 12), sh = c.standout ? paraH([{ t: c.standout, f: B }], 8.5, tw, 11) + 2 : 0;
    const ch = Math.max(16 + 14 + wh + sh + 6, 16 + opts.length * 14) + 34;
    ensure(ch + 8);
    round(page, M, y, CW, ch, 8, C.white, C.rule);
    await tile(page, c, M + 12, y + 12, 32);
    T(page, c.name, tx, y + 12, 11.5, B); let px = tx + B.widthOfTextAtSize(safe(c.name, B), 11.5) + 8;
    const tag = c.layer + (c.lead ? ' · likely lead' : ''); const tgw = B.widthOfTextAtSize(safe(tag, B), 7) + 12;
    if (px + tgw < tx + tw) { round(page, px, y + 12, tgw, 12, 6, c.lead ? C.char : C.dark2); T(page, tag, px + 6, y + 14.5, 7, B, c.lead ? C.lime : C.white); px += tgw + 6; }
    if (c.location && px + R.widthOfTextAtSize(safe(c.location), 8.5) < tx + tw) T(page, c.location, px, y + 13.5, 8.5, R, C.mute);
    let cy = para(page, c.what, tx, y + 30, 9, tw, 12);
    if (c.standout) para(page, [{ t: c.standout, f: B }], tx, cy + 2, 8.5, tw, 11, C.green);
    const rg = form.createRadioGroup(`choice_${i + 1}`);
    opts.forEach(([v, l], k) => { const oy = y + 12 + k * 14; rg.addOptionToPage(v, page, { x: W - M - 116, y: H - oy - 10, width: 10, height: 10, borderColor: col(C.char), borderWidth: 1, backgroundColor: col(C.white) }); T(page, l, W - M - 101, oy + 1.5, 8.5); });
    T(page, 'Notes:', tx, y + ch - 25, 8, B, C.mute); field(page, `note_${i + 1}`, tx + 30, y + ch - 29, CW - 54 - 42, 20, false);
    y += ch + 8;
  }
  // anyone else + next steps + notes + return
  ensure(52); T(page, 'Anyone else you would like us to consider?', M, y + 4, 9.5, B); field(page, 'others', M, y + 20, CW, 26, true); y += 58;
  if (d.steps) { const sh = paraH(d.steps, 9.5, CW - 32, 13) + 40; ensure(sh); round(page, M, y, CW, sh, 9, C.char); T(page, 'What happens next', M + 16, y + 13, 12.5, B, C.white); para(page, d.steps, M + 16, y + 32, 9.5, CW - 32, 13, C.light); y += sh + 12; }
  ensure(190);
  round(page, M, y, CW, 182, 10, C.pale);
  T(page, 'Your notes for LimeOwl', M + 16, y + 14, 13, B); field(page, 'notes', M + 16, y + 34, CW - 32, 76, true);
  const to = String((BR && BR.poc?.email) || S.settings.ownerEmail || '').replace(/["'\\\s<>]/g, ''), subj = `Re: ${d.title}`.replace(/["\\]/g, '');
  const btn = form.createButton('return_to_limeowl');
  btn.addToPage(BR ? (BR.poc?.email && BR.poc?.name ? `Send to ${String(BR.poc.name).split(' ')[0]}` : 'Send your answers') : 'Return to LimeOwl', page, { x: M + 16, y: H - (y + 122) - 30, width: 180, height: 30, textColor: col(C.ink), backgroundColor: col(C.lime), borderColor: col(C.lime), borderWidth: 1, font: B });
  btn.setFontSize(12);
  const js = `try { this.mailDoc({bUI: true, cTo: "${to}", cSubject: "${subj}", cMsg: "Here is the brief with our choices and notes."}); } catch (e) { try { this.submitForm({cURL: "mailto:${to}?subject=${encodeURIComponent(subj)}", cSubmitAs: "PDF"}); } catch (e2) { app.alert("Please save this PDF and reply to the email it came with, attaching it."); } }`;
  const act = doc.context.obj({ Type: 'Action', S: 'JavaScript', JS: PDFString.of(js) });
  for (const w of btn.acroField.getWidgets()) w.dict.set(PDFName.of('A'), act);
  para(page, `Tap the button to email this brief back to ${to || 'LimeOwl'} with your answers. If it does nothing in your PDF app, save the file and reply to our email with it attached. Works in the free Adobe Acrobat Reader.`, M + 208, y + 122, 8.5, CW - 208 - 16, 11, C.mute);
  y += 190;
  // addendum: also considered
  const alsoC = [...(d.considered || []).filter(c => c.include && c.reason), ...d.candidates.filter(c => !c.include && c.why).map(c => ({ companyId: c.companyId, name: c.name, reason: c.why }))];
  if (alsoC.length) {
    slimPage();
    T(page, 'Addendum: also considered', M, y, 17, B); y += 26;
    y = para(page, 'We looked at these companies as well. They did not make the shortlist for this requirement, for the reasons below. Tick any you would like us to reconsider and tell us why, for example an existing contract or a past project with them.', M, y, 9.5, CW, 13, C.mute) + 12;
    for (const [k, c] of alsoC.entries()) {
      const rh = Math.max(36, paraH(c.reason, 9, CW - 46 - 120, 12) + 24) + 26;
      ensure(rh + 6);
      rect(page, M, y + rh + 3, CW, 0.6, C.rule);
      await tile(page, { ...c, name: c.name }, M, y + 4, 26);
      T(page, c.name, M + 38, y + 4, 10.5, B); para(page, c.reason, M + 38, y + 19, 9, CW - 46 - 120, 12, C.ink);
      const cb = form.createCheckBox(`reconsider_${k + 1}`); cb.addToPage(page, { x: W - M - 108, y: H - y - 16, width: 11, height: 11, borderColor: col(C.char), borderWidth: 1, backgroundColor: col(C.white) });
      T(page, 'Please reconsider', W - M - 92, y + 6, 8.5);
      T(page, 'If so, why?', M + 38, y + rh - 20, 8, B, C.mute); field(page, `reconsider_note_${k + 1}`, M + 92, y + rh - 24, CW - 92, 20, false);
      y += rh + 8;
    }
  }
  { // discreet record of LimeOwl's research and the sources behind it (kept even in customer branding)
    const seen = new Set(), srcs = [];
    const addS = (t, u) => { u = safeUrl(u); if (!u || seen.has(u)) return; seen.add(u); let tt = String(t || u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]); if (tt.length > 50) tt = tt.slice(0, 48) + '…'; srcs.push({ t: safe(tt, R), u }); };
    for (const x of d.sources || []) addS(x.title, x.url);
    for (const c of d.candidates.filter(c => c.include)) { const m = c.companyId && byId(c.companyId); addS(c.name, c.source || c.website || m?.website || m?.dossier?.website); }
    const fs = 6.5, lh2 = 9, lab = BR ? 'Research and vendor analysis: LimeOwl Training Technologies, LLC.' : 'Research and vendor analysis: LimeOwl Training Technologies, LLC.', lab2 = srcs.length ? '  Sources:' : '';
    raw = true; const pos = []; let x = M + R.widthOfTextAtSize(safe(lab + lab2, R), fs) + 4, line = 0;
    for (const sx of srcs.slice(0, 16)) { const w = R.widthOfTextAtSize(sx.t, fs); if (x + w > M + CW) { line++; x = M; } pos.push({ ...sx, x, line, w }); x += w + R.widthOfTextAtSize(' · ', fs); }
    const need = (line + 1) * lh2 + 14; if (y + need > bottom) slimPage(); const top = Math.max(y + 10, bottom - need + 14);
    rect(page, M, top - 6, 60, 0.5, C.rule); T(page, lab + lab2, M, top, fs, R, C.mute);
    pos.forEach((p, i) => { const ty = top + p.line * lh2; T(page, p.t, p.x, ty, fs, R, C.mute); const a = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [p.x, H - ty - lh2, p.x + p.w, H - ty + 1], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(p.u) } })); page.node.addAnnot(a); if (pos[i + 1]?.line === p.line) T(page, ' · ', p.x + p.w, ty, fs, R, C.mute); });
    raw = false;
  }
  b._also = alsoC.map(c => ({ name: c.name, companyId: c.companyId }));
  { const orp = d.oshaReportId && (S.meta.oshaReports || []).find(x => x.id === d.oshaReportId);
    if (orp) { try { const src = await PDFDocument.load(await buildOshaReportPdf({ ...orp, client: orp.client || d.preparedFor || b.client }, BR)); for (const pg of await doc.copyPages(src, src.getPageIndices())) { doc.addPage(pg); pages.push(pg); } } catch {} } }
  form.updateFieldAppearances(R);
  // footers
  pages.forEach((p, i) => { rect(p, M, H - 34, CW, 0.6, C.rule); const left = (BR ? [BR.org || b.client, poc && 'Questions: ' + poc] : ['LimeOwl Training Technologies, LLC', owner]).filter(Boolean).join(' · ') + ' · No pricing in this brief'; para(p, left, M, H - 28, 7.5, CW - 70, 10, C.mute); const r = `Page ${i + 1} of ${pages.length}`; T(p, r, W - M - R.widthOfTextAtSize(r, 7.5), H - 28, 7.5, R, C.mute); });
  return await doc.save();
}
async function makePdf(b) {
  if (!S.settings.ownerEmail) { toast('Add your email in Settings first: the Return button sends replies there.'); location.hash = 'settings'; return; }
  if (!b.data.candidates.some(c => c.include)) { toast('Include at least one candidate.'); return; }
  toast('Building the PDF…');
  const bytes = await buildBriefPdf(b);
  const name = `${(b.client ? b.client + ' - ' : '') + b.data.title}`.replace(/[^\w\- .]+/g, '').slice(0, 80).trim() + '.pdf';
  const f = { id: 'pdf-' + b.id, name, type: 'application/pdf', size: bytes.length, at: now(), blob: new Blob([bytes], { type: 'application/pdf' }), companyId: '' };
  S.files = S.files.filter(x => x.id !== f.id); S.files.push(f);
  await put('briefings', { ...b, also: b._also, _also: undefined, sentAt: now() });
  viewFile(f.id); briefsView();
}

/* reading a returned brief */
$('#bimport').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    await needPdfLib(); const { PDFDocument } = window.PDFLib;
    const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
    const kw = String(doc.getKeywords() || ''), id = (kw.match(/bullpen-brief:([\w-]+)/) || [])[1];
    const b = S.briefings.find(x => x.id === id) || S.briefings.find(x => x.data.title === doc.getTitle());
    if (!b) { toast('That PDF isn’t a brief made in this Bullpen.'); return; }
    const form = doc.getForm(), get = n => { try { return form.getTextField(n).getText() || ''; } catch { return ''; } };
    const label = { prefer: 'Prefers them', worked: 'Has worked with them', new: 'New to them', skip: 'Not for them' };
    const cands = b.data.candidates.filter(c => c.include);
    const r = { at: now(), candidates: cands.map((c, i) => { let v = ''; try { const g = form.getRadioGroup(`choice_${i + 1}`); try { v = String(g.getSelected() || ''); } catch {} if (!v) { const raw = g.acroField.dict.get(window.PDFLib.PDFName.of('V')); if (raw) v = (raw.decodeText ? raw.decodeText() : raw.toString()).replace(/^\//, ''); } if (!v || v === 'Off') { v = ''; g.acroField.getWidgets().forEach((w, k) => { const as = w.getAppearanceState && w.getAppearanceState(); if (as && as.toString() !== '/Off') v = String(k); }); } } catch {} if (/^\d$/.test(v)) v = ['prefer', 'worked', 'new', 'skip'][+v] || ''; return { pref: label[v] || '', note: get(`note_${i + 1}`).trim() }; }),
      reconsider: (b.also || []).map((c, k) => ({ name: c.name, companyId: c.companyId, note: get(`reconsider_note_${k + 1}`).trim(), on: (() => { try { const fld = form.getField(`reconsider_${k + 1}`); try { if (fld.isChecked && fld.isChecked()) return true; } catch {} const v = fld.acroField.dict.get(window.PDFLib.PDFName.of('V')); const vs = v ? String(v.decodeText ? v.decodeText() : v.toString()).replace(/^\(|\)$/g, '').replace(/\\057/g, '/') : ''; if (vs && !/^\/?Off$/.test(vs)) return true; return fld.acroField.getWidgets().some(w => { const a = w.getAppearanceState && w.getAppearanceState(); return a && String(a) !== '/Off'; }); } catch { return false; } })() })).filter(x => x.on || x.note).map(({ on, ...x }) => x),
      answers: [get('answer_1').trim(), get('answer_2').trim()], others: get('others').trim(), notes: get('notes').trim() };
    for (const [i, c] of cands.entries()) { const x = r.candidates[i], m = c.companyId && byId(c.companyId); if (m && (x.pref || x.note)) await put('companies', { ...m, notes: [...(m.notes || []), { at: now(), text: `${b.client || 'Client'} (brief “${b.data.title}”): ${[x.pref, x.note].filter(Boolean).join('. ')}` }], updatedAt: now() }); }
    for (const c of b.also || []) { const m = c.companyId && byId(c.companyId); const x = r.reconsider.find(z => z.name === c.name); if (m && x) await put('companies', { ...m, notes: [...(m.notes || []), { at: now(), text: `${b.client || 'Client'} asked us to reconsider them (brief “${b.data.title}”)${x.note ? ': ' + x.note : '.'}` }], updatedAt: now() }); }
    await put('briefings', { ...b, response: r });
    S.briefOpen = b.id; location.hash = 'briefs'; briefsView(); toast('Reply read and saved to the Bullpen');
  } catch (err) { toast('Couldn’t read that PDF: ' + err.message); }
});

/* ---------- projects & lessons learned ---------- */
const LCAT = ['Vendor', 'Technical', 'Integration', 'Schedule', 'Contract & purchasing', 'Customer', 'Other'];
function lessonsJson(limit = 60000) {
  const rows = S.projects.flatMap(p => (p.lessons || []).filter(l => l.text).map(l => ({ project: p.name, client: p.client, period: p.period, tags: p.tags, vendors: (p.companyIds || []).map(id => byId(id)?.name).filter(Boolean), category: l.category, company: byId(l.companyId)?.name || '', lesson: l.text })));
  return JSON.stringify(rows).slice(0, limit);
}
function lessonsFor(cid) { return S.projects.flatMap(p => (p.lessons || []).filter(l => l.text && (l.companyId === cid)).map(l => ({ ...l, project: p }))); }
function projectsOf(cid) { return S.projects.filter(p => (p.companyIds || []).includes(cid)); }
function projectsView() {
  const list = S.projects.slice().sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)));
  const q = String(S.projq || '').toLowerCase().trim();
  const shown = list.filter(p => !q || [p.name, p.client, p.summary, (p.tags || []).join(' '), (p.lessons || []).map(l => l.text).join(' '), (p.companyIds || []).map(id => byId(id)?.name).join(' ')].join(' ').toLowerCase().includes(q));
  $('#projcount').textContent = `${S.projects.length} projects · ${S.projects.reduce((a, p) => a + (p.lessons || []).filter(l => l.text).length, 0)} lessons`;
  $('#plist').innerHTML = shown.map(p => `<button class="ccard" data-act="projopen" data-id="${esc(p.id)}"><h3>${esc(p.name || 'Untitled project')}</h3><span class="hint">${esc([p.client, p.period].filter(Boolean).join(' · '))}</span><span style="font-size:14px">${esc(String(p.summary || '').slice(0, 120))}</span><span class="hint" style="margin-top:auto">${(p.lessons || []).filter(l => l.text).length} lessons · ${(p.companyIds || []).length} vendors</span></button>`).join('') || `<div class="empty" style="grid-column:1/-1"><h3>No projects yet.</h3><p>Add a past project and what you learned. Lessons flow into vendor profiles and client briefs.</p></div>`;
  const p = S.projOpen && S.projects.find(x => x.id === S.projOpen);
  $('#peditor').hidden = !p; $('#peditor').innerHTML = p ? projEditorHtml(p) : '';
}
function projEditorHtml(p) {
  const vend = (p.companyIds || []).map(id => byId(id)).filter(Boolean);
  return `<div class="panel" style="margin:18px 0"><div class="bar"><h3>${esc(p.name || 'New project')}</h3><button class="btn ghost sm" data-act="projclose">Done</button></div>
  <form id="projform" data-id="${esc(p.id)}">
  <div class="cols2"><div><label class="l">Project name</label><input class="f" name="name" value="${esc(p.name)}" placeholder="e.g. Ridgeway AATD trainers"></div><div><label class="l">Client</label><input class="f" name="client" value="${esc(p.client)}"></div></div>
  <div class="cols2"><div><label class="l">When</label><input class="f" name="period" value="${esc(p.period)}" placeholder="e.g. Mar–Sep 2026"></div><div><label class="l">Tags (comma separated)</label><input class="f" name="tags" value="${esc((p.tags || []).join(', '))}" placeholder="flight sim, VR, OSHA"></div></div>
  <label class="l">What the project was</label><textarea class="f" name="summary">${esc(p.summary)}</textarea>
  <label class="l">Vendors involved</label>
  <div class="chips">${vend.map(c => `<span class="chip on">${esc(c.name)} <button type="button" class="btn ghost sm" style="min-height:24px;padding:0 6px;border:0" data-act="projrmv" data-id="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">✕</button></span>`).join('') || '<span class="hint">None yet.</span>'}</div>
  <div class="sacts"><input class="f" id="projvend" list="projvendlist" placeholder="Add a Bullpen company or agency" style="max-width:340px"><datalist id="projvendlist">${S.companies.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist><button class="btn ghost sm" type="button" data-act="projaddv">Add</button></div>
  <h4 style="margin:22px 0 6px">Lessons learned</h4>
  <p class="hint">One lesson per box. Link it to a vendor when it’s about them; it then shows on their profile and in briefs that include them.</p>
  ${(p.lessons || []).map((l, i) => `<div class="draft" style="margin-top:8px;${l.fresh ? '' : 'border-left-color:var(--rule)'}">${l.fresh ? '<span class="merge">New from your files: check it</span>' : ''}
    <div class="g"><div><label class="l">Type</label><select class="f" name="lcat_${i}">${LCAT.map(c => `<option ${c === l.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
    <div><label class="l">About a vendor?</label><select class="f" name="lco_${i}"><option value="">General</option>${vend.concat(l.companyId && !vend.some(v => v.id === l.companyId) && byId(l.companyId) ? [byId(l.companyId)] : []).map(c => `<option value="${esc(c.id)}" ${c.id === l.companyId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div></div>
    <label class="l">Lesson</label><textarea class="f" name="ltext_${i}" style="min-height:64px" placeholder="e.g. Control-loading hardware took 14 weeks, not the quoted 8. Get lead times in writing.">${esc(l.text)}</textarea>
    <div class="sacts"><button class="btn ghost sm" type="button" data-act="projrml" data-id="${i}">Remove lesson</button></div></div>`).join('')}
  <div class="sacts"><button class="btn sm" type="button" data-act="projaddl">+ Add a lesson</button></div>
  </form>
  <h4 style="margin:22px 0 6px">Project files</h4>
  ${fileCards(p.fileIds || [])}
  <label class="drop" style="padding:14px">Add after-action reports, notes, emails or meeting summaries<input type="file" id="projfiles" multiple accept=".pdf,.docx,.txt,.md,.vtt,.srt,application/pdf,text/*,image/*"></label>
  <div class="sacts"><button class="btn lime" type="button" data-act="projextract" ${(p.fileIds || []).length ? '' : 'disabled'}>Pull lessons from these files</button><span class="hint" id="projstatus"></span></div>
  <div class="sacts" style="margin-top:20px">${S.confirm === p.id ? `<span>Delete this project and its lessons?</span><button class="btn warn sm" data-act="projdelyes">Delete</button><button class="btn ghost sm" data-act="projdelno">Keep</button>` : `<button class="btn ghost sm" data-act="projdel">Delete project</button>`}</div></div>`;
}
function readProjForm() {
  const f = $('#projform'); if (!f) return null; const p = S.projects.find(x => x.id === f.dataset.id); if (!p) return null;
  const o = Object.fromEntries([...new FormData(f).entries()].map(([k, v]) => [k, String(v)]));
  return { ...p, name: o.name.trim(), client: o.client.trim(), period: o.period.trim(), summary: o.summary.trim(), tags: splitTags(o.tags), updatedAt: now(),
    lessons: (p.lessons || []).map((l, i) => ({ ...l, category: o[`lcat_${i}`] ?? l.category, companyId: o[`lco_${i}`] ?? l.companyId, text: (o[`ltext_${i}`] ?? l.text).trim(), fresh: l.fresh && (o[`ltext_${i}`] ?? l.text) === l.text })) };
}
let projT; document.addEventListener('input', e => { if (!e.target.closest('#projform') || e.target.id === 'projvend') return; clearTimeout(projT); projT = setTimeout(async () => { const p = readProjForm(); if (p) await put('projects', p); }, 600); });
document.addEventListener('change', async e => {
  if (e.target.closest('#projform') && e.target.id !== 'projvend') { const p = readProjForm(); if (p) await put('projects', p); return; }
  if (e.target.id === 'projfiles') { const p = readProjForm() || S.projects.find(x => x.id === S.projOpen); if (!p) return; const ids = [...(p.fileIds || [])]; for (const f of e.target.files) ids.push((await storeFile(f, '', `Project - ${p.name || 'untitled'} - ${f.name}`)).id); await put('projects', { ...p, fileIds: ids, updatedAt: now() }); projectsView(); toast('Files added'); }
});
async function extractLessons(p) {
  const files = (p.fileIds || []).map(id => S.files.find(f => f.id === id)).filter(Boolean).map(f => new File([f.blob], f.name.replace(/^Project - .*? - /, ''), { type: f.type }));
  const docs = await reqBlocks(files);
  const prompt = `These documents are from a past project of LimeOwl Training Technologies (a one-person training-technology broker). Project: ${JSON.stringify({ name: p.name, client: p.client, period: p.period, summary: p.summary })}.
Pull out the practical lessons learned that would help on future projects: vendor performance and reliability, lead times, integration problems, technical surprises, contract and purchasing issues, customer expectations, anything that was a "gotcha". Each lesson: one or two specific, actionable sentences, based only on what the documents say.
Also fill in any project details the documents make clear, and list the vendors involved.
Bullpen members (use exact names when they match): ${JSON.stringify(S.companies.map(c => c.name).slice(0, 500))}
Reply with only JSON: {"summary":"","client":"","period":"","tags":[""],"vendors":[""],"lessons":[{"category":"${LCAT.join('|')}","company":"vendor name or empty","text":""}]}`;
  const out = parseJSON(textOf(await claude({ messages: [{ role: 'user', content: [...docs, { type: 'text', text: prompt }] }], max_tokens: 6000 })));
  if (!out || !Array.isArray(out.lessons)) throw new Error('Claude’s answer could not be read.');
  const cur = readProjForm() || S.projects.find(x => x.id === p.id);
  const vids = new Set(cur.companyIds || []); for (const n of out.vendors || []) { const m = findCompany(n); if (m) vids.add(m.id); }
  const have = new Set((cur.lessons || []).map(l => norm(l.text)));
  const add = out.lessons.filter(l => l?.text && !have.has(norm(l.text))).map(l => { const m = l.company && findCompany(l.company); if (m) vids.add(m.id); return { id: uid('lesson'), category: LCAT.includes(l.category) ? l.category : 'Other', companyId: m?.id || '', text: String(l.text), fresh: true, at: now() }; });
  await put('projects', { ...cur, summary: cur.summary || String(out.summary || ''), client: cur.client || String(out.client || ''), period: cur.period || String(out.period || ''), tags: cur.tags?.length ? cur.tags : (Array.isArray(out.tags) ? out.tags.map(String).slice(0, 10) : []), companyIds: [...vids], lessons: [...(cur.lessons || []).filter(l => l.text), ...add], updatedAt: now() });
  return add.length;
}
$('#projnew').addEventListener('click', async () => { const p = await put('projects', { id: uid('project'), name: '', client: '', period: '', summary: '', tags: [], companyIds: [], lessons: [{ id: uid('lesson'), category: 'Vendor', companyId: '', text: '', at: now() }], fileIds: [], createdAt: now(), updatedAt: now() }); S.projOpen = p.id; projectsView(); $('#peditor').scrollIntoView({ behavior: 'smooth' }); });
$('#projq').addEventListener('input', e => { S.projq = e.target.value; projectsView(); });
async function projAction(a, id, t) {
  if (a === 'projopen') { S.projOpen = id; S.confirm = false; projectsView(); $('#peditor').scrollIntoView({ behavior: 'smooth' }); return true; }
  const p = readProjForm(); if (!p && a !== 'projdelyes') return false;
  if (a === 'projclose') { await put('projects', p); S.projOpen = null; projectsView(); return true; }
  if (a === 'projaddl') { p.lessons.push({ id: uid('lesson'), category: 'Vendor', companyId: '', text: '', at: now() }); await put('projects', p); projectsView(); $('#projform textarea[name^=ltext_]:last-of-type')?.focus(); return true; }
  if (a === 'projrml') { p.lessons.splice(+id, 1); await put('projects', p); projectsView(); return true; }
  if (a === 'projaddv') { const m = findCompany($('#projvend').value.trim()); if (!m) { toast('Not in the Bullpen. Add it first, or pick from the list.'); return true; } p.companyIds = [...new Set([...(p.companyIds || []), m.id])]; await put('projects', p); projectsView(); return true; }
  if (a === 'projrmv') { p.companyIds = (p.companyIds || []).filter(x => x !== id); await put('projects', p); projectsView(); return true; }
  if (a === 'projextract') { if (!hasKey()) { toast('Add your Claude API key in Settings first.'); return true; } await put('projects', p); t.disabled = true; $('#projstatus').textContent = 'Reading your files…'; try { const n = await extractLessons(p); projectsView(); toast(n ? `${n} lessons added: check them` : 'No new lessons found'); } catch (e) { $('#projstatus').textContent = e.message; t.disabled = false; } return true; }
  if (a === 'projdel') { S.confirm = p.id; projectsView(); return true; }
  if (a === 'projdelno') { S.confirm = false; projectsView(); return true; }
  if (a === 'projdelyes') { await del('projects', S.projOpen); S.projOpen = null; S.confirm = false; projectsView(); toast('Project deleted'); return true; }
  return false;
}

/* ---------- one-page company profile to email a customer ---------- */
// Tighter layouts tried in order until the profile fits on one page; body text never drops below 9 pt.
const FIT = [
  { pic: 130, g: 1, fs: 9.5, lh: 12.5, ofs: 10, olh: 14, hs: 12.5, maxPics: 3 },
  { pic: 112, g: 0.8, fs: 9.5, lh: 12.2, ofs: 10, olh: 13.4, hs: 12, maxPics: 3 },
  { pic: 96, g: 0.62, fs: 9, lh: 11.4, ofs: 9.5, olh: 12.6, hs: 11.5, maxPics: 3 },
  { pic: 76, g: 0.5, fs: 9, lh: 11, ofs: 9, olh: 12, hs: 11, maxPics: 3 },
  { pic: 62, g: 0.4, fs: 9, lh: 10.8, ofs: 9, olh: 11.6, hs: 10.5, maxPics: 3 },
  { pic: 52, g: 0.3, fs: 9, lh: 10.6, ofs: 9, olh: 11.2, hs: 10, maxPics: 3 },
];
const ABBR = { FAA: 'Federal Aviation Administration', EASA: 'European Union Aviation Safety Agency', FFS: 'full flight simulator', FTD: 'flight training device', FSTD: 'flight simulation training device', VR: 'virtual reality', AR: 'augmented reality', MR: 'mixed reality', XR: 'extended reality', AI: 'artificial intelligence', DoD: 'Department of Defense', USAF: 'United States Air Force', USN: 'United States Navy', USMC: 'United States Marine Corps', NAVAIR: 'Naval Air Systems Command', 'PEO STRI': 'Program Executive Office for Simulation, Training and Instrumentation', TCCC: 'Tactical Combat Casualty Care', LMS: 'learning management system', IG: 'image generator', UAS: 'unmanned aircraft system', sUAS: 'small unmanned aircraft system', 'C-UAS': 'counter-unmanned aircraft system', 'M&S': 'modeling and simulation', 'T&E': 'test and evaluation', OEM: 'original equipment manufacturer', GSA: 'General Services Administration', IDIQ: 'indefinite delivery, indefinite quantity (contract)', SBIR: 'Small Business Innovation Research', STTR: 'Small Business Technology Transfer', 'R&D': 'research and development', CEO: 'chief executive officer', CTO: 'chief technology officer', COO: 'chief operating officer', CFO: 'chief financial officer', HMI: 'human-machine interface', LVC: 'live, virtual and constructive', MILES: 'Multiple Integrated Laser Engagement System', CQB: 'close-quarters battle', MOUT: 'military operations in urban terrain', FPV: 'first-person view', ISR: 'intelligence, surveillance and reconnaissance', 'EO/IR': 'electro-optical/infrared', NVG: 'night vision goggles', HIL: 'hardware in the loop', DAQ: 'data acquisition', 'I/O': 'input/output', CUI: 'controlled unclassified information', CMMC: 'Cybersecurity Maturity Model Certification', ATO: 'authority to operate', NATO: 'North Atlantic Treaty Organization', TAA: 'Trade Agreements Act', NSN: 'National Stock Number', ITAR: 'International Traffic in Arms Regulations', 'I/ITSEC': 'Interservice/Industry Training, Simulation and Education Conference', PEO: 'Program Executive Office', STE: 'Synthetic Training Environment', DVLED: 'direct-view light-emitting diode', LED: 'light-emitting diode', OT: 'operational technology', MBSE: 'model-based systems engineering', IOS: 'instructor operator station', CBT: 'computer-based training', NAWCTSD: 'Naval Air Warfare Center Training Systems Division', FLRAA: 'Future Long-Range Assault Aircraft', NTSA: 'National Training and Simulation Association', PEO: 'Program Executive Office', AFSOC: 'Air Force Special Operations Command', SOCOM: 'Special Operations Command', USSOCOM: 'United States Special Operations Command', DHS: 'Department of Homeland Security', FEMA: 'Federal Emergency Management Agency', OSHA: 'Occupational Safety and Health Administration', NASA: 'National Aeronautics and Space Administration', AFRL: 'Air Force Research Laboratory', DARPA: 'Defense Advanced Research Projects Agency', GTRI: 'Georgia Tech Research Institute', IITSEC: 'Interservice/Industry Training, Simulation and Education Conference' };
function abbrTokens(text) { const out = new Set(); for (const m of String(text).matchAll(/(?<![A-Za-z])((?:[A-Z][A-Z0-9]*[&\/-]?)+[A-Z0-9]|s[A-Z]{2,}|[A-Z][a-z]?[A-Z]{1,}[a-z]?)(?:s)?(?![A-Za-z])/g)) { const t = m[1]; if (t.length >= 2 && t.length <= 10) out.add(t); } if (/PEO STRI/.test(text)) { out.add('PEO STRI'); out.delete('STRI'); if (!/PEO(?! STRI)/.test(text)) out.delete('PEO'); } return [...out]; }
async function glossaryFor(c, text) {
  const skip = new Set(String(c.name).split(/[\s(),]+/)); const toks = abbrTokens(text).filter(t => !skip.has(t));
  const known = { ...ABBR, ...(S.meta.abbr || {}) }, unknown = toks.filter(t => !(t in known));
  if (unknown.length && hasKey() && navigator.onLine) {
    try { const out = JSON.parse(textOf(await claude({ model: 'claude-haiku-5-5', max_tokens: 800, messages: [{ role: 'user', content: `These tokens appear in a profile of ${c.name}, a company in the training and simulation industry. For each one that is an abbreviation or acronym, give its full meaning in that context. Skip company, product and brand names and anything you are unsure of. Reply with only JSON like {"FAA":"Federal Aviation Administration"}.\nTokens: ${JSON.stringify(unknown)}\nContext: ${String(text).slice(0, 3000)}` }] })).replace(/^[^{]*/, '').replace(/[^}]*$/, ''));
      const add = {}; for (const [k, v] of Object.entries(out || {})) if (unknown.includes(k) && typeof v === 'string' && v.length < 120) add[k] = v;
      if (Object.keys(add).length) { await setMeta('abbr', { ...(S.meta.abbr || {}), ...add }); Object.assign(known, add); }
    } catch {}
  }
  return toks.filter(t => t in known).sort((a, b) => a.localeCompare(b)).map(t => [t, known[t]]);
}
async function buildProfilePdf(c, opts) {
  const d = c.dossier || {};
  const text = [d.overview || c.summary, ...(d.offerings || []), ...(d.customers || []), ...(d.contracts || []).map(k => k.title), ...(d.history || []).map(h => h.event), ...newsOf(c.id).filter(n => n.kind === 'contract').map(n => n.headline), d.team, d.size, d.headquarters, opts.why, opts.experience, c.capabilities, ...((d.media?.images || []).filter(i => i.client).map(i => i.caption))].filter(Boolean).join(' \n ');
  opts = { ...opts, glossary: opts.glossary || await glossaryFor(c, text) };
  let first = null;
  for (const L of FIT) { const r = await renderProfilePdf(c, opts, L); if (r.pages === 1) return r.bytes; first = first || r.bytes; }
  return first; // too much for one page even when tight: keep the roomy layout over two pages
}
async function renderProfilePdf(c, { client, note, direct = true, why = '', experience = '', inBooklet = false, brand = null, glossary = [] }, L) {
  const BR = brand?.on ? brand : null; if (BR) experience = ''; // LimeOwl's own experience never appears under someone else's name
  await needPdfLib();
  const { PDFDocument, StandardFonts, rgb, PDFString } = window.PDFLib;
  const doc = await PDFDocument.create(); const d = c.dossier || {};
  doc.setTitle(`${c.name}: company profile`); doc.setAuthor(BR ? (BR.org || '') : 'LimeOwl Training Technologies, LLC'); doc.setCreator('The Bullpen');
  const R = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo = null; const blf = BR?.logoId && S.files.find(x => x.id === BR.logoId);
  if (blf) { try { logo = await doc.embedPng(await imgToPng(blf.blob, 700)); } catch {} } else if (!BR) logo = await doc.embedJpg(new Uint8Array(await (await fetch('limeowl-logo.jpg')).arrayBuffer()));
  const W = 612, H = 792, M = 40, CW = W - 2 * M; const col = a => rgb(a[0], a[1], a[2]); const G = n => n * L.g;
  const ok = new Map(); const safe = (t, f = R) => [...String(t || '')].map(ch => { const k = ch + (f === B ? 'b' : 'r'); if (!ok.has(k)) { try { f.widthOfTextAtSize(ch, 10); ok.set(k, 1); } catch { ok.set(k, 0); } } return ok.get(k) ? ch : ''; }).join('');
  const wrapL = (t, f, size, maxW) => { const out = []; let line = ''; for (const w of safe(t, f).split(/\s+/)) { const tt = line ? line + ' ' + w : w; if (f.widthOfTextAtSize(tt, size) > maxW && line) { out.push(line); line = w; } else line = tt; } if (line) out.push(line); return out; };
  let page = doc.addPage([W, H]), y = 0; const pages = [page];
  const T = (t, x, top, size, f = R, c2 = C.ink) => page.drawText(safe(t, f), { x, y: H - top - size * 0.8, size, font: f, color: col(c2) });
  const P = (t, x, top, size, maxW, lh, f = R, c2 = C.ink) => { const ls = wrapL(t, f, size, maxW); ls.forEach((l, i) => page.drawText(l, { x, y: H - top - i * lh - size * 0.8, size, font: f, color: col(c2) })); return top + ls.length * lh; };
  const ensure = h => { if (y + h > H - 44) { page = doc.addPage([W, H]); pages.push(page); page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: col(C.lime) }); y = 30; } };
  const addLink = (x, top, w, h, url) => { const a = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, H - top - h, x + w, H - top], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(url) } })); page.node.addAnnot(a); };
  async function embedBlob(fileId) { const f = S.files.find(x => x.id === fileId); if (!f) return null; try { return await doc.embedPng(await imgToPng(f.blob, 900)); } catch { return null; } }
  // list items are plain text, or { t, u } for a claim with a source the customer can open
  const SRC = 'Source';
  const itxt = it => typeof it === 'string' ? it : (it.u ? `${it.t} ${SRC}` : it.t);
  const itemH = (it, w) => wrapL(itxt(it), R, L.fs, w).length * L.lh + 3;
  const drawItem = (it, x, w, top) => {
    page.drawRectangle({ x: x + 2, y: H - top - 7, width: 4, height: 4, color: col(C.lime) });
    const ls = wrapL(itxt(it), R, L.fs, w - 14), u = typeof it === 'string' ? '' : it.u;
    ls.forEach((l, i) => { const yy = H - top - i * L.lh - L.fs * 0.8;
      if (u && i === ls.length - 1 && l.endsWith(SRC)) { const pre = l.slice(0, -SRC.length); page.drawText(pre, { x: x + 14, y: yy, size: L.fs, font: R, color: col(C.ink) }); const sx = x + 14 + R.widthOfTextAtSize(pre, L.fs), sw = R.widthOfTextAtSize(SRC, L.fs); page.drawText(SRC, { x: sx, y: yy, size: L.fs, font: R, color: col(C.green) }); page.drawRectangle({ x: sx, y: yy - 1.5, width: sw, height: 0.5, color: col(C.green) }); }
      else page.drawText(l, { x: x + 14, y: yy, size: L.fs, font: R, color: col(C.ink) }); });
    if (u) addLink(x + 14, top - 2, w - 14, ls.length * L.lh + 2, u);
    return top + ls.length * L.lh + 3;
  };
  // header band
  page.drawRectangle({ x: 0, y: H - 120, width: W, height: 120, color: col(C.char) });
  let lw = 104;
  if (BR) { if (logo) { const s2 = Math.min(118 / logo.width, 56 / logo.height), w2 = logo.width * s2, h2 = logo.height * s2; lw = w2 + 14; page.drawRectangle({ x: W - M - w2 - 7, y: H - 60 - h2 / 2 - 7, width: w2 + 14, height: h2 + 14, color: col(C.white) }); page.drawImage(logo, { x: W - M - w2, y: H - 60 - h2 / 2, width: w2, height: h2 }); } else lw = 0; }
  else page.drawImage(logo, { x: W - M - lw, y: H - 112, width: lw, height: lw * logo.height / logo.width });
  T('COMPANY PROFILE', M, 26, 8, B, C.lime);
  if (client) T(`Prepared for ${client} · ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`, M, 40, 8.5, R, C.light);
  const vlogo = c.logoId ? await embedBlob(c.logoId) : (d.media?.logo?.fileId ? await embedBlob(d.media.logo.fileId) : null);
  let tx = M;
  if (vlogo) { const s = Math.min(54 / vlogo.height, 120 / vlogo.width); page.drawRectangle({ x: M, y: H - 112, width: vlogo.width * s + 12, height: 62, color: col(C.white) }); page.drawImage(vlogo, { x: M + 6, y: H - 108, width: vlogo.width * s, height: vlogo.height * s }); tx = M + vlogo.width * s + 24; }
  if (!vlogo) { const tc = TILE[(c.name || '').length % TILE.length]; page.drawRectangle({ x: M, y: H - 112, width: 56, height: 56, color: col(tc) }); const ini = String(c.name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(w => w && !/^(inc|llc|ltd|the|of|and|co|corp)$/i.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?'; const iw = B.widthOfTextAtSize(ini, 20); page.drawText(ini, { x: M + 28 - iw / 2, y: H - 112 + 21, size: 20, font: B, color: col(C.white) }); tx = M + 70; }
  P(c.name, tx, 58, 22, CW - (tx - M) - lw - 10, 24, B, C.white);
  page.drawRectangle({ x: 0, y: H - 124, width: W, height: 4, color: col(C.lime) });
  page.drawRectangle({ x: 0, y: H - 150, width: W, height: 26, color: col(C.pale) });
  const who = [S.settings.ownerName, S.settings.ownerEmail, S.settings.ownerPhone].filter(Boolean).join(' · ');
  const pocL = BR ? [[BR.poc?.name, BR.poc?.title].filter(Boolean).join(', '), BR.poc?.email, BR.poc?.phone].filter(Boolean).join(' · ') : '';
  if (BR) { T(pocL ? 'Questions or next steps:' : `Prepared for ${BR.org || client || 'you'}`, M, 133, 9.5, B); if (pocL) T(pocL, W - M - R.widthOfTextAtSize(safe(pocL), 9), 134, 9, R, C.green); y = 150 + G(16); }
  else T('Want to talk to them? LimeOwl will set it up.', M, 133, 9.5, B); if (!BR) T(who, W - M - R.widthOfTextAtSize(safe(who), 9), 134, 9, R, C.green); y = 150 + G(16);
  if (note) { const ls = wrapL(note, R, L.ofs, CW - 24); const h = ls.length * L.olh + 14; page.drawRectangle({ x: M, y: H - y - h, width: CW, height: h, color: col(C.pale) }); P(note, M + 12, y + 7, L.ofs, CW - 24, L.olh); y += h + G(12); }
  // facts row
  const hq = d.headquarters || c.hq || '', others = (d.locations || []).filter(l => l && !norm(hq).includes(norm(l).split(' ')[0]));
  const facts = [['Type', c.kind === 'agency' ? 'Government agency' : (c.industry || 'Company')], ['Founded', d.founded], others.length ? ['Locations', [hq && hq + ' (HQ)', ...others].filter(Boolean).join(' · ')] : ['Headquarters', hq], ['Size', d.size]].filter(x => x[1]);
  if (facts.length) { const fw = CW / facts.length; let fh = 0; facts.forEach(([k, v], i) => { T(k, M + i * fw, y, 7.5, B, C.mute); fh = Math.max(fh, P(v, M + i * fw, y + 11, 9.5, fw - 10, 12, B) - y); }); y += fh + G(6); page.drawRectangle({ x: M, y: H - y, width: CW, height: 0.6, color: col(C.rule) }); y += G(14); }
  // why this company fits the customer's requirement
  if (why) { const ls = wrapL(why, R, L.ofs, CW - 30); const bh = 26 + ls.length * L.olh + 6; ensure(bh + 8);
    page.drawRectangle({ x: M, y: H - y - bh, width: CW, height: bh, color: col(C.pale) }); page.drawRectangle({ x: M, y: H - y - bh, width: 4, height: bh, color: col(C.lime) });
    T(`Why ${c.name}${client ? ' for ' + client : ' for your requirement'}`, M + 16, y + 9, 10.5, B, C.green); P(why, M + 16, y + 26, L.ofs, CW - 30, L.olh); y += bh + G(14); }
  const overview = d.overview || c.summary;
  const pics = []; for (const im of (d.media?.images || []).filter(i => i.client && i.fileId).slice(0, L.maxPics)) { const e = await embedBlob(im.fileId); if (e) pics.push({ e, cap: im.caption }); }
  const drawPic = (p, x, top, w, h) => { const s = Math.min(w / p.e.width, h / p.e.height); page.drawRectangle({ x, y: H - top - h, width: w, height: h, color: col(C.pale) }); page.drawImage(p.e, { x: x + (w - p.e.width * s) / 2, y: H - top - h + (h - p.e.height * s) / 2, width: p.e.width * s, height: p.e.height * s }); if (p.cap) P(p.cap, x, top + h + 3, 7.5, w, 9.5, R, C.mute); };
  if (pics.length === 1 && overview) {
    const lw2 = CW * 0.56, px = M + lw2 + 18, pw = CW - lw2 - 18, ph = Math.min(pw * 0.62, L.pic * 1.2);
    T('Overview', M, y, L.hs, B); const oy = P(overview, M, y + G(6) + L.hs, L.ofs, lw2, L.olh);
    drawPic(pics[0], px, y + 2, pw, ph); y = Math.max(oy, y + 2 + ph + 14) + G(14);
  } else {
    if (overview) { T('Overview', M, y, L.hs, B); y = P(overview, M, y + G(6) + L.hs, L.ofs, CW, L.olh) + G(12); }
    if (pics.length) { // photos at their own shape, side by side and centred; no empty padding
      let h = L.pic, ws = pics.map(p => p.e.width / p.e.height * h); const gap = 12, room = CW - gap * (pics.length - 1), sum = ws.reduce((a, b) => a + b, 0);
      if (sum > room) { const k = room / sum; ws = ws.map(w => w * k); h *= k; }
      const capH = Math.max(0, ...pics.map((p, i) => p.cap ? wrapL(p.cap, R, 7.5, ws[i]).length * 9.5 : 0));
      ensure(h + capH + 10); let x = M + (CW - ws.reduce((a, b) => a + b, 0) - gap * (pics.length - 1)) / 2;
      pics.forEach((p, i) => { page.drawImage(p.e, { x, y: H - y - h, width: ws[i], height: h }); if (p.cap) P(p.cap, x, y + h + 3, 7.5, ws[i], 9.5, R, C.mute); x += ws[i] + gap; });
      y += h + capH + 6 + G(10); }
  }
  const head = G(8) + L.hs;
  const section = (title, items) => { if (!items?.length) return; ensure(40); T(title, M, y, L.hs, B); y += head; for (const it of items) { ensure(itemH(it, CW - 14)); y = drawItem(it, M, CW, y); } y += G(10); };
  const colList = (title, items, x, w, top) => { if (!items?.length) return top; T(title, x, top, L.hs, B); let yy = top + head; for (const it of items) yy = drawItem(it, x, w, yy); return yy; };
  const pair = (t1, a1, t2, a2) => { if (a1.length && a2.length) { const hw = (CW - 24) / 2; const need = Math.max(...[a1, a2].map(a => head + a.reduce((t, it) => t + itemH(it, hw - 14), 0))); ensure(need); y = Math.max(colList(t1, a1, M, hw, y), colList(t2, a2, M + hw + 24, hw, y)) + G(10); } else { section(t1, a1); section(t2, a2); } };
  const offers = d.offerings?.length ? d.offerings : (c.capabilities ? c.capabilities.split(/[;,]\s*/).filter(Boolean).slice(0, 10) : []);
  pair(c.kind === 'agency' ? 'Programs and mission areas' : 'Products and services', offers, c.kind === 'agency' ? 'Who they serve' : 'Notable customers', d.customers || []);
  const kd = v => /^\d{4}-\d\d$/.test(String(v)) ? new Date(v + '-15T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : fmt(v);
  let ks = newsOf(c.id).filter(n => n.kind === 'contract').map(k => ({ date: k.publishedAt || k.createdAt, title: k.headline, amount: k.amount, url: k.url }));
  if (!ks.length) ks = (d.contracts || []).map(k => ({ date: k.date, title: k.title, amount: k.amount, url: k.url }));
  ks = ks.sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
  const kl = ks.map(k => ({ t: `${kd(k.date)}: ${k.title}${k.amount ? ' (' + k.amount + ')' : ''}`, u: safeUrl(k.url) }));
  const ml = (d.history || []).slice(-5).map(h => ({ t: `${h.year}: ${h.event}`, u: safeUrl(h.url) }));
  pair('Recent contracts', kl, 'Milestones', ml);
  if (experience) { const ls = wrapL(experience, R, L.fs, CW - 16); ensure(head + ls.length * L.lh + 6); T(`LimeOwl’s experience with ${c.name}`, M, y, L.hs, B); y += head; page.drawRectangle({ x: M, y: H - y - ls.length * L.lh + 2, width: 3, height: ls.length * L.lh, color: col(C.lime) }); y = P(experience, M + 14, y, L.fs, CW - 16, L.lh) + G(14); }
  if (direct) {
    const web = safeUrl(d.website || c.website), cu = safeUrl(d.contactUrl), ppl = directPeople(c);
    if (web || cu || d.team || ppl.length) {
      const lw3 = ppl.length ? (CW - 28) * 0.58 : CW - 28, rx = M + 14 + lw3 + 18, rw = CW - 28 - lw3 - 18;
      const teamH = d.team ? wrapL(d.team, R, L.fs, lw3).length * L.lh + 6 : 0;
      const leftH = (web ? 14 : 0) + (cu ? 14 : 0) + teamH, rightH = ppl.length ? 15 + ppl.reduce((t, p) => t + wrapL(`${p.name}${p.title ? ', ' + p.title : ''}`, R, L.fs, rw).length * L.lh + 1, 0) : 0;
      const bh = 30 + Math.max(leftH, rightH) + 6;
      ensure(bh + 10);
      page.drawRectangle({ x: M, y: H - y - bh, width: CW, height: bh, borderColor: col(C.rule), borderWidth: 1, color: col(C.white) });
      page.drawRectangle({ x: M, y: H - y - bh, width: 4, height: bh, color: col(C.lime) });
      T('Prefer to reach them directly?', M + 14, y + 9, 11.5, B); let yy = y + 27;
      const linkRow = (label, url) => { T(label, M + 14, yy, 9, B, C.mute); let shown = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); while (R.widthOfTextAtSize(safe(shown), 9.5) > lw3 - 84 && shown.length > 12) shown = shown.slice(0, -2); T(shown, M + 98, yy, 9.5, R, C.green); addLink(M + 98, yy - 2, R.widthOfTextAtSize(safe(shown), 9.5), 13, url); yy += 14; };
      if (web) linkRow('Website', web); if (cu) linkRow('Contact page', cu);
      if (d.team) P(d.team, M + 14, yy + 4, L.fs, lw3, L.lh);
      if (ppl.length) { let ry = y + 27; T('People to know', rx, ry, 9, B, C.mute); ry += 15; for (const p of ppl) ry = P(`${p.name}${p.title ? ', ' + p.title : ''}`, rx, ry, L.fs, rw, L.lh) + 1; }
      y += bh + G(12);
    }
  }
  if (glossary.length) { const gt = 'Abbreviations: ' + glossary.map(([k, v]) => `${k}, ${v}`).join('  ·  '), fs = 7, ls = wrapL(gt, R, fs, CW); ensure(ls.length * 9 + 4); ls.forEach(l => { page.drawText(l, { x: M, y: H - y - fs * 0.8, size: fs, font: R, color: col(C.mute) }); y += 9; }); y += 4; }
  // sources: every page the profile draws on, each one tappable
  const seenU = new Set(), srcs = [];
  for (const s of [...(d.sources || []), ...ks.map(k => ({ title: '', url: k.url }))]) { const u = safeUrl(s.url); if (!u || seenU.has(u)) continue; seenU.add(u); let t = String(s.title || u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]); if (t.length > 58) t = t.slice(0, 56) + '…'; srcs.push({ t: safe(t), u }); }
  if (srcs.length) {
    const fs = 7.5, lh2 = 10.5, lab = 'Sources (tap to open): ', sep = '  ·  '; const pos = []; let x = M + B.widthOfTextAtSize(lab, fs), line = 0;
    for (const s of srcs.slice(0, 10)) { const w = R.widthOfTextAtSize(s.t, fs); if (x + w > M + CW && x > M) { line++; x = M; } pos.push({ ...s, x, line, w }); x += w + R.widthOfTextAtSize(sep, fs); }
    ensure((line + 1) * lh2 + 4);
    T(lab, M, y, fs, B, C.mute);
    pos.forEach((p, i) => { const top = y + p.line * lh2; T(p.t, p.x, top, fs, R, C.green); addLink(p.x, top - 1, p.w, lh2, p.u); if (i < pos.length - 1 && pos[i + 1].line === p.line) T(sep, p.x + p.w, top, fs, R, C.mute); });
    y += (line + 1) * lh2;
  }
  pages.forEach((p, i) => { p.drawRectangle({ x: M, y: 34, width: CW, height: 0.6, color: col(C.rule) }); p.drawText(safe(BR ? `${BR.org || ''} · Based on public information. Green links open the original sources.`.replace(/^ · /, '') : 'LimeOwl Training Technologies, LLC · Based on public information and LimeOwl research. Green links open the original sources.'), { x: M, y: 22, size: 7, font: R, color: col(C.mute) }); if (inBooklet) return; const r = `Page ${i + 1} of ${pages.length}`; p.drawText(r, { x: W - M - R.widthOfTextAtSize(r, 7), y: 22, size: 7, font: R, color: col(C.mute) }); });
  return { bytes: await doc.save(), pages: pages.length };
}
async function draftWhy(c, need, client) {
  const d = c.dossier || {};
  const facts = { name: c.name, summary: c.summary, overview: d.overview, offerings: d.offerings, customers: d.customers, size: d.size, contracts: (d.contracts || []).map(k => [k.date, k.title, k.amount].filter(Boolean).join(' · ')), history: (d.history || []).map(h => `${h.year}: ${h.event}`), capabilities: c.capabilities };
  const prompt = `LimeOwl Training Technologies is sending a customer${client ? ' (' + client + ')' : ''} a one-page profile of ${c.name}. The customer's stated requirement:\n"""${String(need).slice(0, 6000)}"""\nWhat we know about ${c.name}:\n${JSON.stringify(facts).slice(0, 12000)}\nWrite one short paragraph (2-4 sentences, under 85 words) addressed to the customer, explaining why ${c.name} is relevant to this specific requirement: name the products, certifications or past work that match. Use only the facts given; no pricing, no promises, no superlatives you can't support. If the match is partial, say which part they cover. Reply with only the paragraph.`;
  return textOf(await claude({ messages: [{ role: 'user', content: prompt }], max_tokens: 500 })).trim();
}
/* ---------- booklets: several company profiles in one PDF ---------- */
// Customer branding for booklets: off every time the panel opens; details remembered per customer.
function bkBrandFor(client) {
  const saved = (S.meta.bkBrands || {})[norm(client)];
  const fromBrief = S.briefings.filter(b => b.brand?.org && norm(b.client) === norm(client)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0]?.brand;
  return { primary: '#1f2a44', accent: '#f2b705', org: client || '', logoId: '', poc: {}, ...(fromBrief || {}), ...(saved || {}), on: false };
}
function readBkBrand() { if (!$('#bkbon')) return S.bkBrand; const v = n => ($(n)?.value || '').trim(); return { ...(S.bkBrand || {}), on: $('#bkbon').checked, org: v('#bkborg'), primary: $('#bkbp').value, accent: $('#bkba').value, poc: { name: v('#bkbpn'), title: v('#bkbpt'), email: v('#bkbpe'), phone: v('#bkbph') } }; }
function bkBrandHtml() {
  const br = S.bkBrand || (S.bkBrand = bkBrandFor($('#bkclient')?.value || '')), pc = br.poc || {};
  const inp = (id, l, v, t = 'text') => `<div><label class="l">${l}</label><input class="f" type="${t}" id="${id}" value="${esc(v || '')}"></div>`;
  return `<label class="l" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="bkbon" ${br.on ? 'checked' : ''}> Use the customer’s branding instead of LimeOwl’s</label>
  <div id="bkbbox" ${br.on ? '' : 'hidden'}><div class="hint">Their logo and colors on the cover and every page, and their point of contact in place of yours. Your saved experience is left out, since it’s LimeOwl’s. A small “Research: LimeOwl Training Technologies, LLC” line stays on the contents page.</div>
  <div class="cols2">${inp('bkborg', 'Organization name', br.org)}<div><label class="l">Their logo</label><input class="f" type="file" id="bkblogo" accept="image/*"><span class="hint">${br.logoId ? 'Logo saved. Add another to replace it.' : 'Colors are picked from it automatically.'}</span></div></div>
  <div class="cols2">${inp('bkbp', 'Main color', br.primary, 'color')}${inp('bkba', 'Accent color', br.accent, 'color')}</div>
  <div class="cols2">${inp('bkbpn', 'Point of contact', pc.name)}${inp('bkbpt', 'Title', pc.title)}</div>
  <div class="cols2">${inp('bkbpe', 'Email', pc.email, 'email')}${inp('bkbph', 'Phone', pc.phone, 'tel')}</div></div>`;
}
document.addEventListener('change', async e => {
  if (e.target.id === 'bkbon') { $('#bkbbox').hidden = !e.target.checked; S.bkBrand = readBkBrand(); return; }
  if (e.target.id === 'bkclient' && !$('#bkbon')?.checked) { const prev = S.bkBrand; S.bkBrand = bkBrandFor(e.target.value); if (prev?.org && !S.bkBrand.org) S.bkBrand.org = e.target.value; renderSel(); return; }
  if (e.target.id !== 'bkblogo') return; const f = e.target.files[0]; if (!f) return;
  const br = readBkBrand(); const st = await storeFile(f, '', `Customer logo - ${br.org || 'customer'} - ${f.name}`);
  let cols = {}; try { cols = await logoColors(f); } catch {}
  S.bkBrand = { ...br, logoId: st.id, ...cols }; renderSel(); toast('Logo saved and colors picked from it: adjust them if needed');
});
function toggleSel(id) { S.sel = S.sel.includes(id) ? S.sel.filter(x => x !== id) : [...S.sel, id]; renderDir(); }
function bkResults() {
  const box = $('#bkres'); if (!box) return; const q = ($('#bkq')?.value || '').toLowerCase().trim();
  if (!q) { box.innerHTML = ''; return; }
  const hits = S.companies.filter(c => !S.sel.includes(c.id) && q.split(/\s+/).every(w => hay(c).includes(w))).sort((a, b) => (norm(a.name).startsWith(norm(q)) ? 0 : 1) - (norm(b.name).startsWith(norm(q)) ? 0 : 1) || String(a.name).localeCompare(String(b.name))).slice(0, 8);
  box.innerHTML = hits.map(c => `<button class="bkhit" data-act="bkadd" data-id="${esc(c.id)}"><b>＋ ${esc(c.name)}</b><span class="hint">${esc([c.kind === 'agency' ? 'Agency' : c.industry, c.hq].filter(Boolean).join(' · '))}${c.dossier ? '' : ' · no dossier yet'}</span></button>`).join('') || '<p class="hint" style="margin:6px 2px">No matches. Try another word.</p>';
}
function renderSel() {
  const bar = $('#selbar'), panel = $('#bkpanel'); if (!bar || !panel) return;
  $('#selbtn').textContent = S.selMode ? 'Done selecting' : 'Select';
  const n = S.sel.length;
  bar.hidden = S.bk || (!S.selMode && !n);
  bar.innerHTML = `<b>${n} selected</b><span class="hint">${S.selMode ? 'Tap cards to add or remove them.' : ''}</span><span style="flex:1"></span>${n ? '<button class="btn ghost sm" data-act="selclear">Clear</button>' : ''}<button class="btn lime sm" data-act="bkopen">Email as a booklet</button>`;
  panel.hidden = !S.bk; if (!S.bk) return;
  const keep = { q: $('#bkq')?.value || '', client: $('#bkclient')?.value, title: $('#bktitle')?.value, note: $('#bknote')?.value, need: $('#bkneed')?.value, why: $('#bkwhy')?.checked, direct: $('#bkdirect')?.checked, exp: $('#bkexp')?.checked }; if ($('#bkbon')) S.bkBrand = readBkBrand();
  const cs = S.sel.map(byId).filter(Boolean), noD = cs.filter(c => !c.dossier).length;
  panel.innerHTML = `<div class="bar" style="margin:0"><h3 style="margin:0">Email a booklet of profiles</h3><button class="btn ghost sm" data-act="bkclose">Close</button></div>
  <div class="hint">One PDF: a LimeOwl cover with a contents page, then each company’s profile. Your private notes and vendors’ personal contact details are never included.</div>
  <label class="l">Add companies: type a few letters, tap to add (Return adds the top match)</label>
  <input class="f" id="bkq" type="search" autocomplete="off" placeholder="e.g. TRU, motion, visual, Orlando">
  <div id="bkres" class="bkres"></div>
  <div class="bksel">${cs.map((c, i) => `<div class="bkrow"><span class="bkn">${i + 1}</span><span style="flex:1"><b>${esc(c.name)}</b>${c.dossier ? '' : ' <span class="hint">no dossier yet</span>'}</span><button class="btn ghost sm" data-act="bkup" data-id="${esc(c.id)}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button class="btn ghost sm" data-act="bkdown" data-id="${esc(c.id)}" ${i < cs.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button><button class="btn ghost sm" data-act="bkrem" data-id="${esc(c.id)}" aria-label="Remove">✕</button></div>`).join('') || '<p class="hint">Nothing added yet. Search above, or tap cards in the directory below.</p>'}</div>
  ${noD ? `<div class="why" style="margin-top:8px">${noD} of these ${noD > 1 ? 'have' : 'has'} no dossier yet, so ${noD > 1 ? 'their pages' : 'its page'} will be thin. <button class="btn ghost sm" data-act="bkdoss" ${hasKey() && !S.dossRunning ? '' : 'disabled'}>Build ${noD > 1 ? 'those ' + noD + ' dossiers' : 'that dossier'} first</button></div>` : ''}
  <div class="cols2"><div><label class="l">Customer name</label><input class="f" id="bkclient" placeholder="e.g. Ridgeway Aviation Academy"></div><div><label class="l">Booklet title</label><input class="f" id="bktitle" placeholder="Partner profiles"></div></div>
  <label class="l">A line from you (cover page, optional)</label><textarea class="f" id="bknote" style="min-height:56px"></textarea>
  <label class="l">What the customer needs (optional)</label>${S.briefings.length ? `<select class="f" id="bkbrief"><option value="">Use the requirement from a client brief…</option>${S.briefings.map(b => `<option value="${esc(b.id)}">${esc([b.client, b.data?.title].filter(Boolean).join(': ') || 'Untitled brief')}</option>`).join('')}</select>` : ''}<textarea class="f" id="bkneed" style="min-height:56px"></textarea>
  <label class="l" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="bkwhy" checked> Write “Why this company” for each, from the need above (Claude, about 1¢ each)</label>
  <label class="l" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="bkexp" checked> Include LimeOwl’s experience where I’ve saved it</label>
  <label class="l" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="bkdirect" checked> Include ways to contact them directly</label>
  ${bkBrandHtml()}
  <div class="sacts" style="margin-top:12px"><button class="btn lime" data-act="bkgo" ${cs.length ? '' : 'disabled'}>Create booklet (${cs.length})</button><span class="hint" id="bkst"></span></div>`;
  $('#bkq').value = keep.q; if (keep.client !== undefined) { $('#bkclient').value = keep.client; $('#bktitle').value = keep.title; $('#bknote').value = keep.note; $('#bkneed').value = keep.need; $('#bkwhy').checked = keep.why; $('#bkdirect').checked = keep.direct; $('#bkexp').checked = keep.exp; }
  bkResults();
}
document.addEventListener('change', e => { if (e.target.id !== 'bkbrief') return; const b = S.briefings.find(x => x.id === e.target.value); if (b) { $('#bkneed').value = String(b.request || b.data?.title || ''); if (!$('#bkclient').value && b.client) $('#bkclient').value = b.client; } });
async function makeBooklet() {
  const cs = S.sel.map(byId).filter(Boolean); if (!cs.length) return;
  const o = { client: $('#bkclient').value.trim(), title: $('#bktitle').value.trim() || 'Partner profiles', note: $('#bknote').value.trim(), need: $('#bkneed').value.trim(), why: $('#bkwhy').checked, direct: $('#bkdirect').checked, exp: $('#bkexp').checked };
  const st = $('#bkst'); const parts = [];
  const BR = readBkBrand(); o.brand = BR?.on ? BR : null; if (o.brand) o.exp = false;
  if (BR?.org || BR?.logoId || BR?.poc?.name) await setMeta('bkBrands', { ...(S.meta.bkBrands || {}), [norm(o.client || BR.org)]: { ...BR, on: false } });
  const keep = JSON.parse(JSON.stringify(C)); if (o.brand) applyBrandColors(o.brand);
  try {
  for (const [i, c] of cs.entries()) {
    st.textContent = `Building ${i + 1} of ${cs.length}: ${c.name}…`;
    let why = ''; if (o.need && o.why && hasKey() && navigator.onLine) { try { why = await draftWhy(c, o.need, o.client); } catch {} }
    parts.push({ c, bytes: await buildProfilePdf(c, { client: o.client, note: '', direct: o.direct, why, experience: o.exp ? (c.experience || '') : '', inBooklet: true, brand: o.brand }) });
  }
  st.textContent = 'Putting the booklet together…';
  var bytes = await buildBookletPdf(parts, o);
  } finally { Object.assign(C, keep); }
  const name = `${o.title}${o.client ? ' for ' + o.client : ''}.pdf`.replace(/[^\w\- .&]+/g, '').slice(0, 90);
  const file = new File([bytes], name, { type: 'application/pdf' });
  const fid = 'pdf-book-' + Date.now(); S.files.push({ id: fid, name, type: 'application/pdf', size: bytes.length, at: now(), blob: file, companyId: '' });
  st.textContent = `Done: ${cs.length} profiles.`;
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name, text: o.note || `Profiles of ${cs.length} companies that fit what you need.` }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  viewFile(fid); toast('Use Share / Save to email it.');
}
async function buildBookletPdf(parts, o) {
  await needPdfLib();
  const { PDFDocument, StandardFonts, rgb, PDFName } = window.PDFLib;
  const BR = o.brand; const doc = await PDFDocument.create(); doc.setTitle(o.title + (o.client ? ' for ' + o.client : '')); doc.setAuthor(BR ? (BR.org || '') : 'LimeOwl Training Technologies, LLC'); doc.setCreator('The Bullpen'); doc.setProducer('LimeOwl Training Technologies, LLC (The Bullpen)'); doc.setKeywords(['research: LimeOwl Training Technologies, LLC']);
  const R = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo = null; const blf = BR?.logoId && S.files.find(x => x.id === BR.logoId);
  if (blf) { try { logo = await doc.embedPng(await imgToPng(blf.blob, 900)); } catch {} } else if (!BR) logo = await doc.embedJpg(new Uint8Array(await (await fetch('limeowl-logo.jpg')).arrayBuffer()));
  const W = 612, H = 792, M = 48, CW = W - 2 * M; const col = a => rgb(a[0], a[1], a[2]);
  const ok = new Map(); const safe = (t, f = R) => [...String(t || '')].map(ch => { const k = ch + (f === B ? 'b' : 'r'); if (!ok.has(k)) { try { f.widthOfTextAtSize(ch, 10); ok.set(k, 1); } catch { ok.set(k, 0); } } return ok.get(k) ? ch : ''; }).join('');
  const wrapL = (t, f, size, maxW) => { const out = []; let line = ''; for (const w of safe(t, f).split(/\s+/)) { const tt = line ? line + ' ' + w : w; if (f.widthOfTextAtSize(tt, size) > maxW && line) { out.push(line); line = w; } else line = tt; } if (line) out.push(line); return out; };
  const T = (pg, t, x, top, size, f = R, c2 = C.ink) => pg.drawText(safe(t, f), { x, y: H - top - size * 0.8, size, font: f, color: col(c2) });
  const P = (pg, t, x, top, size, maxW, lh, f = R, c2 = C.ink) => { const ls = wrapL(t, f, size, maxW); ls.forEach((l, i) => pg.drawText(l, { x, y: H - top - i * lh - size * 0.8, size, font: f, color: col(c2) })); return top + ls.length * lh; };
  // contents may need more than the cover: work out how many pages first
  const rowH = 30, noteH = o.note ? wrapL(o.note, R, 10.5, CW - 28).length * 15 + 36 : 0, endY = H - 140; // rows stop above the contact box
  const firstRows = Math.max(4, Math.floor((endY - 356 - noteH) / rowH)), moreRows = Math.floor((endY - 70) / rowH);
  const tocN = 1 + Math.max(0, Math.ceil((parts.length - firstRows) / moreRows));
  const toc = Array.from({ length: tocN }, () => doc.addPage([W, H]));
  const starts = [];
  for (const p of parts) { const src = await PDFDocument.load(p.bytes); const pages = await doc.copyPages(src, src.getPageIndices()); starts.push(doc.getPageCount()); pages.forEach(pg => doc.addPage(pg)); p.n = pages.length; }
  // cover
  const cv = toc[0];
  cv.drawRectangle({ x: 0, y: H - 300, width: W, height: 300, color: col(C.char) });
  if (BR && logo) { const s2 = Math.min(170 / logo.width, 110 / logo.height), w2 = logo.width * s2, h2 = logo.height * s2; cv.drawRectangle({ x: W - M - w2 - 10, y: H - 40 - h2 - 10, width: w2 + 20, height: h2 + 20, color: col(C.white) }); cv.drawImage(logo, { x: W - M - w2, y: H - 40 - h2, width: w2, height: h2 }); }
  else if (logo) { const lw = 170, lh = lw * logo.height / logo.width; cv.drawImage(logo, { x: W - M - lw, y: H - 40 - lh, width: lw, height: lh }); }
  T(cv, 'PARTNER PROFILES', M, 48, 8.5, B, C.lime);
  if (o.client) T(cv, `Prepared for ${o.client}`, M, 66, 11, R, C.light);
  T(cv, new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), M, 84, 9.5, R, C.light);
  let y = P(cv, o.title, M, 150, 32, CW - 10, 36, B, C.white);
  T(cv, `${parts.length} compan${parts.length === 1 ? 'y' : 'ies'}${BR ? ' to consider' : ' from the LimeOwl Bullpen'}`, M, Math.max(y + 8, 252), 11, R, C.lime);
  cv.drawRectangle({ x: 0, y: H - 305, width: W, height: 5, color: col(C.lime) });
  y = 330;
  const who = BR ? [[BR.poc?.name, BR.poc?.title].filter(Boolean).join(', '), BR.poc?.email, BR.poc?.phone].filter(Boolean).join(' · ') : [S.settings.ownerName, S.settings.ownerEmail, S.settings.ownerPhone].filter(Boolean).join(' · ');
  if (o.note) { const ls = wrapL(o.note, R, 10.5, CW - 28); const h = ls.length * 15 + 18; cv.drawRectangle({ x: M, y: H - y - h, width: CW, height: h, color: col(C.pale) }); P(cv, o.note, M + 14, y + 9, 10.5, CW - 28, 15); y += h + 18; }
  T(cv, 'Contents', M, y, 15, B); T(cv, 'Tap a name to jump to it', W - M - R.widthOfTextAtSize('Tap a name to jump to it', 8.5), y + 4, 8.5, R, C.mute); y += 26;
  let pg = cv, ti = 0, left = firstRows;
  parts.forEach((p, i) => {
    if (!left) { pg = toc[++ti]; pg.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: col(C.lime) }); y = 40; T(pg, 'Contents, continued', M, y, 15, B); y += 30; left = moreRows; }
    left--; const c = p.c, sub = [c.kind === 'agency' ? 'Government agency' : c.industry, c.dossier?.headquarters || c.hq].filter(Boolean).join(' · ');
    T(pg, String(i + 1).padStart(2, '0'), M, y + 3, 10, B, C.green);
    T(pg, c.name, M + 28, y, 11.5, B); if (sub) T(pg, sub.slice(0, 95), M + 28, y + 15, 8.5, R, C.mute);
    const pn = `p. ${starts[i] + 1}`; T(pg, pn, W - M - R.widthOfTextAtSize(pn, 10), y + 3, 10, R, C.mute);
    pg.drawRectangle({ x: M, y: H - y - rowH + 5, width: CW, height: 0.5, color: col(C.rule) });
    const target = doc.getPage(starts[i]);
    const a = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [M, H - y - rowH + 6, M + CW, H - y + 4], Border: [0, 0, 0], Dest: [target.ref, PDFName.of('Fit')] }));
    pg.node.addAnnot(a); y += rowH;
  });
  // contact box at the foot of the last contents page
  const by = H - 120; pg.drawRectangle({ x: M, y: H - by - 58, width: CW, height: 58, color: col(C.pale) }); pg.drawRectangle({ x: M, y: H - by - 58, width: 4, height: 58, color: col(C.lime) });
  T(pg, BR ? (who ? 'Questions or next steps' : 'Questions or next steps: contact your project lead') : 'Want to talk to any of them? LimeOwl will set it up.', M + 16, by + 13, 11.5, B); if (who) T(pg, who, M + 16, by + 33, 10, R, C.green);
  if (BR) T(pg, 'Research: LimeOwl Training Technologies, LLC', M, by + 70, 6.5, R, C.mute);
  // booklet page numbers on every page
  const total = doc.getPageCount();
  doc.getPages().forEach((p, i) => { if (i < tocN) { p.drawRectangle({ x: M, y: 34, width: CW, height: 0.6, color: col(C.rule) }); p.drawText(safe(BR ? `${BR.org ? BR.org + ' · ' : ''}Based on public information.` : 'LimeOwl Training Technologies, LLC · Based on public information and LimeOwl research.'), { x: M, y: 22, size: 7, font: R, color: col(C.mute) }); } const r = `Page ${i + 1} of ${total}`; p.drawText(r, { x: W - 40 - R.widthOfTextAtSize(r, 7), y: 22, size: 7, font: R, color: col(C.mute) }); });
  return await doc.save();
}
async function emailProfile(c, client, note, direct = true, why = '', experience = '') {
  toast('Building the profile…');
  const bytes = await buildProfilePdf(c, { client, note, direct, why, experience });
  const name = `${c.name} - company profile${client ? ' for ' + client : ''}.pdf`.replace(/[^\w\- .&]+/g, '');
  const file = new File([bytes], name, { type: 'application/pdf' });
  const fid = 'pdf-prof-' + c.id; S.files = S.files.filter(x => x.id !== fid); S.files.push({ id: fid, name, type: 'application/pdf', size: bytes.length, at: now(), blob: file, companyId: '' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name, text: note || `Here’s a quick profile of ${c.name}.` }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  viewFile(fid); toast('Use Share / Save to email it.');
}
/* ---------- events ---------- */
$('#scrim').addEventListener('click', closeAll);
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#viewer').hidden) $('#viewer').hidden = true; else if ((S.open || S.openP) && !S.editC && !S.editP) closeAll(); } });
document.addEventListener('change', async e => {
  if (e.target.id === 'mpbrief') { const b = S.briefings.find(x => x.id === e.target.value); if (b) { $('#mpreq').value = String(b.request || b.data?.title || ''); if (!$('#mpclient').value && b.client) $('#mpclient').value = b.client; } return; }
  if (e.target.id === 'logoup') { const c = byId(S.open), f = e.target.files[0]; if (c && f) { const st = await storeFile(f, c.id, 'Logo - ' + f.name); await put('companies', { ...c, logoId: st.id }); toast('Logo saved: it appears on client briefs'); renderDrawer(); } return; }
  if (e.target.id !== 'mupload') return; const c = byId(S.open); if (!c) return;
  for (const f of e.target.files) await storeFile(f, c.id);
  toast(e.target.files.length + ' file(s) attached'); renderDrawer();
});
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  try {
    if (a === 'done') { const n = S.news.find(x => x.id === id); if (n) { await put('news', { ...n, read: !n.read }); render(); } return; }
    if (a === 'star') { const n = S.news.find(x => x.id === id); if (n) { const on = !n.starred; await put('news', { ...n, starred: on, savedAt: on ? now() : '' }); toast(on ? 'Saved. Find it under Saved.' : 'Removed from Saved'); render(); } return; }
    if (a === 'askn') { const n = S.news.find(x => x.id === id); if (!n) return; closeAll(); ask(`${label(n)}: "${n.headline}". ${n.summary || ''}\nWhat opening does this create for LimeOwl or my customers, and who in the Bullpen should I connect them with?`); return; }
    if (a === 'open' && S.selMode && t.closest('#dgrid')) { toggleSel(id); return; }
    if (a === 'open') { openCompany(id); return; }
    if (a === 'selmode') { S.selMode = !S.selMode; renderDir(); return; }
    if (a === 'selclear') { S.sel = []; renderDir(); return; }
    if (a === 'bkopen') { if (!S.bk) S.bkBrand = null; S.bk = true; S.selMode = true; renderDir(); $('#bkq')?.focus(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (a === 'bkclose') { S.bk = false; renderDir(); return; }
    if (a === 'bkadd') { if (!S.sel.includes(id)) S.sel.push(id); $('#bkq').value = ''; renderDir(); $('#bkq').focus(); return; }
    if (a === 'bkrem') { S.sel = S.sel.filter(x => x !== id); renderDir(); return; }
    if (a === 'bkup' || a === 'bkdown') { const i = S.sel.indexOf(id), j = i + (a === 'bkup' ? -1 : 1); if (i >= 0 && j >= 0 && j < S.sel.length) { [S.sel[i], S.sel[j]] = [S.sel[j], S.sel[i]]; renderDir(); } return; }
    if (a === 'bkdoss') { const need = S.sel.map(byId).filter(c => c && !c.dossier); if (!hasKey()) { toast('Add your Claude API key in Settings first.'); return; } t.disabled = true; for (const c of need) await runDossiers(true, c.id); renderDir(); return; }
    if (a === 'bkgo') { t.disabled = true; try { await makeBooklet(); } finally { t.disabled = false; } return; }
    if (a === 'fbulk') { $('#fbulkbox').hidden = !$('#fbulkbox').hidden; return; }
    if (a === 'fbulkgo') { const ev = $('#fbev').value.trim(), tg = splitTags($('#fbtags').value); if (!ev && !tg.length) { toast('Type an event or some tags first.'); return; }
      const ids = S.fshown || []; for (const fid of ids) { const f = S.files.find(x => x.id === fid); if (!f) continue; const up = { ...f }; if (ev) up.event = ev; if (tg.length) up.tags = [...new Set([...(f.tags || []), ...tg])]; await put('files', up);
        const c = byId(f.companyId); if (c && (ev && !(c.events || []).includes(ev) || tg.some(x => !(c.tags || []).includes(x)))) await put('companies', { ...byId(f.companyId), events: ev ? [...new Set([...(c.events || []), ev])] : (c.events || []), tags: [...new Set([...(c.tags || []), ...tg])].slice(0, 25) }); }
      $('#fbulkbox').hidden = true; toast(`Tagged ${ids.length} file${ids.length === 1 ? '' : 's'}`); renderFiles(); return; }
    if (a === 'fnew') { const pick = [...document.querySelectorAll('[data-newf]')].filter(x => x.checked).map(x => S.unmatched[+x.dataset.newf]).filter(Boolean); if (!pick.length) { toast('Tick at least one file.'); return; }
      if (!hasKey()) { toast('Add your Claude API key in Settings first.'); return; }
      S.handoff = pick; S.unmatched = []; $('#fmatchst').textContent = ''; location.hash = 'add'; setTimeout(() => { $('#astatus').textContent = `Reading ${pick.length} file${pick.length === 1 ? '' : 's'} from Files…`; $('#aread').click(); }, 300); return; }
    if (a === 'pz') { pdfZoomAction(id); return; }
    if (a === 'bspell') { const cur = readBriefForm() || S.briefings.find(x => x.id === id); if (!cur) return; t.disabled = true; t.textContent = 'Spelling out…';
      const toks = briefAbbrs(cur); let text = ''; walkStrings(cur.data, x => { text += ' ' + x; return x; });
      const pairs = await glossaryFor({ name: cur.client || '' }, text); const gl = Object.fromEntries(pairs.filter(([k]) => toks.includes(k)));
      const data = defineOnFirstUse(cur.data, gl); await put('briefings', { ...cur, data }); briefsView();
      const left = toks.filter(k => !(k in gl)); toast(left.length ? `Spelled out ${Object.keys(gl).length} on first use. Couldn’t find a meaning for ${left.join(', ')}: edit those by hand.` : `Spelled out ${Object.keys(gl).length} acronyms on first use.`); return; }
    if (a === 'fullscan') { viewFile(id, true); return; }
    if (a === 'fcheck') { t.disabled = true; try { await checkAllFiles(); } finally { t.disabled = false; } return; }
    if (a === 'fev') { S.fev = id; renderFiles(); return; }
    if (a === 'tag') { S.tag = S.tag === id ? '' : id; renderDir(); return; }
    if (a === 'close') { closeAll(); return; }
    if (a === 'mailprof') { S.mailFor = id; renderDrawer(); $('#mpclient')?.focus(); return; }
    if (a === 'mailno') { S.mailFor = null; renderDrawer(); return; }
    if (a === 'mailgo') { if (!S.settings.ownerEmail) { toast('Add your email in Settings → You first.'); return; } const c = byId(id); t.disabled = true; try {
      const client = $('#mpclient').value.trim(), need = $('#mpreq').value.trim(), exp = $('#mpexp').value.trim(); let why = $('#mpwhy').value.trim();
      if (need && !why && hasKey()) { toast('Writing why they fit…'); try { why = await draftWhy(c, need, client); $('#mpwhy').value = why; } catch {} }
      if (exp !== (c.experience || '')) await put('companies', { ...byId(id), experience: exp });
      await emailProfile(byId(id), client, $('#mpnote').value.trim(), $('#mpdirect').checked, why, exp); S.mailFor = null; renderDrawer(); } finally { t.disabled = false; } return; }
    if (a === 'mpwhy') { const need = $('#mpreq').value.trim(); if (!need) { toast('Add what the customer needs first.'); $('#mpreq').focus(); return; } if (!hasKey()) { toast('Add your Claude API key in Settings first.'); return; } t.disabled = true; t.textContent = 'Writing…'; try { $('#mpwhy').value = await draftWhy(byId(id), need, $('#mpclient').value.trim()); } catch (err) { toast('Couldn’t write it: ' + err.message); } finally { t.disabled = false; t.textContent = 'Draft with Claude'; } return; }
    if (a === 'medrm') { const c = byId(S.open); const m = c?.dossier?.media; if (!m) return; m.images = m.images.filter(i => i.id !== id); await put('companies', { ...c, dossier: { ...c.dossier, media: m } }); renderDrawer(); return; }
    if (a === 'medok') { const c = byId(S.open); const m = c?.dossier?.media; const im = m?.images.find(i => i.id === id); if (!im) return; im.client = t.checked; if (im.client && !im.fileId) toast('This picture can’t be saved to the iPad, so it can show in the app but not in PDFs.'); await put('companies', { ...c, dossier: { ...c.dossier, media: m } }); return; }
    if (a === 'viewimg') { const c = byId(S.open); const im = c?.dossier?.media?.images.find(i => i.id === id); if (!im) return; if (im.fileId) viewFile(im.fileId); else if (im.url) { const v = $('#viewer'); v.hidden = false; v.innerHTML = `<header><b>${esc(im.caption || c.name)}</b><span class="sacts" style="margin:0">${im.source ? link(im.source, 'Source page') : ''}<button class="btn sm" data-act="closeview">Close</button></span></header><div class="body"><img src="${esc(im.url)}" alt="" referrerpolicy="no-referrer"></div>`; } return; }
    if (a === 'projjump') { closeAll(); S.projOpen = id; location.hash = 'projects'; return; }
    if (a.startsWith('proj') && await projAction(a, id, t)) return;
    if (a === 'bopen') { S.briefOpen = id; briefsView(); $('#beditor').scrollIntoView({ behavior: 'smooth' }); return; }
    if (a === 'bclose') { const b = readBriefForm(); if (b) await put('briefings', b); S.briefOpen = null; briefsView(); return; }
    if (a === 'bpdf') { const b = readBriefForm() || S.briefings.find(x => x.id === id); if (b) { await put('briefings', b); await makePdf(b); } return; }
    if (a === 'bdel') { if (t.dataset.sure) { await del('briefings', id); S.briefOpen = null; briefsView(); toast('Brief deleted'); } else { t.dataset.sure = '1'; t.textContent = 'Tap again to delete'; } return; }
    if (a === 'badd') { const b = readBriefForm(); if (!b) return; const c = b.data.candidates[+id]; const cid = await upsertCompany({ name: c.name, website: c.website, summary: c.what, hq: c.location, capabilities: c.what, tags: [] }, { note: `Found while researching the brief “${b.data.title}”${c.source ? ' (' + c.source + ')' : ''}` }); c.companyId = cid; await put('briefings', b); briefsView(); toast(c.name + ' added to the Bullpen'); setTimeout(() => runDossiers(false), 1500); return; }
    if (a === 'baddc') { const b = readBriefForm(); if (!b) return; const c = b.data.considered[+id]; const cid = await upsertCompany({ name: c.name, summary: '', tags: [] }, { note: `Considered for the brief “${b.data.title}”: ${c.reason}` }); c.companyId = cid; await put('briefings', b); briefsView(); toast(c.name + ' added to the Bullpen'); setTimeout(() => runDossiers(false), 1500); return; }
    if (a === 'mkbrief') { const m = S.chat[+id]; if (m) newBriefFrom(m.text); return; }
    if (a === 'doss') { runDossiers(true, id); return; }
    if (a === 'fit') { const c = byId(id); closeAll(); ask(`What kinds of customer problems is ${c?.name} best for, and which other Bullpen companies pair well with them?`); return; }
    if (a === 'editc') { S.editC = true; renderDrawer(); return; }
    if (a === 'canc') { S.editC = false; renderDrawer(); return; }
    if (a === 'savec') { const c = byId(S.open), form = $('#cform'), o = formObj(form); if (!o.name) { toast('A company needs a name.'); return; }
      await put('companies', { ...c, ...o, tags: splitTags(o.tags), technologies: splitTags(o.technologies), watch: form.watch.checked, updatedAt: now() }); S.editC = false; toast('Saved'); render(); return; }
    if (a === 'addnote') { const c = byId(S.open), v = $('#nnote').value.trim(); if (!v) return; await put('companies', { ...c, notes: [...(c.notes || []), { at: now(), text: v }], updatedAt: now() }); toast('Note added'); renderDrawer(); return; }
    if (a === 'delc') { S.confirm = true; renderDrawer(); return; }
    if (a === 'delno') { S.confirm = false; renderDrawer(); return; }
    if (a === 'delyes') { const c = byId(S.open); for (const p of peopleOf(c.id)) await del('people', p.id); for (const f of filesOf(c.id)) await del('files', f.id); await del('companies', c.id); toast('Deleted ' + c.name); closeAll(); render(); return; }
    if (a === 'view') { viewFile(id); return; }
    if (a === 'share') { shareFile(id); return; }
    if (a === 'closeview') { $('#viewer').hidden = true; $('#viewer').innerHTML = ''; return; }
    if (a === 'delf') { const f = S.files.find(x => x.id === id); if (f && t.dataset.sure) { await del('files', id); toast('Deleted ' + f.name); renderDrawer(); } else { t.dataset.sure = '1'; t.textContent = 'Delete?'; } return; }
    if (a === 'openp') { S.openP = id; S.editP = false; renderPerson(); return; }
    if (a === 'closep') { S.openP = null; renderPerson(); return; }
    if (a === 'addp') { S.newPCompany = id; S.openP = 'new'; S.editP = true; renderPerson(); return; }
    if (a === 'editp') { S.editP = true; renderPerson(); return; }
    if (a === 'cancp') { S.editP = false; if (S.openP === 'new') S.openP = null; renderPerson(); return; }
    if (a === 'savep') { const o = formObj($('#pform')); if (!o.name) { toast('A person needs a name.'); return; }
      const isNew = S.openP === 'new', ex = isNew ? { id: uid(o.name), addedAt: now() } : S.people.find(x => x.id === S.openP);
      await put('people', { ...ex, ...o }); S.editP = false; S.openP = ex.id; toast('Saved'); render(); return; }
    if (a === 'delp') { const p = S.people.find(x => x.id === S.openP); if (p) { await del('people', p.id); toast('Deleted ' + p.name); S.openP = null; render(); } return; }
    if (a === 'askp') { const p = S.people.find(x => x.id === S.openP); if (!p) return; closeAll(); ask(`Tell me about ${p.name} (${p.title || ''} at ${byId(p.companyId)?.name || ''}) from what's in the Bullpen, and which customer needs they could help with.`); return; }
    if (a === 'chgok') { const c = S.changes.find(x => x.id === id); if (c) { await applyChange(c); toast('Updated'); render(); } return; }
    if (a === 'chgno') { const c = S.changes.find(x => x.id === id); if (c) { await put('changes', { ...c, status: 'skipped' }); render(); } return; }
    if (a === 'morep') { const i = +id; S.drafts[i] = readDraft(i); S.drafts[i].people.push({}); renderDrafts(); return; }
    if (a === 'rmp') { const [i, j] = id.split(':').map(Number); S.drafts[i] = readDraft(i); S.drafts[i].people.splice(j, 1); renderDrafts(); return; }
    if (a === 'dropdraft') { S.drafts.splice(+id, 1); renderDrafts(); return; }
    if (a === 'saveall') { const all = S.drafts.map((_, i) => readDraft(i)); const ok = all.filter(d => d.name), skip = all.length - ok.length; t.disabled = true;
      for (const [k, d] of ok.entries()) { t.textContent = `Saving ${k + 1} of ${ok.length}…`; await saveDraftData(d); }
      S.drafts = all.filter(d => !d.name); renderDrafts(); render(); toast(`${ok.length} saved to the Bullpen${skip ? `; ${skip} without a name left to review` : ''}`); setTimeout(() => runDossiers(false), 1500); return; }
    if (a === 'savedraft') { const i = +id, d = readDraft(i); if (!d.name) { toast('Give the company a name first.'); return; } t.disabled = true;
      await saveDraftData(d);
      S.drafts.splice(i, 1); renderDrafts(); toast(d.name + ' is in the Bullpen'); render(); setTimeout(() => runDossiers(false), 1500); return; }
    if (a === 'savedraft_old') {
      const ev = String(d.event || '').trim(), adv = String(d.advertised || '').trim(); const cid = await upsertCompany(d, { event: ev, advertised: adv, note: [d.note, d.handwritten ? 'Handwritten on the material: ' + d.handwritten : ''].filter(Boolean).join('\n') }); for (const p of d.people) await addPerson(cid, p, d.event); for (const f of d.files || []) await storeFile(f, cid, undefined, { event: ev, advertised: adv });
      S.drafts.splice(i, 1); renderDrafts(); toast(d.name + ' is in the Bullpen'); render(); setTimeout(() => runDossiers(false), 1500); return; }
  } catch (err) { toast(err?.name === 'QuotaExceededError' ? 'This device is out of space for the Bullpen. Export a backup and delete old files.' : 'Something went wrong: ' + (err?.message || err)); }
});

/* ---------- start ---------- */
$('#today').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
(async () => {
  try { await DB.open(); } catch { document.querySelector('main').innerHTML = '<div class="empty" style="margin-top:30px"><h3>Storage isn’t available.</h3><p>Open the Bullpen in Safari (not a private window) and add it to your Home Screen.</p></div>'; return; }
  for (const s of ['companies', 'people', 'news', 'changes', 'files', 'briefings', 'projects']) S[s] = await DB.all(s);
  for (const m of await DB.all('meta')) S.meta[m.id] = m.v;
  S.settings = { ...DEFAULTS, ...(S.meta.settings || {}) };
  try { await autoAttach(); } catch {}
  if ($('#aevent') && S.meta.lastEvent) $('#aevent').value = S.meta.lastEvent; if (S.meta.lastBatchTags) $('#abtags').value = S.meta.lastBatchTags; fillEvList();
  applyTheme(S.settings.theme || 'auto');
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {}
  route(); renderLog(); renderDrafts();
  if (S.meta.lastBackup && days(S.meta.lastBackup) > 7 && S.companies.length) toast('It’s been a week since your last backup. Export one from Settings.');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
  setTimeout(() => runDossiers(false), 4000);
})();
})();
