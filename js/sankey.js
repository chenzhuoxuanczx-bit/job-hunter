// sankey.js — pure derived funnel view over application records (L009).
// Ported from demos/06-stage-timeline-sankey.html; takes store data as arguments
// so it stays framework-free and unit-testable.

const SINKS = {
  rejected: 'sk-rejected',
  withdrawn: 'sk-withdrawn',
  progress: 'sk-progress',
};
const SINK_LABELS = {
  'sk-rejected': 'Rejected',
  'sk-withdrawn': 'Withdrawn',
  'sk-progress': 'In progress',
};
const OFFER = 's-offer';
const isSinkId = (id) => Object.values(SINKS).includes(id);

function buildSankeyModel(records, stageOrder, stageCount) {
  const present = new Set(), linkMap = new Map(), nodeIn = {}, nodeOut = {};
  const bump = (from, to) => {
    if (!from || !to || from === to) return;
    const key = from + '->' + to;
    linkMap.set(key, (linkMap.get(key) || 0) + 1);
    nodeOut[from] = (nodeOut[from] || 0) + 1;
    nodeIn[to] = (nodeIn[to] || 0) + 1;
    present.add(from); present.add(to);
  };
  records.forEach((r) => {
    const seq = r.stageHistory.map((e) => e.stageId);
    seq.forEach((id) => present.add(id));
    for (let i = 0; i < seq.length - 1; i++) bump(seq[i], seq[i + 1]);
    if (r.outcome) {
      bump(r.outcome.fromStageId, r.outcome.type === 'rejected' ? SINKS.rejected : SINKS.withdrawn);
    } else {
      const last = seq[seq.length - 1];
      if (last && last !== OFFER) bump(last, SINKS.progress);
    }
  });
  const nodes = [...present].map((id) => ({ id, value: Math.max(nodeIn[id] || 0, nodeOut[id] || 0) }));
  const colOf = (id, stageCount) => (id.startsWith('sk-') ? stageCount : stageOrder(id));
  const links = [...linkMap.entries()].map(([key, value]) => {
    const [from, to] = key.split('->');
    return { from, to, value, colFrom: colOf(from, stageCount), colTo: colOf(to, stageCount) };
  }).sort((a, b) => a.colFrom - b.colFrom || a.colTo - b.colTo || a.from.localeCompare(b.from));
  return { nodes, links, colOf: (id) => colOf(id, stageCount) };
}

function renderSankey(mount, records, stages, stageName, stageOrder, esc) {
  if (!records.length) {
    mount.innerHTML = '<div class="empty"><h2 class="serif">No data to chart</h2><p>Add applications and their stage events first.</p></div>';
    return;
  }
  const { nodes, links, colOf } = buildSankeyModel(records, stageOrder, stages.length);
  const W = 980, H = 460, M = { top: 54, right: 150, bottom: 24, left: 120 }, nodeW = 20, gap = 14;
  const cols = {};
  nodes.forEach((n) => { const c = colOf(n.id); (cols[c] = cols[c] || []).push(n); });
  Object.values(cols).forEach((arr) => arr.sort((a, b) => {
    const ao = a.id.startsWith('sk-') ? 1 : 0, bo = b.id.startsWith('sk-') ? 1 : 0;
    return ao - bo || stageOrder(a.id) - stageOrder(b.id) || a.id.localeCompare(b.id);
  }));
  const maxColSum = Math.max(...Object.values(cols).map((arr) => arr.reduce((s, n) => s + n.value, 0)));
  const innerH = H - M.top - M.bottom;
  const unit = (innerH - gap * (Math.max(...Object.values(cols).map((a) => a.length)) - 1)) / maxColSum;
  const colCount = Math.max(...Object.keys(cols).map(Number)) + 1;
  const colX = (i) => M.left + i * ((W - M.left - M.right - nodeW) / Math.max(1, colCount - 1));
  const pos = {};
  Object.entries(cols).forEach(([c, arr]) => {
    let y = M.top; const x = colX(Number(c));
    arr.forEach((n) => { const h = Math.max(14, n.value * unit); pos[n.id] = { x, y, h, w: nodeW }; y += h + gap; });
  });
  const outCursor = {}, inCursor = {};
  const linkColor = (l) => {
    if (l.to === SINKS.rejected) return 'var(--rejected-fg)';
    if (l.to === SINKS.withdrawn) return '#4d463a';
    if (l.to === SINKS.progress) return 'var(--gold)';
    if (l.to === OFFER || l.from === OFFER) return 'var(--forest)';
    return 'var(--accent)';
  };
  const bands = links.map((l) => {
    const s = pos[l.from], t = pos[l.to], thickness = l.value * unit;
    const sy = s.y + (outCursor[l.from] || 0), ty = t.y + (inCursor[l.to] || 0);
    outCursor[l.from] = (outCursor[l.from] || 0) + thickness;
    inCursor[l.to] = (inCursor[l.to] || 0) + thickness;
    const x0 = s.x + s.w, x1 = t.x, mid = (x0 + x1) / 2;
    const d = 'M' + x0 + ',' + sy + ' C' + mid + ',' + sy + ' ' + mid + ',' + ty + ' ' + x1 + ',' + ty +
            ' L' + x1 + ',' + (ty + thickness) + ' C' + mid + ',' + (ty + thickness) + ' ' + mid + ',' + (sy + thickness) + ' ' + x0 + ',' + (sy + thickness) + ' Z';
    const label = (l.from.startsWith('sk-') ? l.from : stageName(l.from)) + ' → ' +
      (l.to.startsWith('sk-') ? SINK_LABELS[l.to] : stageName(l.to));
    return '<path class="sk-link" d="' + d + '" fill="' + linkColor(l) + '"><title>' +
      esc(label) + ': ' + l.value + ' application' + (l.value > 1 ? 's' : '') + '</title></path>';
  }).join('');
  const nodeEls = nodes.map((n) => {
    const p = pos[n.id];
    const isSink = isSinkId(n.id);
    const cls = isSink ? ('sk-node ' + n.id) : (n.id === OFFER ? 'sk-node offer' : 'sk-node');
    const label = isSink ? SINK_LABELS[n.id] : stageName(n.id);
    const labelX = isSink ? p.x + p.w + 8 : p.x + p.w / 2;
    const anchor = isSink ? 'start' : 'middle';
    const labelY = isSink ? p.y + p.h / 2 + 4 : p.y - 8;
    return '<rect class="' + esc(cls) + '" x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="3">' +
             '<title>' + esc(label) + ': ' + n.value + '</title></rect>' +
           '<text class="sk-label" x="' + labelX + '" y="' + labelY + '" text-anchor="' + anchor + '">' + esc(label) + '</text>' +
           '<text class="sk-count" x="' + (p.x + p.w / 2) + '" y="' + (p.y + p.h / 2 + 4) + '">' + n.value + '</text>';
  }).join('');
  mount.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sankey diagram of application stage transitions">' + bands + nodeEls + '</svg>';
}

export { buildSankeyModel, renderSankey };
