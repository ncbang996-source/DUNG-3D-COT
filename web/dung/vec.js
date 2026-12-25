// Phép tính véc-tơ 3 chiều trên mảng [x, y, z].
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const neg = (a) => [-a[0], -a[1], -a[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const unit = (a) => { const n = len(a); return n > 0 ? [a[0] / n, a[1] / n, a[2] / n] : [...a]; };
export const round = (v, n) => { const k = 10 ** n; return Math.round(v * k) / k; };
export const roundV = (a, n) => a.map((v) => round(v, n));
export const key = (p) => p.join(',');
export const axis = (m) => unit(sub(m.p2, m.p1));
