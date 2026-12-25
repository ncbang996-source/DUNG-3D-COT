// Đọc DXF sơ đồ đường tim: 3DLINE/LINE lớp Beam, TEXT lớp BeamNo (số thanh) và NodeNo (số nút).
// Chuyển từ src/parse_dxf.py. Chỉ báo chênh lệch, không tự sửa dữ liệu.
import { dist, round, roundV, add, mul, sub } from './vec.js';

const TOL = 1e-3;

function entities(text) {
  const L = text.split(/\r\n|\n|\r/);
  const ents = [];
  let inEnt = false, cur = null, prev = null;
  for (let i = 0; i + 1 < L.length; i += 2) {
    const code = L[i].trim(), val = L[i + 1].trim();
    if (code === '2' && prev && prev[0] === '0' && prev[1] === 'SECTION') { inEnt = val === 'ENTITIES'; prev = [code, val]; continue; }
    prev = [code, val];
    if (!inEnt) continue;
    if (code === '0') {
      if (cur) ents.push(cur);
      cur = val === 'ENDSEC' || val === 'EOF' ? null : { type: val };
      if (val === 'ENDSEC') inEnt = false;
    } else if (cur && !(code in cur)) cur[code] = val;
  }
  if (cur) ents.push(cur);
  return ents;
}
const xyz = (e, a, b, c) => [Number(e[a]), Number(e[b]), Number(e[c] ?? 0)];

// độ lệch (chữ - điểm) xuất hiện nhiều nhất
function modeOffset(texts, points) {
  const cnt = new Map();
  let best = null, nb = 0;
  for (const t of texts) for (const q of points) {
    const k = `${round(t[0] - q[0], 3)},${round(t[1] - q[1], 3)},${round(t[2] - q[2], 3)}`;
    const n = (cnt.get(k) || 0) + 1;
    cnt.set(k, n);
    if (n > nb) { nb = n; best = k; }
  }
  return best ? best.split(',').map(Number) : [0, 0, 0];
}
function nearest(points, p) {
  let d0 = Infinity, d1 = Infinity, i0 = -1;
  points.forEach((q, i) => { const d = dist(p, q); if (d < d0) { d1 = d0; d0 = d; i0 = i; } else if (d < d1) d1 = d; });
  return { i: i0, d: d0, d2: d1 };
}

export function docDxf(text) {
  if (text.startsWith('AutoCAD Binary DXF')) throw new Error('DXF dạng nhị phân, hãy lưu lại thành DXF dạng ASCII.');
  const ents = entities(text);
  const isLine = (e) => e.type === '3DLINE' || e.type === 'LINE';
  const layer = (e) => (e['8'] || '').toLowerCase();
  let lines = ents.filter((e) => isLine(e) && layer(e) === 'beam');
  const beamTxt = ents.filter((e) => e.type === 'TEXT' && layer(e) === 'beamno' && /^\d+$/.test(e['1'] || ''));
  const nodeTxt = ents.filter((e) => e.type === 'TEXT' && layer(e) === 'nodeno' && /^\d+$/.test(e['1'] || ''));
  const rep = { errors: [], warnings: [] };
  if (!lines.length) throw new Error('Không thấy đường tim (3DLINE lớp "Beam") trong DXF.');
  if (!beamTxt.length) throw new Error('Không thấy số thanh (TEXT lớp "BeamNo") trong DXF.');
  let segs = lines.map((e) => [xyz(e, '10', '20', '30'), xyz(e, '11', '21', '31')]);
  let texts = beamTxt.map((e) => [Number(e['1']), xyz(e, '10', '20', '30')]);
  let nodeLabels = nodeTxt.map((e) => [Number(e['1']), xyz(e, '10', '20', '30')]);
  // đơn vị: chiều cao > 500 thì là mm -> đổi ra m
  const zs = segs.flat().map((p) => p[2]);
  const H = zs.reduce((a, b) => Math.max(a, b), -Infinity) - zs.reduce((a, b) => Math.min(a, b), Infinity);
  if (H > 500) {
    segs = segs.map((s) => s.map((p) => mul(p, 1e-3)));
    texts = texts.map(([n, p]) => [n, mul(p, 1e-3)]);
    nodeLabels = nodeLabels.map(([n, p]) => [n, mul(p, 1e-3)]);
    rep.warnings.push('Tọa độ DXF là mm, đã đổi sang mét.');
  }
  const mids = segs.map(([a, b]) => mul(add(a, b), 0.5));
  const off = modeOffset(texts.map((t) => t[1]), mids);
  const used = new Map(), members = [], ids = new Set();
  for (const [num, tp] of texts) {
    const r = nearest(mids, sub(tp, off));
    if (r.d > TOL) { rep.errors.push(`Số thanh ${num}: không có đường tim khớp (gần nhất ${r.d.toFixed(3)} m), bỏ qua`); continue; }
    if (used.has(r.i)) { rep.errors.push(`Đường tim số ${r.i + 1} có 2 số thanh: ${used.get(r.i)} và ${num}; giữ ${used.get(r.i)}`); continue; }
    if (r.d2 - r.d < 1e-6) rep.errors.push(`Số thanh ${num}: hai đường tim trùng nhau`);
    if (ids.has(num)) { rep.errors.push(`Số thanh ${num} xuất hiện 2 lần`); continue; }
    used.set(r.i, num); ids.add(num);
    const [p1, p2] = segs[r.i];
    if (dist(p1, p2) < 1e-6) { rep.errors.push(`Thanh ${num} dài 0, bỏ qua`); continue; }
    members.push({ id: num, p1: roundV(p1, 4), p2: roundV(p2, 4), length: round(dist(p1, p2), 4) });
  }
  members.sort((a, b) => a.id - b.id);
  const unnamed = segs.length - used.size;
  if (unnamed) rep.errors.push(`${unnamed} đường tim không có số thanh, chưa dựng`);
  const pts = [];
  const nodeOf = (p) => { let i = pts.findIndex((q) => dist(p, q) <= TOL); if (i < 0) { pts.push(p); i = pts.length - 1; } return i; };
  for (const m of members) { m.n1 = nodeOf(m.p1); m.n2 = nodeOf(m.p2); }
  const nodes = pts.map((p, i) => ({ idx: i, xyz: roundV(p, 4), label: null, all_labels: [] }));
  if (nodeLabels.length) {
    const no = modeOffset(nodeLabels.map((t) => t[1]), pts);
    let lost = 0;
    for (const [lab, tp] of nodeLabels) { const r = nearest(pts, sub(tp, no)); if (r.d > TOL) lost++; else nodes[r.i].all_labels.push(lab); }
    if (lost) rep.warnings.push(`${lost} số nút không khớp nút nào`);
    for (const n of nodes) { n.all_labels.sort((a, b) => a - b); n.label = n.all_labels[0] ?? null; }
  }
  for (const m of members) { m.node1 = nodes[m.n1].label; m.node2 = nodes[m.n2].label; }
  return { members, nodes, report: rep };
}
