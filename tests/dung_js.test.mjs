// So bản dựng JavaScript (web/dung) với kết quả Python đã duyệt (web/data/scene.json) trên cột NC111-32.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as R } from 'fs';
import { docPdf } from '../web/dung/doc_pdf.js';
import { dung } from '../web/dung/dung.js';
import * as S from '../web/dung/sua.js';

const at = (p) => new URL('../' + p, import.meta.url), dxf = R(at('data/NC111-32.dxf'), 'latin1');
const lines = await docPdf(R(at('data/TIET_DIEN_NC111-32.pdf'))), js = dung(dxf, lines, 'x'), py = JSON.parse(R(at('web/data/scene.json')));
const near = (a, b, e) => (typeof b === 'number' ? Math.abs(a - b) <= e : Array.isArray(b) ? a?.length === b.length && b.every((v, i) => near(a[i], v, e))
  : b && typeof b === 'object' ? a && Object.keys(b).every((k) => near(a[k], b[k], e)) : a === b);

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
