// Thư viện pháp luật: danh mục khớp tệp, tìm tên / số / điều, xếp hạng toàn văn, gợi ý theo tội danh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { matchDocs, splitRef, statusOf, weightOf, citation, unitLabel } from '../../assets/js/legal/library.js';
import { VIEC } from '../../assets/js/legal/suggest.js';
import { LibrarySearcher } from '../../assets/js/legal/library-search.js';
import { parseQuery, markQuery, rank, prepare } from '../../assets/js/legal/library-rank.js';

const D = new URL('../../assets/data/', import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, D), 'utf8'));
const cat = json('thu-vien/danh-muc.json');
const muc = json('thu-vien/muc-luc.json');
const byId = new Map(cat.docs.map((d) => [d.id, d]));
const read = (d) => json(`${d.kho === 'luat' ? 'luat' : 'thu-vien'}/${d.id}.json`);
const esc = (s) => s;

test('danh mục: mỗi văn bản có chuyên ngành, số, ngày, tệp; số điều khớp nội dung', () => {
  const lv = new Set(cat.linhVuc.map((x) => x.id));
  assert.equal(byId.size, cat.docs.length, 'trùng mã văn bản');
  const files = new Set(readdirSync(new URL('thu-vien/', D)));
  for (const d of cat.docs) {
    assert.ok(lv.has(d.lv), `${d.id}: chuyên ngành ${d.lv}`);
    assert.ok(d.so && d.ten && d.tu, `${d.id}: thiếu số / tên / ngày hiệu lực`);
    if (d.thay) assert.ok(byId.has(d.thay), `${d.id}: văn bản thay thế ${d.thay} không có`);
    if (d.kho === 'luat') continue;
    assert.ok(d.nguon, `${d.id}: thiếu nguồn`);
    for (const k of ['ky', 'tu']) assert.match(d[k] || '', /^\d{4}-\d\d-\d\d$/, `${d.id}: ${k}`);
    assert.ok(files.has(`${d.id}.json`), `${d.id}: thiếu tệp`);
    const x = read(d);
    const arts = x.articles.filter((a) => !a.nhan);
    assert.equal(arts.length, d.soDieu, `${d.id}: số điều`);
    assert.equal(new Set(x.articles.map((a) => a.so)).size, x.articles.length, `${d.id}: trùng số điều`);
    assert.ok(arts.length, `${d.id}: không có điều nào`);
    for (const a of x.articles) for (const l of a.vb) assert.ok(l === l.trim() && l, `${d.id} Điều ${a.so}: dòng trống`);
  }
});

test('văn bản nhiều tệp Công báo đủ điều, đúng thứ tự', () => {
  for (const [id, n] of [['dat-dai-2024', 260], ['doanh-nghiep', 218], ['nd-214-2025', 146], ['nd-155-2020', 311], ['xp-giao-thong', 55], ['bldan-su', 689], ['bvmt', 171]]) {
    const so = read(byId.get(id)).articles.filter((a) => !a.nhan).map((a) => a.so);
    assert.equal(parseInt(so[so.length - 1], 10), n, id);
    assert.ok(so.every((s, i) => !i || parseInt(s, 10) >= parseInt(so[i - 1], 10)), `${id}: sai thứ tự`);
  }
});

test('tình trạng hiệu lực theo ngày; văn bản hết hiệu lực nhẹ điểm hơn', () => {
  const cu = byId.get('xp-moi-truong-2022');
  assert.equal(statusOf(cu, '2026-12-24').k, 'het');
  assert.notEqual(statusOf(cu, '2024-01-01').k, 'het');
  assert.ok(weightOf(cu, '2026-12-24') < weightOf(byId.get('bvmt'), '2026-12-24'));
});

test('văn bản tạm ngưng và văn bản đã bị sửa đổi được ghi rõ', () => {
  const nd46 = byId.get('nd-46-2026');
  assert.equal(statusOf(nd46, '2026-12-24').k, 'ngung');
  assert.equal(statusOf(byId.get('nd-15-2018'), '2026-12-24').k, 'dang');
  assert.equal(statusOf(byId.get('nd-30-2018'), '2026-12-24').k, 'het');
  assert.deepEqual(byId.get('xp-pccc').sua, ['nd-69-2026', 'nd-347-2026']);
  for (const d of cat.docs) for (const i of d.sua || []) assert.ok(byId.get(i)?.ky > d.ky, `${d.id}: văn bản sửa đổi ${i}`);
});

test('tìm tên, số, tên gọi tắt', () => {
  const top = (q) => matchDocs(cat.docs, q)[0]?.doc.id;
  assert.equal(top('luat dat dai'), 'dat-dai-2024');
  assert.equal(top('168/2024'), 'xp-giao-thong');
  assert.equal(top('bộ luật dân sự'), 'bldan-su');
  assert.equal(top('blttth 2015xx'), undefined);
  assert.deepEqual([splitRef('điều 228 luật đất đai').so, splitRef('điều 228 luật đất đai').rest], ['228', 'luật đất đai']);
  assert.equal(splitRef('xả thải'), null);
});

test('câu tìm: gõ có dấu khớp đúng dấu, lời thường kèm cụm pháp lý', () => {
  assert.deepEqual(parseQuery('sổ đỏ giả').also, ['giấy chứng nhận quyền sử dụng đất']);
  assert.equal(markQuery('Tội vi phạm quy định về hoạt động, hóa đơn', 'hóa đơn', esc), 'Tội vi phạm quy định về hoạt động, <mark>hóa</mark> <mark>đơn</mark>'.replace('</mark> <mark>', '</mark> <mark>'));
  const items = [prepare('Phát triển đô thị và nông thôn', ['Công bố công khai.']), prepare('Xử phạt', ['Trong máu có nồng độ cồn vượt quá mức.'])];
  assert.deepEqual(rank(items, 'nồng độ cồn').results.map((x) => x.a.ten), ['Xử phạt']);
  assert.equal(rank(items, 'nong do con').results[0].a.ten, 'Xử phạt');
});

test('tìm toàn văn: văn bản đúng đứng đầu', async () => {
  const s = new LibrarySearcher(async (u) => json(u));
  const docs = cat.docs.filter((d) => d.soDieu).map((d) => ({ id: d.id, url: `${d.kho === 'luat' ? 'luat' : 'thu-vien'}/${d.id}.json`, w: weightOf(d, '2026-12-24') }));
  let last;
  await s.search('nồng độ cồn', docs, (u) => (last = u));
  assert.ok(last.end && !last.failed.length);
  const top = (q, n = 3) => s.scan(q, docs).groups.slice(0, n).map((g) => g.id);
  assert.ok(top('nồng độ cồn').includes('xp-giao-thong'));
  assert.ok(top('ăn trộm')[0].startsWith('blhs-2015'));
  assert.ok(top('tiền ảo', 5).includes('nq-05-2025'));
  assert.ok(top('xả thải', 4).includes('bvmt'));
  assert.ok(top('niem phong vat chung')[0] === 'nd-127-2017');
  assert.ok(top('trốn thuế').includes('quan-ly-thue'));
  assert.equal(s.scan('qwertyzz', docs).total, 0);
});

/** Các dòng của một khoản (k) hoặc điểm (d) trong điều; k, d rỗng: cả điều. */
const doan = (vb, k, d) => {
  let kk = '';
  let dd = '';
  return vb.filter((v) => {
    const m = v.match(/^(\d+[a-zđ]?)\./);
    if (m) [kk, dd] = [m[1], ''];
    const n = v.match(/^([a-zđ]{1,2})\)/);
    if (n) dd = n[1];
    return kk === k && dd === d;
  });
};

test('gợi ý theo tội danh: từng dòng có điều thật, câu trích đúng khoản đúng điểm, ghi rõ khi nào cần xem', () => {
  const tay = json('thu-vien/goi-y.json');
  const nhom = new Set(VIEC.map((x) => x[0]));
  const docs = {};
  assert.ok(Object.keys(tay).length >= 10);
  for (const [toi, l] of Object.entries(tay)) {
    const seen = new Set();
    for (const [viec, id, so, k, d, trich, khi] of l) {
      const ten = `Điều ${toi}: ${id} ${so}`;
      assert.ok(byId.has(id) && nhom.has(viec), ten);
      const kho = byId.get(id).kho === 'luat' ? `luat/${id}.json` : `thu-vien/${id}.json`;
      const a = (docs[id] ||= json(kho).articles).find((x) => x.so === so);
      assert.ok(a, `${ten} không có`);
      assert.ok((muc[id] || []).some((x) => x[0] === so), `${ten} thiếu trong mục lục`);
      assert.ok(khi.length > 12, `${ten} chưa ghi khi nào xem`);
      if (trich) assert.ok(doan(a.vb, k, d).some((v) => v.includes(trich)), `${ten} câu trích không ở khoản ${k} điểm ${d}`);
      const key = [viec, id, so, khi].join('|');
      assert.ok(!seen.has(key), `${ten} lặp`);
      seen.add(key);
    }
  }
});

test('Điều 341: văn bản về căn cước chỉ hiện kèm điều kiện giấy tờ giả là thẻ căn cước', () => {
  const l = json('thu-vien/goi-y.json')['341'];
  const cc = l.filter((x) => x[1] === 'can-cuoc');
  assert.ok(cc.length && cc.every((x) => /khi giấy tờ giả là thẻ căn cước/.test(x[6])));
  assert.ok(!l.some((x) => x[1] === 'dinh-danh'));
});

test('trích dẫn ghi đủ số điều, tên và số hiệu', () => {
  const d = byId.get('dat-dai-2024');
  assert.match(citation(d, { so: '9' }), /Điều 9.*Luật Đất đai.*31\/2024\/QH15/);
  assert.equal(unitLabel({ so: 'pl1', nhan: 'Phụ lục I' }), 'Phụ lục I');
});

test('điều nào cũng có tên, trừ ba điều văn bản gốc không đặt tên', () => {
  const trong = [];
  for (const d of cat.docs.filter((x) => x.kho !== 'luat')) for (const a of read(d).articles) if (!a.nhan && !String(a.ten || '').replace(/⁽.*?⁾/g, '').trim()) trong.push(`${d.id} ${a.so}`);
  assert.deepEqual(trong.sort(), ['nd-347-2026 39', 'nd-bvmt 1', 'nd-dat-dai 14']);
});

test('gợi ý: câu trích liệt kê điều, chương của BLHS thì phải có đúng tội đang xem', () => {
  const LA = { I: 1, V: 5, X: 10 };
  const so = (s) => [...s].reduce((n, c, i, a) => n + (LA[c] < (LA[a[i + 1]] || 0) ? -LA[c] : LA[c]), 0);
  const chuong = new Map(json('luat/blhs-2015.json').articles.map((a) => [a.so, so(a.chuong || '')]));
  const sai = [];
  let dem = 0;
  for (const [toi, l] of Object.entries(json('thu-vien/goi-y.json'))) {
    const k = parseInt(toi, 10);
    for (const [, id, dieu, , , q] of l) {
      const t = q.replace(/Điều \d+ (?:Bộ luật Tố tụng|Luật)[^,;]*/g, '');
      let co = false;
      let neu = false;
      for (const m of t.matchAll(/[đĐ]iều (?:từ Điều )?(\d{3}[a-z]?(?:(?:, | và | và Điều | đến Điều | hoặc )\d{3}[a-z]?)*)/g)) {
        neu = true;
        for (const x of m[1].matchAll(/(\d{3})[a-z]?(?: đến Điều (\d{3}))?/g)) co ||= k >= +x[1] && k <= +(x[2] || x[1]);
      }
      for (const m of t.matchAll(/[cC]hương ((?:[IVX]+(?:, | và )?)+)/g)) {
        neu = true;
        co ||= m[1].match(/[IVX]+/g).some((x) => so(x) === chuong.get(toi));
      }
      if (neu) dem++;
      if (neu && !co) sai.push(`${toi}: ${id} Điều ${dieu}`);
    }
  }
  assert.ok(dem > 200, `chỉ soát được ${dem} dòng`);
  assert.deepEqual(sai, []);
});
