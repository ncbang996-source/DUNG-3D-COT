// App "Dựng cột": mở DXF sơ đồ + PDF tiết diện, tự dựng cơ bản, sửa thanh bằng tay, lưu/mở dự án.
import './app.js';
import { docPdf } from './dung/doc_pdf.js';
import { dung, kiemCham, thanhMoi } from './dung/dung.js';
import { banMa } from './dung/ban_ma.js';
import { JIS } from './dung/tiet_dien.js';
import * as S from './dung/sua.js';

const A = window.__app, { THREE, hooks } = A;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

document.querySelector('#panel h1').textContent = document.title = 'Dựng cột 3D';
$('summary').innerHTML = 'Mở sơ đồ cột để bắt đầu.';
$('summary').insertAdjacentHTML('afterend', `
<section id="daSec">
  <h2>Dự án</h2>
  <div class="row">
    <label class="filebtn">Mở DXF + PDF<input type="file" id="daIn" accept=".dxf,.pdf" multiple hidden></label>
    <label class="filebtn">Mở dự án<input type="file" id="daOpen" accept=".json" hidden></label>
    <button id="daSave" disabled>Lưu dự án</button>
  </div>
  <div class="row"><button id="daUndo" disabled title="Ctrl+Z">Hoàn tác</button><button id="daRedo" disabled title="Ctrl+Y">Làm lại</button></div>
  <div id="daMsg" class="muted" role="status">Chọn cùng lúc file DXF đường tim và file PDF bảng nhóm, tiết diện (hoặc kéo thả vào đây).</div>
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
$('applyGroup').hidden = true; $('resetVar').hidden = true;

let D = null, goc = new Map(), undo = [], redo = [], dirty = false, them = null;
const msg = (t, loi = false) => { $('daMsg').textContent = t; $('daMsg').classList.toggle('loi', loi); };
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------- mở file
const cho = { dxf: null, pdf: null };
async function nhanFile(files) {
  for (const f of files) {
    const n = f.name.toLowerCase();
    if (n.endsWith('.json')) return moDuAn(f);
    if (n.endsWith('.dxf')) cho.dxf = f; else if (n.endsWith('.pdf')) cho.pdf = f;
    else return msg(`Không nhận file "${f.name}". Cần DXF, PDF hoặc file dự án .json.`, true);
  }
  if (!cho.dxf || !cho.pdf) return msg(`Đã nhận ${(cho.dxf || cho.pdf).name}. Chọn thêm file ${cho.dxf ? 'PDF bảng tiết diện' : 'DXF đường tim'}.`);
  if (!boThayDoi()) return;
  const { dxf, pdf } = cho; cho.dxf = cho.pdf = null;
  try {
    msg('Đang đọc PDF…'); await nextFrame();
    const lines = await docPdf(await pdf.arrayBuffer());
    const text = new TextDecoder('latin1').decode(await dxf.arrayBuffer());
    msg('Đang dựng mô hình…'); await nextFrame();
    const data = dung(text, lines, 'Cột ' + dxf.name.replace(/\.dxf$/i, ''));
    batDau(data);
    msg(`Đã dựng ${data.members.length} thanh từ ${dxf.name} và ${pdf.name}.`);
    dirty = true;
  } catch (e) { console.warn(e); msg('Không dựng được: ' + e.message, true); }
}
const boThayDoi = () => !dirty || confirm('Mô hình đang mở có thay đổi chưa lưu. Bỏ thay đổi và mở file khác?');
function batDau(data, gocCu) {
  dungThem();
  D = data; undo = []; redo = [];
  goc = gocCu || new Map(D.members.map((m) => [m.id, { ...m }]));
  A.showScene(D);
  $('suaSec').hidden = false; $('daSave').disabled = false;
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
$('daIn').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; nhanFile(f); });
$('daOpen').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) moDuAn(f); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer.files.length) nhanFile([...e.dataTransfer.files]); });

// ---------------------------------------------------------------- lưu / mở dự án
async function moDuAn(f) {
  if (!boThayDoi()) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'dung-cot-3d' || !j.data || !Array.isArray(j.data.members)) throw new Error('không phải file dự án của app này');
    batDau(j.data, new Map(j.goc.map((m) => [m.id, m]))); dirty = false;
    msg(`Đã mở dự án ${f.name}.`);
  } catch (e) { msg('Không mở được dự án: ' + e.message, true); }
}
$('daSave').addEventListener('click', () => {
  const a = document.createElement('a'), d = new Date(), p = (n) => String(n).padStart(2, '0');
  const ten = D.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').replace(/[^\w-]+/g, '_');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'dung-cot-3d', phien_ban: 1, luu: d.toISOString(), data: D, goc: [...goc.values()] })], { type: 'application/json' }));
  a.download = `du_an_${ten}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  dirty = false; msg('Đã lưu file dự án vào thư mục tải về.');
});
window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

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
function doi(nx) { D = nx; dirty = true; A.updateScene(D); nut(); baoCao(); themSec(); if ($('chamList').children.length) $('chamMsg').textContent = 'Mô hình đã đổi, nhấn "Kiểm tra" để cập nhật danh sách.'; }
function lui(tu, sang, t) { const x = tu.pop(); if (!x) return; sang.push([x[0], D]); doi(x[1]); msg(`${t}: ${x[0]}.`); }
$('daUndo').addEventListener('click', () => lui(undo, redo, 'Đã hoàn tác'));
$('daRedo').addEventListener('click', () => lui(redo, undo, 'Đã làm lại'));
window.addEventListener('keydown', (e) => {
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

window.__dung = { nhanFile, data: () => D, undoCount: () => undo.length };
