// Bu lông + bản mã + tấm đệm đề xuất theo quy tắc (chuyển từ src/plates.py, xem chú thích đầy đủ ở đó).
import { add, sub, mul, neg, dot, cross, len, unit, key, axis, round, roundV } from './vec.js';
import { isLeg } from './huong_canh.js';

const SERIES = [6, 8, 10, 12, 14, 16], MAIN = new Set(['X', 'XĐ', 'XAD', 'XAT', 'XCS']);
const END = { brace: { 16: 25, 20: 30, 24: 40 }, main: { 16: 35, 20: 45, 24: 50 } };
const PITCH = { 16: 50, 20: 60, 24: 70 }, EDGE = { 16: 21, 20: 29, 24: 32 };
const FILLER = 45;
export const kcDau = (type, d) => Math.max(1.5 * d, END[MAIN.has(type) ? 'main' : 'brace'][d] ?? 2 * d);
export const kcBu = (d) => Math.max(3 * d, PITCH[d] ?? 0);

function hull(pts) {
  const P = [...new Map(pts.map((p) => [p.join(), p])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return P;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (L) => { const h = []; for (const p of L) { while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } return h.slice(0, -1); };
  return [...half(P), ...half([...P].reverse())];
}
export const dienTich = (P) => Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

export function hinhThanh(m) {                 // đường tim thực vẽ
  const off = (m.offs && m.offs[m.variant]) || [0, 0, 0], p1 = m.p1d || m.p1, p2 = m.p2d || m.p2;
  const [e1, e2] = m.rule === 'leg' ? [m.e1, m.e2] : m.frames[m.variant];
  return { P1: add(p1, off), P2: add(p2, off), u: unit(sub(p2, p1)), e1, e2 };
}
function noiThang(members) {                   // 'id/1|2' -> 'same' | 'diff'
  const byNode = new Map(), res = new Map();
  for (const m of members) for (const p of [m.p1, m.p2]) { const k = key(p); byNode.has(k) ? byNode.get(k).push(m) : byNode.set(k, [m]); }
  for (const m of members) if (!isLeg(m)) [m.p1, m.p2].forEach((p, i) => {
    for (const o of byNode.get(key(p))) if (o.id !== m.id && !isLeg(o) && Math.abs(Math.abs(dot(axis(m), axis(o))) - 1) < 1e-4) {
      const k = `${m.id}/${i}`; if (res.get(k) !== 'same') res.set(k, o.section === m.section ? 'same' : 'diff');
    }
  });
  return res;
}
function trucMat(n) { const a = cross(n, [0, 0, 1]), a1 = len(a) > 1e-6 ? unit(a) : [1, 0, 0]; return [a1, unit(cross(n, a1))]; }
function huongDaiOc(ax, at) {
  const a = unit(ax), r = [at[0], at[1], 0];
  if (len(r) > 1e-6 && Math.abs(dot(a, unit(r))) > 0.3) return dot(a, r) > 0 ? a : neg(a);
  return a[2] < 0 ? a : neg(a);
}

// Tính lại toàn bộ bu lông, bản mã theo trạng thái thanh hiện tại. Ghi poff1/poff2, chamfer1/2 vào thanh.
export function banMa(members, lib) {
  const warnings = [], byId = new Map(members.map((m) => [m.id, m])), legs = members.filter(isLeg);
  const legNodes = new Set(legs.flatMap((m) => [key(m.p1), key(m.p2)]));
  const legAt = (nk) => legs.filter((m) => key(m.p1) === nk || key(m.p2) === nk).sort((a, b) => Math.max(b.p1[2], b.p2[2]) - Math.max(a.p1[2], a.p2[2]))[0];
  const crossN = new Map();
  for (const m of members) if (m.x_pair) for (const p of [m.p1, m.p2]) if (!legNodes.has(key(p))) { const k = key(p); crossN.has(k) ? crossN.get(k).ms.push(m) : crossN.set(k, { p, ms: [m] }); }
  for (const [k, v] of crossN) if (v.ms.length < 4) crossN.delete(k);
  const thr = noiThang(members), ends = [];
  for (const m of members) {
    if (isLeg(m) || !m.bolt || !m.bolt.count) continue;
    const { P1, P2, u, e2 } = hinhThanh(m), L = len(sub(P2, P1)), dmm = m.bolt.d_mm, n = m.bolt.count;
    const e0 = kcDau(m.type, dmm) / 1000, pt = kcBu(dmm) / 1000, s = lib[m.section], need = e0 + (n - 1) * pt;
    if (s.b / 2 < EDGE[dmm]) warnings.push(`Thanh ${m.id} ${m.section}: đường đinh cách mép ${s.b / 2} mm < tối thiểu ${EDGE[dmm]} mm (M${dmm})`);
    if (need > L / 2 + 1e-9) warnings.push(`Thanh ${m.id}: ${n} bu lông M${dmm} cần ${Math.round(need * 1000)} mm mỗi đầu, quá nửa chiều dài thanh`);
    [[P1, u, m.p1], [P2, neg(u), m.p2]].forEach(([P, dv, p], k) => {
      const nk = key(p);
      if (crossN.has(nk) || thr.get(`${m.id}/${k}`) === 'same') return;
      ends.push({ id: m.id, end: k, nk, node: p, P, n: e2, dmm, count: n, t: s.t, rule: m.rule, bolts: Array.from({ length: n }, (_, i) => add(P, mul(dv, e0 + i * pt))) });
    });
  }
  const byNode = new Map(), plates = [], shift = new Map(), extra = [];
  for (const e of ends) byNode.has(e.nk) ? byNode.get(e.nk).push(e) : byNode.set(e.nk, [e]);
  for (const [nk, es] of byNode) {
    const groups = [];
    for (const e of es) {
      const g = groups.find(([h]) => Math.abs(Math.abs(dot(h.n, e.n)) - 1) < 1e-3 && Math.abs(dot(sub(e.P, h.P), h.n)) < 1.5e-3);
      g ? g.push(e) : groups.push([e]);
    }
    for (const g of groups) {
      const onLeg = legNodes.has(nk) && g.every((e) => e.rule === 'face'), many = g.some((e) => e.count > 2);
      if (!(many || (onLeg && g.length >= 2))) continue;
      const nref = g[0].n, tmin = Math.min(...g.map((e) => e.t)), tp = SERIES.find((t) => t >= tmin - 1e-9) ?? Math.ceil(tmin / 2) * 2;
      if (g.some((e) => dot(e.n, nref) < 0)) warnings.push(`Nút (${g[0].node.join('; ')}): bản mã có thanh ở cả hai phía, cần xem lại`);
      const origin = g[0].P, [a1, a2] = trucMat(nref), pts = g.flatMap((e) => e.bolts), dmax = Math.max(...g.map((e) => e.dmm));
      let nLeg = 0;
      if (onLeg) {
        for (const e of g) shift.set(`${e.id}/${e.end}`, mul(nref, tp / 1000));
        const lg = legAt(nk), ls = lib[lg.section], ul = axis(lg);
        const back = Math.abs(dot(lg.e2, nref)) >= Math.abs(dot(lg.e1, nref)) ? neg(lg.e2) : neg(lg.e1);
        let gp = add(g[0].node, mul(back, ls.b / 2000));
        gp = add(gp, mul(nref, dot(sub(origin, gp), nref)));
        nLeg = Math.max(3, ...g.map((e) => e.count));
        for (let i = 0; i < nLeg; i++) {
          const p = add(gp, mul(ul, (i - (nLeg - 1) / 2) * kcBu(dmax) / 1000));
          extra.push({ id: lg.id, p, axis: nref, d_mm: dmax, t_mm: ls.t + tp, kind: 'plate_leg' });
          pts.push(p);
        }
      }
      pts.push(g[0].node);
      const r = 1.5 * dmax / 1000, circ = [];
      for (const p of pts) { const q = sub(p, origin), x = dot(q, a1), y = dot(q, a2);
        for (let k = 0; k < 16; k++) { const a = 2 * Math.PI * k / 16; circ.push([round(x + r * Math.cos(a), 5), round(y + r * Math.sin(a), 5)]); } }
      const poly = hull(circ), area = dienTich(poly);
      plates.push({ kind: 'gusset', node: [...g[0].node], members: [...new Set(g.map((e) => e.id))].sort((a, b) => a - b), t_mm: tp, on_leg: onLeg,
        origin: roundV(origin, 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(unit(onLeg ? nref : neg(nref)), 6), poly,
        area_m2: round(area, 5), mass_kg: round(area * tp / 1000 * 7850, 2), bolt_max: Math.max(...g.map((e) => e.count)), d_max_mm: dmax,
        leg_bolts: nLeg, reason: many ? '>2 bu lông' : '>=2 thanh tại nút thanh cánh' });
    }
  }
  for (const { p: base, ms } of crossN.values()) {
    const geo = ms.map(hinhThanh), nrm = unit(geo[0].e2), pl = geo.map((g) => dot(g.P1, nrm)).sort((a, b) => a - b);
    const lo = pl[0], hi = pl[pl.length - 1], gap = hi - lo, b0 = dot(base, nrm), dmm = Math.max(...ms.map((m) => (m.bolt ? m.bolt.d_mm : 16)));
    const ids = [...new Set([ms[0].id, ms[ms.length - 1].id])], tsum = ids.reduce((a, i) => a + lib[byId.get(i).section].t, 0);
    extra.push({ id: ms[0].id, p: add(base, mul(nrm, (lo + hi) / 2 - b0)), axis: nrm, d_mm: dmm, t_mm: gap * 1000 + tsum, kind: 'cross', centered: true });
    if (gap > 1e-4) {
      const [a1, a2] = trucMat(nrm), h = FILLER / 2000;
      plates.push({ kind: 'filler', node: [...base], members: ms.map((m) => m.id).sort((a, b) => a - b), t_mm: round(gap * 1000, 1), on_leg: false,
        origin: roundV(add(base, mul(nrm, lo - b0)), 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(nrm, 6), poly: [[-h, -h], [h, -h], [h, h], [-h, h]],
        area_m2: round((FILLER / 1000) ** 2, 7), mass_kg: round((FILLER / 1000) ** 2 * gap * 7850, 3), bolt_max: 1, d_max_mm: dmm, leg_bolts: 0, reason: 'tấm đệm nút giao chữ X' });
    }
  }
  const bolts = [];
  for (const e of ends) for (const b of e.bolts) {
    const p = add(b, shift.get(`${e.id}/${e.end}`) || [0, 0, 0]);
    bolts.push({ id: e.id, p: roundV(p, 5), axis: roundV(unit(e.n), 6), d_mm: e.dmm, t_mm: e.t, kind: 'member', nut: roundV(huongDaiOc(e.n, p), 6) });
  }
  for (const b of extra) bolts.push({ ...b, p: roundV(b.p, 5), axis: roundV(unit(b.axis), 6), nut: roundV(huongDaiOc(b.axis, b.p), 6) });
  for (const m of members) {
    const diag = !isLeg(m) && Math.max(...axis(m).map(Math.abs)) < 1 - 1e-6;
    [0, 1].forEach((k) => {
      const user = m.vat_tay && m.vat_tay[k];                    // người dùng bật/tắt vát tay
      m[`chamfer${k + 1}`] = user == null ? diag && !thr.has(`${m.id}/${k}`) : user;
      const s = shift.get(`${m.id}/${k}`);
      if (s) m[`poff${k + 1}`] = roundV(s, 6); else delete m[`poff${k + 1}`];
    });
  }
  return { plates, bolts, warnings };
}
