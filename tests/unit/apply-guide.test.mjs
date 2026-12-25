// Gợi ý nghiên cứu, áp dụng: mọi điều dẫn, mọi mẫu phải có thật; danh sách khớp nguyên văn luật.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALL_CRIMES, findCrime } from '../../assets/js/legal/engine.js';
import { crimeGuide, fieldGuide, LINH_VUC, linhVucOf, mauBySo, mauOfDieu, dieuOfMau, draftFor, loaiOf, khungOf, xlvphcAt, YEU_CAU_BI_HAI, PHAP_NHAN_2026, DIEU_CHUNG, TT } from '../../assets/js/legal/apply-guide.js';

const json = (p) => JSON.parse(readFileSync(new URL(`../../assets/data/${p}`, import.meta.url)));
const M = json('mau-dieu.json');
const B15 = json('luat/blhs-2015.json');
const B26 = json('luat/blhs-2026.json');
const T = json('thu-vien/muc-luc.json');
const cat = json('thu-vien/danh-muc.json');
const so = mauBySo(M);
const art = (b, s) => b.articles.find((a) => a.so === s);
const coDieu = (law, s) => (law === 'blhs-2015' ? !!art(B15, s) : law === 'blhs-2026' ? !!art(B26, s) : !!T[law]?.some((x) => x[0] === s));
const viec = (g) => g.nhom.flatMap((x) => x.rows);
const dsDieu = (b, s) => art(b, s).vb.join(' ').split('các điều')[1].split('của Bộ luật')[0].match(/\d+[a-z]?/g);

test('dữ liệu mẫu: đủ 309 mẫu, điều dẫn có thật, mẫu nối tay được đánh dấu', () => {
  assert.equal(Object.keys(M.mau).length, 309);
  for (const [law, m] of Object.entries(M.dieu)) for (const [s, l] of Object.entries(m)) {
    assert.ok(coDieu(law, s), `${law} Điều ${s}`);
    l.forEach((id) => assert.ok(M.mau[id], id));
  }
  assert.deepEqual(mauOfDieu(M, TT, '143').map((m) => m.so), ['27']);
  assert.ok(mauOfDieu(M, TT, '90').some((m) => m.so === '151' && m.tay));
  // Mẫu gõ dấu tổ hợp trong tệp Word: trước đây bị sót điều.
  for (const [d, m] of [['208', '178'], ['210', '182'], ['106', '154'], ['222', '196']]) assert.ok(mauOfDieu(M, TT, d).some((x) => x.so === m && !x.tay), `Điều ${d} mẫu ${m}`);
  const m27 = dieuOfMau(M, so.get('27').id);
  assert.ok(m27.rieng.some(([, s]) => s === '143') && !m27.tay);
  assert.ok(m27.chung.every(([, s]) => DIEU_CHUNG.has(s)));
});

test('mọi tội danh: căn cứ, mẫu trong gợi ý đều có thật', () => {
  for (const c of ALL_CRIMES) {
    const g = crimeGuide(c, art(B15, c.dieu));
    assert.ok(g.khung.length || ['424', '425'].includes(c.dieu), `Điều ${c.dieu} không có khung`);
    for (const r of viec(g)) {
      assert.ok(r.can.length, r.viec);
      r.can.forEach(([l, s]) => assert.ok(coDieu(l, s), `Điều ${c.dieu}: ${l} ${s}`));
      r.mau.forEach((x) => assert.ok(so.has(x), `Điều ${c.dieu}: mẫu ${x}`));
    }
  }
});

test('15 chuyên ngành: có tội danh và việc; tội danh trong danh sách có thật', () => {
  assert.deepEqual(Object.keys(LINH_VUC).sort(), cat.linhVuc.map((x) => x.id).sort());
  for (const l of cat.linhVuc) {
    const g = fieldGuide(l.id, ALL_CRIMES);
    assert.ok(g.toi.length && g.rows.length, l.id);
    LINH_VUC[l.id].toi.forEach((d) => assert.ok(art(B15, d), `${l.id} ${d}`));
    g.rows.forEach((r) => (r.can.forEach(([a, s]) => assert.ok(coDieu(a, s), `${l.id} ${a} ${s}`)), r.mau.forEach((x) => assert.ok(so.has(x)))));
  }
  assert.deepEqual(linhVucOf('235'), ['moi-truong']);
});

test('danh sách lấy từ luật khớp nguyên văn: pháp nhân (Điều 76, 79), khởi tố theo yêu cầu (Điều 155)', () => {
  assert.deepEqual(ALL_CRIMES.filter((c) => c.phapNhan).map((c) => c.dieu).sort(), dsDieu(B15, '76').sort());
  assert.deepEqual([...PHAP_NHAN_2026].sort(), dsDieu(B26, '79').sort());
  const k1 = json('thu-vien/bltths-2015.json').articles.find((a) => a.so === '155').vb[0];
  assert.deepEqual([...YEU_CAU_BI_HAI].sort(), k1.split('khoản 1 các điều')[1].split('của Bộ luật')[0].match(/\d+/g).sort());
});

test('loại tội phạm theo Điều 9; khoản có khung', () => {
  assert.equal(loaiOf({ tuMax: 36 }), 'it');
  assert.equal(loaiOf({ tuMax: 84 }), 'nt');
  assert.equal(loaiOf({ tuMax: 180 }), 'rnt');
  assert.equal(loaiOf({ tuMax: 240 }), 'dbnt');
  assert.equal(loaiOf({ tuMax: 240, chungThan: true }), 'dbnt');
  assert.deepEqual(khungOf(art(B15, '174')).map((f) => [f.k, f.loai]), [[1, 'it'], [2, 'nt'], [3, 'rnt'], [4, 'dbnt']]);
  assert.deepEqual(khungOf(art(B15, '184')).map((f) => f.loai), ['nt']);
});

test('gợi ý đổi theo tội danh', () => {
  const t = (d) => viec(crimeGuide(findCrime(d), art(B15, d))).map((r) => r.viec).join('\n');
  assert.match(t('174'), /khoản 4 \(mức cao nhất từ 20 năm tù trở lên\)/);
  assert.doesNotMatch(t('174'), /Pháp nhân|yêu cầu của bị hại|tử thi/);
  assert.match(t('134'), /yêu cầu của bị hại[^]*thương tích/);
  assert.match(t('123'), /tử thi/);
  assert.match(t('235'), /Pháp nhân thương mại[^]*/);
  assert.match(t('235'), /mức độ ô nhiễm môi trường/);
  assert.match(t('251'), /Tội phạm về ma túy thuộc trường hợp/);
  assert.match(t('353'), /tạm đình chỉ chức vụ/);
  assert.doesNotMatch(t('317'), /Pháp nhân thương mại chịu/);
});

test('soạn sẵn mẫu 157, 178; các mẫu khác để trống', () => {
  assert.match(draftFor('178', ['moi-truong']).k16, /^- Giám định mẫu chất thải/);
  assert.match(draftFor('157', ['moi-truong']).k12, /Giấy phép môi trường/);
  assert.deepEqual(draftFor('27', ['moi-truong']), {});
  assert.deepEqual(draftFor('178', undefined), {});
});

test('Luật Xử lý vi phạm hành chính theo ngày', () => {
  assert.deepEqual(xlvphcAt('2027-12-31'), [['xlvphc', '62'], ['xlvphc', '63']]);
  assert.deepEqual(xlvphcAt('2028-01-01'), [['xlvphc-2026', '51']]);
});

test('không gợi ý mẫu chỉ dành cho Cơ quan điều tra quân sự hoặc cơ quan được giao một số hoạt động điều tra', () => {
  const rows = [...ALL_CRIMES.flatMap((c) => viec(crimeGuide(c, art(B15, c.dieu)))), ...Object.keys(LINH_VUC).flatMap((k) => fieldGuide(k, ALL_CRIMES).rows)];
  for (const m of new Set(rows.flatMap((r) => r.mau))) assert.doesNotMatch(so.get(m).ten, /Sử dụng cho/, m);
});

test('định giá tài sản chỉ gợi ý khi điều luật tính theo giá trị, thiệt hại tài sản', () => {
  const co = (d) => viec(crimeGuide(ALL_CRIMES.find((c) => c.dieu === d), art(B15, d))).some((r) => r.viec.includes('Hội đồng định giá'));
  for (const d of ['173', '174', '178', '260']) assert.ok(co(d), d);
  for (const d of ['341', '327', '201', '123']) assert.ok(!co(d), d);
});
