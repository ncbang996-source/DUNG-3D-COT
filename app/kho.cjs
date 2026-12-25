// Kho cột: mỗi cột là một file .cot (JSON) trong một thư mục. Chỉ thao tác với file nằm trực tiếp trong thư mục kho.
const fs = require('fs/promises');
const path = require('path');

const DUOI = '.cot', CAM = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
const tenSach = (t) => {
  let s = String(t || '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100).replace(/[. ]+$/, '');
  if (!s || CAM.test(s)) s = 'Cột ' + s;
  return s.trim();
};
function doc(text) {            // kiểm file cột; ném lỗi tiếng Việt nếu không đúng
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('File hỏng hoặc không phải file cột.'); }
  if (!j || j.app !== 'dung-cot-3d' || !j.data || !Array.isArray(j.data.members)) throw new Error('Không phải file cột của phần mềm này.');
  return j;
}

class Kho {
  constructor(dir) { this.dir = dir; this.nho = new Map(); }
  duong(file) {
    if (typeof file !== 'string' || path.basename(file) !== file || !file.toLowerCase().endsWith(DUOI)) throw new Error('Tên file không hợp lệ.');
    return path.join(this.dir, file);
  }
  async tenTrong(ten, tru) {         // tên file chưa dùng: "NC111.cot", "NC111 (2).cot"...
    await fs.mkdir(this.dir, { recursive: true });
    const co = new Set((await fs.readdir(this.dir)).map((f) => f.toLowerCase().normalize('NFC'))), goc = tenSach(ten);
    for (let i = 1; ; i++) { const f = (i > 1 ? `${goc} (${i})` : goc) + DUOI; if (!co.has(f.toLowerCase()) || f === tru) return f; }
  }
  async ds() {
    await fs.mkdir(this.dir, { recursive: true });
    const out = [];
    for (const file of (await fs.readdir(this.dir)).filter((f) => f.toLowerCase().endsWith(DUOI))) {
      try {
        const p = this.duong(file), st = await fs.stat(p), k = `${st.mtimeMs}/${st.size}`;
        let n = this.nho.get(file);
        if (!n || n.k !== k) {
          let meta = {}, loi = null;
          try { const j = doc(await fs.readFile(p, 'utf8')); meta = { thanh: j.data.members.length, ...j.meta }; } catch (e) { loi = e.message; }
          this.nho.set(file, n = { k, meta, loi });
        }
        out.push({ file, ten: file.slice(0, -DUOI.length), luc: st.mtimeMs, meta: n.meta, loi: n.loi });
      } catch { /* file vừa bị xóa hoặc không đọc được: bỏ qua */ }
    }
    return out.sort((a, b) => b.luc - a.luc);
  }
  async mo(file) {
    const p = this.duong(file), text = await fs.readFile(p, 'utf8');
    return { file, ten: file.slice(0, -DUOI.length), luc: (await fs.stat(p)).mtimeMs, duAn: doc(text) };
  }
  // ghi an toàn: ghi file tạm rồi đổi tên; nếu file đã bị nơi khác sửa từ lần đọc trước thì lưu thành bản riêng
  async ghi(file, text, luc) {
    let p = this.duong(file), rieng = false;
    const st = await fs.stat(p).catch(() => null);
    if (luc != null && st && Math.abs(st.mtimeMs - luc) > 1) { file = await this.tenTrong(file.slice(0, -DUOI.length) + ' - bản của tôi'); p = this.duong(file); rieng = true; }
    await fs.mkdir(this.dir, { recursive: true });
    const tam = p + '.tam';
    await fs.writeFile(tam, text, 'utf8');
    await fs.rename(tam, p);
    return { file, ten: file.slice(0, -DUOI.length), luc: (await fs.stat(p)).mtimeMs, rieng };
  }
  async tao(ten, text) { doc(text); return this.ghi(await this.tenTrong(ten), text, null); }
  async doiTen(file, ten) {
    const cu = this.duong(file), moi = tenSach(ten) + DUOI;
    if (moi === file) return file;
    const f = moi.toLowerCase() === file.toLowerCase() ? moi : await this.tenTrong(ten, file);
    if (f === file) return file;
    await fs.rename(cu, this.duong(f));
    return f;
  }
  async nhanBan(file) { const f = await this.tenTrong(file.slice(0, -DUOI.length) + ' - bản sao'); await fs.copyFile(this.duong(file), this.duong(f)); return f; }
  async nhan(nguon) {           // nhận file .cot / .json người khác gửi
    const text = await fs.readFile(nguon, 'utf8'); doc(text);
    if (path.resolve(path.dirname(nguon)) === path.resolve(this.dir) && nguon.toLowerCase().endsWith(DUOI)) return path.basename(nguon);
    const f = await this.tenTrong(path.basename(nguon).replace(/\.(cot|json)$/i, ''));
    await fs.writeFile(this.duong(f), text, { encoding: 'utf8', flag: 'wx' });
    return f;
  }
}
module.exports = { Kho, tenSach, doc };
