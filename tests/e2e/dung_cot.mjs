// Thử app "Dựng cột" (dist/Dung_cot_3D.html) như người dùng: mở DXF + PDF, sửa, hoàn tác, lưu, mở lại.
//   node tools/build_standalone.mjs --dung && node tests/e2e/dung_cot.mjs [thư mục ảnh]
import { createRequire } from 'module';
import { resolve } from 'path';
import { readFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import assert from 'assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../../', import.meta.url).pathname, OUT = process.argv[2], TMP = mkdtempSync(resolve(tmpdir(), 'dung-'));
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await br.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) errs.push('mạng: ' + r.url()); });
page.on('dialog', (d) => d.accept());
const shot = (n) => OUT && page.screenshot({ path: `${OUT}/${n}.png` });
const M = (id) => page.evaluate((i) => { const m = window.__dung.data().members.find((x) => x.id === i); return m && JSON.parse(JSON.stringify(m)); }, id);
const G = (id) => page.evaluate((i) => { const g = window.__app.meshes.get(i).geometry; g.computeBoundingBox(); return [...g.boundingBox.min.toArray(), ...g.boundingBox.max.toArray()]; }, id);
const all = () => page.evaluate(() => JSON.stringify(window.__dung.data()));
const sel = (id) => page.evaluate((i) => window.__app.select(i), id);
const txt = (s) => page.locator(s).innerText();

await page.goto('file://' + ROOT + 'dist/Dung_cot_3D.html');
await page.waitForFunction(() => window.__ready);
await shot('dc_0_trong');
await page.selectOption('#colorBy', 'type');                 // chưa có mô hình: không được lỗi
await page.selectOption('#colorBy', 'section');
await page.setInputFiles('#daIn', [ROOT + 'data/NC111-32.dxf']);
assert.match(await txt('#daMsg'), /Chọn thêm file PDF/);
await page.setInputFiles('#daIn', [ROOT + 'data/TIET_DIEN_NC111-32.pdf']);
await page.waitForFunction(() => /Đã dựng|Không dựng/.test(document.getElementById('daMsg').textContent), null, { timeout: 60000 });
assert.match(await txt('#daMsg'), /Đã dựng 664 thanh/);
await shot('dc_1_dung');
const d0 = await all();
assert.equal(JSON.parse(d0).plates.length, 154); assert.equal(JSON.parse(d0).bolts.length, 1280);

// kéo đầu thanh: 4 mặt cùng đổi, dài thêm đúng 100 mm
await sel(585); await shot('dc_2_chon');
const n4 = (await txt('#sDs')).match(/\d+/g).slice(1).map(Number); assert.equal(n4.length, 4);
const a0 = await M(n4[3]), g0 = await G(n4[3]);
await page.fill('#sKeo', '100'); await page.click('#sKeoOk');
assert.ok(Math.abs((await M(n4[3])).length - a0.length - 0.1) < 2e-4); assert.notDeepEqual(await G(n4[3]), g0);
// đổi tiết diện, trong/ngoài, lưng, dịch, vát, bu lông
await page.selectOption('#sSec', 'L90X7'); assert.equal((await M(n4[1])).section, 'L90X7');
const v0 = (await M(585)).variant; await page.click('#sNgoai'); assert.notEqual((await M(585)).variant.slice(0, 2), v0.slice(0, 2));
await page.click('#sLung'); assert.notEqual((await M(n4[2])).variant.slice(-1), v0.slice(-1));
await page.fill('#sDich', '10'); await page.click('#sDichOk');
await page.locator('#sVat0').click();
await page.fill('#sBuN', '3'); await page.locator('#sBuN').press('Tab'); assert.equal((await M(585)).bolt.count, 3);
await page.fill('#sBuN', '-2'); await page.locator('#sBuN').press('Tab'); assert.match(await txt('#daMsg'), /từ 0 đến 12/); assert.equal((await M(585)).bolt.count, 3);
// tiết diện thanh cánh đổi -> thanh trên mặt cột ép lại
const leg = await page.evaluate(() => window.__dung.data().members.find((m) => m.type === 'C' && m.p1[0] > 0 && m.p1[1] > 0).id);
await sel(leg); await page.selectOption('#sSec', 'HL175X12'); await shot('dc_3_canh');
// xóa, thêm
await sel(600); await page.selectOption('#sPham', 'mot'); await page.click('#sXoa');
assert.equal(await M(600), undefined); assert.equal(await page.evaluate(() => window.__app.meshes.size), 663);
const nu = await page.evaluate(() => window.__dung.undoCount());
while (!(await page.locator('#daUndo').isDisabled())) await page.click('#daUndo');
assert.equal(await all(), d0);                                 // hoàn tác hết = đúng như lúc đầu
for (let i = 0; i < nu; i++) await page.click('#daRedo');
assert.equal(await page.evaluate(() => window.__app.meshes.size), 663);
const d1 = await all();
// kiểm chạm
await page.click('#sCham'); await page.waitForFunction(() => /cặp/.test(document.getElementById('chamMsg').textContent) && !/Tìm/.test(document.getElementById('chamMsg').textContent));
console.log('Chạm:', await txt('#chamMsg'));
await page.locator('#chamList button').first().click(); await page.waitForTimeout(200); await shot('dc_4_cham');
// thêm thanh bằng 2 lần nhấn lên mô hình
await page.click('#sThem');
const px = await page.evaluate(() => {
  const A = window.__app, m = window.__dung.data().members.find((x) => x.type === 'C' && x.p1[0] > 0 && x.p1[1] < 0), o = window.__dung.data().members.find((x) => x.type === 'C' && x.p1[0] < 0 && x.p1[1] < 0 && x.p1[2] === m.p1[2]);
  const V = A.THREE.Vector3, t = new V(0, m.p1[1], m.p1[2]);
  A.controls.target.copy(t); A.camera.position.set(0, m.p1[1] - 9, m.p1[2] + 1); A.controls.update(); A.camera.updateMatrixWorld();
  const r = document.querySelector('#view canvas').getBoundingClientRect();
  return [m, o].map((q) => { const v = new V(...q.p1.map((c, i) => c + (q.p2[i] - q.p1[i]) * 0.05)).project(A.camera); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; });
});
await page.mouse.click(...px[0]); assert.match(await txt('#daMsg'), /nút thứ hai/);
await page.mouse.click(...px[1]); assert.match(await txt('#daMsg'), /Thêm thanh/);
assert.equal(await page.evaluate(() => window.__app.meshes.size), 664); await shot('dc_5_them');
// lưu, tải lại trang, mở lại
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#daSave')]);
const f = resolve(TMP, dl.suggestedFilename()); await dl.saveAs(f); console.log('File dự án:', dl.suggestedFilename(), (readFileSync(f).length / 1e6).toFixed(1), 'MB');
const d2 = await all(); assert.notEqual(d2, d1);
await page.reload(); await page.waitForFunction(() => window.__ready);
await page.setInputFiles('#daOpen', f); await page.waitForFunction(() => /Đã mở/.test(document.getElementById('daMsg').textContent));
assert.equal(await all(), d2);
await sel(585); await page.selectOption('#sPham', 'xoay'); await page.click('#sGoc'); assert.equal((await M(585)).section, a0.section);
// file sai
await page.setInputFiles('#daIn', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); assert.match(await txt('#daMsg'), /Không nhận file/);
await page.setInputFiles('#daIn', [{ name: 'a.dxf', mimeType: 'text/plain', buffer: Buffer.from('0\nEOF\n') }, { name: 'b.pdf', mimeType: 'application/pdf', buffer: readFileSync(ROOT + 'data/TIET_DIEN_NC111-32.pdf') }]);
await page.waitForFunction(() => /Không dựng/.test(document.getElementById('daMsg').textContent)); console.log(await txt('#daMsg'));
await page.keyboard.press('Escape');
console.log('ERRORS', errs.length ? errs : 'none'); await br.close(); assert.equal(errs.length, 0);
