// Các phép sửa thanh. Mỗi phép nhận danh sách thanh (đã sao chép nông) và ghi giá trị MỚI vào thanh, không sửa mảng cũ.
import { add, sub, mul, dot, unit, dist, round, roundV } from './vec.js';
import { VARIANTS, isLeg } from './huong_canh.js';
import { tietDien } from './tiet_dien.js';
import { tinhLaiDoDich } from './dung.js';

// 8 phép đối xứng của thân vuông: 4 góc xoay, có / không lật gương
const OPS = [];
for (const mir of [false, true]) for (let k = 0; k < 4; k++) {
  const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k];
  OPS.push({ mir, f: ([x, y, z]) => { const X = mir ? -x : x; return [c * X - s * y, s * X + c * y, z]; } });
}
// phạm vi: 'mot' (thanh này), 'xoay' (4 mặt), 'guong' (4 mặt + đối xứng gương) -> [{m, op, doi}] (doi = đầu 1/2 ngược nhau)
export function doiXung(members, m, phamVi) {
  const res = [{ m, op: OPS[0], doi: false }], seen = new Set([m.id]);
  if (phamVi === 'mot') return res;
  for (const op of OPS.slice(1)) {
    if (op.mir && phamVi !== 'guong') continue;
    const a = op.f(m.p1), b = op.f(m.p2);
    for (const o of members) if (!seen.has(o.id) && isLeg(o) === isLeg(m)) {
      const t = dist(o.p1, a) < 3e-3 && dist(o.p2, b) < 3e-3, d = dist(o.p1, b) < 3e-3 && dist(o.p2, a) < 3e-3;
      if (t || d) { seen.add(o.id); res.push({ m: o, op, doi: !t }); break; }
    }
  }
  return res;
}
const dau = (x, k) => (x.doi ? 1 - k : k);

export function doiHuong(ds, src, v) {
  const [s1, s2] = src.frames[v];
  for (const { m, op } of ds) {
    if (m.rule === 'leg') continue;
    const a = op.f(s1), b = op.f(s2);
    let t = VARIANTS.reduce((p, q) => (dot(m.frames[q][0], a) + dot(m.frames[q][1], b) > dot(m.frames[p][0], a) + dot(m.frames[p][1], b) + 1e-9 ? q : p));
    if (op.mir && src.x_pair) t = m.variant.slice(0, -1) + t.slice(-1);      // cặp chữ X: ảnh gương là thanh kia, giữ trong/ngoài của nó
    m.variant = t; [m.e1, m.e2] = m.frames[t];
  }
}
export function doiTietDien(ds, name, members, lib) {
  if (!lib[name]) { const { sec, canhBao } = tietDien(name); if (!sec) throw new Error(canhBao); lib[name] = sec; }
  const s = lib[name];
  for (const { m } of ds) { m.section = name; m.A_cm2 = s.A_pdf_cm2; m.g = isLeg(m) ? [s.b / 2, s.b / 2] : [s.b / 2, 0]; }
  if (ds.some((x) => isLeg(x.m))) tinhLaiDoDich(members, lib);
}
export function keoDau(ds, k, mm) {            // kéo dài (+) / cắt ngắn (-) đầu k (0, 1)
  for (const x of ds) {
    const { m } = x, P = [m.p1d || m.p1, m.p2d || m.p2], e = dau(x, k), dv = unit(sub(P[e], P[1 - e]));
    if (dist(P[0], P[1]) + mm / 1000 < 0.05) throw new Error(`Thanh ${m.id} sẽ ngắn hơn 50 mm.`);
    P[e] = add(P[e], mul(dv, mm / 1000));
    [m.p1d, m.p2d] = P.map((p) => roundV(p, 5));
    m.length = round(dist(P[0], P[1]), 4);
  }
}
export function dichNgang(ds, mm) {            // mặt cột: ra ngoài (+); vách, xà: lên trên (+)
  for (const { m } of ds) {
    if (m.rule === 'leg') continue;
    const n = mul(m.frames['out+'][1], (m.default_up ? -1 : 1) * mm / 1000);
    m.p1d = roundV(add(m.p1d || m.p1, n), 5); m.p2d = roundV(add(m.p2d || m.p2, n), 5);
  }
}
export function vatDau(ds, k, bat) {
  for (const x of ds) { const v = [...(x.m.vat_tay || [null, null])]; v[dau(x, k)] = bat; x.m.vat_tay = v; }
}
export function doiBuLong(ds, d, n) {
  for (const { m } of ds) m.bolt = n > 0 ? { size: 'M' + d, d_mm: d, count: n } : null;
}
export function veGoc(ds, goc) {               // trả thanh về như lúc tự dựng
  for (const { m } of ds) { const g = goc.get(m.id); if (!g) continue; for (const k of Object.keys(m)) delete m[k]; Object.assign(m, g); }
}
