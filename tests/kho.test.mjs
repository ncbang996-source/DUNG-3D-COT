// Kho cột của phần mềm Windows: ghi an toàn, không đè file người khác, không ra ngoài thư mục.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import khoMod from '../app/kho.cjs';
const { Kho, tenSach } = khoMod;
const J = (n) => JSON.stringify({ app: 'dung-cot-3d', data: { members: Array(n).fill({}) }, meta: { cao: n } });
const moi = () => new Kho(join(mkdtempSync(join(tmpdir(), 'kho-')), 'Cột của tôi'));

test('tạo, liệt kê, đổi tên, nhân bản, trùng tên', async () => {
  const k = moi(); assert.deepEqual(await k.ds(), []);
  const a = await k.tao('Cột N1/2', J(3)), b = await k.tao('Cột N1/2', J(4));
  assert.equal(a.file, 'Cột N1 2.cot'); assert.equal(b.file, 'Cột N1 2 (2).cot');
  assert.equal(await k.doiTen(b.file, 'Cột N1/2'), b.file);           // tên gốc đã có cột khác giữ
  await k.nhanBan(a.file); assert.equal((await k.ds()).length, 3);
  assert.equal((await k.mo(a.file)).duAn.data.members.length, 3);
});
test('file bị nơi khác sửa thì lưu thành bản riêng, không đè', async () => {
  const k = moi(), a = await k.tao('X', J(1)), p = join(k.dir, a.file);
  const c = await k.ghi(a.file, J(2), a.luc); assert.equal(c.rieng, false);
  await new Promise((r) => setTimeout(r, 20)); writeFileSync(p, J(9));
  const d = await k.ghi(a.file, J(5), c.luc);
  assert.equal(d.rieng, true); assert.equal(JSON.parse(readFileSync(p)).data.members.length, 9);
  assert.equal((await k.mo(d.file)).duAn.data.members.length, 5);
  assert.ok(!readdirSync(k.dir).some((f) => f.endsWith('.tam')));
});
test('chặn đường dẫn ra ngoài, file hỏng, tên cấm', async () => {
  const k = moi(); await k.tao('a', J(1));
  for (const f of ['../a.cot', '/etc/passwd', 'x.txt', null]) await assert.rejects(k.mo(f), /không hợp lệ/);
  writeFileSync(join(k.dir, 'hong.cot'), '{'); const d = await k.ds();
  assert.match(d.find((c) => c.ten === 'hong').loi, /hỏng/); assert.equal(d.length, 2);
  await assert.rejects(k.nhan(join(k.dir, 'hong.cot')), /hỏng/);
  assert.equal(tenSach('CON'), 'Cột CON'); assert.equal(tenSach(' .. '), 'Cột'); assert.equal(tenSach('a. '), 'a');
});
