// summary.js — dashboard widgets, all derived from store records (no duplicated status).
import { store, esc } from './storage.js';
import { renderSankey } from './sankey.js';

const OFFER = 's-offer';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function countUp(el, target) {
  if (reducedMotion() || target === 0) { el.textContent = target; return; }
  const duration = 800;
  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / duration);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function computeStats() {
  const total = store.records.length;
  let inProgress = 0, offers = 0, rejected = 0;
  store.records.forEach((r) => {
    const current = store.currentStage(r);
    if (r.outcome?.type === 'rejected') { rejected++; return; }
    if (r.outcome) return;
    if (current && current.stageId === OFFER) { offers++; return; }
    inProgress++;
  });
  return [
    { label: 'Applications', value: total, cls: 'accent' },
    { label: 'In progress', value: inProgress, cls: 'forest' },
    { label: 'Offers', value: offers, cls: 'gold' },
    { label: 'Rejected', value: rejected, cls: 'rejected' },
  ];
}

function renderStats() {
  const mount = document.getElementById('statsGrid');
  mount.innerHTML = computeStats().map((s) =>
    '<div class="hard card stat ' + s.cls + '"><div class="num" data-target="' + s.value + '">0</div><div class="label">' + esc(s.label) + '</div></div>'
  ).join('');
  mount.querySelectorAll('.num').forEach((el) => countUp(el, Number(el.dataset.target)));
}

// Last six ISO-ish week buckets ending in the current week.
function startOfWeek(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - d.getDay()); // Sunday as week start
  return d;
}

function weeklyBuckets() {
  const thisWeek = startOfWeek(new Date());
  const buckets = [];
  for (let i = 5; i >= 0; i--) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - i * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    buckets.push({ start, end, count: 0, label: start.toLocaleDateString('en-SG', { day: '2-digit', month: 'short' }) });
  }
  store.records.forEach((r) => {
    const appliedDate = r.stageHistory[0]?.date;
    if (!appliedDate) return;
    const when = new Date(appliedDate + 'T00:00:00');
    const hit = buckets.find((b) => when >= b.start && when < b.end);
    if (hit) hit.count++;
  });
  return buckets;
}

function renderWeekly() {
  const mount = document.getElementById('weeklyMount');
  const buckets = weeklyBuckets();
  const max = Math.max(1, ...buckets.map((b) => b.count));
  mount.innerHTML = buckets.map((b, i) => {
    const pct = Math.round((b.count / max) * 100);
    const width = reducedMotion() ? pct : 0; // animated via rAF below
    return '<div class="bar-row">' +
      '<span class="bar-label">' + esc(b.label) + '</span>' +
      '<span class="bar-track"><span class="bar-fill' + (i % 2 ? ' accent' : '') + '" data-width="' + pct + '" style="width:' + width + '%"></span></span>' +
      '<span class="bar-val">' + b.count + '</span></div>';
  }).join('');
  if (!reducedMotion()) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      mount.querySelectorAll('.bar-fill').forEach((el) => { el.style.width = el.dataset.width + '%'; });
    }));
  }
}

function badgeFor(record) {
  if (record.outcome?.type === 'rejected') return '<span class="badge b-rejected">Rejected</span>';
  if (record.outcome?.type === 'withdrawn') return '<span class="badge b-withdrawn">Withdrawn</span>';
  const current = store.currentStage(record);
  if (current && current.stageId === OFFER) return '<span class="badge b-offer">Offer</span>';
  const name = current ? store.stageName(current.stageId) : '—';
  return '<span class="badge b-progress">' + esc(name) + '</span>';
}

function renderRecent() {
  const mount = document.getElementById('recentMount');
  if (!store.records.length) {
    mount.innerHTML = '<div class="empty"><h2 class="serif">No applications yet</h2><p>Your recent applications will appear here once Application History is integrated.</p></div>';
    return;
  }
  const rows = [...store.records]
    .sort((a, b) => (b.stageHistory[0]?.date || '').localeCompare(a.stageHistory[0]?.date || ''))
    .slice(0, 5);
  mount.innerHTML = '<div class="feed">' + rows.map((r) =>
    '<div class="feed-row">' +
      '<div><div class="feed-company">' + esc(r.company) + '</div><div class="feed-role">' + esc(r.role) + '</div></div>' +
      '<div class="feed-date">' + esc(r.stageHistory[0]?.date || '—') + '</div>' +
      '<div class="feed-stage">' + badgeFor(r) + '</div>' +
      '<div class="muted-small">' + (r.remark ? esc(r.remark.slice(0, 48)) : '') + '</div>' +
    '</div>'
  ).join('') + '</div>';
}

export function renderSummary() {
  const today = new Date().toLocaleDateString('en-SG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  document.getElementById('todayLine').textContent = today;
  renderStats();
  renderWeekly();
  renderRecent();
  renderSankey(document.getElementById('sankeyMount'), store.records, store.stages,
    (id) => store.stageName(id), (id) => store.stageOrder(id), esc);
}
