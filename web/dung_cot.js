// Giao diện phần mềm "Dựng cột 3D": danh sách cột, tạo cột từ DXF sơ đồ + PDF tiết diện, sửa thanh bằng tay, tự lưu.
// Phần đọc/ghi file do app/ (Electron) đảm nhiệm qua window.kho.
import './app.js';
import { docPdf } from './dung/doc_pdf.js';
import { dung, kiemCham, thanhMoi } from './dung/dung.js';
import { banMa } from './dung/ban_ma.js';
import { JIS } from './dung/tiet_dien.js';
import * as S from './dung/sua.js';
import { HTML_NHA } from './dung/nha.js';

const A = window.__app, { THREE, hooks } = A, kho = window.kho;
window.confirm = kho.hoi; window.alert = kho.bao;      // hộp thoại Windows thay cho hộp thoại trình duyệt
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

document.querySelector('#panel h1').textContent = document.title = 'Dựng cột 3D';
$('summary').insertAdjacentHTML('beforebegin', '<div class="row"><button id="veDs">← Danh sách cột</button><span id="luuTt" class="muted" role="status"></span></div>');
$('summary').insertAdjacentHTML('afterend', `
<section id="daSec">
  <div class="row"><button id="daUndo" disabled title="Ctrl+Z">Hoàn tác</button><button id="daRedo" disabled title="Ctrl+Y">Làm lại</button><button id="daGui">Gửi file cột…</button></div>
  <div id="daMsg" class="muted" role="status"></div>
  <details id="daRep" hidden><summary></summary><ul></ul></details>
</section>
<section id="suaSec" hidden>
  <h2>Sửa thanh</h2>
  <div id="suaTrong" class="muted">Nhấn vào một thanh để sửa.</div>
  <div id="suaForm" hidden>
    <label>Áp cho <select id="sPham"><option value="xoay">4 mặt (xoay 90°)</option><option value="guong">4 mặt + đối xứng gương</option><option value="mot">Chỉ thanh này</option></select></label>
    <div id="sDs" class="muted"></div>
    <label>Tiết diện <select id="sSec"></select></label>
    <div class="row sHuong"><button id="sNgoai">Đổi trong / ngoài</button><button id="sLung">Lật phía lưng</button></div>
    <label>Kéo đầu <select id="sDau"><option value="0">1</option><option value="1">2</option></select>
      <input type="number" id="sKeo" value="10" step="5"> mm <button id="sKeoOk">Kéo</button></label>
    <div class="muted">Số âm là cắt ngắn. Đầu 1, 2 có ghi trên mô hình.</div>
    <label class="sHuong">Dịch thanh <input type="number" id="sDich" value="5" step="1"> mm <button id="sDichOk">Dịch</button></label>
    <div class="muted sHuong" id="sDichGhi"></div>
    <div class="sHuong">Vát 45°: <label class="inl"><input type="checkbox" id="sVat0"> đầu 1</label> <label class="inl"><input type="checkbox" id="sVat1"> đầu 2</label></div>
    <label class="sHuong">Bu lông mỗi đầu <input type="number" id="sBuN" min="0" max="12" step="1"> × <select id="sBuD"><option value="16">M16</option><option value="20">M20</option><option value="24">M24</option></select></label>
    <div class="row"><button id="sGoc">Về như tự dựng</button><button id="sXoa">Xóa thanh</button></div>
  </div>
  <div class="row"><button id="sThem">Thêm thanh</button><select id="sThemSec" aria-label="Tiết diện thanh mới"></select></div>
  <h2>Kiểm tra chạm</h2>
  <div class="row"><button id="sCham">Kiểm tra</button></div>
  <div id="chamMsg" class="muted">Tìm các cặp thanh đâm vào nhau ngoài vùng nút. Chỗ hai thanh gặp nhau ngay tại nút chưa kiểm được, cần nhìn bằng mắt.</div>
  <ol id="chamList"></ol>
</section>`);
$('btnOverride').closest('.row').hidden = true; $('ovCount').hidden = true;
document.body.insertAdjacentHTML('beforeend', HTML_NHA);
$('applyGroup').hidden = true; $('resetVar').hidden = true;

let D = null, goc = new Map(), undo = [], redo = [], them = null;
const msg = (t, loi = false) => { $('daMsg').textContent = t; $('daMsg').classList.toggle('loi', loi); };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

function batDau(data, gocCu, gopY) {
  dungThem();
  D = data; undo = []; redo = [];
  goc = gocCu || new Map(D.members.map((m) => [m.id, { ...m }]));
  A.showScene(D, gopY);
  $('suaSec').hidden = false;
  $('chamList').innerHTML = '';
  nut(); baoCao(); themSec();
}
function baoCao() {
  const n = (D.report && D.report.nhap) || {}, w = ((D.report && D.report.plates) || {}).warnings || [];
  const L = [...(n.loi || []).map((t) => ['loi', t]), ...(n.canhBao || []).map((t) => ['', t]), ...w.map((t) => ['', t])];
  $('daRep').hidden = !L.length; $('daRep').open = !!(n.loi || []).length;
  $('daRep').querySelector('summary').textContent = `${L.length} điều cần xem lại`;
  $('daRep').querySelector('ul').innerHTML = L.map(([c, t]) => `<li class="${c}">${esc(t)}</li>`).join('');
}
// ---------------------------------------------------------------- sửa + hoàn tác
function nut() { $('daUndo').disabled = !undo.length; $('daRedo').disabled = !redo.length; }
// fn(members mới, sections mới) sửa trên bản sao; bu lông + bản mã tính lại theo trạng thái mới
function sua(ten, fn) {
  const nx = { ...D, members: D.members.map((m) => ({ ...m })), sections: { ...D.sections } };
  try { if (fn(nx) === false) return; } catch (e) { msg(e.message, true); return; }
  const { plates, bolts, warnings } = banMa(nx.members, nx.sections);
  Object.assign(nx, { plates, bolts, report: { ...D.report, plates: { warnings } } });
  undo.push([ten, D]); if (undo.length > 100) undo.shift();
  redo = []; doi(nx); msg(ten + '.');
}
function doi(nx) { D = nx; henLuu(); A.updateScene(D); nut(); baoCao(); themSec(); if ($('chamList').children.length) $('chamMsg').textContent = 'Mô hình đã đổi, nhấn "Kiểm tra" để cập nhật danh sách.'; }
function lui(tu, sang, t) { const x = tu.pop(); if (!x) return; sang.push([x[0], D]); doi(x[1]); msg(`${t}: ${x[0]}.`); }
$('daUndo').addEventListener('click', () => lui(undo, redo, 'Đã hoàn tác'));
$('daRedo').addEventListener('click', () => lui(redo, undo, 'Đã làm lại'));
window.addEventListener('keydown', (e) => {
  if (!cot) return;
  if (/^(TEXTAREA|INPUT)$/.test(e.target.tagName) && e.target.type !== 'checkbox') return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? lui(redo, undo, 'Đã làm lại') : lui(undo, redo, 'Đã hoàn tác'); }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); lui(redo, undo, 'Đã làm lại'); }
  if (e.key === 'Escape' && them) dungThem();
});

const chon = () => D && D.members.find((m) => m.id === A.state.selected);
const pham = () => $('sPham').value;
function suaThanh(ten, fn) {
  const c = chon(); if (!c) return;
  sua(`${ten} (thanh ${c.id}${pham() === 'mot' ? '' : ' và các thanh đối xứng'})`, (nx) => {
    const m = nx.members.find((x) => x.id === c.id);
    return fn(S.doiXung(nx.members, m, pham()), m, nx);
  });
}
const dao = (v, io) => (io ? (v.startsWith('in') ? 'out' : 'in') + v.slice(-1) : v.slice(0, -1) + (v.endsWith('+') ? '-' : '+'));
$('sNgoai').addEventListener('click', () => suaThanh('Đổi trong / ngoài', (ds, m) => S.doiHuong(ds, m, dao(m.variant, true))));
$('sLung').addEventListener('click', () => suaThanh('Lật phía lưng', (ds, m) => S.doiHuong(ds, m, dao(m.variant, false))));
hooks.setVariant = (m, v) => suaThanh('Đổi hướng cánh', (ds, x) => S.doiHuong(ds, x, v));
$('sSec').addEventListener('change', (e) => suaThanh('Đổi tiết diện ' + e.target.value, (ds, m, nx) => S.doiTietDien(ds, e.target.value, nx.members, nx.sections)));
const so = (id) => { const v = Number($(id).value); if (!Number.isFinite(v)) throw new Error('Số nhập chưa đúng.'); return v; };
$('sKeoOk').addEventListener('click', () => suaThanh(`Kéo đầu ${+$('sDau').value + 1}: ${$('sKeo').value} mm`, (ds) => { const v = so('sKeo'); if (!v) return false; S.keoDau(ds, +$('sDau').value, v); }));
$('sDichOk').addEventListener('click', () => suaThanh(`Dịch thanh ${$('sDich').value} mm`, (ds) => { const v = so('sDich'); if (!v) return false; S.dichNgang(ds, v); }));
for (const k of [0, 1]) $('sVat' + k).addEventListener('change', (e) => suaThanh(`${e.target.checked ? 'Vát' : 'Bỏ vát'} đầu ${k + 1}`, (ds) => S.vatDau(ds, k, e.target.checked)));
const bl = () => suaThanh(`Bu lông ${$('sBuN').value} × M${$('sBuD').value}`, (ds) => { const n = so('sBuN'); if (n < 0 || n > 12 || n % 1) throw new Error('Số bu lông phải là số nguyên từ 0 đến 12.'); S.doiBuLong(ds, +$('sBuD').value, n); });
$('sBuN').addEventListener('change', bl); $('sBuD').addEventListener('change', bl);
$('sGoc').addEventListener('click', () => suaThanh('Về như tự dựng', (ds) => S.veGoc(ds, goc)));
$('sXoa').addEventListener('click', () => suaThanh('Xóa thanh', (ds, m, nx) => { const x = new Set(ds.map((d) => d.m.id)); nx.members = nx.members.filter((o) => !x.has(o.id)); }));

// ---------------------------------------------------------------- khung sửa theo thanh đang chọn
const nhan = new THREE.Group(); A.scene.add(nhan);
function xoaNhan() { for (const o of [...nhan.children]) { nhan.remove(o); if (o.element) o.element.remove(); } }
const tenSec = () => [...new Set([...Object.keys(JIS), ...Object.keys(JIS).filter((n) => JIS[n][0] >= 120).map((n) => 'H' + n), ...(D ? Object.keys(D.sections) : [])])]
  .sort((a, b) => { const f = (n) => n.match(/\d+/g).map(Number), [x, y] = [f(a), f(b)]; return x[0] - y[0] || x[1] - y[1] || a.localeCompare(b); });
function dien(sel, cur) { sel.innerHTML = tenSec().map((n) => `<option${n === cur ? ' selected' : ''}>${n}</option>`).join(''); }
function themSec() { dien($('sThemSec'), $('sThemSec').value || 'L50X4'); }
hooks.onSelect = (m) => {
  xoaNhan();
  $('suaForm').hidden = !m; $('suaTrong').hidden = !!m;
  if (!m) return;
  dien($('sSec'), m.section);
  const leg = m.rule === 'leg';
  document.querySelectorAll('.sHuong').forEach((e) => { e.hidden = leg; });
  $('sDichGhi').textContent = m.rule === 'face' ? 'Số dương: ra ngoài mặt cột; âm: vào trong.' : 'Số dương: lên trên (thanh đứng của xà: ra xa trục xà); âm: ngược lại.';
  $('sVat0').checked = !!m.chamfer1; $('sVat1').checked = !!m.chamfer2;
  $('sBuN').value = m.bolt ? m.bolt.count : 0; $('sBuD').value = m.bolt ? m.bolt.d_mm : 16;
  ghiDs();
  [m.p1d || m.p1, m.p2d || m.p2].forEach((p, i) => {
    const el = document.createElement('div'); el.className = 'lbl dau'; el.textContent = 'Đầu ' + (i + 1);
    const o = new A.CSS2DObject(el); o.position.set(...p); nhan.add(o);
  });
  A.requestRender();
};
function ghiDs() { const m = chon(); if (m) { const ds = S.doiXung(D.members, m, pham()).map((x) => x.m.id); $('sDs').textContent = ds.length > 1 ? `Sửa ${ds.length} thanh: ${ds.join(', ')}` : 'Chỉ sửa thanh ' + m.id; } }
$('sPham').addEventListener('change', ghiDs);

// ---------------------------------------------------------------- thêm thanh: nhấn 2 nút có sẵn
function dungThem() { them = null; $('sThem').textContent = 'Thêm thanh'; xoaNhan(); A.requestRender(); }
$('sThem').addEventListener('click', () => {
  if (them) { dungThem(); return msg('Đã thôi thêm thanh.'); }
  A.setMeasure(false); A.setFb(false); A.select(null);
  them = []; $('sThem').textContent = 'Thôi thêm'; msg('Nhấn gần nút thứ nhất (đầu một thanh có sẵn). Esc để thôi.');
});
hooks.pick = (hit) => {
  if (!them) return false;
  if (!hit) return true;
  const q = hit.point.toArray(); let best = null;
  for (const m of D.members) for (const p of [m.p1, m.p2]) { const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (!best || d < best.d) best = { d, p }; }
  if (best.d > 0.5) { msg('Chỗ nhấn cách nút gần nhất hơn 0,5 m. Nhấn gần đầu thanh hơn.', true); return true; }
  if (them.length && them[0].join() === best.p.join()) { msg('Hai nút trùng nhau, chọn nút khác.', true); return true; }
  them.push(best.p);
  if (them.length === 1) {
    const el = document.createElement('div'); el.className = 'lbl dau'; el.textContent = 'Nút 1';
    const o = new A.CSS2DObject(el); o.position.set(...best.p); nhan.add(o); A.requestRender();
    msg('Nhấn gần nút thứ hai.'); return true;
  }
  const [a, b] = them, sec = $('sThemSec').value; let id;
  dungThem();
  sua('Thêm thanh ' + sec, (nx) => {
    id = Math.max(...nx.members.map((m) => m.id), ...goc.keys()) + 1;
    if (!nx.sections[sec]) S.doiTietDien([], sec, nx.members, nx.sections);
    nx.members.push(thanhMoi(id, a, b, sec, 'G', Math.max(...nx.members.map((m) => m.group)) + 1, nx.members, nx.sections));
  });
  if (id) A.select(id);
  return true;
};

// ---------------------------------------------------------------- kiểm tra chạm
$('sCham').addEventListener('click', async () => {
  $('chamMsg').textContent = 'Đang kiểm tra…'; await nextFrame();
  const L = kiemCham(D.members, D.sections);
  $('chamMsg').textContent = L.length ? `${L.length} cặp thanh chạm nhau ngoài vùng nút. Nhấn một dòng để tới chỗ đó.` : 'Không có cặp thanh nào chạm nhau ngoài vùng nút.';
  const by = new Map(D.members.map((m) => [m.id, m]));
  $('chamList').innerHTML = L.map((c, i) => `<li><button data-i="${i}">${c.a} (${by.get(c.a).section}) – ${c.b} (${by.get(c.b).section}), cao ${c.p[2].toFixed(2)} m</button></li>`).join('');
  $('chamList').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const c = L[+b.dataset.i], p = new THREE.Vector3(...c.p);
    A.select(A.byId().has(c.a) ? c.a : null);
    A.setPivot(p);
    const dir = A.camera.position.clone().sub(p).normalize(); A.camera.position.copy(p).addScaledVector(dir, 1.5); A.controls.update(); A.requestRender();
  };
});

// ---------------------------------------------------------------- file cột: tự lưu
let cot = null, hen = 0, dangLuu = null, ban = 0, daLuu = 0, anh = null;      // cot = { file, ten, luc }
const tt = (t, loi = false) => { $('luuTt').textContent = t; $('luuTt').classList.toggle('loi', loi); };
function thongTin(data) {
  const z = data.members.flatMap((m) => [m.p1[2], m.p2[2]]);
  return { thanh: data.members.length, cao: +(z.reduce((a, b) => Math.max(a, b)) - z.reduce((a, b) => Math.min(a, b))).toFixed(2),
    kg: Math.round(data.members.reduce((a, m) => a + m.A_cm2 * 1e-4 * m.length * 7850, 0)), anh };
}
const goiFile = (data, g, gopY) => JSON.stringify({ app: 'dung-cot-3d', phien_ban: 1, luu: new Date().toISOString(), meta: thongTin(data), data, goc: g, gop_y: gopY });
function henLuu() { ban++; tt('Đang lưu…'); clearTimeout(hen); hen = setTimeout(luu, 800); }
hooks.fbLuu = () => { if (cot) henLuu(); };
async function luu() {                          // trả về true khi mọi sửa đổi đã nằm trên đĩa
  clearTimeout(hen);
  while (dangLuu) await dangLuu;
  if (!cot || ban === daLuu) return true;
  const b = ban, c = cot;
  dangLuu = (async () => {
    try {
      const k = await kho.ghi(c.file, goiFile(D, [...goc.values()], A.fb.items), c.luc);
      Object.assign(c, { file: k.file, ten: k.ten, luc: k.luc }); daLuu = b;
      if (k.rieng) { tenCot(); msg(`File cột đã bị sửa ở nơi khác. Phần sửa của bạn được lưu thành cột riêng "${k.ten}".`, true); }
      if (ban === daLuu) tt('Đã lưu');
      return true;
    } catch (e) { tt('Chưa lưu được: ' + e.message, true); return false; }
  })();
  const ok = await dangLuu; dangLuu = null;
  return ok && ban !== daLuu ? luu() : ok;
}
const boLuu = () => kho.hoi('Chưa lưu được các sửa đổi mới nhất. Vẫn đóng và bỏ các sửa đổi đó?');
function tenCot() { D.title = cot.ten; document.querySelector('#panel h1').textContent = document.title = cot.ten; }
function chupAnh() {                            // ảnh nhỏ cho danh sách
  const src = document.querySelector('#view canvas'); A.requestRender();
  const c = document.createElement('canvas'); c.width = 200; c.height = 260;
  const k = Math.max(c.width / src.width, c.height / src.height), w = src.width * k, h = src.height * k;
  const g = c.getContext('2d'); g.fillStyle = '#eef1f5'; g.fillRect(0, 0, 200, 260); A.chup(); g.drawImage(src, (200 - w) / 2, (260 - h) / 2, w, h);
  return c.toDataURL('image/jpeg', 0.8);
}
async function moCot(file) {
  try {
    if (!(await roiCot())) return;
    const k = await kho.mo(file), j = k.duAn;
    cot = { file: k.file, ten: k.ten, luc: k.luc }; ban = daLuu = 0; anh = (j.meta && j.meta.anh) || null;
    j.data.title = k.ten;
    $('nha').hidden = true;                      // hiện khung 3D trước để có kích thước đúng
    window.dispatchEvent(new Event('resize')); await nextFrame();
    batDau(j.data, new Map((j.goc || j.data.members).map((m) => [m.id, m])), j.gop_y);
    tenCot(); tt('Đã lưu'); msg(k.ghiChu || '');
    if (!anh) { await nextFrame(); anh = chupAnh(); ban++; await luu(); }
  } catch (e) { cot = null; $('nha').hidden = false; baoNha('Không mở được cột: ' + e.message, true); veDs(); }
}
async function roiCot() {                       // lưu nốt trước khi rời cột đang mở
  if (!cot) return true;
  if (document.activeElement) document.activeElement.blur();
  if (!(await luu()) && !boLuu()) return false;
  clearTimeout(hen); cot = null; dungThem(); A.select(null); return true;
}
$('veDs').addEventListener('click', async () => { if (await roiCot()) { document.title = 'Dựng cột 3D'; $('nha').hidden = false; baoNha(''); veDs(); } });
$('daGui').addEventListener('click', async () => { if (await luu()) guiCot(cot.file, msg); });
async function guiCot(file, bao) { try { const p = await kho.gui(file); if (p) bao('Đã lưu bản để gửi: ' + p); } catch (e) { bao('Không lưu được bản để gửi: ' + e.message, true); } }

// ---------------------------------------------------------------- màn hình danh sách cột
let DS = [];
function baoNha(t, loi = false) { $('nhaMsg').textContent = t; $('nhaMsg').classList.toggle('loi', loi); }
const so1 = (v, n = 0) => Number(v).toLocaleString('vi-VN', { minimumFractionDigits: n, maximumFractionDigits: n });
async function veDs() {
  try { const r = await kho.ds(); DS = r.cot; $('nhaDir').textContent = r.thuMuc; } catch (e) { baoNha('Không đọc được thư mục cột: ' + e.message, true); DS = []; }
  loc();
}
const khongDau = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
function loc() {
  const q = khongDau($('nhaTim').value.trim()), L = DS.filter((c) => khongDau(c.ten).includes(q));
  $('nhaTrong').hidden = DS.length > 0; $('nhaTim').hidden = DS.length < 2;
  $('nhaDs').innerHTML = L.map((c) => {
    const m = c.meta || {}, img = /^data:image\/jpeg;base64,[\w+/=]+$/.test(m.anh || '') ? `<img alt="" src="${m.anh}">` : '';
    const tin = c.loi ? `<span class="loi">${esc(c.loi)}</span>` : `${so1(m.thanh || 0)} thanh${m.cao ? ` · cao ${so1(m.cao, 1)} m` : ''}${m.kg ? ` · ${so1(m.kg)} kg` : ''}`;
    return `<li data-f="${esc(c.file)}"><button class="mo" data-v="mo"${c.loi ? ' disabled' : ''}><span class="anh">${img}</span><b>${esc(c.ten)}</b></button>
      <div class="muted">${tin}<br>Sửa lần cuối ${new Date(c.luc).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</div>
      <div class="row"><button data-v="ten">Đổi tên</button><button data-v="ban">Nhân bản</button><button data-v="gui">Gửi…</button><button data-v="xoa">Xóa</button></div></li>`;
  }).join('') || (DS.length ? '<li class="muted">Không có cột nào khớp tên cần tìm.</li>' : '');
}
$('nhaTim').addEventListener('input', loc);
$('nhaDs').addEventListener('click', async (e) => {
  const b = e.target.closest('button'), li = b && b.closest('li'); if (!li) return;
  const f = li.dataset.f, c = DS.find((x) => x.file === f);
  try {
    if (b.dataset.v === 'mo') return moCot(f);
    if (b.dataset.v === 'gui') return guiCot(f, baoNha);
    if (b.dataset.v === 'ban') { await kho.nhanBan(f); baoNha(`Đã nhân bản "${c.ten}".`); }
    if (b.dataset.v === 'ten') { const t = await hoiTen(c.ten); if (!t || t === c.ten) return; await kho.doiTen(f, t); baoNha('Đã đổi tên.'); }
    if (b.dataset.v === 'xoa') { if (!kho.hoi(`Xóa cột "${c.ten}"? File được chuyển vào Thùng rác, có thể khôi phục.`)) return; await kho.xoa(f); baoNha(`Đã chuyển "${c.ten}" vào Thùng rác.`); }
  } catch (err) { baoNha(err.message, true); }
  veDs();
});
function hoiTen(cu) {
  const d = $('dlgTen'); $('tenMoi').value = cu; d.returnValue = ''; d.showModal(); $('tenMoi').select();
  return new Promise((r) => d.addEventListener('close', () => r(d.returnValue === 'ok' ? $('tenMoi').value.trim() : null), { once: true }));
}
async function nhanCot(ds) {
  try { const r = await kho.nhan(ds); if (r.length) baoNha(`Đã nhận ${r.length} cột.`); await veDs(); return r; } catch (e) { baoNha(e.message, true); return []; }
}
$('nhaNhan').addEventListener('click', () => nhanCot());
$('nhaMoDir').addEventListener('click', () => kho.hienThuMuc().catch((e) => baoNha(e.message, true)));
$('nhaDoiDir').addEventListener('click', async () => { try { if (await kho.chonThuMuc()) { baoNha('Đã đổi thư mục. Các cột cũ vẫn nằm ở thư mục trước.'); veDs(); } } catch (e) { baoNha(e.message, true); } });

// ---------------------------------------------------------------- tạo cột mới
const cho = { dxf: null, pdf: null };
function veCho(loi = '') {
  $('mDxf').textContent = cho.dxf ? cho.dxf.name : 'chưa chọn'; $('mPdf').textContent = cho.pdf ? cho.pdf.name : 'chưa chọn';
  $('mTao').disabled = !(cho.dxf && cho.pdf); $('mMsg').textContent = loi;
}
function themCho(files) {
  let loi = '';
  for (const f of files) {
    const n = f.name.toLowerCase();
    if (n.endsWith('.dxf')) { cho.dxf = f; if (!$('mTen').value.trim()) $('mTen').value = f.name.replace(/\.dxf$/i, ''); }
    else if (n.endsWith('.pdf')) cho.pdf = f;
    else loi = n.endsWith('.dwg') ? 'App chưa đọc được DWG. Trong AutoCAD, dùng lệnh SAVEAS để lưu sang DXF.' : `Không nhận file "${f.name}". Cần file DXF và PDF.`;
  }
  veCho(loi);
}
function moMoi() { cho.dxf = cho.pdf = null; $('mTen').value = ''; veCho(); if (!$('dlgMoi').open) $('dlgMoi').showModal(); }
$('nhaMoi').addEventListener('click', moMoi);
$('mIn').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; themCho(f); });
for (const b of document.querySelectorAll('dialog [data-dong]')) b.addEventListener('click', () => b.closest('dialog').close());
$('mTao').addEventListener('click', async () => {
  const { dxf, pdf } = cho; $('mTao').disabled = true;
  try {
    $('mMsg').textContent = 'Đang đọc PDF…'; await nextFrame();
    const lines = await docPdf(await pdf.arrayBuffer()), text = new TextDecoder('latin1').decode(await dxf.arrayBuffer());
    $('mMsg').textContent = 'Đang dựng mô hình…'; await nextFrame();
    const ten = $('mTen').value.trim() || dxf.name.replace(/\.dxf$/i, ''), data = dung(text, lines, ten);
    anh = null;
    const k = await kho.tao(ten, goiFile(data, data.members, []));
    $('dlgMoi').close(); await moCot(k.file);
    if (cot) msg(`Đã dựng ${data.members.length} thanh từ ${dxf.name} và ${pdf.name}.`);
  } catch (e) { console.warn(e); veCho('Không dựng được: ' + e.message); }
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {      // thả DXF/PDF: tạo cột mới; thả .cot: nhận cột
  e.preventDefault();
  const F = [...e.dataTransfer.files]; if (!F.length) return;
  const c = F.filter((f) => /\.(cot|json)$/i.test(f.name)), ban = F.filter((f) => !c.includes(f));
  if (cot) return msg('Về "Danh sách cột" rồi thả file vào đó.', true);
  if (c.length) await nhanCot(c.map(kho.duongDan));
  if (ban.length) { if (!$('dlgMoi').open) moMoi(); themCho(ban); }
});

kho.khiMoFile((f) => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); moCot(f); });
kho.khiSapDong(async () => { if (await roiCot()) kho.dong(); });
veDs().then(() => kho.sanSang()).then((v) => { $('nhaBan').textContent = 'Phiên bản ' + v; });
window.__dung = { data: () => D, undoCount: () => undo.length, cot: () => cot };
