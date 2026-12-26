// AI gợi ý theo vụ việc: che thông tin cá nhân, tra điều trong thư viện, đối chiếu câu trích.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { maskText, unmask } from '../../assets/js/legal/mask.js';
import { vanBanChon, traDieu, trichDieu, timTrich, kiemGoiY, mucGui, rutDanhMuc, promptTinhTiet, promptChon } from '../../assets/js/legal/suggest-ai.js';
import { estTokens } from '../../assets/js/lib/groq-quota.js';

const D = new URL('../../assets/data/', import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, D), 'utf8'));
const cat = json('thu-vien/danh-muc.json');
const byId = new Map(cat.docs.map((d) => [d.id, d]));
const titles = json('thu-vien/muc-luc.json');
const arts = (id) => json(`${byId.get(id).kho === 'luat' ? 'luat' : 'thu-vien'}/${id}.json`).articles;

test('che họ tên, số căn cước, điện thoại, biển số, địa chỉ, công ty; giữ số tiền, ngày, số điều luật', () => {
  const src = 'Ngày 12/03/2026, Trần Văn Bình (CCCD 001088012345, ĐT 0912 345 678) trú tại thôn Đông Hạ, xã Bình An, đi xe 29H1-123.45, thuê Công ty TNHH Minh Phát làm giả giấy phép lái xe giá 50.000.000 đồng và 20000000 đồng. Bình khai anh Nam đặt qua Facebook. LÊ THỊ HOA chuyển tiền tới tài khoản 19036512345678, thư hoa.le@example.com. Điều 341 BLHS 2015.';
  const { text, map, dem } = maskText(src);
  for (const x of ['Trần Văn Bình', 'Bình khai', 'Nam', '001088012345', '0912 345 678', '29H1', 'Đông Hạ', 'Bình An', 'Minh Phát', 'LÊ THỊ HOA', '19036512345678', 'example.com']) assert.ok(!text.includes(x), `còn sót ${x}: ${text}`);
  for (const x of ['12/03/2026', '50.000.000 đồng', '20000000 đồng', 'Điều 341 BLHS 2015', 'giấy phép lái xe', 'Facebook', 'Công ty TNHH']) assert.ok(text.includes(x), `mất ${x}: ${text}`);
  assert.equal(dem['họ tên'], 3);
  assert.match(text, /\[họ tên 1\] khai anh \[họ tên 3\]|\[họ tên 1\] khai/);
  assert.ok(unmask('[họ tên 1] dùng giấy tờ giả', map).startsWith('Trần Văn Bình'));
});

test('không che nhầm cụm chỉ cơ quan, văn bản', () => {
  for (const s of ['Cơ quan Cảnh sát điều tra thu giữ con dấu giả.', 'Theo Luật Căn cước và Nghị định 282/2025/NĐ-CP.', 'Phòng Cảnh sát giao thông lập biên bản.', 'Bộ luật Hình sự, Viện kiểm sát nhân dân.', 'Công an thành phố Hà Nội, tỉnh Thái Bình, Phó Giám đốc Sở.']) assert.equal(maskText(s).text, s);
});

test('câu trích phải khớp từng chữ; chỉ ra đúng khoản, điểm', () => {
  const a = arts('can-cuoc').find((x) => x.so === '7');
  const t = timTrich(a.vb, '“Làm giả, sửa chữa, cố ý làm sai lệch nội dung thẻ căn cước”.');
  assert.deepEqual([t.k, t.d], ['7', '']);
  assert.equal(timTrich(a.vb, 'Làm giả hoặc sửa chữa nội dung thẻ căn cước'), null);
  assert.equal(timTrich(a.vb, 'Làm giả'), null, 'câu quá ngắn');
});

test('kết quả AI: bỏ điều không có, câu bịa, câu mang tính kết luận tội; không lặp', () => {
  const dieu = ['7'].map((so) => ({ id: 'can-cuoc', so, ...arts('can-cuoc').find((x) => x.so === so) }));
  const q = 'Làm giả, sửa chữa, cố ý làm sai lệch nội dung thẻ căn cước';
  const { rows, bo } = kiemGoiY(
    [
      { ma: 1, viec: 'dh', tinhTiet: 'Thẻ căn cước thu tại nhà [họ tên 1] nghi bị sửa nội dung', trich: q },
      { ma: 1, viec: 'dh', tinhTiet: 'Lặp lại', trich: q },
      { ma: 9, viec: 'dh', tinhTiet: 'Điều không có', trich: q },
      { ma: 1, viec: 'dh', tinhTiet: 'Câu bịa', trich: 'Phạt tù người làm giả thẻ căn cước đến 07 năm' },
      { ma: 1, viec: 'dh', tinhTiet: 'Bị can đã phạm tội làm giả giấy tờ', trich: q },
      null,
    ],
    dieu,
  );
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].id, rows[0].so, rows[0].k], ['can-cuoc', '7', '7']);
  assert.deepEqual(bo, { khongCo: 2, saiTrich: 1, ketLuan: 1 });
  assert.deepEqual(kiemGoiY('không phải mảng', dieu).rows, []);
});

test('tra điều: bằng lái giả ra Luật Trật tự, an toàn giao thông đường bộ, bỏ mã văn bản AI bịa', () => {
  const docs = vanBanChon({ docs: cat.docs }, '2026-12-25');
  assert.ok(docs.length > 150 && !docs.some((d) => /^blhs-/.test(d.id) || (d.den && d.den < '2026-12-25')));
  const m = new Map(['ttatgt', 'xp-antt'].map((id) => [id, arts(id)]));
  const l = traDieu([{ vanBan: ['ttatgt', 'xp-antt', 'van-ban-bia'], tuKhoa: ['giấy phép lái xe', 'con dấu giả'] }], docs, titles, m);
  assert.ok(l.length && l.length <= 32);
  assert.ok(l.some((x) => x.id === 'ttatgt' && x.so === '57'), JSON.stringify(l.slice(0, 8)));
  assert.ok(l.some((x) => x.id === 'xp-antt' && x.so === '16'));
  assert.ok(!l.some((x) => x.id === 'van-ban-bia'));
  // Luật viết "Làm giả, sửa chữa… thẻ căn cước": các chữ không liền nhau vẫn phải tra ra điều cấm.
  const c = traDieu([{ vanBan: ['can-cuoc'], tuKhoa: ['làm giả thẻ căn cước'] }], docs, titles, new Map([['can-cuoc', arts('can-cuoc')]]));
  assert.ok(c.slice(0, 3).some((x) => x.so === '7'), JSON.stringify(c));
});

test('điều dài: phần gửi đi giữ khoản có cụm cần tra và là nguyên văn', () => {
  const a = arts('xp-antt').find((x) => x.so === '16');
  const s = trichDieu(a.vb, ['con dấu giả'], 900);
  assert.ok(s.length <= 1000 && s.includes('con dấu giả') && s.includes('[…]'));
  s.split('\n').filter((x) => x !== '[…]').forEach((x) => assert.ok(a.vb.includes(x)));
});

test('AI trên máy, Groq nhận ít chữ: danh mục rút gọn vẫn giữ văn bản đúng việc, hai lần gửi đều trong giới hạn', () => {
  const docs = vanBanChon({ docs: cat.docs }, '2026-12-25');
  const tay = json('thu-vien/goi-y.json');
  const vuViec = 'Kiểm tra trên quốc lộ, tổ công tác phát hiện lái xe dùng giấy phép lái xe có dấu hiệu làm giả, thu giữ một con dấu.';
  assert.equal(rutDanhMuc(docs, { toi: 'Điều 341', vuViec, tay }, Infinity).length, docs.length);
  for (const [ai, token] of [[{ provider: 'local' }, 4000], [{ provider: 'groq' }, 7000]]) {
    const muc = mucGui(ai);
    const l = rutDanhMuc(docs, { toi: 'Điều 341. Tội làm giả con dấu', vuViec, tay }, muc.vanBan);
    assert.equal(l.length, muc.vanBan);
    for (const id of ['ttatgt', 'con-dau', 'can-cuoc', 'xp-antt']) assert.ok(l.some((d) => d.id === id), `${ai.provider} thiếu ${id}`);
    const day = 'x'.repeat(muc.vuViec);
    assert.ok(estTokens(promptTinhTiet(l, { toi: '', vuViec: day })) < token, `${ai.provider} lần 1`);
    const dieu = Array.from({ length: muc.dieu }, () => ({ id: 'ttatgt', so: '57', ten: 'Giấy phép lái xe', gui: 'x'.repeat(muc.chu) }));
    assert.ok(estTokens(promptChon(dieu, { byId }, { toi: '', vuViec: day })) < token, `${ai.provider} lần 2`);
  }
  assert.equal(mucGui({ provider: 'anthropic' }).dieu, 32);
  // Không ghi tội danh vẫn tìm được văn bản theo chữ trong vụ việc.
  assert.ok(rutDanhMuc(docs, { vuViec: 'Phát hiện cơ sở xả nước thải, khai thác khoáng sản trái phép.', tay }, 70).some((d) => d.id === 'khoang-san' || d.id === 'dia-chat'));
});
