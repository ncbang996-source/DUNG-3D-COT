// Khung HTML màn hình danh sách cột + hộp thoại.
export const HTML_NHA = `
<main id="nha">
  <header><h1>Dựng cột 3D</h1><span id="nhaBan" class="muted"></span></header>
  <div class="row"><button id="nhaMoi" class="chinh">Cột mới từ DXF + PDF…</button><button id="nhaNhan">Nhận file cột…</button>
    <input id="nhaTim" type="search" placeholder="Tìm tên cột" aria-label="Tìm tên cột" hidden></div>
  <div id="nhaMsg" class="muted" role="status"></div>
  <div id="nhaTrong" hidden><p><b>Chưa có cột nào.</b></p>
    <p>Bấm "Cột mới" rồi chọn file DXF đường tim và PDF bảng nhóm, tiết diện. Cũng có thể kéo thả file vào đây.<br>
    Nếu người khác gửi cho bạn file .cot, bấm "Nhận file cột".</p></div>
  <ul id="nhaDs"></ul>
  <footer class="muted">Các cột lưu tại: <span id="nhaDir"></span> <button id="nhaMoDir">Mở thư mục</button> <button id="nhaDoiDir">Đổi thư mục…</button></footer>
</main>
<dialog id="dlgMoi"><h1>Cột mới</h1>
  <p class="muted">Cần 2 file cùng một cột, chọn một lượt hoặc từng file.</p>
  <label class="filebtn">Chọn file DXF, PDF<input type="file" id="mIn" accept=".dxf,.pdf" multiple hidden></label>
  <p>DXF đường tim: <b id="mDxf"></b><br>PDF bảng tiết diện: <b id="mPdf"></b></p>
  <label>Tên cột <input id="mTen" maxlength="100"></label>
  <label class="inl"><input type="checkbox" id="mGo" checked> Tự gỡ chạm tại nút (cắt ngắn, vát góc, thêm bản mã)</label>
  <div id="mMsg" class="muted" role="status"></div>
  <div class="row"><button id="mTao" class="chinh">Dựng cột</button><button data-dong>Hủy</button></div></dialog>
<dialog id="dlgTen"><form method="dialog"><label>Tên cột <input id="tenMoi" maxlength="100" required></label>
  <div class="row"><button value="ok" class="chinh">Đổi tên</button><button type="button" data-dong>Hủy</button></div></form></dialog>`;
