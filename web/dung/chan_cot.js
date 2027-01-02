// Chân cột sơ bộ theo dạng DT-02 của N122: bản đế 450x450x40 chừa 4 lỗ neo, 3 sườn hàn chữ thập ở lưng thanh cánh
// (sườn 1 chạy suốt qua góc, sườn 3 phía trong, sườn 2 phía ngoài); thanh xiên bắt vào sườn, phía ngoài mép thanh cánh.
import { add, sub, mul, neg, dot, cross, dist, unit, key, axis, roundV, round } from './vec.js';
import { isLeg } from './huong_canh.js';
import { EDGE, kcDau, kcBu, dienTich } from './ban_ma.js';

// Thông số mặc định, mm. a: cạnh theo sườn 1, b: cạnh kia; lung: góc lưng thanh cánh cách mép ngoài bản đế; ca, cb: khoảng cách tim hai lỗ neo theo cạnh a, b (4 lỗ, đối xứng qua tâm bản đế)
// ca, cb null: tim lỗ cách mép 100 như N122. cao: chiều cao sườn; n, d: bu lông mỗi cánh thanh cánh (null = tự tính theo bảng tính). Người dùng sửa ở bảng Chân cột: phần khác mặc định nằm ở đoạn thanh cánh chân, m.de_tay
export const DE = { co: true, a: 450, b: 450, day: 40, lung: 200, ca: null, cb: null, hole: 64, suon: 12, cao: null, n: null, d: null };
export const tsChan = (l) => { const t = { ...DE, ...(l.de_tay || {}) }; t.ca ??= t.a - 200; t.cb ??= t.b - 200; return t; };
const buGoc = (l) => l.bolt || { count: 4, d_mm: 20 };
export const soBu = (l) => { const t = tsChan(l), b = buGoc(l); return { n: t.n ?? Math.max(2, Math.ceil(b.count / 2)), d: t.d ?? b.d_mm }; };
const lenTren = (l) => (axis(l)[2] < 0 ? neg(axis(l)) : axis(l));

// Các chân cột: ở mỗi góc cột, đầu dưới của đoạn thanh cánh thấp nhất. Gốc cao độ của sơ đồ tùy phần mềm tính (NC111-32: chân ở 20 m) nên không so với 0;
// bốn chân lệch nhau vẫn nhận đủ
export const chanCot = (members) => new Map([...gocChan(members)].filter(([, c]) => tsChan(c.l).co));
export function gocChan(members) {                // mọi chân cột, kể cả chân người dùng chọn không dựng bản đế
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
  const { n, d } = soBu(c.l), pt = kcBu(d), z = 80 + (k.chinh ? 0 : pt / 2);
  return Array.from({ length: n }, (_, i) => ({ s: 0, z: z + i * pt, d }));
}
export const caoMin = (l) => { const { n, d } = soBu(l); return Math.ceil((80 + (n - 0.5) * kcBu(d) + 1.5 * d + 5) / 10) * 10; };      // đủ chứa bu lông thanh cánh
export const caoSuon = (c) => Math.max(caoMin(c.l), tsChan(c.l).cao || 0);
// Các điểm bao của sườn trên mặt k (chưa kể bu lông thanh xiên)
export function baoSuon(c, k) {
  const H = caoSuon(c), { lb } = k, T = tsChan(c.l), trong = (k.chinh ? T.a : T.b) - T.lung - lb;
  return [...(k.chinh ? [[-lb - T.lung, 0], [-lb - T.lung, 100], [-lb - Math.min(60, T.lung), H]] : [[-lb + 1, 0], [-lb + 1, H]]), [trong, 0], [trong, 80], [lb, H]].map(([s, z]) => k.diem(s, z));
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
  const P = [], L = [], W = new Set();
  for (const [nut, c] of chanCot(members)) {
    const S = plates.filter((p) => p.nut === nut && p.chan); if (S.length < 2) continue;
    const z0 = matDe(c, lib), K = S.map((p) => ({ p, k: khungMat(c, p.n, lib) })), A = K.find((x) => x.k.chinh), B = K.find((x) => !x.k.chinh); if (!A || !B) continue;
    const chung = { node: [...c.p], members: [c.l.id], on_leg: true, nut, de: true, bolt_max: 0, d_max_mm: 0, leg_bolts: 0 };
    const { k } = B, T = tsChan(c.l), t = A.p.t_mm, o = B.p.origin, ph = (v) => { const q = sub(v, o); return [round(dot(q, B.p.a1), 5), round(dot(q, B.p.a2), 5)]; }, H = caoSuon(c);
    const s2 = [[-k.lb - t - 1, 0], [-k.lb - T.lung, 0], [-k.lb - T.lung, 100], [-k.lb - Math.min(t + 48, T.lung), H], [-k.lb - t - 1, H]].map(([s, z]) => ph(k.diem(s, z))), ar = dienTich(s2);
    P.push({ kind: 'de', ...chung, t_mm: B.p.t_mm, origin: o, a1: B.p.a1, a2: B.p.a2, thick_dir: B.p.thick_dir, n: B.p.n, poly: s2, area_m2: round(ar, 5), mass_kg: round(ar * B.p.t_mm * 7.85, 2), reason: 'chân cột sơ bộ: sườn 2 phía ngoài, hàn vuông góc sườn 1' });
    // góc lưng thanh cánh tại mặt bản đế; bản đế quay theo hai mặt cột
    const [ha, hb] = [A.k.h, B.k.h], g = add(A.k.diem(-A.k.lb, 0), mul(hb, -B.k.lb / 1000)), goc = add(g, add(mul(ha, -T.lung / 1000), mul(hb, -T.lung / 1000))); goc[2] = z0;
    const ca = T.a / 1000, cb = T.b / 1000, dt = ca * cb - 4 * Math.PI * (T.hole / 2000) ** 2;
    P.push({ kind: 'de', ban_de: true, ...chung, t_mm: T.day, origin: roundV(goc, 5), a1: roundV(ha, 6), a2: roundV(hb, 6), thick_dir: [0, 0, -1], n: [0, 0, 1], poly: [[0, 0], [ca, 0], [ca, cb], [0, cb]], area_m2: round(ca * cb, 5), mass_kg: round(dt * T.day * 7.85, 2), reason: `bản đế ${c.l.de_tay ? '' : 'sơ bộ '}${T.a}x${T.b}x${T.day}, 4 lỗ neo Ø${T.hole} (${c.l.de_tay ? 'thông số người dùng nhập' : 'kích thước theo chân cột N122'})` });
    for (const x of [-T.ca, T.ca].map((v) => (T.a + v) / 2)) for (const y of [-T.cb, T.cb].map((v) => (T.b + v) / 2)) L.push({ id: c.l.id, kind: 'lo', neo: true, p: roundV(add(goc, add(mul(ha, x / 1000), mul(hb, y / 1000))), 5), axis: [0, 0, -1], nut: [0, 0, -1], d_mm: T.hole - 2, hole_mm: T.hole, grip_mm: T.day, t_mm: T.day, note: 'lỗ neo bản đế' });
    // lỗ neo đè lên sườn (lưng thanh cánh ra ngoài một chiều dày sườn) hoặc cánh thanh cánh
    const R = T.hole / 2, tl = lib[c.l.section].t, de = [T.a, T.b].flatMap((q, i) => [-1, 1].map((g) => (q + g * [T.ca, T.cb][i]) / 2)).filter((v) => v + R > T.lung - t && v - R < T.lung + tl);
    if (de.length) W.add(`Chân cột: lỗ neo Ø${T.hole} đè lên sườn hoặc thanh cánh. Cần đổi khoảng cách lỗ neo hoặc vị trí thanh cánh trên bản đế.`);
  }
  return { P, L, W: [...W] };
}
// Người dùng sửa chân cột của các đoạn thanh cánh `ids`: v = phần đổi của DE (null = về mặc định / tự tính); v = null: bỏ hết phần sửa
export function suaChan(nx, ids, v) {
  for (const [nut, { l }] of gocChan(nx.members)) { if (!ids.includes(l.id)) continue;
    const q = { ...(v ? l.de_tay || {} : {}), ...(v || {}) }; for (const k of Object.keys(q)) if (q[k] === DE[k] || q[k] === null) delete q[k];
    if (Object.keys(q).length) l.de_tay = q; else delete l.de_tay;
    const T = tsChan(l), b = nx.sections[l.section].b, dat = Math.ceil(T.lung + b);
    for (const [k, lo, hi, ten] of [['a', 150, 2000, 'Cạnh bản đế'], ['b', 150, 2000, 'Cạnh bản đế'], ['day', 8, 150, 'Chiều dày bản đế'], ['lung', 20, 1500, 'Khoảng cách từ lưng thanh cánh tới mép bản đế'], ['hole', 14, 200, 'Đường kính lỗ neo'], ['ca', 50, 2000, 'Khoảng cách lỗ neo'], ['cb', 50, 2000, 'Khoảng cách lỗ neo'], ['suon', 5, 40, 'Chiều dày sườn']])
      if (!(T[k] >= lo && T[k] <= hi)) throw new Error(`${ten} phải từ ${lo} tới ${hi} mm.`);
    if (T.n !== null && !(Number.isInteger(T.n) && T.n >= 2 && T.n <= 12)) throw new Error('Bu lông mỗi cánh phải từ 2 tới 12 con.');
    if (Math.min(T.a, T.b) < dat) throw new Error(`Thanh cánh ${l.section} nằm ngoài bản đế: cạnh bản đế cần ít nhất ${dat} mm.`);
    for (const [c, s] of [[T.a, T.ca], [T.b, T.cb]]) { const mep = (c - s - T.hole) / 2; if (mep < T.hole / 2) throw new Error(`Lỗ neo Ø${T.hole} cách mép bản đế ${Math.round(mep)} mm, quá gần mép.`); if (s < 2 * T.hole) throw new Error(`Hai lỗ neo Ø${T.hole} cách nhau ${s} mm, quá gần nhau.`); }
    if (T.cao !== null && T.cao < caoMin(l)) throw new Error(`Sườn phải cao ít nhất ${caoMin(l)} mm để chứa bu lông thanh cánh.`);
    // sườn 1, 3 là bản mã: phần đã sửa từng tấm nhường cho thông số mới của bảng
    if (nx.bm_tay && (!v || 'suon' in v || 'n' in v || 'd' in v)) nx.bm_tay = nx.bm_tay.map((t) => { if (t.nut !== nut || t.canh2 || t.be2 || !gocMat(l, t.n)) return t; const w = { ...t }; if (!v || 'suon' in v) delete w.t_mm; if (!v || 'n' in v || 'd' in v) delete w.bu; return w; });
  }
}
const gocMat = (l, n) => Math.max(Math.abs(dot(l.e1, n)), Math.abs(dot(l.e2, n))) > 0.985;
