// Tự gỡ chạm tại nút: thanh cánh và thanh chạy liền qua nút đứng yên, các đầu thanh khác lần lượt (thanh lớn trước)
// lùi khỏi nút hoặc vát góc cánh còn lại, vừa đủ hết chạm. Bước 5 mm. Đầu thanh có bu lông sửa tay thì không động tới.
import { add, sub, mul, neg, dot, cross, len, dist, unit, key, axis, round, roundV } from './vec.js';
import { isLeg, lungC, mepC, giuaC, phangTrong } from './huong_canh.js';
import { tinhLaiDoDich } from './dung.js';
import { banMa, hinhThanh, noiThang, EDGE, hull, haiPhia, luiBl, tamBe, kcDau, kcBu, matCanh2, diemCanh2, mepCanh2, cungMat2 } from './ban_ma.js';
import { khoiThanh, khoiBanMa, lunNhom, vatCua } from './khoi_loi.js';
import { luiChan } from './chan_cot.js';
import { datNoi, chotNoi, boNoi, quaNut, khoangZ } from './noi_canh.js';
import { lopBuLong, canBuLong, taoSoi, cacThan, muiHo } from './bu_long.js';

const GIUA_X = 120;      // mm từ tâm giao chữ X tới đầu thanh ngang
const LAN = 3;                                     // mm cánh được ép lấn vào bản mã
const LUI_BU = 120;                                // mm, lùi nhiều nhất để đầu bu lông hết cấn
const BUOC = 5, HO = 5, TOI_DA = 600, EPS = 5e-4, GIA_VAT = 20;      // mm; GIA_VAT: vát chỉ khi bớt lùi được hơn chừng này
const EP_SAT = 3, EP_CANH = 1.5e-3;     // ép sát: bản mã với thanh của nó 3 mm, thanh mặt cột với thanh cánh 1,5 mm
const vach = (m) => m.rule === 'plan';

// Các chuỗi thanh thẳng liền qua nút: id -> [ids theo thứ tự]
// Các đoạn (chia theo nút sơ đồ) thuộc cùng một thanh liền với thanh id, kể cả nó: thép không cắt tại nút giữa
export function thanhLien(members, id) { const c = chuoi(members, noiThang(members)).get(id); return c && c.length ? c : members.filter((m) => m.id === id); }
// Đầu thanh không có bu lông nào mà cũng không chạy liền qua nút
export function dauTrong(members, bolts) {
  const thr = noiThang(members), co = new Set(bolts.flatMap((b) => (b.kind === 'member' ? [`${b.id}/${b.dau}`] : [])));
  return members.filter((m) => !isLeg(m)).flatMap((m) => [0, 1].filter((k) => !co.has(`${m.id}/${k}`) && thr.get(`${m.id}/${k}`) !== 'same').map((k) => ({ a: m.id, dau: k, p: dauVe(m, k) })));
}
function chuoi(members, thr) {
  const by = new Map(), nut = new Map(), c = new Map();
  for (const m of members) { by.set(m.id, m); if (!isLeg(m)) [m.p1, m.p2].forEach((p, k) => { if (thr.get(`${m.id}/${k}`) === 'same') { const q = key(p); nut.has(q) ? nut.get(q).push(m) : nut.set(q, [m]); } }); }
  for (const m of members) if (!isLeg(m) && !c.has(m.id)) {
    const L = [m]; c.set(m.id, L);
    for (let i = 0; i < L.length; i++) for (const p of [L[i].p1, L[i].p2]) for (const o of nut.get(key(p)) || []) if (!c.has(o.id) && o.section === m.section && Math.abs(Math.abs(dot(axis(o), axis(m))) - 1) < 1e-4) { c.set(o.id, L); L.push(o); }
  }
  return c;
}
// Thứ tự trong nút không phụ thuộc mặt cột: xoay nút về góc phần tư đầu rồi so hướng thanh
function huongChuan(p, d) {
  let [x, y] = p, [a, b] = d;
  for (let i = 0; i < 4 && !(x > 1e-6 && y > -1e-6); i++) { [x, y] = [-y, x]; [a, b] = [-b, a]; }
  return [round(a, 3), round(b, 3), round(d[2], 3)];
}
const dauVe = (m, k) => (k ? m.p2d || m.p2 : m.p1d || m.p1);
function datDau(m, k, p) { m.p1d = roundV(k ? dauVe(m, 0) : p, 6); m.p2d = roundV(k ? p : dauVe(m, 1), 6); m.length = round(dist(m.p1d, m.p2d), 4); }

// Đặt lại độ sâu từng đầu thanh mặt cột theo ĐÚNG thanh cánh tại nút đó (cột đổi cỡ thanh cánh theo đoạn); cả chuỗi vẫn thẳng
function epSat(members, lib, chain) {
  const legs = members.filter(isLeg), xong = new Set(); let n = 0;
  for (const m of members) {
    const C = chain.get(m.id); if (!C || xong.has(C)) continue; xong.add(C);
    if (C.some((x) => x.rule !== 'face' || x.follows || x.xa)) continue;
    const u = axis(m), o = m.p1, pts = [];
    for (const x of C) [x.p1, x.p2].forEach((p, k) => {
      const L = legs.filter((l) => key(l.p1) === key(p) || key(l.p2) === key(p)); if (!L.length) return;
      const v = x.variant, tr = v.startsWith('in'), cu = dot(x.offs[v], x.face_n) * 1000;
      const moi = tr ? Math.min(...L.map((l) => lungC(l, lib) - lib[l.section].t)) : Math.max(...L.map((l) => lungC(l, lib)));
      pts.push([dot(sub(p, o), u), moi - cu]);
    });
    if (!pts.length || pts.every((q) => Math.abs(q[1]) < 0.05)) continue;
    pts.sort((a, b) => a[0] - b[0]); const [x0, d0] = pts[0], [x1, d1] = pts[pts.length - 1];
    const f = (s) => (x1 - x0 < 1e-6 ? d0 : d0 + (d1 - d0) * (s - x0) / (x1 - x0));
    for (const x of C) for (const k of [0, 1]) datDau(x, k, add(dauVe(x, k), mul(x.face_n, f(dot(sub(k ? x.p2 : x.p1, o), u)) / 1000)));
    n += C.length;
  }
  return n;
}

// ---- xà: mặt bên của xà là mặt phẳng đứng chứa các biên (loại XAT, XAD, XCS). Theo cách dựng xà X1 / X2 cột N122: biên và
// thanh bụng áp mặt TRONG bản mã, biên trên lưng ở trên, cánh đứng thõng xuống; biên dưới cánh đứng hướng lên.
// Đổi các thanh đó sang quy tắc mặt (rule 'face', xa: true) để dùng chung bản mã với mặt thân cột khi hai mặt trùng nhau.
const laBien = (m) => /^(XA|XC)/.test(m.type || '');
function xaMat(members, lib) {
  const N = new Map(), legs = members.filter(isLeg); let n = 0;
  for (const m of members) for (const p of [m.p1, m.p2]) { const q = key(p); N.has(q) ? N.get(q).push(m) : N.set(q, [m]); }
  const xong = new Set();
  for (const m0 of members) {
    if (!vach(m0) || !laBien(m0) || xong.has(m0.id) || Math.abs(axis(m0)[2]) < 0.05) continue;      // biên xiên xác định mặt bên
    const u0 = axis(m0); let nn = unit([-u0[1], u0[0], 0]);
    const trong = (m) => Math.abs(dot(axis(m), nn)) < 1e-3, C = [m0]; xong.add(m0.id);
    for (let i = 0; i < C.length; i++) for (const p of [C[i].p1, C[i].p2]) for (const o of N.get(key(p))) if (vach(o) && !xong.has(o.id) && trong(o)) { xong.add(o.id); C.push(o); }
    const tb = mul(C.reduce((a, m) => add(a, add(m.p1, m.p2)), [0, 0, 0]), 1 / (2 * C.length));
    if (dot(tb, nn) < 0) nn = neg(nn);                                  // hướng ra ngoài thân xà
    // độ sâu: mặt phẳng đi qua lưng thanh cánh tại nút bắt vào cột
    let sau = 0; for (const l of legs) for (const p of [l.p1, l.p2]) if (C.some((m) => key(m.p1) === key(p) || key(m.p2) === key(p))) sau = Math.max(sau, dot(mul(add(l.e1, l.e2), -lungC(l, lib) / 1000), nn));
    const dz = (m) => { let t = 0; for (const p of [m.p1, m.p2]) for (const o of N.get(key(p))) if (o !== m && C.includes(o) && !laBien(o)) t += Math.sign((key(o.p1) === key(p) ? o.p2 : o.p1)[2] - p[2]); return t; };
    const chuoiBien = (m) => C.filter((o) => laBien(o) && Math.abs(Math.abs(dot(axis(o), axis(m))) - 1) < 1e-3);
    for (const m of C) {
      const u = axis(m); let c = unit(cross(nn, u)); if (c[2] > 1e-6 || (Math.abs(c[2]) <= 1e-6 && c[0] * tb[0] + c[1] * tb[1] > 0)) c = neg(c);      // lưng ở trên
      const duoi = laBien(m) && (m.type === 'XAD' || (m.type !== 'XAT' && chuoiBien(m).reduce((a, o) => a + dz(o), 0) > 0)); if (duoi) c = neg(c);
      const f = (a, b) => [roundV(a, 6), roundV(b, 6)];
      m.frames = { 'in+': f(c, neg(nn)), 'in-': f(neg(c), neg(nn)), 'out+': f(c, nn), 'out-': f(neg(c), nn) };
      m.variant = 'in+'; [m.e1, m.e2] = m.frames['in+']; m.rule = 'face'; m.xa = true; m.default_up = false; m.tu_go = true;
      const o = roundV(mul(nn, sau), 6), o2 = roundV(mul(nn, sau + 0.008), 6); m.offs = { 'in+': o, 'in-': o, 'out+': o2, 'out-': o2 }; n++;
    }
  }
  // thanh nối hai biên nghiêng: nằm trong mặt nghiêng của xà (cánh liên kết song song mặt đó), không nằm ngang
  for (const m of members) {
    if (!vach(m) || m.nmat) continue;
    if (ngang(m) && [m.p1, m.p2].every((p) => N.get(key(p)).some((o) => o.xa && laBien(o) && ngang(o)))) continue;      // nối hai biên nằm ngang
    const bien = (p) => N.get(key(p)).filter((o) => o.xa && laBien(o) && Math.abs(axis(o)[2]) > 0.05), u = axis(m); let nm = null;
    const E = [...bien(m.p1), ...bien(m.p2)]; if (!E.length) continue;
    const ngangXa = E.length > 1 && bien(m.p1).length && bien(m.p2).length;
    for (const o of E) { const w = axis(o); if (Math.abs(u[2]) < 1e-3 ? ngangXa : true) { const q = ngangXa ? cross(w, u) : cross(w, unit([-tamXa(o)[1], tamXa(o)[0], 0])); if (len(q) > 0.1 && Math.abs(dot(unit(q), u)) < 5e-3) nm = unit(q); } }
    if (!nm) continue;
    if (nm[2] < 0) nm = neg(nm);
    doiMat(m, nm); n++;
  }
  return n;
}
// phương của xà tại một thanh biên: vuông góc với mặt cột gần nhất
function tamXa(o) { const a = mul(add(o.p1, o.p2), 0.5); return Math.abs(a[0]) > Math.abs(a[1]) ? [Math.sign(a[0]), 0, 0] : [0, Math.sign(a[1]), 0]; }
function doiMat(m, nm) {                         // xoay thanh vách quanh trục để cánh liên kết song song mặt phẳng pháp tuyến nm
  const u = axis(m), F = {};
  for (const v of Object.keys(m.frames)) { const e2 = mul(nm, m.frames[v][1][2] > 0 ? 1 : -1); let e1 = unit(cross(e2, u)); if (dot(e1, m.frames[v][0]) < 0) e1 = neg(e1); F[v] = [roundV(e1, 6), roundV(e2, 6)]; }
  m.frames = F; m.nmat = roundV(nm, 6); [m.e1, m.e2] = F[m.variant]; m.tu_go = true;
}
// đổi phương thanh vách sau khi dời đầu: giữ cánh trong mặt phẳng cũ
function chinhKhung(m) {
  const u = unit(sub(dauVe(m, 1), dauVe(m, 0))), F = {};
  for (const v of Object.keys(m.frames)) { const [a, b] = m.frames[v]; F[v] = [roundV(unit(sub(a, mul(u, dot(a, u)))), 6), b]; }
  m.frames = F; [m.e1, m.e2] = F[m.variant];
}

// Đặt thanh vách tựa cánh nằm của thanh đỡ (thanh ngang mặt cột, biên xà): cánh còn lại chĩa LÊN thì nằm trên, chĩa XUỐNG
// thì sát dưới. Hai chuỗi thanh vách chạy liền cắt nhau: lật một chuỗi để một trên một dưới.
const ngang = (m) => Math.abs(m.p1[2] - m.p2[2]) < 1e-3;
const matVach = (m) => m.nmat || (ngang(m) ? [0, 0, 1] : null);       // pháp tuyến (hướng lên) mặt phẳng của thanh vách
const cungMat = (a, b) => a && b && dot(a, b) > 0.9999;
const doDuoc = (x, n) => x.rule === 'face' && Math.abs(dot(axis(x), n)) < 2e-3 && Math.abs(dot(x.e2, n)) < 0.4;
const len_ = (m) => m.frames[m.variant][1][2] > 0;
// mặt trên / dưới của cánh nằm (đã bẻ song song mặt n) của thanh đỡ x, mm theo n kể từ nút
function matTua(x, lib, n) { const t = lib[x.section].t, h = hinhThanh(x), luu = dot(sub(add(h.P1, mul(h.e1, -x.g[0] / 1000)), x.p1), n) * 1000; return dot(x.e1, n) < 0 ? [luu - t, luu] : [luu, luu + t]; }
// thanh ở ngoài thân cột (thuộc xà): tâm nằm ngoài hình vuông của thanh cánh cùng cao độ
function ngoaiThan(members) {
  const L = members.filter(isLeg); 
  return (m) => { const c = mul(add(m.p1, m.p2), 0.5); let r = 0; for (const l of L) { const [a, b] = l.p1[2] < l.p2[2] ? [l.p1, l.p2] : [l.p2, l.p1]; if (c[2] >= a[2] - 1e-3 && c[2] <= b[2] + 1e-3) { const t = (c[2] - a[2]) / Math.max(1e-6, b[2] - a[2]); r = Math.max(r, Math.abs(a[0] + (b[0] - a[0]) * t), Math.abs(a[1] + (b[1] - a[1]) * t)); } } return r > 0 && Math.max(Math.abs(c[0]), Math.abs(c[1])) > r + 0.02; };
}
function vachTua(members, lib, chain, thr) {
  const N = new Map(), doTua = new Map(), cua = new Map(), ngoai = ngoaiThan(members); let nLat = 0, nDat = 0;
  for (const m of members) for (const p of [m.p1, m.p2]) { const q = key(p); N.has(q) ? N.get(q).push(m) : N.set(q, [m]); }
  const coCanh = new Set(members.filter(isLeg).flatMap((l) => [key(l.p1), key(l.p2)])), xong = new Set();
  for (const m0 of members) {
    const n0 = vach(m0) && matVach(m0); if (!n0 || xong.has(m0.id)) continue;
    const C = [m0], ng = ngoai(m0); xong.add(m0.id);
    for (let i = 0; i < C.length; i++) for (const p of [C[i].p1, C[i].p2]) for (const o of N.get(key(p))) if (vach(o) && !xong.has(o.id) && cungMat(matVach(o), n0) && ngoai(o) === ng) { xong.add(o.id); C.push(o); }
    const do_ = [...new Set(C.flatMap((m) => [m.p1, m.p2]).flatMap((p) => N.get(key(p)).filter((x) => doDuoc(x, n0) && (!coCanh.has(key(p)) || !!x.xa === ng))))];
    if (!do_.length || C.some((m) => m.p1d && !m.tu_go && (Math.abs(dot(sub(m.p1d, m.p1), n0)) > 1e-6))) continue;      // người dùng đã tự dời cao độ
    // lật chuỗi cắt nhau
    for (const p of new Set(C.flatMap((m) => [key(m.p1), key(m.p2)]))) {
      const qua = [...new Set(N.get(p).filter((x) => C.includes(x) && [x.p1, x.p2].some((q, k) => key(q) === p && thr.get(`${x.id}/${k}`) === 'same')).map((x) => chain.get(x.id)))];
      for (let i = 1; i < qua.length; i++) if (len_(qua[i][0]) === len_(qua[0][0])) {
        const doi = qua[i][0].default_up && !qua[0][0].default_up ? qua[0] : qua[i];
        for (const x of doi) { const v = (x.variant.startsWith('in') ? 'out' : 'in') + x.variant.slice(-1); x.variant = v; [x.e1, x.e2] = x.frames[v]; x.tu_go = true; nLat++; }
      }
    }
    const H = do_.map((x) => matTua(x, lib, n0)), duoi = Math.min(...H.map((q) => q[0])), tren = Math.max(...H.map((q) => q[1]));
    for (const m of C) {
      nDat++;
      for (const k of [0, 1]) { const p = dauVe(m, k), T = N.get(key(k ? m.p2 : m.p1)).filter((x) => do_.includes(x)).map((x) => matTua(x, lib, n0)), h = (T.length ? (len_(m) ? Math.max(...T.map((q) => q[1])) : Math.min(...T.map((q) => q[0]))) : len_(m) ? tren : duoi) / 1000; datDau(m, k, add(p, mul(n0, h - dot(sub(p, m.p1), n0)))); }
      m.tu_go = true; cua.set(m.id, do_);
    }
    for (const x of do_) doTua.set(x.id, true);
  }
  return { nLat, nDat, doTua, cua };
}
// Bẻ cánh của thanh đỡ song song mặt thanh vách tại chỗ thanh vách tựa vào (mặt cột nghiêng nên cánh nghiêng theo)
const beXa = (p) => !!p.be && (p.be.phan === 'do' || p.be.phan === 'thanh');
// cánh còn lại của thanh mặt bên lệch vài độ so với bản mã vách: sẽ được bẻ cục bộ áp vào bản mã (beCanh)
const seBe = (m, p) => m.rule === 'face' && !beXa(p) && Math.abs(dot(p.n, axis(m))) < 5e-3 && Math.abs(dot(m.e2, p.n)) > 5e-3 && Math.abs(dot(m.e2, p.n)) < 0.4;
// Thanh chéo nằm trong tiết diện ngang của xà (nối hai thanh đứng ở hai mặt bên): cánh liên kết song song tiết diện xà, hai đầu bắt vào cánh còn lại
// của thanh đứng bằng bản mã bẻ góc. Tìm phía áp, phía lưng, chỗ bu lông gần nút nhất mà không chạm thép, không cấn đầu bu lông.
function cheoXa(nx, R, ho) {
  const { members, sections: lib } = nx; let n = 0;
  for (const m of members) {
    if (!vach(m) || ngang(m) || !m.bolt || m.bolt.count !== 1 || (m.bl_tay && (m.bl_tay[0] || m.bl_tay[1])) || ![0, 1].every((k) => ho.has(`${m.id}/${k}`))) continue;
    const nut = [m.p1, m.p2], tru = nut.map((p) => members.find((o) => o.xa && !laBien(o) && Math.abs(axis(o)[2]) > 0.99 && (key(o.p1) === key(p) || key(o.p2) === key(p)))); if (!tru[0] || !tru[1]) continue;
    const u = axis(m); let nm = unit(cross([0, 0, 1], u)); if (dot(nm, tru[0].e1) < 0) nm = neg(nm); if (tru.some((o) => dot(nm, o.e1) < 0.75)) continue;
    const d = m.bolt.d_mm, s = lib[m.section], e0 = (d === 16 ? 25 : d === 20 ? 30 : 40) / 1000, tp = 6, giua = mul(add(m.p1, m.p2), 0.5);
    const gan = members.filter((o) => o !== m && khoiThanh(o, lib).some((g) => [0, 1, 2].every((i) => g.lo[i] < Math.max(m.p1[i], m.p2[i]) + 0.3 && g.hi[i] > Math.min(m.p1[i], m.p2[i]) - 0.3)));
    const K = gan.map((o) => ({ o, k: khoiThanh(o, lib) })), P = R.plates.filter((p) => p.kind === 'gusset' && !p.members.includes(m.id) && dist(p.node, giua) < 1.5).map(khoiBanMa);
    const soi = taoSoi(gan, lib, R.plates.filter((p) => !p.members.includes(m.id))), than = cacThan(soi, R.bolts.filter((b) => b.id !== m.id && dist(b.p, giua) < 1.2));
    const canh = (k) => (t) => t.some((g) => [0, 1, 2].every((i) => g.lo[i] < nut[k][i] + 0.45 && g.hi[i] > nut[k][i] - 0.45)), Kn = [0, 1].map((k) => K.filter((t) => canh(k)(t.k))), Pn = [0, 1].map((k) => P.filter(canh(k)));      // chỉ xét thép quanh từng nút
    let tot = null;
    for (const q of [-1, 1]) {                     // bản mã áp mặt lưng (-1) hay mặt trong (+1) cánh còn lại của thanh đứng
      const G = tru.map((o, k) => { const h = hinhThanh(o), so = lib[o.section], day = add(add(h.P1, mul(h.e1, -o.g[0] / 1000)), mul(h.e1, q > 0 ? so.t / 1000 : 0)), z = nut[k][2]; const L = (b) => { const p = add(day, mul(h.e2, b / 1000)); return [p[0], p[1], z]; }; // các cao độ bắt được bu lông trên thanh đứng (không sát bu lông khác, đầu bu lông thoáng), gần nút trước
        const nB = mul(h.e1, q), g = L(so.b / 2), [z0, z1] = [dauVe(o, 0)[2], dauVe(o, 1)[2]].sort((a, b) => a - b), Z = [];
        for (let i = 0; i <= 400 / BUOC; i++) { const bB = [g[0], g[1], z < giua[2] ? z0 + 1.5 * d / 1000 + i * BUOC / 1000 : z1 - 1.5 * d / 1000 - i * BUOC / 1000]; if (bB[2] < z0 + 1.49 * d / 1000 || bB[2] > z1 - 1.49 * d / 1000) break;
          if (!R.bolts.some((b) => b.id === o.id && dist(b.p, bB) < 2.5 * d / 1000) && !soi.thu({ id: o.id, p: bB, axis: nB, nut: nB, d_mm: d }, { san: [[0, tp]], bl: than })) Z.push(bB); }
        return { o, so, nB, L, Z }; });
      for (const v of Object.keys(m.frames)) {
        const x = { ...m, frames: { ...m.frames } }; doiMat(x, nm); x.variant = v; [x.e1, x.e2] = x.frames[v];
        const xaBm = dot(x.e2, nm) * q > 0, D = [];      // cánh liên kết ở phía xa bản mã hay phía mặt áp
        for (const k of [0, 1]) {
          const { o, so, nB, L, Z } = G[k], nA = mul(nm, q), dv = k ? neg(u) : u, w = unit([dv[0], dv[1], 0]); let ok = null;
          const gh = tot ? tot.gia - (D[0] ? D[0].gia : 0) : Infinity;      // đã có phương án gần nút hơn thì thôi
          for (let c = 10; c <= 40 && !ok; c += 10) {
            const goc = L(so.b + c), truc = [0, 0, 1], sau = add(goc, xaBm ? mul(nA, tp / 1000) : [0, 0, 0]);
            const lui0 = Math.ceil((dot(sub(goc, nut[k]), w) * 1000 + 5 + s.b / 2 * Math.abs(dv[2])) / Math.hypot(dv[0], dv[1]) / BUOC) * BUOC;
            for (let l = Math.max(0, lui0); l <= lui0 + 150 && l < gh && !ok; l += BUOC) {
              const p0 = add(nut[k], mul(dv, l / 1000)), dau = add(p0, mul(nm, dot(sub(sau, p0), nm))), bA = add(dau, mul(dv, e0)), y = { ...x }; datDau(y, k, dau); datDau(y, 1 - k, add(dau, mul(dv, 0.25))); y[`chamfer${k + 1}`] = false; y[`chamfer${2 - k}`] = false;
              const Ky = khoiThanh(y, lib); if (Kn[k].some((t) => lunNhom(Ky, t.k, EPS)) || Pn[k].some((t) => lunNhom(Ky, t, EPS))) continue;
              const blA = { id: m.id, p: bA, axis: nA, nut: nA, d_mm: d }, sanA = xaBm ? [-tp, s.t] : [-s.t, tp]; if (soi.thu(blA, { san: [sanA], bl: than })) continue;
              for (const bB of [...Z].sort((a, b) => Math.abs(a[2] - bA[2]) - Math.abs(b[2] - bA[2]))) { if (Math.abs(bB[2] - bA[2]) > 0.3) break;
                const T = tamBe({ goc, truc, nA, nB, tp, PA: [bA], PB: [bB], d }).map((t) => khoiBanMa(t)); if (T.some((t) => Kn[k].some((r) => lunNhom(t, r.k, r.o === o ? EP_CANH : EPS)) || Pn[k].some((r) => lunNhom(t, r, EPS)))) continue;
                ok = { goc, truc, nA, nB, dau, bB, gia: l + Math.abs(bB[2] - bA[2]) * 1000 }; break; }
            }
          }
          if (!ok) break; D.push(ok);
        }
        if (D.length < 2) continue;
        const gia = D[0].gia + D[1].gia; if (tot && gia >= tot.gia - 1) continue;
        datDau(x, 0, D[0].dau); datDau(x, 1, D[1].dau); chinhKhung(x); const Kx = khoiThanh(x, lib); if (K.some((t) => lunNhom(Kx, t.k, EPS)) || P.some((t) => lunNhom(Kx, t, EPS))) continue;
        tot = { x, D, gia };
      }
    }
    if (!tot) continue;
    for (const f of ['p1d', 'p2d', 'length', 'variant', 'frames', 'e1', 'e2', 'nmat']) m[f] = tot.x[f];
    m.cheo = true; m.tu_go = true; for (const f of ['cut1', 'cut2']) if (m[f] && m[f].tu) delete m[f];
    tot.D.forEach((t, k) => { const q = key(nut[k]), be2 = { goc: roundV(sub(t.goc, nut[k]), 6), truc: t.truc, nA: roundV(t.nA, 6), nB: roundV(t.nB, 6), t: tp }, cu = (nx.bm_tay || []).find((c) => c.nut === q && c.thanh.includes(m.id) && c.be2);
      const bu = [{ v: roundV(sub(t.bB, nut[k]), 6), d, id: tru[k].id }];
      nx.bm_tay = [...(nx.bm_tay || []).filter((c) => c !== cu), cu && !cu.tu ? { ...cu, be2, bu: cu.bu || bu } : { nut: q, n: be2.nA, thanh: [m.id], buoc: true, tu: true, be2, bu }]; });
    n++;
  }
  return n;
}
function beCanh(members, lib, plates) {
  let n = 0;
  const VM = members.filter((m) => vach(m) && matVach(m) && !m.cheo);
  for (const d of members) {
    if (d.rule !== 'face') continue;
    const u0 = axis(d), can = (nm) => Math.abs(dot(nm, u0)) < 5e-3 && Math.abs(dot(d.e2, nm)) > 5e-3 && Math.abs(dot(d.e2, nm)) < 0.4;
    const M = VM.filter((m) => can(matVach(m))), B = plates.filter((p) => p.kind === 'gusset' && !beXa(p) && can(p.n)); if (!M.length && !B.length) continue;
    const h = hinhThanh(d), P1 = d.poff1 ? add(h.P1, d.poff1) : h.P1, P2 = d.poff2 ? add(h.P2, d.poff2) : h.P2, L = dist(P1, P2) * 1000, s = lib[d.section], vung = []; let nn = null;
    const K = khoiThanh({ ...d, bends: null }, lib)[1];
    const xet = (kh, nm) => { if ([0, 1, 2].some((i) => kh.lo[i] > K.hi[i] + 0.012 || kh.hi[i] < K.lo[i] - 0.012)) return;
      const V = kh.V.map((v) => { const r = sub(v, P1); return [dot(r, h.u) * 1000, dot(r, h.e2) * 1000]; }).filter((q) => q[1] > -20 && q[1] < s.b + 200); if (V.length) { nn ??= nm; vung.push([Math.min(...V.map((q) => q[0])) - 10, Math.max(...V.map((q) => q[0])) + 10]); } };
    for (const m of M) { const g = khoiThanh(m, lib)[0]; const cl = catGan(g, K); if (cl) xet(cl, matVach(m)); }
    for (const p of B) for (const k of khoiBanMa(p)) xet(k, p.n);
    if (!vung.length) { delete d.bends; continue; }
    vung.sort((a, b) => a[0] - b[0]); const G = [];
    for (const v of vung) { const c = G[G.length - 1]; if (c && v[0] < c[1] + 90) c[1] = Math.max(c[1], v[1]); else G.push([...v]); }
    // góc xoay quanh trục thanh để cánh song song mặt thanh vách
    const e = h.e2, w = unit(sub(e, mul(nn, dot(e, nn)))), th = Math.atan2(dot(cross(e, w), h.u), dot(e, w)) * 180 / Math.PI;
    d.bends = G.map(([a, b]) => ({ x0: round(Math.max(a, 0), 1), x1: round(Math.min(b, L), 1), ramp: 40, theta_deg: round(th, 3), tu: true })).filter((b) => b.x1 > b.x0 + 5);
    if (d.bends.length) { n += d.bends.length; d.tu_go = true; } else delete d.bends;
  }
  return n;
}
// Quy tắc 55 mm: bu lông đầu thanh vách bắt thẳng vào cánh nằm của thanh đỡ, trên đường đinh cánh đó, cách đầu thanh đỡ
// từ 55 mm; chạm thì tăng 5 mm mỗi lần. Đầu nào không đặt được thì để cho bước thêm bản mã.
const DAU_DO = 55, TANG_MAX = 400, KHAC_PHIA = 0.15;      // KHAC_PHIA (m): thiệt khi tựa sang thanh ngang nằm phía bên kia nút
function tuaCanh(nx, thr, cua, R, dat) {
  const { members, sections: lib } = nx, K = new Map(members.map((m) => [m.id, khoiThanh(m, lib)])), N = new Map(), lui = []; let n = 0;
  for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); N.has(q) || N.set(q, { p, E: [] }); N.get(q).E.push({ m, k }); });
  const buM = new Map(); for (const b of R.bolts) if (b.kind === 'member') { const q = `${b.id}/${b.dau}`; buM.has(q) ? buM.get(q).push(b) : buM.set(q, [b]); }
  const soiThep = taoSoi([], lib, []); let daThan = [];
  // thanh liền nhiều đoạn (thanh chéo xuyên tâm vách): cả thanh là MỘT đường thẳng qua hai bu lông đầu, không xoay từng đoạn quanh nút giữa
  const chain = chuoi(members, thr), tim = new Map(), dau0 = new Map(members.flatMap((m) => [0, 1].map((k) => [`${m.id}/${k}`, dauVe(m, k)])));
  const dauKia = (m, k) => {
    if (thr.get(`${m.id}/${1 - k}`) !== 'same') return lui.some((e) => e.m === m && e.k === 1 - k) ? { m, k: 1 - k, C: [m] } : null;      // một thanh, hai đầu đều tựa lên cánh đỡ
    const C = chain.get(m.id); if (!C || C.length < 2) return null;
    const giua = C.flatMap((x) => [0, 1].filter((i) => thr.get(`${x.id}/${i}`) === 'same').map((i) => key(i ? x.p2 : x.p1)));
    if (!giuaX(N.get(key(k ? m.p2 : m.p1)).E) && giua.some((q) => N.get(q).E.some((e) => !C.includes(e.m) && thr.get(`${e.m.id}/${e.k}`) !== 'same'))) return null;      // có thanh khác tựa vào nút giữa
    const ngoai = C.flatMap((x) => [0, 1].filter((i) => thr.get(`${x.id}/${i}`) !== 'same' && !(x === m && i === k)).map((i) => ({ m: x, k: i })));
    return ngoai.length === 1 ? { ...ngoai[0], C } : null;
  };
  const diemTim = (e) => tim.get(`${e.m.id}/${e.k}`) || dauVe(e.m, e.k);
  const keoThang = (m, k, kia) => {
    const A = diemTim({ m, k }), B = diemTim(kia), w = unit(sub(B, A)), chieu = (P) => add(A, mul(w, dot(sub(P, A), w)));
    for (const x of kia.C) {
      for (const i of [0, 1]) {
        const laDau = x === m && i === k ? -1 : x === kia.m && i === kia.k ? 1 : 0, T = laDau && tim.get(`${x.id}/${i}`), e0 = (x.bolt?.d_mm === 20 ? 30 : x.bolt?.d_mm === 24 ? 40 : 25) / 1000;
        datDau(x, i, T ? add(T, mul(w, laDau * e0)) : chieu(dauVe(x, i)));
      }
      chinhKhung(x); x.tu_go = true; K.set(x.id, khoiThanh(x, lib));
    }
  };
  // thân thanh id cấn đầu / đai ốc của bu lông vách khác
  const canDau = (id, Km) => daThan.some((t) => t.b.id !== id && ![...t.r.khoi].some((x) => x.id === id) && [t.dau, t.oc].some((v) => lunNhom([v], Km, EPS)));
  let daCo = [];                                // bu lông đã đặt: { id thanh đỡ, p, d }
  const giuaX = (E) => !E.some((e) => isLeg(e.m)) && E.filter((e) => e.m.x_pair).length >= 4;      // nút giao chữ X
  for (const { p, E } of N.values()) for (const { m, k } of E) {
    const nm = vach(m) && matVach(m), q = `${m.id}/${k}`;
    if (!nm || !cua.has(m.id) || thr.get(q) === 'same' || !m.bolt || m.bolt.count !== 1 || (m.bl_tay && m.bl_tay[k])) continue;
    const D = E.map((e) => ({ x: e.m, kx: e.k })).filter((e) => cua.get(m.id).includes(e.x)); if (!D.length) continue;
    lui.push({ m, k, p, nm, D, nutX: giuaX(E), giua: giuaX(E) && D.every((e) => Math.abs(dot(axis(m), axis(e.x))) < 0.2) });
  }
  // tại giao chữ X: thanh vách vuông góc mặt cột chọn chỗ trước, thanh chéo tựa ra ngoài
  lui.sort((a, b) => { if (a.giua !== b.giua) return a.giua ? -1 : 1; const f = (e) => huongChuan(e.p, unit(sub(e.k ? e.m.p1 : e.m.p2, e.p))), x = f(a), y = f(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
  const dat1 = ({ m, k, p, nm, D, nutX }) => {
    const giua = nutX;
    const kia = dauKia(m, k), q0 = `${m.id}/${k}`; daCo = daCo.filter((b) => b.q !== q0); daThan = daThan.filter((b) => b.q !== q0);
    const s = lib[m.section], e0 = (m.bolt.d_mm === 16 ? 25 : m.bolt.d_mm === 20 ? 30 : 40) / 1000, d = m.bolt.d_mm, Q = kia ? diemTim(kia) : dauVe(m, 1 - k), P0 = kia ? dau0.get(q0) : dauVe(m, k), Q0 = kia ? dau0.get(`${kia.m.id}/${kia.k}`) : Q, h0 = dot(sub(P0, p), nm);
    const cho2 = giua ? new Set(lui.filter((e) => e.m !== m && dist(e.p, p) < 1e-3 && !tim.has(`${e.m.id}/${e.k}`)).map((e) => e.m.id)) : new Set();      // chưa đặt: sẽ né sau
    const gan = members.filter((o) => o !== m && !cho2.has(o.id) && K.get(o.id).some((g) => [0, 1, 2].every((i) => g.lo[i] < p[i] + 0.7 && g.hi[i] > p[i] - 0.7)));
    const bmGiua = nutX ? R.plates.filter((b) => b.giua_x && dist(b.node, p) < 1e-3).flatMap((b) => { const c = [0, 1].map((i) => b.poly.reduce((t, v) => t + v[i], 0) / b.poly.length); return khoiBanMa({ ...b, manh: undefined, poly: b.poly.map((v) => v.map((x, i) => c[i] + (x - c[i]) * 1.3)) }); }) : [];      // chừa rộng: hình bản mã còn nới theo bu lông
    let soiBu = true; const cho = [], noi = thr.get(`${m.id}/${1 - k}`) === 'same';       // chuỗi chạy liền: không dời ngang nhiều kẻo gãy khúc
    for (const { x, kx } of D) {
      const g = hinhThanh(x), qua = E_qua(x, kx, thr), Pd = kx ? add(g.P2, x.poff2 || [0, 0, 0]) : add(g.P1, x.poff1 || [0, 0, 0]), ux = unit(sub(kx ? x.p1 : x.p2, kx ? x.p2 : x.p1)), G = add(add(Pd, mul(g.e2, lib[x.section].b / 2000)), nutX ? mul(g.e1, -x.g[0] / 1000) : [0, 0, 0]);      // nutX: đo từ lưng, ngang tầm cánh (mặt cột nghiêng)
      // giao đường tim thanh vách với đường đinh cánh đỡ (trong mặt phẳng thanh vách)
      const um = unit(sub(Q0, P0)), w = cross(nm, ux), den = dot(um, w), t = Math.abs(den) > 0.05 ? dot(sub(G, P0), w) / den : null, s0 = t === null ? null : dot(sub(add(P0, mul(um, t)), G), ux), min = qua ? -Infinity : DAU_DO / 1000;
      const goc = s0 === null ? 0 : s0;
      for (let i = 0; i <= TANG_MAX; i += BUOC) for (const dau of i ? [1, -1] : [1]) {
        let y = goc + dau * i / 1000; if (y < min) { if (dau < 0 || goc >= min) continue; y = min + i / 1000; }
        if (y > dist(x.p1, x.p2) - 0.08 || (noi && Math.abs(y - goc) > 0.32)) continue;
        const xeo = dot(um, ux); cho.push({ x, T: add(G, mul(ux, y)), vao: g.e2, gia: Math.abs(y - goc) + (!qua && xeo < -0.2 ? KHAC_PHIA : 0) });
      }
    }
    cho.sort((a, b) => a.gia - b.gia || a.x.id - b.x.id);
    const quaDo = new Set(cua.get(m.id).map((x) => x.id));
    const thu = (c, vat, lat, lech = 0) => {       // lech: mm dời tim bu lông khỏi đường đinh cánh đỡ, về phía mép
      const T0 = add(c.T, mul(c.vao, lech / 1000)), T = add(T0, mul(nm, h0 - dot(sub(T0, p), nm))), q = { ...m }, dv = unit(sub(Q, T)); datDau(q, k, sub(T, mul(dv, e0)));
      if (lat) { q.variant = m.variant.slice(0, -1) + (m.variant.endsWith('+') ? '-' : '+'); }
      if (vat) q[`cut${k + 1}`] = vat; chinhKhung(q);
      const nua = { ...q }; datDau(nua, 1 - k, add(dauVe(q, k), mul(dv, Math.min(0.6, dist(Q, T) * 0.6)))); nua[`chamfer${2 - k}`] = false; delete nua[`cut${2 - k}`]; if (!vat && !q[`cut${k + 1}`]) nua[`chamfer${k + 1}`] = false;
      const Km = khoiThanh(nua, lib);
      const cham = gan.some((o) => { const Ko = K.get(o.id), bo = quaDo.has(o.id) && Math.abs(dot(o.e2, nm)) > 5e-3 ? [Ko[0]] : Ko; return Km.some((a) => bo.some((b) => lunNhom([a], [b], isLeg(o) ? EP_CANH : EPS))); }) || bmGiua.some((b) => Km.some((a) => lunNhom([a], [b], EPS)));
      if (!cham && soiBu && canDau(m.id, Km)) return null;
      if (!cham && soiBu) { const b = { id: m.id, p: T, axis: nm, nut: nm, d_mm: d }, G = [...Km.map((k) => ({ id: m.id, k })), ...gan.flatMap((o) => K.get(o.id).map((k) => ({ id: o.id, k })))]; if (soiThep.thu(b, { gan: G, khe: 8, bl: daThan })) return null; }
      return cham ? null : { q, T };
    };
    const cm = Math.floor((s.b - s.t - s.r1) / 5) * 5; let kq = null;
    // góc cánh thừa: vát góc mép cánh liên kết (còn đủ khoảng cách tới bu lông) hoặc cánh còn lại; không được thì đổi phía lưng
    const mv = Math.floor((s.b / 2 + e0 * 1000 - EDGE[d] * Math.SQRT2) / 5) * 5, ca = chain.get(m.id) && chain.get(m.id).length > 1 ? chain.get(m.id) : [m], duocLat = giua ? ca.every((x) => [0, 1].every((i) => (x === m && i === k) || !tim.has(`${x.id}/${i}`))) : !dat.has(`${m.id}/${1 - k}`) && thr.get(`${m.id}/${1 - k}`) !== 'same';
    const LE = Math.max(0, Math.floor(Math.min(...D.map((e) => lib[e.x.section].b / 2)) - EDGE[d]));
    // L50 + M16: đường đinh tiêu chuẩn JIS cách lưng 30 (cách mép 20), chỉ dùng khi không còn cách khác
    const PA = [...new Set([0, LE, ...(nutX && d === 16 && D.some((e) => lib[e.x.section].b === 50) ? [5] : [])])].flatMap((lech) => [false, ...(duocLat ? [true] : [])].flatMap((lat) => [[null, lat], [{ flange: 'conn', a: mv, b: mv, tu: true }, lat], [{ flange: 'out', a: cm, b: cm, tu: true }, lat]]).map((x) => [...x, lech]));
    for (const [soi_, [vatTo, lat, lech]] of [true, false].flatMap((q) => PA.map((x) => [q, x]))) {      // ưu tiên chỗ đầu bu lông không cấn thép
      soiBu = soi_;
      for (const c of cho) {
        if (daCo.some((b) => b.id === c.x.id && dist(sub(b.p, c.T), mul(nm, dot(sub(b.p, c.T), nm))) < 2.5 * Math.max(d, b.d) / 1000)) continue;
        kq = thu(c, vatTo, lat, lech); if (!kq) continue;
        if (vatTo) for (let v = 5; v < vatTo.a; v += 5) { const r = thu(c, { ...vatTo, a: v, b: v }, lat, lech); if (r) { kq = r; break; } }
        kq.c = c; break;
      }
      if (kq) break;
    }
    if (!kq) return false;
    const cu = dauVe(m, k);
    if (kq.q.variant !== m.variant) for (const x of ca) if (x !== m) { x.variant = x.variant.slice(0, -1) + (x.variant.endsWith('+') ? '-' : '+'); chinhKhung(x); x.tu_go = true; K.set(x.id, khoiThanh(x, lib)); }      // thanh nhiều đoạn: lật lưng cả thanh
    for (const f of ['p1d', 'p2d', 'length', 'variant', 'frames', 'e1', 'e2', 'cut1', 'cut2']) if (kq.q[f] !== undefined) m[f] = kq.q[f];
    m.tu_go = true; K.set(m.id, khoiThanh(m, lib)); daCo.push({ id: kq.c.x.id, p: kq.T, d, q: q0 }); tim.set(q0, kq.T); if (kia) keoThang(m, k, kia); { const b = { id: m.id, p: kq.T, axis: nm, nut: nm, d_mm: d }, r = soiThep.kepTu(b, [...K.get(m.id).map((k) => ({ id: m.id, k })), ...K.get(kq.c.x.id).map((k) => ({ id: kq.c.x.id, k }))], 8); if (r) daThan.push(...cacThan({ kep: () => r }, [b]).map((x) => ({ ...x, q: q0 }))); } dat.set(`${m.id}/${k}`, dist(cu, dauVe(m, k)) * 1000); return true;
  };
  // thanh liền còn chạm thép sau khi đặt hai đầu (góc lưng không vát được): lật lưng cả thanh rồi đặt lại, chỉ giữ khi hết chạm
  const conCham = (C) => C.some((x) => { const Kx = K.get(x.id), do_ = new Set((cua.get(x.id) || []).map((o) => o.id)); return members.some((o) => !C.includes(o) && !cua4(x, o) && Kx.some((a) => (do_.has(o.id) && matVach(x) && Math.abs(dot(o.e2, matVach(x))) > 5e-3 ? K.get(o.id).slice(0, 1) : K.get(o.id)).some((b) => lunNhom([a], [b], isLeg(o) ? EP_CANH : EPS)))); });
  const cua4 = (x, o) => [0, 1, 2].some((i) => Math.min(x.p1[i], x.p2[i]) > Math.max(o.p1[i], o.p2[i]) + 0.3 || Math.max(x.p1[i], x.p2[i]) < Math.min(o.p1[i], o.p2[i]) - 0.3);      // ở xa
  const latLai = (e, f, C) => {
    const F = ['p1d', 'p2d', 'length', 'variant', 'frames', 'e1', 'e2', 'cut1', 'cut2', 'tu_go'], Q = [ma(e), ma(f)], cu = C.map((x) => [x, F.map((k) => x[k])]), tr = [daCo, daThan, Q.map((q) => tim.get(q)), Q.map((q) => dat.get(q))];
    daCo = daCo.filter((b) => !Q.includes(b.q)); daThan = daThan.filter((b) => !Q.includes(b.q)); for (const q of Q) { tim.delete(q); dat.delete(q); }
    for (const x of C) { for (const i of [0, 1]) datDau(x, i, dau0.get(`${x.id}/${i}`)); x.variant = x.variant.slice(0, -1) + (x.variant.endsWith('+') ? '-' : '+'); for (const i of [1, 2]) if (x[`cut${i}`]?.tu) delete x[`cut${i}`]; chinhKhung(x); K.set(x.id, khoiThanh(x, lib)); }
    const ok = [e, f, e, f, e, f].map(dat1); if (ok[4] && ok[5] && !conCham(C)) return true;
    for (const [x, v] of cu) { F.forEach((k, i) => { if (v[i] === undefined) delete x[k]; else x[k] = v[i]; }); K.set(x.id, khoiThanh(x, lib)); }
    [daCo, daThan] = tr; Q.forEach((q, i) => { if (tr[2][i]) tim.set(q, tr[2][i]); else tim.delete(q); if (tr[3][i] !== undefined) dat.set(q, tr[3][i]); else dat.delete(q); }); return false;
  };
  const xong = new Set(), ma = (e) => `${e.m.id}/${e.k}`;
  for (const e of lui) {
    if (xong.has(ma(e))) continue; xong.add(ma(e));
    const kia = dauKia(e.m, e.k), f = kia && lui.find((x) => x.m === kia.m && x.k === kia.k && !xong.has(ma(x)));
    if (dat1(e)) n++;
    if (f) { xong.add(ma(f)); if (dat1(f)) n++; for (const x of [e, f, e, f]) if (tim.has(ma(x))) dat1(x); if (kia.C.length > 1 && !e.nutX && !f.nutX && conCham(kia.C)) latLai(e, f, kia.C); }      // tìm lại từng đầu theo đường thẳng mới tới khi hai đầu đều vừa
  }
  for (let v = 0; v < 2; v++) for (const e of lui) if (tim.has(ma(e)) && canDau(e.m.id, K.get(e.m.id))) {      // đặt trước khi có bu lông của thanh khác: tìm lại
    dat1(e); const kia = dauKia(e.m, e.k); if (kia) for (const x of [lui.find((x) => x.m === kia.m && x.k === kia.k), e]) if (x && tim.has(ma(x))) dat1(x);
  }
  return n;
}
const E_qua = (x, k, thr) => thr.get(`${x.id}/${k}`) === 'same';
// phần của khối g nằm trong hộp quanh K (theo chiều dài g) - thanh dài nên chỉ lấy đoạn đè lên thanh đỡ
// Chạm còn sót của thanh vách / xà sau cùng: vát tam giác góc mép cánh ở đầu gần chỗ chạm (bội 5 mm, giữ khoảng cách bu lông), chỉ nhận khi hết chạm
function vatSot(nx, R) {
  const { members, sections: lib } = nx, by = new Map(members.map((m) => [m.id, m])); let n = 0;
  for (const x of kiemHet(members, lib, R.plates)) {
    const T = [x.a, x.b].map((i) => by.get(i)).filter((m) => m && !isLeg(m)).sort((a, b) => lib[a.section].b - lib[b.section].b || b.id - a.id);
    const doi = (m) => (x.bm === undefined ? khoiThanh(by.get(m.id === x.a ? x.b : x.a), lib) : khoiBanMa(R.plates[x.bm]));
    for (const m of T) {
      const k = dist(dauVe(m, 0), x.p) < dist(dauVe(m, 1), x.p) ? 0 : 1, f = `cut${k + 1}`, cu = m[f]; if (cu && !cu.tu) continue;
      const s = lib[m.section], d = m.bolt ? m.bolt.d_mm : 16, e0 = d === 16 ? 25 : d === 20 ? 30 : 40, O = doi(m), con = (c) => lunNhom(khoiThanh({ ...m, [f]: c }, lib), O, EPS);
      const max = { conn: Math.floor((s.b / 2 + e0 - EDGE[d] * Math.SQRT2) / 5) * 5, out: Math.floor((s.b - s.t - s.r1) / 5) * 5 }; let kq = null;
      for (const flange of cu ? [cu.flange] : ['out', 'conn']) for (let v = (cu ? cu.a : 0) + 5; v <= max[flange] && !kq; v += 5) for (const dai of flange === 'out' ? [1, 1.5, 2].map((q) => Math.round(v * q / 5) * 5) : [v]) { const c = { flange, a: v, b: dai, tu: true }; if (!con(c)) { kq = c; break; } }
      if (!kq) continue; m[f] = kq; m.tu_go = true; n++; break;
    }
  }
  return n;
}
// Vẫn còn chạm / cấn đầu bu lông: dời đầu thanh cùng bu lông dọc trục 5..20 mm (các thanh cùng nhóm đối xứng dời như nhau), chỉ nhận khi bớt lỗi
// Thanh vách đã tựa thẳng lên cánh đỡ lại bị gộp vào bản mã của lớp thanh bên kia cánh đó (lún vào cánh đỡ): tách ra, chỉ giữ khi bớt lỗi
function tachLop(nx, lay, tinh, dat) {
  const { members, sections: lib } = nx, by = new Map(members.map((m) => [m.id, m])); let n = 0;
  const so = () => { const R = lay(); return [kiemHet(members, lib, R.plates).length, canBuLong(members, lib, R.plates, R.bolts).length, lopBuLong(members, lib, R.plates, R.bolts).filter((v, i) => v < 2 && R.bolts[i].kind !== 'cross').length]; };
  for (const x of kiemHet(members, lib, lay().plates)) for (const id of x.b === undefined ? [] : [x.a, x.b]) {
    const m = by.get(id); if (!vach(m)) continue; const k = dist(dauVe(m, 0), x.p) < dist(dauVe(m, 1), x.p) ? 0 : 1, q = key(k ? m.p2 : m.p1); if (!dat.has(`${id}/${k}`)) continue;
    const p = lay().plates.find((o) => o.nut === q && o.tu && !o.mat_cot && o.members.length > 1 && o.members.includes(id) && Math.abs(dot(o.n, m.e2)) > 0.99); if (!p) continue;
    const tay = nx.bm_tay, t = tay.find((o) => o.tu && !o.canh2 && !o.be2 && o.nut === q && Math.abs(dot(o.n, p.n)) > 0.99 && o.thanh.some((i) => p.members.includes(i))); if (!t) continue;
    const a = so(), thanh = p.members.filter((i) => i !== id); nx.bm_tay = tay.map((o) => (o === t ? { ...t, thanh, rieng: [...(t.rieng || []), id] } : o)); tinh();
    const b = so(); if (b.every((v, i) => v <= a[i]) && b[0] < a[0]) { n++; break; } nx.bm_tay = tay; tinh();
  }
  return n;
}
function doiSot(nx, lay, tinh) {
  const thr = noiThang(nx.members);
  const { members, sections: lib } = nx, by = new Map(members.map((m) => [m.id, m])); let n = 0;
  // vung: các điểm đang xét - chỉ đếm quanh đó cho nhanh
  const dem = (R, vung) => {
    const gan = (p, r) => !vung || vung.some((q) => dist(p, q) < r), doan = (m) => { const a = dauVe(m, 0), u = sub(dauVe(m, 1), a), l = dot(u, u); return !vung || vung.some((q) => dist(q, add(a, mul(u, Math.max(0, Math.min(1, dot(sub(q, a), u) / l))))) < 0.9); };
    const M = members.filter(doan), P = R.plates.filter((p) => gan(p.origin, 0.9)), BL = R.bolts.filter((b) => gan(b.p, 0.6)), lop = lopBuLong(M, lib, P, BL), C = kiemHet(M, lib, P), B = canBuLong(M, lib, P, BL);
    return { C, B, BL, P, so: [C.length, B.length, lop.filter((v, i) => v < 2 && BL[i].kind !== 'cross').length] }; };
  const tot = (moi, cu) => moi.so.every((v, i) => v <= cu.so[i]) && moi.so[0] + moi.so[1] < cu.so[0] + cu.so[1];
  // bu lông bắt thẳng lên cánh thanh khác: còn đủ khoảng cách tới mép cánh đó
  const duMep = (m, k, p, ds = 1e-6) => members.every((o) => { if (o === m || isLeg(o) || ![o.p1, o.p2].some((q) => key(q) === key(k ? m.p2 : m.p1))) return true; const h = hinhThanh(o), s = lib[o.section], v = sub(p, h.P1), a = dot(v, h.e1) + o.g[0] / 1000, c = dot(v, h.e2), d = EDGE[m.bolt.d_mm] / 1000, x = dot(v, h.u);
    if (x < 0 || x > dist(h.P1, h.P2)) return true; const N = m.e2, w = Math.abs(dot(h.e2, N)) > 0.98 ? [a, c] : Math.abs(dot(h.e1, N)) > 0.98 ? [c, a] : null; if (!w || Math.abs(w[1]) > 0.02 || w[0] < 0 || w[0] > s.b / 1000) return true; return s.b / 1000 - w[0] >= d - ds; });
  let hien = dem(lay());
  const bo = new Set();
  for (let vong = 0; vong < 12; vong++) {
    const L = [...hien.C.map((x) => ({ ids: [x.a, x.b], p: x.p })), ...hien.B.map((c) => { const b = [c.i, c.i2].filter((i) => i !== undefined).map((i) => hien.BL[i]); return { ids: [...b.filter((q) => q.kind === 'member').map((q) => q.id), c.b], p: c.p, bl: b.filter((q) => q.kind === 'plate_leg'), bm: hien.P[c.bm] }; })]
      .map((x) => ({ ...x, ms: [...new Set(x.ids)].map((i) => by.get(i)).filter((m) => m && !isLeg(m) && m.bolt).sort((a, b) => (vach(b) ? 1 : 0) - (vach(a) ? 1 : 0) || lib[a.section].b - lib[b.section].b || b.id - a.id) }));
    const x0 = L.find((x) => x.ms.length && !bo.has(x.ms.map((m) => m.group).join())); if (!x0) break;
    const ten = x0.ms.map((m) => m.group).join(), nhom = L.filter((x) => x.ms.map((m) => m.group).join() === ten), vung = nhom.map((x) => x.p); let duoc = false;
    const cu0 = dem(lay(), vung);
    // cấn bu lông của bản mã: dời riêng con đó dọc thanh nó bắt vào
    if (nhom.every((x) => x.bl && x.bl.length)) {
      const G = nhom.flatMap((x) => x.bl.map((b) => { const p = lay().plates[b.bm], t = (nx.bm_tay || []).find((q) => q.tu && !q.canh2 && !q.be2 && q.bu && q.nut === p.nut && Math.abs(dot(q.n, p.n)) > 0.99 && q.thanh.some((i) => p.members.includes(i))); return { t, i: b.stt, l: by.get(b.id) }; })), tay0 = nx.bm_tay;
      if (G.every((g) => g.t && g.l && g.t.bu[g.i])) for (const l of [5, -5, 10, -10, 15, -15]) {
        // dời cả con tương ứng ở ba mặt kia (xoay 90 độ) để 4 mặt giống nhau
        const so = (q) => q.split(',').map(Number), doi = new Map(), xoay = (v, j) => { for (let i = 0; i < j; i++) v = [-v[1], v[0], v[2]]; return v; };
        for (const g of G) { const u = axis(g.l), dv = mul(u, (u[2] < 0 ? -l : l) / 1000), v0 = g.t.bu[g.i].v;
          for (let j = 0; j < 4; j++) for (const t of j ? tay0 : [g.t]) { if (j && (!t.tu || t.canh2 || t.be2 || !t.bu || dist(so(t.nut), xoay(so(g.t.nut), j)) > 5e-3 || Math.abs(dot(t.n, xoay(g.t.n, j))) < 0.99)) continue;
            const i = j ? t.bu.findIndex((b) => dist(b.v, xoay(v0, j)) < 2e-3) : g.i; if (i < 0) continue; if (!doi.has(t)) doi.set(t, new Map()); if (!doi.get(t).has(i)) doi.get(t).set(i, xoay(dv, j)); } }
        nx.bm_tay = tay0.map((t) => (doi.has(t) ? { ...t, bu: t.bu.map((b, i) => (doi.get(t).has(i) ? { ...b, v: roundV(add(b.v, doi.get(t).get(i)), 6) } : b)) } : t));
        const b1 = nx.bm_tay.every((t) => !t.bu || ![...doi.keys()].some((q) => q.nut === t.nut) || t.bu.every((a, i) => t.bu.every((b, j) => j <= i || dist(a.v, b.v) > 2.5 * Math.max(a.d, b.d) / 1000)));
        if (b1) { tinh(); if (tot(dem(lay(), vung), cu0)) { duoc = true; n += G.length; break; } }
        nx.bm_tay = tay0;
      }
    }
    // bản mã vách nằm ngang che chỗ đai ốc: dời con bu lông bắt vào thanh đỡ dọc thanh đó cho bản mã tránh ra
    if (!duoc && nhom.length === 1 && x0.bm && !x0.bm.on_leg && !x0.bm.mat_cot) {
      const p = x0.bm, tay0 = nx.bm_tay || [], t = tay0.find((q) => q.tu && !q.canh2 && !q.be2 && q.bu && q.bu.length === 1 && q.nut === p.nut && Math.abs(dot(q.n, p.n)) > 0.99 && q.thanh.some((i) => p.members.includes(i))), l = t && by.get(t.bu[0].id);
      if (l) { const v = t.bu[0].v, u = mul(axis(l), dot(axis(l), v) < 0 ? -1 : 1);
        for (const d of [20, 40, 60, 80, 100, 130, 160, 200, 250, 300, 350]) { nx.bm_tay = tay0.map((q) => (q === t ? { ...t, bu: [{ ...t.bu[0], v: roundV(add(v, mul(u, d / 1000)), 6) }] } : q)); tinh(); if (tot(dem(lay(), vung), cu0)) { duoc = true; n++; break; } }
        if (!duoc) { nx.bm_tay = tay0; tinh(); } }
    }
    for (let j = 0; j < x0.ms.length && !duoc; j++) {
      const D = [...new Map(nhom.map((x) => { const m = x.ms[j], k = dist(dauVe(m, 0), x.p) < dist(dauVe(m, 1), x.p) ? 0 : 1; return [`${m.id}/${k}`, { m, k }]; })).values()];
      if (D.some(({ m, k }) => m.bl_tay && m.bl_tay[k])) continue;
      const cu = D.map(({ m }) => [m, m.p1d, m.p2d, m.length, m.tu_go, m.frames, m.e1, m.e2]), tra = () => { for (const [m, a, b, l, t, F, e1, e2] of cu) { m.p1d = a; m.p2d = b; m.length = l; m.tu_go = t; m.frames = F; m.e1 = e1; m.e2 = e2; for (const f of ['p1d', 'p2d', 'tu_go']) if (m[f] === undefined) delete m[f]; } };
      // dọc trục trước; thanh vách một đoạn thì thử thêm dời ngang (dọc cánh đỡ)
      const don = D.every(({ m, k }) => vach(m) && m.bolt.count === 1 && thr.get(`${m.id}/${1 - k}`) !== 'same');
      for (const [l, g] of [5, 10, 15, 20, 1, 2, 3, ...(D.every(({ m }) => !vach(m)) ? [30, 40, 50, 60, 70, 80, 90] : [])].map((v) => [v, 0]).concat(don ? [5, -5, 10, -10, 15, -15, 20, -20, 25, -25, 1, -1, 2, -2, 3, -3].map((v) => [0, v]) : [])) {
        const ok = D.every(({ m, k }) => { const P = dauVe(m, k), dv = unit(sub(dauVe(m, 1 - k), P)), e0 = kcDau(m.type, m.bolt.d_mm) / 1000; datDau(m, k, add(P, add(mul(dv, l / 1000), mul(m.e1, g / 1000)))); if (g) chinhKhung(m); m.tu_go = true; return !vach(m) || m.bolt.count > 1 || duMep(m, k, add(dauVe(m, k), mul(dv, e0)), l === 1 ? 1.01e-3 : 1e-6); });
        if (ok) { tinh(); const moi = dem(lay(), vung); if (tot(moi, cu0)) { duoc = true; n += D.length; break; } }
        tra();
      }
    }
    if (!duoc) { bo.add(ten); tinh(); }
    hien = dem(lay());
  }
  return n;
}
function catGan(g, K) {
  const n = g.V.length / 2, V = g.V, r = [];
  const c = [0, 1, 2].map((i) => (K.lo[i] + K.hi[i]) / 2);
  for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % n], N = Math.max(1, Math.ceil(dist(a, b) / 0.005)); for (let j = 0; j <= N; j++) { const q = add(a, mul(sub(b, a), j / N)); if ([0, 1, 2].every((k) => q[k] > K.lo[k] - 0.012 && q[k] < K.hi[k] + 0.012)) r.push(q); } }
  void c; if (r.length < 2) return null;
  return { V: r, lo: [0, 1, 2].map((k) => Math.min(...r.map((q) => q[k]))), hi: [0, 1, 2].map((k) => Math.max(...r.map((q) => q[k]))) };
}

// Đầu thanh có bu lông chỉ xuyên 1 lớp thép: thêm bản mã nối với thanh cánh / thanh chạy qua / thanh đỡ tại nút.
// Đồng thời chọn lại chỗ bu lông bản mã - thanh cánh để không nằm dưới các thanh khác.
function themBanMa(nx, R, thr, chiMat = false) {
  const { members, sections: lib } = nx, by = new Map(members.map((m) => [m.id, m])), lop = lopBuLong(members, lib, R.plates, R.bolts), tay = [...(nx.bm_tay || [])];
  const N = new Map(); for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); if (!N.has(q)) N.set(q, []); N.get(q).push({ m, k }); });
  const thieu = new Map(); let n = 0; const ngangT = (x) => Math.abs(axis(x)[2]) < 1e-3;      // nút gãy độ xiên: thanh xiên trên và dưới nút ở hai mặt phẳng, hai bản mã riêng
  R.bolts.forEach((b, i) => { if (b.kind === 'member' && lop[i] < 2 && !(chiMat && by.get(b.id).rule !== 'face')) thieu.set(`${b.id}/${b.dau}`, b); });
  for (const [k, b] of thieu) {
    const m = by.get(b.id), q = key(b.dau ? m.p2 : m.p1), nn = m.e2;
    if (tay.some((t) => t.nut === q && t.thanh.includes(m.id) && Math.abs(dot(t.n, nn)) > 0.99)) continue;
    // các đầu thanh cùng mặt phẳng tại nút vào chung một bản mã
    const P = hinhThanh(m), Pk = b.dau ? P.P2 : P.P1;
    const gay = m.rule === 'face' && !ngangT(m) && N.get(q).some((e) => e.m.rule === 'face' && !e.m.xa && !ngangT(e.m) && Math.abs(dot(e.m.e2, nn)) > 0.99 && Math.abs(dot(e.m.e2, nn)) < 1 - 1e-4);
    const cung = N.get(q).filter((e) => !isLeg(e.m) && !(gay && e.m !== m && ngangT(e.m)) && thr.get(`${e.m.id}/${e.k}`) !== 'same' && (m.rule === 'face' ? e.m.rule === 'face' && Math.abs(dot(e.m.e2, nn)) > (ngangT(e.m) || ngangT(m) ? 0.99 : 1 - 1e-4) : e.m.rule !== 'face' && dot(e.m.e2, nn) > 0.99) && (m.rule === 'face' || Math.abs(dot(sub((e.k ? hinhThanh(e.m).P2 : hinhThanh(e.m).P1), Pk), nn)) < 6e-3)).map((e) => e.m.id);
    if (m.rule !== 'face') for (const e of N.get(q)) if (vach(e.m) && !cung.includes(e.m.id) && thr.get(`${e.m.id}/${e.k}`) !== 'same' && haiPhia({ P: Pk, n: nn }, { P: e.k ? hinhThanh(e.m).P2 : hinhThanh(e.m).P1, n: e.m.e2 })) cung.push(e.m.id);
    tay.push({ nut: q, n: roundV(nn, 6), thanh: cung, buoc: true, tu: true }); n++;
    void k;
  }
  nx.bm_tay = tay; return n;
}
// Bu lông nối bản mã với thanh cánh / thanh chủ: đặt trên đường đinh, tránh cánh các thanh khác, cách nhau >= 3d
function buChu(nx, R, thr) {
  const { members, sections: lib } = nx, by = new Map(members.map((m) => [m.id, m])), tay = [...(nx.bm_tay || [])], loi = [];
  const N = new Map(); for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); if (!N.has(q)) N.set(q, []); N.get(q).push({ m, k }); });
  const K = new Map(members.map((m) => [m.id, khoiThanh(m, lib)])), daDat = new Map(), soi = taoSoi(members, lib, R.plates), thanBl = cacThan(soi, R.bolts.filter((b) => b.kind !== 'plate_leg'));
  for (const p of R.plates) {
    if (p.kind !== 'gusset' || p.chan || (p.be && p.be.phan === 'do') || (p.be && p.be.phan === 'thanh')) continue;
    const cu = tay.find((t) => t.nut === p.nut && Math.abs(dot(t.n, p.n)) > 0.99 && t.thanh.some((i) => p.members.includes(i)));
    if (cu && !cu.tu) continue;                    // bản mã người dùng đã sửa
    const quanh = N.get(p.nut).map((e) => e.m), d = p.d_max_mm, node = p.node, n = p.n;
    // thanh chủ: thanh cánh (bản mã trên thanh cánh) hoặc thanh có cánh song song áp sát bản mã
    const chu = [], ho = (k, max) => k > -LAN && k < max;      // khe giữa cánh và bản mã (khe thì có tấm đệm, lấn vào bản mã thì không được)
    if (p.on_leg) { let L = quaNut([...new Set(quanh.filter(isLeg))], p.nut); const phang = L.filter((l) => Math.abs(dot(axis(l), n)) < 0.02); if (phang.length) L = phang;      // thân cột đổi độ xiên tại nút: chỉ bắt vào đoạn áp phẳng với bản mã
      const b = Math.max(...L.map((l) => lib[l.section].b)); for (const l of L) chu.push({ m: l, kep: true, nho: b - lib[l.section].b >= 6 }); }      // cột đổi cỡ: ưu tiên đoạn thanh cánh lớn (bản mã áp sát), đoạn nhỏ có tấm đệm
    else for (const m of new Set(quanh)) {
      if (p.members.includes(m.id) && !N.get(p.nut).some((e) => e.m === m && thr.get(`${m.id}/${e.k}`) === 'same')) continue;
      const h = hinhThanh(m), dep = (v) => dot(sub(v, p.origin), n) * 1000, s = lib[m.section];
      if (Math.abs(dot(h.e2, n)) > 0.99) { const c0 = dep(m.p1d || m.p1) ; const o = dep(h.P1), a = Math.min(o, o + s.t * Math.sign(dot(h.e2, n))), b2 = a + s.t; void c0; 
        if (p.mat_cot) { if (ho(-b2, 6) || ho(a - p.t_mm, 6)) chu.push({ m, kep: false }); }
        else { const day = p.kep ? 0 : 0; if (ho(a - day, 6) && dot(h.e2, n) > 0) chu.push({ m, kep: false }); else if (ho(-b2, 6)) chu.push({ m, kep: true }); } }
      else if (Math.abs(dot(h.e1, n)) > 0.98 && m.rule === 'face') { const o = dep(add(h.P1, mul(h.e1, -m.g[0] / 1000))), a = Math.min(o, o + s.t * Math.sign(dot(h.e1, n))), b2 = a + s.t; if (ho(-b2, 8)) chu.push({ m, kep: true, dung: true }); else if (ho(a, 6)) chu.push({ m, kep: false, dung: true }); }
    }
    if (!chu.length) { loi.push(p); continue; }
    // chỗ bị che: cánh của các thanh cùng nút (chiếu lên mặt bản mã), trừ chính thanh chủ
    const q2 = (v) => [dot(sub(v, p.origin), p.a1) * 1000, dot(sub(v, p.origin), p.a2) * 1000];
    const che = [...new Set(quanh)].filter((m) => !isLeg(m)).map((m) => ({ id: m.id, D: K.get(m.id).filter((k) => k.V.some((v) => Math.abs(dot(sub(v, p.origin), n)) < 0.035)).map((k) => k.V.map(q2)) }));
    const buTay = R.bolts.filter((b) => b.kind === 'member' && dist(b.p, node) < 0.6 && Math.abs(dot(b.axis, n)) > 0.9 && Math.abs(dot(sub(b.p, p.origin), n)) < 0.06).map((b) => q2(b.p));
    const moc = `${p.nut}/${n.map((v) => (Math.abs(v) > 0.7 ? Math.sign(v) : 0)).join()}`, san = daDat.get(moc) || [], dat = [];
    const thongThoang = (c, id) => che.every((x) => x.id === id || x.D.every((D) => cachBao(c, D) > 0.95 * d));
    const can = p.on_leg ? Math.max(3, p.bolt_max) : 1;
    // trên thanh cánh: dùng lại bu lông của bản mã phía bên kia nếu có (một con xuyên cả hai bản mã)
    for (const s of []) if (dat.length < can && chu.some((c) => c.m.id === s.id)) { const c = q2(s.v3); if (thongThoang(c, s.id) && dat.every((x) => Math.hypot(x.c[0] - c[0], x.c[1] - c[1]) >= 3 * d) && buTay.every((x) => Math.hypot(x[0] - c[0], x[1] - c[1]) >= 2.5 * d)) dat.push({ c, id: s.id, v3: s.v3 }); }
    // bản mã vách: hình bản mã (bao bu lông đầu thanh + con này) không được đâm vào thép khác tại nút
    const vuong = (c, id) => { if (p.on_leg || p.mat_cot) return false; const r = 1.5 * d, Q = [...p.lo.filter((b) => b.canh === undefined).map((b) => [b.p[0] * 1000, b.p[1] * 1000]), ...dat.map((x) => x.c), c].flatMap(([x, y]) => Array.from({ length: 12 }, (_, i) => [(x + r * Math.cos(i * Math.PI / 6)) / 1000, (y + r * Math.sin(i * Math.PI / 6)) / 1000]));
      const B = khoiBanMa({ ...p, poly: hull(Q) }); return [...new Set(quanh)].some((m) => m.id !== id && !p.members.includes(m.id) && !chu.some((x) => x.m === m) && lunNhom(B, K.get(m.id), 5e-4)); };
    const cho = [];
    for (const { m, dung: dg, nho } of chu) {
      const h = hinhThanh(m), s = lib[m.section], dau = key(m.p1) === p.nut ? 0 : 1, sgn = dau ? -1 : 1, P0 = dau ? add(h.P2, m.poff2 || [0, 0, 0]) : add(h.P1, m.poff1 || [0, 0, 0]);
      let gd = P0; if (isLeg(m)) { const back = Math.abs(dot(m.e2, n)) >= Math.abs(dot(m.e1, n)) ? neg(m.e2) : neg(m.e1); gd = add(add(node, mul(back, lungC(m, lib) / 1000)), mul(Math.abs(dot(m.e2, n)) >= Math.abs(dot(m.e1, n)) ? m.e1 : m.e2, giuaC(m, lib) / 1000)); } else if (dg) gd = add(add(P0, mul(h.e1, -m.g[0] / 1000)), mul(h.e2, s.b / 2000));
      const gay = isLeg(m) && R.plates.some((o) => o !== p && o.kind === 'gusset' && !o.be && o.nut === p.nut && dot(o.n, n) > 0.9 && dot(o.n, n) < 0.9999) ? EDGE[d] : 0;      // nút gãy độ xiên: bu lông cách đường gãy đủ khoảng cách mép
      const tu = gay || isLeg(m) || key(m.p1) !== p.nut || true ? (thr.get(`${m.id}/${dau}`) === 'same' || isLeg(m) ? 0 : 1.5 * d) : 0;
      for (let x = Math.max(tu, p.on_leg ? gay : 1.5 * d); x <= 400; x += 5) cho.push({ x, nho: !!nho, id: m.id, v3: add(gd, mul(h.u, sgn * x / 1000)) });
      if (isLeg(m) && dist(dauVe(m, dau), node) > 0.05) for (let x = 5; x <= Math.min(400, dist(dauVe(m, dau), node) * 1000 - 60); x += 5) cho.push({ x, nho: !!nho, id: m.id, v3: add(gd, mul(h.u, -sgn * x / 1000)) });      // đoạn dưới kéo qua nút tới mối nối
    }
    cho.sort((a, b) => a.x - b.x || a.id - b.id);
    const dem = new Map(); for (const x of dat) dem.set(x.id, (dem.get(x.id) || 0) + 1);
    const du = () => (p.on_leg ? dat.length >= can : [...new Set(chu.map((c) => c.m.id))].every((i) => dem.get(i)));
    const ip = R.plates.indexOf(p), sanBm = [Math.min(0, dot(p.thick_dir, n) * p.t_mm), Math.max(0, dot(p.thick_dir, n) * p.t_mm)];
    // đầu / đai ốc không cấn thép quanh đó (tấm đệm và chính bản mã này sẽ dựng lại nên không tính)
    const thuBl = (x) => ({ id: x.id, p: sub(x.v3, mul(n, dot(sub(x.v3, p.origin), n))), axis: n, nut: n, d_mm: d });
    const thoang = (x) => !soi.thu(thuBl(x), { san: [sanBm], bo: (y) => y.dem || y.bm === ip, bl: thanBl });
    for (const x of [[true, false], [true, true], [false, false], [false, true]].flatMap(([soi, nho]) => cho.filter((y) => y.nho === nho).map((y) => ({ ...y, soi, goc: y })))) {
      if (du()) break;
      if (!p.on_leg && dem.get(x.id)) continue;
      const c = q2(x.v3);
      if (san.some((y) => dist(y.v3, x.v3) < 3 * d / 1000) || !(x.goc.tt ??= thongThoang(c, x.id)) || dat.some((y) => Math.hypot(y.c[0] - c[0], y.c[1] - c[1]) < (d === 16 ? 50 : d === 20 ? 60 : 70)) || buTay.some((y) => Math.hypot(y[0] - c[0], y[1] - c[1]) < 3 * d)) continue;
      if (vuong(c, x.id) || (x.soi && !thoang(x))) continue;
      dat.push({ c, id: x.id, v3: x.v3 }); dem.set(x.id, (dem.get(x.id) || 0) + 1);
    }
    if (!dat.length) { loi.push(p); continue; }
    thanBl.push(...cacThan(soi, dat.map(thuBl)));                                              // bản mã sau né bu lông vừa đặt
    if (p.on_leg) daDat.set(moc, [...san, ...dat.filter((x) => !san.some((y) => dist(x.v3, y.v3) < 1e-3))]);
    const t = { ...(cu || { nut: p.nut, n: p.n, thanh: p.members }), tu: true, buoc: !!(cu && cu.buoc), kep: !p.on_leg && chu.some((c) => c.kep) && !chu.some((c) => !c.kep), bu: dat.map((x) => ({ v: roundV(sub(x.v3, node), 6), d, id: x.id })) };
    if (cu) tay[tay.indexOf(cu)] = t; else tay.push(t);
  }
  nx.bm_tay = tay; void by; return loi;
}
// khoảng cách từ điểm tới bao lồi của các điểm (âm nếu nằm trong) - đủ dùng cho hình chiếu cánh thép
function cachBao(c, D) {
  let m = -Infinity;
  for (let a = 0; a < 36; a++) { const t = a * Math.PI / 18, x = Math.cos(t), y = Math.sin(t); m = Math.max(m, c[0] * x + c[1] * y - Math.max(...D.map((q) => q[0] * x + q[1] * y))); }
  return m;
}

// Hai chuỗi cùng chạy liền qua một nút mà đâm nhau (cùng lớp), hoặc chuỗi đâm thanh cánh: giữ chuỗi thanh lớn, ngắt chuỗi nhỏ tại nút
function ngatChuoi(members, lib, thr) {
  const N = new Map(); let n = 0;
  for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); if (!N.has(q)) N.set(q, []); N.get(q).push({ m, k }); });
  for (const [q, E] of N) {
    const T = E.filter((e) => thr.get(`${e.m.id}/${e.k}`) === 'same'); if (!T.length) continue;
    const p = q.split(',').map(Number), ngan = (e) => { const x = { ...e.m }, P = dauVe(x, e.k), Q = dauVe(x, 1 - e.k); if (dist(P, Q) > 0.3) { datDau(x, 1 - e.k, add(P, mul(unit(sub(Q, P)), 0.3))); } x[`chamfer${2 - e.k}`] = false; return khoiThanh(x, lib); };
    const huong = (e) => { const a = axis(e.m); return a.map((v) => v * (Math.abs(a[2]) > 1e-3 ? Math.sign(a[2]) : 1)); }, nhom = [];
    for (const e of T) { const g = nhom.find((c) => c[0].m.section === e.m.section && Math.abs(Math.abs(dot(huong(c[0]), huong(e))) - 1) < 1e-4); g ? g.push(e) : nhom.push([e]); }
    nhom.sort((a, b) => lib[b[0].m.section].b - lib[a[0].m.section].b || lib[b[0].m.section].t - lib[a[0].m.section].t || Math.abs(huong(b[0])[2]) - Math.abs(huong(a[0])[2]) || a[0].m.id - b[0].m.id);
    const giu = E.filter((e) => isLeg(e.m)).map(ngan);
    for (const g of nhom) {
      const K = g.map(ngan);
      if (giu.some((a) => K.some((b) => lunNhom(a, b, 1.5e-3)))) { for (const e of g) { const v = [...(e.m.ngat || [false, false])]; v[e.k] = true; e.m.ngat = v; e.m.tu_go = true; } n++; } else giu.push(...K);
    }
    void p;
  }
  return n;
}

// Gỡ lại từ đầu: thanh app đã tự chỉnh mà người dùng chưa sửa gì thêm được trả về như trước khi gỡ, nên bấm nhiều lần vẫn ra một kết quả
const BO_QUA = new Set(['poff1', 'poff2', 'go_truoc', 'go_sau', 'de_tay']);
const chup = (m) => JSON.stringify(Object.keys(m).filter((k) => !BO_QUA.has(k) && m[k] !== undefined).sort().map((k) => [k, m[k]]));
const bam = (s) => { let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; } return `${a >>> 0}.${b >>> 0}`; };
function traLai(nx) {
  for (const m of nx.members) {
    if (!m.go_truoc) continue;
    if (bam(chup(m)) === m.go_sau) { const { bo, cu } = m.go_truoc; for (const k of bo) delete m[k]; Object.assign(m, structuredClone(cu)); }
    delete m.go_truoc; delete m.go_sau;
  }
  if (nx.bm_tay) nx.bm_tay = nx.bm_tay.filter((t) => !t.tu);
}
function ghiLai(m, truoc) {                        // chỉ giữ các mục đã đổi cho file gọn
  const cu = {}, bo = [];
  for (const k of Object.keys(m)) if (!BO_QUA.has(k) && !(k in truoc) && m[k] !== undefined) bo.push(k);
  for (const k of Object.keys(truoc)) if (!BO_QUA.has(k) && JSON.stringify(truoc[k]) !== JSON.stringify(m[k])) cu[k] = truoc[k];
  if (bo.length || Object.keys(cu).length) { m.go_truoc = { bo, cu }; m.go_sau = bam(chup(m)); }
}

// Người dùng chốt: 4 mặt cột phải giống nhau, chỉ khác ở chỗ lắp xà. Bu lông bản mã được đặt lần lượt từng mặt, mặt sau né mặt trước nên có thể lệch nhau:
// lấy trọn bộ bản mã của MỘT góc cột rồi xoay sang các góc còn lại, chọn góc mẫu ít vướng nhất. Bản mã bắt xà, bản mã người dùng đã sửa: không động vào.
function deuBanMa(nx, R0, tinh) {
  const { members, sections: lib } = nx, quay = (p, j = 1) => { for (let i = 0; i < j; i++) p = [-p[1], p[0], p[2]]; return p; }, by = new Map(members.map((m) => [m.id, m])), anh = new Map();
  for (const m of members) { if (m.xa) continue; const a = quay(m.p1), b = quay(m.p2), o = members.find((x) => !x.xa && isLeg(x) === isLeg(m) && ((dist(x.p1, a) < 4e-3 && dist(x.p2, b) < 4e-3) || (dist(x.p2, a) < 4e-3 && dist(x.p1, b) < 4e-3))); if (o) anh.set(m.id, o.id); }
  const xoayId = (i, j) => { for (let n = 0; n < j; n++) i = anh.get(i); return i; }, goc4 = (p) => Math.floor(((Math.atan2(p[1], p[0]) + 2 * Math.PI + 1e-3) % (2 * Math.PI)) / (Math.PI / 2));
  const muc = (p) => (nx.bm_tay || []).find((t) => !t.canh2 && t.nut === p.nut && Math.abs(dot(t.n, p.n)) > 0.99 && t.thanh.some((i) => p.members.includes(i)));
  const P = R0.plates.filter((p) => p.kind === 'gusset' && p.mat_cot && !p.be && !p.members.some((i) => by.get(i).xa) && !(muc(p) && !muc(p).tu)), sau = new Map(), co = new Set();
  for (const p of P) { const M = p.members.map((i) => anh.get(i)).sort((a, b) => a - b).join(), nd = quay(p.node), o = P.find((x) => x.members.join() === M && dist(x.node, nd) < 5e-3); if (o && o !== p) { sau.set(p, o); co.add(o); } }
  const vong = [], xong = new Set();
  for (const p of [...P.filter((x) => !co.has(x)), ...P]) { if (xong.has(p) || !sau.has(p)) continue; const c = []; for (let x = p; x && !xong.has(x); x = sau.get(x)) { xong.add(x); c.push(x); }
    if (c.length < 2) continue; const r = Math.hypot(p.node[0], p.node[1]), g = (q) => { let v = q; for (let j = 0; j < 4; j++) { if (goc4(v) === 0) return v; v = quay(v); } return v; }, n0 = g(p.node); let v = vong.find((x) => dist(x.n0, n0) < 6e-3); void r;
    if (!v) vong.push(v = { n0, C: [] }); v.C.push(c); }
  if (!vong.length) return R0;
  const tay0 = nx.bm_tay || [], bo = new Set(vong.flatMap((v) => v.C.flat()).map(muc).filter(Boolean)), mucCu = new Map(vong.flatMap((v) => v.C.flat()).map((p) => [p, muc(p)]));
  const theo = (v, mau) => v.C.flatMap((c) => { const s = c.find((p) => goc4(p.node) === mau) || c[0], t = mucCu.get(s), i = c.indexOf(s); if (!t) return [];
    return c.map((p, k) => { const j = (k - i + 4) % 4, lui = k < i ? i - k : 0; if (!j) return t;      // k < i: xoay ngược = xoay tiếp cho đủ vòng, thanh tra ngược theo bảng ảnh
      const id = (x) => (lui ? [...anh.keys()].find((y) => xoayId(y, lui) === x) : xoayId(x, j));
      return { ...t, nut: p.nut, n: p.n, thanh: p.members, ...(t.bu ? { bu: t.bu.map((b) => ({ ...b, v: roundV(quay(b.v, j), 6), ...(b.id === undefined ? {} : { id: id(b.id) }) })) } : {}) }; }); });
  const khac = tay0.filter((t) => !bo.has(t)), gia = (R) => { const D = [...canBuLong(members, lib, R.plates, R.bolts), ...kiemHet(members, lib, R.plates)].map((x) => x.p), lop = lopBuLong(members, lib, R.plates, R.bolts); R.bolts.forEach((b, i) => { if (b.kind !== 'cross' && lop[i] < 2) D.push(b.p); });
    return vong.map((v) => D.filter((p) => { const a = [...p]; return [0, 1, 2, 3].some((j) => dist(quay(a, j), v.n0) < 0.5); }).length); };
  const T = [0, 1, 2, 3].map((mau) => { nx.bm_tay = [...khac, ...vong.flatMap((v) => theo(v, mau))]; return gia(tinh()); });
  nx.bm_tay = [...khac, ...vong.flatMap((v, i) => { const g = T.map((t) => t[i]); return theo(v, g.indexOf(Math.min(...g))); })];
  return tinh();
}
// Đặt bản mã phẳng lên cánh còn lại của các đầu thanh E = [{m, k}] (cùng mặt): tìm chỗ bu lông gần đầu thanh nhất mà đủ khoảng cách mép, không cấn thép.
// Trả về mục bm_tay (cờ `can` = số chỗ còn vướng ở phương án tốt nhất) hoặc null.
export function datCanh2(members, lib, plates, bolts, E) {
  const node = E[0].k ? E[0].m.p2 : E[0].m.p1, F = E.map(({ m, k }) => ({ m, k, f: matCanh2(m, k, lib) })), t_mm = [6, 8, 10, 12].find((t) => t >= Math.min(...E.map(({ m }) => lib[m.section].t))) || 12;
  const gan = members.filter((o) => khoiThanh(o, lib).some((g) => [0, 1, 2].every((i) => g.lo[i] < node[i] + 0.7 && g.hi[i] > node[i] - 0.7))), PL = plates.filter((p) => dist(p.node, node) < 1.2), chiso = new Map(plates.map((p, i) => [i, PL.indexOf(p)])), BL = bolts.filter((b) => dist(b.p, node) < 0.7).map((b) => (b.bm === undefined ? b : { ...b, bm: chiso.get(b.bm) }));
  const dem = (P, B) => canBuLong(gan, lib, P, B).length + kiemHet(gan, lib, P).length, d0 = dem(PL, BL); let tot = null;
  const co = (m) => { const d = m.bolt ? m.bolt.d_mm : 16; return lib[m.section].b / 2 < EDGE[d] ? 16 : d; };
  for (let x = 0; x <= 200; x += BUOC) {
    const bu = []; let duoc = true;
    for (const { m, k, f } of F) { const d = co(m), n = Math.max(1, m.bolt ? m.bolt.count : 1);
      for (let i = 0; i < n; i++) { const doc = kcDau(m.type, d) + x + i * kcBu(d), xx = k ? f.L - doc : doc;
        if (doc > f.L / 2 || mepCanh2(m, k, lib, doc, 0) < EDGE[d] || (m.bends || []).some((b) => xx > b.x0 - b.ramp - 30 && xx < b.x1 + b.ramp + 30)) duoc = false;
        bu.push({ v: roundV(sub(diemCanh2(f, doc), node), 6), d, id: m.id }); } }
    if (!duoc) continue;
    const t = { nut: key(node), n: roundV(F[0].f.n, 6), thanh: F.map((e) => e.m.id), t_mm, canh2: true, buoc: true, bu }, R = banMa(F.map((e) => ({ ...e.m, bolt: null, bl_tay: undefined })), lib, [t], { sat: true, dem: false, giuDich: true }), p = R.plates.find((q) => q.canh2); if (!p) continue;
    const can = dem([...PL, p], [...BL, ...R.bolts.map((b) => ({ ...b, bm: PL.length }))]) - d0;
    if (!tot || can < tot.can) tot = { t, can }; if (can <= 0) break;
  }
  return tot && { ...tot.t, can: Math.max(0, tot.can) };
}
// Mũi xà chưa nối hai mặt bên: bản mã nằm ngang trên cánh ngang của các thanh biên (người dùng chốt)
function muiXa(nx, R) {
  const { members, sections: lib } = nx; let n = 0;
  for (const h of muiHo(members, lib, R.plates, R.bolts)) {
    if ((nx.bm_tay || []).some((t) => t.canh2 && t.nut === h.nut)) continue;
    let tot = null;
    for (const e of h.dau) { const E = cungMat2(members, lib, e.m, e.k).filter((o) => o.m.xa); if (Math.abs(dot(matCanh2(e.m, e.k, lib).n, [0, 0, 1])) < 0.99 || !E.some((o) => Math.abs(dot(o.m.e2, e.m.e2)) < 0.99)) continue;
      const t = datCanh2(members, lib, R.plates, R.bolts, E); if (t && !t.can) { tot = t; break; } }
    if (!tot) continue;
    const { can, ...t } = tot; nx.bm_tay = [...(nx.bm_tay || []), { ...t, tu: true }]; n++;
  }
  return n;
}
// Thanh cánh đã dời ra ngoài: đầu thanh mặt cột tại nút đó ra theo đúng khoảng dời (m.ra = mm đã kéo mỗi đầu)
function raTheo(members, lib) {
  const N = new Map(); for (const l of members) if (isLeg(l)) for (const p of [l.p1, l.p2]) { const q = key(p); N.set(q, Math.min(N.get(q) ?? 1e9, -giuaC(l, lib))); }
  for (const m of members) { if (m.rule !== 'face' || m.xa) continue; const cu = m.ra || [0, 0], moi = [0, 0];
    [m.p1, m.p2].forEach((p, k) => { const y = N.get(key(p)); if (y && !(m.bl_tay && m.bl_tay[k])) { const u = axis(m), w = Math.hypot(u[0], u[1]); moi[k] = w > 0.15 ? round(Math.min(y / w, 90), 2) : 0; } });
    for (const k of [0, 1]) if (Math.abs(moi[k] - cu[k]) > 0.05) { const P = dauVe(m, k); datDau(m, k, add(P, mul(unit(sub(P, dauVe(m, 1 - k))), (moi[k] - cu[k]) / 1000))); }
    if (moi[0] || moi[1]) m.ra = moi; else delete m.ra; }
}
export function goCham(nx) {
  traLai(nx); const truoc = new Map(nx.members.map((m) => [m, structuredClone(m)]));
  const { members, sections: lib } = nx, tk = { lui: 0, vat: 0, ep: 0, khong: [] }; let thr = noiThang(members); const chain = chuoi(members, thr);
  boNoi(members); phangTrong(members, lib); tinhLaiDoDich(members, lib); raTheo(members, lib); const noi = datNoi(members, lib, banMa(members, lib, nx.bm_tay, { dem: false }).plates); tk.noi = noi.n; tk.noiLoi = noi.loi.map((c) => c.nut);
  tk.xa = xaMat(members, lib);
  tk.ep = epSat(members, lib, chain);
  luiChan(members, lib, datDau); nx.go_cham = true;
  const tua = vachTua(members, lib, chain, thr); tk.lat = tua.nLat; tk.tua = tua.nDat;
  tk.ngat = ngatChuoi(members, lib, thr); thr = noiThang(members);
  let tinh = () => { R = banMa(members, lib, nx.bm_tay, { sat: true, dem }); }, R, dem = false; tinh();
  const nut = new Map(), by = new Map(members.map((m) => [m.id, m]));
  for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); if (!nut.has(q)) nut.set(q, { p, E: [] }); nut.get(q).E.push({ m, k }); });
  const lui = new Map();                          // 'id/k' -> mm đã lùi
  const bac = (e) => (isLeg(e.m) ? 0 : thr.get(`${e.m.id}/${e.k}`) === 'same' ? 1 : vach(e.m) ? 3 : 2);

  const khoa = new Set();                         // đầu thanh ngang đang đỡ thanh vách tại giao chữ X: đứng yên, chỉ dời bu lông
  const dat = new Map();                          // đầu thanh vách đã bắt thẳng vào cánh thanh đỡ -> mm đã dời
  const cua3 = (m, o) => (tua.cua.get(m.id) || []).includes(o) && Math.abs(dot(o.e2, m.nmat)) > 5e-3;
  const mot = (nhom, dungBm) => {
    const danh = (m, k) => { if (isLeg(m)) for (const q of k) q.canhCot = true; return k; };
    const K = new Map(members.map((m) => [m.id, danh(m, khoiThanh(m, lib))])), tuaDo = nhom === 3 ? new Map([...tua.doTua.keys()].filter((i) => { const x = by.get(i); return Math.abs(x.e2[2]) > 5e-3 || (x.xa && Math.abs(axis(x)[2]) > 5e-3); }).map((i) => [i, K.get(i).slice(0, 1)])) : new Map(), BM = dungBm ? R.plates.filter((p) => p.kind === 'gusset').map((p) => ({ p, k: khoiBanMa(p) })) : [];
    for (const { p, E } of nut.values()) {
      const ds = E.filter((e) => bac(e) === nhom && !khoa.has(`${e.m.id}/${e.k}`) && !(e.m.bl_tay && e.m.bl_tay[e.k]) && !dat.has(`${e.m.id}/${e.k}`));
      if (!ds.length) continue;
      const chua = new Set(E.filter((e) => bac(e) >= nhom && !(nhom === 3 && dat.has(`${e.m.id}/${e.k}`)) && !(e.m.bl_tay && e.m.bl_tay[e.k])).map((e) => e.m.id));
      const gan = members.filter((m) => { const k = K.get(m.id); return k.some((q) => [0, 1, 2].every((i) => q.lo[i] < p[i] + 1.2 && q.hi[i] > p[i] - 1.2)); });
      ds.forEach((e) => { const d = sub(e.k ? e.m.p1 : e.m.p2, p); e.h = huongChuan(p, unit(d)); e.s = lib[e.m.section]; });
      ds.sort((a, b) => b.s.b - a.s.b || b.s.t - a.s.t || Math.abs(a.h[2]) - Math.abs(b.h[2]) || a.h[0] - b.h[0] || a.h[1] - b.h[1] || a.h[2] - b.h[2]);
      // góc cột: thanh hai mặt kề nhau chia đều tại đường chéo góc, để 4 mặt cắt giống nhau
      const trucMatCot = (m) => (Math.abs(m.e2[0]) > Math.abs(m.e2[1]) ? 0 : 1), coMat = new Set(E.filter((e) => e.m.rule === 'face' && !e.m.xa).map((e) => trucMatCot(e.m)));
      const goc = nhom === 2 && coMat.size === 2 && E.some((e) => isLeg(e.m));
      for (const { m, k, s } of ds) {
        const a0 = trucMatCot(m), quaCheo = (K) => goc && !m.xa && K.some((q) => q.V.some((v) => (v[a0] * Math.sign(p[a0]) - Math.abs(p[a0])) - (v[1 - a0] * Math.sign(p[1 - a0]) - Math.abs(p[1 - a0])) < 0.0025));
        const can = gan.filter((o) => o.id !== m.id && !chua.has(o.id)).flatMap((o) => (matVach(m) && (!m.nmat || cua3(m, o)) && tuaDo.get(o.id)) || K.get(o.id));     // cánh thanh đỡ sẽ bẻ nằm ngang nên không tính
        for (const b of BM) if (!b.p.members.includes(m.id) && dist(b.p.origin, p) < 1.5) can.push(...b.k);
        chua.delete(m.id);
        const P0 = dauVe(m, k), Q = dauVe(m, 1 - k), dv = unit(sub(Q, P0)), L = dist(P0, Q) * 1000, max = Math.min(TOI_DA, L * 0.4);
        const thu = (lu, vat) => {                 // nửa thanh phía nút này, đầu lùi lu mm
          const q = { ...m }; datDau(q, k, add(P0, mul(dv, lu / 1000))); datDau(q, 1 - k, add(P0, mul(dv, L / 2000 + 0.05)));
          q[`chamfer${2 - k}`] = false; delete q[`cut${2 - k}`]; if (vat !== undefined) q[`cut${k + 1}`] = vat;
          const Kq = khoiThanh(q, lib); return !quaCheo(Kq) && !lunCo(Kq, can);
        };
        const cu = vatCua(m, k, s), cm = Math.floor((s.b - s.t - s.r1) / 5) * 5, duocVat = !(m.vat_tay && m.vat_tay[k] === false) && !m[`cut${k + 1}`];
        const tim = (vat) => { for (let x = 0; x <= max; x += BUOC) if (thu(x, vat)) return x ? (thu(Math.max(0, x - HO), vat) ? x : x + HO) : 0; return null; };
        let x = tim(), vat;
        if (x !== 0 && duocVat && !cu) {
          const y = tim({ flange: 'out', a: cm, b: cm });
          if (y !== null && (x === null || y + GIA_VAT < x)) { x = y; for (let c = 10; c <= cm; c += 5) if (thu(Math.max(0, x - (x ? HO : 0)), { flange: 'out', a: c, b: c })) { vat = { flange: 'out', a: c, b: c, tu: true }; break; } vat ??= { flange: 'out', a: cm, b: cm, tu: true }; }
        }
        if (x === null) { tk.khong.push(`${m.id}/${k + 1}`); K.set(m.id, khoiThanh(m, lib)); continue; }
        if (x) { datDau(m, k, add(P0, mul(dv, x / 1000))); lui.set(`${m.id}/${k}`, (lui.get(`${m.id}/${k}`) || 0) + x); }
        if (vat) { m[`cut${k + 1}`] = vat; tk.vat++; }
        if (x || vat) { m.tu_go = true; K.set(m.id, khoiThanh(m, lib)); }
      }
    }
  };
  const lunCo = (A, B) => { for (const b of B) for (const a of A) if (lunNhom([a], [b], b.canhCot ? EP_CANH : EPS)) return true; return false; };
  tk.bm = 0;
  // bu lông thanh trong rơi đúng mép cánh thanh cánh: lùi thêm đầu thanh để bu lông nằm hẳn ngoài mép
  const tranhMep = () => {
    const B = new Map(); for (const b of R.bolts) if (b.kind === 'member' && by.get(b.id).rule === 'face' && !by.get(b.id).xa) { const q = `${b.id}/${b.dau}`; B.has(q) ? B.get(q).push(b) : B.set(q, [b]); }
    for (const [q, L] of B) {
      const m = by.get(L[0].id), k = L[0].dau, node = k ? m.p2 : m.p1; if (m.bl_tay && m.bl_tay[k]) continue;
      const lg = quaNut(members.filter((l) => isLeg(l) && (key(l.p1) === key(node) || key(l.p2) === key(node))), key(node)); if (!lg.length) continue;
      const P0 = dauVe(m, k), dv = unit(sub(dauVe(m, 1 - k), P0)), d = L[0].d_mm;
      const xau = (x) => L.some((b) => { const p = add(b.p, mul(dv, x / 1000)), l = lg.find((o) => p[2] >= khoangZ(o)[0] && p[2] <= khoangZ(o)[1]); if (!l) return false;
        const u = axis(l), di = Math.abs(dot(l.e2, m.e2)) >= Math.abs(dot(l.e1, m.e2)) ? l.e1 : l.e2, v = sub(p, node), c = dot(sub(v, mul(u, dot(v, u))), di) * 1000 - mepC(l, lib); return c > -0.75 * d && c < 0.75 * d; });
      if (!xau(0)) continue;
      for (let x = BUOC; x <= 60; x += BUOC) if (!xau(x)) { datDau(m, k, add(P0, mul(dv, x / 1000))); m.tu_go = true; lui.set(q, (lui.get(q) || 0) + x); tk.mep = (tk.mep || 0) + 1; break; }
    }
  };
  // đầu bu lông / đai ốc cấn thép hoặc cấn bu lông khác: lùi thêm đầu thanh (bu lông đi theo) tới chỗ thoáng đầu tiên
  const tranhBu = (chiBl = false) => {               // chiBl: đầu thanh đứng yên, chỉ dời bu lông
    const soi = taoSoi(members, lib, R.plates), T = new Map(cacThan(soi, R.bolts.filter((b) => chiBl || b.kind !== 'plate_leg')).map((t) => [t.b, t])), dau = new Map();
    for (const b of R.bolts) if (b.kind === 'member' && T.has(b)) { const q = `${b.id}/${b.dau}`; dau.has(q) ? dau.get(q).push(b) : dau.set(q, [b]); }
    const E = [...dau].map(([q, L]) => ({ q, L, m: by.get(L[0].id), k: L[0].dau })).filter((e) => !dat.has(e.q) && thr.get(e.q) !== 'same' && !(e.m.bl_tay && e.m.bl_tay[e.k]));
    E.sort((a, b) => lib[a.m.section].b - lib[b.m.section].b || b.m.id - a.m.id);      // thanh nhỏ nhường trước
    for (const { q, L, m, k } of E) {
      const P0 = dauVe(m, k), dv = unit(sub(dauVe(m, 1 - k), P0)), node = key(k ? m.p2 : m.p1), minh = new Set(R.plates.map((p, i) => (p.nut === node && p.members.includes(m.id) ? i : -1)));
      const san = L.map((b) => { const r = T.get(b).r, S = [...r.khoi].filter((x) => x.id === m.id || minh.has(x.bm)); return S.length ? [[r.lo, r.hi]] : null; });
      const kn = L.map((b, i) => { if (!san[i]) return null;      // lớp của chính thanh + bản mã của nó đi theo; các lớp khác (thanh cánh...) tính lại tại chỗ mới
        const chi = soi.gan(b.p).filter((x) => x.id === m.id || (x.bm !== undefined && minh.has(x.bm))), r = soi.kepTu(b, chi); return r ? [[r.lo, r.hi]] : san[i]; });
      const can = L.map((b) => { const S = [...T.get(b).r.khoi]; return S.some((x) => x.bm !== undefined) ? undefined : new Set(S.map((x) => x.id).filter((i) => i !== m.id)); });      // bắt thẳng vào thanh khác
      const bl = [...T.values()].filter((t) => !L.includes(t.b) && dist(t.b.p, L[0].p) < 0.5);
      const xau = (x) => L.reduce((s, b, i) => s + (kn[i] ? soi.thu({ ...b, p: add(b.p, mul(dv, x / 1000)) }, { san: kn[i], can: can[i] && can[i].size ? can[i] : undefined, bo: (y) => y.dem || (y.bm !== undefined && minh.has(y.bm)), bl }) : 0), 0);
      const x0 = xau(0); if (!x0) continue;
      // thanh khác đang bắt lên đầu thanh này: không lùi quá bu lông đó
      const giu = Math.min(...[...T.values()].filter((t) => t.b.id !== m.id && t.b.kind === 'member' && vach(by.get(t.b.id)) && ![...t.r.khoi].some((y) => y.bm !== undefined) && dist(t.b.p, P0) < 0.5 && [...t.r.khoi].some((y) => y.id === m.id)).map((t) => dot(sub(t.b.p, P0), dv) * 1000 - EDGE[t.b.d_mm]), LUI_BU, m.length * 150);
      let tot = null; if (!chiBl && !khoa.has(q)) for (let x = BUOC; x <= giu; x += BUOC) { const v = xau(x); if (!v) { tot = x; break; } }
      let giuDau = false;
      if (tot === null) { for (let x = BUOC; x <= Math.min(LUI_BU, m.length * 150); x += BUOC) if (!xau(x)) { tot = x; giuDau = true; break; } }      // đầu thanh phải giữ chỗ cho thanh khác: chỉ dời bu lông
      if (tot === null) continue;
      if (giuDau) { m.bl_lui = [luiBl(m, 0), luiBl(m, 1)]; m.bl_lui[k] += tot; tk.dich = (tk.dich || 0) + 1; }
      else { datDau(m, k, add(P0, mul(dv, tot / 1000))); lui.set(q, (lui.get(q) || 0) + tot); }
      m.tu_go = true; tk.bu = (tk.bu || 0) + 1;
      for (const b of L) { const t = T.get(b), v = mul(dv, tot / 1000), D = (o) => ({ ...o, V: o.V.map((p) => add(p, v)), lo: add(o.lo, v), hi: add(o.hi, v) }); T.set(b, { ...t, b: { ...b, p: add(b.p, v) }, dau: D(t.dau), oc: D(t.oc) }); }
    }
  };
  // 4 mặt giống nhau: số đo đường tim lệch nhau ~0,5 mm nên bước 5 mm có thể ra khác nhau -> lấy theo đầu lùi nhiều nhất trong nhóm
  const nhom4 = [];
  { const quay = (p) => [-p[1], p[0], p[2]], F = members.filter((m) => m.rule === 'face' && !m.xa), da = new Set();
    const tim4 = (a, b) => { for (const x of F) for (const k of [0, 1]) if (dist(k ? x.p2 : x.p1, a) < 3e-3 && dist(k ? x.p1 : x.p2, b) < 3e-3) return { m: x, k }; return null; };
    for (const m of F) for (const k of [0, 1]) { if (da.has(`${m.id}/${k}`)) continue;
      const g = [{ m, k }]; let a = k ? m.p2 : m.p1, b = k ? m.p1 : m.p2;
      for (let i = 0; i < 3; i++) { a = quay(a); b = quay(b); const e = tim4(a, b); if (!e || e.m.section !== m.section || e.m.variant !== m.variant) break; g.push(e); }
      if (g.length === 4) { g.forEach((e) => da.add(`${e.m.id}/${e.k}`)); if (!g.some((e) => e.m.bl_tay && e.m.bl_tay[e.k])) nhom4.push(g); } } }
  const deu4 = () => { for (const g of nhom4) { const y = Math.max(...g.map((e) => luiBl(e.m, e.k))); if (y) for (const e of g) if (luiBl(e.m, e.k) !== y) { e.m.bl_lui = [luiBl(e.m, 0), luiBl(e.m, 1)]; e.m.bl_lui[e.k] = y; e.m.tu_go = true; }
    const x = g.map((e) => lui.get(`${e.m.id}/${e.k}`) || 0), l = Math.max(...x);
    g.forEach((e, i) => { if (l - x[i] < 1e-6) return; const P = dauVe(e.m, e.k); datDau(e.m, e.k, add(P, mul(unit(sub(dauVe(e.m, 1 - e.k), P)), (l - x[i]) / 1000))); e.m.tu_go = true; lui.set(`${e.m.id}/${e.k}`, l); }); } };
  // thanh ngang tại giao chữ X: chừa chỗ cho bu lông bản mã giữa trước khi thanh vách tựa lên (N122: đầu thanh cách tâm 160)
  const chuaGiua = () => { const X = new Set(R.plates.filter((p) => p.giua_x).map((p) => p.nut));
    for (const m of members) if (m.rule === 'face' && !m.x_pair && Math.abs(axis(m)[2]) < 0.05) for (const k of [0, 1]) { const nd = k ? m.p2 : m.p1; if (!X.has(key(nd)) || thr.get(`${m.id}/${k}`) === 'same' || (m.bl_tay && m.bl_tay[k])) continue;
      const P0 = dauVe(m, k), dv = unit(sub(dauVe(m, 1 - k), P0)), x = GIUA_X - dot(sub(P0, nd), dv) * 1000; if (x < 1) continue; datDau(m, k, add(P0, mul(dv, x / 1000))); m.tu_go = true; lui.set(`${m.id}/${k}`, (lui.get(`${m.id}/${k}`) || 0) + x); }
    deu4(); for (const m of members) if (m.rule === 'face' && !m.x_pair) for (const k of [0, 1]) if (X.has(key(k ? m.p2 : m.p1)) && thr.get(`${m.id}/${k}`) !== 'same' && nut.get(key(k ? m.p2 : m.p1)).E.some((e) => vach(e.m))) khoa.add(`${m.id}/${k}`); };
  for (let v = 0; v < 3; v++) {
    if (v) { tranhMep(); deu4(); tinh(); tranhBu(); deu4(); tinh(); }
    mot(2, v > 0); deu4(); tinh(); tk.bm += themBanMa(nx, R, thr, !v); tinh(); buChu(nx, R, thr); tinh();
    if (!v) { chuaGiua(); tinh(); tk.dat = tuaCanh(nx, thr, tua.cua, R, dat); tinh(); }
    mot(3, true); tinh(); tk.bm += themBanMa(nx, R, thr); tinh(); tk.loi = buChu(nx, R, thr); tinh();
  }
  // bản mã app thêm mà không có thanh nào để bắt vào, hoặc đâm sâu vào thép khác: bỏ, ghi lại nút cần làm tay
  tk.tay = [];
  const bo = (P) => { for (const p of P) { const t = nx.bm_tay.find((x) => x.tu && x.nut === p.nut && Math.abs(dot(x.n, p.n)) > 0.99 && x.thanh.some((i) => p.members.includes(i))); if (t) { nx.bm_tay = nx.bm_tay.filter((x) => x !== t); tk.tay.push({ nut: p.nut, thanh: p.members }); } } if (P.length) tinh(); };
  // bản mã của một thanh vách không có chỗ bắt hoặc vướng thép: lùi thêm đầu thanh dọc trục tới khi đặt được
  const chamBm = (p, PL = R.plates) => { const K = khoiBanMa(p), cua = new Set([...p.members, ...(p.bu || []).map((b) => b.id)]), gan = (k) => K.some((q) => [0, 1, 2].every((i) => q.lo[i] <= k.hi[i] && q.hi[i] >= k.lo[i]));
    return members.some((m) => { let k = khoiThanh(m, lib); if (cua.has(m.id) && seBe(m, p)) k = k.slice(0, 1); return k.some(gan) && lunNhom(K, k, (cua.has(m.id) ? EP_SAT : 0.5) / 1000); }) || PL.some((o) => o !== p && o.kind === 'gusset' && dist(o.node, p.node) < 1.5 && lunNhom(K, khoiBanMa(o), 5e-4)); };
  let doi = false;
  for (const p0 of R.plates.filter((p) => p.tu && !p.mat_cot && p.members.length === 1 && vach(by.get(p.members[0])) && (!p.bu.length || chamBm(p)))) {
    const m = by.get(p0.members[0]), k = key(m.p1) === p0.nut ? 0 : 1; if (m.bl_tay && m.bl_tay[k]) continue;
    // chỉ tính lại quanh nút này cho nhanh
    const P0 = dauVe(m, k), dv = unit(sub(dauVe(m, 1 - k), P0)), gan = members.filter((o) => khoiThanh(o, lib).some((g) => [0, 1, 2].every((i) => g.lo[i] < p0.node[i] + 0.6 && g.hi[i] > p0.node[i] - 0.6)));
    const con = { members: gan, sections: lib, bm_tay: nx.bm_tay.filter((t) => t.nut === p0.nut) }; let ok = false;
    for (let x = 0; x <= Math.min(300, m.length * 300); x += 25) {
      datDau(m, k, add(P0, mul(dv, x / 1000)));
      const tay0 = con.bm_tay; let Rc = banMa(gan, lib, con.bm_tay, { sat: true, dem: false }); buChu(con, Rc, thr); Rc = banMa(gan, lib, con.bm_tay, { sat: true, dem: false });
      const p = Rc.plates.find((q) => q.nut === p0.nut && q.members.includes(m.id) && !q.mat_cot);
      if (p && p.bu.length && !chamBm(p, Rc.plates)) { ok = true; if (x) lui.set(`${m.id}/${k}`, (lui.get(`${m.id}/${k}`) || 0) + x); break; }
      con.bm_tay = tay0;
    }
    if (!ok) datDau(m, k, P0); else { nx.bm_tay = [...nx.bm_tay.filter((t) => t.nut !== p0.nut), ...con.bm_tay]; doi = true; }
  }
  if (doi) tinh();
  if (themBanMa(nx, R, thr, true)) tinh();      // đầu thanh vừa lùi khỏi mép thanh cánh: cần bản mã
  tk.loi = buChu(nx, R, thr); tinh();
  bo(tk.loi.filter((p) => !p.on_leg && p.members.length < 2));
  bo([...new Set(kiemHet(members, lib, R.plates).filter((x) => x.bm !== undefined && x.lun > 8 && !(x.bm2 === undefined && seBe(by.get(x.a), R.plates[x.bm]) && !lunNhom(khoiBanMa(R.plates[x.bm]), khoiThanh(by.get(x.a), lib).slice(0, 1), 5e-4))).flatMap((x) => [x.bm, x.bm2]).filter((i) => i !== undefined))].map((i) => R.plates[i]).filter((p) => p.tu && !p.mat_cot));
  { const lop = lopBuLong(members, lib, R.plates, R.bolts), ho = new Set(R.bolts.flatMap((b, i) => (b.kind === 'member' && lop[i] < 2 ? [`${b.id}/${b.dau}`] : []))); tk.cheo = cheoXa(nx, R, ho); if (tk.cheo) tinh(); }
  tk.be = beCanh(members, lib, R.plates);
  tk.lui = lui.size; tk.xaNhat = Math.max(0, ...lui.values()); tk.luiMap = lui;
  dem = true; tinh(); deuBanMa(nx, R, () => { tinh(); return R; });
  // bản mã, bu lông bản mã đặt sau cùng, cánh vừa bẻ có thể lại vướng đầu bu lông: dời riêng bu lông, chỉ nhận khi bớt cấn mà không thêm chỗ chạm
  { const dem2 = () => [canBuLong(members, lib, R.plates, R.bolts).length, kiemHet(members, lib, R.plates).length], cu = new Map(members.map((m) => [m, [m.bl_lui, m.tu_go]])), a = dem2();
    if (a[0]) { tranhBu(true); deu4(); tinh(); const b = dem2(); if (b[0] >= a[0] || b[1] > a[1]) { for (const [m, [l, t]] of cu) { if (l) m.bl_lui = l; else delete m.bl_lui; if (t) m.tu_go = t; else delete m.tu_go; } tinh(); } } }
  // bản mã nút thanh cánh nới rộng mà vướng thanh khác: thu về vừa đủ bu lông (cả các nút cùng cao độ cho 4 mặt giống nhau)
  { const X = kiemHet(members, lib, R.plates).filter((x) => x.bm !== undefined && R.plates[x.bm].noi_rong).map((x) => R.plates[x.bm]);
    if (X.length) { const tay = [...(nx.bm_tay || [])];
      for (const p of R.plates.filter((q) => q.noi_rong && X.some((x) => Math.abs(x.node[2] - q.node[2]) < 5e-3))) { const i = tay.findIndex((t) => !t.canh2 && !t.be2 && t.nut === p.nut && Math.abs(dot(t.n, p.n)) > 0.99 && t.thanh.some((j) => p.members.includes(j)));
        if (i < 0) tay.push({ nut: p.nut, n: p.n, thanh: p.members, tu: true, gon: true }); else tay[i] = { ...tay[i], gon: true }; }
      nx.bm_tay = tay; tinh(); tk.gon = X.length; } }
  tk.tach = tachLop(nx, () => R, () => tinh(), dat);
  tk.vatSot = vatSot(nx, R); if (tk.vatSot) tinh();
  tk.doiSot = doiSot(nx, () => R, () => tinh()); if (tk.doiSot) { const v = vatSot(nx, R); if (v) { tk.vatSot += v; tinh(); } }
  tk.mui = muiXa(nx, R); if (tk.mui) tinh();
  if (tk.noi) { tk.khe = chotNoi(members, lib, R.plates, R.bolts); tinh(); }
  tk.can = canBuLong(members, lib, R.plates, R.bolts).length;
  for (const [m, t] of truoc) ghiLai(m, t);
  Object.assign(nx, { plates: R.plates, bolts: R.bolts });
  return { tk, warnings: R.warnings };
}

// Mọi cặp chạm: thanh-thanh, bản mã-thanh, bản mã-bản mã: [{a, b?, bm?, bm2?, lun (mm), p}]. Thanh cánh nối thanh cánh không tính.
export function kiemHet(members, lib, plates) {
  const K = members.map((m) => khoiThanh(m, lib)), B = plates.map(khoiBanMa), out = [];
  const giua = (A, C) => { let q = null, best = 0; for (const a of A) for (const c of C) { const d = lunNhom([a], [c], EPS); if (d > best) { best = d; q = [0, 1, 2].map((i) => round((Math.max(a.lo[i], c.lo[i]) + Math.min(a.hi[i], c.hi[i])) / 2, 4)); } } return best ? { lun: round(best * 1000, 1), p: q } : null; };
  const lien = chuoi(members, noiThang(members));      // các đoạn của một thanh liền không tính là chạm nhau
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) { if (isLeg(members[i]) && isLeg(members[j])) continue; if (!isLeg(members[i]) && lien.get(members[i].id) === lien.get(members[j].id)) continue; const g = giua(K[i], K[j]); if (g && !((isLeg(members[i]) || isLeg(members[j])) && g.lun <= EP_CANH * 1000)) out.push({ a: members[i].id, b: members[j].id, ...g }); }
  B.forEach((b, i) => { if (plates[i].kind === 'filler') return;
    const cua = new Set([...plates[i].members, ...(plates[i].bu || []).map((x) => x.id)]);      // thanh bắt vào chính bản mã này: lún <= 3 mm là ép sát
    K.forEach((k, j) => { const g = giua(b, k); if (g && (g.lun > EP_SAT || !(cua.has(members[j].id) || (plates[i].on_leg && isLeg(members[j]))))) out.push({ a: members[j].id, bm: i, ...g }); });
    B.forEach((c, j) => { if (j !== i && (j > i || plates[j].kind === 'filler') && !(plates[i].mat_cot && plates[j].mat_cot && plates[i].nut === plates[j].nut && dot(plates[i].n, plates[j].n) > 0.9) && !(beXa(plates[i]) && beXa(plates[j]) && plates[i].nut === plates[j].nut && plates[i].members[0] === plates[j].members[0])) { const g = giua(b, c); if (g) out.push({ a: plates[i].members[0], bm: i, bm2: j, ...g }); } }); });
  return out;
}
export { lopBuLong, canBuLong } from './bu_long.js';
