// Đọc bảng nhóm thanh + bảng tiết diện từ các dòng chữ của PDF (giữ vị trí cột). Chuyển từ src/parse_pdf.py + merge.py.
import { round } from './vec.js';

const TYPE_MAP = { 'XÑ': 'XĐ', 'CÑ': 'CĐ' };
export const KNOWN_TYPES = ['C', 'CĐ', 'X', 'XĐ', 'G', 'XAT', 'XAD', 'XCS'];
const ROW = /^\s*(\d{1,5})\s+(H?L\s?\d+[xX]\d+)\s+(\S+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(.*)$/;
const SIZES = ['M16', 'M20', 'M24'];

export function docBang(lines) {
  const groups = new Map(), results = new Map(), errors = [];
  let cols = null;
  for (const line of lines) {
    if (line.includes('Gr:')) {
      for (const m of line.matchAll(/Gr:\s*\[\s*(\d+)\s*\]\s*((?:\d+\s*)+?)(?=Gr:|$)/g)) {
        const g = Number(m[1]);
        if (groups.has(g)) errors.push(`Nhóm ${g} xuất hiện 2 lần`);
        groups.set(g, m[2].trim().split(/\s+/).map(Number));
      }
      continue;
    }
    if (line.includes('M16') && line.includes('M20')) { cols = SIZES.filter((k) => line.includes(k)).map((k) => [k, line.indexOf(k) + 1]); continue; }
    const m = ROW.exec(line);
    if (!m) continue;
    const no = Number(m[1]), bolts = { M16: null, M20: null, M24: null };
    const fm = [...line.matchAll(/\b\d\.\d{3}\b/g)].pop();
    if (!fm) errors.push(`Thanh ${no}: không thấy số bu lông`);
    else for (const b of line.slice(fm.index + fm[0].length).matchAll(/\d+/g)) {
      const pos = fm.index + fm[0].length + b.index + (b[0].length - 1) / 2;
      const k = cols ? cols.reduce((a, c) => (Math.abs(c[1] - pos) < Math.abs(a[1] - pos) ? c : a))[0] : 'M16';
      if (bolts[k] != null) errors.push(`Thanh ${no}: 2 giá trị bu lông cùng cột ${k}`);
      bolts[k] = Number(b[0]);
    }
    const type = TYPE_MAP[m[3]] || m[3];
    if (!KNOWN_TYPES.includes(type)) errors.push(`Thanh ${no}: loại thanh lạ "${m[3]}", dựng như thanh giằng`);
    results.set(no, { section: m[2].replace(/\s/g, '').toUpperCase(), type, A_cm2: Number(m[4]), bolts });
  }
  return { groups, results, errors };
}

export function chonBuLong(bolts) {
  // ít con nhất; bằng nhau lấy đường kính nhỏ hơn
  let best = null;
  for (const k of SIZES) if (bolts[k] != null && (!best || bolts[k] < best.count)) best = { size: k, d_mm: Number(k.slice(1)), count: bolts[k] };
  return best;
}

export function ghep(members, bang) {
  const grpOf = new Map(), out = [], missing = [], errors = [];
  for (const [g, mem] of bang.groups) for (const id of mem) {
    if (grpOf.has(id)) errors.push(`Thanh ${id} nằm ở 2 nhóm: ${grpOf.get(id)} và ${g}`);
    grpOf.set(id, g);
  }
  for (const m of members) {
    const g = grpOf.get(m.id);
    const r = g != null ? bang.results.get(bang.groups.get(g)[0]) || bang.groups.get(g).map((i) => bang.results.get(i)).find(Boolean) : bang.results.get(m.id);
    if (!r) { missing.push(m.id); continue; }
    out.push({ id: m.id, p1: m.p1, p2: m.p2, length: m.length, node1: m.node1, node2: m.node2, group: g ?? 0,
      section: r.section, type: r.type, A_cm2: r.A_cm2, bolts: r.bolts, bolt: chonBuLong(r.bolts),
      mass_kg: round(r.A_cm2 * 1e-4 * m.length * 7850, 3) });
  }
  if (missing.length) errors.push(`${missing.length} thanh không có tiết diện trong bảng, chưa dựng: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? '…' : ''}`);
  const ids = new Set(members.map((m) => m.id));
  const extra = [...grpOf.keys()].filter((i) => !ids.has(i));
  if (extra.length) errors.push(`${extra.length} thanh có trong bảng nhưng không có trong DXF: ${extra.slice(0, 20).join(', ')}`);
  return { model: out, errors };
}
