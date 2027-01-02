// Giao diện phần mềm "Dựng cột 3D": danh sách cột, tạo cột từ DXF sơ đồ + PDF tiết diện, sửa thanh bằng tay, tự lưu.
// Phần đọc/ghi file do app/ (Electron) đảm nhiệm qua window.kho.
import './app.js';
import { docPdf } from './dung/doc_pdf.js';
import { dung, kiemCham, thanhMoi } from './dung/dung.js';
import { goCham, kiemHet, lopBuLong, canBuLong, datCanh2, thanhLien, dauTrong } from './dung/go_cham.js';
import { muiHo } from './dung/bu_long.js';
import { banMa, bulongMau, hinhThanh, matCanh2, toaCanh2, diemCanh2, cungMat2, doiCanh2, lapDoi } from './dung/ban_ma.js';
import { HinhBanMa } from './dung/hinh_ban_ma.js';
import { JIS } from './dung/tiet_dien.js';
import { suaChan, tsChan, soBu, caoMin, gocChan } from './dung/chan_cot.js';
import { suaNoi, haiHang, daiNoi, thieuNoi } from './dung/noi_canh.js';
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
  <div id="suaTrong" class="muted">Nhấn vào thanh, bản mã hoặc bu lông để sửa.</div>
  <div id="suaPham" hidden>
    <label>Áp cho <select id="sPham"><option value="xoay">4 mặt (xoay 90°)</option><option value="guong">4 mặt + đối xứng gương</option><option value="mot">Chỉ chỗ này</option></select></label>
    <div id="sDs" class="muted"></div>
  </div>
  <div id="suaForm" hidden>
    <label>Tiết diện <select id="sSec"></select></label>
    <div class="row sHuong"><button id="sNgoai">Đổi trong / ngoài</button><button id="sLung">Lật phía lưng</button></div>
    <label>Kéo đầu <select id="sDau"><option value="0">1</option><option value="1">2</option></select>
      <input type="number" id="sKeo" value="10" step="5"> mm <button id="sKeoOk">Kéo</button></label>
    <div class="muted">Số âm là cắt ngắn. Đầu 1, 2 có ghi trên mô hình.</div>
    <label class="sHuong">Dịch thanh <input type="number" id="sDich" value="5" step="1"> mm <button id="sDichOk">Dịch</button></label>
    <div class="muted sHuong" id="sDichGhi"></div>
    <div class="sHuong">Vát 45°: <label class="inl"><input type="checkbox" id="sVat0"> đầu 1</label> <label class="inl"><input type="checkbox" id="sVat1"> đầu 2</label></div>
    <label class="sHuong">Bu lông mỗi đầu <input type="number" id="sBuN" min="0" max="12" step="1"> × <select id="sBuD"><option value="16">M16</option><option value="20">M20</option><option value="24">M24</option></select></label>
    <div class="sHuong khoi"><b>Từng bu lông, đầu <select id="bDau" aria-label="Đầu thanh"><option value="0">1</option><option value="1">2</option></select></b>
      <table class="bang"><thead><tr><th>#</th><th title="Từ đầu thanh vào">Dọc</th><th title="Từ đường đinh; dương: ra mép cánh, âm: về lưng">Ngang</th><th>Cỡ</th><th></th></tr></thead><tbody id="bBang"></tbody></table>
      <div class="muted">mm. Dọc: từ đầu thanh. Ngang: từ đường đinh, dương ra mép cánh, âm về lưng.</div>
      <div class="row"><button id="bThem">Thêm bu lông</button><button id="bGoc">Theo quy tắc</button></div>
      <b>Thêm bản mã ở đầu này</b>
      <div class="row"><button id="bmThem" title="Bản mã áp vào cánh đang có bu lông">Trên cánh bắt bu lông</button><button id="bmThem2" title="Bản mã áp mặt ngoài cánh kia, nối các thanh tại nút có cánh nằm cùng mặt">Trên cánh còn lại</button></div>
      <div class="muted">Thanh ngang mặt cột, biên xà: cánh bắt bu lông thường đứng, cánh còn lại nằm ngang.</div></div>
    <div class="row"><button id="sGoc">Về như tự dựng</button><button id="sXoa">Xóa thanh</button></div>
  </div>
  <div id="bmForm" hidden>
    <div id="bmTen"></div>
    <label>Chiều dày <select id="bmT">${[5, 6, 8, 10, 12, 14, 16, 18, 20].map((t) => `<option>${t}</option>`).join('')}</select> mm</label>
    <div id="bmCanh" class="khoi"><b id="bmCanhTen">Bu lông bắt vào thanh cánh</b>
      <table class="bang"><thead><tr><th>#</th><th>Dọc</th><th>Ngang</th><th>Cỡ</th><th></th></tr></thead><tbody id="bmBang"></tbody></table>
      <div class="muted" id="bmGhi">mm. Dọc: theo thanh cánh, từ nút, dương lên trên. Ngang: từ đường đinh.</div>
      <div class="row"><button id="bmBuThem">Thêm bu lông</button><select id="bmBuThanh" aria-label="Thêm bu lông vào thanh" hidden></select></div></div>
    <div class="muted">Bu lông ở đầu thanh: nhấn vào con bu lông đó trên mô hình để sửa.</div>
    <div class="row"><button id="bmGoc">Về như tự tính</button><button id="bmXoa">Xóa bản mã</button></div>
  </div>
  <div id="noiForm" hidden>
    <div id="noiTen"></div>
    <label>Bu lông mỗi cánh, mỗi bên khe <input type="number" id="noiN" min="2" max="10" step="1"> × <select id="noiD"><option value="16">M16</option><option value="20">M20</option><option value="24">M24</option></select></label>
    <label>Xếp bu lông <select id="noiH"><option value="1">1 hàng</option><option value="2">2 hàng so le</option></select></label>
    <label>Bản nối ngoài dày <select id="noiT">${[6, 8, 10, 12, 14, 16, 18, 20].map((t) => `<option>${t}</option>`).join('')}</select> mm</label>
    <label>Giữa khe cách nút <input type="number" id="noiX" step="10"> mm</label>
    <div class="muted" id="noiGhi"></div>
  </div>
  <div id="chanForm" hidden>
    <div id="chanTen"></div>
    <label><input type="checkbox" id="cC_co"> Dựng bản đế và sườn</label>
    <div id="chanSo">
    <label>Bản đế <input type="number" id="cC_a" step="10"> × <input type="number" id="cC_b" step="10"> dày <input type="number" id="cC_day" step="1"> mm</label>
    <label>Lưng thanh cánh cách mép ngoài <input type="number" id="cC_lung" step="5"> mm</label>
    <label>4 lỗ neo Ø <input type="number" id="cC_hole" step="1"> cách nhau <input type="number" id="cC_ca" step="10"> × <input type="number" id="cC_cb" step="10"> mm</label>
    <label>Sườn dày <select id="cC_suon">${[6, 8, 10, 12, 14, 16, 18, 20, 22, 25].map((t) => `<option>${t}</option>`).join('')}</select> cao <input type="number" id="cC_cao" step="10"> mm</label>
    <label>Bu lông mỗi cánh <input type="number" id="cC_n" min="2" max="12" step="1"> × <select id="cC_d"><option value="16">M16</option><option value="20">M20</option><option value="24">M24</option></select></label>
    </div>
    <div class="muted" id="chanGhi"></div>
    <div class="row"><button id="chanGoc">Về mặc định</button><button id="chanDong">Đóng</button></div>
  </div>
  <div class="row"><button id="sChan">Chân cột…</button></div>
  <div class="row"><button id="sThem">Thêm thanh</button><select id="sThemSec" aria-label="Tiết diện thanh mới"></select></div>
  <h2>Kiểm tra chạm</h2>
  <label><input type="checkbox" id="cNut"> Tính cả chỗ gặp nhau tại nút, bản mã và đầu bu lông</label>
  <div class="row"><button id="sCham">Kiểm tra</button><button id="sGo" title="Cắt ngắn đầu thanh, vát góc, thêm bản mã theo quy tắc. Bu lông và bản mã đã sửa tay được giữ nguyên.">Tự gỡ chạm tại nút</button></div>
  <div id="chamMsg" class="muted">Tìm các cặp thanh đâm vào nhau. Nên bấm Tự gỡ chạm tại nút trước, rồi sửa tay các chỗ còn lại.</div>
  <ol id="chamList"></ol>
</section>`);
$('view').insertAdjacentHTML('beforeend', `<div id="bmVe" hidden><div class="row"><b>Hình bản mã</b><button id="bmGon" title="Thay các góc bo bằng cạnh thẳng, vẫn bao trọn hình cũ">Cạnh thẳng</button><button id="bmDong" aria-label="Đóng khung vẽ">Đóng</button></div>
  <svg id="bmSvg" role="img" aria-label="Hình bản mã, kéo đỉnh để sửa"></svg>
  <div class="row"><span id="bmDinh" class="muted"></span><span id="bmXY" hidden>X <input type="number" id="bmX"> Y <input type="number" id="bmY"> <button id="bmXoaD">Xóa đỉnh</button></span></div></div>`);
$('btnOverride').closest('.row').hidden = true; $('ovCount').hidden = true;
document.body.insertAdjacentHTML('beforeend', HTML_NHA);
$('applyGroup').hidden = true; $('resetVar').hidden = true;

let buChon = -1, bm = null, noi = null, chan = null;                       // bu lông đang chọn; bản mã đang sửa { k, node, n, members, dong }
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
  const { plates, bolts, warnings } = banMa(nx.members, nx.sections, nx.bm_tay, { sat: !!nx.go_cham });
  Object.assign(nx, { plates, bolts, report: { ...D.report, plates: { warnings } } });
  undo.push([ten, D]); if (undo.length > 100) undo.shift();
  redo = []; doi(nx); msg(ten + '.');
}
function doi(nx) {
  const giu = bm, c0 = chan; D = nx; henLuu(); A.updateScene(D); nut();
  if (giu) { const k = timBanMa(giu); if (k >= 0) moBanMa(k, giu); } else if (c0) moChan(c0);
  baoCao(); themSec(); if ($('chamList').children.length) $('chamMsg').textContent = 'Mô hình đã đổi, nhấn "Kiểm tra" để cập nhật danh sách.'; }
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
// các đoạn của một thanh liền luôn đổi cùng nhau
const caThanh = (ds, nx) => { const co = new Set(ds.map((d) => d.m.id)); return ds.flatMap((d) => [d, ...thanhLien(nx.members, d.m.id).filter((o) => !co.has(o.id) && co.add(o.id)).map((o) => ({ ...d, m: o }))]); };
let lienD = null, lienM = null; hooks.lien = (id) => { if (!D) return []; if (lienD !== D) { lienD = D; lienM = new Map(); } if (!lienM.has(id)) lienM.set(id, thanhLien(D.members, id)); return lienM.get(id); };
const dao = (v, io) => (io ? (v.startsWith('in') ? 'out' : 'in') + v.slice(-1) : v.slice(0, -1) + (v.endsWith('+') ? '-' : '+'));
$('sNgoai').addEventListener('click', () => suaThanh('Đổi trong / ngoài', (ds, m, nx) => S.doiHuong(caThanh(ds, nx), m, dao(m.variant, true))));
$('sLung').addEventListener('click', () => suaThanh('Lật phía lưng', (ds, m, nx) => S.doiHuong(caThanh(ds, nx), m, dao(m.variant, false))));
hooks.setVariant = (m, v) => suaThanh('Đổi hướng cánh', (ds, x, nx) => S.doiHuong(caThanh(ds, nx), x, v));
$('sSec').addEventListener('change', (e) => suaThanh('Đổi tiết diện ' + e.target.value, (ds, m, nx) => S.doiTietDien(caThanh(ds, nx), e.target.value, nx.members, nx.sections)));
const so = (id) => { const v = Number($(id).value); if (!Number.isFinite(v)) throw new Error('Số nhập chưa đúng.'); return v; };
$('sKeoOk').addEventListener('click', () => suaThanh(`Kéo đầu ${+$('sDau').value + 1}: ${$('sKeo').value} mm`, (ds) => { const v = so('sKeo'); if (!v) return false; S.keoDau(ds, +$('sDau').value, v); }));
$('sDichOk').addEventListener('click', () => suaThanh(`Dịch thanh ${$('sDich').value} mm`, (ds) => { const v = so('sDich'); if (!v) return false; S.dichNgang(ds, v); }));
for (const k of [0, 1]) $('sVat' + k).addEventListener('change', (e) => suaThanh(`${e.target.checked ? 'Vát' : 'Bỏ vát'} đầu ${k + 1}`, (ds) => S.vatDau(ds, k, e.target.checked)));
const bl = () => suaThanh(`Bu lông ${$('sBuN').value} × M${$('sBuD').value}`, (ds) => { const n = so('sBuN'); if (n < 0 || n > 12 || n % 1) throw new Error('Số bu lông phải là số nguyên từ 0 đến 12.'); S.doiBuLong(ds, +$('sBuD').value, n); });
$('sBuN').addEventListener('change', bl); $('sBuD').addEventListener('change', bl);
$('sGoc').addEventListener('click', () => suaThanh('Về như tự dựng', (ds) => S.veGoc(ds, goc)));
$('sXoa').addEventListener('click', () => suaThanh('Xóa thanh', (ds, m, nx) => { const x = new Set(caThanh(ds, nx).map((d) => d.m.id)); nx.members = nx.members.filter((o) => !x.has(o.id)); }));

// ---------------------------------------------------------------- khung sửa theo thanh đang chọn
const nhan = new THREE.Group(); A.scene.add(nhan);
function xoaNhan() { for (const o of [...nhan.children]) { nhan.remove(o); if (o.element) o.element.remove(); } }
const tenSec = () => [...new Set([...Object.keys(JIS), ...Object.keys(JIS).filter((n) => JIS[n][0] >= 120).map((n) => 'H' + n), ...(D ? Object.keys(D.sections) : [])])]
  .sort((a, b) => { const f = (n) => n.match(/\d+/g).map(Number), [x, y] = [f(a), f(b)]; return x[0] - y[0] || x[1] - y[1] || a.localeCompare(b); });
function dien(sel, cur) { sel.innerHTML = tenSec().map((n) => `<option${n === cur ? ' selected' : ''}>${n}</option>`).join(''); }
function themSec() { dien($('sThemSec'), $('sThemSec').value || 'L50X4'); }
hooks.onSelect = (m) => {
  xoaNhan(); bm = null; noi = null; dongChan(); $('noiForm').hidden = true; $('bmForm').hidden = $('bmVe').hidden = true; buChon = -1;
  $('suaForm').hidden = $('suaPham').hidden = !m; $('suaTrong').hidden = !!m;
  if (!m) return;
  dien($('sSec'), m.section);
  const leg = m.rule === 'leg';
  document.querySelectorAll('.sHuong').forEach((e) => { e.hidden = leg; });
  $('sDichGhi').textContent = m.rule === 'face' ? 'Số dương: ra ngoài mặt cột; âm: vào trong.' : 'Số dương: lên trên (thanh đứng của xà: ra xa trục xà); âm: ngược lại.';
  $('sVat0').checked = !!m.chamfer1; $('sVat1').checked = !!m.chamfer2;
  $('sBuN').value = m.bolt ? m.bolt.count : 0; $('sBuD').value = m.bolt ? m.bolt.d_mm : 16;
  ghiDs(); veBang();
  [m.p1d || m.p1, m.p2d || m.p2].forEach((p, i) => {
    const el = document.createElement('div'); el.className = 'lbl dau'; el.textContent = 'Đầu ' + (i + 1);
    const o = new A.CSS2DObject(el); o.position.set(...p); nhan.add(o);
  });
  A.requestRender();
};
function ghiDs() {
  if (noi) { const n = noiDs().length; $('sDs').textContent = n > 1 ? `Sửa ${n} mối nối ở các góc cột` : 'Chỉ sửa mối nối này'; return; }
  if (chan) { const n = chanDs().length; $('sDs').textContent = n > 1 ? `Sửa ${n} chân cột` : 'Chỉ sửa chân cột này'; return; }
  if (bm) { const n = S.banMaDoiXung(D.members, D.plates[bm.k], pham(), D.plates).length; $('sDs').textContent = n > 1 ? `Sửa ${n} bản mã giống nhau` : 'Chỉ sửa bản mã này'; if (guong2(D.plates[bm.k])) $('sDs').textContent += '. Hai bên đối xứng: sửa một bên, bên kia theo'; return; }
  const m = chon(); if (m) { const ds = S.doiXung(D.members, m, pham()).map((x) => x.m.id); $('sDs').textContent = ds.length > 1 ? `Sửa ${ds.length} thanh: ${ds.join(', ')}` : 'Chỉ sửa thanh ' + m.id; } }
$('sPham').addEventListener('change', ghiDs);

// ---------------------------------------------------------------- sửa từng bu lông ở đầu thanh
const oSo = (v, c, t) => `<input type="number" step="1" value="${+v.toFixed(1)}" data-c="${c}" aria-label="${t}">`;
const oCo = (d) => `<select data-c="d" aria-label="Cỡ bu lông">${[16, 20, 24].map((x) => `<option value="${x}"${x === d ? ' selected' : ''}>M${x}</option>`).join('')}</select>`;
const hang = (L, x, y, chon) => L.map((b, i) => `<tr data-i="${i}"${i === chon ? ' class="chon"' : ''}><td>${b.ten || i + 1}</td><td>${oSo(b[x], x, 'Dọc')}</td><td>${oSo(b[y], y, 'Ngang')}</td><td>${oCo(b.d)}</td><td><button data-x aria-label="Xóa bu lông ${i + 1}">×</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Không có bu lông</td></tr>';
// bu lông thực có ở đầu thanh: phần đặt tay, hoặc theo quy tắc nếu đầu đó có bắt bu lông
function dsBu(m, k) {
  if (m.bl_tay && m.bl_tay[k]) return m.bl_tay[k];
  return D.bolts.some((b) => b.kind === 'member' && b.id === m.id && b.dau === k) ? bulongMau(m, k) : [];
}
function veBang() { const m = chon(); if (m && m.rule !== 'leg') $('bBang').innerHTML = hang(dsBu(m, +$('bDau').value), 'doc', 'ngang', buChon); }
$('bDau').addEventListener('change', () => { buChon = -1; veBang(); });
function suaBu(ten, fn) {
  const k = +$('bDau').value;
  suaThanh(ten, (ds, m) => { const L = dsBu(m, k).map((b) => ({ ...b })), r = fn(L, m); if (r === false) return false; S.datBuLong(ds, k, r === null ? null : L); });
  veBang();
}
const kiemSo = (e, max) => { const v = Number(e.value); if (e.value === '' || !Number.isFinite(v) || Math.abs(v) > max) throw new Error('Số nhập chưa đúng.'); return v; };
$('bBang').addEventListener('change', (e) => { const i = +e.target.closest('tr').dataset.i, c = e.target.dataset.c; suaBu(`Sửa bu lông ${i + 1}`, (L, m) => { const v = kiemSo(e.target, 5000); if (c === 'doc' && (v < 0 || v > m.length * 1000)) throw new Error('Bu lông nằm ngoài thanh.'); if (c === 'ngang' && Math.abs(v) > D.sections[m.section].b / 2) throw new Error('Bu lông nằm ngoài cánh.'); L[i][c] = v; }); });
$('bBang').addEventListener('click', (e) => { if (e.target.dataset.x === undefined) return; const i = +e.target.closest('tr').dataset.i; suaBu(`Xóa bu lông ${i + 1}`, (L) => { L.splice(i, 1); }); });
$('bThem').addEventListener('click', () => suaBu('Thêm bu lông', (L, m) => { const c = L[L.length - 1], d = c ? c.d : m.bolt ? m.bolt.d_mm : 16, q = bulongMau({ type: m.type, bolt: { d_mm: d, count: 2 } }); L.push({ doc: c ? c.doc + q[1].doc - q[0].doc : q[0].doc, ngang: c ? c.ngang : 0, d }); }));
$('bGoc').addEventListener('click', () => suaBu('Bu lông theo quy tắc', () => null));
$('bmThem').addEventListener('click', () => {
  const m = chon(), k = +$('bDau').value, node = k ? m.p2 : m.p1, n = m.frames[m.variant][1];
  if (!dsBu(m, k).length) return msg('Đầu này chưa có bu lông. Thêm bu lông trước.', true);
  const ref = { node, n, members: [m.id] };
  if (timBanMa(ref) >= 0) { moBanMa(timBanMa(ref)); return msg('Đầu này đã có bản mã.'); }
  sua('Thêm bản mã', (nx) => { S.datBanMa(nx, ref, pham(), { buoc: true }); });
  const i = timBanMa(ref); if (i >= 0) moBanMa(i);
});
$('bmThem2').addEventListener('click', () => {
  const m = chon(), k = +$('bDau').value, E = cungMat2(D.members, D.sections, m, k), node = k ? m.p2 : m.p1, ref = { node, n: matCanh2(m, k, D.sections).n, members: E.map((e) => e.m.id), canh2: true };
  if (timBanMa(ref) >= 0) { moBanMa(timBanMa(ref)); return msg('Chỗ này đã có bản mã trên cánh còn lại.'); }
  const t = datCanh2(D.members, D.sections, D.plates, D.bolts, E);
  if (!t) return msg('Cánh còn lại ở đầu này quá hẹp, đang bẻ hoặc thanh quá ngắn, không đủ chỗ đặt bu lông.', true);
  const cu = D; sua('Thêm bản mã trên cánh còn lại', (nx) => { S.datBanMa(nx, ref, pham(), { buoc: true, t_mm: t.t_mm, bu: t.bu }); });
  if (D === cu) return;
  const i = timBanMa(ref); if (i >= 0) moBanMa(i);
  msg(E.length < 2 ? 'Đã thêm, nhưng tại nút này không có thanh nào khác có cánh nằm cùng mặt nên bản mã mới bắt vào một thanh.' : t.can ? `Đã thêm bản mã nối thanh ${ref.members.join(', ')}, nhưng còn ${t.can} chỗ vướng thép. Bấm Kiểm tra chạm để xem.` : `Đã thêm bản mã nối thanh ${ref.members.join(', ')}.`, E.length < 2 || !!t.can);
});
hooks.onBolt = (i) => {
  const b = D.bolts[i];
  if (b.kind === 'member') { A.select(b.id); $('bDau').value = b.dau; buChon = b.stt; veBang(); const r = $('bBang').querySelector('.chon'); if (r) r.scrollIntoView({ block: 'nearest' }); return true; }
  if (b.kind === 'noi') { A.select(null); A.showPlate(b.bm); moNoi(b.noi); return true; }
  if (b.kind === 'plate_leg') { A.select(null); A.showPlate(b.bm); moBanMa(b.bm, false, b.stt); return true; }
  return false;
};

// ---------------------------------------------------------------- sửa bản mã
const vm = (a, b) => a.map((v, i) => v + b[i]), nh = (a, k) => a.map((v) => v * k), tr = (a, b) => a.map((v, i) => v - b[i]), ch = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function timBanMa(ref) {
  let best = -1, bn = 0;
  D.plates.forEach((p, k) => { if (p.kind !== 'gusset' || !p.canh2 !== !ref.canh2 || Math.hypot(...tr(p.node, ref.node)) > 1e-4 || Math.abs(ch(p.n, ref.n)) < 0.99) return; const c = p.members.filter((i) => ref.members.includes(i)).length; if (c > bn) { bn = c; best = k; } });
  return best;
}
// đổi tọa độ khung vẽ (mm, gốc tại nút) <-> vectơ 3D từ nút
const ra2 = (p, v) => [ch(v, p.a1) * 1000, ch(v, p.a2) * 1000], ra3 = (p, q) => vm(nh(p.a1, q[0] / 1000), nh(p.a2, q[1] / 1000));
const hinh2 = (p) => { const o = ra2(p, tr(p.origin, p.node)); return p.poly.map(([x, y]) => [o[0] + x * 1000, o[1] + y * 1000]); };
const khung = new HinhBanMa($('bmSvg'), {
  khiDoi: (P) => { if (S.tuCat(P)) { msg('Các cạnh bản mã cắt nhau, chưa nhận hình này.', true); return false; } return datHinh('Sửa hình bản mã', P); },
  khiChon: (i) => { const c = i >= 0; $('bmXY').hidden = !c; $('bmDinh').textContent = c ? '' : 'Kéo chấm tròn để dời đỉnh, kéo chấm giữa cạnh để thêm đỉnh.'; if (c) { $('bmX').value = +khung.P[i][0].toFixed(1); $('bmY').value = +khung.P[i][1].toFixed(1); $('bmXoaD').disabled = khung.P.length < 4; } },
});
function suaBm(ten, fn) {                        // fn(bản mã) -> phần sửa, null = về tự tính
  if (!bm) return false;
  const p = D.plates[bm.k], cu = D;
  sua(ten, (nx) => { const v = fn(p); if (v === false) return false; if (!S.datBanMa(nx, p, pham(), v)) throw new Error('Không tìm lại được các thanh của bản mã này.'); });
  return D !== cu;
}
// bản mã ngang nối 2 thanh đối xứng: sửa một bên thì bên kia theo, trừ khi chọn "Chỉ chỗ này"
const guong2 = (p) => (pham() === 'mot' ? null : doiCanh2(D.members, D.sections, p));
function hinhDoi(p, P) {
  const G = guong2(p); if (!G) return P;
  const cu = hinh2(p), g2 = [ch(G.g, p.a1), ch(G.g, p.a2)], co = (L, q) => L.some((x) => Math.hypot(x[0] - q[0], x[1] - q[1]) < 0.05), ben = (q) => q[0] * g2[0] + q[1] * g2[1];
  const doi = P.filter((q) => !co(cu, q)), b = (doi.length ? doi : cu.filter((q) => !co(P, q))).map(ben).sort((x, y) => Math.abs(y) - Math.abs(x))[0];
  if (b === undefined) return P;
  const Q = lapDoi(P, g2, b < 0 ? -1 : 1); return Q && !S.tuCat(Q) ? Q : P;
}
const datHinh = (ten, P0) => suaBm(ten, (p) => ({ hinh: hinhDoi(p, P0) .map((q) => ra3(p, q)) }));
function trucCanh(p) {                           // hệ trục bu lông bắt thanh cánh: dọc thanh cánh (lên), ngang
  const b = D.bolts.find((x) => x.kind === 'plate_leg' && x.bm === bm.k), leg = D.members.find((m) => m.rule === 'leg' && (b ? m.id === b.id : [m.p1, m.p2].some((q) => Math.hypot(...tr(q, p.node)) < 1e-4)));
  let u = tr(leg.p2, leg.p1); u = nh(u, (u[2] < 0 ? -1 : 1) / Math.hypot(...u));
  const w = [p.n[1] * u[2] - p.n[2] * u[1], p.n[2] * u[0] - p.n[0] * u[2], p.n[0] * u[1] - p.n[1] * u[0]];
  return { u, w };
}
const matCua = (p, id) => { const m = D.members.find((x) => x.id === id); return matCanh2(m, Math.hypot(...tr(m.p1, p.node)) < 1e-3 ? 0 : 1, D.sections); };      // bản mã trên cánh còn lại: đo theo từng thanh
const buCanh = (p) => { if (p.canh2) return p.bu.map((b) => ({ ...toaCanh2(matCua(p, b.id), vm(p.node, b.v)), d: b.d, id: b.id, ten: `Thanh ${b.id}` })); const { u, w } = trucCanh(p); return p.bu.map((b) => ({ doc: ch(b.v, u) * 1000, ngang: ch(b.v, w) * 1000, d: b.d, id: b.id })); };
function moBanMa(k, giu, stt = -1) {
  const p = D.plates[k]; if (!p || p.kind !== 'gusset') return;
  const dong = !!(giu && giu.dong); xoaNhan();
  bm = { k, node: p.node, n: p.n, members: p.members, canh2: p.canh2, dong };
  $('suaTrong').hidden = true; $('suaForm').hidden = true; $('suaPham').hidden = $('bmForm').hidden = false; $('bmVe').hidden = dong;
  if (giu) A.showPlate(k);
  $('bmTen').innerHTML = `<b>Bản mã nối thanh ${p.members.join(', ')}</b>${p.sua_tay ? ' · đã sửa tay' : p.tu ? ' · app tự thêm / chỉnh khi gỡ chạm' : ''}`;
  if (![...$('bmT').options].some((o) => +o.value === p.t_mm)) $('bmT').add(new Option(p.t_mm, p.t_mm));
  $('bmT').value = p.t_mm; $('bmCanh').hidden = !p.on_leg && !p.canh2;
  $('bmCanhTen').textContent = p.canh2 ? 'Bu lông trên cánh còn lại' : 'Bu lông bắt vào thanh cánh'; $('bmBuThanh').hidden = !p.canh2; $('bmBuThanh').innerHTML = p.canh2 ? p.members.map((i) => `<option value="${i}">thanh ${i}</option>`).join('') : '';
  $('bmGoc').hidden = !!p.canh2; $('bmGhi').textContent = p.canh2 ? 'mm. Dọc: từ đầu thanh. Ngang: từ giữa cánh, dương ra mép.' : 'mm. Dọc: theo thanh cánh, từ nút, dương lên trên. Ngang: từ đường đinh.';
  if (p.on_leg || p.canh2) $('bmBang').innerHTML = hang(buCanh(p), 'doc', 'ngang', stt);
  ghiDs(); $('bmGon').disabled = p.poly.length <= 6;
  const by = new Map(D.members.map((m) => [m.id, m])), O = tr(p.origin, p.node), o2 = ra2(p, O);
  const thanh = p.members.map((id) => {          // cánh liên kết của từng thanh, chiếu lên mặt bản mã
    const m = by.get(id), h = hinhThanh(m), b = D.sections[m.section].b / 1000, L = Math.hypot(...tr(h.P2, h.P1)), dau = Math.hypot(...tr(m.p1, p.node)) < 1e-4, P0 = dau ? h.P1 : h.P2, d = nh(h.u, (dau ? 1 : -1) * Math.min(L, 1.2));
    if (p.canh2) { const f = matCua(p, id), x = Math.min(L, 1.2) * 1000; return { id, Q: [[0, -f.b / 2], [x, -f.b / 2], [x, f.b / 2], [0, f.b / 2]].map(([s, t]) => ra2(p, tr(diemCanh2(f, s, t), p.node))) }; }
    return { id, Q: [[0, -b / 2], [1, -b / 2], [1, b / 2], [0, b / 2]].map(([s, t]) => ra2(p, tr(vm(vm(P0, nh(d, s)), nh(h.e1, t)), p.node))) };
  });
  khung.dat({ P: hinh2(p), thanh, bu: p.lo.map((b) => ({ x: o2[0] + b.p[0] * 1000, y: o2[1] + b.p[1] * 1000, d: b.d, canh: b.canh !== undefined })) }, giu);
  const V = [0, 1].flatMap((t) => p.poly.map(([x, y]) => new THREE.Vector3(...vm(vm(vm(p.origin, nh(p.a1, x)), nh(p.a2, y)), nh(p.thick_dir, t * p.t_mm / 1000)))));
  const n = p.poly.length, mat = new THREE.LineBasicMaterial({ color: 0xff7a00, depthTest: false, transparent: true });
  for (const t of [0, 1]) { const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(V.slice(t * n, t * n + n)), mat); l.renderOrder = 998; nhan.add(l); }
  A.requestRender();
}
// ---- mối nối thanh cánh: noi = số thanh đoạn trên
const noiDs = () => { const m = D.members.find((x) => x.id === noi); return S.doiXung(D.members, m, pham()).map((x) => x.m).filter((x) => x.noi).map((x) => x.id); };
function moNoi(id) {
  const m = D.members.find((x) => x.id === id); if (!m || !m.noi) return;
  xoaNhan(); bm = null; noi = id; dongChan(); $('bmForm').hidden = $('bmVe').hidden = $('suaForm').hidden = $('suaTrong').hidden = true; $('suaPham').hidden = $('noiForm').hidden = false;
  const o = m.noi; $('noiTen').innerHTML = `<b>Mối nối thanh cánh ${o.duoi} – ${id}</b>${m.noi_tay ? ' · đã sửa tay' : ''}`;
  $('noiN').value = o.n; $('noiD').value = o.d; $('noiT').value = o.t; const g2 = haiHang(D.sections[m.section].b); $('noiH').value = o.g2 ? 2 : 1; $('noiH').disabled = !g2; $('noiH').title = g2 ? `2 hàng: đường đinh cách lưng ${g2.join(' và ')} mm` : 'Cánh hẹp hơn 150 mm không đủ chỗ cho 2 hàng'; $('noiX').value = o.x; $('noiGhi').textContent = `Bản nối dài ${daiNoi(o)} mm, thép góc trong ${o.goc[0]}. Mỗi bên khe có ${2 * o.n} bu lông.`; ghiDs(); A.requestRender();
}
for (const [id, k] of [['noiN', 'n'], ['noiD', 'd'], ['noiT', 't'], ['noiX', 'x']]) $(id).addEventListener('change', (e) => { const i = noi, ds = noiDs();
  sua('Sửa mối nối thanh cánh', (nx) => { const v = kiemSo(e.target, 5000); if (k === 'n' && (!Number.isInteger(v) || v < 2)) throw new Error('Mỗi cánh mỗi bên cần ít nhất 2 bu lông.'); suaNoi(nx.members, ds, { [k]: v }); }); moNoi(i); });
$('noiH').addEventListener('change', (e) => { const i = noi, ds = noiDs(), g2 = e.target.value === '2' ? haiHang(D.sections[D.members.find((x) => x.id === i).section].b) : null;
  sua('Đổi số hàng bu lông mối nối', (nx) => suaNoi(nx.members, ds, { g2 })); moNoi(i); });
// ---- chân cột: chan = số thanh đoạn thanh cánh chân đang sửa
function dongChan() { chan = null; $('chanForm').hidden = true; }
const chanDs = () => S.doiXung(D.members, D.members.find((x) => x.id === chan), pham()).map((x) => x.m.id).filter((i) => [...gocChan(D.members).values()].some((c) => c.l.id === i));
function moChan(id) {
  const C = [...gocChan(D.members).values()], l = (C.find((c) => c.l.id === id) || C[0] || {}).l; if (!l) return msg('Cột này không có thanh cánh nên chưa có chân cột.', true);
  xoaNhan(); bm = null; noi = null; chan = l.id; $('noiForm').hidden = $('bmForm').hidden = $('bmVe').hidden = $('suaForm').hidden = $('suaTrong').hidden = true; $('suaPham').hidden = $('chanForm').hidden = false;
  const T = tsChan(l), b = soBu(l); $('chanTen').innerHTML = `<b>Chân cột, thanh cánh ${l.id} (${l.section})</b>${l.de_tay ? ' · đã sửa tay' : ' · theo N122'}`;
  $('cC_co').checked = T.co; $('chanSo').hidden = !T.co; for (const k of ['a', 'b', 'day', 'lung', 'hole', 'ca', 'cb', 'suon']) $(`cC_${k}`).value = T[k];
  $('cC_cao').value = Math.max(T.cao || 0, caoMin(l)); $('cC_n').value = b.n; $('cC_d').value = b.d; ghiDs();
  const pdf = l.bolt ? `Bảng tính: ${l.bolt.count} ${l.bolt.size}, đang đặt ${2 * b.n} M${b.d}.` : 'Bảng tính không ghi bu lông cho thanh cánh này.';
  $('chanGhi').textContent = !T.co ? 'Chân này không dựng bản đế. Bấm Tự gỡ chạm tại nút để thanh xiên bắt lại vào thanh cánh.' : `${D.go_cham ? '' : 'Bản đế hiện ra sau khi bấm Tự gỡ chạm tại nút. '}${pdf} Hình và số liệu để tham khảo, chưa tính chịu lực.`; A.requestRender();
}
function datChan(ten, v) { const i = chan, ds = chanDs(); sua(ten, (nx) => suaChan(nx, ds, v)); moChan(i); }
$('sChan').addEventListener('click', () => { A.select(null); moChan(); });
$('chanDong').addEventListener('click', () => { dongChan(); $('suaPham').hidden = true; $('suaTrong').hidden = false; });
$('chanGoc').addEventListener('click', () => datChan('Chân cột về mặc định', null));
$('cC_co').addEventListener('change', (e) => datChan(e.target.checked ? 'Dựng bản đế' : 'Bỏ bản đế', { co: e.target.checked }));
for (const k of ['a', 'b', 'day', 'lung', 'hole', 'ca', 'cb', 'suon', 'cao', 'n', 'd']) $(`cC_${k}`).addEventListener('change', (e) => { let v; try { v = kiemSo(e.target, 5000); } catch (x) { msg(x.message, true); return moChan(chan); } datChan('Sửa chân cột', { [k]: v }); });
hooks.onPlate = (k) => { const p = D.plates[k]; if (p.kind === 'de') return moChan(p.members[0]); dongChan(); if (p.noi) return moNoi(p.noi); noi = null; $('noiForm').hidden = true; moBanMa(k); };
$('bmDong').addEventListener('click', () => { if (bm) bm.dong = true; $('bmVe').hidden = true; });
$('bmGon').addEventListener('click', () => datHinh('Bản mã cạnh thẳng', S.gonHinh(hinh2(D.plates[bm.k])).map((q) => q.map((v) => Math.round(v * 10) / 10))));
for (const id of ['bmX', 'bmY']) $(id).addEventListener('change', () => { try { khung.datDinh(kiemSo($('bmX'), 5000), kiemSo($('bmY'), 5000)); } catch (e) { msg(e.message, true); } });
$('bmXoaD').addEventListener('click', () => khung.xoaDinh());
$('bmT').addEventListener('change', (e) => suaBm(`Bản mã dày ${e.target.value} mm`, () => ({ t_mm: +e.target.value })));
$('bmGoc').addEventListener('click', () => suaBm('Bản mã về như tự tính', () => null));
$('bmXoa').addEventListener('click', () => suaBm('Xóa bản mã', () => ({ xoa: true })));
function suaCanh(ten, fn) { suaBm(ten, (p) => { if (p.canh2) { const L = buCanh(p), G = guong2(p), cua = (id) => JSON.stringify(L.filter((b) => b.id === id)), cu = new Map(p.members.map((i) => [i, cua(i)])); fn(L, p);
  const s = G && p.members.find((i) => cua(i) !== cu.get(i)); if (s) { const k = G.kia(s), M = L.filter((b) => b.id === s).map((b) => ({ ...b, id: k })); for (let i = L.length - 1; i >= 0; i--) if (L[i].id === k) L.splice(i, 1); L.push(...M); L.sort((a, b) => a.id - b.id); }
  return { bu: L.map((b) => ({ v: tr(diemCanh2(matCua(p, b.id), b.doc, b.ngang), p.node), d: b.d, id: b.id })) }; } const { u, w } = trucCanh(p), L = buCanh(p); fn(L); return { bu: L.map((b) => ({ v: vm(nh(u, b.doc / 1000), nh(w, b.ngang / 1000)), d: b.d, id: b.id })) }; }); }
$('bmBang').addEventListener('change', (e) => { const i = +e.target.closest('tr').dataset.i; suaCanh(`Sửa bu lông thanh cánh ${i + 1}`, (L) => { L[i][e.target.dataset.c] = kiemSo(e.target, 2000); }); });
$('bmBang').addEventListener('click', (e) => { if (e.target.dataset.x === undefined) return; const i = +e.target.closest('tr').dataset.i; suaCanh(`Xóa bu lông thanh cánh ${i + 1}`, (L) => { L.splice(i, 1); }); });
$('bmBuThem').addEventListener('click', () => suaCanh('Thêm bu lông bản mã', (L, p) => { if (p) { const id = +$('bmBuThanh').value, c = L.filter((b) => b.id === id).reduce((a, b) => (!a || b.doc > a.doc ? b : a), null); L.push(c ? { ...c, doc: c.doc + ({ 16: 50, 20: 60, 24: 70 })[c.d] } : { doc: 60, ngang: 0, d: 16, id }); return; } const c = L.reduce((a, b) => (!a || b.doc > a.doc ? b : a), null); L.push(c ? { ...c, doc: c.doc + ({ 16: 50, 20: 60, 24: 70 })[c.d] } : { doc: 0, ngang: 0, d: 16 }); }));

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
  const caNut = $('cNut').checked, L = caNut ? kiemHet(D.members, D.sections, D.plates).sort((a, b) => b.lun - a.lun) : kiemCham(D.members, D.sections, false, D.plates), ngoai = caNut ? '' : ' ngoài vùng nút', nCham = L.length;
  if (caNut) {                                   // đầu thanh có bu lông không bắt vào thép nào khác
    const lop = lopBuLong(D.members, D.sections, D.plates, D.bolts), co = new Set();
    D.bolts.forEach((b, i) => { const k = `${b.id}/${b.dau}`; if (b.kind === 'member' && lop[i] < 2 && !co.has(k)) { co.add(k); L.push({ a: b.id, ho: b.dau + 1, p: b.p }); } });
  }
  if (caNut) for (const c of dauTrong(D.members, D.bolts)) L.push({ a: c.a, trong: c.dau + 1, p: c.p });      // đầu thanh không có bu lông
  const nHo = L.length - nCham;
  if (caNut) for (const c of canBuLong(D.members, D.sections, D.plates, D.bolts).sort((a, b) => b.lun - a.lun)) L.push({ ...c, can: true });
  const nCan = L.length - nCham - nHo;
  $('chamMsg').textContent = nCham ? `${nCham} cặp chạm nhau${ngoai}. ` : `Không có cặp nào chạm nhau${ngoai}. `;
  if (nHo) $('chamMsg').textContent += `${nHo} đầu thanh chưa bắt vào thép nào khác. `;
  if (nCan) $('chamMsg').textContent += `${nCan} chỗ đầu bu lông / đai ốc bị cấn. `; else if (caNut) $('chamMsg').textContent += 'Đầu bu lông, đai ốc không cấn. ';
  if (caNut) for (const h of muiHo(D.members, D.sections, D.plates, D.bolts)) L.push({ a: h.dau[0].m.id, mui: [...new Set(h.dau.map((e) => e.m.id))].join(', '), p: h.p });
  const nMui = L.length - nCham - nHo - nCan; if (nMui) $('chamMsg').textContent += `${nMui} mũi xà chưa nối hai mặt bên. `;
  if (caNut) { const T = thieuNoi(D.members); for (const c of T) L.push({ a: c.tren.id, noi: c.duoi.section, p: c.node }); if (T.length) $('chamMsg').textContent += `${T.length} chỗ thanh cánh đổi tiết diện chưa có mối nối. `; }
  if (L.length) $('chamMsg').textContent += 'Nhấn một dòng để tới chỗ đó.';
  const by = new Map(D.members.map((m) => [m.id, m]));
  $('chamList').innerHTML = L.map((c, i) => `<li><button data-i="${i}">${c.a} (${by.get(c.a).section}) ${c.trong ? `: đầu ${c.trong} chưa có bu lông` : c.noi ? `: chưa nối với đoạn thanh cánh dưới ${c.noi}` : c.mui ? `: mũi xà, thanh ${c.mui} chưa được nối giữa hai mặt bên` : c.can ? `: ${c.i2 !== undefined ? `bu lông M${c.d} chạm bu lông thanh ${D.bolts[c.i2].id}, cách ${Math.round(c.cach)} mm` : `${c.phan} bu lông M${c.d} cấn ${c.b !== undefined ? `thanh ${c.b} (${by.get(c.b).section})` : D.plates[c.bm].kind === 'filler' ? 'tấm đệm' : D.plates[c.bm].kind === 'noi' ? 'bản nối thanh cánh' : 'bản mã'}`}, lún ${c.lun} mm` : c.ho ? `: bu lông đầu ${c.ho} chưa bắt vào thép khác` : `– ${c.b ? `${c.b} (${by.get(c.b).section})` : c.bm2 !== undefined ? 'hai bản mã' : 'bản mã'}${c.lun ? `, lún ${c.lun} mm` : ''}`}, cao ${c.p[2].toFixed(2)} m</button></li>`).join('');
  $('chamList').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const c = L[+b.dataset.i], p = new THREE.Vector3(...c.p);
    A.select(A.byId().has(c.a) ? c.a : null);
    A.setPivot(p);
    const dir = A.camera.position.clone().sub(p).normalize(); A.camera.position.copy(p).addScaledVector(dir, 1.5); A.controls.update(); A.requestRender();
  };
});

$('sGo').addEventListener('click', async () => {
  $('sGo').disabled = true; $('chamMsg').textContent = 'Đang gỡ chạm…'; await nextFrame();
  try {
    let tk = null; const cu = D;
    sua('Tự gỡ chạm tại nút', (nx) => { tk = goCham(nx).tk; });
    if (D !== cu) { $('cNut').checked = true; $('sCham').click(); msg(`Tự gỡ chạm: cắt ngắn ${tk.lui} đầu thanh, vát ${tk.vat}, bẻ cánh ${tk.be} chỗ. Bản mã đang có: ${D.plates.filter((p) => p.kind === 'gusset').length}. Tấm đệm: ${D.plates.filter((p) => p.kind === 'filler').length}. Đây là đề xuất, cần xem lại.`); }
  } finally { $('sGo').disabled = false; }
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
    if ($('mGo').checked) { $('mMsg').textContent = 'Đang gỡ chạm tại nút…'; await nextFrame(); data.report.plates = { warnings: goCham(data).warnings }; }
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
