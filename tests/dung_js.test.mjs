// So bản dựng JavaScript (web/dung) với kết quả Python đã duyệt (web/data/scene.json) trên cột NC111-32.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as R } from 'fs';
import { docPdf } from '../web/dung/doc_pdf.js';
import { dung } from '../web/dung/dung.js';
import * as S from '../web/dung/sua.js';
import { banMa, cachMep, matCanh2, cungMat2 } from '../web/dung/ban_ma.js';
import { thieuNoi, capNoi } from '../web/dung/noi_canh.js';
import { goCham, kiemHet, lopBuLong, canBuLong, datCanh2, dauTrong, thanhLien } from '../web/dung/go_cham.js';
import { suaChan, gocChan } from '../web/dung/chan_cot.js';
import { demKhe, muiHo } from '../web/dung/bu_long.js';

const at = (p) => new URL('../' + p, import.meta.url), dxf = R(at('data/NC111-32.dxf'), 'latin1');
const lines = await docPdf(R(at('data/TIET_DIEN_NC111-32.pdf'))), js = dung(dxf, lines, 'x'), py = JSON.parse(R(at('web/data/scene.json')));
const near = (a, b, e) => (typeof b === 'number' ? Math.abs(a - b) <= e : Array.isArray(b) ? a?.length === b.length && b.every((v, i) => near(a[i], v, e))
  : b && typeof b === 'object' ? a && Object.keys(b).every((k) => near(a[k], b[k], e)) : a === b);

const near2 = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
test('thanh, bản mã, bu lông trùng bản Python', () => {
  assert.equal(js.members.length, py.members.length);
  const by = new Map(py.members.map((m) => [m.id, m]));
  // thanh vách nằm đúng phương bán kính: Python chọn phía lưng theo sai số làm tròn, JS chọn thống nhất 4 góc
  const radial = (m) => { const u = [m.p2[0] - m.p1[0], m.p2[1] - m.p1[1]], c = [m.p1[0] + m.p2[0], m.p1[1] + m.p2[1]]; return m.rule === 'plan' && Math.abs(u[0] * c[1] - u[1] * c[0]) < 1e-3; };
  for (const m of js.members) for (const k of ['e1', 'e2', 'g', 'variant', 'offs', 'p1d', 'p2d', 'poff1', 'poff2', 'chamfer1', 'chamfer2', 'section', 'group', 'bolt', 'rule']) {
    if (k === 'e1' && radial(m)) continue;
    assert.ok(near(m[k], by.get(m.id)[k], 2e-5), `thanh ${m.id} khác ở ${k}`);
  }
  assert.ok(near(js.plates, py.plates, 2e-5)); assert.equal(js.bolts.length, py.bolts.length);
  // chiều dày kẹp (mm) lệch < 0,02 do làm tròn trung gian; vị trí, trục tính bằng mét
  js.bolts.forEach((b, i) => { const { t_mm, ...q } = py.bolts[i]; assert.ok(near(b, q, 2e-5) && Math.abs(b.t_mm - t_mm) < 0.02, `bu lông ${i}`); }); assert.ok(near(js.sections, py.sections, 1e-3));
});
test('sơ đồ đặt lệch gốc và tính bằng mm vẫn ra cùng mô hình', () => {
  const L = dxf.split(/\r?\n/), X = { 10: 7000, 11: 7000, 20: -3000, 21: -3000, 30: 0, 31: 0 };
  let ent = false;
  for (let i = 0; i + 1 < L.length; i += 2) { const c = L[i].trim(); if (L[i + 1].trim() === 'ENTITIES') ent = true; if (ent && c in X) L[i + 1] = String(Number(L[i + 1]) * 1000 + X[c]); }
  const b = dung(L.join('\n'), lines, 'x');
  assert.equal(b.report.nhap.canhBao.length, 2);
  b.members.forEach((m, i) => assert.ok(near(m.p1, js.members[i].p1, 2e-4) && m.variant === js.members[i].variant, `thanh ${m.id}`));
  assert.equal(b.plates.length, js.plates.length);
});
test('thiếu dữ liệu thì báo, không dựng sai', () => {
  const b = dung(dxf, lines.filter((l) => !/Gr:\s*\[\s*2\s*\]/.test(l)), 'x');
  assert.ok(b.members.length < js.members.length); assert.ok(b.report.nhap.loi.some((t) => /không có tiết diện/.test(t)));
  assert.throws(() => dung(dxf, ['trống'], 'x'), /bảng tiết diện/);
});
test('sửa 4 mặt giữ đối xứng', () => {
  for (const src of js.members.filter((m) => m.rule === 'face').slice(0, 40)) {
    const ms = js.members.map((m) => ({ ...m })), m = ms.find((x) => x.id === src.id), ds = S.doiXung(ms, m, 'xoay');
    assert.equal(ds.length, 4, `thanh ${m.id}`);
    S.doiHuong(ds, m, m.variant.startsWith('in') ? 'out-' : 'in-');
    for (const x of ds) { assert.ok(near(x.m.e1, x.op.f(m.e1), 1e-5) && near(x.m.e2, x.op.f(m.e2), 1e-5)); }
    S.keoDau(ds, 0, 50); for (const x of ds) assert.ok(near(x.doi ? x.m.p2d : x.m.p1d, x.op.f(m.p1d), 2e-4));
  }
});
test('bản mã, bu lông sửa tay: đối xứng gương, giữ qua lần tính lại, trả về như cũ', () => {
  const ref = js.plates.find((p) => p.on_leg && S.banMaDoiXung(js.members, p, 'xoay', js.plates).length === 4 && p.members.length > 1);
  const nx = { plates: js.plates, members: js.members.map((m) => ({ ...m })) }, k = (v) => Math.round(v * 1e5);
  const hinh = [[-0.1, -0.12], [0.13, -0.1], [0.1, 0.15], [-0.12, 0.1]].map(([a, b]) => ref.a1.map((v, i) => v * a + ref.a2[i] * b));
  assert.equal(S.datBanMa(nx, ref, 'xoay', { hinh, t_mm: 14 }), 4);
  const m = nx.members.find((x) => x.rule === 'face' && js.bolts.some((b) => b.kind === 'member' && b.id === x.id && b.dau === 0) && S.doiXung(nx.members, x, 'guong').length === 8), dau = 0;
  S.datBuLong(S.doiXung(nx.members, m, 'guong'), dau, [{ doc: 40, ngang: 4, d: 16 }, { doc: 95, ngang: -4, d: 16 }]);
  const r = banMa(nx.members, js.sections, nx.bm_tay), sp = r.plates.filter((p) => p.sua_tay);
  assert.equal(sp.length, 4); assert.equal(r.plates.length, js.plates.length);
  const a0 = sp[0].area_m2; for (const p of sp) { assert.equal(p.t_mm, 14); assert.ok(Math.abs(p.area_m2 - a0) < 3e-5); }
  // tập bu lông của các thanh vừa sửa đối xứng qua mặt x = 0
  const ids = new Set(S.doiXung(nx.members, m, 'guong').map((x) => x.m.id)), B = r.bolts.filter((b) => b.kind === 'member' && ids.has(b.id));
  assert.equal(ids.size, 8); assert.ok(B.length >= 16);
  // (bỏ phần lệch theo trục bu lông: cặp chữ X lật gương thì thanh ngoài thành thanh trong)
  const lech = (b, c) => { const d = [c.p[0] + b.p[0], c.p[1] - b.p[1], c.p[2] - b.p[2]], t = d.reduce((x, v, i) => x + v * c.axis[i], 0); return Math.hypot(...d.map((v, i) => v - t * c.axis[i])) + (Math.abs(t) > 0.04 ? 1 : 0); };
  for (const b of B) assert.ok(B.some((c) => lech(b, c) < 1e-3), 'thiếu bu lông đối xứng');
  S.datBanMa(nx, ref, 'xoay', null); for (const x of nx.members) delete x.bl_tay;
  const v = banMa(nx.members, js.sections, nx.bm_tay); assert.deepEqual(v.plates, js.plates); assert.deepEqual(v.bolts, js.bolts);
});
test('bản mã cạnh thẳng bao trọn hình cũ', () => {
  for (const p of js.plates.filter((x) => x.kind === 'gusset')) { const q = S.gonHinh(p.poly); assert.ok(q.length <= 8 && !S.tuCat(q)); for (const v of p.poly) assert.ok(cachMep(v, q) > -1e-6); }
});
test('mỗi bản mã sửa tay chỉ đổi đúng bản mã đó, ở mọi nút và mọi phạm vi', () => {
  for (const pv of ['mot', 'xoay', 'guong']) for (const ref of js.plates.filter((p) => p.kind === 'gusset')) {
    const nx = { members: js.members, plates: js.plates }, n = S.datBanMa(nx, ref, pv, { t_mm: 14 });
    const r = banMa(nx.members.map((m) => ({ ...m })), js.sections, nx.bm_tay), sp = r.plates.filter((p) => p.sua_tay);
    assert.equal(r.plates.length, js.plates.length); assert.equal(sp.length, n, `${pv} ${ref.nut} ${ref.members}`);
    assert.ok(sp.some((p) => p.nut === ref.nut && p.members.join() === ref.members.join()));
  }
});
test('tự gỡ chạm: gần hết chạm, 4 mặt giống nhau, chạy lại không đổi, giữ phần sửa tay', () => {
  const nx = { ...js, members: js.members.map((m) => ({ ...m })), sections: { ...js.sections } }, m0 = nx.members.find((m) => m.id === 585);
  S.datBuLong(S.doiXung(nx.members, m0, 'mot'), 0, [{ doc: 40, ngang: 0, d: 16 }]);
  const p0 = m0.p1d || m0.p1; goCham(nx);
  const u = m0.p2.map((v, i) => (v - m0.p1[i]) / m0.length), q0 = m0.p1d || m0.p1;
  assert.ok(Math.abs(u.reduce((t, v, i) => t + v * (q0[i] - p0[i]), 0)) < 3e-3);          // đầu có bu lông sửa tay không bị cắt
  assert.ok(js.members.every((m) => !m.tu_go));   // không sửa vào bản gốc
  const a = { ...js, members: js.members.map((m) => ({ ...m })) }; goCham(a);
  const L = kiemHet(a.members, a.sections, a.plates); assert.ok(L.length === 0, `còn ${L.length} chỗ chạm`);
  // đoạn thanh cánh trên dời ra ngoài cho phẳng mặt trong: mặt trong mọi đoạn cùng khoảng cách tới đường tim, không còn đệm trong
  const trongC = a.members.filter((m) => m.rule === 'leg').map((m) => m.g[0] - a.sections[m.section].t); assert.ok(trongC.every((v) => Math.abs(v - trongC[0]) < 0.01), 'mặt trong thanh cánh phải phẳng');
  assert.ok(!a.plates.some((p) => /bù lệch mặt trong/.test(p.reason || ''))); assert.ok(a.plates.every((p) => !/bù lệch mặt ngoài/.test(p.reason || '') || p.t_mm <= 4.01));
  assert.deepEqual(dauTrong(a.members, a.bolts), []);      // mọi đầu thanh đều có bu lông hoặc chạy liền
  assert.equal(a.plates.filter((p) => p.giua_x && Math.abs(p.node[2] - 22.73) < 0.02).length, 4);
  assert.equal(a.plates.filter((p) => p.kind === 'de' && p.t_mm === 40).length, 4); assert.equal(a.bolts.filter((b) => b.neo).length, 16);      // chân ở cao 20 m vẫn có bản đế (gốc cao độ sơ đồ tùy phần mềm tính)
  const lop = lopBuLong(a.members, a.sections, a.plates, a.bolts), mat = new Set(a.members.filter((m) => m.rule === 'face' && !m.xa).map((m) => m.id));
  a.bolts.forEach((b, i) => { if (b.kind === 'member' && mat.has(b.id)) assert.ok(lop[i] >= 2, `bu lông thanh ${b.id}`); });
  // mối nối thanh cánh đổi tiết diện: 4 cao độ x 4 góc, đủ 2 mặt, đủ bu lông theo bảng tính, kẹp bản nối + thanh cánh + thép góc trong
  assert.equal(thieuNoi(js.members).length, 16); assert.equal(js.report.plates.warnings.filter((w) => /chưa có mối nối/.test(w)).length, 4); assert.equal(thieuNoi(a.members).length, 0);
  for (const m of a.members.filter((x) => x.noi)) {
    const B = a.bolts.map((b, i) => i).filter((i) => a.bolts[i].noi === m.id), P = a.plates.filter((p) => p.noi === m.id && p.kind === 'noi'), duoi = a.members.find((x) => x.id === m.noi.duoi);
    assert.equal(P.length, 3); assert.ok(Math.abs(P[0].n[0] * P[1].n[0] + P[0].n[1] * P[1].n[1]) < 0.02); assert.ok(B.every((i) => lop[i] === 3), `mối nối ${m.id}: bu lông không kẹp đủ 3 lớp`);
    for (const x of [m, duoi]) assert.ok(B.filter((i) => a.bolts[i].id === x.id).length >= m.bolt.count);
    const E = [m.p1d, m.p2d, duoi.p1d, duoi.p2d]; assert.ok(Math.abs(Math.min(...E.slice(0, 2).flatMap((p) => E.slice(2).map((q) => near2(p, q)))) - 0.01) < 5e-4, 'khe 10 mm');
  }
  for (const id of new Set(a.members.filter((x) => x.noi).map((x) => x.noi.x + '/' + x.section))) assert.equal(a.members.filter((x) => x.noi && x.noi.x + '/' + x.section === id).length, 4);
  const can = canBuLong(a.members, a.sections, a.plates, a.bolts); assert.ok(can.length === 0, `còn ${can.length} chỗ đầu bu lông cấn`);
  // đầu xà: thanh ngang (dưới) và thanh chéo (trên) kẹp chung một bản mã
  for (const [z, ngang, cheo] of [[39.5, 909, 922], [43.5, 1004, 1017], [47.5, 1099, 1112]]) {
    const P = a.plates.filter((p) => p.kind === 'gusset' && !p.mat_cot && Math.hypot(p.node[0] + 3.5, p.node[1] - 1, p.node[2] - z) < 0.01);
    assert.equal(P.length, 1); assert.deepEqual(P[0].members, [ngang, cheo]);
  }
  assert.ok(a.bolts.every((x) => x.neo || (x.kep && x.kep[1] - x.kep[0] >= 3.5)));
  const ho = [...new Set(a.bolts.filter((b, i) => b.kind === 'member' && lop[i] < 2).map((b) => `${b.id}/${b.dau}`))];      // vách / xà: chỉ còn tầng xà trên cùng chờ sửa tay
  const be = a.plates.filter((p) => p.be && /^(cot|xa)$/.test(p.be.phan)); assert.equal(be.length, 8);                    // 4 nút xà trên cùng: mỗi nút một bản mã bẻ góc = 2 phần cùng chiều dày, cùng đường bẻ
  for (const x of be.filter((p) => p.be.phan === 'xa')) { const c = be.find((p) => p.nut === x.nut && p.be.phan === 'cot'); assert.equal(c.t_mm, x.t_mm); assert.ok(Math.abs(x.be.goc_deg - 21.8) < 0.1);
    const xx = (p) => p.poly.map((q) => p.origin.map((v, i) => v + q[0] * p.a1[i] + q[1] * p.a2[i])), goc = (p) => { const V = xx(p); return V.flatMap((v, i) => { const w = V[(i + 1) % V.length], t = (-1.0825 - v[0]) / (w[0] - v[0]); return t >= 0 && t < 1 ? [v[2] + t * (w[2] - v[2])] : []; }); };      // đường bao cắt đường bẻ (lưng thanh cánh x = -(1 + 0,0825): 87,5 - 12 + 7 mm)
    const u = goc(c), v = goc(x); assert.ok(u.length === 2 && v.length === 2, 'hai phần phải gặp nhau ở góc lưng thanh cánh'); assert.ok(Math.abs(Math.min(...u) - Math.min(...v)) < 5e-4 && Math.abs(Math.max(...u) - Math.max(...v)) < 5e-4);
    const y = { ...a, members: a.members.map((m) => ({ ...m })), bm_tay: [...(a.bm_tay || [])] }; S.datBanMa(y, x, 'mot', { t_mm: 10 }); S.datBanMa(y, c, 'mot', { t_mm: 8 });
    const R = banMa(y.members, y.sections, y.bm_tay, { sat: true }).plates.filter((p) => p.be && p.nut === x.nut); assert.deepEqual(R.map((p) => p.t_mm), [8, 8]);      // đổi chiều dày một phần thì cả tấm đổi
  }
  assert.equal(ho.length, 0, `đầu thanh hở: ${ho}`);
  // 4 mặt cột giống nhau trừ chỗ lắp xà: bản mã mặt cột không bắt xà xoay 90° phải trùng bản mã mặt kế tiếp (hình, bu lông, chiều dày)
  { const q = (p) => [-p[1], p[0], p[2]], kc = (u, v) => Math.hypot(...u.map((x, i) => x - v[i])), T = new Map(a.members.map((m) => [m.id, m])), xa = (p) => p.be || p.members.some((i) => T.get(i).xa), P = a.plates.filter((p) => p.mat_cot && p.kind === 'gusset'); let n = 0;
    const anh = (m) => a.members.find((x) => x.rule === 'face' && ((kc(x.p1, q(m.p1)) < 4e-3 && kc(x.p2, q(m.p2)) < 4e-3) || (kc(x.p2, q(m.p1)) < 4e-3 && kc(x.p1, q(m.p2)) < 4e-3)));
    for (const p of P) { if (xa(p)) continue; const M = p.members.map((i) => anh(T.get(i)).id).sort((x, y) => x - y).join(), o = P.find((x) => !xa(x) && x.members.join() === M && kc(x.node, q(p.node)) < 5e-3); if (!o) continue; n++;
      assert.equal(o.t_mm, p.t_mm); assert.equal(o.bu.length, p.bu.length); p.bu.forEach((b, i) => assert.ok(kc(q(b.v), o.bu[i].v) < 1.5e-3, `bản mã ${p.members} - ${o.members}`)); }
    assert.ok(n > 150, `chỉ so được ${n}`); }
  // mũi xà trên cùng: bản mã nằm ngang trên cánh ngang của hai thanh biên nối hai mặt bên
  const mui = a.plates.filter((p) => p.canh2); assert.equal(mui.length, 1); assert.deepEqual(mui[0].members, [1217, 1218]); assert.ok(Math.abs(mui[0].n[2] - 1) < 1e-6 && mui[0].tu);
  assert.equal(muiHo(a.members, a.sections, a.plates, a.bolts).length, 0); assert.equal(muiHo(a.members, a.sections, a.plates.filter((p) => !p.canh2), a.bolts.filter((b) => a.plates[b.bm] !== mui[0])).length, 1);
  { const y = structuredClone(a), tinh = () => banMa(y.members, y.sections, y.bm_tay, { sat: true });
    S.datBanMa(y, mui[0], 'xoay', { t_mm: 8 }); let q = tinh().plates.filter((p) => p.canh2); assert.equal(q.length, 1); assert.equal(q[0].t_mm, 8); assert.ok(q[0].sua_tay);
    goCham(y); q = y.plates.filter((p) => p.canh2); assert.equal(q.length, 1); assert.equal(q[0].t_mm, 8);                       // sửa tay giữ nguyên khi gỡ lại
    S.datBanMa(y, q[0], 'xoay', { xoa: true }); assert.equal(tinh().plates.filter((p) => p.canh2).length, 0); }
  { // thêm tay trên cánh còn lại: thanh ngang mặt cột ở góc cột, 4 mặt giống nhau
    const y = structuredClone(a), goc4 = (x) => { for (const j of [0, 1]) if (y.members.some((l) => l.rule === 'leg' && Math.hypot(...l.p1.map((v, i) => v - (j ? x.p2 : x.p1)[i])) < 1e-3)) return j; return -1; }, m = y.members.find((x) => x.rule === 'face' && !x.xa && Math.abs(x.p1[2] - x.p2[2]) < 1e-3 && goc4(x) >= 0 && cungMat2(y.members, y.sections, x, goc4(x)).length > 1), k = goc4(m), E = cungMat2(y.members, y.sections, m, k), t = datCanh2(y.members, y.sections, y.plates, y.bolts, E); assert.ok(t && t.bu.length >= E.length);
    const ref = { node: k ? m.p2 : m.p1, n: matCanh2(m, k, y.sections).n, members: E.map((e) => e.m.id), canh2: true }, n = S.datBanMa(y, ref, 'xoay', { buoc: true, t_mm: t.t_mm, bu: t.bu }), R = banMa(y.members, y.sections, y.bm_tay, { sat: true }), q = R.plates.filter((p) => p.canh2 && !p.tu); assert.equal(n, 4); assert.equal(q.length, 4);
    const l = lopBuLong(y.members, y.sections, R.plates, R.bolts); R.bolts.forEach((b, i) => { if (q.includes(R.plates[b.bm])) assert.ok(l[i] >= 2); }); assert.equal(t.can, 0); assert.ok(!R.warnings.some((w) => /cánh còn lại/.test(w))); }
  // thanh chéo trong tiết diện xà: mỗi đầu một bản mã bẻ góc nối vào thanh đứng; sửa chiều dày rồi gỡ lại vẫn giữ
  const c7 = a.plates.filter((p) => p.be && p.members.includes(1207)); assert.deepEqual(c7.map((p) => p.be.phan).sort(), ['do', 'do', 'thanh', 'thanh']);
  { const y = structuredClone(a); S.datBanMa(y, c7[0], 'mot', { t_mm: 8 }); const T = (P) => P.filter((p) => p.nut === c7[0].nut && p.be && p.members.includes(1207)).map((p) => p.t_mm);
    assert.deepEqual(T(banMa(y.members, y.sections, y.bm_tay, { sat: true }).plates), [8, 8]); goCham(y); assert.deepEqual(T(y.plates), [8, 8]);
    const l = lopBuLong(y.members, y.sections, y.plates, y.bolts); assert.ok(y.bolts.every((b, i) => b.id !== 1207 || l[i] > 1)); }
  const lui = (m, k) => Math.hypot(...(k ? m.p2d || m.p2 : m.p1d || m.p1).map((v, i) => v - (k ? m.p2 : m.p1)[i]));
  for (const m of a.members.filter((x) => x.rule === 'face')) for (const x of S.doiXung(a.members, m, 'xoay')) assert.ok(Math.abs(lui(m, 0) - lui(x.m, x.doi ? 1 : 0)) < 2e-3, `thanh ${m.id} - ${x.m.id}`);
  const b = { ...a, members: a.members.map((m) => ({ ...m })) }; goCham(b);
  assert.deepEqual(b.members, a.members); assert.deepEqual(b.plates, a.plates); assert.ok(kiemHet(b.members, b.sections, b.plates).length <= L.length);
});

test('kiểm đầu bu lông: cấn thanh, cấn bu lông khác, khe có tấm đệm', () => {
  const lib = js.sections, m = (id, p1, p2) => ({ id, section: 'L60X5', rule: 'face', variant: 'in+', p1, p2, length: 2, g: [30, 0], e1: [0, 0, 1], e2: [0, 1, 0], frames: { 'in+': [[0, 0, 1], [0, 1, 0]] }, chamfer1: false, chamfer2: false });
  const a = m(1, [0, 0, 0], [2, 0, 0]), bu = (x, z = 0, y = 0) => ({ id: 1, p: [x, y, z], axis: [0, 1, 0], nut: [0, 1, 0], d_mm: 16, kind: 'member', dau: 0 });
  const dem = (M, B, P = []) => canBuLong(M, lib, P, B);
  assert.equal(dem([a], [bu(1)]).length, 0);
  assert.ok(dem([a], [bu(1, -0.018)]).some((c) => c.b === 1));                              // quá sát lưng: cấn cánh còn lại của chính nó
  assert.equal(dem([a], [bu(1), bu(1.05)]).length, 0); assert.equal(dem([a], [bu(1), bu(1.025)]).filter((c) => c.i2 !== undefined).length, 1);
  const p = { kind: 'gusset', node: [1, 0, 0], members: [1], t_mm: 6, origin: [1, -0.012, 0], a1: [1, 0, 0], a2: [0, 0, 1], thick_dir: [0, 1, 0], poly: [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.02], [-0.1, 0.02]] };
  assert.ok(dem([a], [bu(1)], [p]).some((c) => c.bm === 0));                                // bản mã hở 6 mm: đầu bu lông nằm trong khe
  const F = demKhe([a], lib, [p], [bu(1)]); assert.equal(F.length, 1); assert.equal(F[0].t_mm, 6); assert.equal(dem([a], [bu(1)], [p, ...F]).length, 0);
});
test('thanh vách nhiều đoạn: hai nửa thẳng hàng, lưng cùng một phía (trước và sau khi gỡ chạm)', () => {
  const kt = (d, ten) => {
    const tr = (m) => { const a = m.p1d || m.p1, b = m.p2d || m.p2, v = b.map((x, i) => x - a[i]), l = Math.hypot(...v); return { a, b, u: v.map((x) => x / l) }; }, c = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), P = d.members.filter((m) => m.rule === 'plan'); let n = 0;
    P.forEach((a, i) => { for (const b of P.slice(i + 1)) {
      const k = [a.p1, a.p2].findIndex((p) => near(p, b.p1, 1e-4) || near(p, b.p2, 1e-4)); if (k < 0 || a.section !== b.section) continue;
      const t = (m) => { const v = m.p2.map((x, j) => x - m.p1[j]), l = Math.hypot(...v); return v.map((x) => x / l); }; if (Math.abs(c(t(a), t(b))) < 0.9999) continue;
      n++; assert.ok(Math.abs(c(tr(a).u, tr(b).u)) > 0.9999, `${ten}: ${a.id} - ${b.id} gãy khúc`); assert.ok(c(a.e1, b.e1) > 0.999 && c(a.e2, b.e2) > 0.999, `${ten}: ${a.id} - ${b.id} lưng ngược phía`);
    } });
    assert.ok(n >= 14, `${n} cặp`);
  };
  kt(js, 'dựng'); const g = structuredClone(js); goCham(g); kt(g, 'gỡ chạm');
  // giao hai thanh chéo vách: 1 bu lông kẹp đủ 2 thanh, không cấn thép
  const by = new Map(g.members.map((m) => [m.id, m])), lop = lopBuLong(g.members, g.sections, g.plates, g.bolts), X = g.bolts.map((b, i) => i).filter((i) => g.bolts[i].kind === 'cross' && by.get(g.bolts[i].id).rule === 'plan');
  assert.equal(X.length, 15); assert.ok(X.every((i) => { const b = g.bolts[i]; return lop[i] >= 2 && Math.abs(b.kep[1] - b.kep[0] - b.t_mm) < 1; }), 'bu lông giao phải kẹp hết 2 cánh + tấm đệm');
  assert.ok(!canBuLong(g.members, g.sections, g.plates, g.bolts).some((c) => X.includes(c.i) || X.includes(c.i2)));
});
test('chân cột sơ bộ khi thanh cánh bắt đầu ở cao độ 0; thanh nhiều đoạn là một thanh liền', () => {
  // phần dưới của NC111-32, hạ xuống cao độ 0
  const d = structuredClone(js), z0 = Math.min(...d.members.map((m) => Math.min(m.p1[2], m.p2[2]))); d.members = d.members.filter((m) => Math.max(m.p1[2], m.p2[2]) < z0 + 6.5);
  for (const m of d.members) for (const f of ['p1', 'p2', 'p1d', 'p2d']) if (m[f]) m[f] = [m[f][0], m[f][1], +(m[f][2] - z0).toFixed(6)];
  goCham(d);
  const de = d.plates.filter((p) => p.kind === 'de' && p.t_mm === 40), suon = d.plates.filter((p) => p.chan || (p.kind === 'de' && p.t_mm < 40)), lo = d.bolts.filter((b) => b.neo);
  assert.equal(de.length, 4); assert.equal(suon.length, 12); assert.equal(lo.length, 16);
  assert.deepEqual(kiemHet(d.members, d.sections, d.plates).filter((c) => c.p[2] < 1), []); assert.deepEqual(canBuLong(d.members, d.sections, d.plates, d.bolts).filter((c) => c.p[2] < 1), []);
  for (const l of d.members.filter((m) => m.rule === 'leg' && Math.min(m.p1[2], m.p2[2]) < 0.01)) assert.ok(d.bolts.filter((b) => b.id === l.id && b.kind === 'plate_leg' && b.p[2] < 1).length >= l.bolt.count);
  const x = js.members.find((m) => m.rule === 'plan' && thanhLien(js.members, m.id).length === 2); assert.ok(x); const L = thanhLien(js.members, x.id); assert.deepEqual(thanhLien(js.members, L[1].id).map((m) => m.id).sort(), L.map((m) => m.id).sort());
});

test('chân cột: có bản đế và đủ 3 sườn kể cả khi chân thiếu thanh xiên', () => {
  const chan = (m) => m.rule === 'face' && Math.min(m.p1[2], m.p2[2]) < 20.01;
  for (const bo of [(m) => chan(m) && m.variant.startsWith('in'), chan]) {
    const d = structuredClone(js); d.members = d.members.filter((m) => Math.max(m.p1[2], m.p2[2]) < 23 && !bo(m)); goCham(d);
    assert.equal(d.plates.filter((p) => p.kind === 'de' && p.t_mm === 40).length, 4); assert.equal(d.plates.filter((p) => p.chan || (p.kind === 'de' && p.t_mm < 40)).length, 12);
    assert.deepEqual(kiemHet(d.members, d.sections, d.plates).filter((c) => c.p[2] < 20.8), []); assert.deepEqual(canBuLong(d.members, d.sections, d.plates, d.bolts).filter((c) => c.p[2] < 20.8), []);
  }
});

test('mối nối thanh cánh dài quá: tự xếp 2 hàng bu lông so le, đủ khoảng cách', () => {
  const d = structuredClone(js); d.members = d.members.filter((m) => Math.max(m.p1[2], m.p2[2]) < 27.9); for (const c of capNoi(d.members)) c.tren.bolt = { size: 'M24', d_mm: 24, count: 12 };
  goCham(d); const T = d.members.filter((m) => m.noi), trong = (c) => c.p[2] > 23 && c.p[2] < 25.5; assert.equal(T.length, 4);
  for (const m of T) {
    assert.deepEqual(m.noi.g2, [55, 110]); const P = d.plates.filter((p) => p.noi === m.id && p.kind === 'noi'), B = d.bolts.filter((b) => b.noi === m.id); assert.equal(B.length, 24);
    for (const b of B) for (const c of B) if (b !== c && b.bm === c.bm) assert.ok(near2(b.p, c.p) > 0.0719, 'khoảng cách bu lông');      // 3d = 72 mm
    for (const b of B) { const p = d.plates[b.bm], v = b.p.map((x, i) => x - p.origin[i]), q = [p.a1, p.a2].map((a) => a.reduce((t, x, i) => t + x * v[i], 0)); assert.ok(cachMep(q, p.poly) >= 0.0319, 'cách mép bản nối'); }
    assert.ok(12 + P.find((p) => p.thep_goc).manh[0][1][0] * 1000 - m.noi.g2[1] >= 32 - 1e-6, 'cách mép thép góc trong');
  }
  assert.deepEqual(kiemHet(d.members, d.sections, d.plates).filter(trong), []); assert.deepEqual(canBuLong(d.members, d.sections, d.plates, d.bolts).filter(trong), []);
  const l = lopBuLong(d.members, d.sections, d.plates, d.bolts); d.bolts.forEach((b, i) => { if (b.noi) assert.equal(l[i], 3); });
});

test('bảng chân cột: đổi bản đế, lỗ neo, sườn, bu lông; bỏ bản đế; về mặc định', () => {
  const d = structuredClone(js); d.members = d.members.filter((m) => Math.max(m.p1[2], m.p2[2]) < 23); goCham(d);
  const ids = [...gocChan(d.members).values()].map((c) => c.l.id), cu = [d.plates, d.bolts], sua = (v, x = d) => { suaChan(x, ids, v); Object.assign(x, banMa(x.members, x.sections, x.bm_tay, { sat: true })); return x; }; assert.equal(ids.length, 4);
  const duoi = (c) => c.p[2] < 20.9, sach = (x) => { assert.deepEqual(kiemHet(x.members, x.sections, x.plates).filter(duoi), []); assert.deepEqual(canBuLong(x.members, x.sections, x.plates, x.bolts).filter(duoi), []); const l = lopBuLong(x.members, x.sections, x.plates, x.bolts); x.bolts.forEach((b, i) => { if (!b.neo && duoi(b)) assert.ok(l[i] >= 2); }); };
  sua({ a: 600, b: 550, day: 50, hole: 72, lung: 220, suon: 16, cao: 700, n: 7, d: 20 }); sach(d);
  const D4 = d.plates.filter((p) => p.ban_de), N4 = d.bolts.filter((b) => b.neo), F = d.plates.filter((p) => p.chan); assert.equal(D4.length, 4); assert.equal(N4.length, 16); assert.equal(F.length, 8);
  for (const p of D4) { assert.deepEqual(p.poly[2], [0.6, 0.55]); assert.equal(p.t_mm, 50); const L = N4.filter((b) => b.id === p.members[0]).map((b) => [p.a1, p.a2].map((a) => Math.round(1000 * a.reduce((t, x, i) => t + x * (b.p[i] - p.origin[i]), 0)))).sort((a, b) => a[0] - b[0] || a[1] - b[1]); assert.deepEqual(L, [[100, 100], [100, 450], [500, 100], [500, 450]]); }      // đổi cạnh: lỗ vẫn cách mép 100
  assert.ok(N4.every((b) => b.hole_mm === 72)); for (const p of F) { assert.equal(p.t_mm, 16); assert.equal(p.leg_bolts, 7); assert.ok(p.bu.every((b) => b.d === 20)); }
  sua({ ca: 200 }); assert.ok(banMa(d.members, d.sections, d.bm_tay, { sat: true }).warnings.some((w) => /lỗ neo.*đè lên/.test(w)));
  const giu = structuredClone(d); goCham(giu); assert.equal(giu.plates.find((p) => p.ban_de).t_mm, 50); sach(giu);                       // gỡ lại vẫn giữ phần sửa
  for (const [v, loi] of [[{ a: 300 }, /nằm ngoài bản đế/], [{ ca: 560 }, /quá gần mép/], [{ cao: 300 }, /cao ít nhất/], [{ n: 1 }, /từ 2 tới 12/]]) assert.throws(() => suaChan(structuredClone(d), ids, v), loi);
  sua(null); assert.deepEqual(d.plates, cu[0]); assert.deepEqual(d.bolts, cu[1]);
  sua({ co: false }); goCham(d); assert.equal(d.plates.filter((p) => p.kind === 'de' || p.chan).length, 0); assert.equal(d.bolts.filter((b) => b.neo).length, 0); sach(d);
  sua({ co: true }); goCham(d); assert.equal(d.plates.filter((p) => p.ban_de).length, 4); sach(d);
});
