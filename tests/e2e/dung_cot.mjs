// Thử phần mềm "Dựng cột 3D" (Electron) như người dùng: tạo 2 cột, sửa, tự lưu, đóng mở lại, gửi, nhận, xóa.
//   (cd app && npm install) ; xvfb-run -a node tests/e2e/dung_cot.mjs [thư mục ảnh]
//   DUNG_COT_EXE=<đường dẫn exe>: thử bản đã đóng gói thay cho mã nguồn
import { createRequire } from 'module';
import { resolve } from 'path';
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, utimesSync } from 'fs';
import { tmpdir } from 'os';
import assert from 'assert/strict';
const { _electron } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../../', import.meta.url).pathname, OUT = process.argv[2], TMP = mkdtempSync(resolve(tmpdir(), 'dung-')), KHO = TMP + '/Cột của tôi';
const DXF = ROOT + 'data/NC111-32.dxf', PDF = ROOT + 'data/TIET_DIEN_NC111-32.pdf', errs = [];
let el, page;
async function mo(...them) {
  const args = ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...them];
  el = await _electron.launch({ args: [ROOT + 'app', ...args], executablePath: createRequire(ROOT + 'app/main.cjs')('electron'), env: { ...process.env, DUNG_COT_KHO: KHO, DUNG_COT_DATA: TMP + '/data' } });
  page = await el.firstWindow();
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('request', (r) => { if (!/^(app|data|blob):/.test(r.url())) errs.push('mạng: ' + r.url()); });
  await page.waitForFunction(() => window.__ready && /Phiên bản/.test(document.getElementById('nhaBan').textContent));
}
const dong = async () => { const p = el.waitForEvent('close'); await el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {}); await p; };
const shot = (n) => OUT && page.screenshot({ path: `${OUT}/${n}.png` });
const M = (id) => page.evaluate((i) => { const m = window.__dung.data().members.find((x) => x.id === i); return m && JSON.parse(JSON.stringify(m)); }, id);
const G = (id) => page.evaluate((i) => { const g = window.__app.meshes.get(i).geometry; g.computeBoundingBox(); return [...g.boundingBox.min.toArray(), ...g.boundingBox.max.toArray()]; }, id);
const all = () => page.evaluate(() => JSON.stringify(window.__dung.data()));
const sel = (id) => page.evaluate((i) => window.__app.select(i), id);
const txt = (s) => page.locator(s).innerText();
const luuXong = () => page.waitForFunction(() => document.getElementById('luuTt').textContent === 'Đã lưu');
const veDs = async () => { await page.click('#veDs'); await page.locator('#nha').waitFor(); await page.waitForTimeout(150); };
const the = (ten) => page.locator('#nhaDs li').filter({ has: page.locator('b', { hasText: new RegExp('^' + ten + '$') }) });
async function taoCot(ten) {
  await page.click('#nhaMoi'); await page.setInputFiles('#mIn', [DXF]); assert.ok(await page.locator('#mTao').isDisabled());
  await page.setInputFiles('#mIn', [PDF]); if (ten) await page.fill('#mTen', ten);
  if (!ten) await shot('w_1_moi');
  await page.click('#mTao'); await page.waitForFunction(() => /Đã dựng/.test(document.getElementById('daMsg').textContent), null, { timeout: 60000 }); await luuXong();
}

await mo(); await shot('w_0_trong');
// file sai
await page.click('#nhaMoi');
await page.setInputFiles('#mIn', { name: 'a.dwg', mimeType: 'x/y', buffer: Buffer.from('x') }); assert.match(await txt('#mMsg'), /DWG/);
await page.setInputFiles('#mIn', [{ name: 'a.dxf', mimeType: 'text/plain', buffer: Buffer.from('0\nEOF\n') }, PDF].map((f) => (typeof f === 'string' ? { name: 'b.pdf', mimeType: 'application/pdf', buffer: readFileSync(f) } : f)));
await page.click('#mTao'); await page.waitForFunction(() => /Không dựng/.test(document.getElementById('mMsg').textContent)); assert.equal(readdirSync(KHO).length, 0);
await page.locator('#dlgMoi [data-dong]').click();
await taoCot(); await shot('w_2_dung');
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
// góp ý nằm trong file cột
await page.evaluate(() => { const A = window.__app; A.fb.items.push({ no: 1, text: 'thử góp ý', target: { text: 'thanh' }, face: 'mặt trước', point_mm: [0, 0, 0], point_m: [0, 0, 0] }); A.hooks.fbLuu(); });
// đóng ngay khi chưa kịp tự lưu: phần mềm phải lưu nốt rồi mới đóng
const d2 = await all(); assert.notEqual(d2, d1); await dong();
await mo(); await page.waitForTimeout(200); await shot('w_3_ds');
assert.match(await the('NC111-32').innerText(), /664 thanh · cao/);
await the('NC111-32').locator('.mo').click(); await luuXong();
assert.equal(await all(), d2); assert.equal(await page.evaluate(() => window.__app.fb.items[0].text), 'thử góp ý');
await sel(585); await page.selectOption('#sPham', 'xoay'); await page.click('#sGoc'); assert.equal((await M(585)).section, a0.section);
// cột thứ hai độc lập với cột thứ nhất
await luuXong(); const d3 = await all(); await veDs(); await taoCot('Cột số 2');
assert.equal(await page.evaluate(() => window.__app.fb.items.length + window.__dung.undoCount()), 0);
await sel(600); await page.click('#sXoa'); await luuXong(); await veDs();
await the('NC111-32').locator('.mo').click(); await luuXong(); assert.equal(await all(), d3);
// file bị người khác thay trong lúc đang mở -> lưu thành bản riêng
const f1 = KHO + '/NC111-32.cot', cu = readFileSync(f1); writeFileSync(f1, cu); utimesSync(f1, new Date(), new Date(Date.now() + 5000));
await sel(585); await page.click('#sLung'); await luuXong(); assert.match(await txt('#daMsg'), /cột riêng/); assert.deepEqual(readFileSync(f1), cu);
await veDs();
// gửi, nhận, đổi tên, nhân bản, xóa, tìm (hộp thoại Windows được giả lập)
const goi = TMP + '/gui.cot';
await el.evaluate(({ dialog, shell }, p) => { dialog.showSaveDialog = async () => ({ filePath: p }); dialog.showOpenDialog = async () => ({ filePaths: [p] }); dialog.showMessageBoxSync = () => 0; shell.showItemInFolder = () => {}; }, goi);
await the('Cột số 2').getByText('Gửi…').click(); await page.waitForFunction(() => /bản để gửi/.test(document.getElementById('nhaMsg').textContent));
await page.click('#nhaNhan'); await the('gui').waitFor();
await the('gui').getByText('Đổi tên').click(); await page.fill('#tenMoi', 'Cột "3"'); await page.locator('#dlgTen').getByText('Đổi tên').click(); await the('Cột 3').waitFor();
await the('Cột 3').getByText('Nhân bản').click(); await the('Cột 3 - bản sao').waitFor();
await the('Cột 3 - bản sao').getByText('Xóa').click(); await the('Cột 3 - bản sao').waitFor({ state: 'detached' });
await page.fill('#nhaTim', 'cot so'); assert.equal(await page.locator('#nhaDs li').count(), 1); await page.fill('#nhaTim', ''); await shot('w_4_ds');
await dong();
// nhấn đúp file .cot
await mo(goi); await page.waitForFunction(() => window.__dung.cot()); await luuXong(); assert.equal(await page.evaluate(() => window.__dung.cot().ten), 'gui'); await dong();
console.log('Kho:', readdirSync(KHO).join(' | ')); console.log('ERRORS', errs.length ? errs : 'none'); assert.equal(errs.length, 0);
