// Lớp thép mà bu lông kẹp, vị trí thật của đầu / đai ốc và kiểm cấn thép. Hệ đo dọc trục: mm tính từ b.p theo chiều b.nut (đầu -> đai ốc).
import { add, sub, mul, dot, neg, cross, unit, dist, round, roundV, key } from './vec.js';
import { khoiThanh, khoiBanMa, langTru, lun } from './khoi_loi.js';

export const BK_DAU = 0.9;                         // bán kính đầu, đai ốc kể cả vòng đệm = 0,9 d (như đã dùng cho cột N122)
export const CAO_DAU = (d) => 0.7 * d + 3, CAO_OC = (d) => 0.8 * d + 3, DUOI = 5;
export const KHE_DEM = 12, DEM = 45;               // khe <= 12 mm giữa bản mã và thép: chèn tấm đệm vuông 45 mm
const DUNG_SAI = 1e-3;                             // lún <= 1 mm coi như tì sát

// chia ô để chỉ xét thép quanh bu lông
function luoi(K, o = 0.25) {
  const G = new Map(), k = (x, y, z) => `${x},${y},${z}`, c = (v) => Math.floor(v / o);
  K.forEach((q, i) => { for (let x = c(q.k.lo[0] - 0.06); x <= c(q.k.hi[0] + 0.06); x++) for (let y = c(q.k.lo[1] - 0.06); y <= c(q.k.hi[1] + 0.06); y++) for (let z = c(q.k.lo[2] - 0.06); z <= c(q.k.hi[2] + 0.06); z++) {
    if (q.u && !ganTruc(q, [(x + 0.5) * o, (y + 0.5) * o, (z + 0.5) * o], o)) continue; const s = k(x, y, z); G.has(s) ? G.get(s).push(i) : G.set(s, [i]); } });
  return (p) => (G.get(k(c(p[0]), c(p[1]), c(p[2]))) || []).map((i) => K[i]);
}
function ganTruc(q, p, o) { const v = sub(p, q.a), t = Math.max(0, Math.min(q.L, dot(v, q.u))); return dist(p, add(q.a, mul(q.u, t))) < o * 0.87 + 0.32; }

function moiKhoi(members, lib, plates) {
  const K = [];
  for (const m of members) { const a = m.p1d || m.p1, b = m.p2d || m.p2; for (const k of khoiThanh(m, lib)) K.push({ id: m.id, k, a, u: unit(sub(b, a)), L: dist(a, b) }); }
  plates.forEach((p, i) => { for (const k of khoiBanMa(p)) K.push({ bm: i, dem: p.kind === 'filler', k }); });
  return luoi(K);
}
export function doan(q, a, k) {                           // đoạn trục (q, a) nằm trong khối k, mm
  let lo = -40, hi = 40;
  for (const n of k.N) { let x = Infinity, y = -Infinity; for (const v of k.V) { const d = dot(v, n); if (d < x) x = d; if (d > y) y = d; }
    const c = dot(n, a) / 1000, o = dot(q, n); if (Math.abs(c) < 1e-9) { if (o < x || o > y) return null; continue; }
    const t = (x - o) / c, w = (y - o) / c; lo = Math.max(lo, Math.min(t, w)); hi = Math.min(hi, Math.max(t, w)); if (hi - lo <= 1) return null; }
  return [lo, hi];
}
const vongTru = (p, a, r, h) => { const e1 = unit(cross(a, Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), e2 = cross(a, e1); return langTru(Array.from({ length: 12 }, (_, i) => add(p, add(mul(e1, r * Math.cos(i * Math.PI / 6)), mul(e2, r * Math.sin(i * Math.PI / 6))))), mul(a, h)); };

// san: các đoạn [lo, hi] chắc chắn có thép (bản mã, thanh chưa dựng lại ở vị trí mới)
function lopKep(b, gan, kheMax, san, dem = false) {
  const a = b.nut || b.axis, e1 = unit(cross(a, Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), e2 = cross(a, e1);
  const Q = [b.p, ...[e1, neg(e1), e2, neg(e2)].map((v) => add(b.p, mul(v, 1e-3)))], T = new Map();      // xê dịch 1 mm: bu lông nằm đúng chỗ hai đoạn thanh nối nhau
  for (const x of gan) { if ([0, 1, 2].some((i) => x.k.lo[i] > b.p[i] + 0.04 || x.k.hi[i] < b.p[i] - 0.04)) continue;
    for (const q of Q) { const r = doan(q, a, x.k); if (r) { const s = x.bm === undefined ? x.id : `b${x.bm}`, c = T.get(s); if (!c || Math.abs(r[0] + r[1]) < Math.abs(c.c[0] + c.c[1])) T.set(s, { x, c: r }); break; } } }
  const L = [...T.values()]; if (!L.length && !san) return null;
  if (san) L.unshift({ san: true, x: { id: b.id }, c: [Math.min(...san.map((r) => r[0])), Math.max(...san.map((r) => r[1]))] });
  const goc = san ? L[0] : L.find((l) => l.x.id === b.id) || L.slice().sort((p, q) => Math.abs(p.c[0] + p.c[1]) - Math.abs(q.c[0] + q.c[1]))[0], con = new Set(L), kep = [goc]; con.delete(goc); let [lo, hi] = goc.c;
  const khe = (l) => (dem && (l.x.bm !== undefined || kep.some((q) => q.x.bm !== undefined || q.san)) ? KHE_DEM : kheMax);      // khe tới bản mã sẽ được lấp bằng tấm đệm
  for (let them = true; them;) { them = false; for (const l of con) if (l.c[0] <= hi + khe(l) && l.c[1] >= lo - khe(l)) { con.delete(l); kep.push(l); lo = Math.min(lo, l.c[0]); hi = Math.max(hi, l.c[1]); them = true; } }
  return { lo, hi, n: kep.filter((l) => !l.x.dem).length, lop: kep, khoi: new Set(kep.map((l) => l.x)) };
}
// Số lớp thép áp sát nhau (khe <= 3 mm) mà mỗi bu lông kẹp, kể từ thanh của nó: 1 lớp = bắt vào khoảng không
export function lopBuLong(members, lib, plates, bolts, kheMax = 3) { const g = moiKhoi(members, lib, plates); return bolts.map((b) => { if (b.kind === 'lo') return 9; const r = lopKep(b, g(b.p), kheMax); return r ? r.n : 0; }); }

// Khe 1,5 - 12 mm giữa bản mã và thép cùng bu lông: tấm đệm dày đúng bằng khe
export function demKhe(members, lib, plates, bolts) {
  const g = moiKhoi(members, lib, plates), out = [];
  for (const b of bolts) {
    const r = lopKep(b, g(b.p), 3, undefined, true); if (!r) continue;
    const a = b.nut || b.axis, L = [...r.lop].sort((x, y) => x.c[0] - y.c[0]); let den = L[0];
    for (const l of L.slice(1)) {
      const k = l.c[0] - den.c[1], bm = [den, l].map((x) => x.x.bm).find((i) => i !== undefined && plates[i].kind === 'gusset');
      if (k > 1.5 && bm !== undefined) {
        const p = plates[bm], n = dot(p.thick_dir, a) > 0 ? p.thick_dir : neg(p.thick_dir), o = add(b.p, mul(a, den.c[1] / 1000)), hinh = (h) => [[-h, -h], [h, -h], [h, h], [-h, h]];
        // vướng thép bên cạnh thì thu nhỏ, nhỏ nhất bằng vòng đệm
        const vuong = (h) => { const [t] = khoiBanMa({ poly: hinh(h), origin: o, a1: p.a1, a2: p.a2, thick_dir: n, t_mm: k }); return g(b.p).some((x) => !r.khoi.has(x) && lun(t, x.k, DUNG_SAI)); };
        const h = [DEM, 40, 35, 30].map((v) => v / 2000).find((v) => !vuong(v)); if (!h) { den = l.c[1] > den.c[1] ? l : den; continue; }
        if (!out.some((q) => dist(q.origin, o) < 0.012)) out.push({ kind: 'filler', node: [...p.node], members: [...new Set([den, l].map((x) => x.x.id).filter((i) => i !== undefined))], t_mm: round(k, 1), on_leg: false, origin: roundV(o, 5), a1: p.a1, a2: p.a2, thick_dir: roundV(n, 6),
          poly: hinh(h), area_m2: round(4 * h * h, 7), mass_kg: round(4 * h * h * k / 1000 * 7850, 3), bolt_max: 1, d_max_mm: b.d_mm, leg_bolts: 0, reason: 'tấm đệm lấp khe giữa bản mã và thanh' });
      }
      if (l.c[1] > den.c[1]) den = l;
    }
  }
  return out;
}

// Ghi vị trí mặt tựa đầu / đai ốc vào từng bu lông: b.kep = [đầu, đai ốc] mm
export function ghiKep(members, lib, plates, bolts) { const g = moiKhoi(members, lib, plates); for (const b of bolts) { const r = lopKep(b, g(b.p), 3); if (r) b.kep = [round(r.lo, 1), round(r.hi, 1)]; else delete b.kep; } }

const than = (b, r) => { const a = b.nut || b.axis, d = b.d_mm, R = BK_DAU * d / 1000; return { dau: vongTru(add(b.p, mul(a, r.lo / 1000)), neg(a), R, CAO_DAU(d) / 1000), oc: vongTru(add(b.p, mul(a, r.hi / 1000)), a, R, CAO_OC(d) / 1000), duoi: vongTru(add(b.p, mul(a, (r.hi + CAO_OC(d)) / 1000)), a, d / 2000, DUOI / 1000) }; };
const khac = (A, B) => { let m = 0; for (const s of [A.dau, A.oc]) for (const t of [B.dau, B.oc]) m = Math.max(m, lun(s, t, DUNG_SAI)); return m; };
// Thử một bu lông ở vị trí mới: tổng độ lún (m) của đầu / đai ốc vào thép quanh đó và vào các bu lông `bl` (kết quả của cacThan). bo(x): khối bỏ qua
export function taoSoi(members, lib, plates) {
  const g = moiKhoi(members, lib, plates);
  return { gan: g, kep: (b) => lopKep(b, g(b.p), 3, undefined, true), kepTu: (b, L, khe = 3) => lopKep(b, L, khe, undefined, true),
    thu(b, { san, can, bo = () => false, bl = [], gan = g(b.p), khe = 3 } = {}) {
      const L = gan.filter((x) => !bo(x)), r = lopKep(b, L, khe, san, true); if (!r) return 0; if (can && ![...r.khoi].some((x) => can.has(x.id))) return 1;      // tuột khỏi thép đang bắt vào
      const t = than(b, r); let m = 0;
      for (const x of L) if (!r.khoi.has(x)) m += Math.max(lun(t.dau, x.k, DUNG_SAI), lun(t.oc, x.k, DUNG_SAI), lun(t.duoi, x.k, DUNG_SAI));
      for (const y of bl) if (dist(y.b.p, b.p) < 0.08) m += khac(t, y);
      return m;
    } };
}
export function cacThan(soi, bolts) { return bolts.map((b) => { if (b.kind === 'lo') return null; const r = soi.kep(b); return r && { b, r, ...than(b, r) }; }).filter(Boolean); }

// Mũi xà: thanh của các mặt bên khác nhau gặp nhau tại nút không có thanh cánh mà chưa có bu lông / bản mã nào nối chúng lại
export function muiHo(members, lib, plates, bolts) {
  const nut = new Map(), out = [], chan = new Set(members.filter((m) => m.rule === 'leg').flatMap((m) => [key(m.p1), key(m.p2)]));
  for (const m of members) if (m.xa && m.rule === 'face') [m.p1, m.p2].forEach((p, k) => { const s = key(p); if (!chan.has(s)) nut.has(s) ? nut.get(s).push({ m, k, p }) : nut.set(s, [{ m, k, p }]); });
  let g = null;
  for (const [s, E] of nut) {
    if (E.length < 2 || !E.some((e) => Math.abs(dot(e.m.e2, E[0].m.e2)) < 0.99)) continue;
    g = g || moiKhoi(members, lib, plates);
    const cha = new Map(), f = (x) => { while (cha.has(x) && cha.get(x) !== x) x = cha.get(x); return x; };
    for (const b of bolts) if (dist(b.p, E[0].p) < 0.6) { const r = lopKep(b, g(b.p), 3); if (!r) continue; const I = [...r.khoi].map((x) => x.id ?? `b${x.bm}`); for (const i of I) cha.set(f(i), f(I[0])); }
    if (new Set(E.map((e) => f(e.m.id))).size > 1) out.push({ nut: s, p: E[0].p, dau: E });
  }
  return out;
}

export function canBuLong(members, lib, plates, bolts) {
  const g = moiKhoi(members, lib, plates), out = [], C = [];
  bolts.forEach((b, i) => {
    if (b.kind === 'lo') return;
    const gan = g(b.p), r = lopKep(b, gan, 3); if (!r) return;
    const d = b.d_mm, { dau, oc, duoi } = than(b, r), T = new Map();
    for (const x of gan) { if (r.khoi.has(x)) continue;
      for (const [phan, k] of [['đầu', dau], ['đai ốc', oc], ['đai ốc', duoi]]) { const l = lun(k, x.k, DUNG_SAI); if (!l) continue; const s = `${phan}/${x.id ?? `b${x.bm}`}`; if (!T.has(s) || T.get(s).lun < l) T.set(s, { i, phan, b: x.id, bm: x.bm, lun: l }); } }
    for (const t of T.values()) out.push({ a: b.id, ...t, d, lun: round(t.lun * 1000, 1), p: b.p });
    C.push({ i, b, dau, oc });
  });
  // đầu / đai ốc hai bu lông chạm nhau
  const o = 0.08, G = new Map(), c = (v) => Math.floor(v / o); C.forEach((x) => { const s = x.b.p.map(c).join(); G.has(s) ? G.get(s).push(x) : G.set(s, [x]); });
  for (const x of C) { const [u, v, w] = x.b.p.map(c); for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) for (const y of G.get([u + p, v + q, w + r].join()) || []) { if (y.i <= x.i) continue;
    const m = khac(x, y); if (m) out.push({ a: x.b.id, i: x.i, i2: y.i, phan: 'bu lông', lun: round(m * 1000, 1), d: x.b.d_mm, cach: round(dist(x.b.p, y.b.p) * 1000, 1), p: roundV(mul(add(x.b.p, y.b.p), 0.5), 5) }); } }
  return out;
}
