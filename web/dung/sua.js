// Các phép sửa thanh. Mỗi phép nhận danh sách thanh (đã sao chép nông) và ghi giá trị MỚI vào thanh, không sửa mảng cũ.
import { add, sub, mul, dot, unit, dist, round, roundV, key } from './vec.js';
import { VARIANTS, isLeg } from './huong_canh.js';
import { tietDien } from './tiet_dien.js';
import { tinhLaiDoDich } from './dung.js';
import { timTay, hinhThanh } from './ban_ma.js';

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
    if (m.bl_tay && m.bl_tay[e]) { m.bl_tay = [...m.bl_tay]; m.bl_tay[e] = m.bl_tay[e].map((b) => ({ ...b, doc: round(b.doc + mm, 1) })); }   // bu lông sửa tay đứng yên
    if (e === 0 && m.bends) m.bends = m.bends.map((b) => ({ ...b, x0: round(b.x0 + mm, 1), x1: round(b.x1 + mm, 1) }));     // chỗ bẻ cánh đứng yên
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
  for (const { m } of ds) delete m.bl_tay;
  for (const { m } of ds) m.bolt = n > 0 ? { size: 'M' + d, d_mm: d, count: n } : null;
}
export function veGoc(ds, goc) {               // trả thanh về như lúc tự dựng
  for (const { m } of ds) { const g = goc.get(m.id); if (!g) continue; for (const k of Object.keys(m)) delete m[k]; Object.assign(m, g); }
}

// ---------------------------------------------------------------- bu lông đặt tay: L = [{doc, ngang, d}] hoặc null (theo quy tắc)
export function datBuLong(ds, k, L) {
  const src = ds[0].m;
  for (const x of ds) {
    const v = [...(x.m.bl_tay || [null, null])], s = dot(x.op.f(src.e1), x.m.e1) < 0 ? -1 : 1;    // thanh đối xứng quay lưng ngược thì đổi dấu ngang
    v[dau(x, k)] = L && L.map((b) => ({ doc: round(b.doc, 1), ngang: round(b.ngang * s, 1) || 0, d: b.d }));
    if (v[0] || v[1]) x.m.bl_tay = v; else delete x.m.bl_tay;
  }
}

// ---------------------------------------------------------------- bản mã sửa tay
// ref = {node, n, members}; trả về cùng bản mã ở các mặt đối xứng: [{nut, thanh, n, op}]
// plates: chỉ lấy mặt đối xứng nào đang có bản mã nối đúng các thanh tương ứng (cặp chữ X lật gương đổi trong/ngoài nên có thể không có)
export function banMaDoiXung(members, ref, phamVi, plates = null) {
  const by = new Map(members.map((m) => [m.id, m])), src = ref.members.map((i) => by.get(i)).filter(Boolean), out = [], seen = new Set();
  for (const op of phamVi === 'mot' ? OPS.slice(0, 1) : phamVi === 'xoay' ? OPS.slice(0, 4) : OPS) {
    const nd = op.f(ref.node), thanh = [], n = roundV(op.f(ref.n), 6); let nut = null;
    for (const m of src) {
      const a = op.f(m.p1), b = op.f(m.p2);
      const o = op === OPS[0] ? m : members.find((x) => !isLeg(x) && ((dist(x.p1, a) < 3e-3 && dist(x.p2, b) < 3e-3) || (dist(x.p1, b) < 3e-3 && dist(x.p2, a) < 3e-3)));
      if (!o) continue;
      if (ref.canh2) { const h = hinhThanh(m), q = hinhThanh(o); if (dot(op.f(h.e1), q.e1) < 0.99 || dot(op.f(h.e2), q.e2) < 0.99) continue; }      // cánh còn lại phải quay cùng phía
      thanh.push(o.id); nut = key(dist(o.p1, nd) < dist(o.p2, nd) ? o.p1 : o.p2);
    }
    const id = nut + [...thanh].sort().join();
    const co = !plates || op === OPS[0] || plates.some((p) => p.kind === 'gusset' && !p.canh2 === !ref.canh2 && p.nut === nut && p.members.length === thanh.length && thanh.every((i) => p.members.includes(i)));
    if (co && thanh.length === src.length && !seen.has(id)) { seen.add(id); out.push({ nut, thanh, n, op }); }
  }
  return out;
}
// va = {t_mm, hinh, bu, xoa, buoc}: gộp vào phần đã sửa; null: bỏ mọi sửa tay (về như tự tính)
export function datBanMa(nx, ref, phamVi, va) {
  if (va && va.t_mm && !ref.mot_phan) {            // bản mã bẻ góc là một tấm: đổi chiều dày thì đổi cả hai phần
    const p = nx.plates.find((q) => q.be && q.nut === key(ref.node) && q.members.length === ref.members.length && q.members.every((i) => ref.members.includes(i))), kia = p && nx.plates.find((q) => q.be && q.nut === p.nut && q.be.phan !== p.be.phan);
    if (kia) datBanMa(nx, { node: kia.node, n: kia.n, members: kia.members, mot_phan: true }, phamVi, { t_mm: va.t_mm });
  }
  const ds = banMaDoiXung(nx.members, ref, phamVi, va && va.buoc ? null : nx.plates);
  let tay = [...(nx.bm_tay || [])];
  const by = new Map(nx.members.map((m) => [m.id, m]));
  const ung = (op, id) => { const m = by.get(id); if (!m || op === OPS[0]) return m && id; const a = op.f(m.p1), b = op.f(m.p2), o = nx.members.find((x) => (dist(x.p1, a) < 3e-3 && dist(x.p2, b) < 3e-3) || (dist(x.p1, b) < 3e-3 && dist(x.p2, a) < 3e-3)); return o && o.id; };
  for (const { nut, thanh, n, op } of ds) {
    const cu = timTay(tay.filter((t) => !t.canh2 === !ref.canh2), nut, n, thanh);
    tay = tay.filter((t) => t !== cu);
    if (!va) continue;
    const { xoa, ...giu } = cu || {}, t = { ...giu, ...va, nut, thanh, n, ...(ref.canh2 ? { canh2: true } : {}) };
    delete t.tu;                                  // từ đây là bản mã người dùng sửa, tự gỡ chạm không động vào
    if (va.hinh) t.hinh = va.hinh.map((v) => roundV(op.f(v), 6));
    if (va.bu) t.bu = va.bu.map((b) => { const i = b.id === undefined ? undefined : ung(op, b.id); return { v: roundV(op.f(b.v), 6), d: b.d, ...(i === undefined ? {} : { id: i }) }; });
    tay.push(t);
  }
  nx.bm_tay = tay;
  return ds.length;
}

// Bỏ các cạnh ngắn (góc bo của hình tự tính): kéo dài 2 cạnh kề cho gặp nhau, chọn chỗ thêm ít diện tích nhất.
// Hình mới luôn bao trọn hình cũ nên khoảng cách bu lông tới mép không giảm.
export function gonHinh(poly, toiDa = 6) {
  let P = poly.map((p) => [...p]);
  const dt = (Q) => Math.abs(Q.reduce((a, p, i) => { const q = Q[(i + 1) % Q.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, A0 = dt(P);
  while (P.length > 3) {
    let best = null; const n = P.length;
    for (let i = 0; i < n; i++) {                // bỏ cạnh P[i]-P[i+1]
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], d = P[(i + 2) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - d[0], c[1] - d[1]], D = u[0] * v[1] - u[1] * v[0];
      if (Math.abs(D) < 1e-12) continue;
      const w = [d[0] - b[0], d[1] - b[1]], s = (w[0] * v[1] - w[1] * v[0]) / D;
      if (!(s > 0)) continue;
      const x = [b[0] + s * u[0], b[1] + s * u[1]];
      if ((x[0] - c[0]) * v[0] + (x[1] - c[1]) * v[1] <= 0) continue;
      const them = dt([b, x, c]);
      if (!best || them < best.them) best = { i, x, them };
    }
    if (!best || (n <= 8 && (n <= toiDa || best.them > 0.03 * A0)) || best.them > 0.15 * A0) break;
    const j = (best.i + 1) % n; P[best.i] = best.x; P.splice(j, 1);
  }
  return P;
}
export function tuCat(P) {                       // hình có cạnh cắt nhau?
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), n = P.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const [a, b, c, d] = [P[i], P[i + 1], P[j], P[(j + 1) % n]];
    if (o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b)) return true;
  }
  return false;
}
