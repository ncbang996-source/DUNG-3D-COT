// Bu lông + bản mã + tấm đệm đề xuất theo quy tắc (chuyển từ src/plates.py, xem chú thích đầy đủ ở đó).
import { demKhe, ghiKep } from './bu_long.js';
import { dungNoi, thieuNoi, quaNut, khoangZ } from './noi_canh.js';
import { chanCot, khungMat, buChan, baoSuon, dungDe, tsChan } from './chan_cot.js';
import { add, sub, mul, neg, dot, cross, len, unit, dist, key, axis, round, roundV } from './vec.js';
import { isLeg, lungC, mepC, giuaC } from './huong_canh.js';

const SERIES = [6, 8, 10, 12, 14, 16], MAIN = new Set(['X', 'XĐ', 'XAD', 'XAT', 'XCS']);
const END = { brace: { 16: 25, 20: 30, 24: 40 }, main: { 16: 35, 20: 45, 24: 50 } };
const PITCH = { 16: 50, 20: 60, 24: 70 };
export const EDGE = { 16: 21, 20: 29, 24: 32 };
const FILLER = 45, DAY_NUT = 8, RONG_NUT = 1.7, CAO_X = 140;      // mm, mm, x bề rộng thanh cánh (N122: 1,7 - 1,85), mm
const SONG_SONG = 0.985;                           // mặt lệch cánh thanh cánh dưới ~10° (độ xiên thân cột 5-6°) coi là mặt cột; hơn nữa là mặt bên xà -> bản mã bẻ góc
export const kcDau = (type, d) => Math.max(1.5 * d, END[MAIN.has(type) ? 'main' : 'brace'][d] ?? 2 * d);
export const kcBu = (d) => Math.max(3 * d, PITCH[d] ?? 0);

export function hull(pts) {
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
// Hai thanh vách chạy liền cắt nhau tại nút, cánh liên kết quay lưng vào nhau: điểm giao đường tim và khe giữa hai cánh.
// p nằm trên mặt cánh thanh b, nrm hướng từ b sang a, gap (m)
export function giaoVach(members, thr = noiThang(members)) {
  const N = new Map(), out = [];
  for (const m of members) if (m.rule === 'plan') [m.p1, m.p2].forEach((p, k) => { if (thr.get(`${m.id}/${k}`) !== 'same') return; const q = key(p); if (!N.has(q)) N.set(q, { p, E: [] }); N.get(q).E.push(m); });
  for (const { p: node, E } of N.values()) {
    const G = []; for (const m of E) { const g = G.find((x) => Math.abs(dot(axis(x[0]), axis(m))) > 0.9999); g ? g.push(m) : G.push([m]); }
    if (G.length !== 2) continue;
    const [A, B] = G.map((g) => hinhThanh(g[0])), nrm = A.e2, w = cross(A.u, nrm), den = dot(B.u, w);
    if (dot(nrm, B.e2) > -0.999 || Math.abs(den) < 0.1) continue;
    const p = add(B.P1, mul(B.u, dot(sub(A.P1, B.P1), w) / den)), gap = dot(sub(A.P1, p), nrm); if (gap < -1e-3 || gap > 0.02) continue;
    const [a, b] = G.map((g) => g.find((m) => { const h = hinhThanh(m), t = dot(sub(p, h.P1), h.u); return t > -1e-3 && t < dist(h.P1, h.P2) + 1e-3; })); if (!a || !b) continue;
    out.push({ a, b, node, nrm, p, u: A.u, gap: Math.max(0, gap), ids: E.map((m) => m.id).sort((x, y) => x - y) });
  }
  return out;
}

export function noiThang(members) {                   // 'id/1|2' -> 'same' | 'diff'
  const byNode = new Map(), res = new Map();
  for (const m of members) for (const p of [m.p1, m.p2]) { const k = key(p); byNode.has(k) ? byNode.get(k).push(m) : byNode.set(k, [m]); }
  for (const m of members) if (!isLeg(m)) [m.p1, m.p2].forEach((p, i) => {
    for (const o of byNode.get(key(p))) if (o.id !== m.id && !isLeg(o) && Math.abs(Math.abs(dot(axis(m), axis(o))) - 1) < 1e-4) {
      if (m.ngat && m.ngat[i]) continue;           // chuỗi bị ngắt tại nút này khi gỡ chạm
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

// ---- bản mã trên CÁNH CÒN LẠI của thanh (vd nằm ngang trên cánh ngang của hai thanh biên xà), mục bm_tay có canh2: true
// Mặt ngoài của cánh còn lại ở đầu k: P = góc lưng tại đầu thanh, dv vào trong thanh, w từ lưng ra mép, n pháp tuyến ra ngoài (phía đặt bản mã)
export function matCanh2(m, k, lib, off = m[`poff${k + 1}`]) {
  const h = hinhThanh(m), s = lib[m.section];
  return { P: add(add(k ? h.P2 : h.P1, off || [0, 0, 0]), mul(h.e1, -s.b / 2000)), dv: k ? neg(h.u) : h.u, w: h.e2, n: neg(h.e1), b: s.b, L: len(sub(h.P2, h.P1)) * 1000 };
}
// (doc từ đầu thanh, ngang từ giữa cánh ra mép) mm <-> điểm 3D
export const diemCanh2 = (f, doc, ngang = 0) => add(f.P, add(mul(f.dv, doc / 1000), mul(f.w, (f.b / 2 + ngang) / 1000)));
export const toaCanh2 = (f, p) => { const v = sub(p, f.P); return { doc: dot(v, f.dv) * 1000, ngang: dot(v, f.w) * 1000 - f.b / 2 }; };
// khoảng cách (mm) từ bu lông tới mép cánh còn lại, kể cả góc vát
export function mepCanh2(m, k, lib, doc, ngang) {
  const s = lib[m.section], c = m[`cut${k + 1}`] ? (m[`cut${k + 1}`].flange === 'out' ? m[`cut${k + 1}`] : null) : m[`chamfer${k + 1}`] ? { a: s.b - s.t - s.r1, b: s.b - s.t - s.r1 } : null, L = 5000;
  return cachMep([doc, s.b / 2 + ngang], c ? [[0, 0], [L, 0], [L, s.b], [c.b, s.b], [0, s.b - c.a]] : [[0, 0], [L, 0], [L, s.b], [0, s.b]]);
}
// Bản mã trên cánh còn lại nối 2 thanh đối xứng nhau qua mặt phẳng đứng giữa chúng: { kia(id) = thanh đối diện, soi(v) = ảnh gương của vectơ từ nút }, hoặc null
export function doiCanh2(members, lib, p) {
  if (!p.canh2 || p.members.length !== 2) return null;
  const T = p.members.map((i) => members.find((m) => m.id === i)); if (T[0].section !== T[1].section) return null;
  const F = T.map((m) => matCanh2(m, key(m.p1) === p.nut ? 0 : 1, lib)), hieu = sub(F[0].dv, F[1].dv); if (len(hieu) < 1e-3) return null;
  const g = unit(hieu), soi = (v) => sub(v, mul(g, 2 * dot(v, g)));
  if (![[50, 0], [50, 10], [200, 0]].every(([x, y]) => len(sub(soi(sub(diemCanh2(F[0], x, y), p.node)), sub(diemCanh2(F[1], x, y), p.node))) < 2e-3)) return null;
  return { g, soi, kia: (id) => p.members.find((i) => i !== id) };
}
// Hình đối xứng: giữ nửa bên phía `ben` (+1 / -1 theo pháp tuyến g) rồi lật sang bên kia. P: đa giác 2D, g2: g trong hệ trục của P
export function lapDoi(P, g2, ben) {
  const l = Math.hypot(...g2), g = [ben * g2[0] / l, ben * g2[1] / l], f = (q) => q[0] * g[0] + q[1] * g[1], N = catNua(P, f), i0 = N.findIndex((q, i) => Math.abs(f(q)) < 1e-3 && Math.abs(f(N[(i + 1) % N.length])) < 1e-3);
  if (N.length < 3 || i0 < 0) return null;
  const V = [...N.slice(i0 + 1), ...N.slice(0, i0 + 1)], lat = (q) => { const c = 2 * f(q); return [q[0] - c * g[0], q[1] - c * g[1]]; };      // V[0] và V cuối nằm trên trục
  const Q = [...V, ...V.slice(1, -1).reverse().map(lat)], n = Q.length;
  return Q.filter((q, i) => { if (i && i !== V.length - 1) return true; const a = Q[(i + n - 1) % n], b = Q[(i + 1) % n]; return Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) > 0.05; });      // bỏ điểm trên trục nếu cạnh thẳng
}
// Các đầu thanh tại nút của đầu (m, k) có cánh còn lại nằm cùng một mặt phẳng với nó
export function cungMat2(members, lib, m, k) {
  const nk = key(k ? m.p2 : m.p1), f = matCanh2(m, k, lib);
  return members.flatMap((o) => (isLeg(o) ? [] : [0, 1].filter((i) => key(i ? o.p2 : o.p1) === nk).map((i) => ({ m: o, k: i })))).filter((o) => { if (o.m === m) return o.k === k; const g = matCanh2(o.m, o.k, lib); return dot(g.n, f.n) > 0.999 && Math.abs(dot(sub(g.P, f.P), f.n)) < 1.5e-3; });
}

// Bu lông mặc định của một đầu thanh theo quy tắc: [{doc, ngang, d}] mm; doc = từ đầu thanh vào, ngang = từ đường đinh ra mép cánh
export function bulongMau(m, k) {
  if (!m.bolt || !m.bolt.count) return [];
  const d = m.bolt.d_mm;
  return Array.from({ length: m.bolt.count }, (_, i) => ({ doc: kcDau(m.type, d) + luiBl(m, k) + i * kcBu(d), ngang: 0, d }));
}
// Bản mã sửa tay ứng với một nhóm thanh tại nút: cùng nút, cùng mặt phẳng, chung nhiều thanh nhất
export function timTay(tay, nut, n, ids) {
  let best = null, bn = 0;
  for (const t of tay) if (t.nut === nut && Math.abs(dot(t.n, n)) > 0.99) { const c = t.thanh.filter((i) => ids.includes(i)).length; if (c > bn) { best = t; bn = c; } }
  return best;
}
const catNua = (P, f) => P.flatMap((a, i) => { const b = P[(i + 1) % P.length], x = f(a), y = f(b), r = x >= 0 ? [a] : []; if ((x >= 0) !== (y >= 0)) { const t = x / (x - y); r.push([round(a[0] + t * (b[0] - a[0]), 5), round(a[1] + t * (b[1] - a[1]), 5)]); } return r; });
const trongHinh = ([x, y], P) => { let c = false; P.forEach(([x1, y1], i) => { const [x2, y2] = P[(i + 1) % P.length]; if ((y1 > y) !== (y2 > y) && x < x1 + (y - y1) * (x2 - x1) / (y2 - y1)) c = !c; }); return c; };
export const cachMep = ([x, y], P) => (trongHinh([x, y], P) ? 1 : -1) * Math.min(...P.map(([x1, y1], i) => {
  const [x2, y2] = P[(i + 1) % P.length], dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy); }));
function soatTay(m, k, L, s, warnings) {        // khoảng cách bu lông người dùng tự đặt
  const ten = `Thanh ${m.id}, đầu ${k + 1}`;
  L.forEach((b, i) => {
    const t = `${ten}, bu lông ${i + 1} (M${b.d})`, mep = s.b / 2 - b.ngang, lung = s.b / 2 + b.ngang, f = (v) => Math.round(v * 10) / 10;
    if (b.doc < kcDau(m.type, b.d) - 0.05) warnings.push(`${t}: cách đầu thanh ${f(b.doc)} mm < ${kcDau(m.type, b.d)} mm`);
    if (mep < EDGE[b.d] - 0.05) warnings.push(`${t}: cách mép cánh ${f(mep)} mm < ${EDGE[b.d]} mm`);
    if (lung < s.t + 0.9 * b.d) warnings.push(`${t}: quá sát lưng thanh, đầu bu lông cấn cánh kia`);
    L.slice(0, i).forEach((c, j) => { const d = Math.hypot(b.doc - c.doc, b.ngang - c.ngang), e = 3 * Math.max(b.d, c.d); if (d < e - 0.05) warnings.push(`${t}: cách bu lông ${j + 1} là ${f(d)} mm < 3d = ${e} mm`); });
  });
}

// Tính lại toàn bộ bu lông, bản mã theo trạng thái thanh hiện tại. Ghi poff1/poff2, chamfer1/2 vào thanh.
// m.bl_tay[k]: bu lông người dùng đặt ở đầu k; tay: bản mã sửa tay [{nut, n, thanh, t_mm?, hinh?, bu?, xoa?}],
// hinh / bu[].v là vectơ 3D (m) tính từ nút nên không phụ thuộc hệ trục bản mã.
// mm bu lông dời vào thêm so với khoảng cách đầu thanh tối thiểu (app dời khi gỡ chạm, đầu thanh đứng yên)
export const luiBl = (m, k) => (m.bl_lui && m.bl_lui[k]) || 0;
// Hai đầu thanh quay lưng vào nhau, khe giữa hai mặt lưng -1..12 mm
export const haiPhia = (a, b) => { const k = dot(sub(b.P, a.P), neg(a.n)); return dot(a.n, b.n) < -0.999 && k > -1e-3 && k < 0.012; };
// Bản mã bẻ góc nối thanh chéo trong tiết diện xà với cánh còn lại của thanh đứng mặt bên xà. Phần 'thanh' (pháp tuyến nA) và phần 'do' (pháp tuyến nB)
// cùng dày về phía pháp tuyến, gặp nhau tại đường bẻ qua goc theo truc. PA, PB: bu lông mỗi phần. Trả [phần thanh, phần đỡ] trong hệ trục mặt phẳng từng phần.
export function tamBe({ goc, truc, nA, nB, tp, PA, PB, d }) {
  let ta = unit(cross(truc, nA)), tb = unit(cross(truc, nB)); if (dot(sub(PA[0], goc), ta) < 0) ta = neg(ta); if (dot(ta, tb) < 0) tb = neg(tb);
  const r = 1.5 * d / 1000, tron = (P, t) => P.flatMap((p) => { const q = sub(p, goc); return Array.from({ length: 16 }, (_, k) => [dot(q, t) + r * Math.cos(k * Math.PI / 8), dot(q, truc) + r * Math.sin(k * Math.PI / 8)]); });
  const H = hull([...tron(PA, ta), ...tron(PB, tb)].map((q) => q.map((v) => round(v, 5)))), them = dot(tb, nA) > 0 ? tp / 1000 * Math.tan(Math.acos(Math.min(1, dot(nA, nB))) / 2) : 0;
  return [[ta, nA, (q) => q[0] + them], [tb, nB, (q) => them - q[0]]].map(([t, n, f]) => { const [a1, a2] = trucMat(n), D = (x, y) => add(mul(t, x), mul(truc, y));
    return { t_mm: tp, origin: roundV(goc, 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(n, 6), poly: hull(catNua(H, f).map(([x, y]) => { const v = D(x, y); return [round(dot(v, a1), 5), round(dot(v, a2), 5)]; })) }; });
}
// opt.sat: mô hình đã tự gỡ chạm - gộp các thanh lệch độ sâu vài mm vào một bản mã và ép sát vào nó, bu lông trùng chỗ tính một con.
export function banMa(members, lib, tay = [], opt = {}) {
  const tay2 = tay.filter((t) => t.canh2); tay = tay.filter((t) => !t.canh2);
  const warnings = [], byId = new Map(members.map((m) => [m.id, m])), legs = members.filter(isLeg);
  const legNodes = new Set(legs.flatMap((m) => [key(m.p1), key(m.p2)]));
  const legAt = (nk) => quaNut(legs.filter((m) => key(m.p1) === nk || key(m.p2) === nk), nk).sort((a, b) => Math.max(b.p1[2], b.p2[2]) - Math.max(a.p1[2], a.p2[2]))[0];
  const crossN = new Map();
  for (const m of members) if (m.x_pair) for (const p of [m.p1, m.p2]) if (!legNodes.has(key(p))) { const k = key(p); crossN.has(k) ? crossN.get(k).ms.push(m) : crossN.set(k, { p, ms: [m] }); }
  for (const [k, v] of crossN) if (v.ms.length < 4) crossN.delete(k);
  const thr = noiThang(members), ends = [];
  for (const m of members) {
    const bt = m.bl_tay || [null, null];
    if (isLeg(m) || ((!m.bolt || !m.bolt.count) && !bt[0] && !bt[1])) continue;
    const { P1, P2, u, e1, e2 } = hinhThanh(m), L = len(sub(P2, P1)), dmm = m.bolt ? m.bolt.d_mm : 16, n = m.bolt ? m.bolt.count : 0;
    const e0 = kcDau(m.type, dmm) / 1000, pt = kcBu(dmm) / 1000, s = lib[m.section], need = e0 + (n - 1) * pt;
    if (s.b / 2 < EDGE[dmm]) warnings.push(`Thanh ${m.id} ${m.section}: đường đinh cách mép ${s.b / 2} mm < tối thiểu ${EDGE[dmm]} mm (M${dmm})`);
    if (need > L / 2 + 1e-9) warnings.push(`Thanh ${m.id}: ${n} bu lông M${dmm} cần ${Math.round(need * 1000)} mm mỗi đầu, quá nửa chiều dài thanh`);
    [[P1, u, m.p1], [P2, neg(u), m.p2]].forEach(([P, dv, p], k) => {
      const nk = key(p);
      if (bt[k]) {
        if (!bt[k].length) return;
        soatTay(m, k, bt[k], s, warnings);
        ends.push({ id: m.id, end: k, nk, node: p, P, n: e2, dmm: Math.max(...bt[k].map((b) => b.d)), count: bt[k].length, t: s.t, rule: m.rule,
          ds: bt[k].map((b) => b.d), bolts: bt[k].map((b) => add(add(P, mul(dv, b.doc / 1000)), mul(e1, b.ngang / 1000))) });
        return;
      }
      if (!n || (crossN.has(nk) && (!opt.sat || (m.x_pair && thr.get(`${m.id}/${k}`) !== 'diff'))) || thr.get(`${m.id}/${k}`) === 'same') return;
      ends.push({ id: m.id, end: k, nk, node: p, P, n: e2, dmm, count: n, t: s.t, rule: m.rule, bolts: Array.from({ length: n }, (_, i) => add(P, mul(dv, e0 + luiBl(m, k) / 1000 + i * pt))) });
    });
  }
  // nút thanh cánh: đầu thanh vách ở trong thân hay ngoài thân (xà) - không dùng chung bản mã vì mặt cột chắn giữa
  const phiaThan = (e) => [0, 1].map((i) => (e.rule === 'face' || Math.abs(e.bolts[0][i]) <= Math.abs(e.node[i]) ? 0 : 1)).join();
  const trenDinh = (e) => legs.every((l) => (key(l.p1) !== e.nk && key(l.p2) !== e.nk) || Math.max(l.p1[2], l.p2[2]) < e.P[2]);      // bản mã nằm trên đỉnh thanh cánh: không bị mặt cột chắn
  const byNode = new Map(), plates = [], shift = new Map(), extra = [], chan = opt.sat ? chanCot(members) : new Map();
  for (const e of ends) byNode.has(e.nk) ? byNode.get(e.nk).push(e) : byNode.set(e.nk, [e]);
  for (const nk of chan.keys()) if (!byNode.has(nk)) byNode.set(nk, []);      // chân cột không có thanh xiên vẫn có sườn
  for (const [nk, es0] of byNode) {
    let es = es0; const groups = [];
    if (opt.sat) { matCot(nk, es0.filter((e) => e.rule === 'face')); es = es0.filter((e) => e.rule !== 'face'); }
    for (const e of es) {
      const g = groups.find(([h]) => (!opt.sat || !legNodes.has(nk) || phiaThan(h) === phiaThan(e)) && Math.abs(Math.abs(dot(h.n, e.n)) - 1) < 1e-3 && Math.abs(dot(sub(e.P, h.P), h.n)) < (opt.sat ? 6e-3 : 1.5e-3) && (!opt.sat || dot(h.n, e.n) > 0));
      g ? g.push(e) : groups.push([e]);
    }
    // hai lớp thanh vách quay lưng vào nhau, cách nhau cỡ chiều dày bản mã (đầu xà: thanh ngang dưới, thanh chéo trên): chung MỘT bản mã kẹp giữa
    if (opt.sat) for (let i = 0; i < groups.length; i++) for (let j = groups.length - 1; j > i; j--) {
      const [a, b] = [groups[i], groups[j]];
      if (haiPhia(a[0], b[0]) && (!legNodes.has(nk) || phiaThan(a[0]) === phiaThan(b[0]) || trenDinh(a[0])) && !tay.some((t) => t.nut === nk && ((!t.tu && a.some((e) => t.thanh.includes(e.id)) !== b.some((e) => t.thanh.includes(e.id))) || (t.rieng && [a, b].some((g) => g.some((e) => t.rieng.includes(e.id))))))) { a.push(...b); groups.splice(j, 1); }
    }
    const gan = new Map();                       // mỗi bản mã sửa tay chỉ ứng với MỘT nhóm: nhóm chung nhiều thanh nhất
    for (const t of tay) if (t.nut === nk) {
      let best = null, bn = 0;
      for (const g of groups) if (!gan.has(g) && Math.abs(dot(t.n, g[0].n)) > 0.99) { const c = t.thanh.filter((i) => g.some((e) => e.id === i)).length; if (c > bn) { best = g; bn = c; } }
      if (best) gan.set(best, t);
    }
    for (const g of groups) {
      const onLeg = legNodes.has(nk) && g.every((e) => e.rule === 'face'), many = g.some((e) => e.count > 2);
      const o = gan.get(g);
      if (o ? o.xoa : !(many || (onLeg && g.length >= 2))) continue;
      if (o && o.be2) { beVach(o, g, nk); continue; }
      const nref = g[0].n, tmin = Math.min(...g.map((e) => e.t)), tp = (o && o.t_mm) || (SERIES.find((t) => t >= tmin - 1e-9) ?? Math.ceil(tmin / 2) * 2);
      if (!opt.sat && g.some((e) => dot(e.n, nref) < 0)) warnings.push(`Nút (${g[0].node.join('; ')}): bản mã có thanh ở cả hai phía, cần xem lại`);
      const origin = g[0].P, [a1, a2] = trucMat(nref), pts = g.flatMap((e) => e.bolts), dmax = Math.max(...g.map((e) => e.dmm));
      const lo = g.flatMap((e) => e.bolts.map((p, i) => ({ p, d: e.ds ? e.ds[i] : e.dmm, id: e.id }))), bu = [];
      let nLeg = 0;
      const dich = () => { for (const e of g) if (!opt.sat || dot(e.n, nref) > 0) shift.set(`${e.id}/${e.end}`, mul(nref, tp / 1000 + (opt.sat ? dot(sub(origin, e.P), nref) : 0))); };
      for (const e of g) if (opt.sat && dot(e.n, nref) < 0) shift.set(`${e.id}/${e.end}`, mul(nref, dot(sub(origin, e.P), nref) - (o && o.kep ? 0 : tp / 1000)));      // lớp phía bên kia ép sát mặt kia của bản mã
      if (!onLeg && o && o.kep) dich();            // bản mã kẹp giữa thanh đỡ và các đầu thanh
      if (!onLeg && o && o.bu) o.bu.forEach((b, i) => {   // bu lông bắt vào thanh chạy qua / thanh đỡ
        const h = byId.get(b.id); if (!h) return;
        let p = add(g[0].node, b.v); p = add(p, mul(nref, dot(sub(origin, p), nref)));
        extra.push({ id: b.id, p, axis: nref, d_mm: b.d, t_mm: lib[h.section].t + tp, kind: 'plate_leg', bm: plates.length, stt: i });
        pts.push(p); lo.push({ p, d: b.d, id: b.id, canh: i }); bu.push({ v: roundV(sub(p, g[0].node), 6), d: b.d, id: b.id }); nLeg++;
      });
      if (onLeg) {
        dich();
        const lg = legAt(nk), ls = lib[lg.section], ul = axis(lg);
        const back = Math.abs(dot(lg.e2, nref)) >= Math.abs(dot(lg.e1, nref)) ? neg(lg.e2) : neg(lg.e1);
        let gp = add(g[0].node, mul(back, lungC(lg, lib) / 1000));
        gp = add(gp, mul(nref, dot(sub(origin, gp), nref)));
        nLeg = o && o.bu ? o.bu.length : Math.max(3, ...g.map((e) => e.count));
        for (let i = 0; i < nLeg; i++) {
          let p = add(gp, mul(ul, (i - (nLeg - 1) / 2) * kcBu(dmax) / 1000)), d = dmax;
          if (o && o.bu) { p = add(g[0].node, o.bu[i].v); p = add(p, mul(nref, dot(sub(origin, p), nref))); d = o.bu[i].d; }
          extra.push({ id: lg.id, p, axis: nref, d_mm: d, t_mm: ls.t + tp, kind: 'plate_leg', bm: plates.length, stt: i });
          pts.push(p); lo.push({ p, d, id: lg.id, canh: i }); bu.push({ v: roundV(sub(p, g[0].node), 6), d });
        }
      }
      if (!opt.sat || onLeg) pts.push(g[0].node);
      const r = 1.5 * dmax / 1000, circ = [];
      for (const p of pts) { const q = sub(p, origin), x = dot(q, a1), y = dot(q, a2);
        for (let k = 0; k < 16; k++) { const a = 2 * Math.PI * k / 16; circ.push([round(x + r * Math.cos(a), 5), round(y + r * Math.sin(a), 5)]); } }
      const phang = (p) => { const q = sub(p, origin); return [round(dot(q, a1), 5), round(dot(q, a2), 5)]; };
      const poly = o && o.hinh ? o.hinh.map((v) => phang(add(g[0].node, v))) : hull(circ), area = dienTich(poly);
      if (o && (o.hinh || o.bu)) for (const b of lo) {
        const c = cachMep(phang(b.p), poly) * 1000;
        if (c < EDGE[b.d] - 0.5) warnings.push(`Bản mã nút (${g[0].node.join('; ')}): bu lông M${b.d} của thanh ${b.id} ${c < 0 ? 'nằm ngoài bản mã' : `cách mép ${Math.round(c)} mm < ${EDGE[b.d]} mm`}`);
      }
      plates.push({ kind: 'gusset', node: [...g[0].node], members: [...new Set(g.map((e) => e.id))].sort((a, b) => a - b), t_mm: tp, on_leg: onLeg,
        origin: roundV(origin, 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(unit(onLeg || (o && o.kep) ? nref : neg(nref)), 6), poly,
        area_m2: round(area, 5), mass_kg: round(area * tp / 1000 * 7850, 2), bolt_max: Math.max(...g.map((e) => e.count)), d_max_mm: dmax,
        leg_bolts: nLeg, nut: nk, n: roundV(nref, 6), sua_tay: !!o && !o.tu, tu: !!(o && o.tu), kep: !!(o && o.kep), bu, lo: lo.map((b) => ({ ...b, p: phang(b.p) })), reason: o && o.buoc ? (o.tu ? 'thêm khi gỡ chạm' : 'người dùng thêm') : many ? '>2 bu lông' : '>=2 thanh tại nút thanh cánh' });
    }
  }
  // bản mã bẻ góc của thanh chéo tiết diện xà: vị trí do bước gỡ chạm tính sẵn (o.be2), phần đỡ có thể có mục sửa tay riêng (cùng nút, pháp tuyến khác)
  function beVach(o, g, nk) {
    const { node } = g[0], nA = o.be2.nA, nB = o.be2.nB, oB = timTay(tay.filter((t) => t !== o), nk, nB, g.map((e) => e.id)), tp = o.t_mm || (oB && oB.t_mm) || o.be2.t, bu = (oB && oB.bu) || o.bu || [], h = byId.get(bu[0] && bu[0].id); if (!h) return;
    const lo = [g.flatMap((e) => e.bolts.map((p, i) => ({ p, d: e.ds ? e.ds[i] : e.dmm, id: e.id }))), bu.map((b, i) => ({ p: add(node, b.v), d: b.d, id: b.id, canh: i }))], d = Math.max(...lo.flat().map((b) => b.d)), members = [...new Set(g.map((e) => e.id))], goc_deg = round(Math.acos(Math.min(1, dot(nA, nB))) * 180 / Math.PI, 1);
    tamBe({ goc: add(node, o.be2.goc), truc: o.be2.truc, nA, nB, tp, PA: lo[0].map((b) => b.p), PB: lo[1].map((b) => b.p), d }).forEach((p, i) => {
      const c = i ? oB : o, phang = (x) => { const q = sub(x, p.origin); return [round(dot(q, p.a1), 5), round(dot(q, p.a2), 5)]; }; if (c && c.xoa) return;
      if (c && c.hinh) p.poly = c.hinh.map((v) => phang(add(node, v))); if (p.poly.length < 3) return;
      if (i) lo[1].forEach((b) => extra.push({ id: b.id, p: b.p, axis: nB, d_mm: b.d, t_mm: lib[h.section].t + tp, kind: 'plate_leg', bm: plates.length, stt: b.canh }));
      const area = dienTich(p.poly);
      plates.push({ kind: 'gusset', node: [...node], members, on_leg: false, ...p, area_m2: round(area, 5), mass_kg: round(area * tp / 1000 * 7850, 2), bolt_max: Math.max(...g.map((e) => e.count)), d_max_mm: d, leg_bolts: i ? bu.length : 0, nut: nk, n: roundV(i ? nB : nA, 6),
        sua_tay: !!c && !c.tu, tu: c ? !!c.tu : !!o.tu, kep: false, bu: i ? bu.map((b) => ({ v: roundV(b.v, 6), d: b.d, id: b.id })) : [], be: { goc_deg, phan: i ? 'do' : 'thanh' }, lo: lo[i].map((b) => ({ ...b, p: phang(b.p) })),
        reason: `bản mã bẻ góc ${goc_deg}°: ${i ? 'phần áp cánh thanh đứng của xà' : 'phần bắt thanh chéo trong xà'} (một tấm, dựng thành 2 phần)` });
    });
  }
  // Bản mã mặt cột theo quy tắc N122 (mô hình đã gỡ chạm): mỗi nút, mỗi mặt cột MỘT bản mã cho cả thanh trong và ngoài.
  // Nút thanh cánh: áp mặt ngoài cánh, thanh ngoài ốp ngoài bản mã, thanh trong ốp mặt trong cánh, khe lấp tấm đệm.
  // Nút khác: nằm trong khe giữa lớp thanh trong và lớp thanh ngoài.
  function matCot(nk, es) {
    if (!es.length && !chan.has(nk)) return;
    const node = es.length ? es[0].node : chan.get(nk).p, lgs = quaNut(legs.filter((m) => key(m.p1) === nk || key(m.p2) === nk), nk), cum = [];
    const ng = (e) => (byId.get(e.id).variant.startsWith('in') ? neg(e.n) : e.n), nam = (e) => Math.abs(axis(byId.get(e.id))[2]) < 1e-3;
    for (const e of [...es].sort((a, b) => nam(a) - nam(b) || a.id - b.id)) { const N = ng(e), c = cum.find((q) => dot(q.N, N) > (nam(e) ? 0.99 : 1 - 1e-4)); c ? c.g.push(e) : cum.push({ N, g: [e] }); }
    if (chan.has(nk)) for (const e of ['e1', 'e2']) { const N = neg(chan.get(nk).l[e]); if (!cum.some((c) => dot(c.N, N) > 0.9)) cum.push({ N, g: [] }); }      // mặt không có thanh xiên: sườn chỉ bắt thanh cánh
    const gan = new Map();
    for (const t of tay) if (t.nut === nk) {
      let best = null, bn = 0;
      for (const c of cum) if (!gan.has(c) && Math.abs(dot(t.n, c.N)) > 0.99) { const q = t.thanh.filter((i) => c.g.some((e) => e.id === i)).length + (dot(t.n, c.N) ** 2) / 10; if (q >= 1 && q > bn) { best = c; bn = q; } }
      if (best) gan.set(best, t);
    }
    // mặt bên xà xiên so với mặt cột: một bản mã bẻ góc (kiểu 117 của N122) - phần áp mặt cột + phần bẻ theo mặt xà, đường bẻ tại góc lưng thanh cánh
    const songSong = (N) => lgs.some((l) => Math.max(Math.abs(dot(l.e1, N)), Math.abs(dot(l.e2, N))) > SONG_SONG);
    if (lgs.length) for (const c of cum) {
      if (songSong(c.N) || !c.g.every((e) => byId.get(e.id).xa) || (gan.get(c) && gan.get(c).xoa)) continue;
      const a = cum.filter((q) => q !== c && !q.kem && songSong(q.N) && dot(q.N, c.N) > 0.75 && !q.g.every((e) => byId.get(e.id).xa) && !(gan.get(q) && gan.get(q).xoa)).sort((x, y) => dot(y.N, c.N) - dot(x.N, c.N))[0]; if (!a) continue;
      const lb = Math.max(...lgs.map((l) => lungC(l, lib))) / 1000, ra = neg(huongCanh(lgs, node, a.N)), goc = add(node, add(mul(a.N, lb), mul(ra, lb))), truc = unit(cross(a.N, c.N));
      let ta = unit(cross(truc, a.N)), tb = unit(cross(truc, c.N)); if (dot(ta, ra) < 0) { ta = neg(ta); tb = neg(tb); }
      if (!c.g.every((e) => dot(sub(e.bolts[0], goc), tb) > 0)) continue;                    // xà phải ở phía lưng thanh cánh
      const t = SERIES.find((x) => x >= Math.min(...a.g.map((e) => e.t), ...c.g.map((e) => e.t)) - 1e-9) ?? 6, tay_t = [gan.get(a), gan.get(c)].map((o) => o && o.t_mm).find(Boolean);
      a.kem = c; c.chinh = a; a.be = c.be = { goc, truc, do_: Math.acos(Math.min(1, dot(a.N, c.N))), t: tay_t || t }; a.huong = ta; c.huong = tb;
    }
    cum.sort((x, y) => !!x.chinh - !!y.chinh);
    const trai = (c, q, p) => add(c.be.goc, add(mul(c.be.truc, dot(sub(p, c.be.goc), c.be.truc)), mul(c.huong, dot(sub(p, c.be.goc), q.huong))));      // trải điểm p của phần q sang mặt phẳng phần c
    for (const c of cum) {
      const { N, g } = c; if (!c.chinh && lgs.length && !lgs.some((l) => Math.max(Math.abs(dot(l.e1, N)), Math.abs(dot(l.e2, N))) > SONG_SONG)) continue;      
      const o = gan.get(c), many = g.some((e) => e.count > 2), onLeg = lgs.length > 0 && !c.chinh, de = chan.get(nk), kd = de && khungMat(de, N, lib), giuaX = crossN.has(nk);
      if (c.chinh && !c.chinh.pts) continue;
      const canhE = (e) => { const z = e.bolts[0][2]; return lgs.filter((l) => z >= khoangZ(l)[0] - 1e-3 && z <= khoangZ(l)[1] + 1e-3); };
      if (o ? o.xoa : !(c.be || de || giuaX || many || (onLeg && g.length >= 2))) {      // không có bản mã: ép sát thẳng vào đoạn thanh cánh có bu lông
        if (onLeg) for (const e of g) { const m = byId.get(e.id), c = canhE(e); if (!c.length || m.xa) continue; const l = lib[c[0].section], dl = (lungC(c[0], lib) - (m.variant.startsWith('in') ? l.t : 0)) / 1000 - dot(sub(e.P, node), N); if (Math.abs(dl) > 2e-4 && Math.abs(dl) < 0.016) shift.set(`${e.id}/${e.end}`, mul(N, dl)); }
        continue;
      }
      const trong = (e) => byId.get(e.id).variant.startsWith('in'), sau = (p) => dot(sub(p, node), N);
      const tmin = Math.min(...g.map((e) => e.t)); let tp = (o && o.t_mm) || (SERIES.find((t) => t >= tmin - 1e-9) ?? 6), mat; if (c.be) tp = c.be.t; else if (onLeg && !(o && o.t_mm)) tp = de ? tsChan(de.l).suon : Math.max(lgs.some((l) => lib[l.section].b >= 100) ? DAY_NUT : 0, tp);      // như N122: bản mã nút thanh cánh (HL / L100 trở lên) dày 8 trở lên
      // cột đổi cỡ thanh cánh tại nút: thanh trong áp đúng đoạn thanh cánh có bu lông của nó
      const liE = (e) => { const z = e.bolts[0][2], c = lgs.filter((l) => z >= khoangZ(l)[0] - 1e-3 && z <= khoangZ(l)[1] + 1e-3); return c.length ? Math.max(...c.map((l) => lungC(l, lib) - lib[l.section].t)) / 1000 : Math.min(...lgs.map((l) => lungC(l, lib) - lib[l.section].t)) / 1000; };
      if (onLeg) {
        const lb = Math.max(...lgs.map((l) => lungC(l, lib))) / 1000;
        mat = lb;
        for (const e of g) shift.set(`${e.id}/${e.end}`, mul(N, ((de || byId.get(e.id).xa) && trong(e) ? lb : trong(e) ? liE(e) : lb + tp / 1000) - sau(e.P)));
      } else if (c.chinh) {
        mat = sau(c.be.goc);
        for (const e of g) shift.set(`${e.id}/${e.end}`, mul(N, mat + (trong(e) ? 0 : tp / 1000) - sau(e.P)));
      } else {
        const qua = members.filter((m) => !isLeg(m) && m.rule === 'face' && Math.abs(dot(m.e2, N)) > 0.99 && (key(m.p1) === nk || key(m.p2) === nk));
        const D = (tr) => qua.filter((m) => m.variant.startsWith('in') === tr).map((m) => { const h = hinhThanh(m); return sau(key(m.p1) === nk ? h.P1 : h.P2); });
        const di = D(true), dn = D(false);
        if (di.length && dn.length) { mat = Math.max(...di); tp = Math.max(5, round((Math.min(...dn) - mat) * 1000, 1)); } else mat = di.length ? Math.max(...di) : Math.min(...dn) - tp / 1000;
        // các đầu thanh chênh độ sâu (thanh cánh đổi cỡ theo đoạn): ép sát vào bản mã
        for (const e of g) { const dl = mat + (trong(e) ? 0 : tp / 1000) - sau(e.P); if (Math.abs(dl) > 2e-4 && Math.abs(dl) < 0.016) shift.set(`${e.id}/${e.end}`, mul(N, dl)); }
      }
      const origin = add(node, mul(N, mat)), [a1, a2] = trucMat(N), phang = (p) => { const q = sub(p, origin); return [round(dot(q, a1), 5), round(dot(q, a2), 5)]; };
      const dmax = g.length ? Math.max(...[...g, ...(c.kem || c.chinh || { g: [] }).g].map((e) => e.dmm)) : buChan(de, kd)[0].d, lo = g.flatMap((e) => e.bolts.map((p, i) => ({ p, d: e.ds ? e.ds[i] : e.dmm, id: e.id }))), pts = lo.map((b) => b.p), bu = [];
      const B = o && o.bu ? o.bu.map((b) => ({ ...b, p: add(node, b.v) })) : [];
      if (de && !(o && o.bu)) for (const b of buChan(de, kd)) B.push({ id: de.l.id, d: b.d, p: kd.diem(b.s, b.z) });
      else if (onLeg && !(o && o.bu)) { const lg = legAt(nk), ul = axis(lg), tim = add(node, mul(huongCanh([lg], node, N), giuaC(lg, lib) / 1000)); for (let i = 0; i < 3; i++) B.push({ id: lg.id, d: dmax, p: add(tim, mul(ul, (i - 1) * kcBu(dmax) / 1000)) }); }
      B.forEach((b, i) => {
        const h = byId.get(b.id) || lgs[0]; if (!h) return;
        const p = add(b.p, mul(N, mat - sau(b.p)));
        extra.push({ id: h.id, p, axis: N, d_mm: b.d, t_mm: lib[h.section].t + tp, kind: 'plate_leg', bm: plates.length, stt: i });
        pts.push(p); lo.push({ p, d: b.d, id: h.id, canh: i }); bu.push({ v: roundV(sub(p, node), 6), d: b.d, id: h.id });
      });
      if (c.be) { c.pts = [...pts]; const q = c.kem || c.chinh; pts.push(...(c.kem ? q.g.flatMap((e) => e.bolts) : q.pts).map((p) => trai(c, q, p))); }
      const r = 1.5 * Math.max(dmax, de ? B[0]?.d || 0 : 0) / 1000, circ = []; let rong = 0;
      if (!c.be && !de && opt.sat) {
        if (giuaX) for (const s of [-1, 1]) pts.push(add(node, mul(a2, s * (CAO_X / 2000 - r))));      // bản mã giữa kiểu 312 của N122, cao tối thiểu 140
        else if (onLeg && !(o && o.gon)) for (const e of g) { const m = byId.get(e.id); if (m.xa) continue; const hu = huongCanh(lgs, node, N), dv = e.end ? neg(axis(m)) : axis(m), v = dot(dv, hu); if (v < 0.2) continue;
          const lg = legAt(nk), W = (RONG_NUT * lib[lg.section].b / 1000 + giuaC(lg, lib) / 1000 - 2 * r), x = Math.min(W / v, 0.35), P = add(node, mul(dv, x)); if (dot(sub(e.bolts[e.bolts.length - 1], node), dv) < x) rong = pts.push(add(P, mul(N, mat - sau(P)))); }      // bản mã ôm theo thanh ra khỏi mép thanh cánh
      }
      if (de) circ.push(...baoSuon(de, kd).map(phang));
      for (const p of pts) { const [x, y] = phang(p); for (let k = 0; k < 16; k++) { const a = 2 * Math.PI * k / 16; circ.push([round(x + r * Math.cos(a), 5), round(y + r * Math.sin(a), 5)]); } }
      let poly = o && o.hinh ? o.hinh.map((v) => phang(add(node, v))) : hull(circ);
      // nút gãy độ xiên: hai bản mã gặp nhau tại đường ngang qua nút (thực tế là một bản mã bẻ góc)
      const kia = cum.filter((q) => q !== c && dot(q.N, N) > 0.9 && !q.g.every((e) => byId.get(e.id).xa) && !(gan.get(q) && gan.get(q).xoa));
      if (c.be && !(o && o.hinh)) { const [gx, gy] = phang(c.be.goc), hx = dot(c.huong, a1), hy = dot(c.huong, a2), them = tp / 1000 * Math.tan(c.be.do_ / 2), dau = c.chinh ? 1 : -1; poly = catNua(poly, (q) => dau * ((q[0] - gx) * hx + (q[1] - gy) * hy) + them); }
      if (kia.length && !c.chinh && !(o && o.hinh)) { const zt = g.filter((e) => !nam(e)).reduce((a, e) => a + (e.bolts[0][2] - node[2]), 0), y0 = phang(add(node, mul(N, mat)))[1], sg = Math.sign(zt * a2[2]); if (sg) poly = catNua(poly, (q) => sg * (q[1] - y0)); }
      if (de && !(o && o.hinh)) { const y0 = phang(kd.diem(0, 0))[1], sg = Math.sign(a2[2]); poly = catNua(poly, (q) => sg * (q[1] - y0)); }
      if (poly.length < 3) continue;
      const area = dienTich(poly);
      if (o && !o.tu && (o.hinh || o.bu)) for (const b of lo) { const q = cachMep(phang(b.p), poly) * 1000; if (q < EDGE[b.d] - 0.5) warnings.push(`Bản mã nút (${node.join('; ')}): bu lông M${b.d} của thanh ${b.id} ${q < 0 ? 'nằm ngoài bản mã' : `cách mép ${Math.round(q)} mm < ${EDGE[b.d]} mm`}`); }
      plates.push({ kind: 'gusset', node: [...node], members: g.length ? [...new Set(g.map((e) => e.id))].sort((a, b) => a - b) : [de.l.id], t_mm: tp, on_leg: onLeg, origin: roundV(origin, 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(N, 6), poly,
        area_m2: round(area, 5), mass_kg: round(area * tp / 1000 * 7850, 2), bolt_max: Math.max(0, ...g.map((e) => e.count)), d_max_mm: dmax, leg_bolts: bu.length, nut: nk, n: roundV(N, 6), sua_tay: !!o && !o.tu, tu: !!(o && o.tu), kep: false, mat_cot: true, ...(de ? { chan: true } : {}), ...(rong ? { noi_rong: true } : {}), ...(giuaX ? { giua_x: true } : {}), bu,
        ...(c.be ? { be: { goc_deg: round(c.be.do_ * 180 / Math.PI, 1), phan: c.chinh ? 'xa' : 'cot' } } : {}),
        lo: lo.map((b) => ({ ...b, p: phang(b.p) })), reason: c.be ? `bản mã bẻ góc ${round(c.be.do_ * 180 / Math.PI, 1)}°: ${c.chinh ? 'phần bẻ theo mặt bên xà' : 'phần áp thanh cánh'} (một tấm, dựng thành 2 phần)` : de ? `chân cột sơ bộ: sườn ${kd.chinh ? 1 : 3}, hàn vào bản đế` : giuaX ? 'bản mã giữa chữ X, kẹp giữa hai thanh xiên' : o && o.buoc ? (o.tu ? 'thêm khi gỡ chạm' : 'người dùng thêm') : many ? '>2 bu lông' : '>=2 thanh tại nút thanh cánh' });
      // tấm đệm cho bu lông thanh trong nằm ngoài cánh thanh cánh
      if (onLeg && !de) for (const e of g) if (trong(e) && !byId.get(e.id).xa) for (const [i, b] of e.bolts.entries()) {
        const d = e.ds ? e.ds[i] : e.dmm, q = cachCanh(lgs, node, N, b), gap = (mat - liE(e)) * 1000; if (q <= 0) continue;
        const h = Math.min(FILLER / 2, q) / 1000, H = FILLER / 2000, di = huongCanh(lgs, node, N), [cx, cy] = phang(b), v = [dot(di, a1), dot(di, a2)], lv = Math.hypot(...v), x = [v[0] / lv, v[1] / lv], y = [-x[1], x[0]];
        const po = [[-h, -H], [H, -H], [H, H], [-h, H]].map(([s, t]) => [round(cx + s * x[0] + t * y[0], 5), round(cy + s * x[1] + t * y[1], 5)]), ar = (h + H) * 2 * H, og = add(origin, mul(N, -gap / 1000));
        plates.push({ kind: 'filler', node: [...node], members: [e.id], t_mm: round(gap, 1), on_leg: true, origin: roundV(og, 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(N, 6), poly: po, area_m2: round(ar, 7), mass_kg: round(ar * gap / 1000 * 7850, 3), bolt_max: 1, d_max_mm: d, leg_bolts: 0, reason: 'tấm đệm giữa thanh trong và bản mã' });
      }
    }
  }
  // hướng từ lưng ra mép của cánh thanh cánh nằm trên mặt có pháp tuyến N; khoảng cách (mm) từ điểm tới mép cánh, dương = ngoài cánh
  function huongCanh(L, node, N) { const l = L[0]; return Math.abs(dot(l.e2, N)) >= Math.abs(dot(l.e1, N)) ? l.e1 : l.e2; }
  function cachCanh(L, node, N, p) { const z = p[2] >= node[2], l = [...L].sort((a, b) => (z ? 1 : -1) * ((b.p1[2] + b.p2[2]) - (a.p1[2] + a.p2[2])))[0], v = sub(p, node), u = axis(l), d = huongCanh([l], node, N); return dot(sub(v, mul(u, dot(v, u))), d) * 1000 - mepC(l, lib); }

  for (const [nk, { p: base, ms }] of crossN) {
    if (opt.sat && !ms.some((m) => thr.get(`${m.id}/${key(m.p1) === nk ? 0 : 1}`) === 'same')) continue;      // cả hai thanh chéo đổi tiết diện tại giao: 4 nửa thanh bắt vào bản mã giữa
    const geo = ms.map(hinhThanh), nrm = unit(geo[0].e2), pl = geo.map((g) => dot(g.P1, nrm)).sort((a, b) => a - b);
    const lo = pl[0], hi = pl[pl.length - 1], gap = hi - lo, b0 = dot(base, nrm), dmm = Math.max(...ms.map((m) => (m.bolt ? m.bolt.d_mm : 16)));
    const ids = [...new Set([ms[0].id, ms[ms.length - 1].id])], tsum = ids.reduce((a, i) => a + lib[byId.get(i).section].t, 0);
    extra.push({ id: ms[0].id, p: add(base, mul(nrm, (lo + hi) / 2 - b0)), axis: nrm, d_mm: dmm, t_mm: gap * 1000 + tsum, kind: 'cross', centered: true });
    if (gap > 1e-4 && !(opt.sat && plates.some((p) => p.nut === nk && Math.abs(dot(p.n, nrm)) > 0.99 && cachMep([dot(sub(base, p.origin), p.a1), dot(sub(base, p.origin), p.a2)], p.poly) > 0))) {
      const [a1, a2] = trucMat(nrm), h = FILLER / 2000;
      plates.push({ kind: 'filler', node: [...base], members: ms.map((m) => m.id).sort((a, b) => a - b), t_mm: round(gap * 1000, 1), on_leg: false,
        origin: roundV(add(base, mul(nrm, lo - b0)), 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(nrm, 6), poly: [[-h, -h], [h, -h], [h, h], [-h, h]],
        area_m2: round((FILLER / 1000) ** 2, 7), mass_kg: round((FILLER / 1000) ** 2 * gap * 7850, 3), bolt_max: 1, d_max_mm: dmm, leg_bolts: 0, reason: 'tấm đệm nút giao chữ X' });
    }
  }
  for (const c of giaoVach(members, thr)) {      // giao hai thanh chéo vách: 1 bu lông + tấm đệm dày bằng khe (người dùng chốt)
    const { a, b, nrm, p, gap, node, ids } = c, dmm = Math.max(...[a, b].map((m) => (m.bolt ? m.bolt.d_mm : 16)));
    extra.push({ id: a.id, p: add(p, mul(nrm, gap / 2)), axis: nrm, d_mm: dmm, t_mm: gap * 1000 + lib[a.section].t + lib[b.section].t, kind: 'cross', centered: true });
    if (gap < 5e-4) continue;
    const h = FILLER / 2000, a1 = c.u, a2 = unit(cross(nrm, a1));
    plates.push({ kind: 'filler', node: [...node], members: ids, t_mm: round(gap * 1000, 1), on_leg: false, origin: roundV(p, 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(nrm, 6), poly: [[-h, -h], [h, -h], [h, h], [-h, h]],
      area_m2: round(4 * h * h, 7), mass_kg: round(4 * h * h * gap * 7850, 3), bolt_max: 1, d_max_mm: dmm, leg_bolts: 0, reason: 'tấm đệm giao thanh chéo vách' });
  }
  for (const o of tay2) {
    const T = o.thanh.map((i) => byId.get(i)).filter(Boolean).map((m) => { const k = key(m.p1) === o.nut ? 0 : 1; return { m, k, f: matCanh2(m, k, lib, opt.giuDich ? m[`poff${k + 1}`] : shift.get(`${m.id}/${k}`)) }; }).filter(({ m, k }) => key(k ? m.p2 : m.p1) === o.nut);
    if (o.xoa || !T.length) continue;
    const { m: m0, k: k0, f: f0 } = T[0], N = f0.n, node = k0 ? m0.p2 : m0.p1, ten = `Bản mã trên cánh còn lại, nút (${node.join('; ')})`;
    if (dot(N, o.n) < 0.99) { warnings.push(`${ten}: thanh ${m0.id} đã đổi hướng cánh, cần đặt lại bản mã`); continue; }
    for (const t of T) { const h = dot(sub(t.f.P, f0.P), N) * 1000; if (dot(t.f.n, N) < 0.999 || Math.abs(h) > 1.5) warnings.push(`${ten}: cánh thanh ${t.m.id} không cùng mặt với thanh ${m0.id}`); }
    const tp = o.t_mm || 6, [a1, a2] = trucMat(N), origin = add(node, mul(N, dot(sub(f0.P, node), N))), phang = (p) => { const q = sub(p, origin); return [round(dot(q, a1), 5), round(dot(q, a2), 5)]; }, lo = [], bu = [];
    (o.bu || []).forEach((b, i) => {
      const t = T.find((x) => x.m.id === b.id); if (!t) return;
      let p = add(node, b.v); p = add(p, mul(N, dot(sub(origin, p), N)));
      const c = toaCanh2(t.f, p), mep = mepCanh2(t.m, t.k, lib, c.doc, c.ngang); if (mep < EDGE[b.d] - 0.5) warnings.push(`${ten}: bu lông M${b.d} trên thanh ${b.id} ${mep < 0 ? 'nằm ngoài cánh' : `cách mép cánh ${Math.round(mep)} mm < ${EDGE[b.d]} mm`}`);
      extra.push({ id: b.id, p, axis: N, d_mm: b.d, t_mm: lib[t.m.section].t + tp, kind: 'plate_leg', bm: plates.length, stt: bu.length });
      lo.push({ p: phang(p), d: b.d, id: b.id, canh: bu.length }); bu.push({ v: roundV(sub(p, node), 6), d: b.d, id: b.id });
    });
    const dmax = Math.max(16, ...bu.map((b) => b.d)), r = 1.5 * dmax / 1000, poly = o.hinh ? o.hinh.map((v) => phang(add(node, v))) : hull(lo.flatMap(({ p: [x, y] }) => Array.from({ length: 16 }, (_, k) => [round(x + r * Math.cos(k * Math.PI / 8), 5), round(y + r * Math.sin(k * Math.PI / 8), 5)])));
    if (poly.length < 3) continue;
    for (const b of lo) { const c = cachMep(b.p, poly) * 1000; if (c < EDGE[b.d] - 0.5) warnings.push(`${ten}: bu lông M${b.d} của thanh ${b.id} ${c < 0 ? 'nằm ngoài bản mã' : `cách mép ${Math.round(c)} mm < ${EDGE[b.d]} mm`}`); }
    const area = dienTich(poly);
    plates.push({ kind: 'gusset', canh2: true, node: [...node], members: T.map((t) => t.m.id).sort((a, b) => a - b), t_mm: tp, on_leg: false, origin: roundV(origin, 5), a1: roundV(a1, 6), a2: roundV(a2, 6), thick_dir: roundV(N, 6), poly, area_m2: round(area, 5), mass_kg: round(area * tp / 1000 * 7850, 2),
      bolt_max: Math.max(0, ...T.map((t) => bu.filter((b) => b.id === t.m.id).length)), d_max_mm: dmax, leg_bolts: bu.length, nut: o.nut, n: roundV(N, 6), sua_tay: !o.tu, tu: !!o.tu, kep: false, bu, lo, reason: o.tu ? 'nối hai mặt bên ở mũi xà, thêm khi gỡ chạm' : 'người dùng thêm trên cánh còn lại' });
  }
  for (const m of legs) if (m.noi && !m.noi.cho) { const q = dungNoi(m, byId, lib); extra.push(...q.bolts.map((b) => ({ ...b, bm: b.bm + plates.length }))); plates.push(...q.plates); }
  const chanDe = dungDe(members, lib, plates); plates.push(...chanDe.P); warnings.push(...chanDe.W);
  { const T = thieuNoi(members), Z = new Map(); for (const c of T) { const z = c.node[2].toFixed(2); Z.has(z) ? Z.get(z).push(c) : Z.set(z, [c]); }
    for (const [z, C] of Z) warnings.push(`Cao ${+z} m: thanh cánh đổi ${C[0].duoi.section} / ${C[0].tren.section} ở ${C.length} góc cột chưa có mối nối${opt.sat ? ' (thân cột gãy độ xiên đúng chỗ nối, cần làm tay)' : ', bấm Tự gỡ chạm tại nút để app thêm'}`); }
  const bolts = [];
  for (const e of ends) for (const [i, b] of e.bolts.entries()) {
    const p = add(b, shift.get(`${e.id}/${e.end}`) || [0, 0, 0]);
    bolts.push({ id: e.id, p: roundV(p, 5), axis: roundV(unit(e.n), 6), d_mm: e.ds ? e.ds[i] : e.dmm, t_mm: e.t, kind: 'member', dau: e.end, stt: i, nut: roundV(huongDaiOc(e.n, p), 6) });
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
  if (opt.dem !== false) { if (opt.sat) plates.push(...demKhe(members, lib, plates, bolts)); ghiKep(members, lib, plates, bolts); }
  bolts.push(...chanDe.L);
  return { plates, bolts, warnings };
}
