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
// chữ của cột trước còn trên màn hình -> xóa để khỏi tưởng cột mới đã mở / lưu xong
const xoaChu = () => page.evaluate(() => { for (const i of ['daMsg', 'luuTt']) document.getElementById(i).textContent = ''; });
async function taoCot(ten, go) {
  await page.click('#nhaMoi'); await page.setInputFiles('#mIn', [DXF]); assert.ok(await page.locator('#mTao').isDisabled());
  await page.setInputFiles('#mIn', [PDF]); if (ten) await page.fill('#mTen', ten);
  if (!ten) await shot('w_1_moi');
  await page.setChecked('#mGo', !!go);
  await xoaChu(); await page.click('#mTao'); await page.waitForFunction(() => /Đã dựng/.test(document.getElementById('daMsg').textContent), null, { timeout: 60000 }); await luuXong();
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
// thanh liền: chọn một đoạn thấy cả thanh, đổi tiết diện thì các đoạn đổi theo
const lien = await page.evaluate(() => { const L = window.__app.hooks.lien; return L(window.__dung.data().members.find((m) => m.rule === 'plan' && L(m.id).length === 2).id).map((m) => m.id); });
await sel(lien[0]); assert.match(await txt('#iTable'), new RegExp(`Thanh liền.*đoạn ${lien.join(' \\+ ')}`)); await page.selectOption('#sPham', 'mot'); await page.selectOption('#sSec', 'L90X7'); assert.equal((await M(lien[1])).section, 'L90X7'); await page.selectOption('#sPham', 'xoay');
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
await xoaChu(); await the('NC111-32').locator('.mo').click(); await luuXong();
assert.equal(await all(), d2); assert.equal(await page.evaluate(() => window.__app.fb.items[0].text), 'thử góp ý');
await sel(585); await page.selectOption('#sPham', 'xoay'); await page.click('#sGoc'); assert.equal((await M(585)).section, a0.section);
// cột thứ hai độc lập với cột thứ nhất
await luuXong(); const d3 = await all(); await veDs(); await taoCot('Cột số 2');
assert.equal(await page.evaluate(() => window.__app.fb.items.length + window.__dung.undoCount()), 0);
await sel(600); await page.click('#sXoa'); await luuXong(); await veDs();
await xoaChu(); await the('NC111-32').locator('.mo').click(); await luuXong(); assert.equal(await all(), d3);
// file bị người khác thay trong lúc đang mở -> lưu thành bản riêng
const f1 = KHO + '/NC111-32.cot', cu = readFileSync(f1); writeFileSync(f1, cu); utimesSync(f1, new Date(), new Date(Date.now() + 5000));
await sel(585); await page.click('#sLung'); await luuXong(); assert.match(await txt('#daMsg'), /cột riêng/); assert.deepEqual(readFileSync(f1), cu);
await veDs();
// ---- sửa từng bu lông và bản mã
await xoaChu(); await the('Cột số 2').locator('.mo').click(); await luuXong();
const T = (fn, x) => page.evaluate(fn, x), e0 = await all();
const px3 = (p, lui) => T(([q, l]) => { const A = window.__app, V = A.THREE.Vector3, t = new V(...q); A.controls.target.copy(t); A.camera.position.copy(t).add(new V(...l)); A.controls.update(); A.camera.updateMatrixWorld(); const r = document.querySelector('#view canvas').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [p, lui]);
const bl = await T(() => { const D = window.__dung.data(), g = new Set(D.members.filter((m) => m.rule === 'face' && m.face === '-y').map((m) => m.id)); return D.bolts.find((b) => b.kind === 'member' && g.has(b.id) && b.stt === 1); });
await page.mouse.click(...await px3(bl.p, [0, -0.5, 0]));              // nhấn đúng con bu lông trên mô hình
assert.equal(await T(() => window.__app.state.selected), bl.id); assert.equal(await page.locator('#bBang tr.chon td').first().innerText(), '2'); await shot('w_5_bulong');
const o1 = page.locator('#bBang tr').nth(1), pb = (id, k, i) => T(([a, b, c]) => window.__dung.data().bolts.find((x) => x.kind === 'member' && x.id === a && x.dau === b && x.stt === c)?.p, [id, k, i]);
const v1 = Number(await o1.locator('[data-c=doc]').inputValue());
await o1.locator('[data-c=doc]').fill(String(v1 + 20)); await o1.locator('[data-c=doc]').press('Tab');
const p1 = await pb(bl.id, bl.dau, 1); assert.ok(Math.abs(Math.hypot(...p1.map((v, i) => v - bl.p[i])) - 0.02) < 2e-4);
assert.equal(await T(() => window.__dung.data().members.filter((m) => m.bl_tay).length), 4);
await page.fill('#sKeo', '-10'); await page.selectOption('#sDau', String(bl.dau)); await page.click('#sKeoOk');       // cắt đầu thanh: bu lông đặt tay đứng yên
assert.ok(Math.hypot(...(await pb(bl.id, bl.dau, 1)).map((v, i) => v - p1[i])) < 2e-4);
await page.click('#bThem'); assert.ok(await page.locator('#bBang tr').count() >= 3);
await page.locator('#bBang tr').first().locator('[data-c=ngang]').fill('999'); await page.keyboard.press('Tab'); assert.match(await txt('#daMsg'), /ngoài cánh/);
await page.locator('#bBang tr').first().locator('[data-c=doc]').fill('5'); await page.keyboard.press('Tab');
assert.ok(await T(() => window.__dung.data().report.plates.warnings.some((w) => /cách đầu thanh 5 mm/.test(w))));
await page.click('#bGoc'); await page.click('#sGoc'); assert.equal(await T(() => window.__dung.data().members.filter((m) => m.bl_tay).length), 0);
// bản mã trên mặt trước, có bắt thanh cánh
const k0 = await T(() => window.__dung.data().plates.findIndex((p) => p.on_leg && p.kind === 'gusset' && p.n[1] < -0.9 && p.members.length > 1));
const P = (k) => T((i) => window.__dung.data().plates[i], k), p0 = await P(k0);
await T((k) => { const A = window.__app, p = window.__dung.data().plates[k]; A.select(null); A.showPlate(k); A.hooks.onPlate(k); A.setPivot(new A.THREE.Vector3(...p.node)); A.camera.position.copy(new A.THREE.Vector3(...p.node)).add(new A.THREE.Vector3(0.3, -1.1, 0.15)); A.controls.update(); }, k0);
await page.locator('#bmVe').waitFor(); assert.match(await txt('#sDs'), /4 bản mã/); await page.waitForTimeout(200); await shot('w_6_banma');
await page.click('#bmGon'); const p2 = await P(k0); assert.ok(p2.poly.length <= 8 && p2.area_m2 >= p0.area_m2); assert.equal(await T(() => window.__dung.data().plates.filter((p) => p.sua_tay).length), 4);
const dt = (await T(() => window.__dung.data().plates.filter((p) => p.sua_tay).map((p) => p.area_m2))); assert.ok(Math.max(...dt) - Math.min(...dt) < 2e-5);
const dinh = await page.locator('#bmSvg .dinh').first().boundingBox(), kc = await T(() => { const r = document.querySelector('#bmSvg'), q = r.getScreenCTM(); return q.a; });
const cx = dinh.x + dinh.width / 2, cy = dinh.y + dinh.height / 2, tam = await page.locator('#bmSvg').boundingBox(), hx = Math.sign(cx - tam.x - tam.width / 2);
await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + hx * 15 * kc, cy, { steps: 4 }); await page.mouse.move(cx + hx * 30 * kc, cy, { steps: 4 }); await page.mouse.up();
const p3 = await P(k0); assert.ok(p3.area_m2 > p2.area_m2, 'kéo đỉnh ra ngoài phải to thêm'); await shot('w_7_keo');
await page.fill('#bmX', '37'); await page.locator('#bmX').press('Tab');
await page.selectOption('#bmT', '12'); assert.equal((await P(k0)).t_mm, 12); assert.ok(await T(() => window.__dung.data().members.some((m) => [m.poff1, m.poff2].some((o) => o && Math.abs(Math.hypot(...o) - 0.012) < 1e-5))));
const nb = (await P(k0)).leg_bolts; await page.click('#bmBuThem'); assert.equal((await P(k0)).leg_bolts, nb + 1);
await page.locator('#bmBang tr').first().locator('[data-c=doc]').fill('-90'); await page.keyboard.press('Tab'); assert.equal(Math.round(Number(await page.locator('#bmBang tr').first().locator('[data-c=doc]').inputValue())), -90);
{ const q = await P(k0), l = q.lo.filter((b) => b.canh !== undefined), a = l.map((b) => b.p); assert.ok(Math.abs(Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) - 0.09) < 1e-3 || q.leg_bolts !== 4, 'bu lông đầu cách bu lông giữa 90 mm'); }
await luuXong(); const e1 = await all(); await veDs(); await xoaChu(); await the('Cột số 2').locator('.mo').click(); await luuXong(); assert.equal(await all(), e1);
// sửa thanh khác xong bản mã sửa tay vẫn còn
await sel(1 + (await T(() => Math.min(...window.__dung.data().members.filter((m) => m.rule === 'plan').map((m) => m.id)))) - 1); await page.click('#sLung');
assert.equal(await T(() => window.__dung.data().plates.filter((p) => p.sua_tay && p.t_mm === 12).length), 4);
const mo2 = (k) => T((i) => { const A = window.__app; A.select(null); A.showPlate(i); A.hooks.onPlate(i); }, k), so = () => T(() => window.__dung.data().plates.length);
const k1 = await T(() => window.__dung.data().plates.findIndex((p) => p.sua_tay)), n0 = await so(); const mem = (await P(k1)).members[0], nut = (await P(k1)).node;
await mo2(k1); await page.click('#bmXoa'); assert.equal(await so(), n0 - 4); assert.ok(await page.locator('#bmForm').isHidden());
await sel(mem); await page.selectOption('#bDau', await T(([i, q]) => { const m = window.__dung.data().members.find((x) => x.id === i); return Math.hypot(...m.p1.map((v, j) => v - q[j])) < 1e-4 ? '0' : '1'; }, [mem, nut]));
await page.click('#bmThem'); assert.equal(await so(), n0); await page.locator('#bmForm').waitFor();
await page.click('#bmGoc'); await page.check('#cNut'); await page.click('#sCham'); await page.waitForFunction(() => /\d+ cặp chạm nhau\. /.test(document.getElementById('chamMsg').textContent)); console.log('Cả nút:', await txt('#chamMsg'));
while (!(await page.locator('#daUndo').isDisabled())) await page.click('#daUndo');
assert.equal(await all(), e1); await luuXong(); await veDs();
// tự gỡ chạm: khi tạo cột và bằng nút bấm cho cùng kết quả, hoàn tác được, sửa tiếp vẫn giữ
await taoCot('Gỡ sẵn', true); const g1 = JSON.parse(await all()); assert.ok(g1.go_cham && g1.plates.length > 400); await luuXong(); await veDs();
await taoCot('Gỡ sau'); const h0 = await all(); await page.click('#sGo');
await page.waitForFunction(() => /^Không có cặp nào chạm nhau.*không cấn/.test(document.getElementById('chamMsg').textContent), null, { timeout: 90000 });
console.log('Sau gỡ:', await txt('#chamMsg')); assert.equal(await page.locator('#chamList button').count(), 0);
const h1 = JSON.parse(await all()); assert.deepEqual(h1.members, g1.members); assert.deepEqual(h1.plates, g1.plates);
for (const [ten, t, c] of [['g_2_goc_cot', [-1.35, -1.35, 34], [0.7, 0.6, 0.35]], ['g_3_nut_canh', [-2.33, -2.33, 22.73], [-0.5, -1.3, 0.2]], ['g_4_vach', [0, 0, 27.78], [0.9, -1.5, 1.3]], ['g_5_xa', [-1, -1, 39.5], [-1.1, -1.2, 0.7]], ['g_6_giua', [0, -2.33, 22.73], [0.3, -1.4, 0.3]], ['g_7_vach_mat', [-1.17, -2.33, 22.73], [0.3, 0.9, 0.5]], ['g_8_xa_dau', [-3.3, -1, 39.6], [-1.3, -1.6, 0.9]], ['g_9_xa_day', [-1.6, 0, 39.5], [-1.6, -1.9, -2.2]], ['g_10_xa_tren', [-1.1, -0.95, 50.5], [-0.75, -0.75, 0.35]], ['g_11_xa_tren_tong', [-2, 0, 51.3], [-2.6, -3.2, 1.6]], ['g_13_be', [-1.05, -1.05, 50.5], [-0.35, -0.75, 0.2]], ['g_14_be_tren', [-1.08, -1.05, 52], [-0.25, -0.35, 0.75]], ['g_15_dem', [-2.2, 1.0, 39.48], [0.45, -0.5, -0.45]], ['g_17_dau_xa', [-3.44, 0.93, 43.475], [-0.3, -0.35, -0.3]], ['g_18_xa_tren', [-1.05, 0.97, 50.45], [0.45, -0.25, 0.1]], ['g_19_cheo_xa', [-2.27, 0.49, 51.29], [0.42, -0.3, 0.2]], ['g_20_cheo_tren', [-2.27, -0.49, 51.93], [-0.35, 0.45, -0.1]], ['g_21_1175', [-1.1, -0.93, 50.48], [-0.2, 0.35, 0.4]], ['g_22_1221', [-1.05, 0.95, 52.03], [-0.2, -0.3, 0.45]], ['g_16_doi_co', [-1.06, -1.06, 40.95], [-0.7, -0.45, 0.15]], ['g_12_vach_dau', [-1.05, -2.23, 23.85], [0.35, 0.75, 0.35]]]) { if (!OUT) break; await T(([q, l]) => { const A = window.__app, V = A.THREE.Vector3, v = new V(...q); A.select(null); A.controls.target.copy(v); A.camera.position.copy(v).add(new V(...l)); A.controls.update(); A.requestRender(); }, [t, c]); await page.waitForTimeout(250); await shot(ten); }
{ // mối nối thanh cánh: nhấn bản nối, đổi số bu lông cho cả 4 góc, hoàn tác
  const kn = await T(() => window.__dung.data().plates.findIndex((p) => p.kind === 'noi')), q = () => T((id) => { const d = window.__dung.data(), m = d.members.find((x) => x.id === id); return { x: m.noi.x, n: d.bolts.filter((b) => b.noi === id).length, tat: d.members.filter((x) => x.noi && x.section === m.section && x.noi.n === m.noi.n).length }; }, id), id = (await P(kn)).noi;
  await mo2(kn); await page.selectOption('#sPham', 'xoay'); assert.ok(await page.locator('#noiForm').isVisible()); assert.match(await txt('#sDs'), /4 mối nối/); const t0 = await q(), n0 = +(await page.inputValue('#noiN'));
  await page.fill('#noiN', String(n0 + 1)); await page.press('#noiN', 'Enter'); const t1 = await q(); assert.equal(t1.n, t0.n + 4); assert.equal(t1.tat, 4); await shot('g_30_noi_form');
  if (await page.locator('#noiH').isEnabled()) { await page.selectOption('#noiH', '2'); assert.equal(await page.inputValue('#noiH'), '2'); const t2 = await q(); assert.equal(t2.n, t1.n); await shot('g_31_noi_2_hang'); await page.click('#daUndo'); assert.deepEqual(await q(), t1); } else assert.match(await page.getAttribute('#noiH', 'title'), /150 mm/);
  await mo2(kn); await page.fill('#noiX', '50'); await page.press('#noiX', 'Enter'); assert.match(await txt('#daMsg'), /giữa khe phải cách nút/); await page.click('#daUndo'); assert.deepEqual(await q(), t0); }
{ // bảng chân cột: mở bằng nút, đổi cho cả 4 chân, một chân, bỏ bản đế, hoàn tác; nhấn bản đế cũng mở bảng
  const q = () => T(() => { const d = window.__dung.data(), P = d.plates.filter((p) => p.ban_de); return { n: P.length, a: P.map((p) => p.poly[2][0]).join(), t: [...new Set(d.plates.filter((p) => p.chan).map((p) => p.t_mm))].join() }; }), dat = async (i, v) => { await page.fill(i, v); await page.press(i, 'Enter'); };
  await page.click('#sChan'); await page.selectOption('#sPham', 'xoay'); assert.ok(await page.locator('#chanForm').isVisible()); assert.match(await txt('#sDs'), /4 chân cột/); const t0 = await q(); assert.equal(t0.a, '0.45,0.45,0.45,0.45');
  await dat('#cC_a', '600'); await dat('#cC_b', '600'); await page.selectOption('#cC_suon', '16'); assert.deepEqual(await q(), { n: 4, a: '0.6,0.6,0.6,0.6', t: '16' }); assert.equal(await page.inputValue('#cC_ca'), '400');
  await T(() => { const A = window.__app, p = window.__dung.data().plates.find((x) => x.ban_de && x.origin[0] > 0 && x.origin[1] < 0).node; A.setPivot({ x: p[0], y: p[1], z: p[2] + 0.2 }); A.camera.position.set(p[0] + 1.3, p[1] - 1.5, p[2] + 1.2); A.controls.update(); A.requestRender(); }); await page.waitForTimeout(250); await shot('g_32_chan_cot');
  await dat('#cC_a', '300'); assert.match(await txt('#daMsg'), /nằm ngoài bản đế/); assert.equal(await page.inputValue('#cC_a'), '600');
  await page.selectOption('#sPham', 'mot'); await dat('#cC_a', '700'); assert.equal((await q()).a.split(',').filter((x) => x === '0.7').length, 1); await page.selectOption('#sPham', 'xoay');
  await page.uncheck('#cC_co'); assert.equal((await q()).n, 0); assert.ok(!(await page.locator('#chanSo').isVisible()));
  for (let i = 0; i < 5; i++) await page.click('#daUndo'); assert.deepEqual(await q(), t0); assert.equal(await page.inputValue('#cC_a'), '450');
  await page.click('#chanDong'); await mo2(await T(() => window.__dung.data().plates.findIndex((p) => p.ban_de))); assert.ok(await page.locator('#chanForm').isVisible()); }
const kg = await T(() => window.__dung.data().plates.findIndex((p) => p.mat_cot && p.on_leg && p.tu)); await mo2(kg); const bg = (await P(kg)).leg_bolts; await page.selectOption('#sPham', 'xoay'); await page.click('#bmBuThem'); assert.equal((await P(kg)).leg_bolts, bg + 1); assert.equal(await T(() => window.__dung.data().plates.filter((p) => p.sua_tay).length), 4);
// mũi xà: bản mã nằm ngang trên cánh còn lại - app tự thêm; xóa thì Kiểm tra chạm báo, thêm lại bằng nút, sửa bu lông theo từng thanh
{ const c2 = () => T(() => window.__dung.data().plates.findIndex((p) => p.canh2)), nhin = (ten) => T(() => { const A = window.__app; A.setPivot({ x: -3.42, y: 0, z: 52.02 }); A.camera.position.set(-4.0, -0.42, 52.55); A.controls.update(); A.requestRender(); }).then(() => page.waitForTimeout(250)).then(() => shot(ten));
  await page.selectOption('#sPham', 'xoay'); await T(() => window.__app.select(null)); await nhin('g_23_mui'); assert.ok((await P(await c2())).tu);
  await mo2(await c2()); assert.ok(await page.locator('#bmCanh').isVisible()); await page.click('#bmXoa'); assert.equal(await c2(), -1);
  await page.click('#sCham'); await page.waitForFunction(() => /1 mũi xà chưa nối hai mặt bên/.test(document.getElementById('chamMsg').textContent), null, { timeout: 60000 }); await page.locator('#chamList button').first().click(); await page.waitForTimeout(200); await shot('g_1_cham'); assert.ok(await page.locator('#chamList button', { hasText: 'mũi xà' }).isVisible());
  await sel(1217); await page.selectOption('#bDau', '0'); await page.click('#bmThem2'); const q = await P(await c2()); assert.deepEqual(q.members, [1217, 1218]); assert.ok(q.sua_tay && q.bu.length === 2); assert.match(await txt('#daMsg'), /nối thanh 1217, 1218\.$/);
  await page.selectOption('#bmBuThanh', '1218'); await page.click('#bmBuThem'); let r = await P(await c2()); assert.deepEqual(r.bu.map((b) => b.id), [1217, 1217, 1218, 1218]);
  const dx = (q) => q.bu.slice(0, q.bu.length / 2).every((b, i) => { const c = q.bu[i + q.bu.length / 2]; return Math.abs(b.v[0] - c.v[0]) < 1e-3 && Math.abs(b.v[1] + c.v[1]) < 1e-3; }), hx = (q) => { const V = q.poly.map(([x, y]) => q.origin.map((v, i) => v + x * q.a1[i] + y * q.a2[i])); return V.every((v) => V.some((w) => Math.hypot(v[0] - w[0], v[1] + w[1]) < 1.5e-3)); }; assert.ok(dx(r) && hx(r), 'bản mã ngang phải đối xứng');
  { const c = page.locator('#bmSvg circle').first(); await page.click('#bmGon'); r = await P(await c2()); assert.ok(hx(r)); void c; const i = r.poly.length, k = await T(() => { const s = document.getElementById('bmSvg'), e = [...s.querySelectorAll('circle')].filter((x) => getComputedStyle(x).cursor !== 'auto' || x.dataset.i !== undefined)[0], b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
    await page.mouse.move(...k); await page.mouse.down(); await page.mouse.move(k[0] - 25, k[1] - 12, { steps: 4 }); await page.mouse.up(); const y = await P(await c2()); assert.notDeepEqual(y.poly, r.poly); assert.ok(hx(y), 'kéo một đỉnh thì đỉnh đối diện phải theo'); void i; }
  await nhin('g_24_mui_tay');
  await page.selectOption('#sPham', 'mot'); await page.locator('#bmBang tr').nth(3).locator('button').click(); assert.equal((await P(await c2())).bu.length, 3); await page.click('#daUndo'); await mo2(await c2()); await page.selectOption('#sPham', 'xoay');
  await page.locator('#bmBang tr').nth(3).locator('button').click(); await page.selectOption('#bmT', '10'); r = await P(await c2()); assert.equal(r.bu.length, 2); assert.equal(r.t_mm, 10);
  await page.locator('#bmBang tr').nth(0).locator('input[data-c=doc]').fill('80'); await page.locator('#bmBang tr').nth(0).locator('input[data-c=doc]').press('Enter'); r = await P(await c2()); assert.ok(Math.abs(await page.locator('#bmBang tr').nth(0).locator('input[data-c=doc]').inputValue() - 80) < 0.2); assert.ok(dx(r));
  await sel(1217); await page.click('#bmThem2'); assert.match(await txt('#daMsg'), /đã có bản mã/); }
while (!(await page.locator('#daUndo').isDisabled())) await page.click('#daUndo');
assert.equal(await all(), h0); await luuXong(); await veDs();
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
