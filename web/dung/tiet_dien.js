// Thư viện thép góc đều cạnh JIS G3192 (b, t, r1, r2 mm). Chuyển từ src/section_library.py.
import { round } from './vec.js';

export const JIS = {
  L50X4: [50, 4, 6.5, 3], L60X5: [60, 5, 6.5, 3], L65X5: [65, 5, 8.5, 3], L70X6: [70, 6, 8.5, 4], L75X6: [75, 6, 8.5, 4],
  L80X6: [80, 6, 8.5, 4], L90X7: [90, 7, 10, 5], L100X7: [100, 7, 10, 5], L120X8: [120, 8, 12, 5], L130X9: [130, 9, 12, 6],
  L130X12: [130, 12, 12, 8.5], L150X12: [150, 12, 14, 7], L150X15: [150, 15, 14, 10], L175X12: [175, 12, 15, 11],
};
const arc = (cx, cy, r, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, k) => {
  const a = a0 + (a1 - a0) * k / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

function profile(b, t, r1, r2) {
  const H = Math.PI / 2;
  const pts = [[0, 0], [b, 0], ...arc(b - r2, t - r2, r2, 0, H), ...arc(t + r1, t + r1, r1, -H, -Math.PI), ...arc(t - r2, b - r2, r2, 0, H), [0, b]];
  return pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-9);
}
function props(P) {
  let a = 0, cx = 0, cy = 0;
  P.forEach(([x0, y0], i) => { const [x1, y1] = P[(i + 1) % P.length], c = x0 * y1 - x1 * y0; a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; });
  a /= 2;
  return [a, cx / (6 * a), cy / (6 * a)];
}

// Trả {sec, canhBao}. Tiết diện ngoài bảng: lấy b, t theo tên, bán kính ước lượng (báo lại).
export function tietDien(name, A_pdf = null) {
  const base = name.toUpperCase().replace(/^H/, '');
  const m = /^L(\d+)X(\d+)$/.exec(base);
  if (!m) return { sec: null, canhBao: `${name}: không phải thép góc đều cạnh, chưa dựng được` };
  let v = JIS[base], canhBao = null;
  if (!v) {
    const b = Number(m[1]), t = Number(m[2]);
    v = [b, t, Math.round(b * 0.1 * 2) / 2, Math.round(t * 0.55 * 2) / 2];
    canhBao = `${name}: ngoài bảng tiết diện có sẵn, bán kính góc lấy ước lượng (r1 = ${v[2]}, r2 = ${v[3]} mm)`;
  }
  const [b, t, r1, r2] = v, P = profile(b, t, r1, r2), [aPoly, cx, cy] = props(P);
  const A = 2 * b * t - t * t + (1 - Math.PI / 4) * (r1 * r1 - 2 * r2 * r2);
  const dev = A_pdf ? (A / 100 - A_pdf) / A_pdf * 100 : null;
  if (dev != null && Math.abs(dev) >= 1) canhBao = `${canhBao ? canhBao + '; ' : name + ': '}diện tích hình học ${(A / 100).toFixed(2)} cm² lệch ${dev.toFixed(1)}% so với bảng ${A_pdf}`;
  return { canhBao, sec: { name, base, standard: JIS[base] ? 'JIS G3192' : 'ước lượng', b, t, r1, r2, A_geom_cm2: round(A / 100, 3), A_poly_cm2: round(aPoly / 100, 3),
    A_pdf_cm2: A_pdf ?? round(A / 100, 2), A_dev_pct: dev == null ? 0 : round(dev, 3), cx: round(cx, 2), cy: round(cy, 2), gauge: b / 2,
    profile: P.map(([x, y]) => [round(x, 3), round(y, 3)]) } };
}
