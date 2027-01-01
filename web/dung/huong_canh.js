// Hướng cánh thép góc theo quy tắc đã chốt (xem chú thích đầy đủ trong src/orientation.py - bản gốc Python).
// Lưng tại gốc tiết diện; cánh 1 dọc e1, cánh 2 dọc e2; đường tim DXF = đường đinh giữa cánh.
import { add, sub, mul, neg, dot, cross, len, dist, unit, key, axis, round } from './vec.js';

const FACE_TOL = 2e-3, EXCL_ADD = 0.03, STEP = 0.02, EPS = 0.5e-3;
export const VARIANTS = ['in+', 'in-', 'out+', 'out-'];
export const isLeg = (m) => m.type === 'C' || m.type === 'CĐ';
const pair = (m) => [m.p1, m.p2];

// Thân cột vuông quanh trục z, nửa bề rộng h(z) nội suy theo thanh cánh
export class Than {
  constructor(model) {
    const pts = new Map();
    for (const m of model) if (isLeg(m)) for (const p of pair(m)) pts.set(p[2], Math.abs(p[0]));
    this.z = [...pts.keys()].sort((a, b) => a - b);
    this.h = this.z.map((z) => pts.get(z));
  }
  half(z) {
    const { z: Z, h } = this, n = Z.length;
    if (z <= Z[0]) return h[0];
    if (z >= Z[n - 1]) return h[n - 1];
    let i = 1; while (Z[i] < z) i++;
    return h[i - 1] + (h[i] - h[i - 1]) * (z - Z[i - 1]) / (Z[i] - Z[i - 1]);
  }
  facesOf([x, y, z]) {
    if (z < this.z[0] - FACE_TOL || z > this.z[this.z.length - 1] + FACE_TOL) return [];
    const h = this.half(z), f = [], T = FACE_TOL;
    if (Math.abs(x - h) < T && Math.abs(y) <= h + T) f.push('+x');
    if (Math.abs(x + h) < T && Math.abs(y) <= h + T) f.push('-x');
    if (Math.abs(y - h) < T && Math.abs(x) <= h + T) f.push('+y');
    if (Math.abs(y + h) < T && Math.abs(x) <= h + T) f.push('-y');
    return f;
  }
  common(m) { const b = this.facesOf(m.p2); return this.facesOf(m.p1).filter((f) => b.includes(f)); }
  normal(face, z0, z1) {
    let za = Math.min(z0, z1), zb = Math.max(z0, z1);
    if (zb - za < 1e-6) { za -= 0.05; zb += 0.05; }
    const s = (this.half(zb) - this.half(za)) / (zb - za);
    const a = { '+x': [1, 0], '-x': [-1, 0], '+y': [0, 1], '-y': [0, -1] }[face];
    return unit([a[0], a[1], -s]);
  }
}

// Thanh cánh: khoảng cách đường tim sơ đồ -> lưng (mm) và -> mép cánh (mm). Mặc định đường tim ở giữa cánh;
// cột đã có mối nối thì các đoạn trên dời ra ngoài cho phẳng mặt trong (phangTrong) nên lưng xa đường tim hơn.
export const lungC = (l, lib) => (l.g ? l.g[0] : lib[l.section].b / 2);
export const mepC = (l, lib) => lib[l.section].b - lungC(l, lib);
export const giuaC = (l, lib) => lib[l.section].b / 2 - lungC(l, lib);      // tim cánh so với đường tim sơ đồ, dương vào trong
// Mặt trong hai đoạn thanh cánh nối nhau trùng phẳng, tính từ đoạn chân cột (giữ đúng đường tim sơ đồ) lên trên - người dùng chốt, như N122
export function phangTrong(members, lib) {
  const N = new Map(), L = members.filter(isLeg).sort((a, b) => a.p1[2] + a.p2[2] - b.p1[2] - b.p2[2]);
  for (const l of L) { const [duoi, tren] = l.p1[2] < l.p2[2] ? [l.p1, l.p2] : [l.p2, l.p1], a = N.get(key(duoi)), s = lib[l.section], g = round(a ? a.g[0] - lib[a.section].t + s.t : s.b / 2, 3);
    l.g = [g, g]; N.set(key(tren), l); }
}
export function canhTai(model, lib, z) {     // tiết diện thanh cánh (b, t theo m) tại cao độ z
  let best = null;
  for (const m of model) {
    if (!isLeg(m) || m.p1[0] <= 0 || m.p1[1] <= 0) continue;
    const z0 = Math.min(m.p1[2], m.p2[2]), z1 = Math.max(m.p1[2], m.p2[2]);
    const d = z0 - 1e-6 <= z && z < z1 - 1e-6 ? 0 : Math.min(Math.abs(z - z0), Math.abs(z - z1)) + 1e-9;
    if (!best || d < best.d) best = { d, m };
  }
  return [2 * lungC(best.m, lib) / 1000, lib[best.m.section].t / 1000];
}

function capX(model, body) {                 // id -> [NGOÀI?, cao độ nút giao]
  const legNodes = new Set(model.filter(isLeg).flatMap((m) => pair(m).map(key)));
  const faceOf = new Map(), byNode = new Map(), res = new Map();
  for (const m of model) if (!isLeg(m)) { const c = body.common(m); if (c.length === 1) faceOf.set(m.id, c[0]); }
  for (const m of model) if (faceOf.has(m.id)) for (const p of pair(m)) { const k = key(p); byNode.has(k) ? byNode.get(k).push(m) : byNode.set(k, [m]); }
  for (const [nd, ms] of byNode) {
    if (legNodes.has(nd)) continue;
    const z = Number(nd.split(',')[2]);
    const diag = ms.filter((m) => { const a = Math.abs(axis(m)[2]); return a > 1e-3 && a < 1 - 1e-3; });
    const pairs = [];
    diag.forEach((a, i) => { for (const b of diag.slice(i + 1)) if (faceOf.get(a.id) === faceOf.get(b.id) && Math.abs(Math.abs(dot(axis(a), axis(b))) - 1) < 1e-4) pairs.push([a, b]); });
    if (pairs.length < 2) continue;
    for (const pr of pairs) for (const m of pr) {
      const right = cross(neg(body.normal(faceOf.get(m.id), m.p1[2], m.p2[2])), [0, 0, 1]);
      let u = axis(m); if (u[2] < 0) u = neg(u);
      const old = res.get(m.id);
      res.set(m.id, [dot(u, right) > 0, old && Math.abs(old[1] - z) > 1e-6 ? Math.min(old[1], z) : z]);
    }
  }
  return res;
}

export function khungCanh(m, body) {
  const u = axis(m), mid = mul(add(m.p1, m.p2), 0.5), sx = Math.sign(mid[0]), sy = Math.sign(mid[1]);
  const fx = sx > 0 ? '+x' : '-x', fy = sy > 0 ? '+y' : '-y';
  let dA = unit(cross(u, body.normal(fx, m.p1[2], m.p2[2]))); if (dA[1] * sy > 0) dA = neg(dA);
  let dB = unit(cross(u, body.normal(fy, m.p1[2], m.p2[2]))); if (dB[0] * sx > 0) dB = neg(dB);
  const e2 = unit(sub(sub(dB, mul(dA, dot(dB, dA))), mul(u, dot(dB, u))));
  return { u, e1: dA, e2, rule: 'leg', faces: [fx, fy] };
}

export function khungThanh(m, body) {        // khung 4 phương án của thanh không phải thanh cánh
  const u = unit(sub(m.p2, m.p1)), common = body.common(m), mid = mul(add(m.p1, m.p2), 0.5), frames = {};
  let w, inward, info;
  if (common.length === 1) {
    let n = body.normal(common[0], m.p1[2], m.p2[2]);
    n = unit(sub(n, mul(u, dot(n, u))));
    w = unit(cross(n, u));
    if (w[2] < -1e-9 || (Math.abs(w[2]) <= 1e-9 && w[0] + w[1] < 0)) w = neg(w);
    inward = neg(n);
    info = { rule: 'face', face: common[0], n };
  } else {
    let h = cross([0, 0, 1], u);
    if (len(h) < 1e-6) {                       // thanh đứng ngoài mặt thân (thanh đứng của xà)
      let n = [0, mid[1] >= 0 ? 1 : -1, 0];
      n = unit(sub(n, mul(u, dot(n, u))));
      w = mid[0] >= 0 ? [1, 0, 0] : [-1, 0, 0];
      inward = neg(n);
      info = { rule: 'plan', faces: [...common].sort(), vertical: true };
    } else {
      h = unit(h);
      let n = unit(cross(u, h)); if (n[2] < 0) n = neg(n);
      const hr = h[0] * mid[0] + h[1] * mid[1];
      w = hr >= 0 ? h : neg(h);
      // thanh nằm đúng phương bán kính (thanh chéo góc vách): không có phía "xa trục"; lấy cùng chiều quay ở cả 4 góc
      if (Math.abs(hr) < 1e-6 && Math.hypot(mid[0], mid[1]) > 1e-6) w = unit([-mid[1], mid[0], 0]);
      const up = m.type === 'XAD';
      inward = up ? n : neg(n);
      info = { rule: 'plan', faces: [...common].sort(), default_up: up };
    }
  }
  for (const v of VARIANTS) frames[v] = [v[v.length - 1] === '+' ? neg(w) : w, v.startsWith('in') ? inward : neg(inward)];
  return { u, info, frames };
}

// đổi chỗ '+' và '-': thanh vách đi xuyên tâm, hai nửa có phía "xa trục" ngược nhau
const daoLung = (F) => ({ 'in+': F['in-'], 'in-': F['in+'], 'out+': F['out-'], 'out-': F['out+'] });

export function doDich(n, bc, tc) {           // ép sát mặt trong / ngoài cánh thanh cánh
  const o = {};
  for (const v of VARIANTS) o[v] = mul(n, v.startsWith('in') ? bc / 2 - tc : bc / 2);
  return o;
}

// ---------------------------------------------------------------- khối thép góc = 2 hộp, kiểm tra chạm
export class Khoi {
  constructor(p1, p2, u, e1, e2, g, b, t) {
    Object.assign(this, { p1, p2, u, e1, e2, g, b, t });
    this.L = dist(p1, p2);
    this.lo = [Infinity, Infinity, Infinity]; this.hi = [-Infinity, -Infinity, -Infinity];
    for (const x of [0, this.L]) for (const a of [0, b]) for (const c of [0, b]) {
      const q = this.world(x, a, c);
      for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], q[i]); this.hi[i] = Math.max(this.hi[i], q[i]); }
    }
  }
  world(x, s1, s2) {
    const { p1, u, e1, e2, g } = this, a = s1 - g[0], c = s2 - g[1];
    return [p1[0] + x * u[0] + a * e1[0] + c * e2[0], p1[1] + x * u[1] + a * e1[1] + c * e2[1], p1[2] + x * u[2] + a * e1[2] + c * e2[2]];
  }
  contains(P) {
    const d = sub(P, this.p1), x = dot(d, this.u);
    if (x <= EPS || x >= this.L - EPS) return false;
    const a = dot(d, this.e1) + this.g[0], c = dot(d, this.e2) + this.g[1], { b, t } = this;
    if (a <= EPS || c <= EPS || a >= b - EPS || c >= b - EPS) return false;
    return c < t - EPS || a < t - EPS;
  }
  samples() {
    if (this._s) return this._s;
    const n = Math.max(2, Math.floor(this.L / STEP) + 1), { b, t } = this, cr = [], P = [];
    for (let i = 0; i < 6; i++) cr.push([b * i / 5, 0], [b * i / 5, t]);
    for (let i = 0; i < 5; i++) cr.push([0, t + (b - t) * i / 4], [t, t + (b - t) * i / 4]);
    for (let i = 0; i < n; i++) for (const [a, c] of cr) P.push(this.world(this.L * i / (n - 1), a, c));
    return (this._s = P);
  }
  bbox(o) { for (let i = 0; i < 3; i++) if (this.lo[i] > o.hi[i] || o.lo[i] > this.hi[i]) return false; return true; }
}
export function cham(a, b, shared, excl) {     // điểm chạm đầu tiên ngoài vùng nút chung, hoặc null
  if (!a.bbox(b)) return null;
  for (const [s, o] of [[a, b], [b, a]]) for (const P of s.samples()) {
    if (P[0] < o.lo[0] || P[0] > o.hi[0] || P[1] < o.lo[1] || P[1] > o.hi[1] || P[2] < o.lo[2] || P[2] > o.hi[2]) continue;
    if (shared.some((n) => dist(P, n) <= excl)) continue;
    if (o.contains(P)) return P;
  }
  return null;
}
export const nutChung = (a, b) => pair(a).filter((p) => pair(b).some((q) => key(p) === key(q)));
export const vungNut = (a, b) => Math.max(a.b, b.b) + EXCL_ADD;

// ---------------------------------------------------------------- giải
export function huongCanh(model, lib) {
  const body = new Than(model), byId = new Map(model.map((m) => [m.id, m]));
  const placed = new Map(), chosen = new Map(), F = new Map();
  const log = { flipped_out: [], heel_swapped: [], unresolved: [], overridden: [], endpoint_shift: [], chain_unified: [] };
  const S = (m) => lib[m.section];
  const legs = model.filter(isLeg), others = model.filter((m) => !isLeg(m));
  const bySize = (a, b) => S(b).b - S(a).b || S(b).t - S(a).t;
  others.sort((a, b) => bySize(a, b) || a.id - b.id);
  const res = new Map();
  for (const m of legs) {
    const s = S(m), b = s.b / 1000, k = khungCanh(m, body);
    placed.set(m.id, new Khoi(m.p1, m.p2, k.u, k.e1, k.e2, [b / 2, b / 2], b, s.t / 1000));
    res.set(m.id, { ...k, g: [b / 2, b / 2], variant: 'leg' });
  }
  const xo = capX(model, body), xs = [...xo.keys()].sort((a, b) => a - b);
  log.x_members = { outside: xs.filter((i) => xo.get(i)[0]), inside: xs.filter((i) => !xo.get(i)[0]) };

  // thanh liền: các đoạn cùng tiết diện, thẳng hàng qua nút = một thanh
  const par = new Map(others.map((m) => [m.id, m.id]));
  const find = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
  const nodesOf = new Map();
  for (const m of others) for (const p of pair(m)) { const k = key(p); nodesOf.has(k) ? nodesOf.get(k).push(m) : nodesOf.set(k, [m]); }
  for (const ms of nodesOf.values()) ms.forEach((a, i) => { for (const b of ms.slice(i + 1))
    if (a.section === b.section && Math.abs(Math.abs(dot(axis(a), axis(b))) - 1) < 1e-4) par.set(find(a.id), find(b.id)); });
  const chains = new Map();
  for (const m of others) { const r = find(m.id); chains.has(r) ? chains.get(r).push(m.id) : chains.set(r, [m.id]); }
  const chainOut = new Map(), chainZ = new Map();
  for (const c of chains.values()) {
    const out = c.some((j) => xo.has(j) && xo.get(j)[0]), zx = c.filter((j) => xo.has(j)).map((j) => xo.get(j)[1]);
    for (const j of c) { chainOut.set(j, out); if (zx.length) chainZ.set(j, Math.min(...zx)); }
  }
  log.chains = [...chains.values()].filter((c) => c.length > 1).map((c) => [...c].sort((a, b) => a - b));
  const legPts = new Set(legs.flatMap((m) => pair(m).map(key)));

  const setup = (m) => {
    const { u, info, frames } = khungThanh(m, body);
    const f = { u, info, frames, p1: [...m.p1], p2: [...m.p2], offs: Object.fromEntries(VARIANTS.map((v) => [v, [0, 0, 0]])), allowed: VARIANTS };
    if (info.rule === 'face') {
      let z = chainZ.get(m.id);
      if (z === undefined) {
        const on = pair(m).filter((p) => legPts.has(key(p))).map((p) => p[2]);
        z = on.length ? Math.min(...on) : (m.p1[2] + m.p2[2]) / 2;
      }
      const [bc, tc] = canhTai(model, lib, z), side = chainOut.get(m.id) ? 'out' : 'in';
      f.offs = doDich(info.n, bc, tc);
      f.allowed = [side + '+', side + '-'];
      Object.assign(info, { x_pair: xo.has(m.id), leg_ref_z: z });
    }
    return f;
  };
  const solid = (m, f, v) => {
    const s = S(m), [e1, e2] = f.frames[v], o = f.offs[v];
    return new Khoi(add(f.p1, o), add(f.p2, o), f.u, e1, e2, [s.b / 2000, 0], s.b / 1000, s.t / 1000);
  };
  const hitsOf = (m, sol, pools) => {
    const seen = new Set(), hits = [];
    for (const pool of pools) for (const [i, o] of pool) {
      if (i === m.id || seen.has(i)) continue;
      seen.add(i);
      if (sol.bbox(o) && cham(sol, o, nutChung(m, byId.get(i)), vungNut(sol, o))) hits.push(i);
    }
    return hits;
  };

  const groups = new Map();
  for (const m of others) groups.has(m.group) ? groups.get(m.group).push(m) : groups.set(m.group, [m]);
  const order = [...groups.keys()].sort((a, b) => bySize(groups.get(a)[0], groups.get(b)[0]) || a - b);
  for (const g of order) {
    const mems = groups.get(g);
    for (const m of mems) F.set(m.id, setup(m));
    const varFor = (m, heel, flip) => { const al = F.get(m.id).allowed; return al.length === 2 ? al[heel === '+' ? 0 : 1] : (flip ? 'out' : 'in') + heel; };
    let opts = [['+', false], ['-', false], ['+', true], ['-', true]];
    if (mems.every((m) => F.get(m.id).allowed.length === 2)) opts = opts.slice(0, 2);
    let best = null;
    for (const [heel, flip] of opts) {
      const vs = new Map(mems.map((m) => [m.id, varFor(m, heel, flip)]));
      const sols = new Map(mems.map((m) => [m.id, solid(m, F.get(m.id), vs.get(m.id))]));
      const hits = new Map(mems.map((m) => [m.id, hitsOf(m, sols.get(m.id), [sols, placed])]).filter(([, h]) => h.length));
      if (!best || hits.size < best.hits.size) best = { vs, hits, sols };
      if (!hits.size) break;
    }
    const v0 = best.vs.get(mems[0].id), entry = { group: g, members: mems.map((m) => m.id), variant: v0 };
    if (best.hits.size) { entry.still_clash = Object.fromEntries(best.hits); log.unresolved.push(entry); }
    if (F.get(mems[0].id).info.rule !== 'face' && v0.startsWith('out')) log.flipped_out.push(entry);
    else if (v0.endsWith('-')) log.heel_swapped.push(entry);
    for (const m of mems) { chosen.set(m.id, best.vs.get(m.id)); placed.set(m.id, best.sols.get(m.id)); }
  }

  // thanh liền: thống nhất phía góc lưng theo đoạn dẫn
  for (const c of chains.values()) {
    if (c.length < 2) continue;
    const rank = (j) => [xo.has(j) ? 0 : 1, F.get(j).info.rule === 'face' ? 0 : 1, j];
    const lead = c.reduce((a, b) => { const x = rank(a), y = rank(b); return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) <= 0 ? a : b; });
    const v = chosen.get(lead), fl = F.get(lead);
    for (const j of c) {
      if (j === lead) continue;
      const f = F.get(j);
      if (f.info.rule !== fl.info.rule) {
        f.frames = { ...fl.frames }; f.offs = { ...fl.offs }; f.info = { ...f.info, follows: lead };
      } else if (f.info.rule === 'plan' && dot(f.frames[v][0], fl.frames[v][0]) < 0) {
        f.frames = daoLung(f.frames); f.dao = true;      // lưng hai nửa phải cùng một phía
      } else if (chosen.get(j) === v) continue;
      log.chain_unified.push({ id: j, from: chosen.get(j), to: v, lead });
      chosen.set(j, v); placed.set(j, solid(byId.get(j), f, v));
    }
  }

  // thanh vách/xà còn chạm: dời điểm bắt dọc thanh bị chạm 3d (làm tròn lên 5 mm), không gỡ được thì trả lại
  for (const entry of log.unresolved) {
    const fixed = {};
    for (const [ms, hitIds] of Object.entries(entry.still_clash)) {
      const id = Number(ms), m = byId.get(id), f = F.get(id);
      if (f.info.rule === 'face') continue;
      const mm = Math.ceil(3 * (m.bolt ? m.bolt.d_mm : 16) / 5 - 1e-9) * 5;
      let backup = null;
      for (const cid of hitIds) {
        const c = byId.get(cid), shared = nutChung(m, c);
        if (!shared.length) continue;
        const nd = shared[0], dv = unit(sub(key(c.p1) === key(nd) ? c.p2 : c.p1, nd)), k = dist(f.p1, nd) < 1e-6 ? 'p1' : 'p2';
        backup = { p1: f.p1, p2: f.p2, u: f.u, frames: f.frames };
        f[k] = add(f[k], mul(dv, mm / 1000));
        const kh = khungThanh({ ...m, p1: f.p1, p2: f.p2 }, body);
        f.u = kh.u; f.frames = f.dao ? daoLung(kh.frames) : kh.frames;
        fixed[id] = { end: k, along: cid, dist_mm: mm };
        break;
      }
      if (!backup) continue;
      const v = chosen.get(id), sol = solid(m, f, v), left = hitsOf(m, sol, [placed]);
      if (left.length) { Object.assign(f, backup); fixed[id].reverted = true; placed.set(id, solid(m, f, v)); }
      else { placed.set(id, sol); delete entry.still_clash[ms]; }
    }
    if (Object.keys(fixed).length) log.endpoint_shift.push({ group: entry.group, members: fixed });
  }
  log.unresolved = log.unresolved.filter((e) => Object.keys(e.still_clash).length);

  for (const [id, f] of F) res.set(id, { ...f.info, variant: chosen.get(id), frames: f.frames, offs: f.offs, p1d: f.p1, p2d: f.p2, g: [S(byId.get(id)).b / 2000, 0] });
  return { res, log };
}
