// Kiểm chạm chính xác: mỗi cánh thép góc / bản mã là các lăng trụ lồi; hai khối lồi chạm khi MỌI trục tách đều chồng nhau (SAT).
// Trả về độ lún nhỏ nhất (m). Tính cả vát đầu cánh (chamfer, cut) và cánh bẻ cục bộ (bends).
import { add, sub, mul, dot, cross, len, unit } from './vec.js';
import { hinhThanh } from './ban_ma.js';

// P: đa giác lồi 3D (m), d: vectơ chiều dày
function phapTuyen(P, d) { const a = P[0]; let best = d, m = 0; for (let i = 1; i + 1 < P.length; i++) { const c = cross(sub(P[i], a), sub(P[i + 1], a)), l = len(c); if (l > m) { m = l; best = c; } } return m > 1e-9 ? unit(best) : unit(d); }
export function langTru(P, d) {
  const V = [...P, ...P.map((p) => add(p, d))], n = P.length, E = [], N = [phapTuyen(P, d)], dd = unit(d);      // d có thể hơi lệch pháp tuyến khi đầu thanh được ép sát
  for (let i = 0; i < n; i++) {
    const e = sub(P[(i + 1) % n], P[i]); if (len(e) < 1e-7) continue;
    const u = unit(e); E.push(u); N.push(unit(cross(u, dd)));
  }
  E.push(dd);
  const lo = [0, 1, 2].map((k) => Math.min(...V.map((v) => v[k]))), hi = [0, 1, 2].map((k) => Math.max(...V.map((v) => v[k])));
  return { V, E, N, lo, hi };
}
const chieu = (V, a) => { let lo = Infinity, hi = -Infinity; for (const v of V) { const x = v[0] * a[0] + v[1] * a[1] + v[2] * a[2]; if (x < lo) lo = x; if (x > hi) hi = x; } return [lo, hi]; };
export function lun(A, B, eps = 0) {             // độ lún (m); <= eps coi như không chạm (trả 0)
  for (let k = 0; k < 3; k++) if (A.lo[k] > B.hi[k] - eps || B.lo[k] > A.hi[k] - eps) return 0;
  let m = Infinity;
  const thu = (a) => { const [p, q] = chieu(A.V, a), [r, s] = chieu(B.V, a), d = Math.min(q, s) - Math.max(p, r) ; const o = Math.min(q - r, s - p); if (d <= eps) { m = 0; return false; } if (o < m) m = o; return true; };
  for (const a of A.N) if (!thu(a)) return 0;
  for (const a of B.N) if (!thu(a)) return 0;
  for (const a of A.E) for (const b of B.E) { const c = cross(a, b), l = len(c); if (l > 1e-4 && !thu(mul(c, 1 / l))) return 0; }
  return m;
}

// vát cánh còn lại ở đầu k: {a: ngang cánh, b: dọc thanh} mm
export function vatCua(m, k, s) {
  const c = m[`cut${k + 1}`]; if (c) return c;
  if (!m[`chamfer${k + 1}`]) return null;
  const cm = s.b - (s.t + s.r1); return { flange: 'out', a: cm, b: cm };
}
// Các lăng trụ của một thanh (cánh liên kết, cánh còn lại). opt.h: hình đường tim tính sẵn
export function khoiThanh(m, lib, h = hinhThanh(m)) {
  const s = lib[m.section], [g1, g2] = m.g, A = m.poff1 ? add(h.P1, m.poff1) : h.P1, B = m.poff2 ? add(h.P2, m.poff2) : h.P2;
  const L = len(sub(B, A)) * 1000, u = unit(sub(B, A)), P = (x, a, c) => add(add(add(A, mul(u, x / 1000)), mul(h.e1, (a - g1) / 1000)), mul(h.e2, (c - g2) / 1000));
  const c1 = vatCua(m, 0, s), c2 = vatCua(m, 1, s), out = [];
  for (const fl of ['conn', 'out']) {
    if (fl === 'out' && m.bends && m.bends.length) {      // cánh bẻ cục bộ: từng đoạn xoay quanh mép lưng
      const B0 = m.bends, tr = [0, L, ...B0.flatMap((b) => [b.x0 - b.ramp, b.x0, b.x1, b.x1 + b.ramp])].filter((x) => x >= 0 && x <= L).sort((a, b) => a - b);
      for (let i = 0; i + 1 < tr.length; i++) {
        const [x, y] = [tr[i], tr[i + 1]]; if (y - x < 0.1) continue;
        const xm = (x + y) / 2, b = B0.find((q) => xm > q.x0 - q.ramp && xm < q.x1 + q.ramp);
        const f = b ? Math.min(1, (xm - (b.x0 - b.ramp)) / b.ramp, (b.x1 + b.ramp - xm) / b.ramp) : 0, th = b ? f * b.theta_deg * Math.PI / 180 : 0;
        const q = (v) => add(mul(v, Math.cos(th)), mul(cross(u, v), Math.sin(th))), f1 = q(h.e1), f2 = q(h.e2);
        const PP = (xx, c) => add(P(xx, 0, 0), mul(f2, c / 1000));
        out.push(langTru([PP(x, 0), PP(y, 0), PP(y, s.b), PP(x, s.b)], mul(f1, s.t / 1000)));
      }
      continue;
    }
    const v1 = c1 && c1.flange === fl && c1.b < L ? c1 : null, v2 = c2 && c2.flange === fl && c2.b < L ? c2 : null, W = s.b;
    const Q = [[0, 0], [L, 0], ...(v2 ? [[L, W - v2.a], [L - v2.b, W]] : [[L, W]]), ...(v1 ? [[v1.b, W], [0, W - v1.a]] : [[0, W]])];
    out.push(langTru(Q.map(([x, w]) => (fl === 'conn' ? P(x, w, 0) : P(x, 0, w))), mul(fl === 'conn' ? h.e2 : h.e1, s.t / 1000)));
  }
  return out;
}
function tamGiac(P) {                            // đa giác bất kỳ -> các đa giác lồi (lồi sẵn thì giữ nguyên)
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), n = P.length;
  const S = Math.sign(P.reduce((a, p, i) => a + p[0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * p[1], 0));
  if (P.every((p, i) => cr(p, P[(i + 1) % n], P[(i + 2) % n]) * S >= -1e-12)) return [P];
  const Q = [...P], out = [];
  while (Q.length > 3) {
    const i = Q.findIndex((b, j) => { const a = Q[(j + Q.length - 1) % Q.length], c = Q[(j + 1) % Q.length]; return cr(a, b, c) * S > 0 && !Q.some((p) => p !== a && p !== b && p !== c && cr(a, b, p) * S >= 0 && cr(b, c, p) * S >= 0 && cr(c, a, p) * S >= 0); });
    if (i < 0) break;
    out.push([Q[(i + Q.length - 1) % Q.length], Q[i], Q[(i + 1) % Q.length]]); Q.splice(i, 1);
  }
  out.push(Q); return out;
}
export const khoiBanMa = (p) => (p.manh || tamGiac(p.poly)).map((Q) => langTru(Q.map(([x, y]) => add(add(p.origin, mul(p.a1, x)), mul(p.a2, y))), mul(p.thick_dir, p.t_mm / 1000)));
export function lunNhom(A, B, eps) { let m = 0; for (const a of A) for (const b of B) m = Math.max(m, lun(a, b, eps)); return m; }
