// v2.54: lớp "bộ luật đang chọn" — đổi số điều/tên tội theo bộ luật, tội chỉ có ở một bộ luật, gợi ý tội theo bộ luật.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../assets/js/legal/law-versions.js';
import * as E from '../../assets/js/legal/edition.js';
import { ALL_CRIMES } from '../../assets/js/legal/engine.js';
import { analyzeOffline } from '../../assets/js/legal/analyze.js';

const dir = new URL('../../assets/data/luat/', import.meta.url);
L.setLawLoader(async (p) => JSON.parse(readFileSync(new URL(p.replace('assets/data/luat/', ''), dir), 'utf8')));
const settle = () => new Promise((r) => setTimeout(r, 50));
async function use(id) {
  await E.ensureEdition(id);
  E.setChoice(id);
  await E.ensureEdition(id);
  for (let i = 0; i < 20 && !E.editionReady(id); i++) await settle();
  await settle();
}

test('chọn theo ngày hành vi: hồ sơ có ngày → đúng bộ luật; chọn tay ghi đè', async () => {
  E.setChoice('auto');
  E.setContext({ date: '12/05/2016', label: 'Hồ sơ A' });
  assert.equal(E.edition(), 'blhs-1999');
  assert.match(E.editionInfo().why, /12\/05\/2016/);
  E.setContext({ date: '2027-03-01' });
  assert.equal(E.edition(), 'blhs-2026');
  let saved = null;
  E.setContext({ date: '2016-05-12', choice: 'blhs-2026', onChoice: (v) => (saved = v) });
  assert.equal(E.edition(), 'blhs-2026');
  E.setChoice('blhs-1985');
  assert.equal(saved, 'blhs-1985', 'lựa chọn ghi vào hồ sơ, không ghi chung');
  E.setContext(null);
});

test('BLHS 1999: số điều, tên tội, ẩn tội không có, đổi số điều gõ tay về kho tri thức', async () => {
  await use('blhs-1999');
  assert.equal(E.edNo('251'), '194');
  assert.equal(E.edLabel('251'), 'Điều 194 BLHS 1999');
  assert.equal(E.edLaw('251'), 'Điều 194 Bộ luật Hình sự năm 1999 (sửa đổi, bổ sung năm 2009)');
  assert.equal(E.edKeyOf('194'), '251');
  assert.equal(E.edNo('183'), '148');
  assert.equal(E.edNo('290'), '226b');
  assert.ok(!E.edHas('291'), 'Điều 291 BLHS 2015 (thông tin tài khoản ngân hàng) không có trong BLHS 1999');
  assert.match(E.edLabel('291'), /không có tội tương ứng/);
});

test('BLHS 2026: số điều mới, tội bị bãi bỏ, tội chỉ có ở BLHS 2026 được gợi ý', async () => {
  await use('blhs-2026');
  assert.equal(E.edLabel('251'), 'Điều 237 BLHS 2026');
  assert.ok(!E.edHas('183'), 'tội tảo hôn bị bỏ');
  assert.match(E.edLabel('183'), /bãi bỏ/);
  const only = E.editionOnly('blhs-2026').map((x) => x.so);
  assert.ok(only.includes('190') && only.length >= 10, only.join(','));
  assert.equal(E.edKeyOf('190'), 'blhs-2026:190');
  assert.ok(ALL_CRIMES.some((c) => c.dieu === 'blhs-2026:190'), 'tội mới vào cây tội danh');
  const r = analyzeOffline('Nguyễn Văn A thao túng thị trường tài sản mã hóa, tạo giao dịch ảo đẩy giá rồi bán tài sản mã hóa thu lợi bất chính.');
  assert.ok(r.crimes.some((x) => x.dieu === 'blhs-2026:190'), JSON.stringify(r.crimes.map((x) => x.dieu)));
  const t = analyzeOffline('Hai bên tổ chức tảo hôn cho con chưa đủ tuổi kết hôn.');
  assert.ok(!t.crimes.some((x) => x.dieu === '183'));
  await use('blhs-2015');
  assert.ok(!ALL_CRIMES.some((c) => c.dieu === 'blhs-2026:190'), 'đổi bộ luật thì bỏ tội riêng của bộ luật cũ');
  assert.equal(E.edNo('251'), '251');
  E.setChoice('auto');
});
