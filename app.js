'use strict';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const CATS = {
  expense: ['Housing', 'Food', 'Transport', 'Bills', 'Health', 'Shopping', 'Entertainment', 'Miscellaneous'],
  income: ['Support from sons', 'Pension', 'Interest', 'Other'],
  invest: ['Mutual Fund / SIP', 'Stocks', 'FD / RD', 'Gold', 'PPF / NPS', 'Other']
};
const COL = ['#0f766e', '#e11d48', '#d97706', '#6366f1', '#0ea5e9', '#c026d3', '#65a30d', '#64748b'];
const SYM = { INR: '₹', USD: '$', EUR: '€' };
const KEY = 'finance-tracker-v2';

let S = { tx: [], budget: 30000, cur: 'INR', dark: matchMedia('(prefers-color-scheme: dark)').matches };
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const nowYM = () => new Date().toISOString().slice(0, 7);
function normalize() { S.plan = Object.assign({ start: '2027-01', income: 0, invMin: 20, invMax: 30, misc: 2000 }, S.plan); S.goals = S.goals || []; }
normalize();
const CLS = { income: 'text-income', expense: 'text-expense', invest: 'text-invest' }, SGN = { income: '+', expense: '−', invest: '→ ' };
const T = { ym: nowYM() < S.plan.start ? S.plan.start : nowYM(), type: 'expense', filter: 'all', cat: 'all', q: '', sort: 'dateDesc', edit: null };

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => new Intl.NumberFormat(S.cur === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency: S.cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const sum = a => a.reduce((t, x) => t + x.amount, 0);
const inM = ym => S.tx.filter(t => t.date.startsWith(ym));
const shift = (ym, d) => { const [y, m] = ym.split('-').map(Number); const dt = new Date(y, m - 1 + d, 1); return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); };
const mLabel = ym => new Date(ym + '-01T00:00').toLocaleString('en', { month: 'short', year: 'numeric' });
const today = () => new Date().toISOString().slice(0, 10);
const defaultDate = () => today().startsWith(T.ym) ? today() : T.ym + '-01';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2));

function delta(cur, prev, goodDown) {
  if (!prev) return '';
  const p = Math.round((cur - prev) / prev * 100);
  if (!p) return ' · same as last month';
  const good = goodDown ? p < 0 : p > 0;
  return ` · <span class="${good ? 'text-income' : 'text-expense'}">${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%</span> vs last month`;
}

function toast(msg, action, fn) {
  $('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { fn(); t.remove(); }; t.append(b); }
  document.body.append(t);
  setTimeout(() => t.remove(), 6000);
}

function render() {
  document.documentElement.dataset.theme = S.dark ? 'dark' : 'light';
  $('#themeBtn').textContent = S.dark ? 'Light' : 'Dark';
  $('.brand-icon').textContent = SYM[S.cur];
  $('#monthPicker').value = T.ym; $('#monthPicker').min = S.plan.start; $('#prevMonthBtn').disabled = T.ym <= S.plan.start; $('#currencySelect').value = S.cur;

  const tx = inM(T.ym), prev = inM(shift(T.ym, -1));
  const inc = tx.filter(t => t.type === 'income'), exp = tx.filter(t => t.type === 'expense');
  const I = sum(inc), E = sum(exp), B = I - E;
  const pI = sum(prev.filter(t => t.type === 'income')), pE = sum(prev.filter(t => t.type === 'expense'));

  $('#kpiIncome').textContent = fmt(I);
  $('#kpiExpense').textContent = fmt(E);
  $('#incomeCountPill').textContent = inc.length + (inc.length === 1 ? ' entry' : ' entries');
  $('#expenseCountPill').textContent = exp.length + (exp.length === 1 ? ' entry' : ' entries');
  $('#kpiIncomeSub').innerHTML = inc.length ? 'Money in this month' + delta(I, pI, false) : 'No income logged this month';

  const P = planFor(T.ym), pct = P.spendable > 0 ? E / P.spendable * 100 : 0, bar = $('#budgetBar');
  bar.style.width = Math.min(pct, 100) + '%';
  bar.style.background = pct > 100 ? 'var(--expense)' : pct > 80 ? 'var(--amber)' : 'var(--brand)';
  $('#kpiBudgetSub').innerHTML = P.spendable > 0
    ? (pct > 100 ? `<span class="text-expense">Over by ${fmt(E - P.spendable)}</span>` : `${Math.round(pct)}% of ${fmt(P.spendable)} spendable · ${fmt(P.spendable - E)} left`) + delta(E, pE, true)
    : 'Set your monthly support in Plan';

  $('#kpiBalance').textContent = fmt(B);
  $('#kpiBalance').className = 'kpi-value ' + (B < 0 ? 'text-expense' : B > 0 ? 'text-income' : '');
  $('#savingsRatePill').textContent = (I ? Math.round(B / I * 100) : 0) + '% saved';
  $('#kpiBalanceSub').textContent = B < 0 ? 'You spent more than you earned' : fmt(P.inv) + ' of this is invested';

  const by = {}; exp.forEach(t => by[t.category] = (by[t.category] || 0) + t.amount);
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]);
  $('#kpiTopCategory').textContent = cats[0] ? cats[0][0] : '—';
  $('#topCategoryPct').textContent = cats[0] ? Math.round(cats[0][1] / E * 100) + '%' : '0%';
  $('#kpiTopCategorySub').textContent = cats[0] ? fmt(cats[0][1]) + ' spent' : 'Add expenses to view breakdown';
  $('#breakdownTotalLabel').textContent = fmt(E) + ' total';

  const C = 2 * Math.PI * 50; let off = 0;
  $('#donutChart').innerHTML = cats.length
    ? `<svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label="Expense breakdown"><g transform="rotate(-90 70 70)">${cats.map(([c, v], i) => {
        const l = v / E * C, s = `<circle cx="70" cy="70" r="50" fill="none" stroke="${COL[i % 8]}" stroke-width="22" stroke-dasharray="${l} ${C - l}" stroke-dashoffset="${-off}"><title>${esc(c)}: ${fmt(v)}</title></circle>`;
        off += l; return s;
      }).join('')}</g></svg>`
    : '<span class="muted-label">No expenses yet</span>';
  $('#categoryBars').innerHTML = cats.map(([c, v], i) =>
    `<div class="cat-row"><div class="cat-row-top"><span><i class="dot" style="background:${COL[i % 8]}"></i>${esc(c)}</span><span>${fmt(v)} · ${Math.round(v / E * 100)}%</span></div><div class="cat-track"><div class="cat-fill" style="width:${v / E * 100}%;background:${COL[i % 8]}"></div></div></div>`).join('');

  // 6-month trend
  const ms = [...Array(6)].map((_, i) => shift(T.ym, i - 5));
  const data = ms.map(m => { const a = inM(m); return [sum(a.filter(t => t.type === 'income')), sum(a.filter(t => t.type === 'expense'))]; });
  const mx = Math.max(1, ...data.flat()), h = v => v / mx * 140;
  $('#trendChart').innerHTML = `<svg viewBox="0 0 600 190" role="img" aria-label="Six month income versus expenditure">${data.map((d, i) => {
    const x = i * 100 + 14;
    return `<rect x="${x}" y="${150 - h(d[0])}" width="34" height="${h(d[0])}" rx="4" fill="var(--income)"><title>${mLabel(ms[i])} income ${fmt(d[0])}</title></rect>
<rect x="${x + 38}" y="${150 - h(d[1])}" width="34" height="${h(d[1])}" rx="4" fill="var(--expense)"><title>${mLabel(ms[i])} expense ${fmt(d[1])}</title></rect>
<text x="${x + 36}" y="172" text-anchor="middle" font-size="11" fill="var(--ink-500)">${mLabel(ms[i])}</text>`;
  }).join('')}</svg>`;

  const now = new Date(), dim = new Date(+T.ym.slice(0, 4), +T.ym.slice(5), 0).getDate();
  $('#insight').textContent = T.ym === now.toISOString().slice(0, 7) && E > 0 && now.getDate() > 2
    ? `At this pace you'll spend about ${fmt(E / now.getDate() * dim)} by month-end`
    : 'Cashflow overview ending in the selected month';

  renderPlan(P); renderGoals();
  // ledger
  const all = [...new Set([...CATS.expense, ...CATS.income, ...CATS.invest])];
  $('#categoryFilterSelect').innerHTML = '<option value="all">All Categories</option>' + all.map(c => `<option ${c === T.cat ? 'selected' : ''}>${c}</option>`).join('');
  $('#titleHints').innerHTML = [...new Set(S.tx.map(t => t.title))].slice(-40).map(t => `<option value="${esc(t)}">`).join('');
  const list = tx.filter(t => (T.filter === 'all' || t.type === T.filter) && (T.cat === 'all' || t.category === T.cat) &&
    (!T.q || (t.title + ' ' + (t.notes || '') + ' ' + t.category).toLowerCase().includes(T.q)));
  const sorters = { dateDesc: (a, b) => b.date.localeCompare(a.date), dateAsc: (a, b) => a.date.localeCompare(b.date), amtDesc: (a, b) => b.amount - a.amount };
  list.sort(sorters[T.sort]);
  $('#ledgerSubtitle').textContent = `${list.length} of ${tx.length} entries · ${mLabel(T.ym)}`;
  $('#ledgerList').innerHTML = list.length ? list.map(t => `<div class="tx-item"><div class="tx-main"><div class="tx-title">${esc(t.title)}${t.recurring ? ' <span class="tx-badge">Recurring</span>' : ''}</div><div class="tx-meta">${t.date.slice(8)} ${mLabel(T.ym).split(' ')[0]} · ${esc(t.category)}${t.notes ? ' · ' + esc(t.notes) : ''}</div></div><div class="tx-amount ${CLS[t.type]}">${SGN[t.type]}${fmt(t.amount)}</div><div class="tx-actions"><button class="tx-action-btn" data-edit="${t.id}" aria-label="Edit ${esc(t.title)}">✎</button><button class="tx-action-btn del" data-del="${t.id}" aria-label="Delete ${esc(t.title)}">✕</button></div></div>`).join('')
    : `<div class="empty-state">${tx.length ? 'No entries match these filters.' : 'Nothing logged for ' + mLabel(T.ym) + '. Add your first entry on the left.'}</div>`;
}

function fillCats(sel) { $('#txCategory').innerHTML = CATS[T.type].map(c => `<option>${c}</option>`).join(''); if (sel) $('#txCategory').value = sel; }
function setType(t) {
  T.type = t;
  $$('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === t));
  fillCats();
  $('#saveTxBtn').textContent = (T.edit ? 'Save ' : 'Add ') + ({ income: 'Income', invest: 'Investment', expense: 'Expense' }[t]);
}
function resetForm() {
  T.edit = null; $('#txForm').reset(); $('#txDate').value = defaultDate();
  $('#formHeading').textContent = 'Add Entry'; $('#cancelEditBtn').classList.add('hidden'); setType(T.type);
}
function feedback(msg, ok) { const f = $('#formFeedback'); f.textContent = msg; f.className = 'form-feedback ' + (msg ? (ok ? 'ok' : 'err') : ''); }

$('#txForm').addEventListener('submit', e => {
  e.preventDefault();
  const amount = parseFloat($('#txAmount').value), title = $('#txTitle').value.trim(), date = $('#txDate').value;
  $$('.field').forEach(f => f.classList.remove('bad'));
  const bad = [!(amount > 0) && '#txAmount', !date && '#txDate', !title && '#txTitle'].filter(Boolean);
  if (bad.length) { bad.forEach(s => $(s).closest('.field').classList.add('bad')); feedback('Enter an amount above 0, a date and a description.'); return; }
  const rec = { id: T.edit || uid(), type: T.type, amount, date, title, category: $('#txCategory').value, notes: $('#txNotes').value.trim(), recurring: $('#txRecurring').checked };
  const i = S.tx.findIndex(t => t.id === T.edit);
  i >= 0 ? S.tx[i] = rec : S.tx.push(rec);
  save(); const was = T.edit; T.ym = date.slice(0, 7); resetForm(); render();
  feedback(was ? 'Entry updated.' : 'Entry added.', true);
});
$$('.type-btn').forEach(b => b.onclick = () => setType(b.dataset.type));
$('#cancelEditBtn').onclick = resetForm;

$('#ledgerList').onclick = e => {
  const btn = e.target.closest('button'); if (!btn) return;
  if (btn.dataset.edit) {
    const t = S.tx.find(x => x.id === btn.dataset.edit); T.edit = t.id; T.type = t.type; setType(t.type); fillCats(t.category);
    $('#txAmount').value = t.amount; $('#txDate').value = t.date; $('#txTitle').value = t.title; $('#txNotes').value = t.notes || ''; $('#txRecurring').checked = !!t.recurring;
    $('#formHeading').textContent = 'Edit Entry'; $('#cancelEditBtn').classList.remove('hidden'); $('#saveTxBtn').textContent = 'Save Changes';
    $('#txAmount').focus(); scrollTo({ top: 0, behavior: 'smooth' });
  } else if (btn.dataset.del) {
    const i = S.tx.findIndex(x => x.id === btn.dataset.del), [gone] = S.tx.splice(i, 1);
    save(); render(); toast('Entry deleted', 'Undo', () => { S.tx.push(gone); save(); render(); });
  }
};
$('#typeFilterPills').onclick = e => { if (!e.target.dataset.filter) return; T.filter = e.target.dataset.filter; $$('.filter-pill').forEach(p => p.classList.toggle('active', p === e.target)); render(); };
$('#categoryFilterSelect').onchange = e => { T.cat = e.target.value; render(); };
$('#sortSelect').onchange = e => { T.sort = e.target.value; render(); };
$('#searchInput').oninput = e => { T.q = e.target.value.trim().toLowerCase(); render(); };

const goMonth = ym => { T.ym = ym < S.plan.start ? S.plan.start : ym; if (!T.edit) $('#txDate').value = defaultDate(); render(); };
$('#monthPicker').onchange = e => e.target.value && goMonth(e.target.value);
$('#prevMonthBtn').onclick = () => goMonth(shift(T.ym, -1));
$('#nextMonthBtn').onclick = () => goMonth(shift(T.ym, 1));
$('#thisMonthBtn').onclick = () => goMonth(new Date().toISOString().slice(0, 7));
$('#currencySelect').onchange = e => { S.cur = e.target.value; save(); render(); };
$('#themeBtn').onclick = () => { S.dark = !S.dark; save(); render(); };

$('#copyRecurringBtn').onclick = () => {
  const cur = inM(T.ym), src = inM(shift(T.ym, -1)).filter(t => t.recurring); let n = 0;
  const [y, m] = T.ym.split('-').map(Number), dim = new Date(y, m, 0).getDate();
  src.forEach(t => {
    if (cur.some(c => c.title === t.title && c.type === t.type && c.recurring)) return;
    S.tx.push({ ...t, id: uid(), date: T.ym + '-' + String(Math.min(+t.date.slice(8), dim)).padStart(2, '0') }); n++;
  });
  save(); render(); toast(n ? `Copied ${n} recurring ${n > 1 ? 'entries' : 'entry'}` : 'No new recurring entries to copy');
};

const bm = $('#budgetModal'), closeB = () => { bm.classList.remove('open'); bm.setAttribute('aria-hidden', 'true'); };
$('#budgetBtn').onclick = openPlan;
$('#closeBudgetModal').onclick = $('#cancelBudgetBtn').onclick = closeB;
bm.onclick = e => { if (e.target === bm) closeB(); };
$('#budgetForm').onsubmit = e => {
  e.preventDefault();
  const n = id => Math.max(0, +$(id).value || 0), a = n('#planInvMin'), b = n('#planInvMax');
  if (a > b || b > 100) { toast('Minimum investment % must not exceed the maximum, and 100 is the limit'); return; }
  S.plan = { start: $('#planStart').value || S.plan.start, income: n('#planIncome'), invMin: a, invMax: b, misc: n('#planMisc') };
  if (T.ym < S.plan.start) T.ym = S.plan.start;
  save(); closeB(); render();
};

const download = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href); };
$('#exportCsvBtn').onclick = () => {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
  const rows = inM(T.ym).sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, t.type, t.title, t.category, t.amount, t.notes, t.recurring ? 'yes' : 'no'].map(q).join(','));
  download(`finance-${T.ym}.csv`, ['Date,Type,Description,Category,Amount,Note,Recurring', ...rows].join('\n'), 'text/csv');
};
$('#backupBtn').onclick = () => download(`finance-backup-${today()}.json`, JSON.stringify(S, null, 2), 'application/json');
$('#restoreBtn').onclick = () => $('#restoreFile').click();
$('#restoreFile').onchange = async e => {
  try {
    const d = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(d.tx)) throw 0;
    const before = JSON.stringify(S); S = { ...S, ...d }; normalize(); save(); render();
    toast(`Restored ${d.tx.length} entries`, 'Undo', () => { S = JSON.parse(before); save(); render(); });
  } catch { toast('That file is not a valid backup'); }
  e.target.value = '';
};

addEventListener('keydown', e => {
  if (e.key === 'Escape') closeB();
  if (e.key === 'n' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $('#txAmount').focus(); }
});


// ---------- Plan ----------
function planFor(ym) {
  const tx = inM(ym), g = t => sum(tx.filter(x => x.type === t));
  const inc = g('income'), exp = g('expense'), inv = g('invest');
  const base = Math.max(inc, S.plan.income), spendable = base - base * S.plan.invMin / 100;
  const miscSpent = sum(tx.filter(x => x.type === 'expense' && x.category === 'Miscellaneous'));
  const now = new Date(), dim = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
  const daysLeft = ym > nowYM() ? dim : ym < nowYM() ? 0 : dim - now.getDate() + 1;
  return { inc, exp, inv, base, spendable, miscSpent, daysLeft, invPct: base ? inv / base * 100 : 0 };
}
const meter = (pct, scale, col, band) => `<div class="meter"><i style="width:${Math.min(100, pct / scale * 100)}%;background:${col}"></i>${band ? `<b class="band" style="left:${band[0] / scale * 100}%;width:${(band[1] - band[0]) / scale * 100}%"></b>` : ''}</div>`;
function renderPlan(P) {
  const pc = S.plan, el = $('#planCard');
  if (!P.base) {
    el.innerHTML = `<div class="plan-empty"><div><h2>Plan your month from ${mLabel(pc.start)}</h2><p class="card-sub">Enter the monthly amount your sons send. The app then works out what you can invest, keep for miscellaneous costs and safely spend each day.</p></div><button type="button" class="btn btn-primary" data-plan>Set up plan</button></div>`;
    return;
  }
  const minA = P.base * pc.invMin / 100, maxA = P.base * pc.invMax / 100, need = Math.max(0, minA - P.inv), left = P.spendable - P.exp;
  const scale = Math.max(pc.invMax * 1.2, P.invPct + 2, 1), miscLeft = pc.misc - P.miscSpent;
  const daily = P.daysLeft > 0 ? left / P.daysLeft : null;
  const msg = (P.inv >= minA ? `Investment goal met: ${P.invPct.toFixed(0)}% of income invested.` : `Invest ${fmt(need)} more to reach ${pc.invMin}%.`) + (left < 0 ? ` Spending is ${fmt(-left)} over what leaves room for that.` : '');
  el.innerHTML = `<div class="card-header"><div><h2>Monthly plan</h2><p class="card-sub">Based on ${fmt(P.base)} ${P.inc >= pc.income ? 'income logged' : 'expected support'} for ${mLabel(T.ym)}</p></div><button type="button" class="btn btn-ghost btn-sm" data-plan>Edit plan</button></div>
  <div class="plan-grid">
    <div><div class="plan-label">${daily === null ? 'Left this month' : 'Safe to spend per day'}</div><div class="plan-big ${left < 0 ? 'text-expense' : ''}">${fmt(Math.max(0, daily === null ? left : daily))}</div><div class="kpi-sub">${left < 0 ? 'Over by ' + fmt(-left) : fmt(left) + ' of ' + fmt(P.spendable) + ' left' + (daily === null ? '' : ' · ' + P.daysLeft + ' days to go')}</div></div>
    <div><div class="plan-label">Invested (${pc.invMin}–${pc.invMax}% goal)</div><div class="plan-big">${fmt(P.inv)}</div>${meter(P.invPct, scale, 'var(--invest)', [pc.invMin, pc.invMax])}<div class="kpi-sub">Target ${fmt(minA)}–${fmt(maxA)} · ${P.invPct.toFixed(0)}% so far</div></div>
    <div><div class="plan-label">Miscellaneous reserve</div><div class="plan-big">${fmt(P.miscSpent)} <small>/ ${fmt(pc.misc)}</small></div>${meter(P.miscSpent, pc.misc || 1, miscLeft < 0 ? 'var(--expense)' : 'var(--amber)')}<div class="kpi-sub">${miscLeft < 0 ? 'Over by ' + fmt(-miscLeft) : fmt(miscLeft) + ' still available'}</div></div>
  </div><p class="plan-msg">${msg}</p>`;
}
function openPlan() {
  const p = S.plan;
  $('#planIncome').value = p.income; $('#planInvMin').value = p.invMin; $('#planInvMax').value = p.invMax; $('#planMisc').value = p.misc; $('#planStart').value = p.start;
  bm.classList.add('open'); bm.setAttribute('aria-hidden', 'false'); $('#planIncome').focus();
}
$('#planCard').onclick = e => { if (e.target.closest('[data-plan]')) openPlan(); };

// ---------- Goals ----------
function renderGoals() {
  $('#goalList').innerHTML = S.goals.length ? S.goals.map(g => { const p = Math.min(100, g.saved / g.target * 100); return `<div class="goal-row"><div class="goal-top"><b>${esc(g.name)}</b><span>${fmt(g.saved)} / ${fmt(g.target)}</span></div><div class="cat-track"><div class="cat-fill" style="width:${p}%;background:var(--invest)"></div></div><div class="goal-top"><span class="muted-label">${Math.round(p)}% · ${fmt(Math.max(0, g.target - g.saved))} to go</span><span class="tx-actions"><button class="tx-action-btn" data-gadd="${g.id}" aria-label="Add money to ${esc(g.name)}">+</button><button class="tx-action-btn del" data-gdel="${g.id}" aria-label="Delete goal ${esc(g.name)}">✕</button></span></div></div>`; }).join('')
    : '<div class="empty-state">No goals yet. Add one, such as an emergency fund.</div>';
}
$('#goalForm').onsubmit = e => {
  e.preventDefault();
  const name = $('#goalName').value.trim(), target = +$('#goalTarget').value;
  if (!name || !(target > 0)) { toast('Enter a goal name and a target above 0'); return; }
  S.goals.push({ id: uid(), name, target, saved: Math.max(0, +$('#goalSaved').value || 0) }); $('#goalForm').reset(); save(); render();
};
$('#goalList').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.gadd) { const g = S.goals.find(x => x.id === b.dataset.gadd), v = +prompt('Amount to add to "' + g.name + '"', ''); if (v > 0) { g.saved += v; save(); render(); } }
  if (b.dataset.gdel) { const i = S.goals.findIndex(x => x.id === b.dataset.gdel), [gone] = S.goals.splice(i, 1); save(); render(); toast('Goal deleted', 'Undo', () => { S.goals.splice(i, 0, gone); save(); render(); }); }
};

// ---------- Voice entry ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const MAP = {
  expense: [['Food', /grocer|food|vegetable|milk|fruit|lunch|dinner|breakfast|restaurant|swiggy|zomato|tea|coffee/], ['Housing', /rent|maintenance|repair/], ['Transport', /auto|uber|ola|bus|metro|petrol|diesel|fuel|cab|train/], ['Bills', /electric|water|gas|internet|wifi|recharge|phone|mobile|bill|dth/], ['Health', /medic|doctor|hospital|pharmacy|tablet|clinic/], ['Shopping', /cloth|shop|amazon|flipkart|shoes/], ['Entertainment', /movie|netflix|outing|hotstar|game/]],
  income: [['Support from sons', /\bson|support|allowance/], ['Pension', /pension/], ['Interest', /interest|dividend/]],
  invest: [['Mutual Fund / SIP', /sip|mutual/], ['Stocks', /stock|share/], ['FD / RD', /\bfd\b|\brd\b|deposit/], ['Gold', /gold/], ['PPF / NPS', /ppf|nps/]]
};
function parseSpeech(txt) {
  const s = txt.toLowerCase(), m = s.match(/(\d[\d,]*(?:\.\d+)?)\s*(k\b|thousand|lakhs?)?/); if (!m) return null;
  let amount = parseFloat(m[1].replace(/,/g, '')); if (m[2]) amount *= /^k|thousand/.test(m[2]) ? 1e3 : 1e5;
  const type = /invest|\bsip\b|mutual fund|stock|shares|fixed deposit|\bfd\b|\brd\b|\bgold\b|\bppf\b|\bnps\b/.test(s) ? 'invest' : /\b(got|received|credited|salary|pension|interest|allowance|income)\b|from (my )?sons?\b/.test(s) ? 'income' : 'expense';
  const category = (MAP[type].find(([, r]) => r.test(s)) || [type === 'expense' ? 'Miscellaneous' : 'Other'])[0];
  const d = new Date(); if (/yesterday/.test(s)) d.setDate(d.getDate() - 1);
  const date = /yesterday/.test(s) ? d.toISOString().slice(0, 10) : defaultDate();
  return { id: uid(), type, amount, date, title: txt.trim().replace(/^./, c => c.toUpperCase()), category, notes: 'Voice', recurring: false };
}
$('#micBtn').onclick = () => {
  if (!SR) { toast('Voice entry needs Chrome, Edge or Safari'); return; }
  const r = new SR(), btn = $('#micBtn'); r.lang = 'en-IN'; r.interimResults = false;
  r.onstart = () => { btn.classList.add('listening'); btn.textContent = 'Listening…'; };
  r.onend = () => { btn.classList.remove('listening'); btn.textContent = '🎤 Speak'; };
  r.onerror = e => toast(e.error === 'not-allowed' ? 'Allow microphone access to use voice entry' : 'Could not hear that, try again');
  r.onresult = e => {
    const heard = e.results[0][0].transcript, rec = parseSpeech(heard);
    if (!rec) { toast(`Heard "${heard}" but no amount. Try "spent 250 on groceries"`); return; }
    S.tx.push(rec); save(); T.ym = rec.date.slice(0, 7); render();
    toast(`${rec.type === 'income' ? 'Income' : rec.type === 'invest' ? 'Invested' : 'Spent'} ${fmt(rec.amount)} · ${rec.category}`, 'Undo', () => { S.tx = S.tx.filter(t => t.id !== rec.id); save(); render(); });
  };
  r.start();
};
if (!SR) $('#micBtn').title = 'Not supported in this browser';

// ---------- Google Drive ----------
const DRIVE_FILE = 'finance-tracker-backup.json', LAST = KEY + '-last-drive';
const dstat = m => { $('#driveStatus').textContent = m; };
let dTok = null;
function driveAuth() {
  return new Promise((res, rej) => {
    if (dTok && Date.now() < dTok.exp) return res(dTok.t);
    if (!(window.google && google.accounts)) return rej(new Error('Google sign-in did not load. Check your internet connection.'));
    if (!S.clientId) {
      const id = prompt('One-time setup: paste your Google OAuth Client ID (Web application) to enable Drive:');
      if (!id) return rej(new Error('Drive setup cancelled')); S.clientId = id.trim(); save();
    }
    google.accounts.oauth2.initTokenClient({
      client_id: S.clientId, scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => { if (r.error) { if (r.error === 'invalid_client') { S.clientId = ''; save(); } return rej(new Error('Google sign-in failed: ' + r.error)); } dTok = { t: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 }; res(dTok.t); },
      error_callback: e => rej(new Error('Sign-in closed (' + (e.type || 'error') + ')'))
    }).requestAccessToken();
  });
}
async function driveFind(t) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(`name='${DRIVE_FILE}' and trashed=false`)}&fields=files(id,modifiedTime)`, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) throw new Error('Drive search failed (' + r.status + ')');
  return (await r.json()).files[0] || null;
}
async function driveSave() {
  try {
    dstat('Saving…'); const t = await driveAuth(), f = await driveFind(t), { clientId, ...data } = S, last = localStorage.getItem(LAST);
    if (f && last && new Date(f.modifiedTime) > new Date(last) && !confirm('The copy in Drive is newer (maybe saved from another device). Overwrite it?')) { dstat('Save cancelled'); return; }
    const body = JSON.stringify({ ...data, savedAt: new Date().toISOString() }, null, 2); let r;
    if (f) r = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=media`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body });
    else { const b = 'fb' + Date.now(); r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'multipart/related; boundary=' + b }, body: `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name: DRIVE_FILE })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--` }); }
    if (!r.ok) { if (r.status === 401) dTok = null; throw new Error('Upload failed (' + r.status + ')'); }
    localStorage.setItem(LAST, new Date().toISOString()); dstat('Saved to Drive ✓ ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  } catch (e) { dstat(''); toast(e.message); }
}
async function driveLoad() {
  try {
    dstat('Loading…'); const t = await driveAuth(), f = await driveFind(t);
    if (!f) { dstat(''); toast('No backup found in your Drive yet. Use Save to Drive first.'); return; }
    if (!confirm('Replace the data on this device with the Drive copy?')) { dstat(''); return; }
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`, { headers: { Authorization: 'Bearer ' + t } });
    if (!r.ok) throw new Error('Download failed (' + r.status + ')');
    const d = await r.json(); if (!Array.isArray(d.tx)) throw new Error('That Drive file is not a valid backup');
    const before = JSON.stringify(S); S = { ...S, ...d, clientId: S.clientId }; normalize(); save(); localStorage.setItem(LAST, new Date().toISOString()); render();
    dstat('Loaded from Drive ✓'); toast(`Loaded ${d.tx.length} entries`, 'Undo', () => { S = JSON.parse(before); save(); render(); });
  } catch (e) { dstat(''); toast(e.message); }
}
$('#driveSaveBtn').onclick = driveSave; $('#driveLoadBtn').onclick = driveLoad;

resetForm(); render();
