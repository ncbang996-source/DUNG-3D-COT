// Mối nối thanh cánh khi đổi tiết diện, kiểu N122 (người dùng chốt): đoạn dưới kéo qua nút, hai đoạn cách nhau 10 mm phía trên bản mã,
// 2 bản nối ngoài ở hai mặt + 1 thép góc nối trong (vát góc lưng), tấm đệm bù chỗ lệch chiều dày. Thông số nằm ở đoạn TRÊN: m.noi
// Một hàng bu lông mỗi cánh; không đủ chỗ giữa hai nút thì 2 hàng so le (người dùng chốt): g2 = khoảng cách hai đường đinh tới lưng thanh cánh.
//   { duoi: id đoạn dưới, x: mm từ nút tới giữa khe, n: bu lông mỗi cánh mỗi bên, d, t: bản nối ngoài, goc: [tên, b, t] }; m.noi_tay: phần người dùng sửa.
import { add, sub, mul, neg, dot, cross, dist, unit, key, axis, round, roundV } from './vec.js';
import { isLeg, lungC, giuaC } from './huong_canh.js';
import { kcDau, kcBu, dienTich } from './ban_ma.js';
import { khoiThanh, khoiBanMa, lunNhom } from './khoi_loi.js';
import { canBuLong } from './bu_long.js';
import { JIS } from './tiet_dien.js';

const KHE = 10, DAY = [6, 8, 10, 12, 14, 16, 18, 20];
const len_ = (m) => axis(m)[2] < 0 ? neg(axis(m)) : axis(m);      // trục hướng lên

// Các chỗ thanh cánh đổi tiết diện: [{nut, node, duoi, tren}]
export function capNoi(members) {
  const N = new Map();
  for (const m of members) if (isLeg(m)) for (const p of [m.p1, m.p2]) { const q = key(p); N.has(q) ? N.get(q).E.push(m) : N.set(q, { p, E: [m] }); }
  const out = [];
  for (const [nut, { p, E }] of N) { if (E.length !== 2 || E[0].section === E[1].section) continue; const [duoi, tren] = [...E].sort((a, b) => a.p1[2] + a.p2[2] - b.p1[2] - b.p2[2]); out.push({ nut, node: p, duoi, tren }); }
  return out;
}
export const thieuNoi = (members) => capNoi(members).filter((c) => !c.tren.noi);
// Thanh cánh thật sự đi qua nút: đoạn trên đã dời lên khỏi nút thì không tính
export const quaNut = (L, nut) => L.filter((l) => !(l.noi && l.noi.nut === nut));
// Khoảng cao độ thật của đoạn thanh cánh (kể cả phần kéo qua nút)
export const khoangZ = (l) => { const a = (l.p1d || l.p1)[2], b = (l.p2d || l.p2)[2]; return [Math.min(a, b), Math.max(a, b)]; };

const HANG2 = { 150: [55, 110], 175: [60, 130], 200: [60, 150] };      // đường đinh 2 hàng theo bề rộng cánh (JIS), mm
export const haiHang = (b) => HANG2[b] || null;
// 2 hàng: bước dọc giữa hai con kế nhau (khác hàng), để mọi cặp bu lông cách nhau >= kcBu
const buoc2 = (o) => Math.ceil(Math.max(kcBu(o.d) / 2, Math.sqrt(Math.max(0, kcBu(o.d) ** 2 - (o.g2[1] - o.g2[0]) ** 2))) / 5) * 5;
const nuaDai = (o) => KHE / 2 + 2 * kcDau('X', o.d) + (o.g2 ? (o.n - 1) * buoc2(o) : (o.n - 0.5) * kcBu(o.d));      // 1 hàng: hai cánh so le nửa bước
export const daiNoi = (o) => Math.ceil(2 * nuaDai(o) / 10) * 10;

// Bản nối dày hơn thanh cánh trên một cỡ (như N122: t9 / t8 -> d10, t7 -> d8); tổng diện tích trừ lỗ không nhỏ hơn thanh cánh trên (trừ 1 lỗ mỗi cánh).
// 2 hàng so le: mỗi cánh trừ 2 lỗ, bù s2/4g
function dayNoi({ goc, d, g2, ...q }, a) {
  const lo = g2 ? Math.max(d + 2, 2 * (d + 2) - buoc2({ d, g2 }) ** 2 / (4 * (g2[1] - g2[0]))) : d + 2, can = a.A_pdf_cm2 ? a.A_pdf_cm2 * 100 - 2 * (d + 2) * a.t : (2 * a.b - a.t - 2 * (d + 2)) * a.t;
  return DAY.find((t) => t > a.t && 2 * (a.b - lo) * t + (2 * goc[1] - goc[2] - 2 * lo) * goc[2] >= can) ?? 20;
}
function chon(c, lib, n0, d) {
  const a = lib[c.tren.section];
  const bo = Object.entries(JIS).filter(([, v]) => v[0] <= a.b - a.t).sort((x, y) => y[1][0] - x[1][0] || Math.abs(x[1][1] - a.t) - Math.abs(y[1][1] - a.t))[0];
  if (!bo) return null;
  const goc = [bo[0], bo[1][0], bo[1][1]], o = { duoi: c.duoi.id, nut: c.nut, n: Math.max(2, Math.ceil(n0 / 2)), d, goc };
  o.t = dayNoi(o, a); return { ...o, ...(c.tren.noi_tay || {}) };
}
// cắt hai đoạn thanh cánh theo vị trí khe x
export function datKhe(c, x) {
  const { duoi: a, tren: b, node, nut } = c, u = len_(b), q = (s) => roundV(add(node, mul(u, s / 1000)), 6);
  a[key(a.p1) === nut ? 'p1d' : 'p2d'] = q(x - KHE / 2); b[key(b.p1) === nut ? 'p1d' : 'p2d'] = q(x + KHE / 2);
  for (const m of [a, b]) { m.p1d ??= [...m.p1]; m.p2d ??= [...m.p2]; m.length = round(dist(m.p1d, m.p2d), 4); }
}

// Bản nối, thép góc, tấm đệm, bu lông của một mối nối
export function dungNoi(tren, by, lib) {
  const o = tren.noi, duoi = by.get(o.duoi); if (!duoi) return { plates: [], bolts: [] };
  const a = lib[duoi.section], b = lib[tren.section], node = key(tren.p1) === o.nut ? tren.p1 : tren.p2, u = len_(tren), P = add(node, mul(u, o.x / 1000));
  const L = daiNoi(o), e0 = kcDau('X', o.d), pt = kcBu(o.d), [ten, bg, tg] = o.goc, plates = [], bolts = [], ids = [duoi.id, tren.id];
  const ga = lungC(duoi, lib), gb = lungC(tren, lib), ngoai = Math.max(ga, gb), trong = Math.max(-ga + a.t, -gb + b.t), timC = giuaC(tren, lib);      // tọa độ mặt ngoài bản nối, mặt lưng thép góc (theo pháp tuyến ra ngoài: -ngoai .. trong)
  const chung = { node: [...node], members: ids, on_leg: true, nut: o.nut, noi: tren.id, d_max_mm: o.d, bolt_max: 2 * o.n, leg_bolts: 0 };
  const them = (kind, reason, origin, a1, thick_dir, t, poly) => { const s = dienTich(poly); plates.push({ kind, ...chung, t_mm: round(t, 1), origin: roundV(origin, 5), a1: roundV(a1, 6), a2: roundV(kind === 'noi' && Math.abs(dot(thick_dir, u)) > 0.9 ? unit(cross(thick_dir, a1)) : u, 6), thick_dir: roundV(thick_dir, 6), n: roundV(thick_dir, 6), poly: poly.map((p) => p.map((v) => round(v, 5))), area_m2: round(s, 5), mass_kg: round(s * t / 1000 * 7850, 2), reason }); return plates.length - 1; };
  const hcn = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => p.map((v) => v / 1000));
  [[tren.e1, tren.e2], [tren.e2, tren.e1]].forEach(([w, v], j) => {      // cánh nằm theo w, mặt ngoài quay về -v
    const N = neg(v), tai = (s) => add(P, mul(v, s / 1000)), x0 = timC - b.b / 2, x1 = timC + b.b / 2;
    const bm = them('noi', `bản nối ngoài thanh cánh ${duoi.section} / ${tren.section}, ${b.b}x${L}`, tai(-ngoai), w, N, o.t, hcn(x0, x1, -L / 2, L / 2));
    for (const [s, ben, gs] of [[a, -1, ga], [b, 1, gb]]) {
      const y = ben < 0 ? [-L / 2, -KHE / 2] : [KHE / 2, L / 2], g = ngoai - gs, h = trong - (-gs + s.t);
      if (g > 0.4) them('filler', 'tấm đệm bù lệch mặt ngoài, mối nối thanh cánh', tai(-gs), w, N, g, hcn(x0, x1, ...y));
      if (h > 0.4) them('filler', 'tấm đệm bù lệch mặt trong, mối nối thanh cánh', tai(trong), w, N, h, hcn(trong + 12, trong + bg, ...y));
      for (let i = 0; i < o.n; i++) { const z = ben * (KHE / 2 + e0 + (o.g2 ? i * buoc2(o) : i * pt + (j ? pt / 2 : 0))), x = o.g2 ? o.g2[(i + j) % 2] - gb : timC;      // 2 hàng: hai cánh đổi hàng cho nhau để đầu bu lông gần góc không cấn
        bolts.push({ id: (ben < 0 ? duoi : tren).id, p: add(add(tai(-ngoai), mul(u, z / 1000)), mul(w, x / 1000)), axis: N, d_mm: o.d, t_mm: o.t + s.t + tg, kind: 'noi', noi: tren.id, bm, stt: i }); }
    }
  });
  const c = 12, w = tren.e1, z = add(add(P, mul(add(tren.e1, tren.e2), trong / 1000)), mul(u, -L / 2000)), a2 = unit(cross(u, w)), sg = dot(a2, tren.e2) > 0 ? 1 : -1;
  const i = them('noi', `thép góc nối trong ${ten}, dài ${L}, vát góc lưng ${c}x${c}`, z, w, u, L, [[c, 0], [bg, 0], [bg, tg], [tg, tg], [tg, bg], [0, bg], [0, c]].map(([x, y]) => [x / 1000, sg * y / 1000]));
  plates[i].thep_goc = { ten, day: tg };
  plates[i].manh = [[[c, 0], [bg, 0], [bg, tg], [c, tg]], [[0, c], [tg, c], [tg, bg], [0, bg]]].map((Q) => Q.map(([x, y]) => [x / 1000, sg * y / 1000]));      // hai cánh, để kiểm chạm và đếm lớp
  return { plates, bolts };
}

const quay = (p) => [Math.abs(p[0]) + Math.abs(p[1]), p[2]].map((v) => v.toFixed(2)).join();
// các mối nối cùng cao độ (4 góc cột) làm giống nhau
export function nhomNoi(members) { const G = new Map(); for (const c of capNoi(members)) { const s = `${quay(c.node)}/${c.duoi.section}/${c.tren.section}`; G.has(s) ? G.get(s).push(c) : G.set(s, [c]); } return [...G.values()]; }
export function boNoi(members) {                    // trả hai đoạn về nút trước khi làm lại
  for (const { duoi, tren, nut } of capNoi(members)) { if (!tren.noi) continue; delete tren.noi;
    for (const m of [duoi, tren]) { const f = key(m.p1) === nut ? 'p1' : 'p2'; m[`${f}d`] = [...m[f]]; if (['p1', 'p2'].every((q) => dist(m[`${q}d`], m[q]) < 1e-6)) { delete m.p1d; delete m.p2d; } m.length = round(dist(m.p1d || m.p1, m.p2d || m.p2), 4); } }
}
// Bước 1 (đầu gỡ chạm): kéo đoạn dưới qua nút, chừa chỗ cho bản mã; chưa dựng bản nối (cho: true)
export function datNoi(members, lib, plates) {
  const loi = []; let n = 0;
  for (const G of nhomNoi(members)) {
    const c0 = G[0], d = Math.max(...G.map((c) => (c.tren.bolt ? c.tren.bolt.d_mm : 16))), n0 = Math.max(...G.map((c) => (c.tren.bolt ? c.tren.bolt.count : 0))), o = chon(c0, lib, n0, d);
    if (!o || G.some((c) => dot(len_(c.duoi), len_(c.tren)) < 0.9999)) { loi.push(...G); continue; }      // gãy độ xiên đúng chỗ nối: để người dùng quyết định
    let cao = 0; for (const c of G) for (const p of plates) if (p.kind === 'gusset' && p.nut === c.nut) for (const [x, y] of p.poly) cao = Math.max(cao, dot(sub(add(add(p.origin, mul(p.a1, x)), mul(p.a2, y)), c.node), len_(c.tren)) * 1000);
    const x = Math.ceil((cao + 60 + daiNoi(o) / 2) / 10) * 10;
    for (const c of G) { c.tren.noi = { ...o, duoi: c.duoi.id, nut: c.nut, x, cho: true }; datKhe(c, x); n++; }
  }
  return { n, loi };
}
// Bước 2 (cuối gỡ chạm): tìm vị trí thấp nhất không vướng bản mã, thanh xiên, bu lông; cả 4 góc cùng một cao độ
export function chotNoi(members, lib, plates, bolts) {
  const by = new Map(members.map((m) => [m.id, m])), kq = [];
  for (const G of nhomNoi(members)) {
    if (!G[0].tren.noi) continue; const o = G[0].tren.noi, dai = Math.min(...G.map((c) => dist(c.tren.p1, c.tren.p2))) * 1000, tay = o.x_tay;
    let kieu = {};
    const Q = G.map((c) => { const gan = (p) => dist(p, c.node) < 1.6, M = members.filter((m) => { const a = m.p1d || m.p1, v = sub(m.p2d || m.p2, a), t = Math.max(0, Math.min(1, dot(sub(c.node, a), v) / dot(v, v))); return gan(add(a, mul(v, t))); });
      const P = plates.filter((p) => gan(p.origin) && !p.noi); return { c, M, P, B: bolts.filter((b) => gan(b.p) && !b.noi), K: [...M.filter((m) => !isLeg(m)).map((m) => khoiThanh(m, lib)), ...P.map(khoiBanMa)] }; });
    const xau = (x, het) => { let s = 0; for (const { c, M, P, B, K } of Q) { datKhe(c, x); c.tren.noi = { ...c.tren.noi, ...kieu, x, cho: false }; const R = dungNoi(c.tren, by, lib);
      for (const p of R.plates) { const k = khoiBanMa(p); for (const q of K) if (lunNhom(k, q, 5e-4)) { s++; if (het) return s; } }
      const nb = B.length, T = [...B, ...R.bolts.map((b) => ({ ...b, nut: b.axis }))]; s += canBuLong(M, lib, [...P, ...R.plates], T).filter((v) => v.i >= nb || v.i2 >= nb || v.bm >= P.length).length; if (s && het) return s; } return s; };
    const b = lib[G[0].tren.section], tim = () => { const h = daiNoi({ ...o, ...kieu }) / 2; if (tay) return [tay, xau(tay)];
      const X = []; for (let v = Math.ceil((h + 20) / 10) * 10; v + h <= dai; v += 10) X.push(v);
      const v0 = X.find((v) => !xau(v, true)); if (v0 !== undefined) return [v0, 0];
      let x = null, tot = null; for (const v of X.length ? X : [o.x]) { const s = xau(v); if (tot === null || s < tot) { tot = s; x = v; } } return [x, tot]; };
    let [x, tot] = tim(); const noiTay = G[0].tren.noi_tay || {};
    if (tot && !o.g2 && !('g2' in noiTay) && haiHang(b.b)) {      // 1 hàng dài quá, vướng bản mã hai nút: thử 2 hàng so le
      const g2 = haiHang(b.b); kieu = { g2, t: noiTay.t ?? dayNoi({ ...o, g2 }, b) }; const [x2, t2] = tim(); if (t2 < tot) { x = x2; tot = t2; } else kieu = { g2: undefined, t: o.t }; }
    xau(x); kq.push({ z: G[0].node[2], x, loi: tot, ids: G.map((c) => c.tren.id) });
  }
  return kq;
}
// Người dùng sửa mối nối của các đoạn trên `ids`: v = { n, d, t, x } (x: mm từ nút tới giữa khe)
export function suaNoi(members, ids, v) {
  for (const c of capNoi(members)) { const m = c.tren; if (!ids.includes(m.id) || !m.noi) continue;
    const o = { ...m.noi, ...v }, h = daiNoi(o) / 2, L = dist(m.p1, m.p2) * 1000; if (v.x === undefined) o.x += h - daiNoi(m.noi) / 2;      // mép dưới bản nối đứng yên
     if (o.x < h + 10 || o.x + h > L) throw new Error(`Mối nối dài ${2 * h} mm, giữa khe phải cách nút từ ${Math.ceil(h + 10)} tới ${Math.floor(L - h)} mm.`);
    const { x, ...w } = v; m.noi = o; m.noi_tay = { ...(m.noi_tay || {}), ...w, ...(x === undefined ? {} : { x_tay: x }) }; datKhe(c, o.x); }
}
