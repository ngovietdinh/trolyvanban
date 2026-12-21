// v2.52: Bộ luật Hình sự các thời kỳ — dữ liệu nguyên văn, bảng đối chiếu, chọn bộ luật theo ngày thực hiện hành vi,
// quy định có lợi (Điều 7; Nghị quyết 54/2026/QH16), bộ tách văn bản (scripts/luat/build.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../../assets/js/legal/law-versions.js';
import { htmlToLines, linesToArticles } from '../../scripts/luat/build.mjs';

const dir = new URL('../../assets/data/luat/', import.meta.url);
L.setLawLoader(async (p) => JSON.parse(readFileSync(new URL(p.replace('assets/data/luat/', ''), dir), 'utf8')));
const load = (id) => JSON.parse(readFileSync(new URL(`${id}.json`, dir), 'utf8'));

test('dữ liệu nguyên văn: đủ điều của từng bộ luật, không điều rỗng, chỉ có nguyên văn điều luật (không có bình luận)', () => {
  const want = { 'blhs-1985': 280, 'blhs-1999': 357, 'blhs-2015-2017': 427, 'blhs-2015': 410, 'blhs-2026': 417, 'nq-54-2026': 4 };
  for (const [id, n] of Object.entries(want)) {
    const law = load(id);
    assert.equal(law.articles.length, n, id);
    assert.ok(law.articles.every((a) => a.so && a.ten && (a.vb.length || a.baiBo)), `${id}: điều rỗng`);
    assert.ok(law.articles.every((a) => !('bl' in a)), `${id}: không được chứa phần bình luận`);
    assert.ok(law.articles.every((a) => !/Ð|\[\d+\]/.test(a.ten)), `${id}: tên điều còn ký tự lạ / dấu chú thích`);
    assert.ok(law.tu && law.ten && law.nguon, id);
  }
  // Số điều liên tục (trừ chương bị bãi bỏ ở bản 2025).
  const b25 = load('blhs-2015');
  assert.deepEqual(b25.baiBo.map((x) => [x.chuong, x.tu]), [['XII', '2026-01-01']]);
  assert.ok(!b25.articles.some((a) => +a.so >= 90 && +a.so <= 107));
  assert.ok(b25.articles.find((a) => a.so === '317'), 'Điều 317 (tiêu đề gõ "Ðiều") phải được nhận');
  assert.ok(b25.articles.find((a) => a.so === '251').suaDoi.some((x) => x.luat === 'Luật số 86/2025/QH15' && x.tu === '2025-07-01'));
  assert.equal(load('blhs-2026').articles.find((a) => a.so === '105').ten, 'Tội giết người');
  assert.equal(load('blhs-1985').articles.find((a) => a.so === '57').ten.slice(0, 7), 'áp dụng');
});

test('chọn bộ luật theo ngày thực hiện hành vi: đúng ranh giới hiệu lực', () => {
  const at = (d) => L.versionAt(d)?.id || null;
  assert.equal(at('1985-12-31'), null);
  assert.equal(at('1986-01-01'), 'blhs-1985');
  assert.equal(at('2000-06-30'), 'blhs-1985');
  assert.equal(at('2000-07-01'), 'blhs-1999');
  assert.equal(at('12/05/2016'), 'blhs-1999');
  assert.equal(at('2017-12-31'), 'blhs-1999');
  assert.equal(at('2018-01-01'), 'blhs-2015-2017');
  assert.equal(at('2025-06-30'), 'blhs-2015-2017');
  assert.equal(at('2025-07-01'), 'blhs-2015');
  assert.equal(at('2027-02-28'), 'blhs-2015');
  assert.equal(at('2027-03-01'), 'blhs-2026');
  assert.equal(L.isoDate('5/3/2016'), '2016-03-05');
});

test('đối chiếu số điều giữa các bộ luật (giết người, cố ý gây thương tích, ma túy gộp điều)', async () => {
  const map = await L.loadMap();
  const m = (from, so, to) => L.mapNumber(map, from, so, to)?.so || null;
  assert.equal(m('blhs-2015', '123', 'blhs-2026'), '105');
  assert.equal(m('blhs-2015', '123', 'blhs-1999'), '93');
  assert.equal(m('blhs-2015', '123', 'blhs-1985'), '101');
  assert.equal(m('blhs-2015', '134', 'blhs-2026'), '116');
  assert.equal(m('blhs-2015', '134', 'blhs-1999'), '104');
  assert.equal(m('blhs-2026', '116', 'blhs-2015'), '134');
  assert.equal(m('blhs-1999', '104', 'blhs-2026'), '116');
  assert.equal(m('blhs-2015', '341', 'blhs-2026'), '333');
  const ma = L.mapNumber(map, 'blhs-2015', '249', 'blhs-1999');
  assert.deepEqual([ma.so, ma.gop, ma.kiemTra], ['194', true, true]);
});

test('điều áp dụng theo ngày: bộ luật cũ, chương bị bãi bỏ, sửa đổi sau hành vi, trước 1986', async () => {
  let r = await L.lawAt('134', '2016-05-12');
  assert.deepEqual([r.version.id, r.so], ['blhs-1999', '104']);
  r = await L.lawAt('134', '2027-06-01');
  assert.deepEqual([r.version.id, r.so], ['blhs-2026', '116']);
  // Chương XII (người dưới 18 tuổi) bị Luật 59/2024 bãi bỏ từ 01/01/2026.
  r = await L.lawAt('91', '2025-09-01');
  assert.deepEqual([r.version.id, r.so], ['blhs-2015-2017', '91']);
  assert.ok(r.notes.some((n) => /Chương XII.*59\/2024/.test(n.text)));
  r = await L.lawAt('91', '2026-02-01');
  assert.equal(r.article, null);
  assert.ok(r.notes.some((n) => n.level === 'canh' && /đã bị bãi bỏ/.test(n.text)));
  // Điều bị Luật 86/2025 sửa đổi, hành vi trước 01/7/2025 nhưng xem bản 2025 → cảnh báo, chỉ áp dụng nếu có lợi.
  r = await L.lawAt('251', '2025-03-01', { fromId: 'blhs-2015' });
  assert.equal(r.version.id, 'blhs-2015-2017');
  r = await L.lawAt('251', '2025-08-01');
  assert.equal(r.version.id, 'blhs-2015');
  assert.ok(!r.notes.some((n) => /86\/2025.*sau ngày thực hiện hành vi/.test(n.text)), 'đã có hiệu lực khi thực hiện hành vi');
  r = await L.lawAt('123', '1980-01-01');
  assert.equal(r.version, null);
  assert.match(r.notes[0].text, /trước ngày Bộ luật Hình sự 1985/);
  assert.equal((await L.lawAt('123', '')).notes[0].level, 'thieu');
});

test('quy định có lợi: so khung hình phạt, BLHS 2026 bỏ tử hình, Nghị quyết 54/2026/QH16', async () => {
  // Mua bán trái phép chất ma túy: BLHS 2026 bỏ tử hình → nhẹ hơn, có lợi.
  let f = await L.favorableNotes('251', '2026-06-01', { xetXu: '2027-04-01' });
  const c26 = f.compare.find((c) => c.version.id === 'blhs-2026');
  assert.equal(c26.so, '237');
  assert.ok(c26.cmp.diff < 0, c26.text);
  assert.ok(f.notes.some((n) => /bỏ hình phạt tử hình/.test(n.text) && /khoản 11 Điều 1 Nghị quyết 54\/2026\/QH16/.test(n.text)));
  assert.ok(f.notes.some((n) => /có khung hình phạt nhẹ hơn/.test(n.text) && /khoản 2, 6/.test(n.text)));
  // Trước ngày Nghị quyết 54 có hiệu lực: chưa so với BLHS 2026.
  f = await L.favorableNotes('251', '2026-06-01', { xetXu: '2026-11-01' });
  assert.ok(!f.compare.some((c) => c.version.id === 'blhs-2026'));
  // Hành vi năm 2016 (BLHS 1999 Điều 104), giải quyết nay: BLHS 2015 khung cao nhất nặng hơn (12–20 năm so với 10–20 năm).
  f = await L.favorableNotes('134', '2016-05-12', { xetXu: '2026-12-05' });
  const c15 = f.compare.find((c) => c.version.id === 'blhs-2015');
  assert.ok(c15 && c15.cmp.diff > 0, c15?.text);
  // Điều 113 (khủng bố nhằm chống chính quyền nhân dân): không ghép nhầm sang điều khác; ghi chú riêng theo khoản 7.
  assert.equal(L.mapNumber(await L.loadMap(), 'blhs-2015', '113', 'blhs-2026'), null);
  f = await L.favorableNotes('113', '2026-05-01', { xetXu: '2026-12-20' });
  assert.ok(f.notes.some((n) => /khoản 7 Điều 1 Nghị quyết 54/.test(n.text)));
  assert.ok(!f.notes.some((n) => /điểm c khoản 11/.test(n.text)));
  // Điều thuộc khoản 8 Điều 1 Nghị quyết 54 (trốn thuế — Điều 200).
  f = await L.favorableNotes('200', '2026-01-10', { xetXu: '2026-12-20' });
  assert.ok(f.notes.some((n) => /khoản 8 Điều 1 Nghị quyết 54/.test(n.text)));
});

test('khung hình phạt: số viết bằng chữ ở bộ luật cũ, khoản "1- " của BLHS 1985', () => {
  assert.equal(L.wordsToNumbers('phạt tù từ mười hai năm đến hai mươi năm; từ sáu tháng đến năm năm; mười lăm năm'), 'phạt tù từ 12 năm đến 20 năm; từ 06 tháng đến 05 năm; 15 năm');
  const a93 = load('blhs-1999').articles.find((a) => a.so === '93');
  const fs = L.frameSummary(a93);
  assert.equal(fs.k1.p.tuMin, 144);
  assert.ok(fs.max.p.tuHinh);
  const a109 = load('blhs-1985').articles.find((a) => a.so === '109');
  assert.ok(L.frameSummary(a109).frames.length >= 2, 'BLHS 1985 đánh số khoản "1- "');
  assert.equal(L.penaltyText({ tuMin: 240, tuMax: 240, chungThan: true }), 'tù 20 năm, tù chung thân');
});

test('bộ tách văn bản: chương cùng dòng với điều, chú thích hợp nhất, chữ Ð, điều khoản của luật sửa đổi in phía sau', () => {
  const html = `<p><b>PHẦN CHUNG CHƯƠNG I. ĐIỀU KHOẢN CƠ BẢN</b></p><p>Điều 1. Nhiệm vụ</p><p>1. Nội dung một<a href="#_ftn1"><sup>[1]</sup></a>.</p>
    <p>CHƯƠNG II. TỘI PHẠM Điều 2. Khái niệm tội phạm.</p><p>Tội phạm là hành vi nguy hiểm.</p>
    <p><b>Ðiều 3. Tội thử</b><a href="#_ftn2"><sup>[2]</sup></a></p><p>1. Người nào…, thì bị phạt tù từ 01 năm đến 05 năm.</p>
    <p>Điều 2. Hiệu lực thi hành của luật sửa đổi</p><p>Luật này có hiệu lực…</p>
    <p><a href="#_ftnref1"><sup>[1]</sup></a> Khoản này được sửa đổi theo Luật số 86/2025/QH15, có hiệu lực kể từ ngày 01 tháng 7 năm 2025.</p>
    <p><a href="#_ftnref2"><sup>[2]</sup></a> Điều này được bổ sung theo Luật số 12/2017/QH14.</p>`;
  const { lines, notes } = htmlToLines(html);
  assert.match(notes['1'], /86\/2025/);
  const arts = linesToArticles(lines, notes);
  assert.deepEqual(
    arts.map((a) => [a.so, a.ten, a.chuong]),
    [
      ['1', 'Nhiệm vụ', 'I'],
      ['2', 'Khái niệm tội phạm', 'II'],
      ['3', 'Tội thử', 'II'],
    ],
  );
  assert.deepEqual(arts[0].suaDoi, [{ luat: 'Luật số 86/2025/QH15', tu: '2025-07-01' }]);
  assert.equal(arts[0].vb[0], '1. Nội dung một.');
  assert.deepEqual(arts[2].suaDoi, [{ luat: 'Luật số 12/2017/QH14', tu: '2018-01-01' }]);
  assert.ok(!arts.some((a) => /Hiệu lực thi hành của luật sửa đổi/.test(a.ten)));
});

// v2.53: Công văn 732/TANDTC-PC, Nghị quyết 37/2026/QH16.
test('dữ liệu Công văn 732 và Nghị quyết 37: đủ phụ lục, mục, điều', () => {
  const cv = load('cv-732-2026');
  assert.equal(cv.phuLuc.length, 2);
  assert.equal(cv.phuLuc[0].items.length, 3);
  assert.equal(cv.phuLuc[1].items.length, 85);
  assert.deepEqual(cv.phuLuc[1].items.map((x) => x.stt), Array.from({ length: 85 }, (_, i) => i + 1));
  assert.ok(cv.phuLuc.every((p) => p.items.every((x) => x.ten && x.dan && x.dieu.length && x.trich.length)));
  assert.deepEqual(cv.phuLuc[0].items.map((x) => x.dieu[0]), ['23', '26', '28']);
  assert.match(cv.ky.join(' '), /Nguyễn Văn Tiến/);
  const nq = load('nq-37-2026');
  assert.equal(nq.articles.length, 13);
  assert.equal(nq.tu, '2026-09-01');
  assert.equal(nq.den, '2029-08-31');
});

test('Công văn 732: tội bỏ tử hình, tội bị bãi bỏ, thay đổi cấu thành (Phụ lục II), Nghị quyết 37', async () => {
  const opt = { xetXu: '2026-12-15' };
  const t = (f) => [...f.applied.notes, ...f.notes].map((n) => n.text).join('\n');
  // Mua bán trái phép chất ma túy: 2015 Điều 251 → 2026 Điều 237, bỏ tử hình.
  const ma = await L.favorableNotes('251', '2026-06-01', opt);
  assert.match(t(ma), /bỏ hình phạt tử hình đối với tội này \(Điều 237 BLHS 2026\)/);
  assert.match(t(ma), /mục I\.1, I\.2 Công văn 732/);
  // Trộm cắp: 2015 Điều 173 → Phụ lục II, mục 3 (khoản 1 Điều 156 BLHS 2026).
  const tc = await L.favorableNotes('173', '2026-06-01', opt);
  assert.match(t(tc), /Phụ lục II Công văn 732\/TANDTC-PC \(mục 3\)/);
  // Tổ chức tảo hôn bị bãi bỏ.
  const th = await L.favorableNotes('183', '2026-05-01', opt);
  assert.match(t(th), /bãi bỏ tội danh này \(Điều 183 BLHS 2015\)/);
  assert.doesNotMatch(t(th), /Chưa tìm thấy điều tương ứng trong BLHS 2026/);
  // Trước ngày công bố: chưa áp dụng.
  const truoc = await L.favorableNotes('183', '2026-05-01', { xetXu: '2026-11-01' });
  assert.doesNotMatch(t(truoc), /bãi bỏ tội danh này/);
  // 361, 362 không còn ghép với điều BLHS 2026.
  const map = await L.loadMap();
  assert.equal(L.mapNumber(map, 'blhs-2015', '361', 'blhs-2026'), null);
  assert.equal(L.mapNumber(map, 'blhs-2015', '362', 'blhs-2026'), null);
  const sau = await L.lawAt('361', '2027-05-01', { fromId: 'blhs-2015' });
  assert.match(sau.notes.map((n) => n.text).join(' '), /không phải là tội phạm/);
  // Nghị quyết 37: tội kinh tế có, tội tham nhũng thì ghi rõ không thuộc.
  assert.match(t(await L.favorableNotes('219', '2026-02-01', opt)), /Nghị quyết 37\/2026\/QH16 — không truy cứu/);
  assert.match(t(await L.favorableNotes('353', '2026-02-01', opt)), /không thuộc cơ chế đặc thù của Nghị quyết 37/);
  assert.doesNotMatch(t(await L.favorableNotes('134', '2026-02-01', opt)), /Nghị quyết 37/);
  assert.deepEqual((await L.cv732Items('156')).map((x) => [x.pl, x.stt]), [['II', 3]]);
});

test('văn bản phối hợp với Viện kiểm sát: đủ điều, ngày hiệu lực khớp danh sách, không lẫn phần ký tên', () => {
  assert.equal(L.VKS_DOCS.length, 8);
  for (const d of L.VKS_DOCS) {
    const law = load(d.id);
    assert.equal(law.loai, 'ttlt', d.id);
    assert.equal(law.articles.length, d.soDieu, d.id);
    assert.equal(law.tu, d.tu, d.id);
    assert.deepEqual(law.articles.map((a) => a.so), Array.from({ length: d.soDieu }, (_, i) => String(i + 1)), `${d.id}: số điều liên tục`);
    assert.ok(law.articles.every((a) => a.ten && a.vb.length), `${d.id}: điều rỗng`);
    const last = law.articles.at(-1).vb;
    assert.ok(!last.some((l) => /^(KT|TM)\.|^(BỘ TRƯỞNG|THỨ TRƯỞNG|PHÓ VIỆN TRƯỞNG|PHÓ CHÁNH ÁN)$/.test(l)), `${d.id}: còn phần ký tên`);
    assert.match(law.nguon, /Công báo/);
  }
  assert.match(load('ttlt-01-2026').articles[37].vb[0], /thay thế Thông tư liên tịch số 04\/2018\/TTLT-VKSNDTC-BCA-BQP/);
});

test('bộ tách văn bản: dừng ở phần ký tên của thông tư liên tịch', () => {
  const html = '<p>Điều 1. Phạm vi</p><p>Nội dung.</p><p>Điều 2. Hiệu lực thi hành</p><p>Có hiệu lực kể từ ngày ký./.</p><p>KT. BỘ TRƯỞNG</p><p>BỘ CÔNG AN</p><p>THỨ TRƯỞNG</p>';
  const { lines, notes } = htmlToLines(html);
  const a = linesToArticles(lines, notes);
  assert.deepEqual(a.map((x) => x.vb), [['Nội dung.'], ['Có hiệu lực kể từ ngày ký./.']]);
});
