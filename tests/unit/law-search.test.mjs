// Tìm thông minh trong văn bản pháp luật (law-search.js) và án lệ có sẵn trong dữ liệu hệ thống (withBuiltinAnLe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRef, searchArticles, everydayOf, scoreText, lineOfRef, keyTokens, withQuery } from '../../assets/js/legal/law-search.js';
import { withBuiltinAnLe } from '../../assets/js/legal/an-le-data.js';
import { anLeForDieu, findAnLe } from '../../assets/js/legal/an-le-catalog.js';

const law = JSON.parse(readFileSync(new URL('../../assets/data/luat/blhs-2015.json', import.meta.url)));
const ttlt = JSON.parse(readFileSync(new URL('../../assets/data/luat/ttlt-01-2026.json', import.meta.url)));
const top = (q, arts = law.articles) => searchArticles(arts, q).results[0]?.a.so;

test('nhận ra cách gõ số điều, khoản, điểm; số văn bản không phải số điều', () => {
  assert.deepEqual(parseRef('173'), { so: '173', khoan: '', diem: '' });
  assert.deepEqual(parseRef('Điều 173'), { so: '173', khoan: '', diem: '' });
  assert.deepEqual(parseRef('đ173'), { so: '173', khoan: '', diem: '' });
  assert.deepEqual(parseRef('k2 đ134'), { so: '134', khoan: '2', diem: '' });
  assert.deepEqual(parseRef('điểm a khoản 2 điều 134'), { so: '134', khoan: '2', diem: 'a' });
  assert.deepEqual(parseRef('Điều 51, khoản 1, điểm s'), { so: '51', khoan: '1', diem: 's' });
  assert.deepEqual(parseRef('134.2.a'), { so: '134', khoan: '2', diem: 'a' });
  assert.equal(parseRef('01/2026'), null);
  assert.equal(parseRef('trộm cắp'), null);
});

test('mở thẳng đúng điều và đúng dòng khoản, điểm', () => {
  const r = searchArticles(law.articles, 'điểm a khoản 2 điều 134');
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].a.so, '134');
  assert.match(law.articles.find((a) => a.so === '134').vb[r.results[0].line], /^a\) /);
  const a51 = law.articles.find((a) => a.so === '51');
  assert.match(a51.vb[lineOfRef(a51.vb, '1', 's')], /^s\) Người phạm tội thành khẩn khai báo/);
  assert.equal(searchArticles(law.articles, 'điều 999').results.length, 0);
});

test('hiểu lời thường, ghi rõ cách hiểu, xếp điều đúng lên đầu', () => {
  assert.equal(top('ăn trộm xe máy'), '173');
  assert.deepEqual(searchArticles(law.articles, 'ăn trộm xe máy').also, ['trộm cắp tài sản']);
  assert.equal(top('đánh người gãy tay'), '134');
  assert.equal(top('lừa tiền qua mạng'), '174');
  assert.equal(top('tội trộm cắp bị phạt thế nào'), '173');
  assert.equal(top('cướp giật điện thoại'), '171');
  assert.equal(top('say rượu lái xe tông chết người'), '260');
  assert.equal(top('cho vay lai nang'), '201');
  assert.equal(top('an treo'), '65');
  assert.equal(top('tinh tiet giam nhe'), '51');
  assert.equal(searchArticles(law.articles, 'xyzabc qwerty').results.length, 0);
  // Thông tư liên tịch: "tại ngoại" là bảo lĩnh.
  assert.equal(top('tại ngoại', ttlt.articles), '21');
});

test('không hiểu nhầm từ đa nghĩa; từ hỏi không làm mất kết quả', () => {
  assert.deepEqual(everydayOf('đánh giá chứng cứ').map((e) => e.legal), []);
  assert.deepEqual(keyTokens('là gì'), ['la', 'gi']);
  assert.ok(scoreText('Tội trộm cắp tài sản', 'ăn trộm') > 0);
  assert.equal(scoreText('Tội giết người', 'ăn trộm'), 0);
});

test('câu tìm trên URL hash', () => {
  assert.equal(withQuery('#bo-luat/blhs-2015', 'ăn trộm'), '#bo-luat/blhs-2015?q=%C4%83n+tr%E1%BB%99m');
  assert.equal(withQuery('#bo-luat/blhs-2015/134', '', { k: '2', d: 'a' }), '#bo-luat/blhs-2015/134?k=2&d=a');
  assert.equal(withQuery('#bo-luat', ''), '#bo-luat');
});

test('án lệ kèm phần mềm tự có trong kho dùng chung (không cần nạp); bản người dùng nạp được giữ', () => {
  const data = new Map([
    ['01/2016/AL', { so: '01/2016/AL', ten: 'Về vụ án “Giết người”', text: 'ÁN LỆ SỐ 01/2016/AL…', giaiPhap: 'gp' }],
    ['47/2021/AL', { so: '47/2021/AL', ten: 'Án lệ 47', text: 'ÁN LỆ SỐ 47/2021/AL…' }],
  ]);
  const mine = [{ loai: 'ban-an', so: '12/2024/HS-ST' }, { loai: 'an-le', so: '47/2021/AL', ten: 'bản của tôi' }];
  const all = withBuiltinAnLe(mine, data, (so) => findAnLe(so)?.dieu || []);
  assert.equal(all.length, 3);
  assert.equal(all.find((d) => d.so === '47/2021/AL').ten, 'bản của tôi');
  const b = all.find((d) => d.so === '01/2016/AL');
  assert.equal(b.builtin, true);
  assert.deepEqual(b.dieu, ['123', '134']);
  assert.equal(withBuiltinAnLe(mine, new Map()).length, 2);
  // Danh mục: Điều 123 có các án lệ về giết người.
  assert.ok(anLeForDieu(['123']).some((a) => a.so === '47/2021/AL'));
});
