// Khung vẽ 2D sửa hình bản mã: kéo đỉnh, thêm / bớt đỉnh, nhập tọa độ. Đơn vị mm, gốc tại nút.
const NS = 'http://www.w3.org/2000/svg', BUOC = 5;
const el = (t, a, cha) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); cha.appendChild(e); return e; };

export class HinhBanMa {
  // khiDoi(P): hình mới; trả về false nếu không nhận (khung vẽ quay về hình cũ)
  constructor(svg, { khiDoi, khiChon }) {
    Object.assign(this, { svg, khiDoi, khiChon, chon: -1, keo: null });
    svg.addEventListener('pointerdown', (e) => this.xuong(e));
    svg.addEventListener('pointermove', (e) => this.di(e));
    svg.addEventListener('pointerup', () => this.len());
    svg.addEventListener('pointercancel', () => { this.keo = null; this.P = this.goc.map((p) => [...p]); this.ve(); });
  }
  // d = {P, bu: [{x, y, d, canh}], thanh: [{id, Q: [[x, y]...]}]}
  dat(d, giuChon) {
    this.d = d; this.goc = d.P; this.P = d.P.map((p) => [...p]); this.keo = null;
    if (!giuChon || this.chon >= this.P.length) this.chon = -1;
    const X = this.P.map((p) => p[0]), Y = this.P.map((p) => p[1]), r = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)) * 0.16 + 15;
    const v = [Math.min(...X) - r, Math.min(...Y) - r, Math.max(...X) - Math.min(...X) + 2 * r, Math.max(...Y) - Math.min(...Y) + 2 * r];
    this.svg.setAttribute('viewBox', v.join(' ')); this.c = Math.max(v[2], v[3]) / 400;       // 1 px màn hình ~ c mm
    this.ve(); this.khiChon(this.chon);
  }
  ve() {
    const { svg, P, c } = this, n = P.length; svg.textContent = '';
    for (const t of this.d.thanh) { const g = el('polygon', { points: t.Q.map((q) => q.join()).join(' '), class: 'th', 'stroke-width': c }, svg); el('title', {}, g).textContent = 'Thanh ' + t.id; }
    el('polygon', { points: P.map((q) => q.join()).join(' '), class: 'bm', 'stroke-width': 2 * c }, svg);
    for (const b of this.d.bu) el('circle', { cx: b.x, cy: b.y, r: b.d / 2, class: b.canh ? 'bu canh' : 'bu', 'stroke-width': c }, svg);
    P.forEach((p, i) => {
      const q = P[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (L > 45 * c) {
        el('circle', { cx: m[0], cy: m[1], r: 5 * c, class: 'giua', 'stroke-width': c, 'data-g': i }, svg);
        const tam = P.reduce((a, s) => [a[0] + s[0] / n, a[1] + s[1] / n], [0, 0]); let nx = -(q[1] - p[1]) / L, ny = (q[0] - p[0]) / L;
        if ((m[0] - tam[0]) * nx + (m[1] - tam[1]) * ny < 0) { nx = -nx; ny = -ny; }
        el('text', { x: m[0] + nx * 17 * c, y: m[1] + ny * 17 * c, 'font-size': 12 * c, class: 'kt' }, svg).textContent = Math.round(L);
      }
    });
    P.forEach((p, i) => el('circle', { cx: p[0], cy: p[1], r: 7 * c, class: i === this.chon ? 'dinh chon' : 'dinh', 'stroke-width': 1.5 * c, 'data-d': i }, svg));
  }
  toaDo(e) { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(this.svg.getScreenCTM().inverse()); return [p.x, p.y]; }
  xuong(e) {
    const { d, g } = e.target.dataset || {};
    if (g !== undefined) { this.P.splice(+g + 1, 0, this.toaDo(e)); this.chon = +g + 1; } else this.chon = d === undefined ? -1 : +d;
    if (this.chon >= 0) { this.keo = { i: this.chon, them: g !== undefined, dau: this.toaDo(e), di: false }; this.svg.setPointerCapture(e.pointerId); }
    this.ve(); this.khiChon(this.chon);
  }
  di(e) {
    if (!this.keo) return;
    const p = this.toaDo(e);
    if (!this.keo.di && Math.hypot(p[0] - this.keo.dau[0], p[1] - this.keo.dau[1]) < 3 * this.c) return;
    this.keo.di = true; this.P[this.keo.i] = p.map((v) => Math.round(v / BUOC) * BUOC);
    this.ve(); this.khiChon(this.chon);
  }
  len() { const k = this.keo; this.keo = null; if (k && (k.di || k.them)) { if (k.them && !k.di) this.P[k.i] = this.P[k.i].map(Math.round); this.xong(); } }
  xong() { if (this.khiDoi(this.P.map((p) => [...p])) === false) { this.P = this.goc.map((p) => [...p]); if (this.chon >= this.P.length) this.chon = -1; this.ve(); this.khiChon(this.chon); } }
  datDinh(x, y) { if (this.chon < 0) return; this.P[this.chon] = [x, y]; this.xong(); }
  xoaDinh() { if (this.chon < 0 || this.P.length < 4) return; this.P.splice(this.chon, 1); this.chon = -1; this.xong(); }
}
