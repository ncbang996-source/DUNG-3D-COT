// Chân cột sơ bộ theo dạng DT-02 của N122: bản đế 450x450x40 chừa 4 lỗ neo, 3 sườn hàn chữ thập ở lưng thanh cánh
// (sườn 1 chạy suốt qua góc, sườn 3 phía trong, sườn 2 phía ngoài); thanh xiên bắt vào sườn, phía ngoài mép thanh cánh.
import { add, sub, mul, neg, dot, cross, dist, unit, key, axis, roundV, round } from './vec.js';
import { isLeg } from './huong_canh.js';
import { EDGE, kcDau, kcBu, dienTich } from './ban_ma.js';

export const DE = { canh: 450, day: 40, lung: 200, lo: [100, 350], hole: 64, suon: 12 };      // mm; lung: góc lưng thanh cánh cách mép ngoài bản đế
const lenTren = (l) => (axis(l)[2] < 0 ? neg(axis(l)) : axis(l));

// Các chân cột: ở mỗi góc cột, đầu dưới của đoạn thanh cánh thấp nhất. Gốc cao độ của sơ đồ tùy phần mềm tính (NC111-32: chân ở 20 m) nên không so với 0;
// bốn chân lệch nhau vẫn nhận đủ
export function chanCot(members) {
  const L = members.filter(isLeg), dau = L.map((l) => ({ l, p: l.p1[2] < l.p2[2] ? l.p1 : l.p2 })), tren = new Set(L.map((l) => key(l.p1[2] < l.p2[2] ? l.p2 : l.p1)));
  const goc = new Map(); for (const c of dau) { if (tren.has(key(c.p))) continue; const q = `${Math.sign(c.p[0])}/${Math.sign(c.p[1])}`; if (!goc.has(q) || c.p[2] < goc.get(q).p[2]) goc.set(q, c); }
  return new Map([...goc.values()].map((c) => [key(c.p), c]));
}
// Góc thấp nhất của đầu thanh cánh (cắt vuông góc trục): mặt trên bản đế
export function matDe({ l, p }, lib) { const s = lib[l.section], b = s.b / 2000; return p[2] + Math.min(...[[-b, -b], [b, -b], [-b, b]].map(([x, y]) => l.e1[2] * x + l.e2[2] * y)); }

// Khung một mặt: diem(s, z) = điểm cách đường tim thanh cánh s mm theo phương ngang (dương: vào trong mặt cột), cao z mm trên bản đế
export function khungMat(c, N, lib) {
  const u = lenTren(c.l), w = Math.abs(dot(c.l.e2, N)) >= Math.abs(dot(c.l.e1, N)) ? c.l.e1 : c.l.e2, h0 = cross(N, [0, 0, 1]), h = mul(unit(h0), dot(h0, w) < 0 ? -1 : 1), z0 = matDe(c, lib);
  return { h, z0, lb: lib[c.l.section].b / 2, chinh: cross(N, h)[2] < 0, diem: (s, z) => add(add(c.p, mul(u, (z0 + z / 1000 - c.p[2]) / u[2])), mul(h, s / 1000)) };
}
export function buChan(c, k) {                     // bu lông thanh cánh vào sườn: chia đôi số trong bảng tính cho 2 cánh, hai cánh so le nửa bước
  const b = c.l.bolt || { count: 4, d_mm: 20 }, n = Math.max(2, Math.ceil(b.count / 2)), pt = kcBu(b.d_mm), z = 80 + (k.chinh ? 0 : pt / 2);
  return Array.from({ length: n }, (_, i) => ({ s: 0, z: z + i * pt, d: b.d_mm }));
}
export const caoSuon = (c) => { const b = c.l.bolt || { count: 4, d_mm: 20 }; return Math.ceil((80 + (Math.max(2, Math.ceil(b.count / 2)) - 0.5) * kcBu(b.d_mm) + 1.5 * b.d_mm + 5) / 10) * 10; };
// Các điểm bao của sườn trên mặt k (chưa kể bu lông thanh xiên)
export function baoSuon(c, k) {
  const H = caoSuon(c), { lb } = k, trong = DE.canh - DE.lung - lb;
  return [...(k.chinh ? [[-lb - DE.lung, 0], [-lb - DE.lung, 100], [-lb - 60, H]] : [[-lb + 1, 0], [-lb + 1, H]]), [trong, 0], [trong, 80], [lb, H]].map(([s, z]) => k.diem(s, z));
}
// Đầu thanh xiên ở chân cột kéo ra khỏi thanh cánh để bắt vào sườn
export function luiChan(members, lib, datDau) {
  const C = chanCot(members); let n = 0;
  for (const m of members) if (m.rule === 'face' && m.bolt) for (const k of [0, 1]) {
    const c = C.get(key(k ? m.p2 : m.p1)); if (!c || (m.bl_tay && m.bl_tay[k])) continue;
    const u = k ? neg(axis(m)) : axis(m), q = khungMat(c, m.face_n || m.e2, lib), v = Math.abs(dot(u, q.h)), d = m.bolt.d_mm; if (v < 0.15) continue;
    const x = Math.max(0, Math.ceil(((q.lb + EDGE[d] + 14) / v - kcDau(m.type, d)) / 5) * 5); datDau(m, k, add(k ? m.p2d || m.p2 : m.p1d || m.p1, mul(u, x / 1000))); m.tu_go = true; n++;
  }
  return n;
}
// Bản đế, sườn ngoài, lỗ neo
export function dungDe(members, lib, plates) {
  const P = [], L = [];
  for (const [nut, c] of chanCot(members)) {
    const S = plates.filter((p) => p.nut === nut && p.chan); if (S.length < 2) continue;
    const z0 = matDe(c, lib), K = S.map((p) => ({ p, k: khungMat(c, p.n, lib) })), A = K.find((x) => x.k.chinh), B = K.find((x) => !x.k.chinh); if (!A || !B) continue;
    const chung = { node: [...c.p], members: [c.l.id], on_leg: true, nut, de: true, bolt_max: 0, d_max_mm: 0, leg_bolts: 0 };
    const { k } = B, t = A.p.t_mm, o = B.p.origin, ph = (v) => { const q = sub(v, o); return [round(dot(q, B.p.a1), 5), round(dot(q, B.p.a2), 5)]; }, H = caoSuon(c);
    const s2 = [[-k.lb - t - 1, 0], [-k.lb - DE.lung, 0], [-k.lb - DE.lung, 100], [-k.lb - t - 48, H], [-k.lb - t - 1, H]].map(([s, z]) => ph(k.diem(s, z))), ar = dienTich(s2);
    P.push({ kind: 'de', ...chung, t_mm: B.p.t_mm, origin: o, a1: B.p.a1, a2: B.p.a2, thick_dir: B.p.thick_dir, n: B.p.n, poly: s2, area_m2: round(ar, 5), mass_kg: round(ar * B.p.t_mm * 7.85, 2), reason: 'chân cột sơ bộ: sườn 2 phía ngoài, hàn vuông góc sườn 1' });
    // góc lưng thanh cánh tại mặt bản đế; bản đế quay theo hai mặt cột
    const [ha, hb] = [A.k.h, B.k.h], g = add(A.k.diem(-A.k.lb, 0), mul(hb, -B.k.lb / 1000)), goc = add(g, add(mul(ha, -DE.lung / 1000), mul(hb, -DE.lung / 1000))); goc[2] = z0;
    const c4 = DE.canh / 1000, dt = c4 * c4 - 4 * Math.PI * (DE.hole / 2000) ** 2;
    P.push({ kind: 'de', ...chung, t_mm: DE.day, origin: roundV(goc, 5), a1: roundV(ha, 6), a2: roundV(hb, 6), thick_dir: [0, 0, -1], n: [0, 0, 1], poly: [[0, 0], [c4, 0], [c4, c4], [0, c4]], area_m2: round(c4 * c4, 5), mass_kg: round(dt * DE.day * 7.85, 2), reason: `bản đế sơ bộ ${DE.canh}x${DE.canh}x${DE.day}, 4 lỗ neo Ø${DE.hole} (kích thước theo chân cột N122)` });
    for (const x of DE.lo) for (const y of DE.lo) L.push({ id: c.l.id, kind: 'lo', neo: true, p: roundV(add(goc, add(mul(ha, x / 1000), mul(hb, y / 1000))), 5), axis: [0, 0, -1], nut: [0, 0, -1], d_mm: DE.hole - 2, hole_mm: DE.hole, grip_mm: DE.day, t_mm: DE.day, note: 'lỗ neo bản đế' });
  }
  return { P, L };
}
