/* =====================================================================
   app.js – Martin: denní plank 1–2 minuty ve střídajících se variantách
   (přední strana, boky, zadní řetězec, antirotace, třísla, dynamika), progrese podle
   zpětné vazby, hubnutí, připomínky pitného režimu, volitelný AI trenér (Claude Sonnet 5.5,
   záloha OpenAI GPT-6 Luna). Data jen v tomto zařízení (localStorage).
   API klíče zvlášť, nejdou do zálohy.
   ===================================================================== */
'use strict';

const STORE_KEY = 'martin_cviceni_v1';
const OAI_KEY_STORE = 'martin_openai_key';
const CL_KEY_STORE = 'martin_claude_key';
const EX = window.CVIKY.by, DNY = window.CVIKY.dny;

/* ------------------------------ stav ------------------------------ */
const DEF = () => ({
  v: 2,
  level: 0,                 // úroveň L (desetinné číslo; zpětná vazba ji posouvá) – určuje délku planku a odemčené varianty
  skip: {},                 // varianty, které nechci zařazovat {id: 1}
  dayIdx: 0,                // které zaměření je na řadě
  challenge: null,          // 30denní výzva {start: 'RRRR-MM-DD'}
  sessions: [],             // {date, day, sec, held, min, fb, l0, l1, items:[id], done, total}; old = záznam z původního tréninku
  weights: [],              // {d, kg}
  goal: { start: null, startDate: null, target: null, targetDate: null, perDay: 0.1, height: null },
  settings: { maxSec: 120, prep: 5, breath: 'vis', shoulder: 'mirne', sound: true, voice: true, drinkNag: true, remindTimes: ['09:00', '13:00', '17:00'], trainTime: '18:30' },
  ai: { month: '', calls: 0, tokIn: 0, tokOut: 0, model: null, last: '', lastDate: '' },
  lastDecayFor: null
});
let S = load();
function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw), d = DEF();
      const o = Object.assign(d, s, { goal: Object.assign(d.goal, s.goal), settings: Object.assign(d.settings, s.settings), ai: Object.assign(d.ai, s.ai) });
      if (!o.skip || typeof o.skip !== 'object') o.skip = {};
      if ((s.v || 1) < 2) {
        /* přechod z původního 15–30min tréninku na denní plank: historie, váha a nastavení zůstávají,
           úroveň začíná znovu (měří něco jiného); původní data se jednou uloží stranou */
        try { if (!localStorage.getItem(STORE_KEY + '_pred_plankem')) localStorage.setItem(STORE_KEY + '_pred_plankem', raw); } catch (e) {}
        o.v = 2; o.oldLevel = s.level || 0; o.level = 0; o.dayIdx = 0; o.lastDecayFor = null;
        delete o.exOff; delete o.settings.maxMin;
        o.sessions.forEach(x => { if (x.sec == null) x.old = 1; });
        try { localStorage.setItem(STORE_KEY, JSON.stringify(o)); } catch (e) {}
      }
      return o;
    }
  } catch (e) {}
  return DEF();
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { toast('⚠️ Nepodařilo se uložit data'); } }

/* ------------------------------ pomůcky ------------------------------ */
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function dateStr(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function parseD(iso) { return new Date(iso + 'T12:00:00'); }
function daysBetween(a, b) { return Math.round((parseD(b) - parseD(a)) / 864e5); }
function addDays(iso, n) { const d = parseD(iso); d.setDate(d.getDate() + n); return dateStr(d); }
const MES = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
const DNYT = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota'];
function fmtD(iso, long) { const d = parseD(iso); return long ? d.getDate() + '. ' + MES[d.getMonth()] + ' ' + d.getFullYear() : d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }
function num(v, dec) { return (+v).toFixed(dec == null ? 1 : dec).replace('.', ','); }
function pnum(v) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }
function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function plural(n, a, b, c) { return n === 1 ? a : (n >= 2 && n <= 4 ? b : c); }
function dayOfYear() { const d = new Date(); return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); }
function toast(msg, ms) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), ms || 2600);
}
function modal(html) { $('#modalRoot').innerHTML = '<div class="modalbg" onclick="if(event.target===this)closeModal()"><div class="modal">' + html + '</div></div>'; }
function closeModal() { $('#modalRoot').innerHTML = ''; }

/* ======================= varianty planku, úroveň a sestavení ======================= */
const FB = [
  null,
  { e: '😵', t: 'Velmi těžké', s: 'Forma padala nebo jsem to nevydržel – uber', d: -1.0 },
  { e: '😓', t: 'Těžké', s: 'Čistě, ale na hraně – nech to, nebo uber kousek', d: -0.2 },
  { e: '🙂', t: 'Akorát', s: 'Čistá forma, klidný dech – přidej trošičku', d: 0.25 },
  { e: '😎', t: 'Snadné', s: 'Šlo to dobře – přidej trochu', d: 0.6 },
  { e: '🚀', t: 'Velmi snadné', s: 'Příště mi naložte mnohem víc', d: 1.5 }
];
const LMIN = -4, LMAX = 15, TMIN = 60, TMAX = 120, TESTCAP = 120;
const allowed = e => !(S.settings.shoulder === 'prisne' && e.sh > 0);
const unlocked = e => (e.unlock || 0) <= S.level;
const usable = e => !!e && unlocked(e) && !S.skip[e.id];
function lvlTxt(l) { return num(Math.max(0, l + 1), 1); }   // zobrazujeme od 1
/* náhrada bez opory o ruce (první použitelná) */
function altOf(e) { return [].concat(e.alt || []).map(id => EX[id]).find(a => usable(a) && allowed(a)) || null; }
/* délka planku: 1:00 na úrovni 1, +4 s za každou úroveň, strop podle nastavení (nejvýš 2:00).
   Těžší varianty (delší páka, méně opor) se odemykají rychleji, než roste čas – obtížnost má dělat páka, ne délka. */
function levelSec(l) { return clamp(Math.round((TMIN + 4 * l) / 5) * 5, TMIN, clamp(S.settings.maxSec || TMAX, TMIN, TMAX)); }
function targetSec(over) { return over || levelSec(S.level); }

/* vybere variantu pro slot: kandidáti jdou od nejtěžší; bere první odemčenou, která dnes ještě nebyla.
   Ulehčené varianty (easy) jen tehdy, když nic jiného odemčeno není. */
function pick(cands, used) {
  const ok = [];
  cands.map(id => EX[id]).filter(usable).forEach(e => { const x = allowed(e) ? e : altOf(e); if (x && ok.indexOf(x) < 0) ok.push(x); });
  if (!ok.length) return null;
  return ok.find(e => !used[e.id] && !e.easy) || ok.find(e => !e.easy) || ok[0];
}
/* rozdělí T sekund mezi varianty podle vah, po 5 s; pravá a levá strana vždy stejně. null = vyšly by moc krátké úseky */
function distribute(segs, T) {
  const sw = segs.reduce((a, s) => a + s.w, 0);
  const out = segs.map(s => { const n = EX[s.id].sides ? 2 : 1; return { id: s.id, n, d: Math.max(5, Math.round(T * s.w / sw / n / 5) * 5) }; });
  if (out.length > 1 && out.some(o => o.d < 10)) return null;
  let diff = T - out.reduce((a, o) => a + o.d * o.n, 0), guard = 0;
  while (diff !== 0 && guard++ < 60) {
    const step = diff > 0 ? 5 : -5;
    const c = out.filter(o => (o.n === 1 || Math.abs(diff) >= 10) && o.d + step >= 10).sort((a, b) => step > 0 ? a.d - b.d : b.d - a.d)[0];
    if (!c) break;
    c.d += step; diff -= step * c.n;
  }
  return out;
}
function buildPlan(dayIdx, over) {
  const di = ((dayIdx % DNY.length) + DNY.length) % DNY.length, day = DNY[di], used = {};
  if (day.test) {            // test: jedna varianta v čisté formě co nejdéle, strop 2:00
    const e = pick(day.slots[0].c, used) || EX[allowed(EX['plank-kolena']) ? 'plank-kolena' : 'dead-bug'];
    return { day, dayIdx: di, test: true, segs: [{ id: e.id, n: 1, d: TESTCAP }], T: TESTCAP };
  }
  const T = targetSec(over);
  let segs = [];
  day.slots.forEach(sl => { const e = pick(sl.c, used); if (e) { used[e.id] = 1; segs.push({ id: e.id, w: sl.w }); } });
  if (!segs.length) segs = [{ id: allowed(EX['plank-kolena']) ? 'plank-kolena' : 'dead-bug', w: 1 }];
  segs = segs.reduce((a, s) => { const l = a[a.length - 1]; if (l && l.id === s.id) l.w += s.w; else a.push({ id: s.id, w: s.w }); return a; }, []);   // stejné po sobě sloučit
  let parts = distribute(segs, T);
  while (!parts && segs.length > 1) { segs.pop(); parts = distribute(segs, T); }
  return { day, dayIdx: di, segs: parts, T: parts.reduce((a, o) => a + o.d * o.n, 0) };
}
function planSteps(p) {
  const st = [];
  p.segs.forEach(s => {
    if (s.n === 2) { st.push({ t: 'ex', id: s.id, d: s.d, side: 'Pravá strana' }); st.push({ t: 'ex', id: s.id, d: s.d, side: 'Levá strana' }); }
    else st.push({ t: 'ex', id: s.id, d: s.d, side: '' });
  });
  return st;
}
function exTags(e) { return (e.dyn ? '<span class="tag new">pohyb</span>' : '') + (e.sh ? '<span class="tag sh">předloktí</span>' : ''); }

/* ============================== připomínky ============================== */
const DRINK = [
  '💧 Hodně pij! Napij se hned teď – celá sklenice vody.',
  '💧 Napij se! Měj láhev vody pořád na očích.',
  '💧 Než si sedneš k práci, vypij sklenici vody.',
  '💧 Žízeň = už pozdě. Napij se teď.',
  '💧 Ke každému jídlu sklenici vody. A teď jednu navíc!',
  '💧 Voda pomáhá hubnout i regeneraci po cvičení. Napij se!',
  '💧 Dnes cíl: aspoň 2,5 litru vody. Napij se!'
];
const RULES = [
  '🚫 Dnes žádné brambůrky – ani „jen pár“.',
  '🍬 Sladkosti dnes nech být. Když chuť, tak ovoce.',
  '🍟 Nic smaženého – raději vařené, pečené nebo grilované.',
  '🥤 Žádné slazené pití – voda, minerálka, neslazený čaj.',
  '🍺 Pivo dnes vynech – má spoustu kalorií a zpomaluje hubnutí.',
  '🍫 Na sladké nechoď – za 15 minut chuť přejde.',
  '🥨 Chuť na slané? Napij se vody a dej si zeleninu, ne brambůrky.'
];

/* ============================== render: Dnes ============================== */
let todayOver = null, todayDay = null;
function lastSession() { return S.sessions.length ? S.sessions[S.sessions.length - 1] : null; }
function doneToday() { return S.sessions.some(s => s.date === dateStr()); }
function weekCount() {
  const t = new Date(); const dow = (t.getDay() + 6) % 7; const mon = addDays(dateStr(), -dow);
  return S.sessions.filter(s => s.date >= mon).length;
}
function streak() {
  const set = new Set(S.sessions.map(s => s.date)); let d = dateStr(), n = 0;
  if (!set.has(d)) d = addDays(d, -1);
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function renderHeader() {
  const d = new Date();
  $('#today').textContent = DNYT[d.getDay()] + ' ' + fmtD(dateStr(), true);
  $('#lvlBadge').textContent = '💪 Úroveň ' + lvlTxt(S.level);
}
function renderDnes() {
  const doy = dayOfYear(), di = todayDay != null ? todayDay : S.dayIdx, p = buildPlan(di, todayOver);
  const done = doneToday(), ls = lastSession(), nSt = planSteps(p).length;
  const rules = [RULES[doy % RULES.length], RULES[(doy + 3) % RULES.length]];
  let h = '';
  h += '<div class="card"><h3 style="margin:0;">' + p.day.emoji + ' Dnešní plank: ' + esc(p.day.name) + '</h3>';
  const lt = lastTest();
  if (p.test) h += '<div class="small muted" style="margin-top:4px;">Jednou za kolečko: drž jeden plank v čisté formě, dokud to jde (nejvýš 2:00). Skonči, jakmile klesají boky nebo zadržuješ dech. Podle výsledku se upraví úroveň.' + (lt ? ' Minule: <b style="color:var(--text)">' + mmss(lt.held) + '</b>.' : '') + '</div>';
  else h += '<div class="small muted" style="margin-top:4px;">' + mmss(p.T) + ' čistého času · ' + (nSt > 1 ? nSt + ' ' + plural(nSt, 'část', 'části', 'částí') + ' hned po sobě' : 'vcelku') + ' · ' + esc(p.day.focus) + '</div>';
  if (done) h += '<div class="small" style="margin-top:8px;color:var(--accent);font-weight:700;">✅ Dnes už máš hotovo. Další kolo je dobrovolné – důležité je přijít zase zítra.</div>';
  h += '<div class="chips" style="margin-top:12px;">' + DNY.map((d, i) => '<button class="chip' + (i === p.dayIdx ? ' on' : '') + '" title="' + esc(d.name) + '" onclick="setTodayDay(' + i + ')">' + d.emoji + '</button>').join('') + '</div>';
  if (!p.test) h += '<div class="chips" style="margin-top:8px;">' + [[null, 'Auto'], [60, '1:00'], [90, '1:30'], [120, '2:00']].map(([v, t]) => '<button class="chip' + (todayOver === v ? ' on' : '') + '" onclick="setTodayOver(' + v + ')">' + t + '</button>').join('') + '</div>';
  h += '<div class="blk">' + p.segs.map(s => { const e = EX[s.id]; return '<div class="exl"><span>' + esc(e.name) + exTags(e) + '</span><span class="d">' + (p.test ? 'co nejdéle' : (s.n === 2 ? '2× ' : '') + s.d + ' s') + '</span></div>'; }).join('') + '</div>';
  h += '<button class="btn primary big" style="margin-top:14px;" onclick="startRun()">▶ ' + (p.test ? 'Začít test' : 'Začít plank') + '</button>' +
    '<div class="note" style="margin-top:10px;text-align:center;">Pohled na podlahu · vtáhni břicho · stiskni hýždě a stehna · nádech na 4, výdech na 6</div></div>';
  h += '<div class="grid3"><div class="stat"><span>Tento týden</span><b>' + weekCount() + '×</b></div><div class="stat"><span>Série dní</span><b>' + streak() + '</b></div><div class="stat"><span>Celkem dní</span><b>' + new Set(S.sessions.map(s => s.date)).size + '</b></div></div>';
  h += chalCard(false);
  h += '<div class="card remind"><div class="big">' + esc(DRINK[doy % DRINK.length]) + '</div>' +
    '<div class="small" style="margin-top:8px;">' + esc(rules[0]) + '<br>' + esc(rules[1]) + '</div>' +
    '<div class="rules"><span>🍟 brambůrky</span><span>🍬 sladkosti</span><span>🍳 smažené</span><span>🥤 slazené pití</span><span>🍺 pivo</span></div></div>';
  const w = lastWeight();
  if (w && S.goal.target) {
    const rest = w.kg - S.goal.target;
    h += '<div class="card soft"><div class="row between"><span>⚖️ Poslední váha <b>' + num(w.kg) + ' kg</b></span><span class="muted small">' + (rest > 0 ? 'do cíle ' + num(rest) + ' kg' : '🎉 cíl splněn') + '</span></div></div>';
  } else h += '<div class="card soft small muted">⚖️ Nastav si cíl hubnutí a zapisuj váhu v záložce <b>Váha</b>.</div>';
  if (ls) h += '<div class="small muted" style="text-align:center;margin:8px 0;">Naposledy: ' + fmtD(ls.date) + ' · ' + (FB[ls.fb] ? FB[ls.fb].e + ' ' + FB[ls.fb].t : ls.test ? '🏆 test ' + mmss(ls.held) : 'neohodnoceno') + '</div>';
  $('#v-dnes').innerHTML = h;
}
function setTodayDay(i) { todayDay = i; renderDnes(); }
function setTodayOver(v) { todayOver = v; renderDnes(); }

/* ============================ průvodce plankem ============================ */
let R = null, tickH = null, wakeLock = null;
function startRun() {
  const di = todayDay != null ? todayDay : S.dayIdx, p = buildPlan(di, todayOver);
  R = { p, steps: planSteps(p), i: 0, t0: Date.now(), phase: null, left: 0, total: 0, paused: false, endAt: 0, held: 0, doneN: 0, eased: 0, cueI: 0, cueAt: 0, pushSaid: false, brPh: null };
  requestWake();
  audioInit();
  enterStep();
}
function curStep() { return R && R.steps[R.i]; }
function enterStep() {
  const s = curStep();
  if (!s) return showFeedback();
  R.paused = false;
  const e = EX[s.id], prep = clamp(+S.settings.prep || 5, 3, 10);
  setTimer(R.i === 0 ? prep + 3 : prep, 'prep');
  say(R.p.test ? e.name + '. Drž co nejdéle v čisté formě. Připrav se.' : e.name + (s.side ? ', ' + s.side : '') + '. ' + s.d + ' sekund.' + (R.i === 0 ? ' Připrav se.' : ''));
  renderRun();
}
setInterval(() => { const el = document.getElementById('runEl'); if (el && R) el.textContent = mmss((Date.now() - R.t0) / 1000); }, 1000);
function setTimer(sec, phase) {
  R.phase = phase; R.total = sec; R.left = sec; R.endAt = Date.now() + sec * 1000; R.lastBeep = null;
  clearInterval(tickH); tickH = setInterval(tick, 200);
}
function tick() {
  if (!R || R.paused || !R.phase) return;
  const left = Math.max(0, (R.endAt - Date.now()) / 1000), whole = Math.ceil(left);
  if (whole !== Math.ceil(R.left)) {
    if (whole <= 3 && whole > 0 && R.lastBeep !== whole) { R.lastBeep = whole; beep(880, 0.08, 0.15); vib(30); }
  }
  R.left = left;
  if (R.phase === 'work') { coach(R.total - left, left); breathe(R.total - left); }
  const el = $('#runTimer'); if (el) el.textContent = R.phase === 'prep' ? Math.ceil(left) : mmss(R.p.test ? Math.floor(R.total - left) : Math.ceil(left));
  const bar = $('#runTbar'); if (bar) bar.style.width = (100 * (1 - left / R.total)) + '%';
  if (left <= 0) {
    clearInterval(tickH);
    if (R.phase === 'prep') { beep(1320, 0.18, 0.2); vib(80); setTimer(curStep().d, 'work'); R.cueAt = R.p.test ? 10 : 6; R.pushSaid = false; R.brPh = null; renderRun(); }
    else { beep(660, 0.25, 0.22); setTimeout(() => beep(990, 0.3, 0.22), 260); vib([90, 60, 90]); markDone(); next(); }
  }
}
/* hlasový kouč během výdrže: po 10 s krátký pokyn k technice; v testu hlásí čas; na konci poslední části povzbudí */
const TEST_SAY = { 30: 'Třicet sekund.', 60: 'Jedna minuta.', 90: 'Minuta třicet.' };
function coach(el, left) {
  const s = curStep(), cues = window.CVIKY.hlas[EX[s.id].vc] || [], last = R.i === R.steps.length - 1;
  if (el >= R.cueAt) {
    const at = R.cueAt; R.cueAt += 10;
    if (left > 4) {
      if (R.p.test && TEST_SAY[at]) say(TEST_SAY[at]);
      else if (cues.length && (R.p.test || !(last && left <= 13))) say(cues[R.cueI++ % cues.length]);
    }
  }
  if (!R.p.test && last && !R.pushSaid && R.total >= 20 && left <= 10) { R.pushSaid = true; say('Hlava říká přestaň. Ještě ne. Dýchej.'); }
}
/* dechové tempo: nádech 4 s, výdech 6 s (pomalý výdech uklidňuje; zadržený dech při výdrži zvedá tlak) */
function breathe(el) {
  if (S.settings.breath === 'off') return;
  const c = el % 10, inh = c < 4, box = $('#runBreath');
  if (box) {
    box.querySelector('span').textContent = inh ? 'Nádech ' + (Math.floor(c) + 1) : 'Výdech ' + (Math.floor(c - 4) + 1);
    box.querySelector('i').style.transform = 'scale(' + (inh ? 0.5 + 0.5 * c / 4 : 1 - 0.5 * (c - 4) / 6).toFixed(3) + ')';
  }
  const ph = inh ? 'in' : 'out';
  if (ph !== R.brPh) { R.brPh = ph; if (S.settings.breath === 'zvuk') beep(inh ? 392 : 262, inh ? 0.5 : 0.8, 0.06); }
}
/* forma padá → zbytek části na kolenou (čistých pár vteřin je víc než dlouhé trápení) */
function easeDown() {
  const s = curStep(), k = s && EX[EX[s.id].knee];
  if (!k || !allowed(k) || R.p.test) return;
  s.id = k.id; R.eased++;
  toast('👍 Na kolena – čistá forma je víc než číslo na stopkách.'); say('Na kolena. Drž linii.');
  renderRun();
}
/* započítá odcvičený čas aktuální části (i když ji ukončíš dřív tlačítkem Hotovo) */
function markDone() {
  const s = curStep(); if (!s || R.phase !== 'work') return;
  const sec = Math.round(R.total - R.left);
  if (sec >= 3) { R.held += sec; R.doneN++; }
}
function next() { R.i++; enterStep(); }
function prev() { if (R.i > 0) { R.i--; enterStep(); } }
function togglePause() {
  if (!R) return;
  if (R.paused) { R.paused = false; R.endAt = Date.now() + R.left * 1000; } else R.paused = true;
  renderRun();
}
function swapEx() {
  const s = curStep(), e = EX[s.id], a = altOf(e);
  if (!a) return;
  R.steps.forEach((x, i) => { if (i >= R.i && x.id === e.id) { x.id = a.id; if (!a.sides) x.side = ''; } });
  toast('🔁 Vyměněno za: ' + a.name); enterStep();
}
function setSkip(id, on) {
  if (on) S.skip[id] = 1; else delete S.skip[id];
  save();
  toast(on ? '🚫 „' + EX[id].name + '“ už nezařadím. Vrátíš ji v záložce Varianty.' : '↩ „' + EX[id].name + '“ zase zařazuji.', 3200);
  if (!(R && !R.finished)) renderAll();
}
function renderRun() {
  const s = curStep(); if (!s) return;
  const e = EX[s.id], n = R.steps.length, nx = R.steps[R.i + 1], a = altOf(e), test = R.p.test, kn = !test && e.knee && EX[e.knee] && allowed(EX[e.knee]);
  const tot = R.steps.reduce((x, y) => x + y.d, 0), before = R.steps.slice(0, R.i).reduce((x, y) => x + y.d, 0);
  let h = '<div class="run"><div class="top"><button class="btn sm" onclick="askQuit()">✕</button><div class="lbl"><b>' + esc(R.p.day.emoji + ' ' + R.p.day.name) + '</b>část ' + (R.i + 1) + ' / ' + n + ' · <span id="runEl">' + mmss((Date.now() - R.t0) / 1000) + '</span></div>' +
    '<button class="btn sm" onclick="prev()" title="Zpět">⏮</button><button class="btn sm" onclick="next()" title="Přeskočit">⏭</button></div>' +
    '<div class="bar"><i style="width:' + (100 * before / tot) + '%"></i></div><div class="body">';
  h += '<canvas class="fitanim" data-anim="' + e.id + '" id="runCv"></canvas><div class="phase" id="runPhase"></div>';
  h += '<div class="exname">' + esc(e.name) + '</div>' + (s.side ? '<div class="muted" style="font-weight:700;">' + esc(s.side) + '</div>' : '');
  if (R.phase === 'prep') h += '<div class="small muted" style="text-align:center;margin-top:10px;">Připrav se – ' + s.d + ' s</div><div class="timer prep" id="runTimer">' + Math.ceil(R.left) + '</div>';
  else h += (test ? '<div class="small muted" style="text-align:center;margin-top:10px;">Drž v čisté formě co nejdéle · strop ' + mmss(TESTCAP) + '</div>' : '') + '<div class="timer" id="runTimer">' + mmss(test ? Math.floor(R.total - R.left) : Math.ceil(R.left)) + '</div>';
  h += '<div class="bar" style="margin:0 0 12px;"><i id="runTbar" style="width:0"></i></div>';
  if (R.phase === 'work' && S.settings.breath !== 'off') h += '<div class="breath" id="runBreath"><i></i><span>Nádech 1</span></div>';
  h += '<div class="row" style="justify-content:center;"><button class="btn" onclick="togglePause()">' + (R.paused ? '▶ Pokračovat' : '⏸ Pauza') + '</button><button class="btn" onclick="markDone();next()">' + (test ? 'Konec ✋' : 'Hotovo ✓') + '</button></div>';
  if (kn) h += '<div class="row" style="justify-content:center;margin-top:10px;"><button class="btn sm" onclick="easeDown()">🦵 Forma padá – na kolena</button></div>';
  h += '<div class="small muted" style="text-align:center;margin-top:12px;">' + (test ? 'Skonči, jakmile klesají boky nebo zadržuješ dech.' : nx ? 'Potom: <b style="color:var(--text)">' + esc(EX[nx.id].name) + (nx.side ? ' – ' + esc(nx.side.toLowerCase()) : '') + '</b> · ' + nx.d + ' s' : 'Poslední část 🏁') + '</div>';
  h += '<ul class="cues">' + e.cues.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul><div class="why">💡 ' + esc(e.why) + '</div>';
  h += '<div class="row wrapf" style="margin-top:14px;">' + (a ? '<button class="btn sm" onclick="swapEx()">🔁 Vyměnit (' + esc(a.name) + ')</button>' : '') +
    '<button class="btn sm" onclick="setSkip(\'' + e.id + '\',true)">🚫 Příště nezařazovat</button></div>';
  if (e.sh) h += '<div class="note warn" style="margin-top:8px;">🦾 Opora o předloktí – mírná zátěž ramene. Při bolesti hned přestaň' + (a ? ' a dej „Vyměnit“.' : '.') + '</div>';
  h += '</div></div>';
  $('#runRoot').innerHTML = h;
  const cv = document.getElementById('runCv'); if (cv) cv._label = document.getElementById('runPhase');
  animHold(R.phase === 'work' && !e.dyn);
}
/* při výdrži statické varianty stojí animace v cílové poloze (při přípravě a u pohybových variant běží) */
function animHold(on) { if (window.FitAnim) window.FitAnim.freeze = on ? 1 : null; }
if (window.FitAnim) window.FitAnim.onPhase = (cv, info) => { if (cv._label) cv._label.textContent = info.phase === 'freeze' ? 'Drž a dýchej' : (info.label || ''); };
function askQuit() {
  modal('<h3>Ukončit plank?</h3><p class="small muted">V planku zatím ' + mmss(R.held) + '. Můžeš ho i tak ohodnotit – úroveň se pak upraví.</p>' +
    '<div class="fb"><button onclick="closeModal()">▶ Pokračovat</button><button onclick="closeModal();showFeedback(true)">✔ Ukončit a ohodnotit</button><button class="danger" onclick="closeModal();endRun()">🗑 Zahodit (neukládat)</button></div>');
}
function endRun() { clearInterval(tickH); animHold(false); R = null; $('#runRoot').innerHTML = ''; releaseWake(); try { speechSynthesis.cancel(); } catch (e) {} renderAll(); }
function showFeedback(partial) {
  if (R.p.test) return finishTest();
  clearInterval(tickH); animHold(false);
  R.phase = null; R.partial = !!partial; R.min = Math.max(1, Math.round((Date.now() - R.t0) / 60000));
  say('Hotovo! Jak to šlo?');
  let h = '<div class="run"><div class="body" style="padding-top:28px;"><div style="font-size:48px;text-align:center;">🏁</div><div class="exname" style="text-align:center;">' + (partial ? 'Plank ukončen' : 'Skvělá práce, Martine!') + '</div>' +
    '<div class="muted" style="text-align:center;">V planku ' + mmss(R.held) + ' · ' + esc(R.p.day.name) + '</div><div class="drink">💧 Teď hned vypij sklenici vody!</div>' +
    '<h3 style="margin-top:18px;">Jak náročné to bylo?</h3><div class="note" style="margin-bottom:8px;">Hodnoť podle formy, ne podle času: 40 čistých vteřin je víc než 60 odbytých.</div><div class="fb">';
  for (let i = 1; i <= 5; i++) h += '<button onclick="finishRun(' + i + ')"><span class="e">' + FB[i].e + '</span><span>' + FB[i].t + '<small>' + FB[i].s + '</small></span></button>';
  h += '</div></div></div>';
  $('#runRoot').innerHTML = h;
}
function finishRun(fb) {
  const l0 = S.level, t0 = levelSec(l0);
  let d = FB[fb].d;
  if (R.partial && d > 0) d = d / 2;                       // nedokončený plank přidává jen napůl
  const prevS = lastSession();
  if (fb === 1 && prevS && prevS.fb === 1) d = -1.5;        // podruhé za sebou velmi těžké – uber víc
  if (R.eased && d > 0) d = 0;                             // musel jsi na kolena – nepřidávám
  if (!S.challenge) S.challenge = { start: dateStr() };
  const unlockedBefore = window.CVIKY.list.filter(unlocked).map(e => e.id);
  const ids = []; R.steps.forEach(x => { if (ids.indexOf(x.id) < 0) ids.push(x.id); });
  S.level = clamp(Math.round((l0 + d) * 100) / 100, LMIN, LMAX);
  S.sessions.push({ date: dateStr(), day: R.p.day.id, sec: R.p.T, held: R.held, min: R.min, fb, l0, l1: S.level, items: ids, done: R.doneN, total: R.steps.length });
  S.dayIdx = (R.p.dayIdx + 1) % DNY.length; todayDay = null; todayOver = null;
  save();
  const t1 = levelSec(S.level);
  const nowUnl = window.CVIKY.list.filter(e => unlocked(e) && unlockedBefore.indexOf(e.id) < 0 && allowed(e));
  const nextDay = DNY[S.dayIdx];
  let h = '<div class="run"><div class="body" style="padding-top:28px;"><div style="font-size:48px;text-align:center;">' + FB[fb].e + '</div><div class="exname" style="text-align:center;">Uloženo</div>' +
    '<div class="card"><div class="row between"><span>Úroveň</span><b>' + lvlTxt(l0) + ' → ' + lvlTxt(S.level) + '</b></div>' +
    '<div class="row between" style="margin-top:6px;"><span>Délka planku</span><b>' + (t1 !== t0 ? mmss(t0) + ' → ' + mmss(t1) : mmss(t1)) + '</b></div>' +
    '<div class="small muted" style="margin-top:6px;">' + (R.eased && d === 0 ? 'Šel jsi na kolena – dobře, forma má přednost. Příště stejně.' : d > 0.9 ? 'Příště ti pořádně přidám 🚀' : d > 0.4 ? 'Příště trochu přidám 💪' : d > 0 ? 'Příště jen o chloupek víc.' : d === 0 ? 'Příště stejně.' : d > -0.5 ? 'Příště skoro stejně, jen kousek uberu.' : 'Příště uberu, ať to vydržíš celé 👍') +
    (t1 >= TMAX && d > 0 ? ' Čas už je na stropu 2:00 – dál přidávám jen těžší varianty (páka místo času).' : '') + '</div></div>';
  if (nowUnl.length) h += '<div class="card"><b>🔓 Nově odemčeno:</b><div class="small" style="margin-top:6px;">' + nowUnl.map(e => esc(e.name)).join('<br>') + '</div></div>';
  h += '<div class="card soft small">Zítra: <b>' + nextDay.emoji + ' ' + esc(nextDay.name) + '</b> – ' + esc(nextDay.focus) + '<br>' + esc(RULES[(dayOfYear() + 1) % RULES.length]) + '</div>';
  h += '<button class="btn primary big" onclick="endRun()">Zavřít</button></div></div>';
  $('#runRoot').innerHTML = h;
  R.finished = true;
}
/* test: jak dlouho vydržíš jeden plank v čisté formě (bez dotazu na náročnost – úroveň se řídí výsledkem) */
function lastTest() { const t = S.sessions.filter(s => s.test); return t.length ? t[t.length - 1] : null; }
function bestTest() { return S.sessions.filter(s => s.test).reduce((a, s) => Math.max(a, s.held || 0), 0); }
function finishTest() {
  clearInterval(tickH); animHold(false);
  R.phase = null; R.min = Math.max(1, Math.round((Date.now() - R.t0) / 60000));
  const l0 = S.level, T = levelSec(l0), held = R.held, prevT = lastTest(), id = R.steps[0].id;
  const d = held >= TESTCAP ? 1 : held >= T ? 0.6 : held >= T - 15 ? 0.25 : held >= T - 30 ? 0 : -0.5;
  const unlockedBefore = window.CVIKY.list.filter(unlocked).map(e => e.id);
  if (!S.challenge) S.challenge = { start: dateStr() };
  S.level = clamp(Math.round((l0 + d) * 100) / 100, LMIN, LMAX);
  S.sessions.push({ date: dateStr(), day: R.p.day.id, test: 1, sec: TESTCAP, held, min: R.min, fb: 0, l0, l1: S.level, items: [id], done: held >= 3 ? 1 : 0, total: 1 });
  S.dayIdx = (R.p.dayIdx + 1) % DNY.length; todayDay = null; todayOver = null;
  save();
  say('Hotovo. ' + (held >= 60 ? Math.floor(held / 60) + ' ' + plural(Math.floor(held / 60), 'minuta', 'minuty', 'minut') + ' ' : '') + (held % 60 ? held % 60 + ' sekund.' : ''));
  const nowUnl = window.CVIKY.list.filter(e => unlocked(e) && unlockedBefore.indexOf(e.id) < 0 && allowed(e)), nextDay = DNY[S.dayIdx], t1 = levelSec(S.level);
  let h = '<div class="run"><div class="body" style="padding-top:28px;"><div style="font-size:48px;text-align:center;">🏆</div><div class="exname" style="text-align:center;">' + esc(EX[id].name) + ': ' + mmss(held) + '</div>' +
    '<div class="muted" style="text-align:center;">' + (prevT ? (held >= prevT.held ? '+' : '−') + mmss(Math.abs(held - prevT.held)) + ' proti minulému testu (' + fmtD(prevT.date) + ')' : 'První test – máš výchozí hodnotu.') + '</div>' +
    '<div class="drink">💧 Teď hned vypij sklenici vody!</div>' +
    '<div class="card"><div class="row between"><span>Úroveň</span><b>' + lvlTxt(l0) + ' → ' + lvlTxt(S.level) + '</b></div>' +
    '<div class="row between" style="margin-top:6px;"><span>Délka denního planku</span><b>' + (t1 !== T ? mmss(T) + ' → ' + mmss(t1) : mmss(t1)) + '</b></div>' +
    '<div class="small muted" style="margin-top:6px;">' + (held >= TESTCAP ? 'Čisté 2 minuty. Delší výdrž už moc nepřidá – těžší se plank dělá pákou, ne časem. Přidávám těžší varianty.' :
      'Pro srovnání: ve studii se 168 studenty (18–25 let) vydrželi muži v průměru 1:58, polovina z nich aspoň 1:50.') + '</div></div>';
  if (nowUnl.length) h += '<div class="card"><b>🔓 Nově odemčeno:</b><div class="small" style="margin-top:6px;">' + nowUnl.map(e => esc(e.name)).join('<br>') + '</div></div>';
  h += '<div class="card soft small">Zítra: <b>' + nextDay.emoji + ' ' + esc(nextDay.name) + '</b> – ' + esc(nextDay.focus) + '</div>';
  h += '<button class="btn primary big" onclick="endRun()">Zavřít</button></div></div>';
  $('#runRoot').innerHTML = h;
  R.finished = true;
}
/* zvuk, hlas, vibrace, wake lock */
let AC = null;
function audioInit() { try { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }
function beep(f, dur, vol) {
  if (!S.settings.sound || !AC) return;
  try { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(vol, AC.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + dur + 0.02); } catch (e) {}
}
function vib(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
let csVoice = null;
function say(txt) {
  if (!S.settings.voice || !window.speechSynthesis) return;
  try {
    if (!csVoice) csVoice = speechSynthesis.getVoices().find(v => /^cs/i.test(v.lang)) || null;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt); u.lang = 'cs-CZ'; if (csVoice) u.voice = csVoice; u.rate = 1.05;
    speechSynthesis.speak(u);
  } catch (e) {}
}
async function requestWake() { try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {} }
function releaseWake() { try { if (wakeLock) wakeLock.release(); } catch (e) {} wakeLock = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && R && !R.finished) requestWake(); });

/* ============================== Váha ============================== */
function lastWeight() { const w = S.weights.slice().sort((a, b) => a.d < b.d ? -1 : 1); return w.length ? w[w.length - 1] : null; }
function sortedW() { return S.weights.slice().sort((a, b) => a.d < b.d ? -1 : 1); }
function trend() {   // lineární regrese posledních 21 dní (kg/den)
  const w = sortedW(); if (w.length < 3) return null;
  const lastD = w[w.length - 1].d, pts = w.filter(x => daysBetween(x.d, lastD) <= 21);
  if (pts.length < 3) return null;
  const xs = pts.map(p => daysBetween(pts[0].d, p.d)), ys = pts.map(p => p.kg), n = xs.length;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  if (sxx < 1) return null;
  return { slope: sxy / sxx, span: xs[n - 1] };
}
function goalStats() {
  const g = S.goal, w = lastWeight(), t = dateStr();
  if (g.start == null || g.target == null) return null;
  const sd = g.startDate || t, cur = w ? w.kg : g.start, out = { cur, lost: g.start - cur, left: cur - g.target };
  if (g.perDay > 0) {
    out.planToday = Math.max(g.target, g.start - g.perDay * Math.max(0, daysBetween(sd, t)));
    out.diff = cur - out.planToday;
    out.etaRate = addDays(sd, Math.ceil((g.start - g.target) / g.perDay));
  }
  if (g.targetDate) {
    out.daysLeft = daysBetween(t, g.targetDate);
    if (out.daysLeft > 0 && out.left > 0) out.needPerDay = out.left / out.daysLeft;
  }
  const tr = trend();
  if (tr) { out.trend = tr.slope; if (tr.slope < -0.005 && out.left > 0) out.etaTrend = addDays(w.d, Math.ceil(out.left / -tr.slope)); }
  return out;
}
function renderVaha() {
  const g = S.goal, gs = goalStats(), w = lastWeight();
  let h = '<div class="card"><h3>Zapsat váhu</h3><div class="grid2"><div><label class="f">Datum</label><input type="date" id="wD" value="' + dateStr() + '"></div>' +
    '<div><label class="f">Váha (kg)</label><input id="wKg" inputmode="decimal" placeholder="' + (w ? num(w.kg) : 'např. 92,5') + '"></div></div>' +
    '<button class="btn primary big" style="margin-top:12px;" onclick="logWeight()">Uložit váhu</button><div class="note" style="margin-top:8px;">Važ se ideálně ráno, po záchodě, před jídlem – ať jsou čísla srovnatelná.</div></div>';
  if (gs) {
    h += '<div class="grid3"><div class="stat"><span>Aktuálně</span><b>' + num(gs.cur) + '</b></div><div class="stat"><span>Zhubnuto</span><b>' + (gs.lost >= 0 ? '−' : '+') + num(Math.abs(gs.lost)) + '</b></div><div class="stat"><span>Zbývá</span><b>' + num(Math.max(0, gs.left)) + '</b></div></div>';
    h += '<div class="card">' + weightChart() + '<div class="small" style="margin-top:10px;line-height:1.6;">';
    if (gs.planToday != null) h += 'Podle tempa <b>' + num(g.perDay, 2) + ' kg/den</b> bys dnes měl mít <b>' + num(gs.planToday) + ' kg</b> → jsi ' + (Math.abs(gs.diff) < 0.15 ? '<b style="color:var(--accent)">přesně v plánu</b>' : gs.diff > 0 ? '<b class="warn">' + num(gs.diff) + ' kg nad plánem</b>' : '<b style="color:var(--accent)">' + num(-gs.diff) + ' kg pod plánem 🎉</b>') + '.<br>';
    if (gs.etaRate) h += 'Tímto tempem cíl <b>' + num(g.target) + ' kg</b> padne <b>' + fmtD(gs.etaRate, true) + '</b>.<br>';
    if (g.targetDate) {
      if (gs.daysLeft <= 0) h += 'Cílové datum <b>' + fmtD(g.targetDate, true) + '</b> už je za tebou.<br>';
      else if (gs.needPerDay) h += 'Do <b>' + fmtD(g.targetDate, true) + '</b> (' + gs.daysLeft + ' dní) potřebuješ <b>' + num(gs.needPerDay, 2) + ' kg/den</b> (' + num(gs.needPerDay * 7, 1) + ' kg/týden).' + (gs.needPerDay > 0.15 ? ' <span class="warn">To je hodně rychlé – zvaž pozdější datum.</span>' : '') + '<br>';
    }
    if (gs.trend != null) h += 'Skutečný trend (posl. 3 týdny): <b>' + (gs.trend <= 0 ? '−' : '+') + num(Math.abs(gs.trend * 7), 2) + ' kg/týden</b>' + (gs.etaTrend ? ' → cíl kolem <b>' + fmtD(gs.etaTrend, true) + '</b>' : '') + '.<br>';
    if (g.height) { const bmi = gs.cur / ((g.height / 100) ** 2); h += 'BMI: <b>' + num(bmi) + '</b>.'; }
    h += '</div></div>';
  } else h += '<div class="card soft small muted">Nastav si níže startovní a cílovou váhu – pak uvidíš graf, plán na každý den a odhad, kdy cíle dosáhneš.</div>';
  h += '<div class="card"><h3>🎯 Cíl hubnutí</h3><div class="grid2">' +
    '<div><label class="f">Startovní váha (kg)</label><input id="gS" inputmode="decimal" value="' + (g.start != null ? num(g.start) : '') + '"></div>' +
    '<div><label class="f">Datum startu</label><input type="date" id="gSD" value="' + (g.startDate || dateStr()) + '"></div>' +
    '<div><label class="f">Cílová váha (kg)</label><input id="gT" inputmode="decimal" value="' + (g.target != null ? num(g.target) : '') + '"></div>' +
    '<div><label class="f">Zhubnout do</label><input type="date" id="gTD" value="' + (g.targetDate || '') + '"></div>' +
    '<div><label class="f">Plán: kg za den</label><input id="gP" inputmode="decimal" value="' + (g.perDay != null ? num(g.perDay, 2) : '') + '"></div>' +
    '<div><label class="f">Výška (cm, pro BMI)</label><input id="gH" inputmode="numeric" value="' + (g.height || '') + '"></div></div>' +
    '<div class="note" style="margin-top:8px;">Zdravé a udržitelné tempo je zhruba 0,5–1 kg týdně, tj. <b>0,07–0,14 kg/den</b>.</div>' +
    '<button class="btn primary big" style="margin-top:12px;" onclick="saveGoal()">Uložit cíl</button></div>';
  const ws = sortedW().reverse();
  if (ws.length) h += '<div class="card"><h3>Záznamy</h3>' + ws.slice(0, 60).map(x => '<div class="hist"><span>' + fmtD(x.d, true) + '</span><span><b>' + num(x.kg) + ' kg</b> <button class="btn sm ghost" onclick="delWeight(\'' + x.d + '\')">✕</button></span></div>').join('') + '</div>';
  $('#v-vaha').innerHTML = h;
}
function logWeight() {
  const kg = pnum($('#wKg').value), d = $('#wD').value || dateStr();
  if (!kg || kg < 30 || kg > 300) { toast('Zadej váhu v kg 🙂'); return; }
  S.weights = S.weights.filter(x => x.d !== d); S.weights.push({ d, kg });
  if (S.goal.start == null) { S.goal.start = kg; S.goal.startDate = d; }
  save(); renderVaha(); renderDnes();
  const gs = goalStats();
  toast(gs && gs.diff != null ? (gs.diff <= 0 ? '🎉 Jsi v plánu! Napij se vody.' : 'Zapsáno. Jsi ' + num(gs.diff) + ' kg nad plánem – vydrž!') : 'Zapsáno ✅');
}
function delWeight(d) { if (!confirm('Smazat záznam z ' + fmtD(d, true) + '?')) return; S.weights = S.weights.filter(x => x.d !== d); save(); renderVaha(); }
function saveGoal() {
  const g = S.goal;
  g.start = pnum($('#gS').value); g.startDate = $('#gSD').value || dateStr(); g.target = pnum($('#gT').value);
  g.targetDate = $('#gTD').value || null; g.perDay = pnum($('#gP').value); g.height = pnum($('#gH').value);
  if (g.start != null && g.target != null && g.target >= g.start) toast('Cílová váha má být nižší než startovní 🙂');
  else toast('Cíl uložen ✅');
  if (g.perDay != null && g.perDay > 0.2) toast('⚠️ ' + num(g.perDay, 2) + ' kg/den je hodně – zdravě je to do ~0,14.', 3500);
  save(); renderVaha(); renderDnes();
}
function weightChart() {
  const g = S.goal, ws = sortedW(), W = 340, H = 190, pl = 34, pr = 8, pt = 10, pb = 22;
  const t0 = g.startDate || (ws[0] && ws[0].d) || dateStr();
  let t1 = addDays(dateStr(), 14);
  [g.targetDate, ws.length && ws[ws.length - 1].d].forEach(x => { if (x && x > t1) t1 = x; });
  const gs = goalStats(); if (gs && gs.etaRate && gs.etaRate > t1 && daysBetween(t0, gs.etaRate) < 900) t1 = gs.etaRate;
  const span = Math.max(7, daysBetween(t0, t1));
  const vals = ws.map(x => x.kg).concat([g.start, g.target].filter(v => v != null));
  let lo = Math.min.apply(null, vals) - 1, hi = Math.max.apply(null, vals) + 1;
  if (!isFinite(lo)) { lo = 70; hi = 100; }
  const X = d => pl + (W - pl - pr) * clamp(daysBetween(t0, d) / span, -0.05, 1.05), Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block">';
  for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4, y = Y(v); s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" stroke="#28403a" stroke-width="1"/><text x="' + (pl - 4) + '" y="' + (y + 4) + '" fill="#8fb0a6" font-size="10" text-anchor="end">' + Math.round(v) + '</text>'; }
  s += '<text x="' + pl + '" y="' + (H - 6) + '" fill="#8fb0a6" font-size="10">' + fmtD(t0) + '</text><text x="' + (W - pr) + '" y="' + (H - 6) + '" fill="#8fb0a6" font-size="10" text-anchor="end">' + fmtD(t1) + '</text>';
  if (g.target != null) s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(g.target) + '" y2="' + Y(g.target) + '" stroke="#34d399" stroke-width="1.2" stroke-dasharray="2 3"/><text x="' + (W - pr) + '" y="' + (Y(g.target) - 4) + '" fill="#34d399" font-size="10" text-anchor="end">cíl ' + num(g.target) + '</text>';
  if (g.start != null && g.perDay > 0 && g.target != null) {
    const end = addDays(t0, Math.ceil((g.start - g.target) / g.perDay));
    s += '<line x1="' + X(t0) + '" y1="' + Y(g.start) + '" x2="' + X(end) + '" y2="' + Y(g.target) + '" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="5 4"/>';
  }
  if (g.start != null && g.target != null && g.targetDate) s += '<line x1="' + X(t0) + '" y1="' + Y(g.start) + '" x2="' + X(g.targetDate) + '" y2="' + Y(g.target) + '" stroke="#60a5fa" stroke-width="1.2" stroke-dasharray="1.5 3"/>';
  const tx = X(dateStr()); s += '<line x1="' + tx + '" x2="' + tx + '" y1="' + pt + '" y2="' + (H - pb) + '" stroke="#8fb0a6" stroke-width="0.8" stroke-dasharray="2 2"/>';
  if (ws.length) {
    s += '<polyline fill="none" stroke="#eef6f3" stroke-width="2" points="' + ws.map(x => X(x.d).toFixed(1) + ',' + Y(x.kg).toFixed(1)).join(' ') + '"/>';
    s += ws.map(x => '<circle cx="' + X(x.d).toFixed(1) + '" cy="' + Y(x.kg).toFixed(1) + '" r="2.8" fill="#34d399"/>').join('');
  }
  s += '</svg><div class="tiny muted row wrapf" style="gap:12px;margin-top:4px;"><span>⚪ skutečnost</span><span style="color:#fbbf24">– – plán podle kg/den</span>' + (g.targetDate ? '<span style="color:#60a5fa">··· k cílovému datu</span>' : '') + '<span style="color:#34d399">cíl</span></div>';
  return s;
}

/* ============================== Pokrok ============================== */
const dayById = id => DNY.find(x => x.id === id) || null;
function hms(sec) { sec = Math.round(sec); return sec >= 3600 ? Math.floor(sec / 3600) + ' h ' + Math.floor(sec % 3600 / 60) + ' min' : mmss(sec); }
function heldChart() {
  const ss = S.sessions.filter(s => !s.old && s.held != null).slice(-30); if (ss.length < 2) return '';
  const W = 340, H = 110, pl = 30, pb = 16, pt = 6, mx = Math.max(TMAX, Math.max.apply(null, ss.map(s => s.held)));
  const bw = (W - pl - 4) / ss.length, Y = v => pt + (H - pt - pb) * (1 - v / mx);
  let g = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="display:block">';
  [60, 120].forEach(v => { g += '<line x1="' + pl + '" x2="' + W + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#28403a" stroke-width="1"/><text x="' + (pl - 4) + '" y="' + (Y(v) + 3.5) + '" fill="#8fb0a6" font-size="10" text-anchor="end">' + mmss(v) + '</text>'; });
  ss.forEach((s, i) => { const y = Y(s.held); g += '<rect x="' + (pl + i * bw + 1).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + Math.max(2, bw - 2).toFixed(1) + '" height="' + (H - pb - y).toFixed(1) + '" rx="2" fill="' + (s.held >= s.sec ? '#10b981' : '#fbbf24') + '"/>'; });
  g += '<text x="' + pl + '" y="' + (H - 3) + '" fill="#8fb0a6" font-size="10">' + fmtD(ss[0].date) + '</text><text x="' + W + '" y="' + (H - 3) + '" fill="#8fb0a6" font-size="10" text-anchor="end">' + fmtD(ss[ss.length - 1].date) + '</text></svg>';
  return '<div class="card"><h3>Čas v planku (posledních ' + ss.length + ')</h3>' + g + '<div class="tiny muted" style="margin-top:4px;">🟩 celý plán · 🟨 ukončeno dřív</div></div>';
}
/* 30denní výzva: každý den jeden plank */
function chal() {
  const c = S.challenge; if (!c || !c.start) return null;
  const t = dateStr(), set = new Set(S.sessions.filter(s => !s.old).map(s => s.date)), cells = [];
  for (let i = 0; i < 30; i++) { const d = addDays(c.start, i); cells.push({ d, done: set.has(d), fut: d > t, today: d === t }); }
  const gone = daysBetween(c.start, t);
  return { cells, day: clamp(gone + 1, 1, 30), done: cells.filter(x => x.done).length, over: gone >= 30 };
}
function startChal(ask) { if (ask && !confirm('Začít 30denní výzvu znovu od dneška?')) return; S.challenge = { start: dateStr() }; save(); renderAll(); toast('🗓 30denní výzva začíná dnes'); }
function chalCard(full) {
  const c = chal();
  if (!c) return '<div class="card soft"><div class="row between"><span>🗓 30 dní, každý den jeden plank</span><button class="btn sm" onclick="startChal()">Začít výzvu</button></div></div>';
  const head = c.over ? '🏆 Výzva dokončena: ' + c.done + ' z 30 dní' : '🗓 30denní výzva · den ' + c.day + ' / 30';
  if (!full) return '<div class="card soft"><div class="row between"><span>' + head + '</span><span class="muted small">' + (c.over ? '<button class="btn sm" onclick="startChal(true)">Nová</button>' : 'splněno ' + c.done) + '</span></div></div>';
  return '<div class="card"><h3>' + head + '</h3><div class="cal" style="grid-template-columns:repeat(10,1fr);">' +
    c.cells.map((x, i) => '<div class="' + (x.done ? 'done ' : '') + (x.today ? 'today ' : '') + (x.fut ? 'fut' : '') + '">' + (i + 1) + '</div>').join('') + '</div>' +
    '<div class="note" style="margin-top:10px;">Splněno ' + c.done + ' ' + plural(c.done, 'den', 'dny', 'dní') + '. Nejlíp ráno, než si dáš první kafe. Když den vypadne, nic se neděje – pokračuj další den.</div>' +
    '<button class="btn sm" style="margin-top:10px;" onclick="startChal(true)">Začít znovu od dneška</button></div>';
}
/* co od planku čekat – podle počtu odcvičených dní (poctivě, bez zázraků) */
const STAGES = [
  [0, 'Den 1', 'Zázrak nečekej. Svaly se za den nezmění – nervový systém jen dostal nový úkol.'],
  [2, 'První týden', 'Plank začne být snazší dřív, než zesílíš: mozek přestává plýtvat silou, zapojuje víc vláken a líp je slaďuje. Třes přijde každý den o chlup později.'],
  [7, 'Týdny 2–4', 'Roste vytrvalost celého trupu – ve studiích nejvíc na bocích, pak vpředu, nejméně u zad. Proto se tu střídají zaměření. Nejvíc získá ten, kdo začínal slabší.'],
  [30, 'Po měsíci', 'Pevnější střed, stabilnější bedra, vzpřímenější držení těla. Jakmile dáš čisté 2 minuty, čas už nepřidávej – těžší se plank dělá pákou (zvednutá noha, lokty vpředu), ne délkou.']
];
function stagesCard() {
  const n = new Set(S.sessions.filter(s => !s.old).map(s => s.date)).size;
  let cur = 0; STAGES.forEach((st, i) => { if (n >= st[0]) cur = i; });
  return '<div class="card"><h3>🧭 Co od toho čekat</h3>' + STAGES.map((st, i) => '<div style="padding:6px 0;' + (i === cur ? '' : 'opacity:.5;') + '"><b>' + (i === cur ? '▶ ' : '') + st[1] + '</b><div class="small" style="margin-top:2px;">' + st[2] + '</div></div>').join('') +
    '<div class="blk small"><b>Co plank neumí:</b> nespálí skoro nic (2–5 kcal za minutu – váhu dělá jídlo a chůze), není zárukou proti bolesti zad a na krevní tlak jsou důkazy hlavně pro delší výdrže typu dřep u zdi.</div>' +
    '<div class="blk small"><b>Skrytý bonus:</b> minuta napětí s klidným dechem (nádech na 4, výdech na 6) tělo zklidňuje a trénuje i hlavu – vydržet nepohodlí a neuhnout.</div>' +
    '<div class="tiny muted" style="margin-top:8px;">Podle videa Síla věku – Plank 1 minutu denně.</div></div>';
}
function renderPokrok() {
  const nw = S.sessions.filter(s => !s.old), totalHeld = nw.reduce((a, s) => a + (s.held || 0), 0), best = bestTest();
  let h = '<div class="grid2"><div class="stat"><span>Úroveň</span><b>' + lvlTxt(S.level) + '</b></div><div class="stat"><span>Délka planku teď</span><b>' + mmss(levelSec(S.level)) + '</b></div>' +
    '<div class="stat"><span>V planku celkem</span><b>' + hms(totalHeld) + '</b></div><div class="stat"><span>Nejdelší plank v kuse</span><b>' + (best ? mmss(best) : '–') + '</b></div></div>';
  h += chalCard(true);
  h += heldChart();
  h += stagesCard();
  // kalendář posledních 5 týdnů
  const set = new Set(S.sessions.map(s => s.date)), t = dateStr(), dow = (new Date().getDay() + 6) % 7, startC = addDays(t, -dow - 28);
  h += '<div class="card"><h3>Posledních 5 týdnů</h3><div class="cal">' + ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map(d => '<div style="background:none">' + d + '</div>').join('');
  for (let i = 0; i < 35; i++) { const d = addDays(startC, i); h += '<div class="' + (set.has(d) ? 'done ' : '') + (d === t ? 'today ' : '') + (d > t ? 'fut' : '') + '">' + parseD(d).getDate() + '</div>'; }
  h += '</div></div>';
  // co se odemkne
  const upcoming = window.CVIKY.list.filter(e => !unlocked(e) && allowed(e)).sort((a, b) => a.unlock - b.unlock).slice(0, 4);
  if (upcoming.length) h += '<div class="card"><h3>🔒 Brzy se odemkne</h3>' + upcoming.map(e => '<div class="exl"><span>' + esc(e.name) + '</span><span class="d">úroveň ' + lvlTxt(e.unlock) + '</span></div>').join('') + '</div>';
  // AI trenér
  const hasKey = !!(clKey() || oaiKey());
  h += '<div class="card"><h3>🤖 AI trenér</h3>';
  if (!hasKey) h += '<div class="small muted">Volitelné: vlož Claude API klíč (nebo OpenAI) v Nastavení a trenér ti zhodnotí pokrok, hubnutí a odpoví na otázky (např. „při bočním planku mě bolí rameno, co s tím?“). Stojí zlomky haléře za dotaz.</div>';
  else {
    h += '<button class="btn" onclick="aiReview()">📋 Zhodnoť můj pokrok</button>' +
      '<label class="f">Zeptej se trenéra</label><textarea id="aiQ" placeholder="Např. Při planku mě táhne v bedrech, co dělám špatně?"></textarea><button class="btn" style="margin-top:8px;" onclick="aiAsk()">Zeptat se</button>';
    h += '<div id="aiOut">' + (S.ai.last ? '<div class="ai">' + esc(S.ai.last) + '</div><div class="tiny muted" style="margin-top:4px;">' + fmtD(S.ai.lastDate || dateStr(), true) + '</div>' : '') + '</div>';
  }
  h += '</div>';
  // vynechané varianty
  const sk = Object.keys(S.skip).filter(k => EX[k]);
  if (sk.length) h += '<div class="card"><h3>🚫 Nezařazované varianty</h3>' + sk.map(k => '<div class="exl"><span>' + esc(EX[k].name) + '</span><span class="d"><button class="btn sm ghost" onclick="setSkip(\'' + k + '\',false)">↩ vrátit</button></span></div>').join('') + '</div>';
  // historie
  h += '<div class="card"><h3>Historie</h3>' + (S.sessions.length ? S.sessions.slice().reverse().slice(0, 60).map((s, ri) => {
    const i = S.sessions.length - 1 - ri, d = s.old ? null : dayById(s.day);
    return '<div class="hist"><span>' + fmtD(s.date) + ' ' + (d ? d.emoji : '🏋️') + ' <span class="muted small">' + esc(s.test ? 'Test výdrže' : d ? d.name : 'Původní trénink') + ' · ' + (s.old || s.held == null ? (s.min || 0) + ' min' : mmss(s.held)) + '</span></span><span>' + (FB[s.fb] ? FB[s.fb].e : '') +
      (s.old ? '' : ' <span class="muted small">' + lvlTxt(s.l0) + '→' + lvlTxt(s.l1) + '</span>') + ' <button class="btn sm ghost" onclick="delSession(' + i + ')">✕</button></span></div>';
  }).join('') : '<div class="small muted">Zatím nic – první plank tě čeká na záložce Dnes 💪</div>') + '</div>';
  $('#v-pokrok').innerHTML = h;
}
function delSession(i) {
  const s = S.sessions[i]; if (!s || !confirm('Smazat záznam z ' + fmtD(s.date, true) + '?' + (s.old ? '' : ' (úroveň se vrátí o jeho změnu)'))) return;
  if (!s.old) S.level = clamp(S.level - ((s.l1 || 0) - (s.l0 || 0)), LMIN, LMAX);
  S.sessions.splice(i, 1); save(); renderAll();
}

/* ============================== Varianty ============================== */
function renderCviky() {
  let h = '<div class="note" style="margin-top:6px;">Klepni na variantu pro animaci a techniku. Těžší varianty se odemykají s úrovní; každý den se míchají jinak, aby dostal zabrat celý střed těla – předek, boky i záda.</div>';
  h += '<div class="card soft small"><b>Týdenní kolečko zaměření</b>' + DNY.map((d, i) => '<div style="padding:5px 0;">' + d.emoji + ' ' + esc(d.name) + (i === S.dayIdx ? '<span class="tag new">na řadě</span>' : '') + '<div class="muted tiny">' + esc(d.focus) + '</div></div>').join('') + '</div>';
  window.CVIKY.skupiny.forEach(([c, t]) => {
    const list = window.CVIKY.list.filter(e => e.grp === c);
    h += '<h2>' + t + '</h2><div class="card">' + list.map(e => {
      const locked = !unlocked(e), blocked = !allowed(e), skipped = !!S.skip[e.id];
      return '<div class="exc" id="exc-' + e.id + '"><button class="hd" onclick="toggleExc(\'' + e.id + '\')"><span>' + esc(e.name) + exTags(e) + '</span><span class="d small muted" style="white-space:nowrap;">' +
        (skipped ? '🚫 nezařazuji' : blocked ? '🚫 rameno' : locked ? '🔒 úr. ' + lvlTxt(e.unlock) : e.sides ? '✔ na obě strany' : '✔') + '</span></button><div class="det"></div></div>';
    }).join('') + '</div>';
  });
  $('#v-cviky').innerHTML = h;
}
function toggleExc(id) {
  const el = document.getElementById('exc-' + id), e = EX[id], det = el.querySelector('.det'), a = [].concat(e.alt || []).map(x => EX[x]).filter(Boolean)[0];
  if (el.classList.toggle('open')) {
    det.innerHTML = '<canvas class="fitanim" data-anim="' + id + '"></canvas><div class="phase small" style="text-align:center;color:var(--orange);font-weight:700;min-height:18px;margin-top:4px;"></div>' +
      '<ul class="cues">' + e.cues.map(c => '<li>' + esc(c) + '</li>').join('') + '</ul><div class="why">💡 ' + esc(e.why) + '</div>' +
      (e.sh ? '<div class="note warn" style="margin-top:6px;">🦾 Opora o předloktí/ruce – mírná zátěž ramene.' + (a ? ' Náhrada: ' + esc(a.name) + '.' : '') + '</div>' : '') +
      '<button class="btn sm" style="margin-top:10px;" onclick="setSkip(\'' + id + '\',' + !S.skip[id] + ')">' + (S.skip[id] ? '↩ Zase zařazovat' : '🚫 Nezařazovat') + '</button>';
    const cv = det.querySelector('canvas'); cv._label = det.querySelector('.phase');
  } else det.innerHTML = '';
}

/* ============================== Nastavení ============================== */
function renderNast() {
  const st = S.settings, chipS = (k, v, t) => '<button class="chip' + (st[k] === v ? ' on' : '') + '" onclick="setS(\'' + k + '\',' + (typeof v === 'string' ? '\'' + v + '\'' : v) + ')">' + t + '</button>';
  let h = '<div class="card"><h3>Plank</h3>' +
    '<label class="f">Strop délky (kam až aplikace čas přidává)</label><div class="chips">' + chipS('maxSec', 60, '1:00') + chipS('maxSec', 90, '1:30') + chipS('maxSec', 120, '2:00') + '</div>' +
    '<div class="note" style="margin-top:6px;">Začínáš na 1:00. Těžší varianty se odemykají rychleji, než roste čas (asi +4 s za úroveň) – obtížnost má dělat páka, ne délka. Dnes teď: <b>' + mmss(levelSec(S.level)) + '</b>.</div>' +
    '<label class="f">Čas na přechod mezi variantami</label><div class="chips">' + chipS('prep', 3, '3 s') + chipS('prep', 5, '5 s') + chipS('prep', 8, '8 s') + '</div>' +
    '<label class="f">Dechové tempo při výdrži (nádech 4 s, výdech 6 s)</label><div class="chips">' + chipS('breath', 'off', 'Vypnuto') + chipS('breath', 'vis', 'Na displeji') + chipS('breath', 'zvuk', 'Displej + tichý tón') + '</div>' +
    '<div class="note" style="margin-top:6px;">Nejčastější chyba je zadržený dech. Pomalý výdech tělo zklidňuje a oddaluje únavu.</div>' +
    '<label class="f">Šetření ramene</label><div class="chips">' + chipS('shoulder', 'mirne', 'Mírné (plank na předloktích OK)') + chipS('shoulder', 'prisne', 'Přísné (žádná opora o ruce)') + '</div>' +
    '<div class="note" style="margin-top:6px;">Planky na natažených pažích, přechody do kliku ani výdrže s paží nad hlavou v aplikaci vůbec nejsou. V přísném režimu se planky nahradí cviky vleže (lodička, mrtvý brouk, most, superman, unožování).</div>' +
    '<div class="row between" style="margin-top:12px;"><span>🔊 Zvuky a odpočítávání</span><button class="chip' + (st.sound ? ' on' : '') + '" onclick="setS(\'sound\',' + !st.sound + ')">' + (st.sound ? 'Zapnuto' : 'Vypnuto') + '</button></div>' +
    '<div class="row between" style="margin-top:8px;"><span>🗣 Hlasové pokyny (česky)</span><button class="chip' + (st.voice ? ' on' : '') + '" onclick="setS(\'voice\',' + !st.voice + ')">' + (st.voice ? 'Zapnuto' : 'Vypnuto') + '</button></div>' +
    '<div class="row between" style="margin-top:12px;"><span>Úroveň: <b>' + lvlTxt(S.level) + '</b></span><span><button class="btn sm" onclick="nudgeLevel(-1)">−1</button> <button class="btn sm" onclick="nudgeLevel(1)">+1</button></span></div></div>';
  h += '<div class="card"><h3>💧 Připomínky</h3>' +
    '<div class="row between"><span>„Napij se!“ každých 45 min, když je aplikace otevřená</span><button class="chip' + (st.drinkNag ? ' on' : '') + '" onclick="setS(\'drinkNag\',' + !st.drinkNag + ')">' + (st.drinkNag ? 'Zapnuto' : 'Vypnuto') + '</button></div>' +
    '<div class="note" style="margin-top:10px;">Aby ti telefon připomínal každý den i se zavřenou aplikací, stáhni si připomínky do kalendáře (soubor .ics – otevři ho v telefonu a potvrď přidání do kalendáře).</div>' +
    '<label class="f">Časy připomínek pití a jídelních zákazů</label><div class="grid3">' + st.remindTimes.map((t, i) => '<input type="time" value="' + t + '" onchange="setRemind(' + i + ',this.value)">').join('') + '</div>' +
    '<label class="f">Připomínka planku</label><input type="time" value="' + st.trainTime + '" onchange="setS(\'trainTime\',this.value,true)">' +
    '<button class="btn" style="margin-top:12px;width:100%;" onclick="downloadIcs()">📅 Stáhnout denní připomínky do kalendáře</button></div>';
  const keyBox = (kind, title, has, ph) => '<div style="margin-top:12px;"><b>' + title + '</b>' +
    (has ? '<div class="small" style="margin-top:6px;">✅ Klíč je uložený</div><div class="small muted" id="' + kind + 'Status"></div>' +
      '<div class="row" style="margin-top:8px;"><button class="btn sm" onclick="testKey(\'' + kind + '\')">Ověřit</button><button class="btn sm danger" onclick="removeKey(\'' + kind + '\')">Odebrat klíč</button></div>'
      : '<input id="' + kind + 'Key" type="password" placeholder="' + ph + '" autocomplete="off" style="margin-top:6px;"><button class="btn" style="margin-top:8px;" onclick="saveKey(\'' + kind + '\')">Uložit klíč</button><div class="small muted" id="' + kind + 'Status"></div>') + '</div>';
  h += '<div class="card"><h3>🤖 AI trenér (Claude)</h3><div class="note">Volitelné. Hlavní je <b>Claude</b> – klíč z <b>platform.claude.com → API Keys</b>; v Billing si nastav měsíční limit (např. 2 USD). OpenAI klíč (<b>platform.openai.com → API keys</b>) je jen záloha, když Claude nejde. Klíče se ukládají jen v tomto zařízení a nejdou do zálohy. Jeden dotaz stojí zlomek koruny.</div>' +
    keyBox('cl', 'Claude (hlavní)', !!clKey(), 'sk-ant-...') + keyBox('oai', 'OpenAI (záloha)', !!oaiKey(), 'sk-...') +
    ((clKey() || oaiKey()) ? '<div class="small muted" style="margin-top:10px;">Tento měsíc: ' + (S.ai.month === dateStr().slice(0, 7) ? S.ai.calls + ' dotazů, ' + (S.ai.tokIn + S.ai.tokOut) + ' tokenů' : '0 dotazů') + (S.ai.used ? ' · naposledy odpověděl <b>' + esc(S.ai.used) + '</b>' : '') + '</div>' : '') + '</div>';
  if (window.chatNastCard) h += window.chatNastCard();
  h += '<div class="card"><h3>💾 Záloha dat</h3><div class="note">Data jsou jen v tomto prohlížeči. Občas si stáhni zálohu.</div><div class="row wrapf" style="margin-top:10px;"><button class="btn sm" onclick="exportData()">⬇ Stáhnout zálohu</button><label class="btn sm">⬆ Obnovit ze zálohy<input type="file" accept=".json,application/json" style="display:none" onchange="importData(this)"></label><button class="btn sm danger" onclick="resetAll()">Smazat vše</button></div></div>';
  h += '<div class="note" style="text-align:center;margin:16px 0;">Při ostré bolesti (hlavně v rameni, koleni, zádech) cvik vynech. Aplikace nenahrazuje lékaře ani fyzioterapeuta.</div>';
  $('#v-nast').innerHTML = h;
}
function setS(k, v, quiet) { S.settings[k] = v; save(); if (k === 'drinkNag') setupNag(); if (!quiet) { renderNast(); renderDnes(); } }
function setRemind(i, v) { S.settings.remindTimes[i] = v; save(); }
function nudgeLevel(d) { S.level = clamp(Math.round((S.level + d) * 100) / 100, LMIN, LMAX); save(); renderAll(); }
function downloadIcs() {
  const pad = n => String(n).padStart(2, '0'), d = new Date(), ds = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = (time, sum, desc, i) => { const t = time.replace(':', '') + '00';
    return ['BEGIN:VEVENT', 'UID:martin-cviceni-' + i + '-' + ds + '@local', 'DTSTAMP:' + stamp, 'DTSTART:' + ds + 'T' + t, 'DURATION:PT5M', 'RRULE:FREQ=DAILY', 'SUMMARY:' + sum, 'DESCRIPTION:' + desc,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + sum, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].join('\r\n'); };
  const evs = S.settings.remindTimes.filter(Boolean).map((t, i) => ev(t, ['💧 Napij se! Celá sklenice vody', '💧 Napij se! Žádné brambůrky ani sladkosti', '💧 Napij se! Večer bez piva a slazeného pití'][i % 3],
    'Hodně pij. Dnes žádné brambůrky\\, sladkosti\\, smažené\\, slazené pití ani pivo.', i));
  if (S.settings.trainTime) evs.push(ev(S.settings.trainTime, '🧱 Dnešní plank (1–2 min)', 'Otevři aplikaci Martin – Cvičení a dej si dnešní plank.', 9));
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Martin cviceni//CZ', 'CALSCALE:GREGORIAN'].concat(evs, ['END:VCALENDAR']).join('\r\n');
  dl(new Blob([ics], { type: 'text/calendar' }), 'pripominky-martin.ics');
  toast('📅 Otevři stažený soubor a přidej do kalendáře');
}
function dl(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function exportData() { dl(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }), 'martin-cviceni-zaloha-' + dateStr() + '.json'); }
function importData(inp) {
  const f = inp.files && inp.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => { try { const s = JSON.parse(r.result); if (!s || !Array.isArray(s.sessions)) throw 0; if (!confirm('Přepsat současná data zálohou?')) return; localStorage.setItem(STORE_KEY, JSON.stringify(s)); S = load(); renderAll(); toast('Obnoveno ✅'); } catch (e) { toast('⚠️ To není platná záloha'); } };
  r.readAsText(f);
}
function resetAll() { if (!confirm('Opravdu smazat všechna data (planky, váhu, cíl)?')) return; if (!confirm('Fakt? Nejde to vrátit.')) return; S = DEF(); save(); renderAll(); }

/* ======================= AI: Claude (hlavní) + OpenAI (záloha) ======================= */
const KEY_STORES = { cl: CL_KEY_STORE, oai: OAI_KEY_STORE }, KEY_NAMES = { cl: 'Claude', oai: 'OpenAI' };
const getKey = kind => { try { return localStorage.getItem(KEY_STORES[kind]) || ''; } catch (e) { return ''; } };
function oaiKey() { return getKey('oai'); }
function clKey() { return getKey('cl'); }
function saveKey(kind) { const v = ($('#' + kind + 'Key').value || '').trim(); if (!v) { toast('Vlož klíč 🙂'); return; } try { localStorage.setItem(KEY_STORES[kind], v); } catch (e) {} if (kind === 'oai') S.ai.model = null; save(); renderNast(); renderPokrok(); testKey(kind); }
function removeKey(kind) { if (!confirm('Odebrat ' + KEY_NAMES[kind] + ' klíč z tohoto zařízení?')) return; try { localStorage.removeItem(KEY_STORES[kind]); } catch (e) {} if (kind === 'oai') S.ai.model = null; save(); renderNast(); renderPokrok(); }

// Claude Messages API přímo z prohlížeče (statická aplikace bez build kroku, klíč má jen tohle zařízení)
const CL_API = 'https://api.anthropic.com/v1/messages', CL_MODEL = 'claude-sonnet-5-5';
async function clChat(system, user, maxTok) {
  const r = await fetch(CL_API, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': clKey(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: CL_MODEL, max_tokens: maxTok + 2000, system: system || undefined, messages: [{ role: 'user', content: user }], output_config: { effort: 'low' } }) });
  let body = null; try { body = await r.json(); } catch (e) {}
  if (!r.ok) { const er = (body && body.error) || {}; const err = new Error(er.message || ('HTTP ' + r.status)); err.status = r.status; err.code = er.type || ''; err.api = 'cl'; throw err; }
  if (body.stop_reason === 'refusal') { const err = new Error('Claude odmítl odpovědět'); err.code = 'refusal'; err.api = 'cl'; throw err; }
  const text = (body.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
  const u = body.usage || {};
  return { text, model: CL_MODEL, tokIn: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0), tokOut: u.output_tokens || 0 };
}
// jednotné volání: Claude, a když nejde (a je OpenAI klíč), GPT-6 Luna
async function aiChat(system, user, maxTok) {
  if (clKey()) {
    try { return await clChat(system, user, maxTok); }
    catch (e) { if (!oaiKey()) throw e; console.warn('Claude nešel, beru OpenAI:', e.message); }
  }
  const msgs = (system ? [{ role: 'system', content: system }] : []).concat([{ role: 'user', content: user }]);
  const res = await oaiChat(msgs, maxTok);
  return { text: ((res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content) || '').trim(), model: S.ai.model,
    tokIn: (res.usage && res.usage.prompt_tokens) || 0, tokOut: (res.usage && res.usage.completion_tokens) || 0 };
}

/* ------------------------------ OpenAI (záloha) ------------------------------ */
const OAI_API = 'https://api.openai.com/v1/', OAI_DEFAULT_MODEL = 'gpt-6-luna', OAI_FALLBACK_MODEL = 'gpt-5.6-luna';
async function oaiFetch(path, opts) {
  const r = await fetch(OAI_API + path, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + oaiKey() }, (opts && opts.headers) || {}) }));
  let body = null; try { body = await r.json(); } catch (e) {}
  if (!r.ok) { const er = (body && body.error) || {}; const err = new Error(er.message || ('HTTP ' + r.status)); err.status = r.status; err.code = er.code || ''; throw err; }
  return body;
}
// preferuje GPT-6 Luna; když ho účet nenabízí, vezme nejnovější dostupnou Lunu (záloha gpt-5.6-luna)
async function oaiModel() {
  if (S.ai.model && S.ai.pref === OAI_DEFAULT_MODEL) return S.ai.model;
  let pick = OAI_DEFAULT_MODEL;
  try {
    const res = await oaiFetch('models', { method: 'GET' });
    const ids = (res.data || []).map(m => m.id).filter(id => /luna/i.test(id) && !/audio|realtime|search|transcribe|tts|image|batch/i.test(id));
    const ver = id => { const m = id.match(/gpt-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    ids.sort((a, b) => (ver(b) - ver(a)) || ((/\d{4}-\d{2}-\d{2}/.test(a) ? 1 : 0) - (/\d{4}-\d{2}-\d{2}/.test(b) ? 1 : 0)) || (a.length - b.length));
    if (ids.indexOf(OAI_DEFAULT_MODEL) >= 0) pick = OAI_DEFAULT_MODEL;
    else if (ids.length) pick = ids[0];
  } catch (e) { if (e.status === 401) throw e; }
  S.ai.model = pick; S.ai.pref = OAI_DEFAULT_MODEL; save(); return pick;
}
const isModelErr = e => e.status === 404 || /model_not_found|does not exist|invalid model|unknown model/i.test((e.code || '') + ' ' + (e.message || ''));
async function oaiChat(messages, maxTok) {
  const send = model => oaiFetch('chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, reasoning_effort: 'low', max_completion_tokens: maxTok }) });
  const model = await oaiModel();
  try { return await send(model); }
  catch (e) {
    if (!isModelErr(e) || model === OAI_FALLBACK_MODEL) throw e;
    S.ai.model = OAI_FALLBACK_MODEL; save();               // GPT-6 Luna na účtu není – jedeme na zálohu
    return await send(OAI_FALLBACK_MODEL);
  }
}
function oaiErr(e) {
  const m = (e.message || '') + ' ' + (e.code || ''), who = e.api === 'cl' ? 'Claude' : 'OpenAI';
  if (!navigator.onLine) return 'Jsi offline.';
  if (e.status === 401) return who + ': klíč není platný (začíná „' + (e.api === 'cl' ? 'sk-ant-' : 'sk-') + '“?).';
  if (/insufficient_quota|billing|quota|credit/i.test(m)) return 'Došel kredit nebo je vyčerpaný měsíční limit na ' + who + '.';
  if (e.status === 429 || e.status === 529) return who + ' je přetížené – zkus to za chvilku.';
  if (e instanceof TypeError) return 'Nepodařilo se spojit s ' + who + '.';
  return who + ': ' + (e.message || 'neznámá chyba');
}
async function testKey(kind) {
  const st = $('#' + kind + 'Status'); if (st) st.textContent = '⏳ Ověřuji…';
  try {
    let model;
    if (kind === 'cl') { await clChat('', 'Odpověz jen: OK', 200); model = CL_MODEL; }
    else { S.ai.model = null; await oaiChat([{ role: 'user', content: 'Odpověz jen: OK' }], 200); model = S.ai.model; }
    renderNast(); const s2 = $('#' + kind + 'Status'); if (s2) s2.textContent = '✅ Funguje, model ' + model; toast('Klíč funguje ✅ (' + model + ')');
  } catch (e) { if (st) st.textContent = '⚠️ ' + oaiErr(e); }
}
function aiContext() {
  const g = S.goal, gs = goalStats(), p = buildPlan(S.dayIdx);
  return {
    dnes: dateStr(), uroven: +lvlTxt(S.level).replace(',', '.'), delka_planku_s: levelSec(S.level), setreni_ramene: S.settings.shoulder,
    cil: { start_kg: g.start, start_datum: g.startDate, cil_kg: g.target, cil_datum: g.targetDate, plan_kg_den: g.perDay, vyska_cm: g.height },
    vaha_stav: gs ? { aktualne: gs.cur, zhubnuto: +gs.lost.toFixed(1), zbyva: +gs.left.toFixed(1), trend_kg_tyden: gs.trend != null ? +(gs.trend * 7).toFixed(2) : null } : null,
    vahy_posledni: sortedW().slice(-20),
    nejdelsi_plank_v_kuse_s: bestTest() || null,
    planky_posledni: S.sessions.filter(s => !s.old).slice(-20).map(s => ({ datum: s.date, zamereni: (dayById(s.day) || {}).name, test_maxima: !!s.test, plan_s: s.sec, vydrzel_s: s.held, hodnoceni: FB[s.fb] ? FB[s.fb].t : null, varianty: (s.items || []).map(id => EX[id] ? EX[id].name : id) })),
    dnesni_plan: { zamereni: p.day.name, casti: p.segs.map(s => EX[s.id].name + ' ' + (s.n === 2 ? '2× ' : '') + s.d + ' s') },
    nezarazovane_varianty: Object.keys(S.skip).map(id => EX[id] ? EX[id].name : id)
  };
}
const AI_SYS = 'Jsi kondiční trenér amatérského fotbalisty Martina. Každý den doma dělá 1–2 minuty planku rozdělené do několika variant hned po sobě; zaměření se střídá v týdenním kolečku (celý střed, zadní řetězec, boky a šikmé břicho, antirotace, třísla, dynamické varianty, jeden dlouhý plank). ' +
  'Musí šetřit rameno: jen opora o předloktí, žádné planky na natažených pažích, kliky, shyby ani tlaky nad hlavu. ' +
  'Cíle: pevný střed těla a zdravá záda, zhubnout, lepší stabilita a kontrola těla pro fotbal. Aplikace sama řídí délku a výběr variant podle jeho hodnocení po každém planku – neměň plán, jen raď (technika, dýchání, co dělat při bolesti, co přidat mimo aplikaci). ' +
  'Zásady, které aplikace učí: pohled na podlahu, jemně vtažené břicho, stisk hýždí a stehen k sobě, dech nádech 4 / výdech 6, čistá forma má přednost před časem (klidně na kolena), těžší se plank dělá pákou a ne délkou; jednou za kolečko je test maximální výdrže (strop 2:00). Plank není nástroj na hubnutí ani záruka proti bolesti zad – neslibuj zázraky. ' +
  'Jídlo neřeší; smíš jen připomenout: hodně pít vodu, vyhnout se brambůrkům, sladkostem, smaženému, slazenému pití a pivu. Při bolesti doporuč vynechat variantu a případně fyzioterapeuta. ' +
  'Odpovídej česky, tykej, stručně a konkrétně (max. 170 slov), bez nadpisů a markdownu, odrážky jako „• “.';
async function aiCall(user) {
  const out = $('#aiOut'); if (out) out.innerHTML = '<div class="ai">⏳ Trenér přemýšlí…</div>';
  try {
    const res = await aiChat(AI_SYS, user, 1500);
    const txt = res.text || '(prázdná odpověď)';
    const mo = dateStr().slice(0, 7); if (S.ai.month !== mo) { S.ai.month = mo; S.ai.calls = 0; S.ai.tokIn = 0; S.ai.tokOut = 0; }
    S.ai.calls++; S.ai.tokIn += res.tokIn; S.ai.tokOut += res.tokOut; S.ai.used = res.model;
    S.ai.last = txt; S.ai.lastDate = dateStr(); save(); renderPokrok();
  } catch (e) { if (out) out.innerHTML = '<div class="ai">⚠️ ' + esc(oaiErr(e)) + '</div>'; }
}
function aiReview() { aiCall('Zhodnoť můj dosavadní pokrok v denním planku a hubnutí. Napiš: co jde dobře, na co si dát pozor a 2–3 konkrétní tipy na příští týden (plank + fotbal). Data:\n' + JSON.stringify(aiContext())); }
function aiAsk() { const q = ($('#aiQ').value || '').trim(); if (!q) { toast('Napiš otázku 🙂'); return; } aiCall('Otázka: ' + q + '\n\nKontext (moje data):\n' + JSON.stringify(aiContext())); }

/* ============================== navigace, start ============================== */
function switchView(v) {
  document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  ({ dnes: renderDnes, vaha: renderVaha, pokrok: renderPokrok, cviky: renderCviky, nast: renderNast })[v]();
  window.scrollTo(0, 0);
}
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => switchView(b.dataset.v)));
function renderAll() { renderHeader(); renderDnes(); renderVaha(); renderPokrok(); renderCviky(); renderNast(); }
let nagH = null;
function setupNag() {
  clearInterval(nagH);
  if (S.settings.drinkNag) nagH = setInterval(() => { if (document.visibilityState === 'visible' && !(R && !R.finished)) { toast(DRINK[Math.floor(Math.random() * DRINK.length)], 5000); vib(60); } }, 45 * 60 * 1000);
}
/* dlouhá pauza: po víc než týdnu bez planku mírně uber (jednou za pauzu) */
function checkBreak() {
  const ls = lastSession(); if (!ls) return;
  const gap = daysBetween(ls.date, dateStr());
  if (gap >= 8 && S.lastDecayFor !== ls.date) {
    const d = Math.min(3, 0.75 * Math.floor(gap / 7));
    S.level = clamp(S.level - d, LMIN, LMAX); S.lastDecayFor = ls.date; save();
    setTimeout(() => toast('Vítej zpět! Po ' + gap + ' dnech pauzy jsem trochu ubral (−' + num(d) + ' úrovně).', 4500), 600);
  }
}
checkBreak();
renderAll();
setupNag();
setTimeout(() => toast(DRINK[dayOfYear() % DRINK.length], 4000), 900);
if (window.FitAnim) window.FitAnim.start();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
