// Đọc chữ PDF ngay trong trình duyệt, trả về các dòng giữ vị trí cột (giống pdftotext -layout).
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs';

globalThis.pdfjsWorker = worker;      // chạy trong trang, không tải file worker riêng (dùng được khi mở bằng file://)

export async function docPdf(buffer) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, disableFontFace: true, useSystemFonts: true, verbosity: 0 }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
    const it = tc.items.filter((i) => i.str && i.str.trim()).map((i) => {
      const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]);
      return { s: i.str, x, y, w: i.width };
    }).sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    for (const i of it) { const r = rows[rows.length - 1]; r && Math.abs(r.y - i.y) < 2.5 ? r.items.push(i) : rows.push({ y: i.y, items: [i] }); }
    // độ rộng 1 ký tự nhỏ nhất thường gặp -> lưới cột
    const cw = it.map((i) => i.w / i.s.length).filter((v) => v > 0).sort((a, b) => a - b), c = Math.max(1, cw[Math.floor(cw.length * 0.1)] || 4);
    for (const r of rows) {
      let line = '', end = -Infinity;
      for (const i of r.items.sort((a, b) => a.x - b.x)) {
        const glued = i.x - end < c * 0.25;
        const col = Math.round(i.x / c);
        if (!glued && line) line += ' ';
        if (!glued) line = line.padEnd(col);
        line += i.s; end = i.x + i.w;
      }
      out.push(line);
    }
  }
  return out;
}
