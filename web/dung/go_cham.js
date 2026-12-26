// Tự gỡ chạm tại nút: thanh cánh và thanh chạy liền qua nút đứng yên, các đầu thanh khác lần lượt (thanh lớn trước)
// lùi khỏi nút hoặc vát góc cánh còn lại, vừa đủ hết chạm. Bước 5 mm. Đầu thanh có bu lông sửa tay thì không động tới.
import { add, sub, mul, neg, dot, cross, len, dist, unit, key, axis, round, roundV } from './vec.js';
import { isLeg } from './huong_canh.js';
import { banMa, hinhThanh, noiThang } from './ban_ma.js';
import { khoiThanh, khoiBanMa, lunNhom, vatCua } from './khoi_loi.js';

const BUOC = 5, HO = 5, TOI_DA = 600, EPS = 5e-4, GIA_VAT = 20;      // mm; GIA_VAT: vát chỉ khi bớt lùi được hơn chừng này
const EP_SAT = 3, EP_CANH = 1.5e-3;     // ép sát: bản mã với thanh của nó 3 mm, thanh mặt cột với thanh cánh 1,5 mm
const vach = (m) => m.rule === 'plan';

// Các chuỗi thanh thẳng liền qua nút: id -> [ids theo thứ tự]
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
    if (C.some((x) => x.rule !== 'face' || x.follows)) continue;
    const u = axis(m), o = m.p1, pts = [];
    for (const x of C) [x.p1, x.p2].forEach((p, k) => {
      const L = legs.filter((l) => key(l.p1) === key(p) || key(l.p2) === key(p)); if (!L.length) return;
      const v = x.variant, tr = v.startsWith('in'), cu = dot(x.offs[v], x.face_n) * 1000;
      const moi = tr ? Math.min(...L.map((l) => lib[l.section].b / 2 - lib[l.section].t)) : Math.max(...L.map((l) => lib[l.section].b / 2));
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

// Đặt thanh vách nằm ngang tựa cánh ngang của thanh mặt cột: cánh còn lại chĩa LÊN thì nằm trên, chĩa XUỐNG thì sát dưới.
// Hai chuỗi thanh vách chạy liền cắt nhau: lật một chuỗi để một trên một dưới.
const ngang = (m) => Math.abs(m.p1[2] - m.p2[2]) < 1e-3;
const len_ = (m) => m.frames[m.variant][1][2] > 0;
function vachTua(members, lib, chain, thr) {
  const N = new Map(), doTua = new Map(); let nLat = 0, nDat = 0;
  for (const m of members) for (const p of [m.p1, m.p2]) { const q = key(p); N.has(q) ? N.get(q).push(m) : N.set(q, [m]); }
  const xong = new Set();
  for (const m0 of members) {
    if (!vach(m0) || !ngang(m0) || xong.has(m0.id)) continue;
    const C = [m0]; xong.add(m0.id);
    for (let i = 0; i < C.length; i++) for (const p of [C[i].p1, C[i].p2]) for (const o of N.get(key(p))) if (vach(o) && ngang(o) && !xong.has(o.id)) { xong.add(o.id); C.push(o); }
    const do_ = [...new Set(C.flatMap((m) => [m.p1, m.p2]).flatMap((p) => N.get(key(p)).filter((x) => x.rule === 'face' && ngang(x))))];
    if (!do_.length || C.some((m) => m.p1d && !m.tu_go && (Math.abs(m.p1d[2] - m.p1[2]) > 1e-6))) continue;      // người dùng đã tự dời cao độ
    // lật chuỗi cắt nhau
    for (const p of new Set(C.flatMap((m) => [key(m.p1), key(m.p2)]))) {
      const qua = [...new Set(N.get(p).filter((x) => C.includes(x) && [x.p1, x.p2].some((q, k) => key(q) === p && thr.get(`${x.id}/${k}`) === 'same')).map((x) => chain.get(x.id)))];
      for (let i = 1; i < qua.length; i++) if (len_(qua[i][0]) === len_(qua[0][0])) {
        const doi = qua[i][0].default_up && !qua[0][0].default_up ? qua[0] : qua[i];
        for (const x of doi) { const v = (x.variant.startsWith('in') ? 'out' : 'in') + x.variant.slice(-1); x.variant = v; [x.e1, x.e2] = x.frames[v]; x.tu_go = true; nLat++; }
      }
    }
    // mặt tựa: cánh còn lại của thanh đỡ nằm ở phía lưng, cách đường tim b/2
    const h = (x) => { const s = lib[x.section], tren = x.e1[2] < 0; return tren ? [s.b / 2 - s.t, s.b / 2] : [-s.b / 2, -s.b / 2 + s.t]; };
    const H = do_.map(h), duoi = Math.min(...H.map((q) => q[0])), tren = Math.max(...H.map((q) => q[1]));
    for (const m of C) {
      const z = m.p1[2] + (len_(m) ? tren : duoi) / 1000; nDat++;
      for (const k of [0, 1]) { const p = [...dauVe(m, k)]; p[2] = z; datDau(m, k, p); }
      m.tu_go = true;
    }
    for (const x of do_) doTua.set(x.id, true);
  }
  return { nLat, nDat, doTua };
}
// Bẻ nằm ngang cánh của thanh đỡ tại chỗ thanh vách tựa vào (mặt cột nghiêng nên cánh nghiêng theo)
function beCanh(members, lib, plates) {
  let n = 0;
  for (const d of members) {
    if (d.rule !== 'face' || !ngang(d) || Math.abs(d.e2[2]) < 5e-3) continue;
    const h = hinhThanh(d), P1 = d.poff1 ? add(h.P1, d.poff1) : h.P1, P2 = d.poff2 ? add(h.P2, d.poff2) : h.P2, L = dist(P1, P2) * 1000, s = lib[d.section], vung = [];
    const K = khoiThanh({ ...d, bends: null }, lib)[1];
    const xet = (kh) => { if ([0, 1, 2].some((i) => kh.lo[i] > K.hi[i] + 0.012 || kh.hi[i] < K.lo[i] - 0.012)) return;
      const V = kh.V.map((v) => { const r = sub(v, P1); return [dot(r, h.u) * 1000, dot(r, h.e2) * 1000]; }).filter((q) => q[1] > -20 && q[1] < s.b + 200); if (V.length) vung.push([Math.min(...V.map((q) => q[0])) - 10, Math.max(...V.map((q) => q[0])) + 10]); };
    for (const m of members) if (vach(m) && ngang(m)) { const g = khoiThanh(m, lib)[0]; const cl = catGan(g, K); if (cl) xet(cl); }
    for (const p of plates) if (p.kind === 'gusset' && Math.abs(p.n[2]) > 0.99) khoiBanMa(p).forEach(xet);
    if (!vung.length) { delete d.bends; continue; }
    vung.sort((a, b) => a[0] - b[0]); const G = [];
    for (const v of vung) { const c = G[G.length - 1]; if (c && v[0] < c[1] + 90) c[1] = Math.max(c[1], v[1]); else G.push([...v]); }
    // góc xoay quanh trục thanh để e2 nằm ngang
    const e = h.e2, w = unit([e[0], e[1], 0]), th = Math.atan2(dot(cross(e, w), h.u), dot(e, w)) * 180 / Math.PI;
    d.bends = G.map(([a, b]) => ({ x0: round(Math.max(a, 0), 1), x1: round(Math.min(b, L), 1), ramp: 40, theta_deg: round(th, 3), tu: true })).filter((b) => b.x1 > b.x0 + 5);
    if (d.bends.length) { n += d.bends.length; d.tu_go = true; } else delete d.bends;
  }
  return n;
}
// phần của khối g nằm trong hộp quanh K (theo chiều dài g) - thanh dài nên chỉ lấy đoạn đè lên thanh đỡ
function catGan(g, K) {
  const n = g.V.length / 2, V = g.V, r = [];
  const c = [0, 1, 2].map((i) => (K.lo[i] + K.hi[i]) / 2);
  for (let i = 0; i < n; i++) { const a = V[i], b = V[(i + 1) % n], N = Math.max(1, Math.ceil(dist(a, b) / 0.005)); for (let j = 0; j <= N; j++) { const q = add(a, mul(sub(b, a), j / N)); if ([0, 1, 2].every((k) => q[k] > K.lo[k] - 0.012 && q[k] < K.hi[k] + 0.012)) r.push(q); } }
  void c; if (r.length < 2) return null;
  return { V: r, lo: [0, 1, 2].map((k) => Math.min(...r.map((q) => q[k]))), hi: [0, 1, 2].map((k) => Math.max(...r.map((q) => q[k]))) };
}

// Đầu thanh có bu lông chỉ xuyên 1 lớp thép: thêm bản mã nối với thanh cánh / thanh chạy qua / thanh đỡ tại nút.
// Đồng thời chọn lại chỗ bu lông bản mã - thanh cánh để không nằm dưới các thanh khác.
function themBanMa(nx, R, thr) {
  const { members, sections: lib } = nx, by = new Map(members.map((m) => [m.id, m])), lop = lopBuLong(members, lib, R.plates, R.bolts), tay = [...(nx.bm_tay || [])];
  const N = new Map(); for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); if (!N.has(q)) N.set(q, []); N.get(q).push({ m, k }); });
  const thieu = new Map(); let n = 0;
  R.bolts.forEach((b, i) => { if (b.kind === 'member' && lop[i] < 2) thieu.set(`${b.id}/${b.dau}`, b); });
  for (const [k, b] of thieu) {
    const m = by.get(b.id), q = key(b.dau ? m.p2 : m.p1), nn = m.e2;
    if (tay.some((t) => t.nut === q && t.thanh.includes(m.id) && Math.abs(dot(t.n, nn)) > 0.99)) continue;
    // các đầu thanh cùng mặt phẳng tại nút vào chung một bản mã
    const P = hinhThanh(m), Pk = b.dau ? P.P2 : P.P1;
    const cung = N.get(q).filter((e) => !isLeg(e.m) && thr.get(`${e.m.id}/${e.k}`) !== 'same' && (m.rule === 'face' ? e.m.rule === 'face' && Math.abs(dot(e.m.e2, nn)) > 0.99 : e.m.rule !== 'face' && dot(e.m.e2, nn) > 0.99) && (m.rule === 'face' || Math.abs(dot(sub((e.k ? hinhThanh(e.m).P2 : hinhThanh(e.m).P1), Pk), nn)) < 6e-3)).map((e) => e.m.id);
    tay.push({ nut: q, n: roundV(nn, 6), thanh: cung, buoc: true, tu: true }); n++;
    void k;
  }
  nx.bm_tay = tay; return n;
}
// Bu lông nối bản mã với thanh cánh / thanh chủ: đặt trên đường đinh, tránh cánh các thanh khác, cách nhau >= 3d
function buChu(nx, R, thr) {
  const { members, sections: lib } = nx, by = new Map(members.map((m) => [m.id, m])), tay = [...(nx.bm_tay || [])], loi = [];
  const N = new Map(); for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); if (!N.has(q)) N.set(q, []); N.get(q).push({ m, k }); });
  const K = new Map(members.map((m) => [m.id, khoiThanh(m, lib)])), daDat = new Map();
  for (const p of R.plates) {
    if (p.kind !== 'gusset') continue;
    const cu = tay.find((t) => t.nut === p.nut && Math.abs(dot(t.n, p.n)) > 0.99 && t.thanh.some((i) => p.members.includes(i)));
    if (cu && !cu.tu) continue;                    // bản mã người dùng đã sửa
    const quanh = N.get(p.nut).map((e) => e.m), d = p.d_max_mm, node = p.node, n = p.n;
    // thanh chủ: thanh cánh (bản mã trên thanh cánh) hoặc thanh có cánh song song áp sát bản mã
    const chu = [];
    if (p.on_leg) for (const l of new Set(quanh.filter(isLeg))) chu.push({ m: l, kep: true });
    else for (const m of new Set(quanh)) {
      if (p.members.includes(m.id) && !N.get(p.nut).some((e) => e.m === m && thr.get(`${m.id}/${e.k}`) === 'same')) continue;
      const h = hinhThanh(m), dep = (v) => dot(sub(v, p.origin), n) * 1000, s = lib[m.section];
      if (Math.abs(dot(h.e2, n)) > 0.99) { const c0 = dep(m.p1d || m.p1) ; const o = dep(h.P1), a = Math.min(o, o + s.t * Math.sign(dot(h.e2, n))), b2 = a + s.t; void c0; 
        if (p.mat_cot) { if (Math.abs(b2) < 6 || Math.abs(a - p.t_mm) < 6) chu.push({ m, kep: false }); }
        else { const day = p.kep ? 0 : 0; if (Math.abs(a - day) < 6 && dot(h.e2, n) > 0) chu.push({ m, kep: false }); else if (Math.abs(b2) < 6) chu.push({ m, kep: true }); } }
      else if (Math.abs(dot(h.e1, n)) > 0.98 && m.rule === 'face') { const o = dep(add(h.P1, mul(h.e1, -m.g[0] / 1000))), a = Math.min(o, o + s.t * Math.sign(dot(h.e1, n))), b2 = a + s.t; if (Math.abs(b2) < 8) chu.push({ m, kep: true, dung: true }); else if (Math.abs(a) < 6) chu.push({ m, kep: false, dung: true }); }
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
    const cho = [];
    for (const { m, dung: dg } of chu) {
      const h = hinhThanh(m), s = lib[m.section], dau = key(m.p1) === p.nut ? 0 : 1, sgn = dau ? -1 : 1, P0 = dau ? add(h.P2, m.poff2 || [0, 0, 0]) : add(h.P1, m.poff1 || [0, 0, 0]);
      let gd = P0; if (isLeg(m)) { const back = Math.abs(dot(m.e2, n)) >= Math.abs(dot(m.e1, n)) ? neg(m.e2) : neg(m.e1); gd = add(node, mul(back, s.b / 2000)); } else if (dg) gd = add(add(P0, mul(h.e1, -m.g[0] / 1000)), mul(h.e2, s.b / 2000));
      const tu = isLeg(m) || key(m.p1) !== p.nut || true ? (thr.get(`${m.id}/${dau}`) === 'same' || isLeg(m) ? 0 : 1.5 * d) : 0;
      for (let x = Math.max(tu, p.on_leg ? 0 : 1.5 * d); x <= 400; x += 5) cho.push({ x, id: m.id, v3: add(gd, mul(h.u, sgn * x / 1000)) });
    }
    cho.sort((a, b) => a.x - b.x || a.id - b.id);
    const dem = new Map(); for (const x of dat) dem.set(x.id, (dem.get(x.id) || 0) + 1);
    const du = () => (p.on_leg ? dat.length >= can : [...new Set(chu.map((c) => c.m.id))].every((i) => dem.get(i)));
    for (const x of cho) {
      if (du()) break;
      if (!p.on_leg && dem.get(x.id)) continue;
      const c = q2(x.v3);
      if (san.some((y) => dist(y.v3, x.v3) < 3 * d / 1000) || !thongThoang(c, x.id) || dat.some((y) => Math.hypot(y.c[0] - c[0], y.c[1] - c[1]) < (d === 16 ? 50 : d === 20 ? 60 : 70)) || buTay.some((y) => Math.hypot(y[0] - c[0], y[1] - c[1]) < 3 * d)) continue;
      dat.push({ c, id: x.id, v3: x.v3 }); dem.set(x.id, (dem.get(x.id) || 0) + 1);
    }
    if (!dat.length) { loi.push(p); continue; }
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

export function goCham(nx) {
  const { members, sections: lib } = nx, tk = { lui: 0, vat: 0, ep: 0, khong: [] }; let thr = noiThang(members); const chain = chuoi(members, thr);
  tk.ep = epSat(members, lib, chain);
  nx.go_cham = true;
  const tua = vachTua(members, lib, chain, thr); tk.lat = tua.nLat; tk.tua = tua.nDat;
  tk.ngat = ngatChuoi(members, lib, thr); thr = noiThang(members);
  const tinh = () => { R = banMa(members, lib, nx.bm_tay, { sat: true }); }; let R; tinh();
  const nut = new Map(), by = new Map(members.map((m) => [m.id, m]));
  for (const m of members) [m.p1, m.p2].forEach((p, k) => { const q = key(p); if (!nut.has(q)) nut.set(q, { p, E: [] }); nut.get(q).E.push({ m, k }); });
  const lui = new Map();                          // 'id/k' -> mm đã lùi
  const bac = (e) => (isLeg(e.m) ? 0 : thr.get(`${e.m.id}/${e.k}`) === 'same' ? 1 : vach(e.m) ? 3 : 2);

  const mot = (nhom, dungBm) => {
    const danh = (m, k) => { if (isLeg(m)) for (const q of k) q.canhCot = true; return k; };
    const K = new Map(members.map((m) => [m.id, danh(m, khoiThanh(m, lib))])), tuaDo = nhom === 3 ? new Map([...tua.doTua.keys()].filter((i) => Math.abs(by.get(i).e2[2]) > 5e-3).map((i) => [i, K.get(i).slice(0, 1)])) : new Map(), BM = dungBm ? R.plates.filter((p) => p.kind === 'gusset').map((p) => ({ p, k: khoiBanMa(p) })) : [];
    for (const { p, E } of nut.values()) {
      const ds = E.filter((e) => bac(e) === nhom && !(e.m.bl_tay && e.m.bl_tay[e.k]));
      if (!ds.length) continue;
      const chua = new Set(E.filter((e) => bac(e) >= nhom && !(e.m.bl_tay && e.m.bl_tay[e.k])).map((e) => e.m.id));
      const gan = members.filter((m) => { const k = K.get(m.id); return k.some((q) => [0, 1, 2].every((i) => q.lo[i] < p[i] + 1.2 && q.hi[i] > p[i] - 1.2)); });
      ds.forEach((e) => { const d = sub(e.k ? e.m.p1 : e.m.p2, p); e.h = huongChuan(p, unit(d)); e.s = lib[e.m.section]; });
      ds.sort((a, b) => b.s.b - a.s.b || b.s.t - a.s.t || Math.abs(a.h[2]) - Math.abs(b.h[2]) || a.h[0] - b.h[0] || a.h[1] - b.h[1] || a.h[2] - b.h[2]);
      // góc cột: thanh hai mặt kề nhau chia đều tại đường chéo góc, để 4 mặt cắt giống nhau
      const trucMatCot = (m) => (Math.abs(m.e2[0]) > Math.abs(m.e2[1]) ? 0 : 1), coMat = new Set(E.filter((e) => e.m.rule === 'face').map((e) => trucMatCot(e.m)));
      const goc = nhom === 2 && coMat.size === 2 && E.some((e) => isLeg(e.m));
      for (const { m, k, s } of ds) {
        const a0 = trucMatCot(m), quaCheo = (K) => goc && K.some((q) => q.V.some((v) => (v[a0] * Math.sign(p[a0]) - Math.abs(p[a0])) - (v[1 - a0] * Math.sign(p[1 - a0]) - Math.abs(p[1 - a0])) < 0.0025));
        const can = gan.filter((o) => o.id !== m.id && !chua.has(o.id)).flatMap((o) => (ngang(m) && tuaDo.get(o.id)) || K.get(o.id));     // cánh thanh đỡ sẽ bẻ nằm ngang nên không tính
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
  for (let v = 0; v < 3; v++) {
    mot(2, false); tinh(); tk.bm += themBanMa(nx, R, thr); tinh(); buChu(nx, R, thr); tinh();
    mot(3, true); tinh(); tk.bm += themBanMa(nx, R, thr); tinh(); tk.loi = buChu(nx, R, thr); tinh();
  }
  // bản mã app thêm mà không có thanh nào để bắt vào, hoặc đâm sâu vào thép khác: bỏ, ghi lại nút cần làm tay
  tk.tay = [];
  const bo = (P) => { for (const p of P) { const t = nx.bm_tay.find((x) => x.tu && x.nut === p.nut && Math.abs(dot(x.n, p.n)) > 0.99 && x.thanh.some((i) => p.members.includes(i))); if (t) { nx.bm_tay = nx.bm_tay.filter((x) => x !== t); tk.tay.push({ nut: p.nut, thanh: p.members }); } } if (P.length) tinh(); };
  bo(tk.loi.filter((p) => !p.on_leg && p.members.length < 2));
  bo([...new Set(kiemHet(members, lib, R.plates).filter((x) => x.bm !== undefined && x.lun > 8).flatMap((x) => [x.bm, x.bm2]).filter((i) => i !== undefined))].map((i) => R.plates[i]).filter((p) => p.tu && !p.mat_cot));
  tk.be = beCanh(members, lib, R.plates);
  tk.lui = lui.size; tk.xaNhat = Math.max(0, ...lui.values()); tk.luiMap = lui;
  Object.assign(nx, { plates: R.plates, bolts: R.bolts });
  return { tk, warnings: R.warnings };
}

// Mọi cặp chạm: thanh-thanh, bản mã-thanh, bản mã-bản mã: [{a, b?, bm?, bm2?, lun (mm), p}]. Thanh cánh nối thanh cánh không tính.
export function kiemHet(members, lib, plates) {
  const K = members.map((m) => khoiThanh(m, lib)), B = plates.map(khoiBanMa), out = [];
  const giua = (A, C) => { let q = null, best = 0; for (const a of A) for (const c of C) { const d = lunNhom([a], [c], EPS); if (d > best) { best = d; q = [0, 1, 2].map((i) => round((Math.max(a.lo[i], c.lo[i]) + Math.min(a.hi[i], c.hi[i])) / 2, 4)); } } return best ? { lun: round(best * 1000, 1), p: q } : null; };
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) { if (isLeg(members[i]) && isLeg(members[j])) continue; const g = giua(K[i], K[j]); if (g && !((isLeg(members[i]) || isLeg(members[j])) && g.lun <= EP_CANH * 1000)) out.push({ a: members[i].id, b: members[j].id, ...g }); }
  B.forEach((b, i) => { if (plates[i].kind === 'filler') return;
    const cua = new Set([...plates[i].members, ...(plates[i].bu || []).map((x) => x.id)]);      // thanh bắt vào chính bản mã này: lún <= 3 mm là ép sát
    K.forEach((k, j) => { const g = giua(b, k); if (g && (g.lun > EP_SAT || !(cua.has(members[j].id) || (plates[i].on_leg && isLeg(members[j]))))) out.push({ a: members[j].id, bm: i, ...g }); });
    B.forEach((c, j) => { if (j !== i && (j > i || plates[j].kind === 'filler') && !(plates[i].mat_cot && plates[j].mat_cot && plates[i].nut === plates[j].nut && dot(plates[i].n, plates[j].n) > 0.9)) { const g = giua(b, c); if (g) out.push({ a: plates[i].members[0], bm: i, bm2: j, ...g }); } }); });
  return out;
}
// Số lớp thép mỗi bu lông xuyên qua (thanh + bản mã): 1 lớp = bắt vào khoảng không
export function lopBuLong(members, lib, plates, bolts) {
  const T = [...members.map((m) => ({ k: khoiThanh(m, lib) })), ...plates.map((p) => ({ k: khoiBanMa(p) }))];
  const trong = (q, k) => k.N.every((n) => { let lo = Infinity, hi = -Infinity; for (const v of k.V) { const d = dot(v, n); if (d < lo) lo = d; if (d > hi) hi = d; } const d = dot(q, n); return d > lo + 1e-4 && d < hi - 1e-4; });
  return bolts.map((b) => {
    let n = 0; const e1 = unit(cross(b.axis, Math.abs(b.axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), e2 = cross(b.axis, e1), LE = [e1, neg(e1), e2, neg(e2)].map((v) => mul(v, 1e-3));   // xê dịch 1 mm: bu lông nằm đúng chỗ hai đoạn thanh nối nhau
    for (const t of T) for (const k of t.k) {
      if ([0, 1, 2].some((i) => k.lo[i] > b.p[i] + 0.04 || k.hi[i] < b.p[i] - 0.04)) continue;
      let c = false; for (let s = -30; s <= 30 && !c; s += 2) { const q = add(b.p, mul(b.axis, s / 1000)); c = trong(q, k) || LE.some((e) => trong(add(q, e), k)); }
      if (c) { n++; break; }
    }
    return n;
  });
}
