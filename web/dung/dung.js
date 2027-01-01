// Dựng cảnh 3D từ DXF sơ đồ + các dòng chữ của bảng tiết diện.
import { docDxf } from './doc_dxf.js';
import { docBang, ghep } from './doc_bang.js';
import { tietDien } from './tiet_dien.js';
import { huongCanh, isLeg, Khoi, cham, nutChung, vungNut, Than, khungThanh, doDich, canhTai, phangTrong } from './huong_canh.js';
import { banMa, hinhThanh, cachMep } from './ban_ma.js';
import { add, round, roundV, dist, key } from './vec.js';

export function dung(dxfText, bangLines, title) {
  const D = docDxf(dxfText), B = docBang(bangLines), G = ghep(D.members, B);
  const loi = [...D.report.errors, ...B.errors, ...G.errors], canhBao = [...D.report.warnings];
  if (!B.results.size) throw new Error('Không đọc được bảng tiết diện trong PDF (cần dòng: số thanh, tiết diện, loại, A...).');
  const sections = {};
  for (const [, r] of B.results) if (!(r.section in sections)) {
    const { sec, canhBao: c } = tietDien(r.section, r.A_cm2);
    if (c) canhBao.push(c);
    if (sec) sections[r.section] = sec;
  }
  const model = G.model.filter((m) => sections[m.section]);
  if (!model.length) throw new Error('Số thanh trong DXF và PDF không khớp nhau, có thể 2 file của 2 cột khác nhau.');
  const legs = model.filter(isLeg);
  if (!legs.length) throw new Error('Không có thanh cánh (loại C hoặc CĐ) nên không xác định được thân cột.');
  // đưa trục cột về gốc nếu sơ đồ đặt lệch; kiểm thân vuông
  const P = legs.flatMap((m) => [m.p1, m.p2]), mid = (i) => (Math.min(...P.map((p) => p[i])) + Math.max(...P.map((p) => p[i]))) / 2;
  const c = [round(mid(0), 4), round(mid(1), 4), 0];
  if (Math.hypot(c[0], c[1]) > 1e-3) {
    const mv = (p) => roundV([p[0] - c[0], p[1] - c[1], p[2]], 4);
    for (const m of model) { m.p1 = mv(m.p1); m.p2 = mv(m.p2); }
    for (const n of D.nodes) n.xyz = mv(n.xyz);
    canhBao.push(`Trục cột trong DXF lệch gốc (${c[0]}; ${c[1]}) m, đã dời về gốc tọa độ.`);
  }
  const lech = legs.filter((m) => [m.p1, m.p2].some((p) => Math.abs(Math.abs(p[0]) - Math.abs(p[1])) > 2e-3)).length;
  if (lech) canhBao.push(`${lech} đoạn thanh cánh không nằm trên thân vuông (|x| khác |y|); hướng cánh các thanh ở đó có thể sai, cần xem lại.`);

  const { res, log } = huongCanh(model, sections);
  const members = model.map((m) => {
    const r = res.get(m.id), leg = r.rule === 'leg', [e1, e2] = leg ? [r.e1, r.e2] : r.frames[r.variant];
    const o = { ...m, e1: roundV(e1, 6), e2: roundV(e2, 6), g: r.g.map((v) => round(v * 1000, 3)), variant: r.variant, auto_variant: r.variant, rule: r.rule,
      frames: leg ? {} : Object.fromEntries(Object.entries(r.frames).map(([k, f]) => [k, f.map((e) => roundV(e, 6))])),
      face: r.face || (r.faces || []).join(','), default_up: !!r.default_up, x_pair: !!r.x_pair,
      offs: leg ? {} : Object.fromEntries(Object.entries(r.offs).map(([k, v]) => [k, roundV(v, 6)])) };
    if (r.follows) o.follows = r.follows;
    if (r.n) { o.face_n = roundV(r.n, 6); o.leg_ref_z = r.leg_ref_z; }
    if (!leg && (dist(r.p1d, m.p1) > 1e-6 || dist(r.p2d, m.p2) > 1e-6)) { o.p1d = roundV(r.p1d, 5); o.p2d = roundV(r.p2d, 5); }
    return o;
  });
  const { plates, bolts, warnings } = banMa(members, sections);
  const by = new Map(members.map((m) => [m.id, m])), lap = [], real = [];
  for (const e of log.unresolved) for (const [k, hs] of Object.entries(e.still_clash)) for (const h of hs) {
    const a = by.get(Number(k)), b = by.get(h);
    (a.rule === 'face' && b.rule === 'face' && a.face === b.face && a.variant.slice(0, 2) === b.variant.slice(0, 2) ? lap : real).push([e.group, a.id, h]);
  }
  return { title, members, sections, nodes: D.nodes, plates, bolts,
    report: { orientation: { ...log, clash_coplanar_overlap: lap, clash_other: real }, plates: { warnings }, nhap: { loi, canhBao } } };
}

export function khoiCua(m, lib) {
  const s = lib[m.section], { P1, P2, u, e1, e2 } = hinhThanh(m);
  return new Khoi(m.poff1 ? add(P1, m.poff1) : P1, m.poff2 ? add(P2, m.poff2) : P2, u, e1, e2, m.g.map((v) => v / 1000), s.b / 1000, s.t / 1000);
}
// Mọi cặp thanh chạm nhau: [{a, b, p}]. caNut: tính cả chỗ các thanh gặp nhau tại nút, và thanh đâm vào bản mã ({a, bm, p})
export function kiemCham(members, lib, caNut = false, plates = []) {
  const K = members.map((m) => khoiCua(m, lib)), out = [];
  for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) {
    const p = cham(K[i], K[j], caNut ? [] : nutChung(members[i], members[j]), vungNut(K[i], K[j]));
    if (p) out.push({ a: members[i].id, b: members[j].id, p: roundV(p, 4) });
  }
  if (caNut) plates.forEach((pl, bm) => {
    if (pl.kind === 'filler') return;
    const xs = pl.poly.flat(), R = Math.max(...xs.map(Math.abs)) * 1.5 + pl.t_mm / 1000;
    K.forEach((k, i) => {
      if (k.lo.some((v, c) => v > pl.origin[c] + R || k.hi[c] < pl.origin[c] - R)) return;
      const p = k.samples().find((q) => {
        const d = q.map((v, c) => v - pl.origin[c]), s = d[0] * pl.thick_dir[0] + d[1] * pl.thick_dir[1] + d[2] * pl.thick_dir[2];
        if (s < 0.5e-3 || s > pl.t_mm / 1000 - 0.5e-3) return false;
        return cachMep([d[0] * pl.a1[0] + d[1] * pl.a1[1] + d[2] * pl.a1[2], d[0] * pl.a2[0] + d[1] * pl.a2[1] + d[2] * pl.a2[2]], pl.poly) > 0.5e-3;
      });
      if (p) out.push({ a: members[i].id, bm, p: roundV(p, 4) });
    });
  });
  return out;
}

// Thanh mới do người dùng thêm giữa 2 điểm: hướng cánh mặc định theo quy tắc, mặt cột thì ép mặt trong cánh thanh cánh
export function thanhMoi(id, p1, p2, section, type, group, members, lib) {
  p1 = roundV(p1, 4); p2 = roundV(p2, 4);
  const base = { id, p1, p2, length: round(dist(p1, p2), 4), node1: null, node2: null, group, section, type, A_cm2: lib[section].A_pdf_cm2,
    bolts: { M16: 1, M20: null, M24: null }, bolt: { size: 'M16', d_mm: 16, count: 1 } };
  const { info, frames } = khungThanh(base, new Than(members)), zero = [0, 0, 0];
  let offs = { 'in+': zero, 'in-': zero, 'out+': zero, 'out-': zero };
  if (info.rule === 'face') {
    const legPts = new Set(members.filter(isLeg).flatMap((m) => [key(m.p1), key(m.p2)]));
    const on = [p1, p2].filter((p) => legPts.has(key(p))).map((p) => p[2]);
    info.leg_ref_z = on.length ? Math.min(...on) : (p1[2] + p2[2]) / 2;
    offs = doDich(info.n, ...canhTai(members, lib, info.leg_ref_z));
  }
  const V = Object.keys(offs);
  return { ...base, e1: frames['in+'][0], e2: frames['in+'][1], g: [lib[section].b / 2, 0], variant: 'in+', auto_variant: 'in+', rule: info.rule,
    face: info.face || (info.faces || []).join(','), default_up: !!info.default_up, x_pair: false, them_tay: true,
    frames: Object.fromEntries(V.map((v) => [v, frames[v].map((e) => roundV(e, 6))])), offs: Object.fromEntries(V.map((v) => [v, roundV(offs[v], 6)])),
    ...(info.n ? { face_n: roundV(info.n, 6), leg_ref_z: info.leg_ref_z } : {}) };
}

// Sau khi đổi tiết diện thanh cánh: tính lại độ ép sát của mọi thanh trên mặt cột
export function tinhLaiDoDich(members, lib) {
  if (members.some((m) => isLeg(m) && m.noi)) phangTrong(members, lib);
  const by = new Map(members.map((m) => [m.id, m]));
  for (const m of members) if (m.face_n) {
    const o = doDich(m.face_n, ...canhTai(members, lib, m.leg_ref_z));
    m.offs = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, roundV(v, 6)]));
  }
  for (const m of members) if (m.follows && by.has(m.follows)) m.offs = by.get(m.follows).offs;
}
